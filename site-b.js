/* Everything that binds to the page lives in an init function registered here. A language swap replaces the page
   content, aborts the previous signal (which removes window listeners and body-level extras) and runs every init again. */
var site = window.site = { inits: [], first: true };

site.inits.push(function (signal) {
  var b = document.body, fab = document.querySelector('.fab');
  if (!fab) return;
  /* Show or hide evidence without moving what the reader is looking at. */
  function setEv(on) {
    var top = Math.max(0, document.querySelector('.top').getBoundingClientRect().bottom);
    var el = [].find.call(document.querySelectorAll('main h1,main h2,main h3,main p:not(.note p),main img,main dt,main summary,main li,main td'), function (e) {
      var r = e.getBoundingClientRect();
      return r.height && !e.closest('.note') && r.top >= top && r.top < innerHeight;
    });
    var y = el && el.getBoundingClientRect().top;
    b.classList.toggle('ev', on);
    fab.setAttribute('aria-pressed', on);
    if (el) {
      var d = el.getBoundingClientRect().top - y;
      if (d) scrollBy({ top: d, behavior: 'instant' });
    }
  }
  fab.setAttribute('aria-pressed', b.classList.contains('ev'));
  fab.addEventListener('click', function () { setEv(!b.classList.contains('ev')); });

  /* Before/after signup walkthrough */
  var demo = document.querySelector('[data-demo]');
  if (demo) {
    var version = 'before', step = '1';
    var status = demo.querySelector('.status');
    function render(message) {
      demo.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('on', s.dataset.v === version && s.dataset.s === step); });
      demo.querySelectorAll('[data-setv]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.setv === version); });
      demo.querySelectorAll('[data-sets]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.sets === step); });
      demo.querySelectorAll('[data-d]').forEach(function (p) { p.classList.toggle('on', p.dataset.d === version + step); });
      status.textContent = message || '';
    }
    demo.addEventListener('click', function (e) {
      var x = e.target.closest('button');
      if (!x) return;
      if (x.dataset.setv) { version = x.dataset.setv; render(); }
      else if (x.dataset.sets) { step = x.dataset.sets; render(); }
      else if (x.classList.contains('hot')) {
        var message = x.dataset.msg, moved = false;
        if (x.dataset.go) { step = x.dataset.go; moved = true; }
        render(message);
        /* the pressed hotspot is now hidden: keep keyboard focus on the new screen */
        if (moved) {
          var next = demo.querySelector('.screen.on .hot');
          if (next) next.focus({ preventScroll: true });
        }
      }
    });
    render();
  }

  var q = new URLSearchParams(location.search);
  if (site.first && (q.get('theme') === 'light' || q.get('theme') === 'dark')) document.documentElement.dataset.theme = q.get('theme');
  if (site.first && q.get('ev')) setEv(true);
});

/* Generic state switcher used by the other case studies.
   [data-state] holds dimensions; buttons set them (data-set="dim:value") or step them (data-step="dim:+1:max");
   elements with data-when="dim:value ..." show only when every pair matches. "dim:*" means any chosen value. */
site.inits.push(function () {
  document.querySelectorAll('[data-state]').forEach(function (root) {
    var state = {};
    root.getAttribute('data-state').split(' ').forEach(function (p) { var kv = p.split(':'); state[kv[0]] = kv[1] || ''; });
    function render() {
      root.querySelectorAll('[data-when]').forEach(function (el) {
        var ok = el.getAttribute('data-when').split(' ').every(function (p) {
          var kv = p.split(':');
          return kv[1] === '*' ? state[kv[0]] !== '' : state[kv[0]] === kv[1];
        });
        el.classList.toggle('on', ok);
      });
      root.querySelectorAll('[data-set]').forEach(function (b) {
        var kv = b.getAttribute('data-set').split(':');
        b.setAttribute('aria-pressed', state[kv[0]] === kv[1]);
      });
      root.querySelectorAll('[data-step]').forEach(function (b) {
        var s = b.getAttribute('data-step').split(':'), n = +state[s[0]] + +s[1];
        b.setAttribute('aria-disabled', n < 1 || n > +s[2]);
      });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.getAttribute('aria-disabled') === 'true') return;
      var set = b.getAttribute('data-set'), step = b.getAttribute('data-step');
      if (set) { var kv = set.split(':'); state[kv[0]] = kv[1]; }
      else if (step) { var s = step.split(':'); state[s[0]] = String(+state[s[0]] + +s[1]); }
      else return;
      render();
    });
    render();
  });
});

