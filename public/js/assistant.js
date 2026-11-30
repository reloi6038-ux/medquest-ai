'use strict';

(function () {

const { api, ui } = window.MQ;

const SUGGESTIONS = [
  'Explain the difference between STEMI and NSTEMI',
  'What are the stages of shock?',
  'Help me remember the cranial nerves',
  'Why does hyperkalemia cause peaked T waves?',
  'What is the difference between type 1 and type 2 diabetes?',
];

const state = {
  history: [],  // { role: 'user'|'assistant', content, keyPoints?, suggestedTopics?, disclaimer? }
};

function escapeMd(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

function renderMessage(msg) {
  const initials = msg.role === 'assistant' ? '🤖' : 'You';
  let inner = `<p>${escapeMd(msg.content)}</p>`;

  if (msg.keyPoints && msg.keyPoints.length > 0) {
    inner += `<ul>${msg.keyPoints.map((p) => `<li>${escapeMd(p)}</li>`).join('')}</ul>`;
  }

  if (msg.suggestedTopics && msg.suggestedTopics.length > 0) {
    inner += `<div style="margin-top:0.5rem;display:flex;flex-wrap:wrap;gap:4px;">` +
      msg.suggestedTopics.map((t) => `<span style="font-size:0.7rem;padding:2px 8px;background:var(--mint);color:var(--teal-600);border-radius:999px;">${escapeMd(t)}</span>`).join('') +
      `</div>`;
  }

  if (msg.disclaimer) {
    inner += `<div class="chat-disclaimer">${escapeMd(msg.disclaimer)}</div>`;
  }

  return `
    <div class="chat-message ${msg.role}">
      <div class="chat-message-avatar">${initials}</div>
      <div class="chat-bubble">${inner}</div>
    </div>
  `;
}

function appendMessage(msg) {
  state.history.push(msg);
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.innerHTML = renderMessage(msg);
  container.appendChild(div.firstElementChild);
  container.scrollTop = container.scrollHeight;
}

function appendTyping() {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.id = 'typingIndicator';
  div.className = 'chat-message assistant';
  div.innerHTML = `
    <div class="chat-message-avatar">🤖</div>
    <div class="chat-bubble">
      <div class="chat-typing"><span></span><span></span><span></span></div>
    </div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function removeTyping() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}

async function send(question) {
  if (!question || !question.trim()) return;

  appendMessage({ role: 'user', content: question });
  appendTyping();
  document.getElementById('chatInput').value = '';
  document.getElementById('sendBtn').disabled = true;

  try {
    const res = await api.post('/ai/assistant', { question });
    const data = res.data;
    removeTyping();
    appendMessage({
      role: 'assistant',
      content: data.answer || 'I could not generate an answer.',
      keyPoints: data.keyPoints || [],
      suggestedTopics: data.suggestedTopics || [],
      disclaimer: data.disclaimer || 'This is educational content, not medical advice.',
    });
  } catch (err) {
    removeTyping();
    if (err.code === 'AI_RATE_LIMITED') {
      appendMessage({ role: 'assistant', content: 'You have reached your AI usage limit (20/hour). Please try again later.' });
    } else {
      appendMessage({ role: 'assistant', content: 'Sorry, I could not process that request. Please try again.' });
      ui.toast(err.message || 'Request failed', 'error');
    }
  } finally {
    document.getElementById('sendBtn').disabled = false;
    document.getElementById('chatInput').focus();
  }
}

function renderSuggestions() {
  const el = document.getElementById('suggestions');
  el.innerHTML = SUGGESTIONS.map((s) => `<button type="button" class="chat-suggestion">${ui.escapeHtml(s)}</button>`).join('');
  el.querySelectorAll('.chat-suggestion').forEach((btn) => {
    btn.addEventListener('click', () => {
      send(btn.textContent);
      el.style.display = 'none';
    });
  });
}

function init() {
  renderSuggestions();

  // Initial greeting
  appendMessage({
    role: 'assistant',
    content: 'Hello! I am your MedQuest learning assistant. Ask me anything about medical concepts, exam topics, or study strategies. I provide educational information only — not medical advice.',
    disclaimer: 'This is educational content, not medical advice.',
  });

  const form = document.getElementById('chatForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('chatInput');
    const question = (input.value || '').trim();
    if (question.length < 5) {
      ui.toast('Please enter a more detailed question', 'warning');
      return;
    }
    document.getElementById('suggestions').style.display = 'none';
    send(question);
  });

  document.getElementById('chatInput').focus();
}

window.MQ = window.MQ || {};
window.MQ.assistant = { init, send };

})();