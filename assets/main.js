/*
  Conduit Automation - shared behaviour.
  Vanilla JS. No libraries, no network requests, no inline event attributes.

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
  - On a successful inquiry the status box offers mailto and WhatsApp links the visitor opens
    themselves. The script never sends anything over the network.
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
    var desktop = win.matchMedia('(min-width: 900px)');

    function isOpen() {
      return toggle.getAttribute('aria-expanded') === 'true';
    }

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      nav.classList.toggle('is-open', open);
      doc.body.classList.toggle('menu-open', open && !desktop.matches);
    }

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

    function onBreakpoint(event) {
      if (event.matches) setOpen(false);
    }
    if (desktop.addEventListener) {
      desktop.addEventListener('change', onBreakpoint);
    } else if (desktop.addListener) {
      desktop.addListener(onBreakpoint);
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
      if (!prefersReduced) el.textContent = formatCount(0, info);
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

  var pending = [];
  var observer = null;

  // Shows an element once and stops watching it. Removes the stagger delay after the entrance,
  // so hover transitions on that element are not delayed later.
  function settle(el) {
    for (var i = pending.length - 1; i >= 0; i -= 1) {
      if (pending[i].el === el) {
        var entry = pending.splice(i, 1)[0];
        entry.show();
      }
    }
    if (observer) observer.unobserve(el);
  }

  // Anything whose top edge is above 98% of the viewport is shown on the next frame.
  // This is the safety net for late or missing IntersectionObserver callbacks.
  function sweep() {
    if (!pending.length) return;
    var limit = win.innerHeight * 0.98;
    pending.slice().forEach(function (entry) {
      if (entry.el.getBoundingClientRect().top < limit) settle(entry.el);
    });
  }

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
        if (child.classList.contains('reveal') || child.classList.contains('timeline') ||
          child.closest('.timeline')) {
          return;
        }
        child.classList.add('reveal');
        child.style.setProperty('--d', (Math.min(index, 5) * 0.08).toFixed(2) + 's');
      });
    });

    toArray(doc.querySelectorAll('.section-title, .cta-band, .form, .table-wrap, .note')).forEach(function (el) {
      el.classList.add('reveal');
    });

    // Each entry: the element and the function that plays its visible state.
    var entries = [];

    toArray(doc.querySelectorAll('.reveal, .timeline')).forEach(function (el) {
      entries.push({
        el: el,
        show: function () {
          el.classList.add('is-visible');
          if (el.classList.contains('reveal')) clearDelay(el);
        }
      });
    });

    toArray(doc.querySelectorAll('[data-count], [data-progress]')).forEach(function (el) {
      var show = prepareMetric(el);
      if (show) {
        entries.push({
          el: el,
          show: function () {
            show();
          }
        });
      }
    });

    onFrame(sweep);

    if (!entries.length) return;

    if (prefersReduced) {
      entries.forEach(function (entry) {
        entry.show();
      });
      return;
    }

    pending = entries;

    if (hasIO) {
      observer = new IntersectionObserver(function (records) {
        records.forEach(function (record) {
          if (record.isIntersecting) settle(record.target);
        });
      }, { threshold: 0.01, rootMargin: '0px 0px -2% 0px' });

      entries.forEach(function (entry) {
        observer.observe(entry.el);
      });
    }

    sweep();
    win.setTimeout(requestFrame, 1200);
    win.setTimeout(sweep, 4000);
  }

  /* ---------- FAQ accordion ---------- */

  function initFaq() {
    toArray(doc.querySelectorAll('.faq-item')).forEach(function (item) {
      var question = item.querySelector('.faq-q');
      var answer = item.querySelector('.faq-a');
      if (!question || !answer) return;

      if (!answer.id) answer.id = uid('faq-a');
      question.setAttribute('aria-controls', answer.id);

      var open = question.getAttribute('aria-expanded') === 'true';
      question.setAttribute('aria-expanded', open ? 'true' : 'false');
      answer.hidden = !open;

      question.addEventListener('click', function () {
        var next = question.getAttribute('aria-expanded') !== 'true';
        question.setAttribute('aria-expanded', next ? 'true' : 'false');
        answer.hidden = !next;
      });
    });
  }

  /* ---------- Pricing toggle ---------- */

  function initPriceToggle() {
    var toggles = toArray(doc.querySelectorAll('[data-price-toggle]'));
    if (!toggles.length) return;

    var buttons = [];
    toggles.forEach(function (wrap) {
      toArray(wrap.querySelectorAll('[data-billing]')).forEach(function (button) {
        buttons.push(button);
      });
    });
    if (!buttons.length) return;

    var priceEls = toArray(doc.querySelectorAll('[data-monthly], [data-yearly]'));

    function setCycle(cycle) {
      buttons.forEach(function (button) {
        var on = button.getAttribute('data-billing') === cycle;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });

      toggles.forEach(function (wrap) {
        wrap.setAttribute('data-cycle', cycle);
      });

      priceEls.forEach(function (el) {
        var value = el.getAttribute('data-' + cycle);
        if (value !== null) {
          el.textContent = value;
        }
      });
    }

    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        setCycle(button.getAttribute('data-billing'));
      });
    });

    var initial = 'monthly';
    var pressed = buttons.filter(function (button) {
      return button.getAttribute('aria-pressed') === 'true';
    })[0];
    if (pressed) initial = pressed.getAttribute('data-billing');

    setCycle(initial);
  }

  /* ---------- Plan picker: one plan panel open at a time, keyboard friendly ---------- */

  function initPlanPicker() {
    var buttons = toArray(doc.querySelectorAll('[data-plan-select]'));
    var panels = toArray(doc.querySelectorAll('[data-plan-detail]'));
    if (!buttons.length || !panels.length) return;

    var picker = doc.querySelector('[data-plan-picker]');

    // Panels by key (first one wins if a key is repeated)
    var panelByKey = {};
    panels.forEach(function (panel) {
      var key = panel.getAttribute('data-plan-detail');
      if (!key || panelByKey[key]) return;
      panelByKey[key] = panel;
      if (!panel.id) panel.id = uid('plan-' + key);
    });

    // Buttons by key; only keep keys that have a panel
    var buttonByKey = {};
    buttons.forEach(function (button) {
      var key = button.getAttribute('data-plan-select');
      if (!key || buttonByKey[key] || !panelByKey[key]) return;
      buttonByKey[key] = button;
      if (!button.getAttribute('type')) button.setAttribute('type', 'button');
      button.setAttribute('aria-controls', panelByKey[key].id);
    });

    // Drop panels that have no matching button, so only reachable plans exist.
    Object.keys(panelByKey).forEach(function (key) {
      if (!buttonByKey[key]) delete panelByKey[key];
    });

    var list = buttons.filter(function (button) {
      var key = button.getAttribute('data-plan-select');
      return key && buttonByKey[key] === button;
    });
    if (!list.length) return;

    function keyOf(button) {
      return button.getAttribute('data-plan-select');
    }

    var current = null;

    function select(key) {
      if (!panelByKey[key]) return;
      current = key;

      list.forEach(function (button) {
        var on = keyOf(button) === key;
        button.setAttribute('aria-expanded', on ? 'true' : 'false');
        var card = button.closest('.price-card');
        if (card) card.classList.toggle('is-selected', on);
      });

      Object.keys(panelByKey).forEach(function (k) {
        panelByKey[k].hidden = k !== key;
      });

      if (picker) picker.setAttribute('data-plan-current', key);
      if (PLAN_TINTS[key]) root.style.setProperty('--plan-tint', PLAN_TINTS[key]);
    }

    // Initial plan: the button with aria-expanded="true", otherwise Professional, otherwise the first.
    var initialKey = null;
    var expanded = list.filter(function (button) {
      return button.getAttribute('aria-expanded') === 'true';
    })[0];
    if (expanded) initialKey = keyOf(expanded);
    if (!initialKey || !panelByKey[initialKey]) {
      initialKey = panelByKey.professional ? 'professional' : keyOf(list[0]);
    }

    list.forEach(function (button, index) {
      button.addEventListener('click', function () {
        select(keyOf(button));
      });

      button.addEventListener('keydown', function (event) {
        var target = null;
        switch (event.key) {
          case 'ArrowRight':
          case 'ArrowDown':
            target = list[(index + 1) % list.length];
            break;
          case 'ArrowLeft':
          case 'ArrowUp':
            target = list[(index - 1 + list.length) % list.length];
            break;
          case 'Home':
            target = list[0];
            break;
          case 'End':
            target = list[list.length - 1];
            break;
          default:
            return;
        }
        event.preventDefault();
        target.focus();
      });
    });

    // Legacy hook: [data-select-plan] inside a .price-card marks that card as selected.
    toArray(doc.querySelectorAll('[data-select-plan]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var card = btn.closest('.price-card');
        if (!card || !card.parentElement) return;
        toArray(card.parentElement.querySelectorAll('.price-card')).forEach(function (c) {
          c.classList.toggle('is-selected', c === card);
        });
      });
    });

    select(initialKey);
  }

  /* ---------- Inquiry form: validates, then offers mailto / WhatsApp links. Never sends over the network. ---------- */

  function initInquiryForms() {
    toArray(doc.querySelectorAll('form[data-inquiry-form]')).forEach(function (form) {
      var email = (form.getAttribute('data-email') || '').trim();
      var whatsapp = (form.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
      var status = form.querySelector('[data-form-status]');

      var fields = toArray(form.querySelectorAll('input, select, textarea')).filter(function (field) {
        return SKIP_TYPES.indexOf((field.type || '').toLowerCase()) === -1;
      });

      function errorFor(field) {
        var wrap = field.closest('.field') || field;
        var next = wrap.nextElementSibling;
        if (!next || !next.classList.contains('field-error')) {
          next = doc.createElement('p');
          next.className = 'field-error';
          next.id = uid('err');
          wrap.parentNode.insertBefore(next, wrap.nextSibling);
        }
        return next;
      }

      function message(field) {
        var value = (field.value || '').trim();
        if (field.required && !value) {
          return field.tagName === 'SELECT' ? 'Please choose an option.' : 'This field is required.';
        }
        if (value && field.type === 'email' && !EMAIL_RE.test(value)) {
          return 'Enter a valid email address.';
        }
        return '';
      }

      function check(field) {
        var msg = message(field);
        var err = errorFor(field);
        err.textContent = msg;
        if (msg) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', err.id);
        } else {
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        }
        return !msg;
      }

      fields.forEach(function (field) {
        errorFor(field);
        field.addEventListener('blur', function () {
          if (field.value || field.getAttribute('aria-invalid') === 'true') check(field);
        });
        field.addEventListener('input', function () {
          if (field.getAttribute('aria-invalid') === 'true') check(field);
        });
      });

      function labelOf(field) {
        var label = field.labels && field.labels[0];
        return (label ? label.textContent : field.name || field.placeholder || '').trim();
      }

      function buildStatus(lines) {
        if (!status) return;
        var body = lines.join('\n');
        status.textContent = '';
        status.setAttribute('role', 'status');
        status.setAttribute('tabindex', '-1');

        var p = doc.createElement('p');
        p.textContent = 'Thank you. The team has your details. Send them now by email or WhatsApp, and we will follow up with you.';
        status.appendChild(p);

        var actions = doc.createElement('div');
        actions.className = 'actions';

        if (email) {
          var mail = doc.createElement('a');
          mail.className = 'btn btn-primary';
          mail.href = 'mailto:' + email + '?subject=' + encodeURIComponent(SUBJECT) +
            '&body=' + encodeURIComponent(body);
          mail.textContent = 'Send by email';
          actions.appendChild(mail);
        }

        if (whatsapp.length >= 6) {
          var wa = doc.createElement('a');
          wa.className = 'btn btn-ghost';
          wa.href = 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(body);
          wa.textContent = 'Send on WhatsApp';
          actions.appendChild(wa);
        }

        status.appendChild(actions);
        status.hidden = false;
        status.focus({ preventScroll: true });
      }

      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var firstInvalid = null;
        fields.forEach(function (field) {
          var ok = check(field);
          if (!ok && !firstInvalid) firstInvalid = field;
        });

        if (firstInvalid) {
          firstInvalid.focus();
          return;
        }

        var lines = [];
        fields.forEach(function (field) {
          var value = (field.value || '').trim();
          if (value) lines.push(labelOf(field) + ': ' + value);
        });

        buildStatus(lines);
      });
    });
  }

  /* ---------- Init ---------- */

  ready(function () {
    initMenu();
    initHeader();
    initScrollProgress();
    initAnchors();
    initPageTransitions();
    initParallax();
    initTilt();
    initMagnetic();
    initFaq();
    initPriceToggle();
    initPlanPicker();
    initInquiryForms();
    initTimelineFill();
    initReveal();
  });
})();
