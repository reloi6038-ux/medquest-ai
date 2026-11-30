'use strict';

(function () {

const { auth, ui } = window.MQ;

function init({ active = '' } = {}) {
  const user = auth.getUser();
  if (!user) return;

  document.querySelectorAll('.app-nav-link').forEach((el) => {
    el.classList.toggle('active', el.textContent.trim().toLowerCase() === active.toLowerCase());
  });

  const avatarEl = document.getElementById('userAvatar');
  const nameEl = document.getElementById('userName');
  if (avatarEl) avatarEl.textContent = ui.initials(user.fullName);
  if (nameEl) nameEl.textContent = user.fullName;

  const menuBtn = document.getElementById('userMenu');
  if (!menuBtn) return;

  menuBtn.style.cursor = 'pointer';
  menuBtn.style.position = 'relative';

  const dropdown = document.createElement('div');
  dropdown.className = 'user-dropdown';
  dropdown.innerHTML = `
    <div class="user-dropdown-header">
      <div class="user-dropdown-label">Signed in as</div>
      <div class="user-dropdown-email">${ui.escapeHtml(user.email)}</div>
    </div>
    <a href="/profile.html" class="user-dropdown-item">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      Profile
    </a>
    <a href="/settings.html" class="user-dropdown-item">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      Settings
    </a>
    <button type="button" data-action="logout" class="user-dropdown-item user-dropdown-danger">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
      Sign out
    </button>
  `;
  menuBtn.appendChild(dropdown);

  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('open');
  });

  dropdown.addEventListener('click', (e) => e.stopPropagation());

  document.addEventListener('click', () => dropdown.classList.remove('open'));

  dropdown.querySelector('[data-action="logout"]').addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropdown.classList.remove('open');
    await auth.logout();
  });
}

window.MQ = window.MQ || {};
window.MQ.nav = { init };

})();