// Keep course readings available while sending all new tests through one entry.
(() => {
  'use strict';
  const registryUrl = 'https://sajidaturseb.github.io/fiqh-test/test-registry/';
  const isRussian = () => new URLSearchParams(location.search).get('lang') === 'ru' ||
    document.documentElement.lang.toLowerCase().startsWith('ru');
  const translate = (tt, ru) => isRussian() ? ru : tt;

  const style = document.createElement('style');
  style.textContent = `
    .legacy-registry-nav {box-sizing:border-box; width:min(100% - 32px,1100px); margin:18px auto; padding:14px 18px; border:1px solid #a8d5c8; border-radius:15px; background:#eaf8f2; color:#123d3a; font:700 1rem/1.45 system-ui,sans-serif; text-align:center}
    .legacy-registry-nav a,.legacy-registry-handoff a {color:#075f59; font-weight:800; text-decoration:underline; text-underline-offset:3px}
    .legacy-registry-handoff {box-sizing:border-box; width:100%; margin:18px auto; padding:22px; border:2px solid #87c4b7; border-radius:18px; background:#f1faf7; color:#123d3a; font:500 1.05rem/1.5 system-ui,sans-serif; text-align:left}
    .legacy-registry-handoff strong {display:block; margin-bottom:8px; font-size:1.28rem}
    .legacy-registry-handoff a {display:inline-block; padding:11px 15px; border-radius:10px; background:#087469; color:white; text-decoration:none}
    #identity.legacy-registration > :not(.legacy-registry-handoff),
    [data-screen="registration"].legacy-registration > :not(.legacy-registry-handoff),
    .lesson-panel.legacy-test-panel > :not(.legacy-registry-handoff) {display:none!important}
  `;
  document.head.append(style);

  function notice() {
    const card = document.createElement('div');
    card.className = 'legacy-registry-handoff';
    const heading = document.createElement('strong');
    heading.textContent = translate('Тестларны «Единый реестр тестов»та үтәбез', 'Тесты проходим в Едином реестре тестов');
    const link = document.createElement('a');
    link.href = registryUrl;
    link.textContent = translate('Реестрны ачарга →', 'Открыть реестр →');
    card.append(heading, link);
    return card;
  }

  let displayedLanguage = null;
  function update() {
    const language = isRussian() ? 'ru' : 'tt';
    if (displayedLanguage !== language) {
      document.querySelectorAll('.legacy-registry-nav, .legacy-registry-handoff').forEach(element => element.remove());
      document.querySelectorAll('.legacy-registration, .legacy-test-panel').forEach(element => {
        element.classList.remove('legacy-registration', 'legacy-test-panel');
      });
      displayedLanguage = language;
    }
    if (!document.querySelector('.legacy-registry-nav')) {
      const nav = document.createElement('div');
      nav.className = 'legacy-registry-nav';
      const link = document.createElement('a');
      link.href = registryUrl;
      link.textContent = translate('Тестларны «Единый реестр тестов»та үтәбез →', 'Тесты проходим в Едином реестре тестов →');
      nav.append(link);
      document.body.prepend(nav);
    }
    document.querySelectorAll('#identity, [data-screen="registration"]').forEach(section => {
      if (section.classList.contains('legacy-registration')) return;
      section.classList.add('legacy-registration');
      section.append(notice());
    });
    document.querySelectorAll('#studentForm').forEach(form => {
      const panel = form.closest('.lesson-panel');
      if (!panel) return;
      if (panel.classList.contains('legacy-test-panel')) return;
      panel.classList.add('legacy-test-panel');
      panel.append(notice());
    });
  }

  document.addEventListener('submit', event => {
    if (event.target instanceof Element && event.target.matches('#studentForm')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest('#startTestBtn, #startButton') : null;
    if (target) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', update, {once:true});
  else update();
  const observer = new MutationObserver(() => update());
  observer.observe(document.documentElement, {childList:true, subtree:true, attributes:true, attributeFilter:['lang']});
})();
