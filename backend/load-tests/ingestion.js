import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
const PROFILE = (__ENV.PROFILE || 'smoke').toLowerCase();

const ingestLatency = new Trend('hooklab_ingest_duration_ms', true);
const ingestAccepted = new Rate('hooklab_ingest_accepted_rate');
const ingestRateLimited = new Counter('hooklab_ingest_429_total');

const PROFILES = {
  smoke: {
    stages: [
      { duration: '5s', target: 5 },
      { duration: '10s', target: 5 },
      { duration: '5s', target: 0 },
    ],
  },
  load: {
    stages: [
      { duration: '15s', target: 20 },
      { duration: '30s', target: 20 },
      { duration: '15s', target: 0 },
    ],
  },
  stress: {
    stages: [
      { duration: '20s', target: 25 },
      { duration: '30s', target: 50 },
      { duration: '30s', target: 100 },
      { duration: '20s', target: 0 },
    ],
  },
};

const selectedProfile = PROFILES[PROFILE] || PROFILES.smoke;

export const options = {
  stages: selectedProfile.stages,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    hooklab_ingest_accepted_rate: ['rate>0.99'],
    hooklab_ingest_duration_ms: ['p(95)<500', 'p(99)<1000'],
  },
};

function createTestEndpoint() {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const email = __ENV.TEST_EMAIL || `k6-${unique}@example.com`;
  const password = __ENV.TEST_PASSWORD || 'LoadTestPass123!';

  const registerRes = http.post(
    `${BASE_URL}/api/v1/auth/register`,
    JSON.stringify({
      name: 'k6 Load Tester',
      email,
      password,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { step: 'setup_register' },
    }
  );

  let accessToken = null;
  if (registerRes.status === 201) {
    accessToken = registerRes.json('data.accessToken');
  } else if (registerRes.status === 409) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ email, password }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { step: 'setup_login' },
      }
    );
    if (loginRes.status === 200) {
      accessToken = loginRes.json('data.accessToken');
    }
  }

  if (!accessToken) {
    throw new Error(
      `Failed to authenticate in setup() (status=${registerRes.status}, body=${registerRes.body})`
    );
  }

  const endpointRes = http.post(
    `${BASE_URL}/api/v1/endpoints`,
    JSON.stringify({
      name: `k6-load-${unique}`,
      description: 'Temporary endpoint created by k6 ingestion load test',
      signatureConfig: {
        enabled: __ENV.ENABLE_HMAC === 'true',
        headerName: 'x-webhook-signature',
      },
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      tags: { step: 'setup_endpoint' },
    }
  );

  if (endpointRes.status !== 201) {
    throw new Error(
      `Failed to create endpoint in setup() (status=${endpointRes.status}, body=${endpointRes.body})`
    );
  }

  return {
    slug: endpointRes.json('data.endpoint.slug'),
    secret: __ENV.ENABLE_HMAC === 'true' ? endpointRes.json('data.secretOnce') : '',
  };
}

export function setup() {
  const healthRes = http.get(`${BASE_URL}/health/ready`, {
    tags: { step: 'setup_health' },
  });
  check(healthRes, {
    'API is ready before load test': (r) => r.status === 200,
  });

  if (__ENV.HOOK_SLUG) {
    return {
      slug: __ENV.HOOK_SLUG,
      secret: __ENV.WEBHOOK_SECRET || '',
    };
  }

  return createTestEndpoint();
}

export default function (data) {
  const payload = JSON.stringify({
    event: 'order.created',
    orderId: `ord_${__VU}_${__ITER}_${Date.now()}`,
    amount: 4999,
    currency: 'USD',
    customer: {
      id: `cus_${__VU}`,
      tier: 'pro',
    },
    sentAt: new Date().toISOString(),
  });

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'HookLab-k6-LoadTest/1.0',
  };

  if (data.secret) {
    const signature = crypto.hmac('sha256', data.secret, payload, 'hex');
    headers['x-webhook-signature'] = signature;
  }

  const res = http.post(`${BASE_URL}/hooks/${data.slug}`, payload, {
    headers,
    tags: { endpoint: 'hooks_ingest' },
  });

  ingestLatency.add(res.timings.duration);

  if (res.status === 429) {
    ingestRateLimited.add(1);
  }

  const accepted = check(res, {
    'status is 200': (r) => r.status === 200,
    'body has received:true': (r) => {
      try {
        return r.json('received') === true;
      } catch {
        return false;
      }
    },
    'body has eventId': (r) => {
      try {
        return Boolean(r.json('eventId'));
      } catch {
        return false;
      }
    },
  });

  ingestAccepted.add(accepted);

  if (__ENV.SLEEP_MS) {
    sleep(Number(__ENV.SLEEP_MS) / 1000);
  }
}
