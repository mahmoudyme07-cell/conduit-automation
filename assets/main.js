/*
  Conduit Automation - shared behaviour.
  Vanilla JS. No libraries, no inline event attributes. The only network request is the
  inquiry form's POST to its own action URL, and only when an access key is set.

  Markup contract:
  - Mobile menu: .nav-toggle[aria-controls="site-nav"] and #site-nav (inside .site-header).
  - Scroll reveal: .reveal and .timeline (timeline .step children stagger in).
  - FAQ: .faq-item containing a .faq-q button (aria-expanded) and its .faq-a panel.
  - Pricing: [data-price-toggle] wrapper containing buttons with [data-billing="monthly"|"yearly"].
    Any element with [data-monthly="..."] and/or [data-yearly="..."] gets its text replaced
    by the value for the active cycle. The first button with aria-pressed="true" sets the
    initial cycle; otherwise monthly is used.
  - Magnetic buttons: .btn[data-magnetic]. Tilt: .card and .price-card (fine pointers only).
  - Inquiry form: form[data-inquiry-form][data-email][data-whatsapp] (digits or +country
    format accepted for data-whatsapp). Each field sits in a .field wrapper; its error text
    goes in the element right after the .field (created automatically if missing).
    Optional [data-form-status] element receives the status box. Required selects must have a
    placeholder option with value="".

  JS CONTRACT - plan picker (pricing page):
  - Buttons: [data-plan-select="starter|professional|enterprise"]. Optional wrapper [data-plan-picker].
    The script sets aria-expanded and aria-controls on each button, and toggles .is-selected on a
    .price-card ancestor if one exists.
  - Panels: [data-plan-detail="starter|professional|enterprise"]. Only one is shown at a time
    (the hidden attribute is toggled). Without JS every panel stays visible in order.
    Professional is open by default, or the button with aria-expanded="true" if one is set.
  - Prices inside a panel use [data-monthly] / [data-yearly] and follow the billing toggle.
  - Keyboard: Arrow keys, Home and End move focus between plan buttons. Enter or Space chooses.

  JS CONTRACT - motion (all optional, all degrade to static content):
  - [data-parallax="0.12"]: decorative elements only (e.g. .glow). Moves with transform.
  - .timeline gets --tl (0 to 1) as the reader scrolls; CSS draws the progress fill.
  - Internal page links fade the page out before navigating. Same-page anchors scroll smoothly.

*/

