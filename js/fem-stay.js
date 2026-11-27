/* FEM – pagina Overnachten (/overnachten)
   Bron: github.com/byderkdesign/femaanhetdok, js/fem-stay.js
   Galerij-lightbox, boekcalculator, aanvraag-popup, tabs en FAQ. Geen dependencies. */
(function () {
  'use strict';

  var PRICE_FROM = 189;          // "vanaf"-prijs per nacht, incl. ontbijt
  var TOURIST_TAX = 2;           // toeristenbelasting per persoon per nacht
  var DEFAULT_GUESTS = 2;
  var MAX_NIGHTS = 14;
  var MAIL = 'info@femaandeprinsessekade.com';

  var doc = document;
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var lenis = function () { return window.femLenis || null; };
  function track(name, params) { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); }

  /* ---------- scroll lock + focus trap (gedeeld) ---------- */
  var lockCount = 0;
  function lock() { if (lockCount++ === 0) { doc.documentElement.classList.add('is-locked'); var l = lenis(); if (l) l.stop(); } }
  function unlock() { if (lockCount > 0 && --lockCount === 0) { doc.documentElement.classList.remove('is-locked'); var l = lenis(); if (l) l.start(); } }
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapTab(e, root) {
    if (e.key !== 'Tab') return;
    var f = $$(FOCUSABLE, root).filter(function (el) { return el.offsetParent !== null || el === doc.activeElement; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- datums ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromISO(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null; var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var c = new Date(d); c.setDate(c.getDate() + n); return c; }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  var fmtShort = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  var fmtMid = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  var fmtLong = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function euro(n) { return '€ ' + n.toLocaleString('nl-NL'); }

  /* ---------- boekcalculator ---------- */
  var state = { checkin: '', checkout: '', guests: '' };

  function initBooking() {
    var inputs = $$('[data-booking-input]');
    if (!inputs.length) return;
    var minIn = toISO(today());

    inputs.forEach(function (el) {
      var kind = el.getAttribute('data-booking-input');
      if (kind === 'checkin' || kind === 'checkout') {
        if (el.type !== 'date') { try { el.type = 'date'; } catch (e) {} }
        el.min = kind === 'checkin' ? minIn : toISO(addDays(today(), 1));
        el.removeAttribute('placeholder');
      }
      if (kind === 'guests' && el.tagName === 'SELECT' && el.options.length === 0) {
        [['2', '2 personen'], ['1', '1 persoon']].forEach(function (o) {
          var opt = doc.createElement('option'); opt.value = o[0]; opt.textContent = o[1]; el.appendChild(opt);
        });
      }
      if (el.type === 'date') {
        // Klik op het hele veld opent de kalender, niet alleen het icoontje
        el.addEventListener('click', function () { if (typeof el.showPicker === 'function') { try { el.showPicker(); } catch (err) {} } });
      }
      el.addEventListener('change', onChange);
      el.addEventListener('input', onChange);
    });

    // Datums uit de URL (?aankomst=2026-12-12&vertrek=2026-12-14) voor campagnes/deeplinks
    var q = new URLSearchParams(location.search);
    if (fromISO(q.get('aankomst'))) state.checkin = q.get('aankomst');
    if (fromISO(q.get('vertrek'))) state.checkout = q.get('vertrek');
    var g = $$('[data-booking-input="guests"]')[0];
    if (g) state.guests = g.value;
    normalize();
    render();

    function onChange(e) {
      var kind = e.target.getAttribute('data-booking-input');
      state[kind] = e.target.value;
      normalize(kind);
      render(e.target);
      if (kind === 'checkin' && e.type === 'change' && state.checkin) {
        // Na aankomst direct door naar vertrek (sneller invullen)
        var sib = e.target.closest('[data-booking-card], form, .booking-modal__body');
        var out = sib && sib.querySelector('[data-booking-input="checkout"]');
        if (out && !e.target.closest('form') && typeof out.showPicker === 'function') { try { out.focus(); out.showPicker(); } catch (err) {} }
      }
      if (kind === 'checkout' && state.checkin && state.checkout) track('stay_dates_selected', { nights: nights() });
    }
  }

  function normalize(changed) {
    var t = today();
    var ci = fromISO(state.checkin), co = fromISO(state.checkout);
    if (ci && ci < t) { ci = t; state.checkin = toISO(t); }
    if (ci && co && co <= ci) {
      // vertrek vóór aankomst: bij wijzigen aankomst schuift vertrek mee, anders aankomst terug
      if (changed === 'checkout') { state.checkin = toISO(addDays(co, -1)); if (fromISO(state.checkin) < t) { state.checkin = toISO(t); state.checkout = toISO(addDays(t, 1)); } }
      else state.checkout = toISO(addDays(ci, 1));
    }
    ci = fromISO(state.checkin); co = fromISO(state.checkout);
    if (ci && co && (co - ci) / 864e5 > MAX_NIGHTS) state.checkout = toISO(addDays(ci, MAX_NIGHTS));
  }

  function nights() {
    var ci = fromISO(state.checkin), co = fromISO(state.checkout);
    return ci && co ? Math.round((co - ci) / 864e5) : 0;
  }

  function render(source) {
    var n = nights();
    var ci = fromISO(state.checkin);
    $$('[data-booking-input]').forEach(function (el) {
      var kind = el.getAttribute('data-booking-input');
      if (el === source || !(kind in state)) return;
      if (el.value !== state[kind] && !(kind === 'guests' && !state[kind])) el.value = state[kind];
      if (kind === 'checkout') el.min = toISO(addDays(ci || today(), 1));
    });

    var guests = parseInt(state.guests, 10) || DEFAULT_GUESTS;
    var stay = n * PRICE_FROM;
    var tax = n * guests * TOURIST_TAX;
    var total = stay + tax;
    var main = n ? (n + (n === 1 ? ' nacht' : ' nachten') + ' · vanaf ' + euro(total)) : '';
    var dates = n ? (fmtShort.format(fromISO(state.checkin)) + ' – ' + fmtShort.format(fromISO(state.checkout))) : '';

    $$('[data-booking-summary]').forEach(function (el) {
      el.innerHTML = '';
      el.setAttribute('aria-live', 'polite');
      if (!n) {
        el.classList.remove('is-filled');
        el.appendChild(doc.createTextNode(state.checkin ? 'Kies nog je vertrekdatum' : 'Kies je data voor een prijsindicatie'));
        var hint = doc.createElement('span'); hint.className = 'booking__summary-note';
        hint.textContent = '+ ' + euro(TOURIST_TAX) + ' toeristenbelasting p.p. per nacht';
        el.appendChild(hint);
        return;
      }
      el.classList.add('is-filled');
      var list = doc.createElement('dl'); list.className = 'booking__breakdown';
      [
        [n + (n === 1 ? ' nacht' : ' nachten') + ' × ' + euro(PRICE_FROM), 'vanaf ' + euro(stay)],
        ['Toeristenbelasting · ' + guests + ' pers.', euro(tax)],
        ['Totaal', 'vanaf ' + euro(total)]
      ].forEach(function (row, i) {
        var line = doc.createElement('div'); line.className = 'booking__line' + (i === 2 ? ' booking__line--total' : '');
        var dt = doc.createElement('dt'); dt.textContent = row[0];
        var dd = doc.createElement('dd'); dd.textContent = row[1];
        line.appendChild(dt); line.appendChild(dd); list.appendChild(line);
      });
      el.appendChild(list);
      var note = doc.createElement('span'); note.className = 'booking__summary-note';
      note.textContent = dates + '. De exacte prijs hoor je van ons.';
      el.appendChild(note);
    });
    if (n && source && window.gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.gsap.from($$('.booking__line, .booking__summary-note'), { autoAlpha: 0, y: '.5em', duration: 0.8, ease: 'expo.out', stagger: 0.05 });
    }
    $$('[data-booking-bar-sub]').forEach(function (el) { el.textContent = n ? (main + ' · incl. toeristenbel.') : 'Incl. ontbijt · + € 2 toeristenbel. p.p.p.n.'; });
    $$('[data-booking-hidden="nights"]').forEach(function (el) { el.value = n ? String(n) : ''; });
    $$('[data-booking-hidden="estimate"]').forEach(function (el) {
      el.value = n ? ('vanaf ' + euro(total) + ' (' + dates + '; verblijf vanaf ' + euro(stay) + ' + toeristenbelasting ' + euro(tax) + ' voor ' + guests + ' pers.)') : '';
    });

    // Mailto-alternatief met ingevulde data
    $$('[data-booking-mailto]').forEach(function (a) {
      var body = 'Hoi FEM,\n\nIk wil graag Suite FEM aanvragen.\n\n' +
        'Aankomst: ' + (state.checkin ? fmtLong.format(fromISO(state.checkin)) : '') + '\n' +
        'Vertrek: ' + (state.checkout ? fmtLong.format(fromISO(state.checkout)) : '') + '\n' +
        'Aantal personen: ' + (state.guests || '2') + '\n\nNaam:\nTelefoon:\n\nGroet,';
      a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Aanvraag Suite FEM' + (dates ? ' (' + dates + ')' : '')) + '&body=' + encodeURIComponent(body);
    });
  }

  /* ---------- animatie-taal: één ease, rustige duur, overal hetzelfde ---------- */
  var gsap = window.gsap;
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ANIM = !!gsap && !REDUCED;
  var EASE = 'fem';           // expo-achtig uit: snel weg, heel zacht landen
  var EASE_INOUT = 'power3.inOut';
  var DUR = 1.2;
  if (gsap) {
    if (window.CustomEase) { gsap.registerPlugin(window.CustomEase); window.CustomEase.create('fem', '0.16,1,0.3,1'); }
    else EASE = 'expo.out';
    if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
    if (window.SplitText) gsap.registerPlugin(window.SplitText);
  }
  function revealDone() { doc.documentElement.classList.remove('stay-js'); }
  if (!ANIM) { revealDone(); doc.documentElement.classList.add('no-stay-anim'); }

  function splitLines(el, vars) {
    // Regels schuiven omhoog uit een masker. autoSplit herberekent bij resize en font-load.
    if (!window.SplitText) return gsap.fromTo(el, { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0, duration: DUR, ease: EASE });
    return window.SplitText.create(el, {
      type: 'lines', mask: 'lines', linesClass: 'split-line', autoSplit: true,
      onSplit: function (self) {
        gsap.set(el, { autoAlpha: 1 });
        return gsap.from(self.lines, Object.assign({ yPercent: 110, duration: DUR + 0.2, ease: EASE, stagger: 0.09 }, vars));
      }
    });
  }

  function initHeroAnim() {
    var hero = doc.querySelector('.section__stay-hero');
    if (!ANIM || !hero) { revealDone(); return; }
    var q = function (sel) { return $$(sel, hero); };
    var items = $$('.gallery__item').filter(function (el) { return el.offsetParent !== null; });
    var tl = gsap.timeline({ defaults: { ease: EASE, duration: DUR }, delay: 0.15, onComplete: function () { items.forEach(function (el) { el.style.clipPath = ''; }); } });
    tl.fromTo(q('.eyebrow'), { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0 }, 0);
    q('.heading__hero').forEach(function (h) { tl.add(function () { splitLines(h); }, 0.1); });
    tl.fromTo(q('.text--lead'), { autoAlpha: 0, y: '1.25em' }, { autoAlpha: 1, y: 0 }, 0.35)
      .fromTo(q('.pill'), { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0, stagger: 0.06 }, 0.5)
      .fromTo(items, { autoAlpha: 1, clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, stagger: 0.1 }, 0.3)
      .fromTo(items.map(function (el) { return el.querySelector('img'); }), { scale: 1.25 }, { scale: 1, duration: 2, stagger: 0.1, clearProps: 'transform' }, 0.3)
      .fromTo(q('.gallery__all'), { autoAlpha: 0, y: '.75em' }, { autoAlpha: 1, y: 0 }, 1.1);
    // Verborgen extra galerij-items (desktop) wel zichtbaar maken voor later/mobiel
    gsap.set($$('.gallery__item').filter(function (el) { return items.indexOf(el) < 0; }), { autoAlpha: 1 });
    revealDone();
  }

  function initScrollAnim() {
    if (!ANIM || !window.ScrollTrigger) return;
    var ST = window.ScrollTrigger;
    var l = lenis(); if (l && l.on) l.on('scroll', ST.update);
    var once = function (trigger) { return { trigger: trigger, start: 'top 88%', once: true }; };

    $$('.heading__section').forEach(function (h) {
      if (h.closest('.booking-modal')) return;
      gsap.set(h, { autoAlpha: 0 });
      ST.create({ trigger: h, start: 'top 90%', once: true, onEnter: function () { splitLines(h); } });
    });
    // Losse tekst/elementen per blok: zacht omhoog, gestaffeld
    $$('.stay__block, .section__stay-cta .wrap_vertical').forEach(function (block) {
      var kids = Array.prototype.slice.call(block.children).filter(function (c) { return !c.classList.contains('heading__section') && !c.matches('.amenities, .highlights, .map__wrap, .faq__list, .tabs__wrap'); });
      if (kids.length) gsap.from(kids, { autoAlpha: 0, y: '1.5em', duration: DUR, ease: EASE, stagger: 0.08, scrollTrigger: once(block) });
    });
    // Grids: items één voor één
    $$('.highlights, .amenities, .faq__list, .tabs__wrap').forEach(function (grid) {
      gsap.from(grid.children, { autoAlpha: 0, y: '1.25em', duration: DUR, ease: EASE, stagger: 0.05, scrollTrigger: once(grid) });
    });
    // Kaart: clip-reveal zoals de foto's
    $$('.map__wrap').forEach(function (m) {
      gsap.fromTo(m, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: EASE, scrollTrigger: once(m), clearProps: 'clipPath' });
    });
    // Boekkaart komt rustig binnen
    $$('[data-booking-card]').forEach(function (c) { gsap.from(c, { autoAlpha: 0, y: '2em', duration: 1.4, ease: EASE, delay: 0.5 }); });
    // Mobiele balk schuift binnen na de hero
    $$('[data-booking-bar]').forEach(function (bar) { gsap.from(bar, { yPercent: 110, duration: 1.2, ease: EASE, delay: 1.2 }); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { ST.refresh(); });
  }

  /* ---------- aanvraag-popup ---------- */
  function initModal() {
    var modal = doc.querySelector('[data-booking-modal]');
    if (!modal) return;
    var panel = modal.querySelector('.booking-modal__panel') || modal;
    var overlay = modal.querySelector('.booking-modal__overlay');
    var lastFocus = null, tl = null;
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-hidden', 'true');
    if (!modal.getAttribute('aria-labelledby') && doc.getElementById('booking-modal-title')) modal.setAttribute('aria-labelledby', 'booking-modal-title');
    modal.setAttribute('data-lenis-prevent', '');
    // Sluitknop: strak icoon in plaats van het ×-teken (geen tekst = geen onderstreping)
    $$('.booking-modal__close', modal).forEach(function (b) {
      b.innerHTML = ICON.close; b.setAttribute('aria-label', 'Sluiten'); b.setAttribute('role', 'button');
    });
    // Duidelijke placeholders (Webflow-API laat placeholder niet toe als attribuut)
    var PH = { 'Naam': 'Voor- en achternaam', 'E-mail': 'naam@voorbeeld.nl', 'Telefoon': '06 12345678' };
    $$('input[name], textarea[name]', modal).forEach(function (el) {
      var ph = PH[el.name];
      if (ph) el.placeholder = ph;
      else if (/^example text$/i.test(el.placeholder || '')) el.placeholder = '';
    });

    function open(trigger) {
      if (modal.classList.contains('is-open')) return;
      lastFocus = trigger || doc.activeElement;
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      lock();
      if (ANIM) {
        if (tl) tl.kill();
        var fields = $$('.booking-modal__header, .form__row, .form__field, .booking__summary, .form__submit, .booking-modal__alt', panel);
        tl = gsap.timeline({ defaults: { ease: EASE } })
          .fromTo(overlay, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0)
          .fromTo(panel, { autoAlpha: 0, y: '3em' }, { autoAlpha: 1, y: 0, duration: 1 }, 0.05)
          .fromTo(fields, { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.035, clearProps: 'transform' }, 0.2);
      }
      setTimeout(function () {
        var target = $$('input:not([type="hidden"]), select, textarea', panel).filter(function (el) { return el.required && !el.value && el.offsetParent !== null; })[0];
        if (target && window.matchMedia('(hover: hover)').matches) target.focus({ preventScroll: true });
        else { panel.setAttribute('tabindex', '-1'); panel.focus({ preventScroll: true }); }
      }, 80);
      track('stay_request_open', { nights: nights() });
    }
    function close() {
      if (!modal.classList.contains('is-open')) return;
      var done = function () {
        modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true'); unlock();
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      };
      if (!ANIM) return done();
      if (tl) tl.kill();
      tl = gsap.timeline({ onComplete: done })
        .to(panel, { autoAlpha: 0, y: '1.5em', duration: 0.5, ease: 'power3.in' }, 0)
        .to(overlay, { autoAlpha: 0, duration: 0.5, ease: 'power2.inOut' }, 0.1);
    }

    doc.addEventListener('click', function (e) {
      var o = e.target.closest('[data-booking-open]');
      if (o) { e.preventDefault(); open(o); return; }
      if (e.target.closest('[data-booking-close]') && modal.contains(e.target)) { e.preventDefault(); close(); }
    });
    modal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      trapTab(e, panel);
    });
    if (location.hash === '#aanvragen') open();

    var form = modal.querySelector('form');
    if (form) form.addEventListener('submit', function () {
      var n = nights(), g = parseInt(state.guests, 10) || DEFAULT_GUESTS;
      // Bevestiging op maat: wie, wanneer, waar de mail heen gaat
      var nameEl = form.querySelector('[name="Naam"]'), mailEl = form.querySelector('[type="email"]');
      var first = nameEl && nameEl.value.trim().split(/\s+/)[0];
      var txt = (first ? 'Dank je, ' + first + '. ' : '') + 'Je aanvraag is goed bij ons binnengekomen';
      if (n) txt += ' voor ' + fmtMid.format(fromISO(state.checkin)) + ' tot ' + fmtMid.format(fromISO(state.checkout)) +
        ' (' + n + (n === 1 ? ' nacht' : ' nachten') + ', ' + g + (g === 1 ? ' persoon' : ' personen') + ')';
      txt += '.';
      if (mailEl && mailEl.value) txt += ' We mailen je op ' + mailEl.value.trim() + '.';
      $$('[data-booking-confirm]', modal).forEach(function (el) { el.textContent = txt; });
      track('generate_lead', { form: 'overnachting', nights: n, value: n * PRICE_FROM + n * g * TOURIST_TAX, currency: 'EUR' });
    });
  }

  /* ---------- galerij-lightbox ---------- */
  function initGallery() {
    $$('[data-gallery]').forEach(function (gallery) {
      var items = $$('[data-gallery-item]', gallery);
      if (!items.length) return;
      var slides = items.map(function (a) {
        var img = a.querySelector('img');
        return { thumb: img, src: bestSrc(img), alt: img ? img.alt : '', caption: a.getAttribute('data-caption') || (img ? img.alt : '') };
      });
      var lb = buildLightbox();
      var idx = 0, lastFocus = null, busy = false;

      items.forEach(function (a, i) {
        a.setAttribute('role', 'button');
        a.setAttribute('aria-label', 'Bekijk foto ' + (i + 1) + ' van ' + items.length + ': ' + slides[i].caption);
        a.addEventListener('click', function (e) { e.preventDefault(); open(i, a); });
      });
      $$('[data-gallery-open]', gallery).forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); open(0, b); }); });

      function setSlide(i) {
        idx = (i + slides.length) % slides.length;
        var s = slides[idx];
        // Eerst de al geladen thumbnail tonen (geen lege flits), dan de scherpe versie erin wisselen
        lb.img.src = (s.thumb && (s.thumb.currentSrc || s.thumb.src)) || s.src;
        if (s.src && s.src !== lb.img.src) { var hi = new Image(); hi.onload = function () { if (slides[idx] === s) lb.img.src = s.src; }; hi.src = s.src; }
        lb.img.alt = s.alt;
        lb.caption.textContent = s.caption;
        lb.counter.textContent = (idx + 1) + ' / ' + slides.length;
        [idx + 1, idx - 1].forEach(function (j) { var p = new Image(); p.src = slides[(j + slides.length) % slides.length].src; });
      }
      function go(dir) {
        if (busy) return;
        if (!ANIM) return setSlide(idx + dir);
        busy = true;
        gsap.timeline({ onComplete: function () { busy = false; } })
          .to([lb.img, lb.caption], { autoAlpha: 0, x: -dir * 40, duration: 0.35, ease: 'power2.in' })
          .add(function () { setSlide(idx + dir); })
          .fromTo(lb.img, { autoAlpha: 0, x: dir * 60, scale: 0.98 }, { autoAlpha: 1, x: 0, scale: 1, duration: 0.9, ease: EASE })
          .fromTo(lb.caption, { autoAlpha: 0, x: 0, y: '.75em' }, { autoAlpha: 1, y: 0, duration: 0.8, ease: EASE }, '<0.1');
      }
      function open(i, trigger) {
        lastFocus = trigger; setSlide(i);
        lb.root.classList.add('is-open'); lb.root.setAttribute('aria-hidden', 'false');
        lock(); lb.close.focus({ preventScroll: true });
        if (ANIM) {
          // Vanuit de aangeklikte foto opschalen naar het midden
          var from = trigger && trigger.getBoundingClientRect ? trigger.getBoundingClientRect() : null;
          var to = lb.img.getBoundingClientRect();
          var tl = gsap.timeline({ defaults: { ease: EASE } })
            .fromTo(lb.root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0);
          if (from && to.width && trigger.hasAttribute('data-gallery-item')) {
            tl.fromTo(lb.img, {
              x: (from.left + from.width / 2) - (to.left + to.width / 2),
              y: (from.top + from.height / 2) - (to.top + to.height / 2),
              scale: Math.min(from.width / to.width, from.height / to.height), autoAlpha: 0.6
            }, { x: 0, y: 0, scale: 1, autoAlpha: 1, duration: 1.1 }, 0);
          } else {
            tl.fromTo(lb.img, { autoAlpha: 0, scale: 0.96, y: '1.5em' }, { autoAlpha: 1, scale: 1, y: 0, duration: 1.1 }, 0.1);
          }
          tl.fromTo([lb.caption, lb.top, lb.prev, lb.next], { autoAlpha: 0, y: '.75em' }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.05 }, 0.35);
        }
        track('stay_gallery_open', { index: i + 1 });
      }
      function close() {
        var done = function () {
          lb.root.classList.remove('is-open'); lb.root.setAttribute('aria-hidden', 'true');
          unlock(); if (lastFocus) lastFocus.focus({ preventScroll: true });
        };
        if (!ANIM) return done();
        gsap.timeline({ onComplete: done })
          .to(lb.img, { autoAlpha: 0, scale: 0.97, duration: 0.45, ease: 'power3.in' }, 0)
          .to(lb.root, { autoAlpha: 0, duration: 0.5, ease: 'power2.inOut' }, 0.1);
      }
      lb.prev.addEventListener('click', function () { go(-1); });
      lb.next.addEventListener('click', function () { go(1); });
      lb.close.addEventListener('click', close);
      lb.stage.addEventListener('click', function (e) { if (e.target === lb.stage) close(); });
      lb.root.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowRight') go(1);
        else if (e.key === 'ArrowLeft') go(-1);
        trapTab(e, lb.root);
      });
      swipe(lb.stage, function (dir) { go(dir); });
    });
  }
  function bestSrc(img) {
    if (!img) return '';
    var set = img.getAttribute('srcset');
    if (set) {
      var best = set.split(',').map(function (p) { var b = p.trim().split(/\s+/); return { u: b[0], w: parseInt(b[1], 10) || 0 }; })
        .sort(function (a, b) { return b.w - a.w; });
      var target = Math.min(window.innerWidth * (window.devicePixelRatio || 1), 2000);
      var fit = best.filter(function (c) { return c.w >= target; }).pop();
      return (fit || best[0]).u;
    }
    return img.currentSrc || img.src;
  }
  var ICON = {
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  function buildLightbox() {
    var root = doc.createElement('div');
    root.className = 'lightbox';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Foto’s van Suite FEM'); root.setAttribute('aria-hidden', 'true');
    root.setAttribute('data-lenis-prevent', '');
    root.innerHTML =
      '<div class="lightbox__top"><span class="lightbox__counter" aria-live="polite"></span>' +
      '<button type="button" class="lightbox__btn lightbox__close" aria-label="Sluiten">' + ICON.close + '</button></div>' +
      '<div class="lightbox__stage"><img class="lightbox__img" alt="" draggable="false">' +
      '<button type="button" class="lightbox__btn lightbox__prev" aria-label="Vorige foto">' + ICON.prev + '</button>' +
      '<button type="button" class="lightbox__btn lightbox__next" aria-label="Volgende foto">' + ICON.next + '</button></div>' +
      '<p class="lightbox__caption"></p>';
    doc.body.appendChild(root);
    return {
      root: root, top: root.querySelector('.lightbox__top'), stage: root.querySelector('.lightbox__stage'), img: root.querySelector('.lightbox__img'),
      caption: root.querySelector('.lightbox__caption'), counter: root.querySelector('.lightbox__counter'),
      prev: root.querySelector('.lightbox__prev'), next: root.querySelector('.lightbox__next'), close: root.querySelector('.lightbox__close')
    };
  }
  function swipe(el, cb) {
    var x0 = null, y0 = null;
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) cb(dx < 0 ? 1 : -1);
      x0 = y0 = null;
    }, { passive: true });
  }

  /* ---------- tabs: woorden met een glijdende lijn ---------- */
  function initTabs() {
    $$('[data-tabs]').forEach(function (wrap, w) {
      var links = $$('[data-tab]', wrap), panels = $$('[data-tab-panel]', wrap);
      if (!links.length) return;
      var menu = links[0].parentElement;
      menu.setAttribute('role', 'tablist');
      var bar = doc.createElement('span'); bar.className = 'tabs__indicator'; bar.setAttribute('aria-hidden', 'true');
      menu.appendChild(bar);
      links.forEach(function (l) {
        var key = l.getAttribute('data-tab');
        var p = panels.filter(function (x) { return x.getAttribute('data-tab-panel') === key; })[0];
        l.id = l.id || 'tab-' + w + '-' + key;
        l.setAttribute('role', 'tab');
        if (p) { p.id = p.id || 'panel-' + w + '-' + key; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', l.id); l.setAttribute('aria-controls', p.id); }
        l.addEventListener('click', function (e) { e.preventDefault(); select(links.indexOf(l), false); });
        l.addEventListener('keydown', function (e) {
          var i = links.indexOf(l), n = null;
          if (e.key === 'ArrowRight') n = i + 1; else if (e.key === 'ArrowLeft') n = i - 1;
          else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = links.length - 1;
          if (n !== null) { e.preventDefault(); select((n + links.length) % links.length, true); }
        });
      });
      var current = -1;
      function moveBar(instant) {
        var l = links[current]; if (!l) return;
        var v = { x: l.offsetLeft, width: l.offsetWidth };
        if (ANIM && !instant) gsap.to(bar, Object.assign({ duration: 0.9, ease: EASE }, v)); else (gsap ? gsap.set(bar, v) : (bar.style.transform = 'translateX(' + v.x + 'px)', bar.style.width = v.width + 'px'));
      }
      function select(i, focus) {
        if (i === current) return;
        var first = current === -1;
        current = i;
        links.forEach(function (l, j) {
          var on = j === i;
          l.classList.toggle('is-active', on); l.setAttribute('aria-selected', on ? 'true' : 'false'); l.tabIndex = on ? 0 : -1;
        });
        var key = links[i].getAttribute('data-tab');
        panels.forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-tab-panel') === key); });
        moveBar(first);
        if (!first && ANIM) {
          var p = panels.filter(function (x) { return x.classList.contains('is-active'); })[0];
          var kids = p ? (p.children.length === 1 && p.firstElementChild.children.length ? p.firstElementChild.children : p.children) : [];
          gsap.fromTo(kids, { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE, stagger: 0.05, clearProps: 'transform' });
        }
        if (focus) links[i].focus();
        var l = links[i];
        if (menu.scrollWidth > menu.clientWidth) menu.scrollTo({ left: l.offsetLeft - (menu.clientWidth - l.offsetWidth) / 2, behavior: 'smooth' });
      }
      select(0, false);
      wrap.classList.add('is-ready');
      window.addEventListener('resize', function () { moveBar(true); });
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { moveBar(true); });
      panels.forEach(function (p) { swipe(p, function (dir) { var n = current + dir; if (n >= 0 && n < links.length) select(n, false); }); });
    });
  }

  /* ---------- FAQ: vloeiend open en dicht ---------- */
  function initFaq() {
    $$('[data-faq]').forEach(function (item, i) {
      var btn = item.querySelector('[data-faq-toggle]'), ans = item.querySelector('.faq__answer');
      if (!btn || !ans) return;
      btn.setAttribute('role', 'button');
      btn.setAttribute('aria-expanded', 'false');
      ans.id = ans.id || 'faq-answer-' + i; btn.setAttribute('aria-controls', ans.id);
      var tw = null;
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var open = !item.classList.contains('is-open');
        item.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (tw) tw.kill();
        if (!ANIM) { ans.style.height = open ? 'auto' : '0px'; }
        else if (open) {
          tw = gsap.timeline()
            .fromTo(ans, { height: ans.offsetHeight }, { height: 'auto', duration: 0.9, ease: EASE })
            .fromTo(ans.children, { autoAlpha: 0, y: '.6em' }, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE }, 0.08);
        } else {
          tw = gsap.timeline()
            .to(ans.children, { autoAlpha: 0, duration: 0.3, ease: 'power2.out' }, 0)
            .to(ans, { height: 0, duration: 0.7, ease: EASE_INOUT }, 0);
        }
        if (open) track('stay_faq_open', { question: btn.textContent.trim().slice(0, 80) });
      });
      btn.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); btn.click(); } });
    });
  }

  /* ---------- logo: weg bij naar beneden scrollen, terug bij omhoog ---------- */
  function initLogoAutoHide() {
    var root = doc.documentElement, last = window.scrollY, ticking = false;
    function update() {
      var y = window.scrollY;
      if (y < 80) root.classList.remove('nav-logo-hidden');
      else if (y > last + 4) root.classList.add('nav-logo-hidden');
      else if (y < last - 4) root.classList.remove('nav-logo-hidden');
      last = y; ticking = false;
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  }

  function init() {
    initLogoAutoHide();
    initBooking(); initModal(); initGallery(); initTabs(); initFaq();
    initHeroAnim(); initScrollAnim();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
