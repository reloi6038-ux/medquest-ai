'use strict';

(function () {

const { api, ui } = window.MQ;

const state = {
  view: 'deck',        // deck | review | complete
  stats: null,
  cards: [],           // due cards in current session
  index: 0,
  revealed: false,
  sessionStats: { again: 0, hard: 0, good: 0, easy: 0, total: 0 },
  cardList: [],
  cardListPage: 1,
  cardListTotal: 0,
  cardListState: '',
};

const RATING_KEYS = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };

// ---------------------------------------------------------------------------
// Deck view (default)
// ---------------------------------------------------------------------------
async function renderDeck() {
  state.view = 'deck';
  const stats = state.stats;
  const hasDue = stats.dueToday > 0;

  const container = document.getElementById('content');
  container.innerHTML = `
    <div class="page-head">
      <div class="page-head-text">
        <h1>Flashcards</h1>
        <p>Spaced repetition for your missed answers — review cards when they're due.</p>
      </div>
      <a href="/settings.html" class="btn btn-ghost">Settings</a>
    </div>

    <div class="fc-deck-header">
      <div class="fc-deck-header-inner">
        <h2 class="fc-deck-title">${hasDue ? stats.dueToday + ' card' + (stats.dueToday === 1 ? '' : 's') + ' due today' : 'All caught up!'}</h2>
        <p class="fc-deck-subtitle">${hasDue ? 'Review them now to keep your knowledge fresh.' : 'Come back tomorrow for your next batch.'}</p>

        <div class="fc-deck-stats">
          <div class="fc-deck-stat"><div class="fc-deck-stat-value">${stats.total}</div><div class="fc-deck-stat-label">Total cards</div></div>
          <div class="fc-deck-stat"><div class="fc-deck-stat-value">${stats.byState.new}</div><div class="fc-deck-stat-label">New</div></div>
          <div class="fc-deck-stat"><div class="fc-deck-stat-value">${stats.youngCards}</div><div class="fc-deck-stat-label">Learning</div></div>
          <div class="fc-deck-stat"><div class="fc-deck-stat-value">${stats.matureCards}</div><div class="fc-deck-stat-label">Mature</div></div>
        </div>

        <button class="fc-start-btn" id="startBtn" ${!hasDue ? 'disabled' : ''}>
          ${hasDue ? '▶ Start review (' + stats.dueToday + ')' : 'No cards due'}
        </button>
      </div>
    </div>

    <div id="cardListSection"></div>
  `;

  document.getElementById('startBtn').addEventListener('click', startSession);
  await renderCardList();
}

async function renderCardList() {
  const params = { page: state.cardListPage, limit: 20 };
  if (state.cardListState) params.state = state.cardListState;

  try {
    const res = await api.get('/flashcards?' + new URLSearchParams(params).toString());
    state.cardList = res.data.cards || [];
    state.cardListTotal = res.data.total || 0;
    renderCardListUI();
  } catch (err) {
    ui.toast('Could not load cards: ' + err.message, 'error');
  }
}

function renderCardListUI() {
  const section = document.getElementById('cardListSection');
  if (!section) return;

  if (state.cardList.length === 0) {
    section.innerHTML = `
      <div class="fc-empty">
        <div class="fc-empty-icon">📚</div>
        <div class="fc-empty-title">No flashcards yet</div>
        <p class="fc-empty-text">Wrong answers from your exams are added automatically. Take an exam to build your deck.</p>
        <a href="/departments.html" class="btn btn-primary">Take an exam</a>
      </div>
    `;
    return;
  }

  const totalPages = Math.max(1, Math.ceil(state.cardListTotal / 20));

  section.innerHTML = `
    <div style="display:flex;align-items:center;gap:.75rem;margin-bottom:1rem;flex-wrap:wrap;">
      <h3 style="font-size:1.125rem;font-weight:600;color:var(--navy);margin:0;">Your cards (${state.cardListTotal})</h3>
      <select class="select" id="stateFilter" style="max-width:200px;margin-left:auto;">
        <option value="" ${!state.cardListState ? 'selected' : ''}>All states</option>
        <option value="new" ${state.cardListState === 'new' ? 'selected' : ''}>New</option>
        <option value="learning" ${state.cardListState === 'learning' ? 'selected' : ''}>Learning</option>
        <option value="review" ${state.cardListState === 'review' ? 'selected' : ''}>Review</option>
        <option value="relearning" ${state.cardListState === 'relearning' ? 'selected' : ''}>Relearning</option>
        <option value="suspended" ${state.cardListState === 'suspended' ? 'selected' : ''}>Suspended</option>
      </select>
    </div>

    <div class="fc-card-list">
      ${state.cardList.map((c) => {
        const q = c.question || {};
        const spec = q.specialty ? q.specialty.name : '—';
        const diff = q.difficulty || '';
        const suspended = c.state === 'suspended';
        return `
          <div class="fc-list-item ${suspended ? 'suspended' : ''}">
            <div class="fc-list-q">
              ${ui.escapeHtml((q.text || '').slice(0, 120))}${(q.text || '').length > 120 ? '…' : ''}
              <small>${ui.escapeHtml(spec)} · ${ui.escapeHtml(diff)}</small>
            </div>
            <div class="fc-list-meta">
              <span class="fc-badge ${c.state}">${c.state}</span>
            </div>
            <div class="fc-list-actions">
              <button class="btn btn-ghost btn-sm" data-suspend="${c._id}" data-suspended="${suspended}">${suspended ? 'Unsuspend' : 'Suspend'}</button>
              <button class="btn btn-ghost btn-sm" data-delete="${c._id}" style="color:var(--error);">Delete</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    ${totalPages > 1 ? `
      <div style="display:flex;justify-content:center;gap:.75rem;margin-top:1.5rem;">
        <button class="btn btn-ghost btn-sm" id="prevPage" ${state.cardListPage <= 1 ? 'disabled' : ''}>← Prev</button>
        <span style="padding:.5rem 1rem;color:var(--slate-600);font-size:.875rem;">Page ${state.cardListPage} of ${totalPages}</span>
        <button class="btn btn-ghost btn-sm" id="nextPage" ${state.cardListPage >= totalPages ? 'disabled' : ''}>Next →</button>
      </div>
    ` : ''}
  `;

  document.getElementById('stateFilter').addEventListener('change', (e) => {
    state.cardListState = e.target.value;
    state.cardListPage = 1;
    renderCardList();
  });

  section.querySelectorAll('[data-suspend]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const suspended = btn.dataset.suspended === 'true';
      try {
        await api.patch('/flashcards/' + btn.dataset.suspend + '/suspend', { suspended: !suspended });
        ui.toast(suspended ? 'Card resumed' : 'Card suspended', 'success');
        await refreshStats();
        await renderCardList();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
  });

  section.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await ui.showModal({ title: 'Delete card?', bodyText: 'This card will be permanently removed from your deck.', confirmText: 'Delete', danger: true });
      if (!ok) return;
      try {
        await api.delete('/flashcards/' + btn.dataset.delete);
        ui.toast('Deleted', 'success');
        await refreshStats();
        await renderCardList();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
  });

  const prevBtn = document.getElementById('prevPage');
  const nextBtn = document.getElementById('nextPage');
  if (prevBtn) prevBtn.addEventListener('click', () => { state.cardListPage -= 1; renderCardList(); });
  if (nextBtn) nextBtn.addEventListener('click', () => { state.cardListPage += 1; renderCardList(); });
}

// ---------------------------------------------------------------------------
// Review session
// ---------------------------------------------------------------------------
async function startSession() {
  try {
    const res = await api.get('/flashcards/due?limit=100');
    state.cards = res.data.cards || [];
    if (state.cards.length === 0) { ui.toast('No cards due', 'info'); return; }

    state.index = 0;
    state.revealed = false;
    state.sessionStats = { again: 0, hard: 0, good: 0, easy: 0, total: 0 };
    state.view = 'review';
    renderReview();
  } catch (err) {
    ui.toast('Could not load cards: ' + err.message, 'error');
  }
}

function renderReview() {
  const card = state.cards[state.index];
  if (!card) { renderComplete(); return; }

  const q = card.question || {};
  const correctOption = (q.options || []).find((o) => o.isCorrect);
  const correctText = correctOption ? correctOption.label + '. ' + correctOption.text : '—';
  const explanation = (q.explanation && q.explanation.correctReason) || '';
  const specName = q.specialty ? q.specialty.name : '';

  const pct = Math.round(((state.index) / state.cards.length) * 100);

  const container = document.getElementById('content');
  container.innerHTML = `
    <div class="fc-session">
      <div class="fc-progress">
        <span class="fc-progress-text">${state.index + 1} / ${state.cards.length}</span>
        <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        <button class="btn btn-ghost btn-sm" id="exitBtn">Exit</button>
      </div>

      <div class="fc-card ${state.revealed ? 'revealed' : ''}">
        <div class="fc-meta">
          <span class="fc-badge ${card.state}">${card.state}</span>
          ${q.difficulty ? '<span class="fc-badge difficulty">' + ui.escapeHtml(q.difficulty) + '</span>' : ''}
          ${specName ? '<span class="fc-badge difficulty">' + ui.escapeHtml(specName) + '</span>' : ''}
        </div>

        <div class="fc-question">${ui.escapeHtml(q.text || '')}</div>

        ${state.revealed ? `
          <div class="fc-answer-area">
            <div class="fc-answer-label">Correct answer</div>
            <div class="fc-answer-text">${ui.escapeHtml(correctText)}</div>
            ${explanation ? '<div class="fc-explanation"><strong>Why:</strong> ' + ui.escapeHtml(explanation) + '</div>' : ''}
          </div>

          <div class="fc-rating-bar">
            <button class="fc-rating-btn again" data-rating="again"><span class="key">1</span>Again</button>
            <button class="fc-rating-btn hard" data-rating="hard"><span class="key">2</span>Hard</button>
            <button class="fc-rating-btn good" data-rating="good"><span class="key">3</span>Good</button>
            <button class="fc-rating-btn easy" data-rating="easy"><span class="key">4</span>Easy</button>
          </div>
        ` : `
          <button class="fc-reveal-btn" id="revealBtn">Show answer</button>
        `}
      </div>

      <div style="text-align:center;color:var(--slate-600);font-size:.8rem;">
        ${state.revealed
          ? 'Rate your recall — press 1–4 or click a button'
          : 'Think about the answer, then press Space or click "Show answer"'}
      </div>
    </div>
  `;

  if (state.revealed) {
    container.querySelectorAll('[data-rating]').forEach((btn) => {
      btn.addEventListener('click', () => submitRating(btn.dataset.rating));
    });
  } else {
    document.getElementById('revealBtn').addEventListener('click', () => {
      state.revealed = true;
      renderReview();
    });
  }

  document.getElementById('exitBtn').addEventListener('click', async () => {
    const ok = await ui.showModal({ title: 'Exit review?', bodyText: 'Your progress on reviewed cards is saved. Cards you haven\'t reviewed will stay due.', confirmText: 'Exit', cancelText: 'Keep reviewing' });
    if (ok) { await backToDeck(); }
  });

  // Focus for keyboard nav
  document.body.focus();
}

async function submitRating(rating) {
  const card = state.cards[state.index];
  if (!card) return;

  state.sessionStats[rating] += 1;
  state.sessionStats.total += 1;

  try {
    await api.post('/flashcards/' + card._id + '/review', { rating });
  } catch (err) {
    ui.toast('Failed to save: ' + err.message, 'error');
  }

  state.index += 1;
  state.revealed = false;
  if (state.index >= state.cards.length) {
    renderComplete();
  } else {
    renderReview();
  }
}

function renderComplete() {
  state.view = 'complete';
  const s = state.sessionStats;
  const total = s.total || 1;
  const container = document.getElementById('content');
  container.innerHTML = `
    <div class="fc-session">
      <div class="fc-complete">
        <div class="fc-complete-icon">🎉</div>
        <div class="fc-complete-title">Session complete!</div>
        <p class="fc-complete-text">You reviewed ${s.total} card${s.total === 1 ? '' : 's'}. Great work!</p>

        <div class="fc-session-stats">
          <div class="fc-session-stat"><div class="fc-session-stat-value" style="color:var(--error);">${s.again}</div><div class="fc-session-stat-label">Again</div></div>
          <div class="fc-session-stat"><div class="fc-session-stat-value" style="color:var(--warning);">${s.hard}</div><div class="fc-session-stat-label">Hard</div></div>
          <div class="fc-session-stat"><div class="fc-session-stat-value" style="color:var(--teal);">${s.good}</div><div class="fc-session-stat-label">Good</div></div>
          <div class="fc-session-stat"><div class="fc-session-stat-value" style="color:var(--success);">${s.easy}</div><div class="fc-session-stat-label">Easy</div></div>
        </div>

        <div style="display:flex;gap:.5rem;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-primary" id="backBtn">Back to deck</button>
          <a href="/dashboard.html" class="btn btn-ghost">Dashboard</a>
        </div>
      </div>
    </div>
  `;

  document.getElementById('backBtn').addEventListener('click', backToDeck);
}

// ---------------------------------------------------------------------------
// Navigation & init
// ---------------------------------------------------------------------------
async function backToDeck() {
  state.view = 'deck';
  state.cards = [];
  state.index = 0;
  state.sessionStats = { again: 0, hard: 0, good: 0, easy: 0, total: 0 };
  await refreshStats();
  await renderDeck();
}

async function refreshStats() {
  try {
    const res = await api.get('/flashcards/stats');
    state.stats = res.data;
  } catch (err) { console.error(err); }
}

async function init() {
  await refreshStats();
  await renderDeck();
  document.getElementById('loading').style.display = 'none';
  document.getElementById('content').style.display = 'block';

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (state.view !== 'review') return;
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;

    if (!state.revealed) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        state.revealed = true;
        renderReview();
      }
    } else {
      const rating = RATING_KEYS[e.key];
      if (rating) {
        e.preventDefault();
        submitRating(rating);
      }
    }
  });
}

window.MQ = window.MQ || {};
window.MQ.flashcards = { init, state, refreshStats };

})();