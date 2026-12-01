'use strict';

/**
 * public/js/ui.js — Toast, modal, formatters. IIFE-wrapped.
 */

(function () {

function ensureToastContainer() {
  let c = document.querySelector('.toast-container');
  if (!c) {
    c = document.createElement('div');
    c.className = 'toast-container';
    document.body.appendChild(c);
  }
  return c;
}

function toast(message, type = 'info', { title = '', duration = 4000 } = {}) {
  const container = ensureToastContainer();
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const iconMap = {
    success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error:   '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info:    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  };
  el.innerHTML = `
    <div class="toast-icon">${iconMap[type] || iconMap.info}</div>
    <div class="toast-body">
      ${title ? `<div class="toast-title">${escapeHtml(title)}</div>` : ''}
      <div class="toast-message">${escapeHtml(message)}</div>
    </div>
    <button class="toast-close" type="button" aria-label="Close">×</button>`;
  container.appendChild(el);
  el.querySelector('.toast-close').addEventListener('click', () => el.remove());
  if (duration > 0) {
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'all 200ms ease';
      setTimeout(() => el.remove(), 200);
    }, duration);
  }
  return el;
}

function showModal({ title = '', bodyHTML = '', bodyText = '', confirmText = 'Confirm', cancelText = 'Cancel', onConfirm, onCancel, danger = false } = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const safeTitle = escapeHtml(title);
    const safeBody = bodyHTML || `<p>${escapeHtml(bodyText)}</p>`;
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${safeTitle}</h3>
          <button class="toast-close" data-action="close" aria-label="Close">×</button>
        </div>
        <div class="modal-body">${safeBody}</div>
        <div class="modal-footer">
          <button class="btn btn-ghost" data-action="cancel">${escapeHtml(cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${escapeHtml(confirmText)}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';
    const close = (result) => { document.body.style.overflow = ''; backdrop.remove(); resolve(result); };
    backdrop.querySelector('[data-action="close"]').addEventListener('click', () => { onCancel?.(); close(false); });
    backdrop.querySelector('[data-action="cancel"]').addEventListener('click', () => { onCancel?.(); close(false); });
    backdrop.querySelector('[data-action="confirm"]').addEventListener('click', () => { onConfirm?.(); close(true); });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) { onCancel?.(); close(false); } });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { document.removeEventListener('keydown', esc); onCancel?.(); close(false); }
    });
  });
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatScore(value) {
  const n = Number(value);
  return Number.isFinite(n) ? `${n.toFixed(1)}%` : '0%';
}
function formatNumber(n) {
  const num = Number(n);
  return Number.isFinite(num) ? num.toLocaleString() : '0';
}
function initials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function setLoading(button, loading, loadingText = 'Loading…') {
  if (!button) return;
  if (loading) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span> ${escapeHtml(loadingText)}`;
  } else {
    button.disabled = false;
    if (button.dataset.originalText) button.innerHTML = button.dataset.originalText;
  }
}

window.MQ = window.MQ || {};
window.MQ.ui = {
  toast, showModal, escapeHtml,
  formatDate, formatDateTime, formatScore, formatNumber, initials, setLoading,
};

// Defensive aliases: allow window.MQ.toast(...) as well as window.MQ.ui.toast(...)
// Prevents the "toast is not a function" class of bug from recurring.
window.MQ.toast = toast;
window.MQ.showModal = showModal;

})();