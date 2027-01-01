const BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
let accessToken = null;
let refreshing = null;
let authFailure = () => {};

export class ApiError extends Error {
  constructor(message, status = 0, code = 'NETWORK_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const setToken = (token) => { accessToken = token || null; };
export const getToken = () => accessToken;
export const onAuthFailure = (fn) => { authFailure = fn || (() => {}); };

async function request(path, { method = 'GET', body, params, retry = true, headers = {}, signal, allowHttpError = false } = {}) {
  const url = new URL(`${BASE}${path.startsWith('/') ? path : `/${path}`}`, window.location.origin);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  });
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (accessToken) requestHeaders.Authorization = `Bearer ${accessToken}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      credentials: 'include',
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Could not reach HookLab. Check that the API is running.');
  }
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    const session = await refresh();
    if (session?.accessToken) return request(path, { method, body, params, retry: false, headers, signal });
    authFailure();
  }
  let payload = null;
  try { payload = await response.json(); } catch { /* empty or non-JSON response */ }
  if (!response.ok && !allowHttpError) {
    const error = payload?.error || {};
    throw new ApiError(error.message || `Request failed (${response.status})`, response.status, error.code, error.details);
  }
  return payload;
}

async function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const result = await request('/auth/refresh', { method: 'POST', retry: false });
      if (result?.success && result.data?.accessToken) {
        setToken(result.data.accessToken);
        return result.data;
      }
    } catch { /* no active cookie session */ }
    setToken(null);
    return null;
  })();
  const result = await refreshing;
  refreshing = null;
  return result;
}

const call = (path, method = 'GET') => (body, options = {}) => request(path, { ...options, method, body });
export const api = {
  request,
  refresh,
  health: () => fetch(healthUrl(), { credentials: 'include' }).then((r) => r.json()),
  register: call('/auth/register', 'POST'), login: call('/auth/login', 'POST'),
  logout: call('/auth/logout', 'POST'), me: () => request('/auth/me'),
  endpoints: (options) => request('/endpoints', options),
  endpoint: (id) => request(`/endpoints/${id}`),
  createEndpoint: call('/endpoints', 'POST'),
  updateEndpoint: (id, body) => request(`/endpoints/${id}`, { method: 'PATCH', body }),
  toggleEndpoint: (id, isEnabled) => request(`/endpoints/${id}/toggle`, { method: 'POST', body: { isEnabled } }),
  rotateSecret: (id) => request(`/endpoints/${id}/rotate-secret`, { method: 'POST' }),
  deleteEndpoint: (id) => request(`/endpoints/${id}`, { method: 'DELETE' }),
  events: (id, params, options) => request(`/endpoints/${id}/events`, { ...options, params }),
  event: (id) => request(`/events/${id}`),
  timeline: (id) => request(`/events/${id}/timeline`),
  compare: (endpointId, leftId, rightId) => request(`/endpoints/${endpointId}/events/compare`, { params: { leftId, rightId } }),
  eventDeliveries: (id) => request(`/events/${id}/deliveries`),
  deliveries: (id, params, options) => request(`/endpoints/${id}/deliveries`, { ...options, params }),
  delivery: (id) => request(`/deliveries/${id}`),
  replay: (eventId, targetUrl, idempotencyKey) => request(`/events/${eventId}/replays`, { method: 'POST', body: targetUrl ? { targetUrl } : {}, headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} }),
  replayFailed: (endpointId, limit = 25, targetUrl) => request(`/endpoints/${endpointId}/replays/failed`, { method: 'POST', body: { limit, ...(targetUrl ? { targetUrl } : {}) } }),
  adminStats: () => request('/admin/stats'), adminHealth: () => request('/admin/health', { allowHttpError: true }),
  adminUsers: (params) => request('/admin/users', { params }),
  suspendUser: (id, body) => request(`/admin/users/${id}/suspend`, { method: 'PATCH', body }),
};

export function healthUrl() {
  const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';
  return /^https?:\/\//i.test(base) ? `${new URL(base).origin}/health/ready` : '/health/ready';
}
