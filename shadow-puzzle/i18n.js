// Language. The English text lives in the page and the code; the Nepali for it is listed here.
// t('English text', ...values) gives the text in the current language, n(5) the digits.
// In the page, data-t marks an element to translate and data-ta the attributes to translate.
const I18N = (() => {
  'use strict';
  const NE = {
    'A plaster sculpture floating in front of a lit wall. Drag to rotate it; its shadow falls on the wall beside a red outline.': 'उज्यालो भित्ताअगाडि तैरिएको प्लास्टरको मूर्ति। तानेर घुमाऊ; यसको छायाँ भित्तामा रातो रेखा छेउ पर्छ।',
    'Umbra': 'छायाँ पजल',
    'Sculpture <b id="levelNo">{0}</b> of <b id="levelCount">{1}</b>': 'मूर्ति <b id="levelNo">{0}</b> / <b id="levelCount">{1}</b>',
    'Hidden word': 'लुकेको शब्द',
    'Shadow match': 'छायाँको मेल',
    'Game controls': 'खेलका बटन',
    'Nudge toward the answer (H)': 'उत्तरतिर अलि घुमाइदेऊ (H)',
    'Scramble the sculpture (R)': 'मूर्ति जताततै घुमाऊ (R)',
    'Choose a sculpture': 'मूर्ति छान',
    'Sound on or off': 'आवाज खोल वा बन्द गर',
    'Hint': 'सङ्केत',
    'Scramble': 'घुमाइदेऊ',
    'Sculptures': 'मूर्तिहरू',
    'Sound': 'आवाज',
    'Drag to turn · Shift-drag or two fingers to spin': 'तानेर घुमाऊ · Shift थिचेर तान वा दुई औँलाले फनफनी घुमाऊ',
    'Every sculpture hides a word.': 'हरेक मूर्तिमा एउटा शब्द लुकेको छ।',
    "The lamp behind you throws the sculpture's shadow onto the wall. Turn it until the shadow fills the red outline, and you've found a letter. Some sculptures hide a different letter on every side.": 'तिम्रो पछाडिको बत्तीले मूर्तिको छायाँ भित्तामा पार्छ। छायाँले रातो रेखा नभरुन्जेल घुमाऊ, अनि एउटा अक्षर भेटिन्छ। कुनै मूर्तिको हरेक पाटोमा फरक अक्षर लुकेको हुन्छ। शब्दहरू अङ्ग्रेजीमा छन्।',
    '<kbd>Drag</kbd> turn': '<kbd>तान</kbd> घुमाऊ',
    '<kbd>Shift</kbd>+<kbd>Drag</kbd> spin': '<kbd>Shift</kbd>+<kbd>तान</kbd> फनफनी घुमाऊ',
    '<kbd>H</kbd> hint': '<kbd>H</kbd> सङ्केत',
    '<kbd>R</kbd> scramble': '<kbd>R</kbd> घुमाइदेऊ',
    'Light the lamp': 'बत्ती बाल',
    'Word found': 'शब्द भेटियो',
    'Every word found': 'सबै शब्द भेटिए',
    'Next sculpture': 'अर्को मूर्ति',
    'All sculptures': 'सबै मूर्ति',
    'Play again from the start': 'सुरुदेखि फेरि खेल',
    'Close': 'बन्द गर',
    'Solve a sculpture to unlock the next. Progress stays in this browser.': 'एउटा मूर्ति सुल्झाएपछि अर्को खुल्छ। प्रगति यही ब्राउजरमा रहन्छ।',
    "The lamp won't light.": 'बत्ती बलेन।',
    'This game needs WebGL. Try reloading the page, or open it in an up-to-date browser.': 'यो खेललाई WebGL चाहिन्छ। पेज फेरि लोड गर, वा नयाँ ब्राउजरमा खोल।',
    'Sculpture {0}. Find {1} letters.': 'मूर्ति {0}। {1} अक्षर खोज।',
    'Sculpture {0}. Find 1 letter.': 'मूर्ति {0}। १ अक्षर खोज।',
    'Letter {0}: {1}': 'अक्षर {0}: {1}',
    'Letter {0}: not found yet': 'अक्षर {0}: अझै भेटिएको छैन',
    'Found the letter {0}.': '{0} अक्षर भेटियो।',
    'Word found: {0}.': 'शब्द भेटियो: {0}।',
    'Sculpture {0}': 'मूर्ति {0}',
    'no hints': 'सङ्केतबिना',
    '1 hint': '१ सङ्केत',
    '{0} hints': '{0} सङ्केत',
    'new best': 'नयाँ उत्कृष्ट',
    'Locked': 'बन्द',
    '1 letter': '१ अक्षर',
    '{0} letters': '{0} अक्षर',
    'Sculpture {0}, solved: {1}': 'मूर्ति {0}, सुल्झियो: {1}',
    'Sculpture {0}, locked': 'मूर्ति {0}, बन्द',
  };
  const KEY = 'umbra.lang';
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
