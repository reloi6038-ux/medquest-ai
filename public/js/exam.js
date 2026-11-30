'use strict';

(function () {

const { api, ui } = window.MQ;

const state = {
  examId: null,
  attemptId: null,
  exam: null,
  questions: [],
  answers: {},          // { questionId: [optionId, ...] }
  flagged: {},          // { questionId: bool }
  currentIndex: 0,
  timeOffset: 0,        // serverNow - clientNow (ms)
  timer: null,
  submitting: false,
  saveInFlight: {},     // { questionId: bool } to prevent duplicate saves
};

// ---------------------------------------------------------------------------
// Time sync
// ---------------------------------------------------------------------------
async function syncServerTime() {
  try {
    const start = Date.now();
    const res = await fetch('/api/health', { cache: 'no-store' });
    const end = Date.now();
    const body = await res.json();
    const serverNow = new Date(body.data.timestamp).getTime();
    const clientMid = (start + end) / 2;
    state.timeOffset = serverNow - clientMid;
  } catch {
    state.timeOffset = 0;
  }
}

function serverNow() { return Date.now() + state.timeOffset; }

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function init() {
  const params = new URLSearchParams(location.search);
  state.examId = params.get('examId');

  if (!state.examId) {
    ui.toast('No exam selected', 'error');
    setTimeout(() => location.href = '/dashboard.html', 800);
    return;
  }

  await syncServerTime();

  try {
    // Start or resume attempt
    const startRes = await api.post(`/examinations/${state.examId}/start`, {});
    const attempt = startRes.data.attempt;

    if (attempt.status !== 'in_progress') {
      // Already submitted (e.g., resumed after expiry)
      ui.toast('This exam has already been submitted. Redirecting to results…', 'info');
      setTimeout(() => location.href = `/results.html?attempt=${attempt.id}`, 900);
      return;
    }

    state.attemptId = attempt.id;

    // Fetch exam view
    const examRes = await api.get(`/examinations/${state.examId}`);
    state.exam = examRes.data.examination;
    state.questions = state.exam.questions;

    // Fetch attempt to restore saved answers
    const attemptRes = await api.get(`/attempts/${state.attemptId}`);
    const savedAttempt = attemptRes.data.attempt;
    if (Array.isArray(savedAttempt.answers)) {
      for (const a of savedAttempt.answers) {
        state.answers[a.questionId] = a.selectedOptionIds || [];
        if (a.flaggedForReview) state.flagged[a.questionId] = true;
      }
    }
    if (typeof savedAttempt.currentQuestionIndex === 'number') {
      state.currentIndex = Math.min(savedAttempt.currentQuestionIndex, state.questions.length - 1);
    }

    render();
    startTimer();

  } catch (err) {
    console.error('[exam] init failed:', err);
    ui.toast(err.message || 'Failed to load exam', 'error');
    setTimeout(() => location.href = '/dashboard.html', 1500);
  }
}

// ---------------------------------------------------------------------------
// Timer
// ---------------------------------------------------------------------------
function startTimer() {
  updateTimer();
  state.timer = setInterval(updateTimer, 1000);
}

function updateTimer() {
  if (!state.exam || !state.exam.expiresAt) return;
  const remainingMs = new Date(state.exam.expiresAt).getTime() - serverNow();
  const remaining = Math.max(0, Math.floor(remainingMs / 1000));

  const el = document.getElementById('examTimer');
  if (el) {
    el.textContent = formatTime(remaining);
    if (remaining <= 60) el.classList.add('low');
    else el.classList.remove('low');
  }

  if (remaining <= 0 && !state.submitting) {
    clearInterval(state.timer);
    autoSubmit();
  }
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function render() {
  const q = state.questions[state.currentIndex];
  if (!q) return;

  document.getElementById('examTitle').textContent = state.exam.title || 'Exam';

  const answeredCount = state.questions.filter((x) => (state.answers[x.id] || []).length > 0).length;
  const pct = (answeredCount / state.questions.length) * 100;

  document.getElementById('progressText').textContent = `${answeredCount} of ${state.questions.length} answered`;
  document.getElementById('progressFill').style.width = `${pct}%`;

  document.getElementById('questionNum').textContent = `Question ${state.currentIndex + 1} of ${state.questions.length}`;
  document.getElementById('questionDiff').textContent = q.difficulty || '';
  document.getElementById('questionText').textContent = q.text;

  const selectedIds = state.answers[q.id] || [];
  const isMultiple = q.type === 'multiple_response';

  const optionListEl = document.getElementById('optionList');
  optionListEl.innerHTML = q.options.map((opt) => {
    const isSelected = selectedIds.includes(opt.id);
    return `<button type="button" class="option ${isSelected ? 'selected' : ''}" data-option-id="${opt.id}">
      <span class="option-label">${ui.escapeHtml(opt.label)}</span>
      <span class="option-text">${ui.escapeHtml(opt.text)}</span>
    </button>`;
  }).join('');

  optionListEl.querySelectorAll('.option').forEach((btn) => {
    btn.addEventListener('click', () => onOptionClick(q.id, btn.dataset.optionId, isMultiple));
  });

  // Flag button state
  const flagBtn = document.getElementById('flagBtn');
  if (state.flagged[q.id]) {
    flagBtn.classList.add('btn-secondary');
    flagBtn.classList.remove('btn-ghost');
    flagBtn.innerHTML = '⚑ Flagged';
  } else {
    flagBtn.classList.remove('btn-secondary');
    flagBtn.classList.add('btn-ghost');
    flagBtn.innerHTML = '⚐ Flag for review';
  }

  // Prev/next state
  document.getElementById('prevBtn').disabled = state.currentIndex === 0;
  document.getElementById('nextBtn').disabled = state.currentIndex === state.questions.length - 1;

  renderNav();
}

function renderNav() {
  const navEl = document.getElementById('questionNav');
  navEl.innerHTML = state.questions.map((q, i) => {
    const answered = (state.answers[q.id] || []).length > 0;
    const flagged = state.flagged[q.id];
    const current = i === state.currentIndex;
    const classes = ['q-nav-btn'];
    if (answered) classes.push('answered');
    if (flagged) classes.push('flagged');
    if (current) classes.push('current');
    return `<button type="button" class="${classes.join(' ')}" data-index="${i}">${i + 1}</button>`;
  }).join('');

  navEl.querySelectorAll('.q-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentIndex = Number(btn.dataset.index);
      render();
    });
  });
}

