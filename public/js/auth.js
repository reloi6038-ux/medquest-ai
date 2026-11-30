'use strict';

/**
 * public/js/auth.js — Auth helpers. IIFE-wrapped, correct destructuring.
 */

(function () {

const { api } = window.MQ;
const { STORAGE, setTokens, clearTokens, getAccessToken } = window.MQ.api;

function isLoggedIn() { return !!getAccessToken(); }

function getUser() {
  try {
    const raw = localStorage.getItem(STORAGE.user);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setUser(user) {
  if (!user) localStorage.removeItem(STORAGE.user);
  else localStorage.setItem(STORAGE.user, JSON.stringify(user));
}

async function login(email, password) {
  const res = await api.post('/auth/login', { email, password }, { auth: false });
  setTokens({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken });
  setUser(res.data.user);
  return res.data.user;
}

async function register(payload) {
  const res = await api.post('/auth/register', payload, { auth: false });
  setTokens({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken });
  setUser(res.data.user);
  return res.data.user;
}

async function logout() {
  try { await api.post('/auth/logout', {}); } catch { /* ignore */ }
  clearTokens();
  window.location.href = '/';
}

function requireAuth(redirectTo = '/login.html') {
  if (!isLoggedIn()) {
    const back = encodeURIComponent(window.location.pathname);
    window.location.href = `${redirectTo}?next=${back}`;
    return false;
  }
  return true;
}

function requireGuest(redirectTo = '/dashboard.html') {
  if (isLoggedIn()) { window.location.href = redirectTo; return false; }
  return true;
}

async function refreshMe() {
  if (!isLoggedIn()) return null;
  const res = await api.get('/profile/me');
  setUser(res.data.user);
  return res.data.user;
}

window.MQ.auth = {
  isLoggedIn, getUser, setUser,
  login, register, logout,
  requireAuth, requireGuest, refreshMe,
};

})();