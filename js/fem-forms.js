/* FEM – formulieren op de hele site
   Bron: github.com/byderkdesign/femaanhetdok, js/fem-forms.js
   - Nederlandse foutmeldingen bij invullen (in plaats van de taal van de browser)
   - Vangnet voor Engelse Webflow-standaardteksten
   - Succes- en foutmelding worden voorgelezen, krijgen focus en komen in beeld */
(function () {
  'use strict';
  var doc = document;
  if (doc.documentElement.hasAttribute('data-fem-forms')) return;
  doc.documentElement.setAttribute('data-fem-forms', '');

  var EN = {
    done: /thank you! your submission has been received/i,
    fail: /oops! something went wrong/i,
    wait: /^please wait/i
  };
  var NL = {
    done: 'Bedankt! We hebben je bericht goed ontvangen en reageren zo snel mogelijk.',
    fail: 'Het versturen is helaas niet gelukt. Controleer je gegevens en probeer het opnieuw.',
    wait: 'Even geduld\u2026'
  };

  function label(el) {
    var l = el.id && doc.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id) + '"]');
    var t = (l && l.textContent) || el.getAttribute('aria-label') || el.name || '';
    return t.replace(/[*:]/g, '').trim().toLowerCase();
  }

  function message(el) {
    var v = el.validity, type = (el.getAttribute('type') || el.tagName).toLowerCase();
    var name = label(el);
    if (v.valueMissing) {
      if (el.getAttribute('data-required-msg')) return el.getAttribute('data-required-msg');
      if (type === 'checkbox') return 'Vink dit vakje aan om verder te gaan.';
      if (type === 'date') return 'Kies een datum.';
      if (el.tagName === 'SELECT') return 'Maak een keuze.';
      if (type === 'email') return 'Vul je e-mailadres in.';
      if (type === 'tel') return 'Vul je telefoonnummer in.';
      return name ? 'Vul je ' + name + ' in.' : 'Vul dit veld in.';
    }
    if (v.typeMismatch && type === 'email') return 'Dit e-mailadres klopt nog niet. Bijvoorbeeld: naam@voorbeeld.nl';
    if (v.typeMismatch && type === 'url') return 'Vul een geldig webadres in.';
    if (v.patternMismatch) return el.getAttribute('title') || 'Dit klopt nog niet helemaal. Controleer wat je hebt ingevuld.';
    if (v.tooShort) return 'Vul minimaal ' + el.minLength + ' tekens in.';
    if (v.tooLong) return 'Gebruik maximaal ' + el.maxLength + ' tekens.';
    if (v.rangeUnderflow) return type === 'date' ? 'Kies een datum vanaf vandaag.' : 'Kies minimaal ' + el.min + '.';
    if (v.rangeOverflow) return 'Kies maximaal ' + el.max + '.';
    if (v.badInput) return type === 'date' ? 'Kies een geldige datum.' : 'Vul een geldig getal in.';
    if (v.stepMismatch) return 'Kies een geldige waarde.';
    return '';
  }

  // Nederlandse validatie: bij 'invalid' de tekst zetten, bij invoer weer leegmaken
  doc.addEventListener('invalid', function (e) {
    var el = e.target;
    if (!el || !el.setCustomValidity) return;
    el.setCustomValidity('');
    if (!el.validity.valid) el.setCustomValidity(message(el));
    el.setAttribute('aria-invalid', 'true');
  }, true);
  function clear(e) {
    var el = e.target;
    if (!el || !el.setCustomValidity) return;
    el.setCustomValidity('');
    if (el.validity.valid) el.removeAttribute('aria-invalid');
  }
  doc.addEventListener('input', clear, true);
  doc.addEventListener('change', clear, true);

  function prepare(block) {
    var done = block.querySelector('.w-form-done');
    var fail = block.querySelector('.w-form-fail');
    var form = block.querySelector('form');
    if (done) {
      done.setAttribute('role', 'status'); done.setAttribute('tabindex', '-1');
      if (EN.done.test(done.textContent)) done.textContent = NL.done;
    }
    if (fail) {
      fail.setAttribute('role', 'alert');
      if (EN.fail.test(fail.textContent)) fail.textContent = NL.fail;
    }
    block.querySelectorAll('[data-wait]').forEach(function (b) {
      if (EN.wait.test(b.getAttribute('data-wait'))) b.setAttribute('data-wait', NL.wait);
    });
    // Melding verschijnt: in beeld brengen en focus geven, zodat iedereen ziet wat er gebeurde
    if (!window.MutationObserver) return;
    [done, fail].forEach(function (msg) {
      if (!msg) return;
      new MutationObserver(function () {
        if (getComputedStyle(msg).display === 'none' || msg.hasAttribute('data-fem-shown')) {
          if (getComputedStyle(msg).display === 'none') msg.removeAttribute('data-fem-shown');
          return;
        }
        msg.setAttribute('data-fem-shown', '');
        var r = msg.getBoundingClientRect();
        var inView = r.top >= 0 && r.bottom <= (window.innerHeight || doc.documentElement.clientHeight);
        if (!inView && !msg.closest('[data-booking-modal]')) {
          var y = r.top + window.pageYOffset - 120;
          if (window.femLenis && window.femLenis.scrollTo) window.femLenis.scrollTo(y, { duration: 1.2 });
          else window.scrollTo({ top: y, behavior: 'smooth' });
        }
        if (msg === done) msg.focus({ preventScroll: true });
        if (window.gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          window.gsap.fromTo(msg, { autoAlpha: 0, y: '1em' }, { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out', clearProps: 'transform' });
        }
      }).observe(msg, { attributes: true, attributeFilter: ['style', 'class'] });
    });
  }

  function init() { doc.querySelectorAll('.w-form').forEach(prepare); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
