'use strict';

(function () {

const { api, ui } = window.MQ;

const TYPE_ICONS = {
  system: '🔔',
  achievement: '🏅',
  certificate: '📜',
  exam_reminder: '⏰',
  daily_challenge: '🎯',
  streak: '🔥',
};

function timeAgo(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
  return d.toLocaleDateString();
}

function renderItem(n) {
  const icon = TYPE_ICONS[n.type] || '🔔';
  const isUnread = !n.readAt;
  return `
    <div class="notif-item ${isUnread ? 'unread' : ''}" data-id="${n._id}" data-link="${ui.escapeHtml(n.link || '')}">
      <div class="notif-icon">${icon}</div>
      <div class="notif-content">
        <div class="notif-title">${ui.escapeHtml(n.title)}</div>
        <div class="notif-body">${ui.escapeHtml(n.body)}</div>
        <div class="notif-time">${timeAgo(n.createdAt)}</div>
      </div>
      ${isUnread ? '<div class="notif-dot"></div>' : ''}
    </div>
  `;
}

async function load() {
  try {
    const res = await api.get('/notifications?limit=50');
    const notifications = res.data.notifications || [];
    const unreadCount = res.data.unreadCount || 0;

    document.getElementById('unreadCount').textContent = unreadCount;

    const list = document.getElementById('notifList');
    if (notifications.length === 0) {
      document.getElementById('empty').style.display = 'flex';
      list.style.display = 'none';
    } else {
      document.getElementById('empty').style.display = 'none';
      list.style.display = 'flex';
      list.innerHTML = notifications.map(renderItem).join('');

      list.querySelectorAll('.notif-item').forEach((el) => {
        el.addEventListener('click', async () => {
          const id = el.dataset.id;
          const link = el.dataset.link;

          if (el.classList.contains('unread')) {
            try {
              await api.post('/notifications/' + id + '/read', {});
              el.classList.remove('unread');
              const dot = el.querySelector('.notif-dot');
              if (dot) dot.remove();
              const newCount = Math.max(0, unreadCount - 1);
              document.getElementById('unreadCount').textContent = newCount;
            } catch {}
          }

          if (link) {
            setTimeout(() => { location.href = link; }, 200);
          }
        });
      });
    }

    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
  } catch (err) {
    ui.toast(err.message || 'Failed to load notifications', 'error');
  }
}

async function markAllRead() {
  try {
    await api.post('/notifications/read-all', {});
    await load();
    ui.toast('All notifications marked as read', 'success');
  } catch (err) {
    ui.toast(err.message || 'Failed to mark all read', 'error');
  }
}

async function init() {
  document.getElementById('markAllBtn').addEventListener('click', markAllRead);
  await load();
}

window.MQ = window.MQ || {};
window.MQ.notifications = { init, load };

})();