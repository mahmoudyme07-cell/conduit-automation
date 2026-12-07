/*
  JARVIS motion kit - stage.js (tested component; JARVIS copies it as-is, never rewrite it per site).
  Studio "stage" carousel, the look of a product-reveal reel: a dark studio, the CENTRE item lit, larger and upright,
  side items darker, smaller and tilted, a glowing halo above the centre, a pedestal below it, the item's name in bold
  caps under it, small < > arrows, gentle floating bob, the spotlight colour following the active item.

  JS CONTRACT - hero stage carousel:
  - .stage[data-stage] > .stage-floor, .stage-halo, .stage-track > .stage-item[data-name][data-desc] > .module
    (.module-icon svg + .module-label), .stage-pedestal, .stage-caption > [data-stage-prev] .stage-name [data-stage-next],
    .stage-desc. Template: jarvis_hub/defaults/motion_kit/stage_hero.html.
  - Item colours come from CSS (--c per nth-child in stage.css); the script copies the active one to --tint on .stage.
  - Arrows, click a side item, drag / touch swipe, trackpad swipe and arrow keys move it. Autoplay every 4.2 s,
    paused on hover, focus, drag or off-screen; no autoplay for prefers-reduced-motion.
  - Works with or without main.js. Without JS the modules sit in a simple scrollable row.
*/
(function () {
  'use strict';

  var doc = document;
  var win = window;
  doc.documentElement.classList.add('js');
  var mq = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var prefersReduced = !!(mq && mq.matches);
  var hasIO = 'IntersectionObserver' in win;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }

  /* ---------- Hero stage carousel (studio reel style) ---------- */

  var TILTS = [-13, 11, -8, 15, -11, 9, -14, 12];

  function initStage() {
    toArray(doc.querySelectorAll('[data-stage]')).forEach(function (stage) {
      var items = toArray(stage.querySelectorAll('.stage-item'));
      var n = items.length;
      if (n < 2) return;
      var nameEl = stage.querySelector('.stage-name');
      var descEl = stage.querySelector('.stage-desc');
      var prevBtn = stage.querySelector('[data-stage-prev]');
      var nextBtn = stage.querySelector('[data-stage-next]');
      var active = 0;
      var lastD = items.map(function () { return 0; });
      var spacing = 100;
      var timer = 0;
      var hovering = false;
      var focused = false;
      var inView = true;
      var drag = null;
      var suppressClick = false;
      var wheelLock = 0;

      function wrap(i) {
        return ((i % n) + n) % n;
      }

      // Signed distance from the active slot, wrapped so items loop around.
      function offset(i, pos) {
        var d = i - pos;
        d = ((d % n) + n) % n;
        if (d > n / 2) d -= n;
        return d;
      }

      function measure() {
        var mw = items[0].offsetWidth || 100;
        var w = stage.offsetWidth || 320;
        spacing = clamp(w * 0.24, mw * 0.95, mw * 1.35);
      }

      function place(pos) {
        items.forEach(function (item, i) {
          var d = offset(i, pos);
          var ad = Math.abs(d);
          var near = Math.min(ad, 1);
          var x = ad <= 1 ? d * spacing : (d > 0 ? 1 : -1) * (spacing + (ad - 1) * spacing * 0.78);
          var s = ad <= 1 ? 1.12 - 0.4 * ad : Math.max(0.5, 0.72 - (ad - 1) * 0.14);
          var y = near * (i % 2 ? -14 : 12);
          var o = ad > 2.6 ? 0 : ad > 2 ? (2.6 - ad) / 0.6 : 1;
          if (Math.abs(d - lastD[i]) > n / 2 - 0.5) {
            item.classList.add('is-wrap');
            win.requestAnimationFrame(function () {
              win.requestAnimationFrame(function () { item.classList.remove('is-wrap'); });
            });
          }
          lastD[i] = d;
          item.style.setProperty('--x', x.toFixed(1) + 'px');
          item.style.setProperty('--y', y.toFixed(1) + 'px');
          item.style.setProperty('--r', (TILTS[i % TILTS.length] * near).toFixed(2) + 'deg');
          item.style.setProperty('--s', s.toFixed(3));
          item.style.setProperty('--b', (1 - 0.62 * near).toFixed(3));
          item.style.setProperty('--sat', (1 - 0.45 * near).toFixed(3));
          item.style.setProperty('--o', o.toFixed(3));
          item.style.setProperty('--z', String(100 - Math.round(ad * 10)));
        });
      }

      function go(index, fromUser) {
        active = wrap(index);
        var item = items[active];
        items.forEach(function (el, i) {
          el.classList.toggle('is-active', i === active);
          el.setAttribute('aria-hidden', i === active ? 'false' : 'true');
        });
        var tint = win.getComputedStyle(item).getPropertyValue('--c').trim();
        if (tint) stage.style.setProperty('--tint', tint);
        if (nameEl) {
          nameEl.textContent = item.getAttribute('data-name') || '';
          nameEl.classList.remove('is-swap');
          void nameEl.offsetWidth;
          nameEl.classList.add('is-swap');
        }
        if (descEl) descEl.textContent = item.getAttribute('data-desc') || '';
        place(active);
        if (fromUser) restart();
      }

      function step(dir) {
        go(active + dir, true);
      }

      function tick() {
        if (!hovering && !focused && !drag && inView && !doc.hidden) go(active + 1, false);
      }

      function restart() {
        if (prefersReduced) return;
        if (timer) win.clearInterval(timer);
        timer = win.setInterval(tick, 4200);
      }

      if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { step(1); });

      items.forEach(function (item, i) {
        item.addEventListener('click', function () {
          if (suppressClick) return;
          if (i !== active) go(i, true);
        });
      });

      stage.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowLeft') { step(-1); event.preventDefault(); }
        if (event.key === 'ArrowRight') { step(1); event.preventDefault(); }
      });

      // Trackpad swipe (horizontal wheel), like the reference reel.
      stage.addEventListener('wheel', function (event) {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 8) return;
        event.preventDefault();
        var now = Date.now();
        if (now < wheelLock) return;
        wheelLock = now + 550;
        step(event.deltaX > 0 ? 1 : -1);
      }, { passive: false });

      // Drag / touch swipe. Vertical page scroll stays native (touch-action: pan-y).
      stage.addEventListener('pointerdown', function (event) {
        if (event.button !== 0 || (event.target.closest && event.target.closest('.stage-arrow'))) return;
        drag = { x: event.clientX, id: event.pointerId, moved: false, frac: 0 };
        suppressClick = false;
      });

      stage.addEventListener('pointermove', function (event) {
        if (!drag || event.pointerId !== drag.id) return;
        var dx = event.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) > 8) {
          drag.moved = true;
          stage.classList.add('is-dragging');
          if (stage.setPointerCapture) {
            try { stage.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
          }
        }
        if (drag.moved) {
          drag.frac = clamp(-dx / spacing, -2.5, 2.5);
          place(active + drag.frac);
        }
      });

      function endDrag(event) {
        if (!drag || (event && event.pointerId !== drag.id)) return;
        var moved = drag.moved;
        var frac = drag.frac;
        drag = null;
        stage.classList.remove('is-dragging');
        if (moved) {
          suppressClick = true;
          win.setTimeout(function () { suppressClick = false; }, 60);
          var jump = Math.round(frac);
          if (!jump && Math.abs(frac) > 0.18) jump = frac > 0 ? 1 : -1;
          go(active + jump, true);
        }
      }

      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
      stage.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') hovering = true; });
      stage.addEventListener('pointerleave', function () { hovering = false; });
      stage.addEventListener('focusin', function () { focused = true; });
      stage.addEventListener('focusout', function () { focused = false; });

      if (hasIO) {
        new IntersectionObserver(function (entries) {
          inView = entries[0].isIntersecting;
        }).observe(stage);
      }

      var resizeQueued = false;
      win.addEventListener('resize', function () {
        if (resizeQueued) return;
        resizeQueued = true;
        win.requestAnimationFrame(function () {
          resizeQueued = false;
          measure();
          place(active);
        });
      }, { passive: true });
      win.addEventListener('orientationchange', function () {
        win.setTimeout(function () { measure(); place(active); }, 250);
      });

      measure();
      items.forEach(function (item, i) { lastD[i] = offset(i, 0); });
      go(0, false);
      if (nameEl) nameEl.classList.remove('is-swap');
      restart();
    });
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', initStage);
  } else {
    initStage();
  }
})();
