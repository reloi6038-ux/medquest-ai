'use strict';

(function () {

const { ui } = window.MQ;

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function extractCertId() {
  const path = window.location.pathname;
  const match = path.match(/^\/verify\/([A-Za-z0-9-]+)$/);
  if (match) return decodeURIComponent(match[1]).toUpperCase();
  const params = new URLSearchParams(window.location.search);
  const q = params.get('id');
  return q ? q.toUpperCase() : null;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------------------
// Render valid / revoked result
// ---------------------------------------------------------------------------
function renderResult(data) {
  const isValid = data.status === 'valid';
  const bannerClass = isValid ? 'valid' : 'revoked';
  const icon = isValid ? '✓' : '✗';
  const title = isValid ? 'Certificate is valid' : 'Certificate has been revoked';
  const subtitle = isValid
    ? 'This certificate was issued by MedQuest AI and has not been revoked.'
    : 'This certificate was issued but has since been revoked by the platform.';

  const qrUrl = '/api/certificates/verify/' + encodeURIComponent(data.certificateId) + '/qr';

  const trustBadges = isValid
    ? '<span class="trust-badge ok">✓ Database verified</span>' +
      '<span class="trust-badge ok">✓ Not revoked</span>' +
      '<span class="trust-badge ok">✓ Tamper-proof ID</span>'
    : '<span class="trust-badge danger">✗ Revoked</span>' +
      '<span class="trust-badge neutral">Database verified</span>' +
      '<span class="trust-badge neutral">Record retained</span>';

  const revokeMeta = !isValid && (data.revokedAt || data.revokedReason)
    ? '<div class="verify-meta-row"><span class="verify-meta-label">Revoked on</span><span class="verify-meta-value">' + escapeHtml(formatDate(data.revokedAt)) + '</span></div>' +
      (data.revokedReason ? '<div class="verify-meta-row"><span class="verify-meta-label">Reason</span><span class="verify-meta-value">' + escapeHtml(data.revokedReason) + '</span></div>' : '')
    : '';

  const html =
    '<div class="verify-banner ' + bannerClass + '">' +
      '<div class="verify-banner-icon">' + icon + '</div>' +
      '<div class="verify-banner-title">' + escapeHtml(title) + '</div>' +
      '<div class="verify-banner-subtitle">' + escapeHtml(subtitle) + '</div>' +
    '</div>' +

    '<div class="verify-cert">' +
      '<div class="cert-preview-frame">' +
        '<div class="cert-preview-header">' +
          '<div class="cert-preview-brand">MedQuest AI</div>' +
          '<div class="cert-preview-subbrand">Medical &amp; Surgical Knowledge Challenge</div>' +
        '</div>' +

        '<div class="cert-preview-label">Certificate of Achievement</div>' +
        '<div class="cert-preview-holder">' + escapeHtml(data.holderName) + '</div>' +
        '<div class="cert-preview-exam">for successfully completing<strong>' + escapeHtml(data.examinationTitle) + '</strong></div>' +

        '<div class="cert-preview-stats">' +
          '<div class="cert-preview-stat">' +
            '<div class="cert-preview-stat-label">Score</div>' +
            '<div class="cert-preview-stat-value">' + Number(data.score || 0).toFixed(1) + '%</div>' +
          '</div>' +
          '<div class="cert-preview-stat">' +
            '<div class="cert-preview-stat-label">Grade</div>' +
            '<div class="cert-preview-stat-value">' + escapeHtml((data.grade || '').toUpperCase()) + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="cert-preview-signature">' +
          '<div class="cert-preview-signature-name">' + escapeHtml(data.signatory || 'Kelvin Ikpeni') + '</div>' +
          '<div class="cert-preview-signature-line"></div>' +
          '<div class="cert-preview-signature-role">Authorized Signatory</div>' +
        '</div>' +

        '<div class="cert-preview-bottom">' +
          '<div class="cert-preview-id-block">' +
            '<div class="cert-preview-id-label">Certificate ID</div>' +
            '<div class="cert-preview-id-value">' + escapeHtml(data.certificateId) + '</div>' +
          '</div>' +
          '<div class="cert-preview-qr-block">' +
            '<div class="cert-preview-qr"><img src="' + qrUrl + '" alt="Verification QR" /></div>' +
            '<div class="cert-preview-qr-label">Scan to verify</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="verify-meta">' +
        '<div class="verify-meta-row"><span class="verify-meta-label">Issued on</span><span class="verify-meta-value">' + escapeHtml(formatDate(data.issuedAt)) + '</span></div>' +
        (data.departmentName ? '<div class="verify-meta-row"><span class="verify-meta-label">Department</span><span class="verify-meta-value">' + escapeHtml(data.departmentName) + '</span></div>' : '') +
        (data.specialtyName ? '<div class="verify-meta-row"><span class="verify-meta-label">Specialty</span><span class="verify-meta-value">' + escapeHtml(data.specialtyName) + '</span></div>' : '') +
        '<div class="verify-meta-row"><span class="verify-meta-label">Verified on</span><span class="verify-meta-value">' + escapeHtml(formatDateTime(new Date())) + '</span></div>' +
        revokeMeta +
      '</div>' +

      '<div class="verify-trust">' + trustBadges + '</div>' +

      '<div class="verify-actions">' +
        '<button type="button" class="btn btn-primary" id="copyLinkBtn">Copy verification link</button>' +
        '<button type="button" class="btn btn-ghost" id="copyIdBtn">Copy certificate ID</button>' +
        '<a class="btn btn-ghost" href="' + qrUrl + '" download="' + escapeHtml(data.certificateId) + '-qr.png">Download QR</a>' +
      '</div>' +
    '</div>';

  document.getElementById('result').innerHTML = html;
  document.getElementById('result').style.display = 'block';
  document.getElementById('loading').style.display = 'none';

  // Wire buttons
  const copyLinkBtn = document.getElementById('copyLinkBtn');
  const copyIdBtn = document.getElementById('copyIdBtn');

  copyLinkBtn?.addEventListener('click', async () => {
    const url = window.location.origin + '/verify/' + encodeURIComponent(data.certificateId);
    try { await navigator.clipboard.writeText(url); ui.toast('Verification link copied', 'success'); }
    catch { ui.toast('Copy this URL: ' + url, 'info', { duration: 8000 }); }
  });

  copyIdBtn?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(data.certificateId); ui.toast('Certificate ID copied', 'success'); }
    catch { ui.toast('Copy this ID: ' + data.certificateId, 'info', { duration: 8000 }); }
  });
}

