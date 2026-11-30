'use strict';

(function () {

const { api, ui } = window.MQ;

const CATEGORY_LABELS = {
  milestone: '🎯 Milestones',
  performance: '⭐ Performance',
  consistency: '🔥 Consistency',
  special: '🏆 Special',
};

const ICON_MAP = {
  'footprint': '👣',
  'repeat': '🔁',
  'book-open': '📖',
  'check-circle': '✅',
  'star': '⭐',
  'award': '🏅',
  'zap': '⚡',
  'flame': '🔥',
  'trophy': '🏆',
  'certificate': '📜',
  'stack': '📚',
  'target': '🎯',
  'medal': '🏅',
};

function groupByCategory(achievements) {
  const groups = {};
  for (const a of achievements) {
    const cat = a.category || 'special';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(a);
  }
  return groups;
}

function renderSummary(achievements) {
  const total = achievements.length;
  const earned = achievements.filter((a) => a.earned).length;
  const pct = total > 0 ? Math.round((earned / total) * 100) : 0;

  document.getElementById('achSummaryText').innerHTML =
    `<span style="font-size:2rem;font-weight:800;">${earned}</span> <span style="opacity:0.7;">of</span> <span style="font-size:2rem;font-weight:800;">${total}</span> earned`;
  document.getElementById('achSummaryProgress').style.width = pct + '%';
  document.getElementById('achSummaryPct').textContent = pct + '% complete';
}

function renderCard(a) {
  const icon = ICON_MAP[a.icon] || '🏅';
  const cls = a.earned ? 'earned' : 'locked';
  return `
    <div class="ach-card ${cls}">
      <div class="ach-icon">${icon}</div>
      <div class="ach-content">
        <div class="ach-name">${ui.escapeHtml(a.name)}</div>
        <div class="ach-desc">${ui.escapeHtml(a.description)}</div>
        ${a.earned
          ? '<div class="ach-earned-badge">Earned ✓</div>'
          : `<div class="ach-criteria">${ui.escapeHtml(a.criteria || '')}</div>`
        }
      </div>
    </div>
  `;
}

function render(achievements) {
  renderSummary(achievements);

  const groups = groupByCategory(achievements);
  const container = document.getElementById('achContainer');
  const categories = ['milestone', 'performance', 'consistency', 'special'];

  container.innerHTML = categories
    .filter((c) => groups[c] && groups[c].length > 0)
    .map((cat) => {
      const list = groups[cat];
      const earned = list.filter((a) => a.earned).length;
      return `
        <section class="ach-category">
          <h2 class="ach-category-title">
            ${CATEGORY_LABELS[cat] || cat}
            <span class="ach-category-count">${earned} / ${list.length}</span>
          </h2>
          <div class="ach-grid">
            ${list.map(renderCard).join('')}
          </div>
        </section>
      `;
    }).join('');
}

async function init() {
  try {
    const res = await api.get('/achievements');
    const achievements = res.data.achievements || [];
    render(achievements);
    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
    document.getElementById('content').classList.add('animate-fade-in');
  } catch (err) {
    ui.toast(err.message || 'Failed to load achievements', 'error');
  }
}

window.MQ = window.MQ || {};
window.MQ.achievements = { init };

})();