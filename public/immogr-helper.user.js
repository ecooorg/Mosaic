// ==UserScript==
// @name         ImmoGR helper
// @namespace    https://github.com/ecooorg/Mosaic
// @version      6
// @description  Loads the listing or list of a red ImmoGR banner in a background tab and saves it into ImmoGR. It reads no other page.
// @match        https://ecooorg.github.io/Mosaic/*
// @match        *://*/*
// @downloadURL  https://ecooorg.github.io/Mosaic/immogr-helper.user.js
// @updateURL    https://ecooorg.github.io/Mosaic/immogr-helper.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @grant        window.close
// @grant        window.focus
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

  // Banners pressed and not yet saved. Several can load at once.
  const waiting = () => (GM_getValue('queue', []) || []).filter((item) => Date.now() - item.at < WAIT_MS);

  // In ImmoGR: a banner opens its listing behind this tab, so the Owner stays on the list and presses the next one.
  if (location.pathname.startsWith('/Mosaic')) {
    document.documentElement.dataset.immogrHelper = '6';
    const arm = (event) => {
      const banner = event.target.closest && event.target.closest('a[data-immogr-card]');
      if (!banner) return;
      const entry = { cardId: banner.dataset.immogrCard, url: banner.href, back: location.href, at: Date.now() };
      GM_setValue('queue', [...waiting().filter((item) => item.cardId !== entry.cardId), entry]);
      if (event.type !== 'click' || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      GM_openInTab(banner.href, { active: false, insert: true, setParent: true });
    };
    document.addEventListener('click', arm, true);
    document.addEventListener('auxclick', arm, true);
    const tell = (name) => (key, before, value) => window.dispatchEvent(new CustomEvent(name, { detail: String((value && value.cardId) || '') }));
    GM_addValueChangeListener('saved', tell('immogr-saved'));
    GM_addValueChangeListener('failed', tell('immogr-failed'));
    return;
  }

  // Anywhere else (a card may link to any site): do nothing unless this is the page a banner was pressed for.
  const pending = waiting().find((item) => {
    if (site(item.url) !== site(location.href)) return false;
    const wanted = listingNumber(item.url);
    // Sites add a closing slash on the way.
    const path = (value) => value.replace(/\/+$/, '');
    return wanted ? location.href.includes(wanted) : path(new URL(item.url).pathname) === path(location.pathname);
  });
  if (!pending || Date.now() - pending.at > WAIT_MS) return;

  const note = document.createElement('div');
  note.setAttribute('data-immogr-note', '1');
  note.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;padding:12px;border-radius:10px;background:#c5221f;color:#fff;font:700 15px system-ui,sans-serif;text-align:center';
  const say = (text) => { note.textContent = text; if (!note.isConnected) document.body.appendChild(note); };

  // A page that cannot be saved stays in the background; its card says “NOT LOADED” and the tab says why.
  const fail = (text) => { say(text); GM_setValue('failed', { cardId: pending.cardId, at: Date.now() }); };

  function send() {
    note.remove();
    const body = {
      cardId: pending.cardId, url: location.href, pressed: pending.url, title: document.title,
      // The links of this site with the text around each: a list page is split into these entries.
      items: [...document.querySelectorAll('a[href]')].filter((a) => a.hostname === location.hostname).slice(0, 300).map((a) => {
        const block = a.closest('article, li') || a;
        const heading = block.querySelector('h1, h2, h3, h4');
        return { url: a.href, name: (heading ? heading.textContent : a.textContent || '').trim().slice(0, 120), text: (block.innerText || '').slice(0, 300) };
      }),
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
        if (response.status !== 200 || !payload.success) return fail('ImmoGR: not saved. ' + (payload.error || response.status));
        GM_setValue('queue', waiting().filter((item) => item.cardId !== pending.cardId));
        GM_setValue('saved', { cardId: pending.cardId, at: Date.now() });
        // Nothing to read here: the tab goes away and the card in ImmoGR shows what was saved.
        note.remove();
        window.close();
        // A browser that will not close the tab is sent back instead.
        setTimeout(() => location.assign(pending.back || 'https://ecooorg.github.io/Mosaic/immogr/'), 800);
      },
      onerror: () => fail('ImmoGR: not saved, no connection. Reload this page to try again.'),
    });
  }

  // Listing pages fill themselves after loading. Wait for the text to stop growing. The tab comes forward only for what
  // needs you: a “are you human” check, or a page that stays empty because it draws only on screen.
  let tries = 0, last = 0, shown = false;
  const forward = (text) => { if (document.hidden && !shown) { shown = true; say(text); window.focus(); } };
  const timer = setInterval(() => {
    const text = document.body.innerText, length = text.length, stable = length === last;
    last = length; tries += 1;
    const check = length < 2000 && /just a moment|verify (that )?you are (a )?human|are you a robot|sind sie ein mensch|captcha|checking your browser/i.test(text);
    if (check) { if (tries === 4) forward('ImmoGR: this site asks you to confirm you are human.'); }
    else if (stable && length > 600 && (/CHF|Zimmer|rooms|locali|pièces|nicht mehr verfügbar|no longer available|gelöscht/i.test(text) || tries > 20)) { clearInterval(timer); note.remove(); send(); return; }
    else if (tries === 14 && length < 200) forward('ImmoGR: this page draws only on screen.');
    if (tries > 120) { clearInterval(timer); fail('ImmoGR: the listing did not appear. Reload the page, or use “Paste the page” on the card.'); }
  }, 1500);
})();