/* B (Lens) evidence interaction. Enhancement only: a.js already toggles the state and holds the scroll position,
   so everything keeps working if this file fails to load. */
site.inits.push(function (signal) {
  var b = document.body, fab = document.querySelector('.fab');
  if (!fab) return;
  var ko = document.documentElement.lang === 'ko';
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var notes = [].slice.call(document.querySelectorAll('main .note'));
  var count = notes.length;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    e.setAttribute('aria-hidden', 'true');
    return e;
  }

  /* button: magnifier orb, label, state chip, evidence count */
  /* the label span is hidden on phones once the button shrinks, so the name is set on the button itself; it stays the
     visible label and aria-pressed carries the state */
  fab.setAttribute('aria-label', fab.querySelector('span').textContent.trim());
  var orb = el('span', 'orb');
  orb.appendChild(fab.querySelector('svg'));
  orb.insertAdjacentHTML('beforeend', '<svg class="x" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>');
  fab.insertBefore(orb, fab.firstChild);
  fab.setAttribute('aria-keyshortcuts', 'Escape');
  fab.classList.add('rich');

  var live = document.createElement('p');
  live.className = 'sr';
  live.setAttribute('role', 'status');
  b.appendChild(live);
  signal.addEventListener('abort', function () { live.remove(); lens.remove(); chip.remove(); if (ring) ring.remove(); clearTimeout(timer); });

  /* one-time cue: the label opens out of the magnifier, with a single ring. Never repeats. */
  var seen = false;
  try { seen = localStorage.getItem('lensCue') === '1'; localStorage.setItem('lensCue', '1'); } catch (e) {}
  if (!seen && !still.matches && !b.classList.contains('ev')) {
    fab.classList.add('cue');
    setTimeout(function () { fab.classList.remove('cue'); }, 2400);
  }

  /* on small screens the button shrinks to the magnifier while reading further down */
  var ticking = false;
  addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { fab.classList.toggle('compact', scrollY > 240); ticking = false; });
  }, { passive: true, signal: signal });

  var timer, ring;
  function reveal() {
    clearTimeout(timer);
    if (ring) ring.remove();
    b.classList.remove('revealing');
    if (!b.classList.contains('ev') || still.matches) return;
    var f = fab.getBoundingClientRect(), x = f.left + f.width / 2, y = f.top + f.height / 2;
    var radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    /* plates on screen arrive one after another, top to bottom; their claims light up with them */
    var i = 0, last = 0;
    notes.forEach(function (n) {
      var r = n.getBoundingClientRect();
      var visible = r.bottom > 0 && r.top < innerHeight;
      var d = visible ? 0.18 + Math.min(i++, 6) * 0.13 : 0;
      last = Math.max(last, d);
      n.parentNode.style.setProperty('--d', d.toFixed(2) + 's');
      if (n.parentNode.classList.contains('notes')) n.style.setProperty('--d', d.toFixed(2) + 's');
    });
    ring = el('div', 'iris');
    ring.style.cssText = 'left:' + (x - radius) + 'px;top:' + (y - radius) + 'px;width:' + radius * 2 + 'px;height:' + radius * 2 + 'px';
    b.appendChild(ring);
    void b.offsetWidth;
    b.classList.add('revealing');
    timer = setTimeout(function () { ring.remove(); b.classList.remove('revealing'); }, (last + 0.7) * 1000);
  }

  fab.addEventListener('click', function () {
    var on = b.classList.contains('ev');
    fab.classList.remove('cue');
    live.textContent = on
      ? (ko ? '근거 ' + count + '개를 표시했습니다. Esc 키를 누르면 닫힙니다.' : 'Showing ' + count + ' evidence notes. Press Escape to close.')
      : (ko ? '근거를 숨겼습니다.' : 'Evidence hidden.');
    reveal();
    if (!on) hideLens();
  });

  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !b.classList.contains('ev')) return;
    var inside = document.activeElement && document.activeElement.closest('.note');
    fab.click();
    if (inside) fab.focus({ preventScroll: true });
  }, { signal: signal });

  /* Cursor lens, only with a fine pointer that can hover. Over a picture it magnifies; over a claim it names the
     matching evidence plate. Purely decorative: the same notes and pictures are reachable without it. */
  var fine = matchMedia('(hover: hover) and (pointer: fine)');
  var lens = el('div', 'loupe'), chip = el('div', 'pointer-chip');
  b.appendChild(lens);
  b.appendChild(chip);
  var px = 0, py = 0, target = null, queued = false, paired = null;
  function pair(n) {
    if (paired === n) return;
    if (paired) paired.classList.remove('paired');
    paired = n;
    if (n) n.classList.add('paired');
  }
  function hideLens() { lens.classList.remove('on'); chip.classList.remove('on'); pair(null); }
  function draw() {
    queued = false;
    var t = target;
    if (!t || !t.isConnected || !b.classList.contains('ev') || !fine.matches || still.matches ||
        t.closest('button,a,summary,input,.note,.fab,.top')) return hideLens();
    var line = t.closest('main .line, main .demo'), note = line && line.querySelector(':scope > .note');
    if (!note && t.closest('.line')) note = t.closest('.line').querySelector(':scope > .note');
    pair(note || null);
    if (t.tagName === 'IMG' && t.naturalWidth) {
      var r = t.getBoundingClientRect(), w = r.width, h = r.height, ox = 0, oy = 0;
      if (getComputedStyle(t).objectFit === 'cover') {
        var s = Math.max(r.width / t.naturalWidth, r.height / t.naturalHeight);
        w = t.naturalWidth * s; h = t.naturalHeight * s; ox = (r.width - w) / 2; oy = (r.height - h) / 2;
      }
      var z = 2.2, half = 100;
      lens.style.backgroundImage = 'url("' + t.currentSrc + '")';
      lens.style.backgroundSize = w * z + 'px ' + h * z + 'px';
      lens.style.backgroundPosition = (half - (px - r.left - ox) * z) + 'px ' + (half - (py - r.top - oy) * z) + 'px';
      lens.style.transform = 'translate3d(' + (px - half) + 'px,' + (py - half) + 'px,0)';
      lens.classList.add('on');
      chip.classList.remove('on');
    } else if (note && t.closest('.sel')) {
      chip.textContent = (ko ? '근거 ' : 'Evidence ') + (notes.indexOf(note) + 1);
      chip.style.transform = 'translate3d(' + Math.min(px + 18, innerWidth - 130) + 'px,' + (py + 20) + 'px,0)';
      chip.classList.add('on');
      lens.classList.remove('on');
    } else {
      lens.classList.remove('on');
      chip.classList.remove('on');
    }
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
  addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX; py = e.clientY; target = e.target;
    if (b.classList.contains('ev')) queue();
  }, { passive: true, signal: signal });
  addEventListener('scroll', function () { target = null; hideLens(); }, { passive: true, signal: signal });
  document.documentElement.addEventListener('pointerleave', function () { target = null; hideLens(); }, { signal: signal });
});

