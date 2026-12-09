/* Small state engine for prototypes and mockups, table sort, linked heat spots, zoom.
   Without this script every state is listed one after another and images open as files. */
site.inits.push(function (signal) {
  var ko = document.documentElement.lang === 'ko';
  function pairs(s) { return s.split(' ').map(function (p) { return p.split(':'); }); }
  function shown(el) { return !!el.getClientRects().length; }
  function all(root, sel) { return [].slice.call(root.querySelectorAll(sel)); }

  all(document, '[data-proto]').forEach(function (root) {
    var state = {};
    pairs(root.getAttribute('data-proto')).forEach(function (kv) { state[kv[0]] = kv[1]; });
    var status = root.querySelector('.status');
    function render() {
      all(root, '[data-when]').forEach(function (el) {
        el.classList.toggle('on', pairs(el.getAttribute('data-when')).every(function (kv) { return state[kv[0]] === kv[1]; }));
      });
      all(root, '[data-pressed]').forEach(function (b) {
        var kv = b.getAttribute('data-pressed').split(':');
        b.setAttribute('aria-pressed', state[kv[0]] === kv[1]);
      });
      all(root, '[data-row]').forEach(function (r) { r.classList.toggle('sel-row', state.spot === r.getAttribute('data-row')); });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || !root.contains(b)) return;
      if (b.hasAttribute('data-sort')) return sort(b);
      var to = b.getAttribute('data-to');
      if (!to) return;
      var screen = b.closest('[data-screen]');
      pairs(to).forEach(function (kv) { state[kv[0]] = kv[1]; });
      render();
      if (status) status.textContent = b.getAttribute('data-msg') || '';
      /* the pressed control left the screen: keep keyboard focus inside the prototype */
      if (screen && !shown(b)) {
        var next = all(root, '[data-screen] button').filter(shown)[0] || all(root, 'button[data-to="' + to + '"]').filter(shown)[0];
        if (next) next.focus({ preventScroll: true });
      }
    });
    function sort(b) {
      var key = b.getAttribute('data-sort'), group = b.parentNode;
      all(group, 'button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      var box = group.nextElementSibling;
      var list = box.matches('ul') ? box : box.querySelector('tbody');
      all(list, ':scope > *').sort(function (a, c) {
        return key === 'name' ? a.getAttribute('data-name').localeCompare(c.getAttribute('data-name'), ko ? 'ko' : 'en') : c.getAttribute('data-' + key) - a.getAttribute('data-' + key);
      }).forEach(function (n) { list.appendChild(n); });
    }
    function hi(e, on) {
      var s = e.target.closest('[data-hi],[data-row]');
      if (!s || !root.contains(s)) return;
      var k = s.getAttribute('data-hi') || s.getAttribute('data-row');
      all(root, '[data-hi="' + k + '"],[data-row="' + k + '"]').forEach(function (x) { x.classList.toggle('hi', on); });
    }
    root.addEventListener('pointerover', function (e) { hi(e, true); });
    root.addEventListener('pointerout', function (e) { hi(e, false); });
    root.addEventListener('focusin', function (e) { hi(e, true); });
    root.addEventListener('focusout', function (e) { hi(e, false); });
    render();
  });

  /* zoom: one native dialog. Pictures are shown large; mockups are moved in, so they stay interactive, and moved back. */
  if (!window.HTMLDialogElement) return;
  var dlg = document.createElement('dialog');
  dlg.className = 'zoom';
  dlg.innerHTML = '<div class="zbar"><p></p><button type="button" class="zclose"></button></div><div class="zbody" tabindex="0"></div>';
  document.body.appendChild(dlg);
  signal.addEventListener('abort', function () { dlg.remove(); });
  var title = dlg.querySelector('p'), close = dlg.querySelector('.zclose'), body = dlg.querySelector('.zbody'), back = null, opener = null;
  close.textContent = ko ? '닫기' : 'Close';
  function open(label, node, from) {
    opener = from;
    title.textContent = label;
    dlg.setAttribute('aria-label', label);
    body.appendChild(node);
    dlg.showModal();
    close.focus();
  }
  close.addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  /* Escape closes only the dialog, not the evidence layer underneath */
  dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') e.stopPropagation(); });
  dlg.addEventListener('close', function () {
    if (back) { back(); back = null; }
    body.textContent = '';
    if (opener) opener.focus({ preventScroll: true });
  });
  all(document, 'a[data-zoom-img]').forEach(function (a) {
    a.setAttribute('aria-haspopup', 'dialog');
    a.setAttribute('role', 'button');
    a.setAttribute('aria-label', (ko ? '크게 보기: ' : 'Enlarge: ') + a.querySelector('img').alt);
    a.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); a.click(); } });
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      var src = a.querySelector('img'), big = new Image();
      big.src = a.href; big.alt = src.alt;
      big.width = src.getAttribute('width'); big.height = src.getAttribute('height');
      open(src.alt, big, a);
    });
  });
  /* one short hint under the first picture stage; CSS shows it on small screens only */
  var stage = document.querySelector('.cvis');
  if (stage && stage.querySelector('a[data-zoom-img]')) {
    var hint = document.createElement('p');
    hint.className = 'zhint';
    var many = stage.querySelectorAll('a[data-zoom-img]').length > 1;
    hint.textContent = ko ? (many ? '옆으로 밀면 다음 화면, 누르면 확대' : '화면을 누르면 확대') : (many ? 'Swipe for more, tap to enlarge' : 'Tap the screen to enlarge');
    stage.appendChild(hint);
  }
  all(document, '[data-zoom]').forEach(function (mk) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'zbtn';
    b.textContent = ko ? '크게 보기' : 'Enlarge';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', b.textContent + ': ' + mk.getAttribute('data-zoom'));
    mk.querySelector('.mbar').appendChild(b);
    b.addEventListener('click', function () {
      if (dlg.open) return dlg.close();
      var hold = document.createElement('div');
      hold.style.height = mk.offsetHeight + 'px';
      mk.parentNode.insertBefore(hold, mk);
      back = function () { hold.parentNode.replaceChild(mk, hold); b.hidden = false; };
      b.hidden = true;
      open(mk.getAttribute('data-zoom'), mk, b);
    });
  });
});