// ---------------------------------------------------------------------------
// Answer saving
// ---------------------------------------------------------------------------
async function onOptionClick(questionId, optionId, isMultiple) {
  const q = state.questions.find((x) => x.id === questionId);
  if (!q) return;

  let selected = [...(state.answers[questionId] || [])];

  if (isMultiple) {
    if (selected.includes(optionId)) selected = selected.filter((x) => x !== optionId);
    else selected.push(optionId);
  } else {
    selected = selected.includes(optionId) ? [] : [optionId];
  }

  state.answers[questionId] = selected;
  render();
  await saveAnswer(questionId, selected, state.flagged[questionId] || false);
}

async function toggleFlag() {
  const q = state.questions[state.currentIndex];
  if (!q) return;
  state.flagged[q.id] = !state.flagged[q.id];
  render();
  await saveAnswer(q.id, state.answers[q.id] || [], state.flagged[q.id]);
}

async function saveAnswer(questionId, selectedOptionIds, flaggedForReview) {
  if (state.saveInFlight[questionId]) {
    // Coalesce: wait for the previous request to finish then retry with latest state
    setTimeout(() => saveAnswer(questionId, selectedOptionIds, flaggedForReview), 200);
    return;
  }
  state.saveInFlight[questionId] = true;
  try {
    await api.patch(`/attempts/${state.attemptId}/answer`, {
      questionId,
      selectedOptionIds,
      flaggedForReview,
    });
  } catch (err) {
    if (err.code !== 'ATTEMPT_LOCKED' && err.code !== 'EXAM_EXPIRED') {
      ui.toast(`Save failed: ${err.message}`, 'error');
    }
  } finally {
    state.saveInFlight[questionId] = false;
  }
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
function prev() {
  if (state.currentIndex > 0) { state.currentIndex -= 1; render(); }
}
function next() {
  if (state.currentIndex < state.questions.length - 1) { state.currentIndex += 1; render(); }
}

// ---------------------------------------------------------------------------
// Submit
// ---------------------------------------------------------------------------
async function confirmSubmit() {
  const answeredCount = state.questions.filter((x) => (state.answers[x.id] || []).length > 0).length;
  const unanswered = state.questions.length - answeredCount;
  const flaggedCount = Object.values(state.flagged).filter(Boolean).length;

  const confirmed = await ui.showModal({
    title: 'Submit exam?',
    bodyHTML: `
      <p class="text-sm text-muted">You won't be able to change your answers after submission.</p>
      <div class="submit-summary">
        <div class="submit-summary-stat">
          <div class="submit-summary-value">${answeredCount}</div>
          <div class="submit-summary-label">Answered</div>
        </div>
        <div class="submit-summary-stat">
          <div class="submit-summary-value" style="color:${unanswered > 0 ? 'var(--warning)' : 'var(--navy)'}">${unanswered}</div>
          <div class="submit-summary-label">Unanswered</div>
        </div>
        <div class="submit-summary-stat">
          <div class="submit-summary-value" style="color:${flaggedCount > 0 ? 'var(--warning)' : 'var(--navy)'}">${flaggedCount}</div>
          <div class="submit-summary-label">Flagged</div>
        </div>
      </div>
    `,
    confirmText: 'Submit now',
    cancelText: 'Keep working',
  });

  if (confirmed) await doSubmit();
}

async function doSubmit() {
  if (state.submitting) return;
  state.submitting = true;
  if (state.timer) clearInterval(state.timer);

  const overlay = document.getElementById('submitOverlay');
  if (overlay) overlay.style.display = 'flex';

  try {
    await api.post(`/attempts/${state.attemptId}/submit`, {});
    ui.toast('Exam submitted', 'success');
    setTimeout(() => location.href = `/results.html?attempt=${state.attemptId}`, 500);
  } catch (err) {
    state.submitting = false;
    if (overlay) overlay.style.display = 'none';
    ui.toast(err.message || 'Submission failed', 'error');
    // Restart timer if it wasn't really submitted
    startTimer();
  }
}

async function autoSubmit() {
  ui.toast('Time is up! Submitting your exam…', 'warning', { duration: 2000 });
  await doSubmit();
}

// ---------------------------------------------------------------------------
// Boot bindings
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('prevBtn')?.addEventListener('click', prev);
  document.getElementById('nextBtn')?.addEventListener('click', next);
  document.getElementById('flagBtn')?.addEventListener('click', toggleFlag);
  document.getElementById('submitBtn')?.addEventListener('click', confirmSubmit);

  window.addEventListener('beforeunload', (e) => {
    if (state.submitting) return;
    e.preventDefault();
    e.returnValue = '';
  });

  init();
});

window.MQ = window.MQ || {};
window.MQ.exam = { state, init };

})();