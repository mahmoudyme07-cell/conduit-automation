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
  - Grid children, .section-title, .cta-band, .form and .table-wrap reveal with a stagger.
  - [data-count]: counts up its own numeric text once visible. Only the number already in the
    markup is animated; nothing is invented.
  - [data-progress="0-100"]: fills a progress bar (.progress) to that real value once visible.
  - Same-page links (a[href^="#"]) scroll smoothly below the sticky header and move focus.
*/
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  root.classList.add('js');

  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var prefersReduced = !!(mqReduce && mqReduce.matches);
  var mqFine = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var canHover = !!(mqFine && mqFine.matches);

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

  function ready(fn) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  /* ---------- Mobile menu (hamburger morphs to X via CSS) ---------- */

  function initMenu() {
    var toggle = doc.querySelector('.nav-toggle');
    var nav = doc.getElementById('site-nav');
    if (!toggle || !nav) return;

    var header = toggle.closest('.site-header') || doc.body;
    var desktop = window.matchMedia('(min-width: 900px)');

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

  function initHeaderScroll() {
    var header = doc.querySelector('.site-header');
    if (!header) return;
    var ticking = false;

    function update() {
      ticking = false;
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });

    update();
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
      var top = target.getBoundingClientRect().top + window.pageYOffset - offset;

      window.scrollTo({
        top: Math.max(0, top),
        behavior: prefersReduced ? 'auto' : 'smooth'
      });

      if (window.history && window.history.pushState) {
        window.history.pushState(null, '', '#' + encodeURIComponent(id));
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
        window.requestAnimationFrame(frame);
      } else {
        el.textContent = info.original;
      }
    }

    window.requestAnimationFrame(frame);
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

  /* ---------- Scroll reveal, stagger and metrics ---------- */

  function initReveal() {
    // Stagger timeline steps; the animation itself is CSS-driven.
    Array.prototype.forEach.call(doc.querySelectorAll('.timeline'), function (timeline) {
      Array.prototype.forEach.call(timeline.children, function (step, index) {
        step.style.animationDelay = (index * 0.12) + 's';
      });
    });

    // Stagger direct children of grids (cards, tiles) with a capped delay.
    Array.prototype.forEach.call(doc.querySelectorAll('.grid'), function (grid) {
      Array.prototype.forEach.call(grid.children, function (child, index) {
        if (child.classList.contains('reveal') || child.classList.contains('timeline') ||
          child.closest('.timeline')) {
          return;
        }
        child.classList.add('reveal');
        child.style.setProperty('--d', (Math.min(index, 5) * 0.09).toFixed(2) + 's');
      });
    });

    Array.prototype.forEach.call(doc.querySelectorAll('.section-title, .cta-band, .form, .table-wrap'), function (el) {
      el.classList.add('reveal');
    });

    // Each entry: the element and the function that plays its visible state.
    var entries = [];

    Array.prototype.forEach.call(doc.querySelectorAll('.reveal, .timeline'), function (el) {
      entries.push({
        el: el,
        show: function () {
          el.classList.add('is-visible');
        }
      });
    });

    Array.prototype.forEach.call(doc.querySelectorAll('[data-count], [data-progress]'), function (el) {
      var show = prepareMetric(el);
      if (show) entries.push({ el: el, show: show });
    });

    if (!entries.length) return;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      entries.forEach(function (entry) {
        entry.show();
      });
      return;
    }

    function showerFor(el) {
      for (var i = 0; i < entries.length; i += 1) {
        if (entries[i].el === el) return entries[i].show;
      }
      return null;
    }

    var observer = new IntersectionObserver(function (observed, obs) {
      observed.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var show = showerFor(entry.target);
        if (show) show();
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    entries.forEach(function (entry) {
      observer.observe(entry.el);
    });
  }

  /* ---------- FAQ accordion ---------- */

  function initFaq() {
    Array.prototype.forEach.call(doc.querySelectorAll('.faq-item'), function (item) {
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
    var toggles = Array.prototype.slice.call(doc.querySelectorAll('[data-price-toggle]'));
    if (!toggles.length) return;

    var buttons = [];
    toggles.forEach(function (wrap) {
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-billing]'), function (button) {
        buttons.push(button);
      });
    });
    if (!buttons.length) return;

    var priceEls = doc.querySelectorAll('[data-monthly], [data-yearly]');

    function setCycle(cycle) {
      buttons.forEach(function (button) {
        var on = button.getAttribute('data-billing') === cycle;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });

      toggles.forEach(function (wrap) {
        wrap.setAttribute('data-cycle', cycle);
      });

      Array.prototype.forEach.call(priceEls, function (el) {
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

  /* ---------- Magnetic buttons & card tilt (fine pointers, motion allowed) ---------- */

  function initMagnetic() {
    if (prefersReduced || !canHover) return;

    Array.prototype.forEach.call(doc.querySelectorAll('.btn[data-magnetic]'), function (btn) {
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

    Array.prototype.forEach.call(doc.querySelectorAll('.card, .price-card'), function (card) {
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
    Array.prototype.forEach.call(doc.querySelectorAll('.table-wrap'), function (wrap) {
      if (wrap.scrollWidth > wrap.clientWidth + 1 && !wrap.hasAttribute('tabindex')) {
        var caption = wrap.querySelector('caption');
        wrap.setAttribute('tabindex', '0');
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', caption ? caption.textContent.trim() : 'Scrollable table');
      }
    });
  }

  /* ---------- Inquiry form (validation only; nothing is submitted anywhere) ---------- */

  function humanize(name) {
    var text = String(name || '').replace(/[_-]+/g, ' ').trim();
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function buildGroups(form) {
    var groups = {};
    Array.prototype.forEach.call(form.querySelectorAll('input, select, textarea'), function (control) {
      var type = (control.type || '').toLowerCase();
      if (!control.name || control.disabled || SKIP_TYPES.indexOf(type) !== -1) return;

      if (!groups[control.name]) {
        groups[control.name] = {
          name: control.name,
          controls: [],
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
    var label = null;
    if (control.type !== 'radio' && control.id) {
      label = doc.querySelector('label[for="' + control.id + '"]');
    }
    var legend = group.host.querySelector('legend');
    var text = (label && label.textContent) || (legend && legend.textContent) || humanize(group.name);
    return text.replace(/\s+/g, ' ').trim();
  }

  function collectRows(groups) {
    var rows = [];
    Object.keys(groups).forEach(function (name) {
      var group = groups[name];
      var control = group.controls[0];
      var value = '';

      if (control.type === 'radio') {
        var checked = group.controls.filter(function (c) { return c.checked; })[0];
        value = checked ? checked.value : '';
      } else if (control.tagName === 'SELECT') {
        var option = control.options[control.selectedIndex];
        value = option && option.value ? option.text.trim() : '';
      } else if (control.type === 'checkbox') {
        value = control.checked ? 'Yes' : '';
      } else {
        value = (control.value || '').trim();
      }

      if (value) rows.push({ label: labelFor(group), value: value });
    });
    return rows;
  }

  function buildMessage(rows) {
    return rows.map(function (row) {
      return row.label + ': ' + row.value;
    }).join('\n');
  }

  function showStatus(form, groups) {
    var rows = collectRows(groups);
    var message = buildMessage(rows);

    var box = form.querySelector('[data-form-status]');
    if (!box) {
      box = doc.createElement('div');
      box.setAttribute('data-form-status', '');
      form.appendChild(box);
    }
    box.className = 'note form-status';
    box.setAttribute('role', 'status');
    box.tabIndex = -1;
    box.hidden = false;
    box.textContent = '';

    var heading = doc.createElement('p');
    var strong = doc.createElement('strong');
    strong.textContent = 'Thank you. Your project details are ready for our team.';
    heading.appendChild(strong);

    var info = doc.createElement('p');
    info.textContent = 'This page does not send messages by itself. Use one of the buttons below: your email ' +
      'or WhatsApp will open with your details already filled in, and you press send there. ' +
      'A member of the team will then follow up with you.';

    var actions = doc.createElement('div');
    actions.className = 'inquiry-actions';

    var email = (form.getAttribute('data-email') || '').trim();
    if (email) {
      var mail = doc.createElement('a');
      mail.className = 'btn btn-primary';
      mail.href = 'mailto:' + email +
        '?subject=' + encodeURIComponent(SUBJECT) +
        '&body=' + encodeURIComponent(message);
      mail.textContent = 'Email these details';
      actions.appendChild(mail);
    }

    var phone = (form.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
    if (phone) {
      var whatsapp = doc.createElement('a');
      whatsapp.className = 'btn btn-ghost';
      whatsapp.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
      whatsapp.target = '_blank';
      whatsapp.rel = 'noopener';
      whatsapp.textContent = 'Open WhatsApp chat';
      actions.appendChild(whatsapp);
    }

    box.appendChild(heading);
    box.appendChild(info);
    if (actions.children.length) box.appendChild(actions);

    box.focus();
  }

  function setupForm(form) {
    form.noValidate = true;
    var groups = buildGroups(form);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      form.setAttribute('data-submitted', 'true');

      var firstInvalid = null;
      Object.keys(groups).forEach(function (name) {
        var group = groups[name];
        var message = validateGroup(group);
        setFieldError(group, message);
        if (message && !firstInvalid) firstInvalid = group;
      });

      if (firstInvalid) {
        firstInvalid.controls[0].focus();
        return;
      }

      showStatus(form, groups);
    });

    function revalidate(event) {
      if (!form.hasAttribute('data-submitted') || !event.target.name) return;
      var group = groups[event.target.name];
      if (group) setFieldError(group, validateGroup(group));
    }

    form.addEventListener('input', revalidate);
    form.addEventListener('change', revalidate);
  }

  function initInquiryForms() {
    Array.prototype.forEach.call(doc.querySelectorAll('form[data-inquiry-form]'), setupForm);
  }

  /* ---------- Boot ---------- */

  ready(function () {
    initMenu();
    initHeaderScroll();
    initAnchors();
    initReveal();
    initFaq();
    initPriceToggle();
    initMagnetic();
    initTilt();
    initScrollableTables();
    initInquiryForms();
  });
})();
