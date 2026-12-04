'use strict';

(function () {

const { api, ui } = window.MQ;

const state = {
  data: null,
  filter: 'all',
  recommendations: null,
};

function formatDuration(seconds) {
  const s = Number(seconds) || 0;
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return m + ':' + String(ss).padStart(2, '0');
}

function renderHero(data) {
  const r = data.result;
  const exam = data.examination;

  document.getElementById('examTitle').textContent = exam.title || 'Exam';
  document.getElementById('scoreValue').textContent = r.percentage.toFixed(1) + '%';

  const badge = document.getElementById('resultBadge');
  badge.textContent = r.passed ? ((r.grade || 'pass').toUpperCase() + ' · PASSED') : 'FAILED';
  badge.classList.add(r.passed ? 'passed' : 'failed');

  // Source badge
  const src = exam.source;
  if (src === 'ai_on_demand' || src === 'ai_fallback_curated') {
    const sb = document.createElement('span');
    sb.className = 'badge badge-mint';
    sb.style.cssText = 'display:inline-block;margin-top:8px;font-size:0.75rem;';
    sb.textContent = src === 'ai_on_demand' ? '🤖 AI-generated exam' : '📚 Curated questions (AI fallback)';
    document.getElementById('examTitle').insertAdjacentElement('afterend', sb);
  }

  document.getElementById('correctCount').textContent = r.correct;
  document.getElementById('incorrectCount').textContent = r.incorrect;
  document.getElementById('unansweredCount').textContent = r.unanswered;
  document.getElementById('timeTaken').textContent = formatDuration(r.timeTakenSeconds);

  if (r.passed) {
    document.getElementById('certCard').style.display = 'flex';
  }

  // Exam meta line
  const meta = [];
  if (exam.department) meta.push(exam.department.name || '');
  if (exam.specialty) meta.push(exam.specialty.name || '');
  meta.push(exam.mode || '');
  const metaEl = document.getElementById('examMeta');
  if (metaEl) metaEl.textContent = meta.filter(Boolean).join(' · ');
}

function renderFilterBar() {
  const questions = state.data.questions;
  const counts = {
    all: questions.length,
    correct: questions.filter((q) => q.isCorrect).length,
    incorrect: questions.filter((q) => q.isAnswered && !q.isCorrect).length,
    unanswered: questions.filter((q) => !q.isAnswered).length,
  };

  const bar = document.getElementById('filterBar');
  bar.innerHTML = ['all', 'correct', 'incorrect', 'unanswered'].map((f) => {
    const labels = { all: 'All', correct: 'Correct', incorrect: 'Incorrect', unanswered: 'Unanswered' };
    const active = state.filter === f ? 'active' : '';
    return '<button type="button" class="filter-btn ' + active + '" data-filter="' + f + '">' +
      labels[f] + ' <span class="filter-count">' + counts[f] + '</span></button>';
  }).join('');

  bar.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      renderFilterBar();
      renderReviewList();
    });
  });
}

function buildOptionsHTML(q) {
  return q.options.map((opt) => {
    const isCorrect = q.correctOptionIds.includes(opt.id);
    const isPlayerSelected = q.playerSelectedIds.includes(opt.id);
    let cls = '';
    let tag = '';
    if (isCorrect && isPlayerSelected) { cls = 'correct'; tag = '✓ Your answer · Correct'; }
    else if (isCorrect) { cls = 'correct'; tag = '✓ Correct answer'; }
    else if (isPlayerSelected) { cls = 'wrong-selected'; tag = '✗ Your answer'; }

    return '<div class="review-option ' + cls + '">' +
      '<div class="review-option-label">' + ui.escapeHtml(opt.label) + '</div>' +
      '<div class="review-option-text">' + ui.escapeHtml(opt.text) + '</div>' +
      (tag ? '<div class="review-option-tag">' + tag + '</div>' : '') +
      '</div>';
  }).join('');
}

