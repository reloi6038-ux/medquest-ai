'use strict';

(function () {

const { api, ui } = window.MQ;

const state = { data: null };

function formatPct(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(1) + '%' : '—';
}

function renderOverview(overview) {
  document.getElementById('statAttempts').textContent = overview.totalAttempts || 0;
  document.getElementById('statPassRate').textContent = formatPct(overview.passRate);
  document.getElementById('statAvg').textContent = formatPct(overview.avgScore);
  document.getElementById('statBest').textContent = formatPct(overview.bestScore);
}

function renderProgressionChart(items) {
  const container = document.getElementById('progressionChart');
  if (!items || items.length === 0) {
    container.innerHTML = '<div class="chart-empty">No exams yet — take one to see your progression.</div>';
    return;
  }

  const w = 500, h = 220;
  const padLeft = 40, padRight = 16, padTop = 20, padBottom = 30;
  const innerW = w - padLeft - padRight;
  const innerH = h - padTop - padBottom;
  const n = items.length;
  const stepX = n > 1 ? innerW / (n - 1) : 0;

  const points = items.map((it, i) => {
    const x = padLeft + (n > 1 ? i * stepX : innerW / 2);
    const y = padTop + innerH - (it.percentage / 100) * innerH;
    return { x, y, pct: it.percentage, passed: it.passed };
  });

  // Grid lines at 0, 25, 50, 75, 100
  const gridLines = [0, 25, 50, 75, 100].map((v) => {
    const y = padTop + innerH - (v / 100) * innerH;
    return '<line class="chart-grid-line" x1="' + padLeft + '" y1="' + y + '" x2="' + (w - padRight) + '" y2="' + y + '" />' +
      '<text class="chart-axis-label" x="' + (padLeft - 6) + '" y="' + (y + 3) + '" text-anchor="end">' + v + '%</text>';
  }).join('');

  const pathD = points.length === 1
    ? ''
    : 'M ' + points.map((p) => p.x + ' ' + p.y).join(' L ');

  const dots = points.map((p) =>
    '<circle class="chart-dot ' + (p.passed ? 'pass' : 'fail') + '" cx="' + p.x + '" cy="' + p.y + '" r="4" />'
  ).join('');

  // X labels (dates), limit to every other if many
  const xLabels = items.map((it, i) => {
    if (n > 6 && i % Math.ceil(n / 6) !== 0) return '';
    const x = padLeft + (n > 1 ? i * stepX : innerW / 2);
    const d = new Date(it.date);
    const label = Number.isNaN(d.getTime()) ? '' : (d.getMonth() + 1) + '/' + d.getDate();
    return '<text class="chart-axis-label" x="' + x + '" y="' + (h - padBottom + 16) + '" text-anchor="middle">' + label + '</text>';
  }).join('');

  container.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
    gridLines +
    (pathD ? '<path class="chart-line" d="' + pathD + '" />' : '') +
    dots +
    xLabels +
    '</svg>';
}

function renderBreakdown(containerId, items, emptyText) {
  const container = document.getElementById(containerId);
  if (!items || items.length === 0) {
    container.innerHTML = '<div class="breakdown-empty">' + ui.escapeHtml(emptyText) + '</div>';
    return;
  }

  container.innerHTML = items.map((it) => {
    const pct = it.percentage || 0;
    let fillCls = '';
    if (pct < 50) fillCls = 'very-low';
    else if (pct < 70) fillCls = 'low';

    return '<div class="breakdown-row">' +
      '<div class="breakdown-name">' + ui.escapeHtml(it.name) + '</div>' +
      '<div class="breakdown-bar"><div class="breakdown-fill ' + fillCls + '" style="width:' + Math.min(100, pct) + '%"></div></div>' +
      '<div class="breakdown-value">' + pct.toFixed(0) + '%</div>' +
      '</div>';
  }).join('');
}

function renderStrengths(strongest, weakest) {
  const strongEl = document.getElementById('strongestList');
  const weakEl = document.getElementById('weakestList');

  if (!strongest || strongest.length === 0) {
    strongEl.innerHTML = '<li style="color:var(--slate-600);">Not enough data yet</li>';
  } else {
    strongEl.innerHTML = strongest.map((s) =>
      '<li><span>' + ui.escapeHtml(s.name) + '</span><span class="strength-pct">' + s.percentage.toFixed(0) + '%</span></li>'
    ).join('');
  }

  if (!weakest || weakest.length === 0) {
    weakEl.innerHTML = '<li style="color:var(--slate-600);">Not enough data yet</li>';
  } else {
    weakEl.innerHTML = weakest.map((s) =>
      '<li><span>' + ui.escapeHtml(s.name) + '</span><span class="strength-pct">' + s.percentage.toFixed(0) + '%</span></li>'
    ).join('');
  }
}

function renderStreak(overview) {
  document.getElementById('streakValue').textContent = overview.attemptsStreak || 0;
}

async function init() {
  try {
    const res = await api.get('/analytics/me');
    state.data = res.data;

    renderOverview(state.data.overview);
    renderProgressionChart(state.data.progression);
    renderBreakdown('deptBreakdown', state.data.byDepartment, 'No department data yet.');
    renderBreakdown('specBreakdown', state.data.bySpecialty, 'No specialty data yet.');
    renderStrengths(state.data.strongest, state.data.weakest);

    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
    document.getElementById('content').classList.add('animate-fade-in');
  } catch (err) {
    console.error('[analytics] init failed:', err);
    ui.toast(err.message || 'Failed to load analytics', 'error');
  }
}

window.MQ = window.MQ || {};
window.MQ.analytics = { state, init };

})();