// ---------------------------------------------------------------------------
// Render "not found" / error state
// ---------------------------------------------------------------------------
function renderNotFound(message, id) {
  const html =
    '<div class="verify-banner error">' +
      '<div class="verify-banner-icon">?</div>' +
      '<div class="verify-banner-title">Certificate not found</div>' +
      '<div class="verify-banner-subtitle">' + escapeHtml(message) + '</div>' +
    '</div>' +
    '<div class="verify-search">' +
      (id ? '<p style="font-size:0.875rem;color:#475569;margin-bottom:1rem;">No certificate exists with ID <strong style="font-family:monospace;">' + escapeHtml(id) + '</strong>. Double-check the ID printed on the certificate.</p>' : '') +
      '<form id="verifyForm" novalidate>' +
        '<div class="field">' +
          '<label class="label" for="certInput">Certificate ID</label>' +
          '<input class="input" id="certInput" type="text" placeholder="MQ-2026-ABCDEF" autocapitalize="characters" autocomplete="off" />' +
          '<p class="help">Enter the ID shown on the certificate, or scan the QR code on the PDF.</p>' +
        '</div>' +
        '<button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem;">Verify certificate</button>' +
      '</form>' +
    '</div>';

  document.getElementById('result').innerHTML = html;
  document.getElementById('result').style.display = 'block';
  document.getElementById('loading').style.display = 'none';

  document.getElementById('verifyForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('certInput');
    const value = (input.value || '').trim().toUpperCase();
    if (!value) { ui.toast('Enter a certificate ID', 'warning'); return; }
    window.location.href = '/verify/' + encodeURIComponent(value);
  });
  document.getElementById('certInput')?.focus();
}

// ---------------------------------------------------------------------------
// Fetch and render
// ---------------------------------------------------------------------------
async function verifyById(id) {
  try {
    const res = await fetch('/api/certificates/verify/' + encodeURIComponent(id), {
      headers: { Accept: 'application/json' },
    });
    const body = await res.json();

    if (res.status === 404) {
      renderNotFound('No certificate exists with this ID.', id);
      return;
    }
    if (!res.ok) {
      renderNotFound(body?.error?.message || 'Could not verify this certificate.', id);
      return;
    }
    renderResult(body.data);
  } catch (err) {
    renderNotFound('Could not reach the verification service. Please try again.', id);
  }
}

function init() {
  const id = extractCertId();
  if (id) {
    verifyById(id);
  } else {
    renderNotFound('Enter a certificate ID to verify it.', null);
  }
}

window.MQ = window.MQ || {};
window.MQ.verify = { init };

})();