'use strict';

(function () {

const { api, ui } = window.MQ;

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

async function downloadPdf(certificateId) {
  try {
    const token = window.MQ.api.getAccessToken();
    const res = await fetch('/api/certificates/' + certificateId + '/pdf', {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = certificateId + '.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.toast('Downloaded', 'success');
  } catch (err) {
    ui.toast(err.message || 'Download failed', 'error');
  }
}

async function init() {
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  if (!id) {
    ui.toast('No certificate selected', 'error');
    setTimeout(() => { location.href = '/certificates.html'; }, 800);
    return;
  }

  try {
    const res = await api.get('/certificates/' + encodeURIComponent(id));
    const c = res.data.certificate;

    document.getElementById('certHolder').textContent = c.holderName;
    document.getElementById('certExam').textContent = c.examinationTitle;
    document.getElementById('certScore').textContent = Number(c.score || 0).toFixed(1) + '%';
    document.getElementById('certGrade').textContent = (c.grade || '').toUpperCase();
    document.getElementById('certDate').textContent = formatDate(c.issuedAt);
    document.getElementById('certIdLabel').textContent = c.certificateId;
    document.getElementById('certSignatory').textContent = c.signatory || 'MedQuest AI Academic Board';

    if (c.status === 'revoked') {
      document.getElementById('revokeBanner').style.display = 'flex';
      document.getElementById('revokeReason').textContent = c.revokedReason || 'This certificate has been revoked.';
    }

    document.getElementById('downloadBtn').addEventListener('click', () => downloadPdf(c.certificateId));

    document.getElementById('shareBtn').addEventListener('click', async () => {
      const base = window.location.origin;
      const url = base + '/verify/' + c.certificateId;
      try {
        await navigator.clipboard.writeText(url);
        ui.toast('Verification link copied to clipboard', 'success');
      } catch {
        ui.toast('Copy this link: ' + url, 'info', { duration: 6000 });
      }
    });

    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
  } catch (err) {
    console.error('[certificate] init failed:', err);
    ui.toast(err.message || 'Failed to load certificate', 'error');
    setTimeout(() => { location.href = '/certificates.html'; }, 1500);
  }
}

window.MQ = window.MQ || {};
window.MQ.certificate = { init };

})();