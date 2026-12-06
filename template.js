/* ==========================================================================
   Page behaviour for the flow template. Runs alongside the scrollcraft engine
   (never edits it). Bespoke moves read each act's --sc-p and our own data
   attributes. No network calls; votes live in memory and localStorage.
   ========================================================================== */
(function () {
  'use strict';

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var smooth = function (x) { x = clamp01(x); return x * x * (3 - 2 * x); };
  var progress = function (el) { return parseFloat(el.style.getPropertyValue('--sc-p')) || 0; };

  /* ---------------------------------------------- before the engine mounts */

  // Institutions bullets: one beat each, all leaving together at the end of
  // the split phase. Written as engine cues so the engine drives them.
  $$('[data-beat]').forEach(function (el) {
    var from = parseFloat(el.getAttribute('data-beat'));
    var to = 0.47, w = to - from;
    el.setAttribute('data-sc-cue', from + ' ' + to + ' ' + (0.06 / w).toFixed(3) + ' ' + (0.04 / w).toFixed(3));
  });

  // Hero title: each word rises from behind its own mask on load.
  var title = $('#heroTitle');
  if (title) {
    var words = title.textContent.trim().split(/\s+/);
    title.textContent = '';
    title.setAttribute('aria-label', words.join(' '));
    words.forEach(function (w, i) {
      var m = document.createElement('span'); m.className = 'hw'; m.setAttribute('aria-hidden', 'true');
      var s = document.createElement('span'); s.className = 'hw__i'; s.style.setProperty('--i', i); s.textContent = w;
      m.appendChild(s); title.appendChild(m);
      if (i < words.length - 1) title.appendChild(document.createTextNode(' '));
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { title.classList.add('is-in'); }); });
  }

  var sc = window.ScrollCraft.mount(document.body);

  // Content that opens and closes (quiz verdict, endings) changes the page
  // height under the pinned acts, so the engine has to re-measure.
  if ('ResizeObserver' in window) {
    var pending = false;
    new ResizeObserver(function () {
      if (pending) return; pending = true;
      requestAnimationFrame(function () { pending = false; sc.layout(); });
    }).observe($('main'));
  }

  // The engine staggers reveal children with an inline transition delay.
  // Clear it once they are in, or every later hover waits a second.
  $$('[data-sc-stagger]').forEach(function (el) {
    var mo = new MutationObserver(function () {
      if (!el.classList.contains('sc-in')) return;
      mo.disconnect();
      setTimeout(function () { $$(':scope > *', el).forEach(function (k) { k.style.transitionDelay = ''; }); }, 2200);
    });
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  });

  /* ------------------------------------------------------ chapters + rail */
  var chapters = $$('.chapter');
  var railnav = $('#railnav');
  chapters.forEach(function (ch, i) {
    var li = document.createElement('li');
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Go to ' + ch.getAttribute('data-label'));
    b.innerHTML = '<span class="railnav__lab"></span>';
    b.firstChild.textContent = ch.getAttribute('data-label');
    b.addEventListener('click', function () { go(i); });
    li.appendChild(b); railnav.appendChild(li);
  });
  var dots = $$('#railnav button');

  function chapterTop(i) { return chapters[i].getBoundingClientRect().top + scrollY; }
  function go(i) {
    i = Math.max(0, Math.min(chapters.length - 1, i));
    scrollTo({ top: Math.max(0, Math.round(chapterTop(i))), behavior: reduce ? 'auto' : 'smooth' });
  }
  function currentChapter() {
    var y = scrollY + innerHeight * 0.4, cur = 0;
    for (var i = 0; i < chapters.length; i++) if (chapterTop(i) <= y) cur = i;
    return cur;
  }
  var lastDot = -1;
  function updateDots() {
    var c = currentChapter();
    if (c === lastDot) return;
    lastDot = c;
    dots.forEach(function (d, i) { d.setAttribute('aria-current', i === c ? 'true' : 'false'); });
  }

  // Arrow keys, Space and Page keys jump one act at a time.
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (document.querySelector('dialog[open]')) return;
    if (t.closest && t.closest('input, textarea, select, [role="slider"], [contenteditable="true"]')) return;
    var k = e.key, dir = 0;
    if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) dir = 1;
    else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp' || (k === ' ' && e.shiftKey)) dir = -1;
    else if (k === 'Home') { e.preventDefault(); go(0); return; }
    else if (k === 'End') { e.preventDefault(); go(chapters.length - 1); return; }
    if (!dir) return;
    if (k === ' ' && t.closest && t.closest('button, a, summary, label')) return;
    e.preventDefault();
    var y = scrollY, i;
    if (dir > 0) {
      for (i = 0; i < chapters.length; i++) if (chapterTop(i) > y + 8) { go(i); return; }
      scrollTo({ top: document.documentElement.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    } else {
      for (i = chapters.length - 1; i >= 0; i--) if (chapterTop(i) < y - 8) { go(i); return; }
      go(0);
    }
  });

  var backTop = $('#backTop');
  if (backTop) backTop.addEventListener('click', function (e) { e.preventDefault(); go(0); });

  /* ------------------------------------------------- per frame bespoke moves */
  var heroAct = $('.hero');
  var lockWords = $$('.gbu__w');
  var thesis = $('.hero__thesis');
  var instAct = $('#instAct');
  var litAct = $('#litAct');
  var parch = $('#parch');
  var roadAct = $('#roadAct');
  var roadStage = $('#roadStage');
  var slides = $$('[data-slide]');

  // Who could vote: rough placeholder shares for Athens around 430 BCE.
  var FR = { cit: 0.13, wc: 0.42, met: 0.12, ens: 0.33 };
  var ORDER = ['cit', 'wc', 'met', 'ens'];
  var C = 2 * Math.PI * 25;
  var segEls = {};
  ORDER.forEach(function (k) { segEls[k] = $('[data-seg="' + k + '"]'); });
  var legEls = {};
  ORDER.forEach(function (k) { legEls[k] = $('[data-leg="' + k + '"]'); });
  var pieNum = $('#pieNum');

  function drawPie(p) {
    var q = clamp01((p - 0.5) / 0.44);
    var gone = { ens: smooth(q / 0.28), met: smooth((q - 0.36) / 0.28), wc: smooth((q - 0.72) / 0.28), cit: 0 };
    var off = 0, left = 0;
    ORDER.forEach(function (k) {
      var len = FR[k] * (1 - gone[k]) * C;
      var el = segEls[k];
      el.setAttribute('stroke-dasharray', len.toFixed(3) + ' ' + C.toFixed(3));
      el.setAttribute('stroke-dashoffset', (-off).toFixed(3));
      off += len; left += FR[k] * (1 - gone[k]);
      if (legEls[k]) legEls[k].classList.toggle('is-out', gone[k] > 0.5);
    });
    pieNum.textContent = Math.round(left * 100);
  }

  var cache = {};
  function changed(key, v) { if (cache[key] === v) return false; cache[key] = v; return true; }

  var ugA = [22, 19, 12], ugB = [36, 13, 13];  // good ground to ugly ground

  function frame() {
    var p;
    if (heroAct) {
      p = progress(heroAct);
      if (changed('hero', p)) {
        lockWords.forEach(function (w) { w.classList.toggle('is-locked', p >= parseFloat(w.getAttribute('data-lock'))); });
        if (thesis) thesis.classList.toggle('is-shown', p > 0.16);
      }
    }
    if (instAct) { p = progress(instAct); if (changed('inst', p)) drawPie(p); }
    if (litAct && parch) {
      p = progress(litAct);
      if (changed('lit', p)) parch.style.setProperty('--unroll', reduce ? 1 : smooth((p - 0.1) / 0.32).toFixed(4));
    }
    if (roadAct && roadStage) {
      p = progress(roadAct);
      if (changed('road', p)) {
        var t = smooth((p - 0.42) / 0.36);
        roadStage.style.backgroundColor = 'rgb(' + ugA.map(function (a, i) { return Math.round(a + (ugB[i] - a) * t); }).join(',') + ')';
        roadStage.classList.toggle('is-ugly', t > 0.5);
      }
    }
    if (!reduce) {
      var vh = innerHeight;
      for (var i = 0; i < slides.length; i++) {
        var r = slides[i].getBoundingClientRect();
        if (r.top > vh * 1.2 || r.bottom < -vh * 0.2) continue;
        var s = smooth((vh - r.top) / (vh * 0.55));
        var k = 'sl' + i, v = s.toFixed(3);
        if (changed(k, v)) slides[i].style.setProperty('--slide', v);
      }
    }
    updateDots();
    requestAnimationFrame(frame);
  }
  if (instAct) drawPie(0);
  requestAnimationFrame(frame);

  /* --------------------------------------------------------------- votes */
  var KEY = 'gbu-votes-v1';
  var LABEL = { good: 'Good', bad: 'Bad', ugly: 'Ugly' };
  var TOPIC = { 1: 'Institutions', 2: 'Philosophy', 3: 'Literature', 4: 'Art', 5: 'Architecture' };
  // PLACEHOLDER: Lucas's real verdicts go here once he picks them.
  var LUCAS = { 1: 'bad', 2: 'bad', 3: 'good', 4: 'good', 5: 'ugly' };
  var votes = {};
  try { votes = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { votes = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(votes)); } catch (e) {} }

  $$('.vote').forEach(function (block) {
    var n = block.getAttribute('data-vote');
    var wrap = $('.vote__btns', block);
    ['good', 'bad', 'ugly'].forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'vbtn vbtn--' + v; b.textContent = LABEL[v];
      b.setAttribute('data-v', v); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        votes[n] = votes[n] === v ? undefined : v;
        if (!votes[n]) delete votes[n];
        save(); renderVotes();
      });
      wrap.appendChild(b);
    });
  });

  function renderVotes() {
    var tally = { good: 0, bad: 0, ugly: 0 }, count = 0, agree = 0;
    Object.keys(votes).forEach(function (n) { if (tally[votes[n]] !== undefined) { tally[votes[n]]++; count++; if (LUCAS[n] === votes[n]) agree++; } });
    $$('.vote').forEach(function (block) {
      var n = block.getAttribute('data-vote');
      $$('.vbtn', block).forEach(function (b) { b.setAttribute('aria-pressed', votes[n] === b.getAttribute('data-v') ? 'true' : 'false'); });
      $('.vote__tally', block).textContent = count
        ? 'Your running score: ' + tally.good + ' good, ' + tally.bad + ' bad, ' + tally.ugly + ' ugly. It all shows up on the board at the end.'
        : 'Pick one. Your votes add up on the board at the end.';
    });
    $$('.board__row[data-row]').forEach(function (row) {
      var n = row.getAttribute('data-row');
      var luc = $('[data-who="lucas"]', row), you = $('[data-who="you"]', row);
      luc.setAttribute('data-v', LUCAS[n]);
      luc.innerHTML = '<small>Lucas</small><b></b>';
      $('b', luc).textContent = LABEL[LUCAS[n]];
      luc.classList.add('ph');
      if (votes[n]) {
        you.setAttribute('data-v', votes[n]);
        you.innerHTML = '<small>You</small><b></b>';
        $('b', you).textContent = LABEL[votes[n]];
      } else {
        you.removeAttribute('data-v');
        you.innerHTML = '<small>You</small><button type="button">Go vote</button>';
        $('button', you).addEventListener('click', function () {
          var block = $('.vote[data-vote="' + n + '"]');
          scrollTo({ top: block.getBoundingClientRect().top + scrollY - innerHeight * 0.3, behavior: reduce ? 'auto' : 'smooth' });
        });
      }
    });
    var sum = $('#boardSum');
    if (!count) sum.textContent = 'You have not voted yet. Each section ends with a vote.';
    else if (count < 5) sum.textContent = 'You voted on ' + count + ' of 5. So far you agree with Lucas on ' + agree + '.';
    else sum.textContent = 'You agree with Lucas on ' + agree + ' of 5.';
  }
  $('#clearVotes').addEventListener('click', function () { votes = {}; save(); renderVotes(); });
  renderVotes();

  /* ----------------------------------------------------------------- quiz */
  var REASONS = {
    q3: 'Enslaved people had no political rights at all.',
    q1: 'Women could not vote or speak in the Assembly.',
    q2: 'People born outside Athens were metics: they paid a special tax and never voted.',
    q4: 'A law from 451 BCE said both of your parents had to be Athenian.'
  };
  var quiz = $('#quiz'), verdict = $('#verdict');
  function runQuiz() {
    var names = ['q1', 'q2', 'q3', 'q4'], ans = {}, done = true;
    names.forEach(function (n) { var c = $('input[name="' + n + '"]:checked', quiz); if (!c) done = false; else ans[n] = c.value; });
    if (!done) { verdict.hidden = true; return; }
    var out = ['q3', 'q1', 'q2', 'q4'].filter(function (n) { return ans[n] === 'no'; });
    verdict.hidden = false;
    verdict.classList.toggle('is-no', out.length > 0);
    verdict.innerHTML = '';
    var h = document.createElement('h3');
    h.textContent = out.length ? 'Sorry. You could not vote.' : 'You could vote. You are part of a small club.';
    verdict.appendChild(h);
    var ul = document.createElement('ul');
    (out.length ? out.map(function (n) { return REASONS[n]; })
                : ['You also had to be over 18 and finish your military training. Placeholder line to check.']).forEach(function (t) {
      var li = document.createElement('li'); li.textContent = t; ul.appendChild(li);
    });
    verdict.appendChild(ul);
    var again = document.createElement('button');
    again.type = 'button'; again.className = 'linkbtn'; again.textContent = 'Start over';
    again.addEventListener('click', function () { $$('input', quiz).forEach(function (i) { i.checked = false; }); runQuiz(); $('input', quiz).focus(); });
    verdict.appendChild(again);
  }
  quiz.addEventListener('change', runQuiz);

  /* ----------------------------------------------------------- flip cards */
  $$('.flip').forEach(function (f) {
    f.addEventListener('click', function () { f.setAttribute('aria-pressed', f.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
  });

  /* ------------------------------------------------------ Aristotle dial */
  var CELLS = {
    '1-all':  ['Monarchy', 'One ruler who actually looks out for everyone. A plain English example goes here.'],
    '1-self': ['Tyranny', 'One ruler who only looks out for himself. A plain English example goes here.'],
    '2-all':  ['Aristocracy', 'The best few rule for everyone. A plain English example goes here.'],
    '2-self': ['Oligarchy', 'The rich few rule for themselves. A plain English example goes here.'],
    '3-all':  ['Polity', 'The many rule for the good of everyone. Aristotle liked this one best. A plain English example goes here.'],
    '3-self': ['Democracy', 'To Aristotle, the poor many ruling for themselves. A plain English example goes here.']
  };
  var dial = $('#dial'), dn = 3, ds = 'all';
  var WORD = { 1: 'One', 2: 'Few', 3: 'Many' };
  function renderDial() {
    dial.value = dn; dial.setAttribute('aria-valuetext', WORD[dn]);
    $$('.dial__ticks button').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-n') === dn ? 'true' : 'false'); });
    $$('.toggle__row button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-s') === ds ? 'true' : 'false'); });
    var key = dn + '-' + ds;
    $$('.cell').forEach(function (c) { c.classList.toggle('is-lit', c.getAttribute('data-cell') === key); c.setAttribute('aria-pressed', c.getAttribute('data-cell') === key ? 'true' : 'false'); });
    $('#aristName').textContent = CELLS[key][0];
    $('#aristEx').textContent = CELLS[key][1];
  }
  dial.addEventListener('input', function () { dn = +dial.value; renderDial(); });
  $$('.dial__ticks button').forEach(function (b) { b.addEventListener('click', function () { dn = +b.getAttribute('data-n'); renderDial(); }); });
  $$('.toggle__row button').forEach(function (b) { b.addEventListener('click', function () { ds = b.getAttribute('data-s'); renderDial(); }); });
  $$('.cell').forEach(function (c) {
    c.addEventListener('click', function () { var k = c.getAttribute('data-cell').split('-'); dn = +k[0]; ds = k[1]; renderDial(); });
  });
  renderDial();

  /* --------------------------------------------------------------- popups */
  $$('[data-pop]').forEach(function (b) {
    b.addEventListener('click', function () { var d = document.getElementById(b.getAttribute('data-pop')); if (d && d.showModal) d.showModal(); });
  });
  $$('dialog.pop').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d || e.target.hasAttribute('data-close')) d.close(); });
  });

  /* ------------------------------------------------------ choose the ending */
  var endOut = $('#endingOut'), endYou = $('#endingYou');
  var ENDS = {
    spare: 'You would spare him. Aeneas almost does too, and then he sees something that changes his mind.',
    kill: 'That is exactly what Aeneas does. The whole epic ends on that one angry moment.'
  };
  $$('[data-end]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-end');
      $$('[data-end]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      endYou.textContent = ENDS[v];
      endOut.hidden = false;
    });
  });
  $('#endingReset').addEventListener('click', function () {
    var cur = $('[data-end][aria-pressed="true"]');
    var other = $$('[data-end]').filter(function (x) { return x !== cur; })[0];
    if (other) { other.click(); other.focus(); }
  });

  /* ------------------------------------------------------------- hotspots */
  $$('.hs').forEach(function (h) {
    h.addEventListener('click', function () {
      var n = h.getAttribute('data-hs');
      $$('.hs').forEach(function (x) { x.setAttribute('aria-pressed', x === h ? 'true' : 'false'); });
      $$('[data-note]').forEach(function (a) { a.hidden = a.getAttribute('data-note') !== n; });
    });
  });

  /* ------------------------------------------------------- compare slider */
  var cmp = $('#cmp');
  if (cmp) {
    var pos = 50, dragging = false;
    var setPos = function (v) {
      pos = Math.max(0, Math.min(100, v));
      cmp.style.setProperty('--pos', pos + '%');
      cmp.setAttribute('aria-valuenow', Math.round(pos));
      cmp.setAttribute('aria-valuetext', pos < 34 ? 'Mostly Doryphoros' : pos > 66 ? 'Mostly Kritios Boy' : 'Half and half');
    };
    var fromEvent = function (e) { var r = cmp.getBoundingClientRect(); setPos((e.clientX - r.left) / r.width * 100); };
    cmp.addEventListener('pointerdown', function (e) {
      dragging = true; fromEvent(e);
      if (e.pointerType === 'mouse') { try { cmp.setPointerCapture(e.pointerId); } catch (err) {} }
    });
    cmp.addEventListener('pointermove', function (e) { if (dragging) fromEvent(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { cmp.addEventListener(t, function () { dragging = false; }); });
    cmp.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 20 : 5;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setPos(pos - step); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setPos(pos + step); }
      else if (e.key === 'Home') { e.preventDefault(); setPos(0); }
      else if (e.key === 'End') { e.preventDefault(); setPos(100); }
    });
    setPos(50);
  }

  /* --------------------------------------------------------- arch puzzle */
  var svg = $('#archSvg'), scene = $('#scene'), key = $('#keystone');
  if (svg && scene && key) {
    var NS = 'http://www.w3.org/2000/svg';
    var CX = 200, CY = 260, R1 = 110, R2 = 150, VW = 480, VH = 360;
    var TARGET = { x: CX / VW * 100, y: (CY - (R1 + R2) / 2) / VH * 100 };
    var TRAY = { x: 88.5, y: 83.3 };
    var mk = function (tag, attrs) { var el = document.createElementNS(NS, tag); for (var a in attrs) el.setAttribute(a, attrs[a]); svg.appendChild(el); return el; };
    var pt = function (r, deg) { var a = deg * Math.PI / 180; return (CX + r * Math.cos(a)).toFixed(2) + ' ' + (CY - r * Math.sin(a)).toFixed(2); };
    var sector = function (a0, a1) {
      return 'M ' + pt(R2, a0) + ' A ' + R2 + ' ' + R2 + ' 0 0 1 ' + pt(R2, a1) +
             ' L ' + pt(R1, a1) + ' A ' + R1 + ' ' + R1 + ' 0 0 0 ' + pt(R1, a0) + ' Z';
    };
    mk('rect', { class: 'ground', x: 0, y: 320, width: VW, height: 40 });
    mk('rect', { class: 'deck', x: 30, y: 70, width: 340, height: 38 });
    mk('rect', { class: 'chan', x: 34, y: 76, width: 332, height: 16 });
    mk('path', { class: 'deck', d: 'M 30 108 L 30 260 L 50 260 A 150 150 0 0 1 200 110 L 30 108 Z' });
    mk('path', { class: 'deck', d: 'M 370 108 L 370 260 L 350 260 A 150 150 0 0 0 200 110 L 370 108 Z' });
    mk('rect', { class: 'pier', x: 50, y: 260, width: 40, height: 60 });
    mk('rect', { class: 'pier', x: 310, y: 260, width: 40, height: 60 });
    for (var i = 0; i < 9; i++) {
      var a0 = 180 - i * 20 - 0.8, a1 = 180 - (i + 1) * 20 + 0.8;
      if (i === 4) { mk('path', { class: 'gap', d: sector(a0, a1) }); continue; }
      var cls = 'stone ' + (i < 4 ? 'stone--l' : 'stone--r') + (i === 3 ? ' stone--sag-l' : '') + (i === 5 ? ' stone--sag-r' : '');
      mk('path', { class: cls, d: sector(a0, a1) });
    }
    var water = $('#water');
    water.style.left = (34 / VW * 100) + '%'; water.style.width = (332 / VW * 100) + '%';
    water.style.top = (76 / VH * 100) + '%'; water.style.height = (16 / VH * 100) + '%';

    var solved = false, drag = null;
    var place = function (x, y) { key.style.left = x + '%'; key.style.top = y + '%'; key.style.transform = ''; };
    var setSolved = function (on) {
      solved = on;
      scene.classList.toggle('is-solved', on);
      document.body.classList.toggle('arch-solved', on);
      place(on ? TARGET.x : TRAY.x, on ? TARGET.y : TRAY.y);
      $('#archStatus').textContent = on ? 'Locked. Now the water flows.' : 'The arch is open. The channel is dry.';
      $('#archStatus').classList.toggle('is-done', on);
      $('#archReset').hidden = !on;
      $('#aqState').textContent = on ? 'Flowing. Every stone is holding up the water.' : 'Dry. Build the arch above to fill it.';
      key.setAttribute('aria-label', on ? 'Keystone, locked in place.' : 'Keystone. Press Enter to place it in the arch.');
    };
    key.addEventListener('pointerdown', function (e) {
      if (solved) return;
      e.preventDefault();
      try { key.setPointerCapture(e.pointerId); } catch (err) {}
      drag = { x0: e.clientX, y0: e.clientY, moved: false };
      key.classList.add('is-dragging');
    });
    key.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      key.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    var endDrag = function (e) {
      if (!drag) return;
      key.classList.remove('is-dragging');
      var d = drag; drag = null;
      if (!d.moved) { setSolved(true); return; }   // a tap places it
      var sr = scene.getBoundingClientRect(), kr = key.getBoundingClientRect();
      var kx = (kr.left + kr.width / 2 - sr.left) / sr.width * 100;
      var ky = (kr.top + kr.height / 2 - sr.top) / sr.height * 100;
      var near = Math.hypot(kx - TARGET.x, (ky - TARGET.y) * VH / VW) < 13;
      if (near) setSolved(true);
      else { key.style.transform = ''; }
    };
    key.addEventListener('pointerup', endDrag);
    key.addEventListener('pointercancel', function () { if (drag) { drag = null; key.classList.remove('is-dragging'); key.style.transform = ''; } });
    key.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !solved) { e.preventDefault(); setSolved(true); } });
    key.addEventListener('click', function (e) { if (e.detail === 0 && !solved) setSolved(true); });
    $('#archReset').addEventListener('click', function () { setSolved(false); key.focus(); });
    setSolved(false);
  }
})();
