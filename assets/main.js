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
*/

/*
  Optional enhancements (not part of the contract above, all degrade to static content):
  - Grid children, .section-title, .cta-band, .form and .table-wrap reveal with a short stagger.
    Anything already past the viewport edge is shown on the next scroll frame, so nothing stays hidden.
  - [data-count]: counts up its own numeric text once visible. Only the number already in the
    markup is animated; nothing is invented.
  - [data-progress="0-100"]: fills a progress bar (.progress) to that real value once visible.
  - Same-page links (a[href^="#"]) scroll smoothly below the sticky header and move focus.
  - Sticky header compacts after scrolling; a thin reading-progress bar tracks page scroll.
  - Hamburger morphs to X (CSS). Mobile menu closes on link, Escape, outside tap or breakpoint change.
  - [data-select-plan] buttons inside a .price-card select that plan: the card gets .is-selected and
    its [data-plan-details] panel (if present) opens. Only one plan is selected at a time.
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

  function cssEscape(value) {
    return win.CSS && win.CSS.escape ? win.CSS.escape(value) : value.replace(/["\\]/g, '\\$&');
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

  // Shows an element once and stops watching it. Every entry for the same element is settled.
  function settle(el) {
    pending = pending.filter(function (entry) {
      if (entry.el !== el) return true;
      entry.show();
      return false;
    });
    if (observer) observer.unobserve(el);
  }

  // Anything whose top edge has reached the bottom of the viewport is shown on the next frame.
  // This is the safety net for browsers where IntersectionObserver is late or missing.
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

    // Direct children of grids (cards, tiles) get a short, capped stagger.
    toArray(doc.querySelectorAll('.grid')).forEach(function (grid) {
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
      }, { threshold: 0, rootMargin: '0px 0px -4% 0px' });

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

  /* ---------- Plan selection: highlights a plan and opens its details ---------- */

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

  function buildGroups(form) {
    var groups = {};
    toArray(form.querySelectorAll('input, select, textarea')).forEach(function (control) {
      var type = (control.type || '').toLowerCase();
      if (!control.name || control.disabled || SKIP_TYPES.indexOf(type) !== -1) return;

      if (!groups[control.name]) {
        groups[control.name] = {
          name: control.name,
          controls: [],
          touched: false,
          host: control.closest('.field') || control.closest('fieldset') || control
        };
      }
      groups[control.name].controls.push(control);
    });
    return groups;
  }

  function findError(host) {
    var next = host.nextElementSibling;
    if (next && next.classList.contains('error')) return next;
    return host.querySelector('.error');
  }

  function createError(host) {
    var error = doc.createElement('p');
    error.className = 'error';
    host.insertAdjacentElement('afterend', error);
    return error;
  }

  function setFieldError(group, message) {
    var error = findError(group.host);
    if (!error && message) error = createError(group.host);

    if (error) {
      if (!error.id) error.id = uid('err');
      error.textContent = message;
    }

    group.controls.forEach(function (control) {
      if (message && error) {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', error.id);
      } else {
        control.removeAttribute('aria-invalid');
        if (error && control.getAttribute('aria-describedby') === error.id) {
          control.removeAttribute('aria-describedby');
        }
      }
    });
  }

  function validateGroup(group) {
    var first = group.controls[0];
    var required = group.controls.some(function (c) { return c.required; });

    if (first.type === 'radio') {
      var chosen = group.controls.some(function (c) { return c.checked; });
      return required && !chosen ? 'Please choose one option.' : '';
    }

    if (first.type === 'checkbox') {
      return required && !first.checked ? 'Please tick this box to continue.' : '';
    }

    var value = (first.value || '').trim();
    if (required && !value) {
      return 'This field is required.';
    }
    if (value && first.type === 'email' && !EMAIL_RE.test(value)) {
      return 'Enter a valid email address, for example name@example.com.';
    }

    var min = parseInt(first.getAttribute('minlength'), 10);
    if (!isNaN(min) && value && value.length < min) {
      return 'Please enter at least ' + min + ' characters (currently ' + value.length + ').';
    }

    return '';
  }

  function labelFor(group) {
    var control = group.controls[0];
    var text = '';

    if (control.id) {
      var label = doc.querySelector('label[for="' + cssEscape(control.id) + '"]');
      if (label) text = label.textContent;
    }
    if (!text && group.host.querySelector) {
      var legend = group.host.querySelector('legend');
      if (legend) text = legend.textContent;
    }

    text = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    return text || humanize(group.name);
  }

  function valueFor(group) {
    var first = group.controls[0];

    if (first.type === 'radio') {
      var chosen = group.controls.filter(function (c) { return c.checked; })[0];
      return chosen ? chosen.value : '';
    }

    if (first.type === 'checkbox') {
      return group.controls
        .filter(function (c) { return c.checked; })
        .map(function (c) { return c.value && c.value !== 'on' ? c.value : 'Yes'; })
        .join(', ');
    }

    if (first.tagName === 'SELECT') {
      var option = first.selectedIndex >= 0 ? first.options[first.selectedIndex] : null;
      return option && option.value !== '' ? option.text.trim() : '';
    }

    return (first.value || '').trim();
  }

  function setStatus(status, kind, text) {
    if (!status) return;
    status.textContent = '';
    status.setAttribute('data-state', kind);
    status.hidden = false;

    var p = doc.createElement('p');
    p.textContent = text;
    status.appendChild(p);
  }

  function addStatusLink(status, href, label) {
    if (!status) return;
    var a = doc.createElement('a');
    a.className = 'btn btn-ghost';
    a.href = href;
    a.textContent = label;
    status.appendChild(a);
  }

  function initInquiryForm() {
    toArray(doc.querySelectorAll('form[data-inquiry-form]')).forEach(function (form) {
      var email = (form.getAttribute('data-email') || '').trim();
      var whatsapp = (form.getAttribute('data-whatsapp') || '').replace(/[^\d]/g, '');
      var status = form.querySelector('[data-form-status]');
      var groups = buildGroups(form);
      var names = Object.keys(groups);

      function check(group) {
        var message = validateGroup(group);
        setFieldError(group, message);
        return message === '';
      }

      names.forEach(function (name) {
        var group = groups[name];
        group.controls.forEach(function (control) {
          control.addEventListener('blur', function () {
            group.touched = true;
            check(group);
          });
          control.addEventListener('change', function () {
            if (group.touched) check(group);
          });
        });
      });

      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var firstBad = null;
        names.forEach(function (name) {
          var group = groups[name];
          group.touched = true;
          if (!check(group) && !firstBad) firstBad = group.controls[0];
        });

        if (firstBad) {
          setStatus(status, 'error', 'Please check the highlighted fields.');
          firstBad.focus();
          return;
        }

        var lines = [];
        names.forEach(function (name) {
          var group = groups[name];
          var value = valueFor(group);
          if (value) lines.push(labelFor(group) + ': ' + value);
        });

        var body = 'Hello Conduit team, I would like to discuss a project.\n\n' + lines.join('\n');

        setStatus(status, 'success',
          'Thank you. Your brief is ready. Open one of the options below to send it to the team, ' +
          'and we will reply to confirm the next steps.');

        if (email) {
          addStatusLink(status, 'mailto:' + email + '?subject=' + encodeURIComponent(SUBJECT) +
            '&body=' + encodeURIComponent(body), 'Send by email');
        }
        if (whatsapp) {
          addStatusLink(status, 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(body),
            'Send on WhatsApp');
        }

        if (status && status.focus) {
          status.setAttribute('tabindex', '-1');
          status.focus({ preventScroll: false });
        }
      });
    });
  }

  /* ---------- Boot ---------- */

  ready(function () {
    initMenu();
    initHeader();
    initScrollProgress();
    initAnchors();
    initReveal();
    initFaq();
    initPriceToggle();
    initPlanSelect();
    initMagnetic();
    initTilt();
    initScrollableTables();
    initInquiryForm();
  });
})();
