/* Conduit | progressive enhancement only. The page works without this file. */
(function () {
  'use strict';

  var doc = document.documentElement;
  doc.classList.add('js');

  // PLACEHOLDER: replace with the real inquiry address before launch.
  var CONTACT_EMAIL = 'hello@example.com';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;

  /* Year in footer */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* Header shadow on scroll */
  var header = document.querySelector('.site-header');
  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
    updateTimeline();
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobile navigation */
  var toggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('site-nav');

  function setMenu(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });
    window.matchMedia('(min-width: 820px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false);
    });
  }

  /* Scroll reveal */
  var revealEls = document.querySelectorAll('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* Process timeline: progress line and active step */
  var timeline = document.getElementById('timeline');
  var steps = timeline ? Array.prototype.slice.call(timeline.querySelectorAll('[data-step]')) : [];

  function updateTimeline() {
    if (!timeline) return;
    var rect = timeline.getBoundingClientRect();
    var viewH = window.innerHeight || doc.clientHeight;
    var progress = (viewH * 0.6 - rect.top) / rect.height;
    progress = Math.min(1, Math.max(0, progress));
    timeline.style.setProperty('--progress', progress.toFixed(3));

    steps.forEach(function (step, i) {
      var threshold = (i + 0.5) / steps.length;
      step.classList.toggle('is-active', progress >= threshold);
    });
  }

  if (reduceMotion) {
    steps.forEach(function (s) { s.classList.add('is-active'); });
    if (timeline) timeline.style.setProperty('--progress', '1');
  } else {
    updateTimeline();
  }

  /* Pointer effects: spotlight on cards, magnetic buttons, card tilt */
  if (finePointer && !reduceMotion) {
    document.querySelectorAll('.card-spot').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--x', (e.clientX - r.left) + 'px');
        card.style.setProperty('--y', (e.clientY - r.top) + 'px');
      });
    });

    document.querySelectorAll('.btn-magnetic').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        var x = (e.clientX - (r.left + r.width / 2)) * 0.2;
        var y = (e.clientY - (r.top + r.height / 2)) * 0.25;
        btn.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      });
      btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
    });

    document.querySelectorAll('.tilt').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (px * 6).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * 6).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* Inquiry form: validation, then open the user's email app. No data leaves the page by itself. */
  var form = document.getElementById('inquiry-form');
  var statusEl = document.getElementById('form-status');
  var descriptionEl = document.getElementById('description');
  var countEl = document.getElementById('description-count');

  if (descriptionEl && countEl) {
    descriptionEl.addEventListener('input', function () {
      countEl.textContent = descriptionEl.value.length + ' / ' + descriptionEl.maxLength;
    });
  }

  function clean(value) {
    // Strip line breaks and control characters from single-line values.
    return String(value || '').replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
  }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setError(input, message) {
    var errEl = document.getElementById(input.name + '-error') || document.getElementById(input.id + '-error');
    if (errEl) errEl.textContent = message || '';
    if (input.setAttribute) input.setAttribute('aria-invalid', message ? 'true' : 'false');
    return !message;
  }

  function validate() {
    var ok = true;
    var name = form.elements.name;
    var email = form.elements.email;
    var company = form.elements.company;
    var type = form.elements.automationType;
    var budget = form.elements.budget;
    var desc = form.elements.description;
    var contact = form.querySelector('input[name="contactMethod"]:checked');

    var n = clean(name.value);
    ok = setError(name, n.length < 2 ? 'Please enter your full name (at least 2 characters).' : '') && ok;

    var em = clean(email.value);
    ok = setError(email, !EMAIL_RE.test(em) || em.length > 254 ? 'Please enter a valid email address.' : '') && ok;

    ok = setError(company, clean(company.value).length > 100 ? 'Company name must be 100 characters or fewer.' : '') && ok;
    ok = setError(type, type.value ? '' : 'Please choose a type of automation.') && ok;
    ok = setError(budget, budget.value ? '' : 'Please choose a budget range.') && ok;

    var d = String(desc.value || '').trim();
    ok = setError(desc, d.length < 20 ? 'Please describe the project in at least 20 characters.' : d.length > 1000 ? 'Please keep the description under 1000 characters.' : '') && ok;

    var contactErr = document.getElementById('contactMethod-error');
    if (contactErr) contactErr.textContent = contact ? '' : 'Please choose a preferred contact method.';
    ok = !!contact && ok;

    return ok;
  }

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = 'form-status' + (kind ? ' is-' + kind : '');
  }

  if (form) {
    // Clear an error as soon as the user fixes the field.
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.name && t.getAttribute('aria-invalid') === 'true') validate();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      // Honeypot: silently stop if a bot filled the hidden field.
      if (form.elements.website && form.elements.website.value) return;

      if (!validate()) {
        setStatus('Please fix the highlighted fields.', 'error');
        var firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      var contact = form.querySelector('input[name="contactMethod"]:checked');
      var subjectType = clean(form.elements.automationType.value);
      var subject = '[Conduit inquiry] ' + subjectType;

      var lines = [
        'Name: ' + clean(form.elements.name.value),
        'Email: ' + clean(form.elements.email.value),
        'Company: ' + (clean(form.elements.company.value) || 'Not provided'),
        'Automation type: ' + subjectType,
        'Budget: ' + clean(form.elements.budget.value),
        'Preferred contact: ' + (contact ? contact.value : ''),
        '',
        'Project description:',
        String(form.elements.description.value || '').trim()
      ];

      var href = 'mailto:' + encodeURIComponent(CONTACT_EMAIL) +
        '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(lines.join('\n'));

      window.location.href = href;

      setStatus('Your email app should open with your inquiry ready to send. If nothing opens, email ' + CONTACT_EMAIL + ' directly, or use WhatsApp.', 'ok');
    });
  }
})();
