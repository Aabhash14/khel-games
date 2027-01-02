// Language. The English text lives in the page and the code; the Nepali for it is listed here.
// t('English text', ...values) gives the text in the current language, n(5) the digits.
// In the page, data-t marks an element to translate and data-ta the attributes to translate.
const I18N = (() => {
  'use strict';
  const NE = {
    'Orbit Switch game': 'अर्बिट स्विच खेल',
    'Sound off': 'आवाज बन्द',
    'Tap to jump between orbits.<br>Dodge the blocks. Grab the stars.': 'थिचेर कक्ष बदल।<br>ब्लक छल। तारा टिप।',
    'Play': 'सुरु गर',
    'Tap · Click · Space': 'थिच · क्लिक · Space',
    'Best': 'उत्कृष्ट',
    'Score': 'अङ्क',
    'New best!': 'नयाँ उत्कृष्ट!',
    'Retry': 'फेरि',
    'Share': 'सेयर',
    'Copied!': 'कपी भयो!',
    'Tap or Space to retry': 'फेरि खेल्न थिच वा Space',
    'BEST {0}': 'उत्कृष्ट {0}',
    'PAUSED': 'रोकियो',
    'TAP TO RESUME': 'जारी राख्न थिच',
    'I scored {0} in Orbit Switch. Can you beat it?': 'अर्बिट स्विचमा मैले {0} अङ्क ल्याएँ। जित्न सक्छौ?',
  };
  const KEY = 'orbit_lang';
  const saved = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  // this game's own choice first, then the one made on the Khel home page
  let lang = [saved(KEY), saved('khel.lang')].find((v) => v === 'en' || v === 'ne') || 'en';
  const n = (v) => (lang === 'ne' ? String(v).replace(/\d/g, (d) => '०१२३४५६७८९'[d]) : String(v));
  const t = (s, ...a) => ((lang === 'ne' && NE[s]) || s).replace(/\{(\d)\}/g, (_, i) => (typeof a[i] === 'number' ? n(a[i]) : a[i]));

  const english = new Map(), listeners = [];
  const keep = (el, k, v) => { const m = english.get(el) || {}; english.set(el, m); return (m[k] ??= v); };
  function apply() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(keep(el, 't', el.innerHTML.trim())); });
    document.querySelectorAll('[data-ta]').forEach((el) => el.dataset.ta.split(' ').forEach((k) => el.setAttribute(k, t(keep(el, k, el.getAttribute(k))))));
    const b = document.getElementById('lang'); // names the other language
    b.textContent = lang === 'ne' ? 'EN' : 'ने'; b.lang = lang === 'ne' ? 'en' : 'ne';
    b.setAttribute('aria-label', lang === 'ne' ? 'English' : 'नेपाली');
    listeners.forEach((fn) => fn());
  }
  document.getElementById('lang').addEventListener('click', () => {
    lang = lang === 'ne' ? 'en' : 'ne';
    try { localStorage.setItem(KEY, lang); } catch { /* storage blocked */ }
    apply();
  });
  apply();
  return { t, n, NE, get lang() { return lang; }, onChange: (fn) => listeners.push(fn) };
})();
