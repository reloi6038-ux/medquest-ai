'use strict';

(function () {

const NAV = [
  { key: 'overview',     href: '/admin/index.html',        label: 'Overview',       icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>' },
  { key: 'users',        href: '/admin/users.html',        label: 'Users',          icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { key: 'questions',    href: '/admin/questions.html',    label: 'Questions',      icon: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>' },
  { key: 'pending',      href: '/admin/pending.html',      label: 'Pending Review', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>', badge: 'pendingCount' },
  { key: 'ai-generator', href: '/admin/ai-generator.html', label: 'AI Generator',   icon: '<path d="M12 2v20M2 12h20"/>' },
  { key: 'certificates', href: '/admin/certificates.html', label: 'Certificates',   icon: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/>' },
  { key: 'analytics',    href: '/admin/analytics.html',    label: 'Analytics',      icon: '<path d="M3 3v18h18"/><path d="M7 12l4-4 4 4 5-5"/>' },
  { key: 'logs',         href: '/admin/logs.html',         label: 'Admin Logs',     icon: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>' },
  { key: 'settings',     href: '/admin/settings.html',     label: 'Settings',       icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' },
];

function svgIcon(pathContent) {
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + pathContent + '</svg>';
}

function renderSidebar(activeKey) {
  return '<div class="admin-brand">' +
    '<span class="admin-brand-mark">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20"/></svg>' +
    '</span>' +
    '<div class="admin-brand-text">' +
      '<div class="admin-brand-name">MedQuest AI</div>' +
      '<div class="admin-brand-role">Admin Panel</div>' +
    '</div>' +
    '</div>' +
    '<nav class="admin-nav">' +
    NAV.map((n) => {
      const active = n.key === activeKey ? 'active' : '';
      const badge = n.badge ? '<span class="admin-nav-badge" id="' + n.badge + '" style="display:none;"></span>' : '';
      return '<a href="' + n.href + '" class="admin-nav-item ' + active + '">' + svgIcon(n.icon) + '<span>' + n.label + '</span>' + badge + '</a>';
    }).join('') +
    '</nav>' +
    '<div class="admin-sidebar-footer">' +
      '<a href="/dashboard.html" class="admin-nav-item">' +
        svgIcon('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>') +
        '<span>Back to app</span>' +
      '</a>' +
      '<button type="button" class="admin-nav-item danger" id="adminLogoutBtn">' +
        svgIcon('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>') +
        '<span>Sign out</span>' +
      '</button>' +
    '</div>';
}

async function initShell({ active = 'overview', title = '', subtitle = '' } = {}) {
  // Guard: must be admin
  if (!window.MQ.auth.isLoggedIn()) {
    location.replace('/login.html?next=' + encodeURIComponent(location.pathname));
    throw new Error('Not authenticated');
  }

  const user = window.MQ.auth.getUser();
  if (!user || user.role !== 'admin') {
    alert('Admin access required.');
    location.replace('/dashboard.html');
    throw new Error('Not an admin');
  }

  // Render shell
  document.body.innerHTML =
    '<div class="admin-shell">' +
      '<aside class="admin-sidebar" id="adminSidebar">' + renderSidebar(active) + '</aside>' +
      '<main class="admin-content">' +
        '<button type="button" class="admin-mobile-toggle" id="adminMobileToggle">' +
          svgIcon('<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>') +
          ' Menu' +
        '</button>' +
        '<div class="admin-page-head">' +
          '<div>' +
            '<h1 class="admin-page-title">' + title + '</h1>' +
            '<p class="admin-page-subtitle">' + subtitle + '</p>' +
          '</div>' +
          '<div class="admin-page-actions" id="pageActions"></div>' +
        '</div>' +
        '<div id="pageContent"></div>' +
      '</main>' +
    '</div>';

  // Wire sign out
  document.getElementById('adminLogoutBtn').addEventListener('click', async () => {
    await window.MQ.auth.logout();
  });

  // Mobile toggle
  const sidebar = document.getElementById('adminSidebar');
  document.getElementById('adminMobileToggle').addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  // Load pending badge count asynchronously
  try {
    const res = await window.MQ.api.get('/admin/questions/pending?limit=1');
    const pending = res.data.total || 0;
    const badge = document.getElementById('pendingCount');
    if (badge && pending > 0) {
      badge.textContent = pending > 99 ? '99+' : pending;
      badge.style.display = 'inline-block';
    }
  } catch { /* silent */ }

  return { content: document.getElementById('pageContent'), actions: document.getElementById('pageActions') };
}

window.MQ = window.MQ || {};
window.MQ.admin = { initShell, svgIcon };

})();