/* the whole project area opens its case page; the text link stays the keyboard and no-JS path */
site.inits.push(function () {
  [].forEach.call(document.querySelectorAll('article.feature, article.rowp, article.card'), function (area) {
    var link = area.querySelector('a[href]');
    if (!link) return;
    area.classList.add('clickable');
    area.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.target.closest('a,button,input,label,summary') || String(getSelection())) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey) window.open(link.href, '_blank', 'noopener');
      else link.click();
    });
  });
});

/* Phone menu (<=640px): the header keeps the name and a button; the links open as a sheet that also holds the language
   switch and the theme toggle. Built per page (the header is replaced on an EN/KO swap) and torn down on abort or when the
   window grows past 640px, so wider screens never get a changed DOM. */
site.inits.push(function (signal) {
  var mq = matchMedia('(max-width:640px)'), root = document.documentElement;
  var btn, panel, scrim, links, ctrl = [], moved = [], isOpen = false;
  var ko = root.lang === 'ko', label = ko ? '메뉴' : 'Menu';

  function setOpen(open, back) {
    isOpen = open;
    var top = document.querySelector('.top').getBoundingClientRect().bottom;
    panel.style.setProperty('--mt', Math.max(0, top) + 'px');
    scrim.style.setProperty('--mt', Math.max(0, top) + 'px');
    btn.setAttribute('aria-expanded', open);
    panel.classList.toggle('open', open);
    scrim.classList.toggle('open', open);
    ['main', '.fab', '.skip'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (el) { if (open) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
    });
    if (open) links[0].focus({ preventScroll: true });
    else if (back) btn.focus({ preventScroll: true });
  }
  function place() {
    var tg = document.querySelector('.theme-toggle');
    [document.querySelector('.langsw'), tg].forEach(function (el) {
      if (el && el.parentNode !== panel) { moved.push(el); panel.appendChild(el); }
    });
    if (!tg && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place, { once: true, signal: signal });
  }
  function build() {
    var nav = document.querySelector('.top nav');
    if (!nav || panel) return;
    links = [].filter.call(nav.querySelectorAll('a'), function (a) { return !a.classList.contains('name'); });
    if (!links.length) return;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'site-menu');
    btn.setAttribute('aria-label', label);
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 9h14"/><path d="M5 15h14"/></svg>';
    nav.appendChild(btn);
    panel = document.createElement('nav');
    panel.id = 'site-menu';
    panel.className = 'menu';
    panel.setAttribute('aria-label', label);
    links.forEach(function (a) {
      var c = a.cloneNode(true);
      c.removeAttribute('class');
      panel.appendChild(c);
    });
    links = [].slice.call(panel.querySelectorAll('a'));
    scrim = document.createElement('div');
    scrim.className = 'menu-scrim';
    scrim.addEventListener('click', function () { setOpen(false, true); });
    document.querySelector('header.top').after(panel, scrim);
    place();
    root.classList.add('menu-ready');
    btn.addEventListener('click', function () { setOpen(!isOpen); });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a') && !e.target.closest('.langsw')) setOpen(false);
    });
    panel.addEventListener('keydown', function (e) {
      var f = panel.querySelectorAll('a,button'), last = f[f.length - 1];
      if (e.key === 'Tab' && !e.shiftKey && e.target === last) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) setOpen(false, true);
    }, { signal: signal });
  }
  function teardown() {
    if (!panel) return;
    if (isOpen) setOpen(false);
    moved.forEach(function (el) { document.body.appendChild(el); });
    moved = [];
    panel.remove();
    scrim.remove();
    btn.remove();
    panel = scrim = btn = null;
    root.classList.remove('menu-ready');
  }
  function sync() { if (mq.matches) build(); else teardown(); }
  mq.addEventListener('change', sync, { signal: signal });
  signal.addEventListener('abort', teardown);
  sync();
});


