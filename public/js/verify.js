'use strict';

(function () {

const { api, ui } = window.MQ;

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function extractCertId() {
  const path = window.location.pathname;
  const match = path.match(/^\/verify\/([A-Za-z0-9-]+)$/);
  if (match) return decodeURIComponent(match[1]);
  const params = new URLSearchParams(window.location.search);
  return params.get('id');
}

function renderResult(data) {
  const status = data.status === 'valid' ? 'valid' : 'revoked';
  const statusEl = document.getElementById('statusBlock');
  statusEl.className = 'verify-status ' + status;

  document.getElementById('verifyIcon').textContent = status === 'valid' ? '✓' : '✗';
  document.getElementById('verifyTitle').textContent = status === 'valid' ? 'Certificate is valid' : 'Certificate has been revoked';
  document.getElementById('verifySubtitle').textContent = status === 'valid'
    ? 'This certificate was issued by MedQuest AI and has not been revoked.'
    : 'This certificate was issued but has since been revoked by the platform.';

  document.getElementById('verifyDetails').innerHTML =
    '<div class="verify-row"><span class="verify-label">Certificate ID</span><span class="verify-value" style="font-family:monospace;">' + ui.escapeHtml(data.certificateId) + '</span></div>' +
    '<div class="verify-row"><span class="verify-label">Holder</span><span class="verify-value">' + ui.escapeHtml(data.holderName) + '</span></div>' +
    '<div class="verify-row"><span class="verify-label">Examination</span><span class="verify-value">' + ui.escapeHtml(data.examinationTitle) + '</span></div>' +
    (data.departmentName ? '<div class="verify-row"><span class="verify-label">Department</span><span class="verify-value">' + ui.escapeHtml(data.departmentName) + '</span></div>' : '') +
    (data.specialtyName ? '<div class="verify-row"><span class="verify-label">Specialty</span><span class="verify-value">' + ui.escapeHtml(data.specialtyName) + '</span></div>' : '') +
    '<div class="verify-row"><span class="verify-label">Score</span><span class="verify-value">' + Number(data.score || 0).toFixed(1) + '%</span></div>' +
    '<div class="verify-row"><span class="verify-label">Grade</span><span class="verify-value">' + ui.escapeHtml((data.grade || '').toUpperCase()) + '</span></div>' +
    '<div class="verify-row"><span class="verify-label">Issued</span><span class="verify-value">' + formatDate(data.issuedAt) + '</span></div>' +
    (data.revokedAt ? '<div class="verify-row"><span class="verify-label">Revoked on</span><span class="verify-value">' + formatDate(data.revokedAt) + '</span></div>' : '') +
    (data.revokedReason ? '<div class="verify-row"><span class="verify-label">Reason</span><span class="verify-value">' + ui.escapeHtml(data.revokedReason) + '</span></div>' : '');

  document.getElementById('verifyDetails').style.display = 'block';
  document.getElementById('verifySearch').style.display = 'none';
}

function renderError(message) {
  const statusEl = document.getElementById('statusBlock');
  statusEl.className = 'verify-status error';
  document.getElementById('verifyIcon').textContent = '?';
  document.getElementById('verifyTitle').textContent = 'Certificate not found';
  document.getElementById('verifySubtitle').textContent = message;
  document.getElementById('verifyDetails').style.display = 'none';
  document.getElementById('verifySearch').style.display = 'block';
}

async function verifyById(id) {
  try {
    const res = await fetch('/api/certificates/verify/' + encodeURIComponent(id), {
      headers: { Accept: 'application/json' },
    });
    const body = await res.json();
    if (!res.ok) {
      renderError(body?.error?.message || 'This certificate ID does not exist.');
      return;
    }
    renderResult(body.data);
  } catch (err) {
    renderError('Could not reach the verification service. Please try again.');
  }
}

function init() {
  const id = extractCertId();
  if (id) {
    verifyById(id);
  } else {
    renderError('Enter a certificate ID to verify it.');
  }

  const form = document.getElementById('verifyForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('certInput');
      const value = (input.value || '').trim().toUpperCase();
      if (!value) {
        ui.toast('Enter a certificate ID', 'warning');
        return;
      }
      // Navigate to the clean verification URL
      window.location.href = '/verify/' + encodeURIComponent(value);
    });
  }
}

window.MQ = window.MQ || {};
window.MQ.verify = { init };

})();