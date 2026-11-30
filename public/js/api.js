'use strict';

/**
 * public/js/api.js — HTTP client. Wrapped in IIFE to isolate scope.
 */

(function () {

const API_BASE = '/api';
const STORAGE = {
  access: 'mq_access',
  refresh: 'mq_refresh',
  user: 'mq_user',
};

class ApiError extends Error {
  constructor(message, code, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code || 'UNKNOWN';
    this.status = status || 0;
    this.details = details;
  }
}

function getAccessToken() { return localStorage.getItem(STORAGE.access) || ''; }
function getRefreshToken() { return localStorage.getItem(STORAGE.refresh) || ''; }
function setTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(STORAGE.access, accessToken);
  if (refreshToken) localStorage.setItem(STORAGE.refresh, refreshToken);
}
function clearTokens() {
  localStorage.removeItem(STORAGE.access);
  localStorage.removeItem(STORAGE.refresh);
  localStorage.removeItem(STORAGE.user);
}

let refreshing = null;
async function refreshAccessToken() {
  if (refreshing) return refreshing;
  const rt = getRefreshToken();
  if (!rt) throw new ApiError('No refresh token', 'NO_REFRESH', 401);
  refreshing = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      const body = await safeJson(res);
      if (!res.ok) throw new ApiError(body?.error?.message || 'Refresh failed', body?.error?.code || 'REFRESH_FAILED', res.status);
      setTokens({ accessToken: body.data.accessToken, refreshToken: body.data.refreshToken });
      return body.data.accessToken;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function safeJson(res) {
  try { return await res.json(); } catch { return null; }
}

async function request(path, opts = {}) {
  const { method = 'GET', body, auth = true, query, retry = true } = opts;
  let url = `${API_BASE}${path}`;
  if (query && typeof query === 'object') {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') params.append(k, v);
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }
  const headers = { 'Accept': 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getAccessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (err) {
    throw new ApiError('Network error — please check your connection', 'NETWORK_ERROR', 0);
  }
  const payload = await safeJson(res);
  if (res.ok) return payload;
  const code = payload?.error?.code || 'HTTP_ERROR';
  const message = payload?.error?.message || `Request failed (${res.status})`;

  if (res.status === 401 && (code === 'TOKEN_EXPIRED' || code === 'NO_TOKEN' || code === 'INVALID_TOKEN') && retry && auth && getRefreshToken()) {
    try {
      await refreshAccessToken();
      return request(path, { ...opts, retry: false });
    } catch {
      clearTokens();
      if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('register.html')) {
        window.location.href = '/login.html';
      }
      throw new ApiError(message, code, res.status);
    }
  }
  throw new ApiError(message, code, res.status, payload?.error?.details);
}

window.MQ = window.MQ || {};
window.MQ.api = {
  get:    (path, opts = {}) => request(path, { ...opts, method: 'GET' }),
  post:   (path, body, opts = {}) => request(path, { ...opts, method: 'POST', body }),
  patch:  (path, body, opts = {}) => request(path, { ...opts, method: 'PATCH', body }),
  put:    (path, body, opts = {}) => request(path, { ...opts, method: 'PUT', body }),
  delete: (path, opts = {}) => request(path, { ...opts, method: 'DELETE' }),
  request, ApiError,
  STORAGE,
  getAccessToken, getRefreshToken, setTokens, clearTokens,
};

})();