'use strict';

(function () {

const { api, ui } = window.MQ;

const state = {
  plan: null,
  departments: [],
  specialtiesByDept: {},
  selected: new Set(), // specialty IDs
};

function dateKey(d) {
  return new Date(d).toISOString().slice(0, 10);
}

function humanDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function daysUntil(dateStr) {
  const target = new Date(dateStr);
  target.setUTCHours(0, 0, 0, 0);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

// ---------------------------------------------------------------------------
// Render: no plan → show creation form
// ---------------------------------------------------------------------------
async function renderCreateForm() {
  // Load taxonomy
  const [deptsRes] = await Promise.all([api.get('/departments')]);
  state.departments = deptsRes.data.departments || [];

  // Load all specialties per department in parallel
  const specRequests = state.departments.map((d) => api.get('/specialties/by-department/' + d._id));
  const specResponses = await Promise.all(specRequests);
  state.departments.forEach((d, i) => {
    state.specialtiesByDept[d._id] = specResponses[i].data.specialties || [];
  });

  const container = document.getElementById('content');
  const today = dateKey(new Date());
  const maxDate = dateKey(new Date(Date.now() + 120 * 24 * 60 * 60 * 1000));

  container.innerHTML = `
    <div class="page-head">
      <div class="page-head-text">
        <h1>Create study plan</h1>
        <p>Set your exam date and specialties. We'll build a day-by-day practice schedule.</p>
      </div>
    </div>

    <div class="sp-form-card">
      <div class="field">
        <label class="label" for="titleInput">Plan title</label>
        <input class="input" id="titleInput" type="text" maxlength="200" value="My Study Plan" placeholder="e.g., Cardiology Boards Prep" />
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-top:1rem;">
        <div class="field">
          <label class="label" for="examDateInput">Exam date</label>
          <input class="input" id="examDateInput" type="date" min="${today}" max="${maxDate}" value="${dateKey(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))}" />
          <p class="help">Between today and 120 days from now</p>
        </div>
        <div class="field">
          <label class="label" for="targetInput">Questions per day</label>
          <input class="input" id="targetInput" type="number" min="5" max="100" value="20" />
          <p class="help">5–100</p>
        </div>
      </div>

      <div style="margin-top:2rem;">
        <div class="label" style="margin-bottom:.5rem;">Specialties to cover</div>
        <p class="help" style="margin-bottom:1rem;">Select the specialties you want to study. Each day gets one specialty on rotation.</p>
        <div id="deptBlocks"></div>
      </div>

      <div class="sp-summary-box" id="summaryBox" style="display:none;"></div>

      <div class="flex gap-3" style="margin-top:1.5rem;">
        <button class="btn btn-primary btn-lg" id="generateBtn">Generate plan</button>
        <a href="/dashboard.html" class="btn btn-ghost btn-lg">Cancel</a>
      </div>
    </div>
  `;

  renderDeptBlocks();
  document.getElementById('generateBtn').addEventListener('click', handleCreate);
}

function renderDeptBlocks() {
  const wrap = document.getElementById('deptBlocks');
  wrap.innerHTML = state.departments.map((d) => {
    const specs = state.specialtiesByDept[d._id] || [];
    return `
      <div class="sp-dept-block" data-dept="${d._id}">
        <div class="sp-dept-header">
          <div class="sp-dept-name">
            <input type="checkbox" data-dept-check="${d._id}" style="accent-color:var(--teal);" />
            ${ui.escapeHtml(d.name)}
            <span class="sp-dept-count" data-count="${d._id}">0/${specs.length}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-select-all="${d._id}">Select all</button>
        </div>
        <div class="sp-spec-grid">
          ${specs.map((s) => `
            <label class="sp-spec-check">
              <input type="checkbox" data-spec="${s._id}" data-dept="${d._id}" />
              ${ui.escapeHtml(s.name)}
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  // Wire checkboxes
  wrap.querySelectorAll('[data-spec]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.spec;
      if (cb.checked) state.selected.add(id);
      else state.selected.delete(id);
      updateDeptCounts();
      updateSummary();
    });
  });

  wrap.querySelectorAll('[data-select-all]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const deptId = btn.dataset.selectAll;
      const specs = state.specialtiesByDept[deptId] || [];
      const allSelected = specs.every((s) => state.selected.has(s._id));
      specs.forEach((s) => {
        if (allSelected) state.selected.delete(s._id);
        else state.selected.add(s._id);
      });
      // Re-check the checkboxes
      wrap.querySelectorAll('[data-spec][data-dept="' + deptId + '"]').forEach((cb) => {
        cb.checked = state.selected.has(cb.dataset.spec);
      });
      updateDeptCounts();
      updateSummary();
    });
  });

  wrap.querySelectorAll('[data-dept-check]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const deptId = cb.dataset.deptCheck;
      const specs = state.specialtiesByDept[deptId] || [];
      specs.forEach((s) => {
        if (cb.checked) state.selected.add(s._id);
        else state.selected.delete(s._id);
      });
      wrap.querySelectorAll('[data-spec][data-dept="' + deptId + '"]').forEach((inner) => {
        inner.checked = cb.checked;
      });
      updateDeptCounts();
      updateSummary();
    });
  });
}