/* EN/KO switch. The pair of pages stays the no-JS path (plain links in the .langsw nav). With JS, the paired page is
   fetched and its header, main and evidence button replace the current ones, and the address bar is rewritten to the paired page (history.replaceState).
   The choice is saved and applied on every page load; a tiny script in <head> hides the page until that swap ends. */
(function () {
  var root = document.documentElement, nav = document.querySelector('.langsw');
  var pages = {}, saved = null, token = 0, controller = null, status = null, pending = null;
  ['en', 'ko'].forEach(function (l) {
    var a = document.querySelector('link[rel="alternate"][hreflang="' + l + '"]');
    /* only a plain file name is taken from the (absolute) alternate, so the pair always resolves next to this page */
    var seg = a && new URL(a.href).pathname.split('/').pop();
    if (seg && /^[\w-]+\.html$/.test(seg)) pages[l] = new URL('./' + seg, location.href).href;
  });
  try { saved = localStorage.getItem('lang'); } catch (e) {}
  function reveal() { root.removeAttribute('data-lang-pending'); }

  /* (re)bind everything that depends on the page content */
  function run() {
    if (controller) controller.abort();
    controller = new AbortController();
    site.inits.forEach(function (init) { init(controller.signal); });
    site.first = false;
  }
  function boot() {
    if (!nav || !pages.en || !pages.ko) { reveal(); return run(); }
    /* the live region exists before the first swap, so the first announcement is read */
    status = document.createElement('p');
    status.className = 'sr';
    status.setAttribute('role', 'status');
    document.body.appendChild(status);
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a || (a.lang !== 'en' && a.lang !== 'ko') || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      try { localStorage.setItem('lang', a.lang); } catch (x) {}
      if (a.lang !== root.lang) show(a.lang, true);
      else {
        /* the last click wins: drop a swap still on its way, and wake the page if that swap was the first load's */
        ++token;
        if (pending) pending.abort();
        if (site.first) { reveal(); run(); }
      }
    });
    /* back from the bfcache: the choice may have changed on another page since this one was frozen */
    addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      var now = null;
      try { now = localStorage.getItem('lang'); } catch (x) {}
      if ((now === 'en' || now === 'ko') && now !== root.lang) show(now, false);
    });
    if ((saved === 'en' || saved === 'ko') && saved !== root.lang) show(saved, false, true);
    else { reveal(); run(); }
  }

  /* the section the reader is looking at: its id and where it sits, so the new language lands on the same spot */
  function mark() {
    var line = document.querySelector('.top').getBoundingClientRect().bottom, found = null;
    [].forEach.call(document.querySelectorAll('main [id]'), function (el) {
      var t = el.getBoundingClientRect().top;
      if (t <= line + 8) found = { id: el.id, off: t };
    });
    return found || { ratio: scrollY / Math.max(1, document.documentElement.scrollHeight) };
  }
  function restore(m) {
    var el = m.id && document.getElementById(m.id);
    if (el) scrollBy({ top: el.getBoundingClientRect().top - m.off, behavior: 'instant' });
    else scrollTo({ top: (m.ratio || 0) * document.documentElement.scrollHeight, behavior: 'instant' });
  }

  /* the automatic swap on first load keeps a deep link: the new page scrolls to the #target the way a normal landing does */
  function land(m, hash) {
    var t = null;
    if (hash && location.hash.length > 1) { try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (x) {} }
    if (t) {
      /* the browser's own smooth scroll to this #target may still be running on the old page: stop it, then jump */
      root.style.scrollBehavior = 'auto';
      t.scrollIntoView({ behavior: 'instant' });
      /* a last frame of that animation can still land after the jump: jump once more, then hand scrolling back */
      requestAnimationFrame(function () {
        t.scrollIntoView({ behavior: 'instant' });
        requestAnimationFrame(function () { root.style.scrollBehavior = ''; });
      });
    } else restore(m);
  }

  function show(lang, announce, deepLink) {
    var mine = ++token, m = mark();
    /* a slow or hung fetch gives up: the reader should not see a language change after they started reading */
    if (pending) pending.abort();
    var ctl = pending = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, announce ? 4000 : 2500);
    fetch(pages[lang], { signal: ctl.signal }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (html) {
      clearTimeout(timer);
      if (mine !== token) return;
      var doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('main') || !doc.querySelector('header.top')) throw new Error('not a page');
      if (controller) controller.abort();
      ['.skip', 'header.top', 'main', '.fab'].forEach(function (sel) {
        var old = document.querySelector(sel), fresh = doc.querySelector(sel);
        if (old && fresh) old.replaceWith(fresh);
      });
      root.lang = lang;
      document.title = doc.title;
      /* the head describes the page in view: canonical and the share tags follow the new language */
      [].forEach.call(doc.head.querySelectorAll('link[rel="canonical"], meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]'), function (fresh) {
        var link = fresh.localName === 'link', key = fresh.getAttribute('property') || fresh.getAttribute('name');
        var old = document.head.querySelector(link ? 'link[rel="canonical"]' : 'meta[' + (fresh.hasAttribute('property') ? 'property' : 'name') + '="' + key + '"]');
        if (old) old.setAttribute(link ? 'href' : 'content', fresh.getAttribute(link ? 'href' : 'content'));
      });
      /* replace, not push: Back still leaves the page, and the address bar and a copied link name the language shown */
      try { history.replaceState(history.state, '', pages[lang] + location.search + location.hash); } catch (x) {}
      nav.setAttribute('aria-label', lang === 'ko' ? '언어' : 'Language');
      [].forEach.call(nav.querySelectorAll('a'), function (a) {
        if (a.lang === lang) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      run();
      land(m, deepLink);
      reveal();
      if (announce) {
        status.lang = lang;
        status.textContent = lang === 'ko' ? '한국어로 바꿨습니다.' : 'Switched to English.';
      }
    }).catch(function () {
      clearTimeout(timer);
      /* a failed swap falls back to the plain page link */
      if (mine !== token) return;
      reveal();
      if (announce) location.href = pages[lang] + location.hash;
      else run();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
