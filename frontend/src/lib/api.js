const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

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

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN_ERROR', details = null, requestId = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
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

export async function refreshSession() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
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
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(
  path,
  { method = 'GET', body, headers = {}, params, retryOn401 = true } = {}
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

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: reqHeaders,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Network error. Check that the HookLab API server is running.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      return apiRequest(path, { method, body, headers, params, retryOn401: false });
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

export async function fetchHealthReady() {
  const res = await fetch('/health/ready', { credentials: 'include' });
  const body = await parseJsonSafe(res);
  return {
    ok: res.ok,
    status: body?.data?.status ?? (res.ok ? 'ready' : 'degraded'),
    mongodb: body?.data?.checks?.mongodb?.status ?? 'unknown',
    redis: body?.data?.checks?.redis?.status ?? 'unknown',
    raw: body?.data ?? null,
  };
}

export const api = {
  // Auth
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data, retryOn401: false }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data, retryOn401: false }),
  logout: () => apiRequest('/auth/logout', { method: 'POST', retryOn401: false }),
  me: () => apiRequest('/auth/me'),

  // Endpoints
  listEndpoints: () => apiRequest('/endpoints'),
  getEndpoint: (id) => apiRequest(`/endpoints/${id}`),
  createEndpoint: (data) => apiRequest('/endpoints', { method: 'POST', body: data }),
  updateEndpoint: (id, data) => apiRequest(`/endpoints/${id}`, { method: 'PATCH', body: data }),
  toggleEndpoint: (id, isEnabled) => apiRequest(`/endpoints/${id}/toggle`, { method: 'POST', body: { isEnabled } }),
  rotateSecret: (id) => apiRequest(`/endpoints/${id}/rotate-secret`, { method: 'POST' }),
  deleteEndpoint: (id) => apiRequest(`/endpoints/${id}`, { method: 'DELETE' }),

  // Events
  listEvents: (endpointId, params) => apiRequest(`/endpoints/${endpointId}/events`, { params }),
  getEvent: (eventId) => apiRequest(`/events/${eventId}`),
  getEventTimeline: (eventId) => apiRequest(`/events/${eventId}/timeline`),
  compareEvents: (endpointId, leftId, rightId) =>
    apiRequest(`/endpoints/${endpointId}/events/compare`, { params: { leftId, rightId } }),

  // Deliveries & Replays
  replayEvent: (eventId, body, idempotencyKey) =>
    apiRequest(`/events/${eventId}/replays`, {
      method: 'POST',
      body: body && Object.keys(body).length ? body : {},
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  replayFailed: (endpointId, body) =>
    apiRequest(`/endpoints/${endpointId}/replays/failed`, { method: 'POST', body: body || {} }),
  listEventDeliveries: (eventId) => apiRequest(`/events/${eventId}/deliveries`),
  listEndpointDeliveries: (endpointId, params) =>
    apiRequest(`/endpoints/${endpointId}/deliveries`, { params }),
  getDelivery: (deliveryId) => apiRequest(`/deliveries/${deliveryId}`),

  // Admin
  adminStats: () => apiRequest('/admin/stats'),
  adminHealth: () => apiRequest('/admin/health'),
  adminUsers: (params) => apiRequest('/admin/users', { params }),
  adminSuspendUser: (userId, body) =>
    apiRequest(`/admin/users/${userId}/suspend`, { method: 'PATCH', body }),
};
