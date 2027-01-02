// Language. The English text lives in the page and the code; the Nepali for it is listed here.
// t('English text', ...values) gives the text in the current language, n(5) the digits.
// In the page, data-t marks an element to translate and data-ta the attributes to translate.
const I18N = (() => {
  'use strict';
  const NE = {
    'A garden of singing plants. Click the soil to plant a seed; each plant plays its own note.': 'गाउने बिरुवाको बगैँचा। बीउ रोप्न माटोमा क्लिक गर; हरेक बिरुवाले आफ्नै सुर बजाउँछ।',
    'Sound Garden': 'गाउने बगैँचा',
    'Plant seeds in the soil. Each one grows into a plant that sings its own note: low on the left, high on the right, quieter further back.': 'माटोमा बीउ रोप। हरेक बीउ आफ्नै सुर गाउने बिरुवा बन्छ: बायाँ तल्लो, दायाँ माथिल्लो, अलि पर रोपे मसिनो।',
    'Right-click or long-press a plant to uproot it · <kbd>Space</kbd> pause · <kbd>S</kbd> scatter · <kbd>Z</kbd> undo': 'उखेल्न बिरुवामा राइट-क्लिक गर वा थिचिराख · <kbd>Space</kbd> रोक · <kbd>S</kbd> छर · <kbd>Z</kbd> पछाडि',
    'Garden controls': 'बगैँचाका बटन',
    'Mood': 'मुड',
    'Dawn': 'बिहानी',
    'Dusk': 'साँझ',
    'Mist': 'कुहिरो',
    'Deep': 'गहिरो',
    'How fast the garden sways and sings': 'बगैँचा कति छिटो हल्लिने र गाउने',
    'Breeze': 'हावा',
    'Volume': 'आवाज',
    'Pause': 'रोक',
    'Play': 'बजाऊ',
    'Scatter seeds': 'बीउ छर',
    'Copy link': 'लिङ्क कपी गर',
    'Link copied': 'लिङ्क कपी भयो',
    'Clear': 'सबै हटाऊ',
    'Moonbulb': 'चन्द्रकन्द',
    'Bellflower': 'घण्टीफूल',
    'Starbloom': 'ताराफूल',
    '{0} · right-click to uproot': '{0} · उखेल्न राइट-क्लिक',
    'Tap anywhere to wake this garden': 'बगैँचा बिउँझाउन जहाँ पनि थिच',
    'Click the soil to plant your first seed': 'पहिलो बीउ रोप्न माटोमा थिच',
    'Copy this link to share your garden:': 'बगैँचा पठाउन यो लिङ्क कपी गर:',
  };
  const KEY = 'soundgarden.lang';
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