function updateDeptCounts() {
  state.departments.forEach((d) => {
    const specs = state.specialtiesByDept[d._id] || [];
    const selectedCount = specs.filter((s) => state.selected.has(s._id)).length;
    const el = document.querySelector('[data-count="' + d._id + '"]');
    if (el) el.textContent = selectedCount + '/' + specs.length;
    const deptCheck = document.querySelector('[data-dept-check="' + d._id + '"]');
    if (deptCheck) {
      deptCheck.checked = selectedCount === specs.length && specs.length > 0;
      deptCheck.indeterminate = selectedCount > 0 && selectedCount < specs.length;
    }
  });
}

function updateSummary() {
  const box = document.getElementById('summaryBox');
  const examDate = document.getElementById('examDateInput').value;
  const target = Number(document.getElementById('targetInput').value) || 20;

  if (state.selected.size === 0 || !examDate) {
    box.style.display = 'none';
    return;
  }

  const days = Math.max(1, daysUntil(examDate) + 1);
  const total = days * target;

  box.style.display = 'block';
  box.innerHTML = `<strong>${days} day${days === 1 ? '' : 's'}</strong> until exam · <strong>${state.selected.size}</strong> specialties · <strong>${total}</strong> questions total planned`;
}

async function handleCreate() {
  const btn = document.getElementById('generateBtn');
  const title = document.getElementById('titleInput').value.trim() || 'My Study Plan';
  const examDate = document.getElementById('examDateInput').value;
  const target = Number(document.getElementById('targetInput').value);
  const specialtyIds = Array.from(state.selected);

  if (specialtyIds.length === 0) { ui.toast('Select at least one specialty', 'warning'); return; }
  if (!examDate) { ui.toast('Pick an exam date', 'warning'); return; }
  if (target < 5 || target > 100) { ui.toast('Daily target must be 5–100', 'warning'); return; }

  ui.setLoading(btn, true, 'Building your plan…');
  try {
    await api.post('/study-plans', { title, examDate, specialtyIds, dailyQuestionTarget: target });
    ui.toast('Study plan created!', 'success');
    await reload();
  } catch (err) {
    ui.toast(err.message || 'Could not create plan', 'error');
    ui.setLoading(btn, false);
  }
}

// ---------------------------------------------------------------------------
// Render: active plan
// ---------------------------------------------------------------------------
function renderPlan() {
  const plan = state.plan;
  const todayKey = dateKey(new Date());
  const todayDay = plan.plan.find((d) => d.date === todayKey);
  const daysLeft = daysUntil(plan.examDate);
  const pct = plan.totalPlanned > 0 ? Math.round((plan.totalCompleted / plan.totalPlanned) * 100) : 0;

  const container = document.getElementById('content');
  container.innerHTML = `
    <div class="sp-hero">
      <div class="sp-hero-inner">
        <h1 class="sp-hero-title">${ui.escapeHtml(plan.title)}</h1>
        <div class="sp-hero-meta">
          <span>Exam on <strong>${humanDate(plan.examDate)}</strong></span>
          <span>${daysLeft > 0 ? daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' left' : 'Exam is today'}</span>
          <span>${plan.plan.length} day${plan.plan.length === 1 ? '' : 's'} · ${plan.plan.length} specialties</span>
        </div>
        <div class="sp-progress-block">
          <div class="sp-progress-label">
            <span>Overall progress</span>
            <span>${plan.totalCompleted} / ${plan.totalPlanned} questions · ${pct}%</span>
          </div>
          <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="sp-hero-actions">
          <button class="btn btn-ghost btn-sm" id="deleteBtn" style="color:#fca5a5;border-color:rgba(255,255,255,0.3);">Delete plan</button>
        </div>
      </div>
    </div>

    ${todayDay ? renderTodayCard(todayDay, plan) : renderNoTodayCard(plan)}

    <div class="page-head" style="margin-top:2rem;">
      <div class="page-head-text">
        <h2 style="font-size:1.25rem;font-weight:600;color:var(--navy);margin:0;">Your schedule</h2>
      </div>
    </div>

    <div class="sp-day-list">
      ${plan.plan.map((d) => renderDayRow(d, todayKey)).join('')}
    </div>
  `;

  document.getElementById('deleteBtn').addEventListener('click', handleDelete);

  // "Start today's practice" button
  const startBtn = document.getElementById('startTodayBtn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      const spec = todayDay.specialtyId;
      const dept = todayDay.departmentId;
      const count = Math.min(10, Math.max(3, todayDay.targetQuestions - todayDay.completedQuestions));
      const duration = count * 120; // 2 minutes per question
      location.href = '/exams/new.html?' + new URLSearchParams({
        deptId: dept._id || dept,
        deptName: dept.name || '',
        specId: spec._id || spec,
        specName: spec.name || '',
      }).toString();
    });
  }
}

