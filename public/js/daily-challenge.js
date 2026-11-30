'use strict';

(function () {

const { api, ui } = window.MQ;

async function init() {
  try {
    const res = await api.get('/daily-challenge/today');
    const { examination, created } = res.data;

    document.getElementById('dcDate').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    document.getElementById('dcTitle').textContent = examination.title || "Today's Daily Challenge";
    document.getElementById('dcQuestions').textContent = examination.totalQuestions;
    document.getElementById('dcMinutes').textContent = Math.round((examination.durationSeconds || 600) / 60);

    const sourceBadge = examination.source === 'ai_on_demand' || examination.source === 'ai_fallback_curated'
      ? '<span class="badge badge-mint" style="margin-left:8px;">AI-generated</span>'
      : '<span class="badge badge-mint" style="margin-left:8px;">Curated</span>';

    document.getElementById('dcSource').innerHTML = sourceBadge;

    if (examination.completed) {
      document.getElementById('dcStatus').innerHTML = `
        <div style="font-size:1.5rem;margin-bottom:0.5rem;">✅</div>
        <div style="font-size:1.125rem;font-weight:600;margin-bottom:0.25rem;">You completed today's challenge</div>
        <p style="color:var(--mint-200);margin-bottom:1rem;">Come back tomorrow for a fresh challenge.</p>
        <a href="/dashboard.html" class="btn btn-primary">Back to dashboard</a>
      `;
    } else {
      document.getElementById('dcStatus').innerHTML = `
        <a href="/exam.html?examId=${examination._id}" class="btn btn-primary btn-lg">
          Start today's challenge
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </a>
      `;
    }

    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
  } catch (err) {
    ui.toast(err.message || 'Failed to load daily challenge', 'error');
    document.getElementById('loading').innerHTML = `<div class="empty"><div class="empty-title">Could not load challenge</div><p class="empty-text">${ui.escapeHtml(err.message || 'Please try again.')}</p><a href="/dashboard.html" class="btn btn-primary">Back to dashboard</a></div>`;
  }
}

window.MQ = window.MQ || {};
window.MQ.dailyChallenge = { init };

})();