function buildExplanationHTML(q) {
  const exp = q.explanation || {};
  const sections = [];

  if (exp.correctReason) {
    sections.push('<div class="explanation-block correct">' +
      '<div class="explanation-label">✓ Why this is correct</div>' +
      '<div class="explanation-text">' + ui.escapeHtml(exp.correctReason) + '</div>' +
      '</div>');
  }

  const wrongReasons = exp.wrongReasons || {};
  for (const label of Object.keys(wrongReasons)) {
    sections.push('<div class="explanation-block wrong">' +
      '<div class="explanation-label">✗ Option ' + ui.escapeHtml(label) + '</div>' +
      '<div class="explanation-text">' + ui.escapeHtml(wrongReasons[label]) + '</div>' +
      '</div>');
  }

  const metaCards = [];
  if (exp.concept) metaCards.push('<div class="meta-card"><div class="meta-card-label">Key concept</div><div class="meta-card-text">' + ui.escapeHtml(exp.concept) + '</div></div>');
  if (exp.clinicalRelevance) metaCards.push('<div class="meta-card"><div class="meta-card-label">Clinical relevance</div><div class="meta-card-text">' + ui.escapeHtml(exp.clinicalRelevance) + '</div></div>');
  if (exp.examTip) metaCards.push('<div class="meta-card"><div class="meta-card-label">Exam tip</div><div class="meta-card-text">' + ui.escapeHtml(exp.examTip) + '</div></div>');
  if (metaCards.length) {
    sections.push('<div class="explanation-meta">' + metaCards.join('') + '</div>');
  }

  if (Array.isArray(exp.furtherReading) && exp.furtherReading.length) {
    sections.push('<div class="explanation-section" style="margin-top:1rem;">' +
      '<div class="explanation-label">📚 Further reading</div>' +
      '<ul class="further-reading">' + exp.furtherReading.map((r) => '<li>' + ui.escapeHtml(r) + '</li>').join('') + '</ul>' +
      '</div>');
  }

  if (!sections.length) return '';

  return '<div class="explanation">' + sections.join('') + '</div>';
}

function buildLearningObjectivesHTML(q) {
  if (!Array.isArray(q.learningObjectives) || q.learningObjectives.length === 0) return '';
  return '<div class="explanation-section" style="margin-top:1rem;">' +
    '<div class="explanation-label">🎯 Learning objectives</div>' +
    '<ul class="learning-objectives">' + q.learningObjectives.map((o) => '<li>' + ui.escapeHtml(o) + '</li>').join('') + '</ul>' +
    '</div>';
}

function renderReviewList() {
  const list = document.getElementById('reviewList');
  const questions = state.data.questions.filter((q) => {
    if (state.filter === 'all') return true;
    if (state.filter === 'correct') return q.isCorrect;
    if (state.filter === 'incorrect') return q.isAnswered && !q.isCorrect;
    if (state.filter === 'unanswered') return !q.isAnswered;
    return true;
  });

  if (questions.length === 0) {
    list.innerHTML = '<div class="filter-empty">No questions match this filter.</div>';
    return;
  }

  list.innerHTML = questions.map((q) => {
    const idx = state.data.questions.indexOf(q);
    const status = q.isCorrect ? 'correct' : (q.isAnswered ? 'incorrect' : 'unanswered');
    const statusLabel = q.isCorrect ? '✓ Correct' : (q.isAnswered ? '✗ Incorrect' : '— Unanswered');

    const html = '<div class="review-detailed ' + status + '">' +
      '<div class="review-detailed-head">' +
      '<span class="review-q-num">Question ' + (idx + 1) + '</span>' +
      '<span class="review-status-pill ' + status + '">' + statusLabel + '</span>' +
      (q.difficulty ? '<span class="question-difficulty">' + ui.escapeHtml(q.difficulty) + '</span>' : '') +
      '</div>' +
      '<div class="review-q-text">' + ui.escapeHtml(q.text) + '</div>' +
      '<div class="review-options">' + buildOptionsHTML(q) + '</div>' +
      buildExplanationHTML(q) +
      buildLearningObjectivesHTML(q) +
      '</div>';

    return html;
  }).join('');
}

function renderRecommendations(rec) {
  const container = document.getElementById('aiRecommendations');
  if (!rec) { container.innerHTML = ''; return; }

  let html = '';
  if (rec.summary) {
    html += '<p style="color:var(--mint-200);font-size:0.95rem;margin-bottom:1rem;">' + ui.escapeHtml(rec.summary) + '</p>';
  }

  if (Array.isArray(rec.recommendations) && rec.recommendations.length) {
    html += '<div class="ai-recommendations">';
    for (const r of rec.recommendations) {
      html += '<div class="ai-rec-card">' +
        '<div class="ai-rec-topic">' + ui.escapeHtml(r.topic || '') + '</div>' +
        (r.reason ? '<div class="ai-rec-reason">' + ui.escapeHtml(r.reason) + '</div>' : '') +
        (r.action ? '<div class="ai-rec-action">→ ' + ui.escapeHtml(r.action) + '</div>' : '') +
        '</div>';
    }
    html += '</div>';
  }

  if (Array.isArray(rec.focusAreas) && rec.focusAreas.length) {
    html += '<div style="margin-top:1rem;"><div class="ai-rec-topic" style="font-size:0.85rem;margin-bottom:0.5rem;">Focus areas</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
      rec.focusAreas.map((f) => '<span class="badge badge-mint">' + ui.escapeHtml(f) + '</span>').join('') +
      '</div></div>';
  }

  if (rec.disclaimer) {
    html += '<div class="ai-disclaimer">' + ui.escapeHtml(rec.disclaimer) + '</div>';
  }

  container.innerHTML = html;
}

