'use strict';

(function () {

const { api, ui } = window.MQ;
const state = { period: 'global', departments: [], deptId: null, me: null };

function renderMyRank(rank) {
  const el = document.getElementById('myRank');
  if (!rank) { el.style.display = 'none'; return; }
  el.style.display = 'flex';
  document.getElementById('myRankNumber').textContent = '#' + (rank.rank || '—');
  document.getElementById('myRankXp').textContent = (rank.xp || 0).toLocaleString();
}

function renderPodium(entries) {
  const el = document.getElementById('podium');
  if (!entries || entries.length === 0) { el.style.display = 'none'; return; }
  el.style.display = 'grid';

  const medals = ['🥇', '🥈', '🥉'];
  const top3 = entries.slice(0, 3);
  el.innerHTML = top3.map((e, i) => `
    <div class="podium-card rank-${i + 1}">
      <div class="podium-medal">${medals[i]}</div>
      <div class="podium-avatar">${e.avatarUrl ? `<img src="${ui.escapeHtml(e.avatarUrl)}" alt="">` : ui.initials(e.fullName)}</div>
      <div class="podium-name">${ui.escapeHtml(e.fullName)}</div>
      <div class="podium-meta">Level ${e.level || 1}</div>
      <div class="podium-xp">${(e.xp || 0).toLocaleString()} XP</div>
    </div>
  `).join('');
}

function renderTable(entries, myId) {
  const tbody = document.getElementById('lbBody');
  if (!entries || entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--slate-600);">No entries yet — take an exam to appear here.</td></tr>`;
    return;
  }

  tbody.innerHTML = entries.map((e) => {
    const rank = e.rank || 0;
    const rankCls = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
    const meCls = myId && e.id === myId ? 'me' : '';
    return `
      <tr class="${meCls}">
        <td class="lb-rank ${rankCls}">${rank}</td>
        <td>
          <div class="lb-user">
            <div class="lb-avatar">${e.avatarUrl ? `<img src="${ui.escapeHtml(e.avatarUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">` : ui.initials(e.fullName)}</div>
            <div>
              <div class="lb-name">${ui.escapeHtml(e.fullName)}${meCls ? ' (you)' : ''}</div>
              <div class="lb-level">Level ${e.level || 1}</div>
            </div>
          </div>
        </td>
        <td style="text-align:right;color:var(--slate-600);font-size:0.8rem;">
          ${e.periodCorrect !== undefined ? `${e.periodCorrect} correct` : `Lv ${e.level || 1}`}
        </td>
        <td class="lb-xp">${(e.xp || 0).toLocaleString()} XP</td>
      </tr>
    `;
  }).join('');
}

async function loadDepartmentSelect() {
  try {
    const res = await api.get('/departments');
    state.departments = res.data.departments || [];
    const sel = document.getElementById('deptSelect');
    sel.innerHTML = state.departments.map((d) => `<option value="${d._id}">${ui.escapeHtml(d.name)}</option>`).join('');
    if (state.departments.length > 0) {
      state.deptId = state.departments[0]._id;
    }
  } catch (err) { console.error(err); }
}

async function load() {
  try {
    const me = window.MQ.auth.getUser();
    const myId = me ? me.id : null;

    // My rank banner (only shown for global)
    if (state.period === 'global') {
      try {
        const rankRes = await api.get('/leaderboards/me/rank');
        state.me = rankRes.data;
        renderMyRank(state.me);
      } catch { renderMyRank(null); }
    } else {
      renderMyRank(null);
    }

    let url;
    if (state.period === 'department') {
      if (!state.deptId) { ui.toast('No department selected', 'warning'); return; }
      url = '/leaderboards/department/' + state.deptId;
    } else {
      url = '/leaderboards/' + state.period;
    }

    const res = await api.get(url + '?limit=50', { auth: false });
    const entries = res.data.entries || [];
    renderPodium(entries);
    renderTable(entries, myId);
  } catch (err) {
    ui.toast(err.message || 'Failed to load leaderboard', 'error');
  }
}

function bindPeriodTabs() {
  document.querySelectorAll('.segmented-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.segmented-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.period = btn.dataset.period;
      const deptWrap = document.getElementById('deptWrap');
      deptWrap.style.display = state.period === 'department' ? 'block' : 'none';
      load();
    });
  });
}

async function init() {
  await loadDepartmentSelect();
  bindPeriodTabs();
  document.getElementById('deptSelect').addEventListener('change', (e) => {
    state.deptId = e.target.value;
    load();
  });
  await load();
  document.getElementById('loading').style.display = 'none';
  document.getElementById('content').style.display = 'block';
}

window.MQ = window.MQ || {};
window.MQ.leaderboard = { init, state, load };

})();