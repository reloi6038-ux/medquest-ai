'use strict';

(function () {

function bindShowPassword() {
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      if (!input) return;
      const isPw = input.type === 'password';
      input.type = isPw ? 'text' : 'password';
      btn.innerHTML = isPw
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    });
  });
}

function passwordStrength(pw) {
  let score = 0;
  if (!pw) return { score: 0, label: 'Too short', cls: 'weak' };
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 2) return { score: 1, label: 'Weak', cls: 'weak' };
  if (score === 3) return { score: 2, label: 'Medium', cls: 'medium' };
  if (score === 4) return { score: 3, label: 'Strong', cls: 'strong' };
  return { score: 4, label: 'Very strong', cls: 'strong' };
}

function bindPasswordStrength(inputId, meterId) {
  const input = document.getElementById(inputId);
  const meter = document.getElementById(meterId);
  if (!input || !meter) return;
  const bars = meter.querySelectorAll('.pw-strength-bar');
  input.addEventListener('input', () => {
    const { score } = passwordStrength(input.value);
    bars.forEach((b, i) => { b.className = 'pw-strength-bar' + (i < score ? ' active' : ''); });
  });
}

function setAlert(containerId, type, message) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.className = `alert alert-${type}`;
  el.textContent = message;
  el.style.display = 'flex';
}
function clearAlert(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.style.display = 'none';
  el.textContent = '';
}
function setFieldError(fieldId, message) {
  const input = document.getElementById(fieldId);
  if (!input) return;
  input.classList.add('error');
  let err = document.getElementById(`${fieldId}-error`);
  if (!err) {
    err = document.createElement('div');
    err.id = `${fieldId}-error`;
    err.className = 'error-text';
    input.parentElement.insertAdjacentElement('afterend', err);
  }
  err.textContent = message;
}
function clearFieldErrors() {
  document.querySelectorAll('.error-text').forEach((e) => e.remove());
  document.querySelectorAll('.input.error, .select.error, .textarea.error').forEach((e) => e.classList.remove('error'));
}

window.MQ = window.MQ || {};
window.MQ.forms = {
  bindShowPassword, bindPasswordStrength, passwordStrength,
  setAlert, clearAlert, setFieldError, clearFieldErrors,
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bindShowPassword);
} else {
  bindShowPassword();
}

})();