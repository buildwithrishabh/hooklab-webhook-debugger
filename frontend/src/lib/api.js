const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const DEFAULT_TIMEOUT_MS = 15_000;

let accessToken = null;
let refreshPromise = null;
let onAuthFailure = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function setAuthFailureHandler(fn) {
  onAuthFailure = fn;
}

/**
 * Derive the /health/ready URL from the configured API base URL.
 * Supports both absolute URLs (cross-origin prod) and relative paths (dev proxy).
 */
export function resolveHealthUrl(apiBase = API_BASE) {
  const normalized = (apiBase || '/api/v1').replace(/\/$/, '');
  if (/^https?:\/\//i.test(normalized)) {
    try {
      return `${new URL(normalized).origin}/health/ready`;
    } catch {
      return '/health/ready';
    }
  }
  return '/health/ready';
}

export function isRequestAborted(err) {
  return err?.code === 'REQUEST_ABORTED' || err?.name === 'AbortError';
}

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = 'UNKNOWN_ERROR', details = null, requestId = null, isAborted = false, isTimeout = false } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.isAborted = isAborted;
    this.isTimeout = isTimeout;
  }
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function createTimedSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function refreshSession() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const timed = createTimedSignal(null, DEFAULT_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: timed.signal,
      });

      const body = await parseJsonSafe(res);
      if (!res.ok || !body?.success || !body?.data?.accessToken) {
        setAccessToken(null);
        return null;
      }

      setAccessToken(body.data.accessToken);
      return body.data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      timed.cleanup();
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    headers = {},
    params,
    retryOn401 = true,
    signal: externalSignal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  let url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;

  if (params && typeof params === 'object') {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        search.set(k, String(v));
      }
    }
    const qs = search.toString();
    if (qs) url += `?${qs}`;
  }

  const reqHeaders = { ...headers };
  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (accessToken && !reqHeaders.Authorization) {
    reqHeaders.Authorization = `Bearer ${accessToken}`;
  }

  const timed = createTimedSignal(externalSignal, timeoutMs);

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: reqHeaders,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: timed.signal,
    });
  } catch (err) {
    if (timed.didTimeout()) {
      throw new ApiError(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`, {
        status: 408,
        code: 'REQUEST_TIMEOUT',
        isTimeout: true,
      });
    }
    if (err?.name === 'AbortError' || externalSignal?.aborted) {
      throw new ApiError('Request was cancelled.', {
        status: 0,
        code: 'REQUEST_ABORTED',
        isAborted: true,
      });
    }
    throw new ApiError('Network error. Check that the HookLab API server is running.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  } finally {
    timed.cleanup();
  }

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (externalSignal?.aborted) {
      throw new ApiError('Request was cancelled.', {
        status: 0,
        code: 'REQUEST_ABORTED',
        isAborted: true,
      });
    }
    if (refreshed?.accessToken) {
      return apiRequest(path, {
        method,
        body,
        headers,
        params,
        retryOn401: false,
        signal: externalSignal,
        timeoutMs,
      });
    }
    onAuthFailure?.();
  }

  const payload = await parseJsonSafe(res);

  if (!res.ok) {
    const err = payload?.error || {};
    throw new ApiError(err.message || `Request failed with status ${res.status}`, {
      status: res.status,
      code: err.code || 'HTTP_ERROR',
      details: err.details || null,
      requestId: payload?.requestId || null,
    });
  }

  return payload;
}

export async function fetchHealthReady({ signal: externalSignal, timeoutMs = 10_000 } = {}) {
  const timed = createTimedSignal(externalSignal, timeoutMs);
  try {
    const res = await fetch(resolveHealthUrl(), {
      credentials: 'include',
      signal: timed.signal,
    });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok,
      status: body?.data?.status ?? (res.ok ? 'ready' : 'degraded'),
      mongodb: body?.data?.checks?.mongodb?.status ?? 'unknown',
      redis: body?.data?.checks?.redis?.status ?? 'unknown',
      raw: body?.data ?? null,
    };
  } finally {
    timed.cleanup();
  }
}

export const api = {
  // Auth
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data, retryOn401: false }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data, retryOn401: false }),
  logout: () => apiRequest('/auth/logout', { method: 'POST', retryOn401: false }),
  me: (opts) => apiRequest('/auth/me', opts),

  // Endpoints
  listEndpoints: (opts) => apiRequest('/endpoints', opts),
  getEndpoint: (id, opts) => apiRequest(`/endpoints/${id}`, opts),
  createEndpoint: (data) => apiRequest('/endpoints', { method: 'POST', body: data }),
  updateEndpoint: (id, data) => apiRequest(`/endpoints/${id}`, { method: 'PATCH', body: data }),
  toggleEndpoint: (id, isEnabled) => apiRequest(`/endpoints/${id}/toggle`, { method: 'POST', body: { isEnabled } }),
  rotateSecret: (id) => apiRequest(`/endpoints/${id}/rotate-secret`, { method: 'POST' }),
  deleteEndpoint: (id) => apiRequest(`/endpoints/${id}`, { method: 'DELETE' }),

  // Events
  listEvents: (endpointId, params, opts) =>
    apiRequest(`/endpoints/${endpointId}/events`, { ...opts, params }),
  getEvent: (eventId, opts) => apiRequest(`/events/${eventId}`, opts),
  getEventTimeline: (eventId, opts) => apiRequest(`/events/${eventId}/timeline`, opts),
  compareEvents: (endpointId, leftId, rightId, opts) =>
    apiRequest(`/endpoints/${endpointId}/events/compare`, { ...opts, params: { leftId, rightId } }),

  // Deliveries & Replays
  replayEvent: (eventId, body, idempotencyKey) =>
    apiRequest(`/events/${eventId}/replays`, {
      method: 'POST',
      body: body && Object.keys(body).length ? body : {},
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  replayFailed: (endpointId, body) =>
    apiRequest(`/endpoints/${endpointId}/replays/failed`, { method: 'POST', body: body || {} }),
  listEventDeliveries: (eventId, opts) => apiRequest(`/events/${eventId}/deliveries`, opts),
  listEndpointDeliveries: (endpointId, params, opts) =>
    apiRequest(`/endpoints/${endpointId}/deliveries`, { ...opts, params }),
  getDelivery: (deliveryId, opts) => apiRequest(`/deliveries/${deliveryId}`, opts),

  // Admin
  adminStats: (opts) => apiRequest('/admin/stats', opts),
  adminHealth: (opts) => apiRequest('/admin/health', opts),
  adminUsers: (params, opts) => apiRequest('/admin/users', { ...opts, params }),
  adminSuspendUser: (userId, body) =>
    apiRequest(`/admin/users/${userId}/suspend`, { method: 'PATCH', body }),
};