async function requestRecommendations() {
  const btn = document.getElementById('aiRecommendationsBtn');
  if (!btn) return;

  ui.setLoading(btn, true, 'Analyzing your answers…');
  try {
    const res = await api.post('/results/' + state.data.attempt.id + '/recommendations', {});
    state.recommendations = res.data;
    renderRecommendations(res.data);
    btn.style.display = 'none';
  } catch (err) {
    if (err.code === 'AI_RATE_LIMITED') {
      ui.toast('AI limit reached (20/hour). Try again later.', 'warning');
    } else {
      ui.toast(err.message || 'Could not generate recommendations', 'error');
    }
    ui.setLoading(btn, false);
  }
}

async function init() {
  const params = new URLSearchParams(location.search);
  const attemptId = params.get('attempt');

  if (!attemptId) {
    ui.toast('No attempt specified', 'error');
    setTimeout(() => { location.href = '/dashboard.html'; }, 800);
    return;
  }

  try {
    const res = await api.get('/results/' + attemptId);
    state.data = res.data;

    renderHero(state.data);
    renderFilterBar();
    renderReviewList();

    document.getElementById('aiRecommendationsBtn').addEventListener('click', requestRecommendations);

    // Wire "Add wrong answers to flashcards" button
    const addFlashBtn = document.getElementById('addToFlashcardsBtn');
    if (addFlashBtn) {
      const wrongIds = state.data.questions.filter((q) => q.isAnswered && !q.isCorrect).map((q) => q.questionId);
      if (wrongIds.length === 0) {
        addFlashBtn.style.display = 'none';
      } else {
        addFlashBtn.addEventListener('click', async () => {
          window.MQ.ui.setLoading(addFlashBtn, true, 'Adding…');
          try {
            const r = await api.post('/flashcards/bulk', { questionIds: wrongIds });
            window.MQ.ui.toast(r.data.added + ' added, ' + r.data.skipped + ' already in deck', 'success');
            addFlashBtn.innerHTML = '✓ Added (' + r.data.added + ')';
            addFlashBtn.disabled = true;
          } catch (err) {
            window.MQ.ui.toast(err.message || 'Could not add cards', 'error');
            window.MQ.ui.setLoading(addFlashBtn, false);
          }
        });
      }
    }

    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
    
    // Wire the "Add wrong answers to flashcards" button
    (function wireFlashcardButton() {
      const btn = document.getElementById('addToFlashcardsBtn');
      if (!btn) { console.warn('[results] addToFlashcardsBtn not found in DOM'); return; }
      if (btn.dataset.wired === '1') return;
      btn.dataset.wired = '1';

      const wrongIds = (state.data.questions || [])
        .filter((q) => q.isAnswered && !q.isCorrect && q.questionId)
        .map((q) => q.questionId);

      if (wrongIds.length === 0) {
        btn.style.display = 'none';
        return;
      }

      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner" style="display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin 0.7s linear infinite;margin-right:6px;vertical-align:-2px;"></span> Adding...';
        try {
          const r = await api.post('/flashcards/bulk', { questionIds: wrongIds });
          const added = (r && r.data && r.data.added) || 0;
          const skipped = (r && r.data && r.data.skipped) || 0;
          ui.toast(added + ' added, ' + skipped + ' already in deck', 'success');
          btn.innerHTML = '✓ Added (' + added + ')';
          btn.classList.remove('btn-secondary');
          btn.classList.add('btn-ghost');
        } catch (err) {
          console.error('[results] add to flashcards failed:', err);
          ui.toast(err.message || 'Could not add cards', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    })();

    document.getElementById('content').classList.add('animate-fade-in');
  } catch (err) {
    console.error('[results] init failed:', err);
    ui.toast(err.message || 'Failed to load results', 'error');
    setTimeout(() => { location.href = '/dashboard.html'; }, 1500);
  }
}

window.MQ = window.MQ || {};
window.MQ.results = { state, init, requestRecommendations };

})();