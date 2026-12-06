/*
  Inertia layer for the page scroll.

  Chrome on Windows and Chromebooks moves the page in hard steps per wheel notch
  and stops dead. This takes over the wheel: each notch adds to a target, and the
  page eases toward that target every frame, so a flick keeps gliding for a beat
  after the hand stops. The real scroll position still moves (window.scrollTo),
  so the scrollcraft engine and everything reading scrollY keep working.

  Off when: reduced motion is on, the device is touch only, or the wheel event
  happens inside a sideways pan rail (those scroll on their own axis).
*/
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (reduce || !finePointer) return;

  var EASE = 0.05;         // share of the remaining distance covered per frame; lower = longer glide (0.085 felt stiff to George, 2026-12-05)
  var NOTCH_PX = 110;      // one wheel notch (deltaMode line) in pixels
  var MAX_STEP = 1400;     // cap per event so a fast spin cannot launch the page
  var target = scrollY, current = scrollY, running = false, settleFrames = 0;

  function maxScroll() {
    return Math.max(0, document.documentElement.scrollHeight - innerHeight);
  }

  function frame() {
    var diff = target - current;
    if (Math.abs(diff) < 0.4) {
      current = target;
      scrollTo({ top: current, behavior: 'instant' });
      running = false;
      return;
    }
    current += diff * EASE;
    scrollTo({ top: current, behavior: 'instant' });
    requestAnimationFrame(frame);
  }

  function start() {
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  addEventListener('wheel', function (e) {
    if (e.ctrlKey) return;                                  // pinch zoom
    if (e.target.closest && e.target.closest('[data-sc-pan], [data-sc-pan-rail], .pan__rail')) {
      // Inside a sideways rail: let the rail handle horizontal intent, take vertical.
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    }
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= NOTCH_PX;                   // lines → px
    else if (e.deltaMode === 2) dy *= innerHeight;           // pages → px
    dy = Math.max(-MAX_STEP, Math.min(MAX_STEP, dy));
    e.preventDefault();
    if (!running) { current = scrollY; target = scrollY; }
    target = Math.max(0, Math.min(maxScroll(), target + dy));
    start();
  }, { passive: false });

  // Anything else that moves the page (keys, rail dots, anchor jumps, drag on
  // the scrollbar) resets the baseline so the next wheel notch starts from where
  // the page actually is instead of snapping back to a stale target.
  addEventListener('scroll', function () {
    if (!running) { current = scrollY; target = scrollY; }
  }, { passive: true });

  addEventListener('resize', function () {
    target = Math.min(target, maxScroll());
  });
})();
