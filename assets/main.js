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

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var SKIP_TYPES = ['submit', 'button', 'reset', 'hidden', 'file', 'image'];
  var SUBJECT = 'Project inquiry - Conduit Automation';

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
      });
      return;
    }

    onFrame(function () {
      var anchor = win.innerHeight * 0.6;
      timelines.forEach(function (tl) {
        var r = tl.getBoundingClientRect();
        var ratio = clamp((anchor - r.top) / Math.max(r.height, 1), 0, 1);
        tl.style.setProperty('--tl', ratio.toFixed(3));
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
    // Stagger timeline steps; CSS animates them, JS only sets the delay.
    toArray(doc.querySelectorAll('.timeline')).forEach(function (timeline) {
      toArray(timeline.children).forEach(function (step, index) {
        step.style.animationDelay = (index * 0.1).toFixed(2) + 's';
      });
    });

    // Direct children of grids and highlight rows get a short, capped stagger.
    toArray(doc.querySelectorAll('.grid, .highlights')).forEach(function (grid) {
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
      }, { threshold: 0.05, rootMargin: '0px 0px -6% 0px' });

      entries.forEach(function (entry) {
        observer.observe(entry.el);
      });
    }

    sweep();
    win.setTimeout(requestFrame, 1200);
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

    var panelByKey = {};
    panels.forEach(function (panel) {
      var key = panel.getAttribute('data-plan-detail');
      if (!panel.id) panel.id = uid('plan-' + key);
      panelByKey[key] = panel;
    });

    function show(key) {
      buttons.forEach(function (button) {
        var on = button.getAttribute('data-plan-select') === key;
        var card = button.closest('.price-card');
        button.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (panelByKey[button.getAttribute('data-plan-select')]) {
          button.setAttribute('aria-controls', panelByKey[button.getAttribute('data-plan-select')].id);
        }
        if (card) card.classList.toggle('is-selected', on);
      });

      panels.forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-plan-detail') !== key;
      });
    }

    var initialKey = null;
    buttons.forEach(function (button) {
      if (!initialKey && button.getAttribute('aria-expanded') === 'true') {
        initialKey = button.getAttribute('data-plan-select');
      }
    });
    if (!initialKey) {
      initialKey = panelByKey.professional ? 'professional' : panels[0].getAttribute('data-plan-detail');
    }

    buttons.forEach(function (button, index) {
      button.addEventListener('click', function () {
        show(button.getAttribute('data-plan-select'));
      });

      button.addEventListener('keydown', function (event) {
        var target = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          target = buttons[(index + 1) % buttons.length];
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          target = buttons[(index - 1 + buttons.length) % buttons.length];
        } else if (event.key === 'Home') {
          target = buttons[0];
        } else if (event.key === 'End') {
          target = buttons[buttons.length - 1];
        }
        if (target) {
          event.preventDefault();
          target.focus();
        }
      });
    });

    show(initialKey);
  }

  /* ---------- Legacy plan selection: [data-select-plan] inside .price-card ---------- */

  function initPlanSelect() {
    var buttons = toArray(doc.querySelectorAll('[data-select-plan]'));
    if (!buttons.length) return;

    function select(button) {
      var card = button.closest('.price-card');

      buttons.forEach(function (other) {
        var otherCard = other.closest('.price-card');
        var on = other === button;
        other.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (otherCard) otherCard.classList.toggle('is-selected', on);
      });

      toArray(doc.querySelectorAll('[data-plan-details]')).forEach(function (panel) {
        var owner = panel.closest('.price-card');
        panel.classList.toggle('is-open', !!card && owner === card);
      });
    }

    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') === 'true' ? 'true' : 'false');
      button.addEventListener('click', function () {
        select(button);
      });
    });
  }

  /* ---------- Magnetic buttons & card tilt (fine pointers, motion allowed) ---------- */

  function initMagnetic() {
    if (prefersReduced || !canHover) return;

    toArray(doc.querySelectorAll('.btn[data-magnetic]')).forEach(function (btn) {
      btn.addEventListener('pointermove', function (event) {
        var rect = btn.getBoundingClientRect();
        var dx = (event.clientX - (rect.left + rect.width / 2)) * 0.25;
        var dy = (event.clientY - (rect.top + rect.height / 2)) * 0.25;
        btn.style.transform = 'translate(' + clamp(dx, -8, 8).toFixed(1) + 'px, ' +
          clamp(dy, -8, 8).toFixed(1) + 'px)';
      });

      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      });
    });
  }

  function initTilt() {
    if (prefersReduced || !canHover) return;

    toArray(doc.querySelectorAll('.card, .price-card')).forEach(function (card) {
      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        var px = (event.clientX - rect.left) / rect.width - 0.5;
        var py = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = 'perspective(900px) rotateX(' + (-py * 4).toFixed(2) +
          'deg) rotateY(' + (px * 4).toFixed(2) + 'deg)';
      });

      card.addEventListener('pointerleave', function () {
        card.style.transform = '';
      });
    });
  }

  /* ---------- Scrollable tables are reachable by keyboard ---------- */

  function initScrollableTables() {
    toArray(doc.querySelectorAll('.table-wrap')).forEach(function (wrap) {
      if (wrap.scrollWidth > wrap.clientWidth + 1 && !wrap.hasAttribute('tabindex')) {
        var caption = wrap.querySelector('caption');
        wrap.setAttribute('tabindex', '0');
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', caption ? caption.textContent.trim() : 'Scrollable table');
      }
    });
  }

  /* ---------- Inquiry form: validation, then a brief the visitor sends to the team ---------- */

  function humanize(name) {
    var text = String(name || '').replace(/[_-]+/g, ' ').trim();
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function usableControls(scope) {
    return toArray(scope.querySelectorAll('input, select, textarea')).filter(function (control) {
      var type = (control.type || '').toLowerCase();
      return !control.disabled && SKIP_TYPES.indexOf(type) === -1;
    });
  }

  function labelFor(field, control) {
    if (control.labels && control.labels[0]) {
      return control.labels[0].textContent.replace(/\s*\*?\s*$/, '').trim();
    }
    return humanize(control.name) || 'Field';
  }

  // Returns a message for a broken field, or null when it is fine.
  function fieldProblem(field) {
    var controls = usableControls(field);
    if (!controls.length) return null;

    var first = controls[0];
    var type = (first.type || '').toLowerCase();
    var required = controls.some(function (c) { return c.required; });

    if (type === 'checkbox' || type === 'radio') {
      var checked = controls.some(function (c) { return c.checked; });
      return required && !checked ? 'Please choose an option.' : null;
    }

    var value = String(first.value || '').trim();
    if (required && !value) {
      return first.tagName === 'SELECT' ? 'Please choose an option.' : 'This field is required.';
    }
    if (value && type === 'email' && !EMAIL_RE.test(value)) {
      return 'Enter a valid email address.';
    }
    return null;
  }

  function fieldValue(field) {
    var controls = usableControls(field);
    if (!controls.length) return '';
    var type = (controls[0].type || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio') {
      return controls.filter(function (c) { return c.checked; }).map(function (c) {
        return labelFor(field, c);
      }).join(', ');
    }
    return String(controls[0].value || '').trim();
  }

  function setFieldError(field, message) {
    var control = usableControls(field)[0];
    var error = field.nextElementSibling;
    var hasError = error && error.classList.contains('error');

    if (!hasError) {
      if (!message) return;
      error = doc.createElement('p');
      error.className = 'error';
      field.insertAdjacentElement('afterend', error);
    }
    if (!error.id) error.id = uid('err');

    if (message) {
      error.textContent = message;
      error.hidden = false;
      field.classList.add('is-invalid');
      if (control) {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', error.id);
      }
    } else {
      error.textContent = '';
      error.hidden = true;
      field.classList.remove('is-invalid');
      if (control) {
        control.setAttribute('aria-invalid', 'false');
        control.removeAttribute('aria-describedby');
      }
    }
  }

  function initInquiryForms() {
    toArray(doc.querySelectorAll('form[data-inquiry-form]')).forEach(function (form) {
      var email = (form.getAttribute('data-email') || '').trim();
      var whatsapp = (form.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
      var attempted = false;

      var status = form.querySelector('[data-form-status]') || doc.querySelector('[data-form-status]');
      if (!status) {
        status = doc.createElement('div');
        status.setAttribute('data-form-status', '');
        form.insertAdjacentElement('afterend', status);
      }
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.hidden = true;

      function fields() {
        return toArray(form.querySelectorAll('.field'));
      }

      function buildBrief() {
        var lines = [];
        fields().forEach(function (field) {
          var value = fieldValue(field);
          var control = usableControls(field)[0];
          if (value && control) {
            lines.push(labelFor(field, control) + ': ' + value);
          }
        });
        return 'Hello Conduit Automation team,\n\n' + lines.join('\n') +
          '\n\nPlease get in touch to talk through the next steps.\n\nThank you.';
      }

      function showBrief() {
        var body = buildBrief();
        var mailHref = 'mailto:' + email + '?subject=' + encodeURIComponent(SUBJECT) +
          '&body=' + encodeURIComponent(body);

        status.textContent = '';
        status.className = 'status is-success';

        var title = doc.createElement('p');
        title.className = 'status-title';
        title.textContent = 'Your brief is ready.';

        var text = doc.createElement('p');
        text.textContent = 'Send it to our team in one tap. We review every brief ourselves and follow up with you.';

        var actions = doc.createElement('div');
        actions.className = 'actions';

        var mail = doc.createElement('a');
        mail.className = 'btn btn-primary';
        mail.href = mailHref;
        mail.textContent = 'Send by email';
        actions.appendChild(mail);

        if (whatsapp) {
          var wa = doc.createElement('a');
          wa.className = 'btn btn-ghost';
          wa.href = 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(body);
          wa.target = '_blank';
          wa.rel = 'noopener noreferrer';
          wa.textContent = 'Send on WhatsApp';
          actions.appendChild(wa);
        }

        status.appendChild(title);
        status.appendChild(text);
        status.appendChild(actions);
        status.hidden = false;
        status.setAttribute('tabindex', '-1');
        status.focus({ preventScroll: true });
      }

      form.setAttribute('novalidate', '');

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        attempted = true;

        var firstBad = null;
        fields().forEach(function (field) {
          var message = fieldProblem(field);
          setFieldError(field, message);
          if (message && !firstBad) firstBad = field;
        });

        if (firstBad) {
          var control = usableControls(firstBad)[0];
          if (control) control.focus();
          status.hidden = true;
          return;
        }

        showBrief();
      });

      // After a first attempt, each field re-checks itself as the visitor corrects it.
      form.addEventListener('input', recheck);
      form.addEventListener('change', recheck);

      function recheck(event) {
        if (!attempted) return;
        var field = event.target.closest ? event.target.closest('.field') : null;
        if (field) setFieldError(field, fieldProblem(field));
      }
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
    initPriceToggle();
    initPlanPicker();
    initPlanSelect();
    initFaq();
    initMagnetic();
    initTilt();
    initScrollableTables();
    initInquiryForms();
    initReveal();
  });
})();
