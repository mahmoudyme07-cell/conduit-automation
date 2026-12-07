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

  JS CONTRACT - hero stage carousel (studio reel style, see knowledge/web_motion_reference.md):
  - .stage[data-stage] > .stage-floor, .stage-halo, .stage-track > .stage-item[data-name][data-desc] > .module,
    .stage-pedestal, .stage-caption > [data-stage-prev] .stage-name [data-stage-next], .stage-desc.
  - Center item is lit, larger and upright; side items darker, smaller and tilted. Each item colour is
    its CSS --c; the script copies the active one to --tint on .stage (floor glow, halo, pedestal).
  - Arrows, click a side item, drag / touch swipe, trackpad swipe and arrow keys all move it. Autoplay
    every 4.2 s, paused on hover, focus, drag or off-screen; off for reduced motion.
*/

/*
  Optional enhancements (not part of the contract above, all degrade to static content):
  - Grid children, .highlights, .section-title, .cta-band, .form and .table-wrap reveal with a short stagger.
    Anything already past the viewport edge is shown on the next scroll frame, so nothing stays hidden.
  - [data-count]: counts up its own numeric text once visible. Only the number already in the
    markup is animated; nothing is invented.
  - [data-progress="0-100"]: fills a progress bar (.progress) to that real value once visible.
  - Same-page links (a[href^="#"]) scroll smoothly below the sticky header and move focus.
  - Sticky header compacts after scrolling; a thin reading-progress bar tracks page scroll.
  - Hamburger morphs to X (CSS). Mobile menu closes on link, Escape, outside tap or breakpoint change.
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
    starter: '#7FB2C9',
    professional: '#C8AE7A',
    enterprise: '#A9D9BC'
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
    frameTasks.forEach(function (task) {
      task();
    });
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

  /* ---------- Timeline progress: --tl follows how far the reader has scrolled through it ---------- */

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
      var anchor = win.innerHeight * 0.6;
      timelines.forEach(function (tl) {
        var r = tl.getBoundingClientRect();
        var ratio = clamp((anchor - r.top) / Math.max(r.height, 1), 0, 1);
        tl.style.setProperty('--tl', ratio.toFixed(3));

        // A step is "reached" once the progress line has passed its top edge.
        toArray(tl.children).forEach(function (step) {
          var sr = step.getBoundingClientRect();
          step.classList.toggle('is-reached', anchor > sr.top);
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

  // Shows an element once and stops watching it.
  function settle(el) {
    pending = pending.filter(function (entry) {
      if (entry.el !== el) return true;
      entry.show();
      return false;
    });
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

  function initReveal() {
    // Timeline steps: CSS animates them, JS only sets the per-step delay.
    toArray(doc.querySelectorAll('.timeline')).forEach(function (timeline) {
      toArray(timeline.children).forEach(function (step, index) {
        step.style.setProperty('--sd', (index * 0.1).toFixed(2) + 's');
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
        child.style.setProperty('--d', (Math.min(index, 5) * 0.07).toFixed(2) + 's');
      });
    });

    toArray(doc.querySelectorAll('.section-title, .cta-band, .form, .table-wrap')).forEach(function (el) {
      el.classList.add('reveal');
    });

    // Each entry: the element and the function that plays its visible state.
    var entries = [];

    toArray(doc.querySelectorAll('.reveal, .timeline')).forEach(function (el) {
      entries.push({
        el: el,
        show: function () {
          el.classList.add('is-visible');
        }
      });
    });

    toArray(doc.querySelectorAll('[data-count], [data-progress]')).forEach(function (el) {
      var show = prepareMetric(el);
      if (show) entries.push({ el: el, show: show });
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
    var panelByKey = {};
    var buttonByKey = {};

    panels.forEach(function (panel) {
      var key = panel.getAttribute('data-plan-detail');
      if (!panel.id) panel.id = uid('plan-' + key);
      panel.style.setProperty('--plan-tint', PLAN_TINTS[key] || '#7FB2C9');
      panelByKey[key] = panel;
    });

    buttons.forEach(function (button) {
      var key = button.getAttribute('data-plan-select');
      if (!button.id) button.id = uid('plan-btn-' + key);
      button.style.setProperty('--plan-tint', PLAN_TINTS[key] || '#7FB2C9');
      buttonByKey[key] = button;
      if (panelByKey[key]) {
        button.setAttribute('aria-controls', panelByKey[key].id);
        panelByKey[key].setAttribute('role', 'region');
        panelByKey[key].setAttribute('aria-labelledby', button.id);
      }
    });

    function show(key) {
      buttons.forEach(function (button) {
        var on = button.getAttribute('data-plan-select') === key;
        button.setAttribute('aria-expanded', on ? 'true' : 'false');
        var card = button.closest('.price-card');
        if (card) card.classList.toggle('is-selected', on);
      });

      panels.forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-plan-detail') !== key;
      });

      var tint = PLAN_TINTS[key] || '#7FB2C9';
      if (picker) {
        picker.setAttribute('data-plan', key);
        picker.style.setProperty('--plan-tint', tint);
      }
    }

    var initial = null;
    buttons.forEach(function (button) {
      if (initial === null && button.getAttribute('aria-expanded') === 'true') {
        initial = button.getAttribute('data-plan-select');
      }
    });
    if (initial === null) {
      initial = buttonByKey.professional ? 'professional' : buttons[0].getAttribute('data-plan-select');
    }

    show(initial);

    buttons.forEach(function (button, index) {
      var key = button.getAttribute('data-plan-select');

      button.addEventListener('click', function () {
        show(key);
      });

      // Legacy hook inside a card, still supported.
      toArray(button.querySelectorAll('[data-select-plan]')).forEach(function (inner) {
        inner.addEventListener('click', function () {
          show(key);
        });
      });

      button.addEventListener('keydown', function (event) {
        var count = buttons.length;
        var next = null;
        switch (event.key) {
          case 'ArrowRight':
          case 'ArrowDown':
            next = (index + 1) % count;
            break;
          case 'ArrowLeft':
          case 'ArrowUp':
            next = (index - 1 + count) % count;
            break;
          case 'Home':
            next = 0;
            break;
          case 'End':
            next = count - 1;
            break;
          default:
            return;
        }
        event.preventDefault();
        buttons[next].focus();
      });
    });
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

  /* ---------- Tilt for .card and .price-card (fine pointers only, subtle) ---------- */

  function initTilt() {
    if (prefersReduced || !canHover) return;

    toArray(doc.querySelectorAll('.card, .price-card')).forEach(function (el) {
      var frame = 0;
      var nx = 0;
      var ny = 0;

      function apply() {
        frame = 0;
        el.style.setProperty('--tx', (-ny * 4).toFixed(2) + 'deg');
        el.style.setProperty('--ty', (nx * 5).toFixed(2) + 'deg');
      }

      el.addEventListener('pointermove', function (event) {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        nx = clamp((event.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
        ny = clamp((event.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
        if (!frame) frame = win.requestAnimationFrame(apply);
      });

      el.addEventListener('pointerleave', function () {
        if (frame) win.cancelAnimationFrame(frame);
        frame = 0;
        el.style.removeProperty('--tx');
        el.style.removeProperty('--ty');
      });
    });
  }

  /* ---------- Magnetic buttons (fine pointers only) ---------- */

  function initMagnetic() {
    if (prefersReduced || !canHover) return;

    toArray(doc.querySelectorAll('.btn[data-magnetic]')).forEach(function (button) {
      button.addEventListener('pointermove', function (event) {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        var r = button.getBoundingClientRect();
        var x = (event.clientX - r.left - r.width / 2) * 0.2;
        var y = (event.clientY - r.top - r.height / 2) * 0.25;
        button.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0)';
      });

      button.addEventListener('pointerleave', function () {
        button.style.transform = '';
      });
    });
  }

  /* ---------- Inquiry form: validation, then mailto / WhatsApp links the visitor opens themselves ---------- */

  function initInquiry() {
    var form = doc.querySelector('form[data-inquiry-form]');
    if (!form) return;

    var email = (form.getAttribute('data-email') || '').trim();
    var whatsapp = (form.getAttribute('data-whatsapp') || '').replace(/\D/g, '');

    var status = doc.querySelector('[data-form-status]');
    if (!status) {
      status = doc.createElement('div');
      status.className = 'form-status';
      status.hidden = true;
      form.insertAdjacentElement('afterend', status);
    }
    status.classList.add('form-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');

    function fields() {
      return toArray(form.elements).filter(function (el) {
        var tag = el.tagName;
        if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return false;
        return SKIP_TYPES.indexOf((el.type || '').toLowerCase()) === -1;
      });
    }

    function labelOf(field) {
      var label = toArray(form.querySelectorAll('label')).filter(function (lab) {
        return field.id && lab.htmlFor === field.id;
      })[0];
      if (!label) label = field.closest('label');
      return label ? label.textContent.trim() : (field.name || 'Field');
    }

    function errorFor(field) {
      var anchor = field.closest('.field') || field;
      var next = anchor.nextElementSibling;
      if (next && next.classList.contains('field-error')) return next;

      var err = doc.createElement('p');
      err.className = 'field-error';
      err.id = uid('field-error');
      anchor.insertAdjacentElement('afterend', err);
      return err;
    }

    function problemWith(field) {
      var type = (field.type || '').toLowerCase();
      var required = field.required || field.getAttribute('aria-required') === 'true';

      if (type === 'checkbox') {
        return required && !field.checked ? 'Please tick this box to continue.' : '';
      }
      var value = (field.value || '').trim();
      if (required && !value) {
        return field.tagName === 'SELECT' ? 'Please choose an option.' : 'Please fill in this field.';
      }
      if (value && (type === 'email' || /email/i.test(field.name || ''))) {
        if (!EMAIL_RE.test(value)) return 'Please enter a valid email address.';
      }
      return '';
    }

    function validate() {
      var firstBad = null;
      fields().forEach(function (field) {
        var message = problemWith(field);
        var err = errorFor(field);
        err.textContent = message;
        if (message) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', err.id);
          if (!firstBad) firstBad = field;
        } else {
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        }
      });
      return firstBad;
    }

    function clearStatus() {
      while (status.firstChild) status.removeChild(status.firstChild);
    }

    function renderStatus(lines) {
      var subject = SUBJECT;
      var body = 'Hello team,\n\nI would like to discuss a project.\n\n' + lines.join('\n') + '\n';
      var mailto = 'mailto:' + email + '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(body);

      clearStatus();

      var heading = doc.createElement('p');
      var strong = doc.createElement('strong');
      strong.textContent = 'Thanks, your brief is in.';
      heading.appendChild(strong);
      status.appendChild(heading);

      var text = doc.createElement('p');
      text.textContent = 'Our team reviews every brief personally and follows up with you directly. ' +
        'To send it over right away, use one of the options below.';
      status.appendChild(text);

      var actions = doc.createElement('div');
      actions.className = 'actions';

      if (email) {
        var mail = doc.createElement('a');
        mail.className = 'btn btn-primary';
        mail.href = mailto;
        mail.textContent = 'Send by email';
        actions.appendChild(mail);
      }

      if (whatsapp) {
        var wa = doc.createElement('a');
        wa.className = 'btn btn-ghost';
        wa.href = 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(body);
        wa.textContent = 'Send on WhatsApp';
        actions.appendChild(wa);
      }

      status.appendChild(actions);
      status.hidden = false;
      status.focus({ preventScroll: false });
    }

    form.setAttribute('novalidate', '');

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var bad = validate();
      if (bad) {
        bad.focus();
        return;
      }

      var lines = [];
      fields().forEach(function (field) {
        if ((field.type || '').toLowerCase() === 'checkbox') {
          if (field.checked) lines.push(labelOf(field));
          return;
        }
        var value = (field.value || '').trim();
        if (value) lines.push(labelOf(field) + ': ' + value);
      });

      renderStatus(lines);
    });

    // Live cleanup: once a field is fixed, its error clears on input.
    form.addEventListener('input', function (event) {
      var field = event.target;
      if (!field || SKIP_TYPES.indexOf((field.type || '').toLowerCase()) !== -1) return;
      if (field.getAttribute('aria-invalid') !== 'true') return;
      var message = problemWith(field);
      errorFor(field).textContent = message;
      if (!message) field.removeAttribute('aria-invalid');
    });
  }

  /* ---------- Boot ---------- */

  ready(function () {
    initHeader();
    initMenu();
    initScrollProgress();
    initAnchors();
    initPageTransitions();
    initParallax();
    initTimelineFill();
    initReveal();
    initFaq();
    initPriceToggle();
    initPlanPicker();
    initStage();
    initTilt();
    initMagnetic();
    initInquiry();
    requestFrame();
  });
})();