function renderTodayCard(day, plan) {
  const spec = day.specialtyId;
  const dept = day.departmentId;
  const pct = Math.min(100, Math.round(((day.completedQuestions || 0) / day.targetQuestions) * 100));
  const specName = spec && spec.name ? spec.name : 'Practice';
  const deptName = dept && dept.name ? dept.name : '';

  if (day.completed) {
    return `
      <div class="sp-today-card" style="border-color:var(--success);">
        <div class="sp-today-badge" style="background:var(--success);">✓ Today complete</div>
        <div class="sp-today-title">${ui.escapeHtml(specName)}</div>
        <div class="sp-today-meta">${ui.escapeHtml(deptName)} · ${day.completedQuestions}/${day.targetQuestions} questions</div>
        <div class="sp-today-complete">You've finished today's plan. Come back tomorrow!</div>
      </div>
    `;
  }

  return `
    <div class="sp-today-card">
      <div class="sp-today-badge">Today's focus</div>
      <div class="sp-today-title">${ui.escapeHtml(specName)}</div>
      <div class="sp-today-meta">${ui.escapeHtml(deptName)} · Target: ${day.targetQuestions} questions</div>
      <div class="sp-today-progress">
        <span>${day.completedQuestions} / ${day.targetQuestions}</span>
        <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        <span>${pct}%</span>
      </div>
      <button class="btn btn-primary btn-lg" id="startTodayBtn">Start today's practice →</button>
    </div>
  `;
}

function renderNoTodayCard(plan) {
  return `
    <div class="sp-today-card" style="border-color:var(--slate-200);">
      <div class="sp-today-badge" style="background:var(--slate-400);">Rest day</div>
      <div class="sp-today-title">No practice scheduled today</div>
      <div class="sp-today-meta">Your next scheduled practice is on ${humanDate(plan.plan.find(d => d.date > dateKey(new Date()))?.date || plan.examDate)}.</div>
    </div>
  `;
}

function renderDayRow(day, todayKey) {
  const isToday = day.date === todayKey;
  const isPast = day.date < todayKey;
  const isFuture = day.date > todayKey;
  const spec = day.specialtyId;
  const dept = day.departmentId;
  const specName = spec && spec.name ? spec.name : 'Practice';
  const deptName = dept && dept.name ? dept.name : '';

  let cls = 'sp-day';
  if (isToday) cls += ' today';
  if (day.completed) cls += ' completed';
  if (isPast && !day.completed) cls += ' missed';

  let status = '';
  if (day.completed) status = '<span class="badge badge-success">✓ Done</span>';
  else if (isPast) status = '<span class="badge badge-warning">Missed</span>';
  else if (isToday) status = '<span class="badge badge-info">Today</span>';
  else status = '<span class="badge" style="background:var(--slate-100);color:var(--slate-600);">Upcoming</span>';

  return `
    <div class="${cls}">
      <div class="sp-day-date">${humanDate(day.date)}${isToday ? '<small>Today</small>' : ''}</div>
      <div class="sp-day-spec">
        ${ui.escapeHtml(specName)}
        <small>${ui.escapeHtml(deptName)}</small>
      </div>
      <div class="sp-day-progress">${day.completedQuestions || 0} / ${day.targetQuestions}</div>
      <div class="sp-day-status">${status}</div>
    </div>
  `;
}

async function handleDelete() {
  const confirmed = await ui.showModal({
    title: 'Delete study plan?',
    bodyText: 'Your schedule will be removed. This can\'t be undone.',
    confirmText: 'Delete',
    danger: true,
  });
  if (!confirmed) return;

  try {
    await api.delete('/study-plans/' + state.plan._id);
    ui.toast('Plan deleted', 'success');
    await reload();
  } catch (err) {
    ui.toast(err.message || 'Could not delete', 'error');
  }
}

// ---------------------------------------------------------------------------
// Init & reload
// ---------------------------------------------------------------------------
async function reload() {
  try {
    const res = await api.get('/study-plans/active');
    state.plan = res.data.plan;
    if (state.plan) {
      // Fetch fresh with populated specialty names
      const todayRes = await api.get('/study-plans/active/today');
      state.plan = todayRes.data.plan;
      renderPlan();
    } else {
      await renderCreateForm();
    }
    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
  } catch (err) {
    console.error('[study-planner] init failed:', err);
    document.getElementById('loading').innerHTML = `<div class="alert alert-error">${ui.escapeHtml(err.message)}</div>`;
  }
}

async function init() {
  await reload();
  // Wire summary update listeners on the create form
  document.addEventListener('input', (e) => {
    if (e.target.id === 'examDateInput' || e.target.id === 'targetInput') updateSummary();
  });
}

window.MQ = window.MQ || {};
window.MQ.studyPlanner = { init, state, reload };

})();