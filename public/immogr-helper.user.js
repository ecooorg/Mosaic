// ==UserScript==
// @name         ImmoGR helper
// @namespace    https://github.com/ecooorg/Mosaic
// @version      1
// @description  Saves the listing you open with a red ImmoGR banner into ImmoGR. It reads no other page.
// @match        https://ecooorg.github.io/Mosaic/*
// @match        *://*.homegate.ch/*
// @match        *://*.immoscout24.ch/*
// @match        *://*.flatfox.ch/*
// @match        *://*.comparis.ch/*
// @match        *://*.anibis.ch/*
// @match        *://*.tutti.ch/*
// @match        *://*.newhome.ch/*
// @match        *://*.womilo.ch/*
// @downloadURL  https://ecooorg.github.io/Mosaic/immogr-helper.user.js
// @updateURL    https://ecooorg.github.io/Mosaic/immogr-helper.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @connect      mosaic-api-staging.ecooorg.workers.dev
// @run-at       document-idle
// @noframes
// ==/UserScript==
(function () {
  'use strict';
  const API = 'https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture';
  const WAIT_MS = 10 * 60 * 1000;
  const listingNumber = (url) => (/(\d{6,})(?:\/)?(?:[?#]|$)/.exec(String(url)) || [])[1] || '';
  const site = (url) => new URL(url).hostname.split('.').slice(-2).join('.');

  // In ImmoGR: remember which card the red banner belongs to, and tell the open view when its page is saved.
  if (location.pathname.startsWith('/Mosaic')) {
    document.documentElement.dataset.immogrHelper = '1';
    const arm = (event) => {
      const banner = event.target.closest && event.target.closest('a[data-immogr-card]');
      if (banner) GM_setValue('pending', { cardId: banner.dataset.immogrCard, url: banner.href, at: Date.now() });
    };
    document.addEventListener('click', arm, true);
    document.addEventListener('auxclick', arm, true);
    GM_addValueChangeListener('saved', () => window.dispatchEvent(new Event('immogr-saved')));
    return;
  }

  // On a listing site: act only on the page the banner was pressed for.
  const pending = GM_getValue('pending', null);
  if (!pending || Date.now() - pending.at > WAIT_MS || site(pending.url) !== site(location.href)) return;
  const wanted = listingNumber(pending.url);
  if (wanted ? !location.href.includes(wanted) : new URL(pending.url).pathname !== location.pathname) return;

  const note = document.createElement('div');
  note.setAttribute('data-immogr-note', '1');
  note.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;padding:12px;border-radius:10px;background:#c5221f;color:#fff;font:700 15px system-ui,sans-serif;text-align:center';
  const say = (text) => { note.textContent = text; if (!note.isConnected) document.body.appendChild(note); };

  function send() {
    note.remove();
    const body = {
      cardId: pending.cardId, url: location.href, title: document.title,
      text: document.body.innerText.slice(0, 120000),
      jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join('\n\u0000\n').slice(0, 60000),
      links: [...document.querySelectorAll('a[href^="tel:"],a[href^="mailto:"]')].map((a) => a.getAttribute('href')).slice(0, 40),
    };
    say('ImmoGR: saving this page…');
    GM_xmlhttpRequest({
      method: 'POST', url: API, data: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
      onload: (response) => {
        let payload = {};
        try { payload = JSON.parse(response.responseText); } catch { /* reported below */ }
        if (response.status !== 200 || !payload.success) return say('ImmoGR: not saved. ' + (payload.error || response.status));
        GM_deleteValue('pending');
        GM_setValue('saved', Date.now());
        const saved = payload.data || payload;
        say('Saved to ImmoGR (' + (Object.keys(saved.fields || {}).length + (saved.contacts || []).length) + ' values). You can close this tab.');
      },
      onerror: () => say('ImmoGR: not saved, no connection. Reload this page to try again.'),
    });
  }

  // Listing pages fill themselves after loading, and may first show a check that only you can pass. Wait for the text.
  let tries = 0, last = 0;
  const timer = setInterval(() => {
    const length = document.body.innerText.length;
    const ready = length > 600 && /CHF|Zimmer|rooms|locali|pièces/i.test(document.body.innerText) && length === last;
    last = length;
    if (ready) { clearInterval(timer); send(); }
    else if (++tries > 120) { clearInterval(timer); say('ImmoGR: the listing did not appear. Reload the page, or use “Paste the page” on the card.'); }
  }, 1500);
})();