/*
  Optional enhancements (not part of the contract above, all degrade to static content):
  - Grid children, .highlights, .differentiators, .section-title, .cta-band, .form, .table-wrap and .reveal
    elements reveal with a short stagger once they enter the screen. Anything already past the
    viewport edge is shown on the next scroll frame, so nothing stays hidden.
  - [data-count]: counts up its own numeric text once visible. Only the number already in the
    markup is animated; nothing is invented.
  - [data-progress="0-100"]: fills a progress bar (.progress) to that real value once visible.
  - Same-page links (a[href^="#"]) scroll smoothly below the sticky header and move focus.
  - Sticky header compacts after scrolling; a thin reading-progress bar tracks page scroll.
  - Hamburger morphs to X (CSS). Mobile menu closes on link, Escape, outside tap or breakpoint change.
  - Cards and [data-magnetic] buttons respond to the pointer on fine pointers only.
  - [data-select-plan] buttons inside a .price-card select that plan (legacy hook, still supported).
  - Inquiry form delivery: when the form's hidden [data-form-key] input has a value, a valid
    inquiry is POSTed as JSON to the form's action URL (Web3Forms). On failure, or while the key
    is empty, the status box offers prefilled mailto and WhatsApp links instead.
    [data-form-offline-note] elements are removed once online sending is available.
*/
(function () {
  'use strict';

  var doc = document;
  var win = window;
  var root = doc.documentElement;
  root.classList.add('js');

  var mqReduce = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var prefersReduced = !!(mqReduce && mqReduce.matches);
  var mqFine = win.matchMedia ? win.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var canHover = !!(mqFine && mqFine.matches);
  var hasIO = 'IntersectionObserver' in win;

  var SKIP_TYPES = ['submit', 'button', 'reset', 'hidden', 'file', 'image'];
  var SUBJECT = 'Project inquiry - Conduit Automation';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PLAN_TINTS = {
    starter: '#7a7fad',
    professional: '#5e6ad2',
    enterprise: '#828fff'
  };

  // Shared state for the reveal observer (set up in initReveal)
  var pending = [];
  var observer = null;

  var idCounter = 0;
  function uid(prefix) {
    idCounter += 1;
    return prefix + '-' + idCounter;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }

  function ready(fn) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  /* ---------- One shared scroll/resize loop (one listener, one animation frame) ---------- */

  var frameTasks = [];
  var frameQueued = false;

  function runFrame() {
    frameQueued = false;
    for (var i = 0; i < frameTasks.length; i += 1) {
      frameTasks[i]();
    }
  }

  function requestFrame() {
    if (frameQueued) return;
    frameQueued = true;
    win.requestAnimationFrame(runFrame);
  }

  function onFrame(task) {
    frameTasks.push(task);
  }

  win.addEventListener('scroll', requestFrame, { passive: true });
  win.addEventListener('resize', requestFrame, { passive: true });
  win.addEventListener('load', requestFrame);

  /* ---------- Mobile menu (hamburger morphs to X via CSS) ---------- */

  function initMenu() {
    var toggle = doc.querySelector('.nav-toggle');
    var nav = doc.getElementById('site-nav');
    if (!toggle || !nav) return;

    var header = toggle.closest('.site-header') || doc.body;
    var desktop = win.matchMedia ? win.matchMedia('(min-width: 900px)') : null;

    function isDesktop() {
      return !!(desktop && desktop.matches);
    }

    function isOpen() {
      return toggle.getAttribute('aria-expanded') === 'true';
    }

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      nav.classList.toggle('is-open', open);
      doc.body.classList.toggle('menu-open', open && !isDesktop());
    }

    setOpen(isOpen());

    toggle.addEventListener('click', function () {
      setOpen(!isOpen());
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('a')) {
        setOpen(false);
      }
    });

    doc.addEventListener('keydown', function (event) {
      if ((event.key === 'Escape' || event.key === 'Esc') && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });

    // Tapping outside the header (including the dimmed backdrop) closes the panel.
    doc.addEventListener('click', function (event) {
      if (isOpen() && !header.contains(event.target)) {
        setOpen(false);
      }
    });

    if (desktop) {
      var onBreakpoint = function (event) {
        if (event.matches) setOpen(false);
      };
      if (desktop.addEventListener) {
        desktop.addEventListener('change', onBreakpoint);
      } else if (desktop.addListener) {
        desktop.addListener(onBreakpoint);
      }
    }
  }

  /* ---------- Sticky header that compacts after scrolling ---------- */

  function initHeader() {
    var header = doc.querySelector('.site-header');
    if (!header) return;

    function update() {
      header.classList.toggle('is-scrolled', (win.pageYOffset || 0) > 8);
    }

    onFrame(update);
    update();
  }

  /* ---------- Reading progress bar (real page scroll position) ---------- */

  function initScrollProgress() {
    var bar = doc.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(bar);

    onFrame(function () {
      var max = (root.scrollHeight || 0) - win.innerHeight;
      var ratio = max > 0 ? clamp((win.pageYOffset || 0) / max, 0, 1) : 0;
      bar.style.setProperty('--p', ratio.toFixed(4));
    });
  }

  /* ---------- Smooth same-page anchors (offset for sticky header, focus moves to target) ---------- */

  function initAnchors() {
    doc.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
      if (!link) return;

      var id;
      try {
        id = decodeURIComponent(link.getAttribute('href').slice(1));
      } catch (e) {
        return;
      }
      if (!id) return;

      var target = doc.getElementById(id);
      if (!target) return;

      event.preventDefault();

      var header = doc.querySelector('.site-header');
      var offset = (header ? header.offsetHeight : 0) + 16;
      var top = target.getBoundingClientRect().top + (win.pageYOffset || 0) - offset;

      win.scrollTo({
        top: Math.max(0, top),
        behavior: prefersReduced ? 'auto' : 'smooth'
      });

      if (win.history && win.history.pushState) {
        win.history.pushState(null, '', '#' + encodeURIComponent(id));
      }

      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
    });
  }

  /* ---------- Soft page transitions: internal links fade the page out first ---------- */

  function initPageTransitions() {
    if (prefersReduced) return;

    win.addEventListener('pageshow', function () {
      doc.body.classList.remove('is-leaving');
    });

    doc.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var link = event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;

      var href = link.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#') return;
      if (link.origin !== win.location.origin) return;
      if (link.pathname === win.location.pathname && link.search === win.location.search) return;

      event.preventDefault();
      doc.body.classList.add('is-leaving');
      win.setTimeout(function () {
        win.location.href = link.href;
      }, 200);
    });
  }

  /* ---------- Gentle parallax for decorative elements only (transform, not interactive) ---------- */

  function initParallax() {
    var els = toArray(doc.querySelectorAll('[data-parallax]'));
    if (!els.length || prefersReduced) return;

    onFrame(function () {
      var vh = win.innerHeight;
      els.forEach(function (el) {
        var speed = clamp(parseFloat(el.getAttribute('data-parallax')) || 0.1, -0.3, 0.3);
        var r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        var offset = r.top + r.height / 2 - vh / 2;
        el.style.transform = 'translate3d(0, ' + (-offset * speed).toFixed(1) + 'px, 0)';
      });
    });
  }

  /* ---------- Tilt for cards (fine pointers only): sets --tx / --ty, CSS applies them ---------- */

  function initTilt() {
    if (!canHover || prefersReduced) return;

    var items = [];
    toArray(doc.querySelectorAll('.card, .price-card')).forEach(function (card) {
      var item = { el: card, tx: 0, ty: 0, dirty: false };

      card.addEventListener('pointermove', function (event) {
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        item.ty = ((event.clientX - r.left) / r.width - 0.5) * 6;
        item.tx = -((event.clientY - r.top) / r.height - 0.5) * 6;
        item.dirty = true;
        requestFrame();
      });

      card.addEventListener('pointerleave', function () {
        item.tx = 0;
        item.ty = 0;
        item.dirty = true;
        requestFrame();
      });

      items.push(item);
    });

    if (!items.length) return;

    onFrame(function () {
      items.forEach(function (item) {
        if (!item.dirty) return;
        item.dirty = false;
        item.el.style.setProperty('--tx', item.tx.toFixed(2) + 'deg');
        item.el.style.setProperty('--ty', item.ty.toFixed(2) + 'deg');
      });
    });
  }

  /* ---------- Magnetic buttons (fine pointers only, small and capped) ---------- */

  function initMagnetic() {
    if (!canHover || prefersReduced) return;

    toArray(doc.querySelectorAll('.btn[data-magnetic]')).forEach(function (btn) {
      btn.addEventListener('pointermove', function (event) {
        var r = btn.getBoundingClientRect();
        var dx = clamp((event.clientX - (r.left + r.width / 2)) * 0.18, -8, 8);
        var dy = clamp((event.clientY - (r.top + r.height / 2)) * 0.25, -6, 6);
        btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0)';
      });

      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      });
    });
  }

  /* ---------- Timeline progress: --tl follows the scroll, steps are reached once they enter the screen ---------- */

  function initTimelineFill() {
    var timelines = toArray(doc.querySelectorAll('.timeline'));
    if (!timelines.length) return;

    if (prefersReduced) {
      timelines.forEach(function (tl) {
        tl.style.setProperty('--tl', '1');
        toArray(tl.children).forEach(function (step) {
          step.classList.add('is-reached');
        });
      });
      return;
    }

    onFrame(function () {
      var vh = win.innerHeight;
      var anchor = vh * 0.6;
      timelines.forEach(function (tl) {
        var r = tl.getBoundingClientRect();
        var ratio = clamp((anchor - r.top) / Math.max(r.height, 1), 0, 1);
        tl.style.setProperty('--tl', ratio.toFixed(3));

        // A step is reached once it has entered the lower part of the screen. Never removed again.
        toArray(tl.children).forEach(function (step) {
          if (step.classList.contains('is-reached')) return;
          var sr = step.getBoundingClientRect();
          if (sr.top < vh * 0.92) {
            step.classList.add('is-reached');
          }
        });
      });
    });
  }

  /* ---------- Count-up and progress (only real values already in the markup) ---------- */

  function parseCount(text) {
    var source = String(text || '');
    var match = /-?\d[\d,]*(\.\d+)?/.exec(source);
    if (!match) return null;

    var raw = match[0];
    var prefix = source.slice(0, match.index);
    var suffix = source.slice(match.index + raw.length);
    // Only plain numbers with optional text around them, e.g. "24", "+1,200", "98.5%".
    if (/\d/.test(prefix) || /\d/.test(suffix)) return null;

    var value = parseFloat(raw.replace(/,/g, ''));
    if (!isFinite(value)) return null;

    return {
      original: source,
      prefix: prefix,
      suffix: suffix,
      value: value,
      decimals: (raw.split('.')[1] || '').length,
      grouped: raw.indexOf(',') !== -1
    };
  }

  function formatCount(n, info) {
    var fixed = n.toFixed(info.decimals);
    if (info.grouped) {
      var parts = fixed.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      fixed = parts.join('.');
    }
    return info.prefix + fixed + info.suffix;
  }

  function animateCount(el, info) {
    var start = null;
    var duration = 1400;

    function frame(timestamp) {
      if (start === null) start = timestamp;
      var t = clamp((timestamp - start) / duration, 0, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      if (t < 1) {
        el.textContent = formatCount(info.value * eased, info);
        win.requestAnimationFrame(frame);
      } else {
        el.textContent = info.original;
      }
    }

    win.requestAnimationFrame(frame);
  }

  function prepareProgress(el) {
    var value = parseFloat(el.getAttribute('data-progress'));
    if (!isFinite(value)) return null;
    value = clamp(value, 0, 100);

    if (!el.hasAttribute('role')) {
      el.setAttribute('role', 'progressbar');
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '100');
      el.setAttribute('aria-valuenow', String(value));
    }

    el.style.setProperty('--progress', '0%');
    return function () {
      el.style.setProperty('--progress', value + '%');
    };
  }

  function prepareMetric(el) {
    if (el.hasAttribute('data-count')) {
      var info = parseCount(el.textContent);
      if (!info) return null;
      if (!prefersReduced && hasIO) el.textContent = formatCount(0, info);
      return function () {
        if (!prefersReduced) animateCount(el, info);
      };
    }
    if (el.hasAttribute('data-progress')) {
      return prepareProgress(el);
    }
    return null;
  }

  /* ---------- Scroll reveal: small threshold and margin, short stagger, never stuck hidden ---------- */

  // Shows an element once and stops watching it.
  function settle(el) {
    for (var i = pending.length - 1; i >= 0; i -= 1) {
      if (pending[i].el === el) {
        var entry = pending.splice(i, 1)[0];
        entry.show();
      }
    }
    if (observer) observer.unobserve(el);
  }

  // Anything rendered whose top edge is above 98% of the viewport is shown on the next frame.
  // This is the safety net for late or missing IntersectionObserver callbacks.
  function sweep() {
    if (!pending.length) return;
    var limit = win.innerHeight * 0.98;
    pending.slice().forEach(function (entry) {
      if (!entry.el.getClientRects().length) return; // not rendered (hidden panel, closed FAQ)
      if (entry.el.getBoundingClientRect().top < limit) settle(entry.el);
    });
  }

  // Removes the stagger delay after the entrance, so hover transitions are not delayed later.
  function clearDelay(el) {
    win.setTimeout(function () {
      el.style.removeProperty('--d');
      el.style.removeProperty('--sd');
    }, 1800);
  }

  function initReveal() {
    // Timeline steps: CSS animates them, JS only sets the per-step delay (capped).
    toArray(doc.querySelectorAll('.timeline')).forEach(function (timeline) {
      toArray(timeline.children).forEach(function (step, index) {
        step.style.setProperty('--sd', (Math.min(index, 5) * 0.12).toFixed(2) + 's');
      });
    });

    // Direct children of grids and highlight rows get a short, capped stagger.
    toArray(doc.querySelectorAll('.grid, .highlights, .differentiators')).forEach(function (grid) {
      toArray(grid.children).forEach(function (child, index) {
        if (child.classList.contains('reveal') || child.closest('.timeline')) return;
        child.classList.add('reveal');
        child.style.setProperty('--d', (Math.min(index, 5) * 0.08).toFixed(2) + 's');
      });
    });

    toArray(doc.querySelectorAll('.section-title, .cta-band, .form, .table-wrap, .note')).forEach(function (el) {
      el.classList.add('reveal');
    });

    // Each entry: the element and the function that plays its visible state.
    var entries = [];

    toArray(doc.querySelectorAll('.reveal')).forEach(function (el) {
      entries.push({
        el: el,
        show: function () {
          el.classList.add('is-visible');
          clearDelay(el);
        }
      });
    });

    toArray(doc.querySelectorAll('[data-count], [data-progress]')).forEach(function (el) {
      var show = prepareMetric(el);
      if (show) {
        entries.push({
          el: el,
          show: show
        });
      }
    });

    onFrame(sweep);

    if (!entries.length) return;

    if (prefersReduced || !hasIO) {
      entries.forEach(function (entry) {
        entry.show();
      });
      return;
    }

    pending = entries;

    observer = new IntersectionObserver(function (records) {
      records.forEach(function (record) {
        if (record.isIntersecting) settle(record.target);
      });
    }, { threshold: 0.01, rootMargin: '0px 0px -2% 0px' });

    entries.forEach(function (entry) {
      observer.observe(entry.el);
    });

    sweep();
  }

  /* ---------- FAQ accordion (aria-expanded on the button, panel hidden when closed) ---------- */

  function initFaq() {
    toArray(doc.querySelectorAll('.faq-item')).forEach(function (item) {
      var q = item.querySelector('.faq-q');
      var a = item.querySelector('.faq-a');
      if (!q || !a) return;

      if (!a.id) a.id = uid('faq');
      q.setAttribute('aria-controls', a.id);

      var open = q.getAttribute('aria-expanded') === 'true';
      q.setAttribute('aria-expanded', open ? 'true' : 'false');
      a.hidden = !open;
      item.classList.toggle('is-open', open);

      q.addEventListener('click', function () {
        var next = q.getAttribute('aria-expanded') !== 'true';
        q.setAttribute('aria-expanded', next ? 'true' : 'false');
        a.hidden = !next;
        item.classList.toggle('is-open', next);
      });
    });
  }

  /* ---------- Pricing billing toggle: real monthly / yearly values from the markup ---------- */

  function initBilling() {
    var wraps = toArray(doc.querySelectorAll('[data-price-toggle]'));
    if (!wraps.length) return;

    var priced = toArray(doc.querySelectorAll('[data-monthly], [data-yearly]'));

    wraps.forEach(function (wrap) {
      var buttons = toArray(wrap.querySelectorAll('[data-billing]'));
      if (!buttons.length) return;

      function apply(cycle, animate) {
        buttons.forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-billing') === cycle ? 'true' : 'false');
        });
        wrap.setAttribute('data-cycle', cycle);

        priced.forEach(function (el) {
          var value = el.getAttribute('data-' + cycle);
          if (value === null || el.textContent === value) return;
          el.textContent = value;
          if (animate && !prefersReduced) {
            el.classList.remove('is-swap');
            void el.offsetWidth; // restart the swap animation
            el.classList.add('is-swap');
          }
        });
      }

      var initial = null;
      buttons.forEach(function (b) {
        if (!initial && b.getAttribute('aria-pressed') === 'true') {
          initial = b.getAttribute('data-billing');
        }
      });
      if (!initial) {
        initial = buttons.some(function (b) { return b.getAttribute('data-billing') === 'monthly'; })
          ? 'monthly'
          : buttons[0].getAttribute('data-billing');
      }

      buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          apply(b.getAttribute('data-billing'), true);
        });
      });

      apply(initial, false);
    });
  }

  /* ---------- Plan picker (pricing): one detail panel open at a time, keyboard friendly ---------- */

  function initPlanPicker() {
    var buttons = toArray(doc.querySelectorAll('[data-plan-select]'));
    var panels = toArray(doc.querySelectorAll('[data-plan-detail]'));
    if (!buttons.length || !panels.length) return;

    var byPlan = {};
    panels.forEach(function (p) {
      var key = p.getAttribute('data-plan-detail');
      if (!p.id) p.id = uid('plan-' + key);
      p.setAttribute('role', 'region');
      byPlan[key] = p;
    });

    buttons.forEach(function (b) {
      var key = b.getAttribute('data-plan-select');
      var p = byPlan[key];
      if (!p) return;
      if (!b.id) b.id = uid('plan-btn');
      b.setAttribute('aria-controls', p.id);
      p.setAttribute('aria-labelledby', b.id);
    });

    function select(plan, userInitiated) {
      if (!byPlan[plan]) return;

      buttons.forEach(function (b) {
        var on = b.getAttribute('data-plan-select') === plan;
        b.setAttribute('aria-expanded', on ? 'true' : 'false');
        var card = b.closest('.price-card');
        if (card) card.classList.toggle('is-selected', on);
      });

      panels.forEach(function (p) {
        p.hidden = p.getAttribute('data-plan-detail') !== plan;
      });

      doc.body.setAttribute('data-plan', plan);
      root.style.setProperty('--plan-tint', PLAN_TINTS[plan] || '#5e6ad2');

      // After a visitor picks a plan, bring its panel into view if it is below the fold.
      if (userInitiated && !prefersReduced) {
        var panel = byPlan[plan];
        if (panel.getBoundingClientRect().top > win.innerHeight * 0.85) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }

    // Initial plan: the button with aria-expanded="true", else Professional, else the first one.
    var initial = null;
    buttons.forEach(function (b) {
      if (!initial && b.getAttribute('aria-expanded') === 'true') {
        initial = b.getAttribute('data-plan-select');
      }
    });
    if (!initial || !byPlan[initial]) {
      initial = byPlan.professional ? 'professional' : Object.keys(byPlan)[0];
    }

    buttons.forEach(function (b, index) {
      var key = b.getAttribute('data-plan-select');

      b.addEventListener('click', function () {
        select(key, true);
      });

      b.addEventListener('keydown', function (event) {
        var n = buttons.length;
        var target = null;
        switch (event.key) {
          case 'ArrowRight':
          case 'ArrowDown':
            target = buttons[(index + 1) % n];
            break;
          case 'ArrowLeft':
          case 'ArrowUp':
            target = buttons[(index - 1 + n) % n];
            break;
          case 'Home':
            target = buttons[0];
            break;
          case 'End':
            target = buttons[n - 1];
            break;
          default:
            return;
        }
        event.preventDefault();
        target.focus();
      });
    });

    // Legacy hook: [data-select-plan] inside a .price-card selects that card's plan.
    toArray(doc.querySelectorAll('[data-select-plan]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var plan = b.getAttribute('data-select-plan');
        if (!byPlan[plan]) {
          var card = b.closest('.price-card');
          var own = card ? card.querySelector('[data-plan-select]') : null;
          plan = own ? own.getAttribute('data-plan-select') : null;
        }
        if (plan) select(plan, true);
      });
    });

    select(initial, false);
  }

  /* ---------- Inquiry form: validation, then a status box with links the visitor opens themselves ---------- */

  function labelFor(form, control) {
    var text = '';
    toArray(form.querySelectorAll('label')).forEach(function (label) {
      if (!text && control.id && label.htmlFor === control.id) {
        text = label.textContent;
      }
    });
    if (!text) {
      var wrapping = control.closest('label');
      if (wrapping) text = wrapping.textContent;
    }
    text = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    return text || control.name || control.id || 'Field';
  }

  function problemWith(control) {
    var type = (control.type || '').toLowerCase();
    if (type === 'checkbox') {
      return control.required && !control.checked ? 'Please tick this box.' : '';
    }
    var value = (control.value || '').trim();
    if (control.required && !value) {
      return control.tagName === 'SELECT' ? 'Please choose an option.' : 'This field is required.';
    }
    if (value && type === 'email' && !EMAIL_RE.test(value)) {
      return 'Enter a valid email address.';
    }
    if (value && type === 'tel' && value.replace(/\D/g, '').length < 7) {
      return 'Enter a valid phone number.';
    }
    return '';
  }

  function setFieldError(control, message) {
    var err = control.getAttribute('aria-describedby') && doc.getElementById(control.getAttribute('aria-describedby'));
    control.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (err) err.textContent = message;
  }

  function showStatus(box, kind, message, links) {
    if (!box) return;
    box.hidden = false;
    box.classList.remove('is-success', 'is-error');
    box.classList.add(kind === 'success' ? 'is-success' : 'is-error');
    while (box.firstChild) box.removeChild(box.firstChild);

    var p = doc.createElement('p');
    p.textContent = message;
    box.appendChild(p);

    if (links && links.length) {
      var row = doc.createElement('div');
      row.className = 'actions';
      links.forEach(function (item) {
        var a = doc.createElement('a');
        a.className = 'btn btn-ghost';
        a.href = item.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = item.label;
        row.appendChild(a);
      });
      box.appendChild(row);
    }
  }

  function initForms() {
    toArray(doc.querySelectorAll('form[data-inquiry-form]')).forEach(function (form) {
      var email = (form.getAttribute('data-email') || '').trim();
      var whatsapp = (form.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
      var status = form.querySelector('[data-form-status]');
      var keyInput = form.querySelector('[data-form-key]');
      var accessKey = keyInput ? (keyInput.value || '').trim() : '';
      var endpoint = (form.getAttribute('action') || '').trim();
      var canSend = !!(accessKey && /^https:\/\//.test(endpoint) && win.fetch);
      var submitBtn = form.querySelector('button[type="submit"]');
      var honeypot = form.querySelector('input[name="botcheck"]');

      // The "send by email or WhatsApp" notice is only true while online sending is off.
      if (canSend) {
        toArray(doc.querySelectorAll('[data-form-offline-note]')).forEach(function (note) {
          note.parentNode.removeChild(note);
        });
      }

      if (status) {
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
      }

      var controls = toArray(form.querySelectorAll('input, select, textarea')).filter(function (c) {
        return SKIP_TYPES.indexOf((c.type || '').toLowerCase()) === -1 && c !== honeypot;
      });

      // Radio buttons are checked as one group, using the first button in each group.
      var groupSeen = {};
      var checks = controls.filter(function (c) {
        if ((c.type || '').toLowerCase() !== 'radio') return true;
        if (groupSeen[c.name]) return false;
        groupSeen[c.name] = true;
        return true;
      });

      function checkedRadio(name) {
        var picked = null;
        toArray(form.querySelectorAll('input[type="radio"]')).forEach(function (r) {
          if (r.name === name && r.checked) picked = r;
        });
        return picked;
      }

      function problemFor(control) {
        if ((control.type || '').toLowerCase() === 'radio') {
          return control.required && !checkedRadio(control.name) ? 'Please choose one option.' : '';
        }
        var base = problemWith(control);
        if (base) return base;
        var min = parseInt(control.getAttribute('minlength') || '0', 10);
        var len = (control.value || '').trim().length;
        if (min && len && len < min) {
          return 'Please write at least ' + min + ' characters.';
        }
        return '';
      }

      checks.forEach(function (control) {
        var field = control.closest('.field');
        if (!field) return;

        var err = field.nextElementSibling;
        if (!err || !err.classList.contains('field-error')) {
          err = doc.createElement('p');
          err.className = 'field-error';
          field.parentNode.insertBefore(err, field.nextSibling);
        }
        if (!err.id) err.id = uid('err');
        control.setAttribute('aria-describedby', err.id);

        var recheck = function () {
          if (control.getAttribute('aria-invalid') === 'true') {
            setFieldError(control, problemFor(control));
          }
        };
        if ((control.type || '').toLowerCase() === 'radio') {
          toArray(form.querySelectorAll('input[type="radio"]')).forEach(function (r) {
            if (r.name === control.name) r.addEventListener('change', recheck);
          });
        } else {
          control.addEventListener('input', recheck);
          control.addEventListener('change', recheck);
        }
      });

      // Our own validation messages are used, so the browser's bubbles are switched off.
      form.setAttribute('novalidate', '');

      // Field name -> readable label, value. Radio groups give one line.
      function collect() {
        var rows = [];
        var done = {};
        controls.forEach(function (control) {
          var type = (control.type || '').toLowerCase();
          var label;
          var value;
          if (type === 'radio') {
            if (done[control.name]) return;
            done[control.name] = true;
            var picked = checkedRadio(control.name);
            var fs = control.closest('fieldset');
            var legend = fs && fs.querySelector('legend');
            label = legend ? legend.textContent.replace(/\*/g, '').replace(/\s+/g, ' ').trim() : control.name;
            value = picked ? picked.value : '';
          } else if (type === 'checkbox') {
            label = labelFor(form, control);
            value = control.checked ? 'Yes' : 'No';
          } else {
            label = labelFor(form, control);
            value = (control.value || '').trim();
          }
          if (!value) return;
          rows.push({ name: control.name || label, label: label, value: value });
        });
        return rows;
      }

      function fallbackLinks(body) {
        var links = [];
        if (EMAIL_RE.test(email)) {
          links.push({
            label: 'Send by email',
            href: 'mailto:' + email + '?subject=' + encodeURIComponent(SUBJECT) + '&body=' + encodeURIComponent(body)
          });
        }
        if (whatsapp.length >= 7) {
          links.push({
            label: 'Send on WhatsApp',
            href: 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(SUBJECT + '\n\n' + body)
          });
        }
        return links;
      }

      function setBusy(busy) {
        if (!submitBtn) return;
        if (!submitBtn.getAttribute('data-label')) submitBtn.setAttribute('data-label', submitBtn.textContent);
        submitBtn.disabled = busy;
        submitBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
        submitBtn.textContent = busy ? 'Sending...' : submitBtn.getAttribute('data-label');
      }

      var sending = false;

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (sending) return;

        var firstBad = null;
        checks.forEach(function (control) {
          var message = problemFor(control);
          setFieldError(control, message);
          if (message && !firstBad) firstBad = control;
        });

        if (firstBad) {
          firstBad.focus();
          showStatus(status, 'error', 'Please check the highlighted fields and try again.');
          return;
        }

        var rows = collect();
        var body = rows.map(function (r) { return r.label + ': ' + r.value; }).join('\n');

        if (!canSend) {
          showStatus(
            status,
            'success',
            'Thanks. Your details are ready. Open one of the links below to send them to us, and we will follow up with you.',
            fallbackLinks(body)
          );
          return;
        }

        // A filled honeypot means a bot: show nothing special and send nothing.
        if (honeypot && honeypot.checked) {
          showStatus(status, 'success', 'Thank you. Your inquiry has been sent.');
          return;
        }

        var payload = {
          access_key: accessKey,
          subject: (form.querySelector('input[name="subject"]') || {}).value || SUBJECT,
          from_name: (form.querySelector('input[name="from_name"]') || {}).value || 'Website',
          botcheck: false
        };
        rows.forEach(function (r) { payload[r.name] = r.value; });
        var visitorEmail = form.querySelector('input[type="email"]');
        if (visitorEmail && visitorEmail.value) payload.replyto = visitorEmail.value.trim();

        sending = true;
        setBusy(true);
        showStatus(status, 'success', 'Sending your inquiry...');

        var controller = win.AbortController ? new win.AbortController() : null;
        var timer = controller ? win.setTimeout(function () { controller.abort(); }, 15000) : null;

        win.fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
          signal: controller ? controller.signal : undefined
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
              if (!res.ok || data.success === false) throw new Error('not sent');
              return data;
            });
          })
          .then(function () {
            form.reset();
            checks.forEach(function (control) { setFieldError(control, ''); });
            showStatus(status, 'success', 'Thank you. Your inquiry has reached us, and we will get back to you using the contact method you chose.');
          })
          .catch(function () {
            showStatus(
              status,
              'error',
              'Sorry, your inquiry could not be sent just now. Your details are kept below: open one of these links to send them to us directly.',
              fallbackLinks(body)
            );
          })
          .then(function () {
            if (timer) win.clearTimeout(timer);
            sending = false;
            setBusy(false);
          });
      });
    });
  }

  /* ---------- Start ---------- */

  ready(function () {
    initMenu();
    initHeader();
    initScrollProgress();
    initAnchors();
    initPageTransitions();
    initParallax();
    initTilt();
    initMagnetic();
    initTimelineFill();
    initReveal();
    initFaq();
    initBilling();
    initPlanPicker();
    initForms();
    requestFrame();
  });
})();
