'use strict';

(function () {

const { api, ui } = window.MQ;

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function downloadPdf(certificateId) {
  try {
    const token = window.MQ.api.getAccessToken();
    const res = await fetch('/api/certificates/' + certificateId + '/pdf', {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!res.ok) throw new Error('Download failed (' + res.status + ')');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = certificateId + '.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.toast('Certificate downloaded', 'success');
  } catch (err) {
    ui.toast(err.message || 'Could not download certificate', 'error');
  }
}

function renderGallery(certs) {
  const grid = document.getElementById('certGrid');
  const empty = document.getElementById('empty');

  if (!certs || certs.length === 0) {
    grid.style.display = 'none';
    empty.style.display = 'flex';
    return;
  }

  grid.innerHTML = certs.map((c) => {
    const revoked = c.status === 'revoked';
    const grade = (c.grade || '').toUpperCase();
    return '<div class="cert-card ' + (revoked ? 'revoked' : '') + '">' +
      '<div class="cert-id-row">' +
      '<span class="cert-id">' + ui.escapeHtml(c.certificateId) + '</span>' +
      '<span class="cert-score">' + Number(c.score || 0).toFixed(0) + '%</span>' +
      '</div>' +
      '<div class="cert-title">' + ui.escapeHtml(c.examinationTitle || 'Exam') + '</div>' +
      '<div class="cert-meta">' +
      (c.departmentName ? '<span>' + ui.escapeHtml(c.departmentName) + '</span>' : '') +
      (grade ? '<span>' + grade + '</span>' : '') +
      '<span>' + formatDate(c.issuedAt) + '</span>' +
      '</div>' +
      '<div class="cert-actions">' +
      '<a href="/certificate.html?id=' + encodeURIComponent(c.certificateId) + '" class="btn btn-ghost btn-sm">View</a>' +
      (revoked
        ? '<span class="badge badge-error" style="align-self:center;">Revoked</span>'
        : '<button type="button" class="btn btn-primary btn-sm" data-download="' + ui.escapeHtml(c.certificateId) + '">Download PDF</button>') +
      '</div>' +
      '</div>';
  }).join('');

  grid.querySelectorAll('[data-download]').forEach((btn) => {
    btn.addEventListener('click', () => downloadPdf(btn.dataset.download));
  });
}

async function init() {
  try {
    const res = await api.get('/certificates');
    const certs = res.data.certificates || [];
    renderGallery(certs);
    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
    document.getElementById('content').classList.add('animate-fade-in');
  } catch (err) {
    console.error('[certificates] init failed:', err);
    ui.toast(err.message || 'Failed to load certificates', 'error');
  }
}

window.MQ = window.MQ || {};
window.MQ.certificates = { init, downloadPdf };

})();