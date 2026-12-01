'use strict';

(function () {
  if (window.__mqPwa) return;
  window.__mqPwa = true;

  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.json';
    document.head.appendChild(link);
  }

  if (!document.querySelector('meta[name="theme-color"]')) {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#102A43';
    document.head.appendChild(meta);
  }

  if (!document.querySelector('link[rel="apple-touch-icon"]')) {
    const apple = document.createElement('link');
    apple.rel = 'apple-touch-icon';
    apple.href = '/icons/apple-touch-icon.png';
    document.head.appendChild(apple);
  }

  if (!document.querySelector('meta[name="apple-mobile-web-app-capable"]')) {
    const tags = [
      ['apple-mobile-web-app-capable', 'yes'],
      ['apple-mobile-web-app-status-bar-style', 'black-translucent'],
      ['apple-mobile-web-app-title', 'MedQuest AI'],
      ['mobile-web-app-capable', 'yes'],
    ];
    for (const [name, content] of tags) {
      const m = document.createElement('meta');
      m.name = name;
      m.content = content;
      document.head.appendChild(m);
    }
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
        console.warn('[pwa] service worker registration failed:', err && err.message);
      });
    });
  }
})();