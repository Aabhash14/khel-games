// Language. The English text lives in the page and the code; the Nepali for it is listed here.
// t('English text', ...values) gives the text in the current language, n(5) the digits.
// In the page, data-t marks an element to translate and data-ta the attributes to translate.
export const I18N = (() => {
  const NE = {
    "Futsal": "फुटसल",
    "Futsal court": "फुटसल कोर्ट",
    "KTM": "काठ",
    "PKR": "पोख",
    "Fouls": "फाउल",
    "1st": "पहिलो",
    "2nd": "दोस्रो",
    "Change formation": "संरचना बदल",
    "Sound on": "आवाज खुला",
    "Sound off": "आवाज बन्द",
    "Pause": "रोक",
    "Pass": "पास",
    "Through": "थ्रु",
    "Shoot": "हान",
    "Dash": "दौड",
    "Press": "दबाब",
    "Switch": "फेर",
    "Match-up": "सामना",
    "Line-up": "टोली",
    "Controls": "नियन्त्रण",
    "Loading…": "खुल्दै…",
    "Kick off": "खेल सुरु",
    "Play again": "फेरि खेल",
    "Back to the match": "खेलमा फर्क",
    "Not supported": "चल्दैन",
    "This prototype needs WebGL 2 with HDR render targets. Try an up-to-date Chrome, Edge, Firefox or Safari.": "यो नमुनालाई HDR भएको WebGL 2 चाहिन्छ। नयाँ Chrome, Edge, Firefox वा Safari मा खोल।",
    "Could not load": "खुलेन",
    "The player models did not download. Check the connection and reload.": "खेलाडीका मोडेल डाउनलोड भएनन्। इन्टरनेट जाँचेर फेरि लोड गर।",
    "Let the coach rest tired players": "थाकेका खेलाडीलाई प्रशिक्षकले आराम दिऊन्",
    "Kathmandu": "काठमाडौँ",
    "Pokhara": "पोखरा",
    "Your formation": "तिम्रो संरचना",
    "With the ball": "बल हुँदा",
    "Pass, Through, Shoot": "पास, थ्रु, हान",
    "Tap, or hold to fill the ring": "थिच, वा घेरा भर्न थिचिराख",
    "Stunning kick": "स्टनिङ किक",
    "Flick the button up, then hold": "बटन माथितिर झट्काएर थिचिराख",
    "Finesse shot": "घुमाउरो प्रहार",
    "Swipe down on Shoot": "हान बटनमा तलतिर स्वाइप गर",
    "Sharp touch": "चुस्त टच",
    "Hold Dash, flick the stick twice": "दौड थिचिराखेर स्टिक दुई पटक झट्काऊ",
    "Skill move": "सिप",
    "Tap Dash, then flick the stick: ahead rolls, sideways double touch, back turns": "दौड थिचेर स्टिक झट्काऊ: अगाडि बल गुडाउने, छेउ डबल टच, पछाडि फन्को",
    "Super cancel": "सुपर क्यान्सल",
    "Dash and a new direction before the kick lands": "बल हान्नुअघि दौड र नयाँ दिशा",
    "Without it": "बल नहुँदा",
    "Hold to face them and block lanes": "थिचिराखे उनीहरूतिर फर्केर बाटो छेक्छ",
    "Hold to close down and tackle": "थिचिराखे नजिक गएर बल खोस्छ",
    "Call a team-mate": "साथी बोलाऊ",
    "Swipe up on Press": "दबाब बटनमा माथितिर स्वाइप गर",
    "Tap, or flick towards a player": "थिच, वा खेलाडीतिर झट्काऊ",
    "Keyboard": "किबोर्ड",
    "WASD, J K L, Shift to dash. Hold Space for stunning, I for finesse": "WASD, J K L, दौडन Shift। स्टनिङका लागि Space, घुमाउरोका लागि I थिचिराख",
    "Fouls: a tackle from behind or at speed risks one. From the sixth in a half, each is a free kick from 10 metres with no wall. Every restart except a kick-off or penalty must be taken within four seconds, and a kick-in cannot go straight in. The keeper may not get the ball back until a rival has touched it.": "फाउल: पछाडिबाट वा तीव्र गतिमा बल खोस्दा फाउल हुन सक्छ। एउटा हाफमा छैटौँ फाउलदेखि हरेक पटक पर्खालबिना १० मिटरको फ्री किक हुन्छ। खेल सुरु र पेनाल्टीबाहेक हरेक किक चार सेकेन्डभित्र लिनुपर्छ, र किक-इनबाट सिधै गोल हुँदैन। विपक्षीले नछोएसम्म गोलरक्षकले बल फिर्ता पाउँदैन।",
    "Diamond": "हीरा",
    "Box": "बाकस",
    "Four in line": "चार जना लहरै",
    "Goalkeeper": "गोलरक्षक",
    "Fixo": "फिक्सो",
    "Ala": "आला",
    "Pivot": "पिभो",
    "Sent off": "निकालियो",
    "Coming off": "बाहिर आउँदै",
    "Going on": "भित्र जाँदै",
    "To make a change, tap a player on the court and then one on the bench.": "खेलाडी फेर्न कोर्टको एक जना थिच, अनि बेन्चको एक जना।",
    "{0}: now tap who goes on.": "{0}: अब भित्र जाने खेलाडी थिच।",
    "{0}: now tap who comes off.": "{0}: अब बाहिर आउने खेलाडी थिच।",
    "{0} goes on for {1} when play resumes.": "खेल सुरु भएपछि {1}को सट्टा {0} जान्छ।",
    "That change is already under way.": "त्यो फेरबदल भइसकेको छ।",
    "Sole roll": "सोल रोल",
    "Double touch": "डबल टच",
    "Marseille turn": "मार्सेल फन्को",
    "Kick it in": "किक-इन",
    "Corner": "कर्नर",
    "Free kick": "फ्री किक",
    "Indirect free kick, somebody else must touch it": "अप्रत्यक्ष फ्री किक, अर्कोले पनि छुनुपर्छ",
    "10 m kick, no wall": "१० मिटर किक, पर्खाल छैन",
    "Penalty": "पेनाल्टी",
    "Second yellow, red card: {0}": "दोस्रो पहेँलो, रातो कार्ड: {0}",
    "Red card: {0}": "रातो कार्ड: {0}",
    "Yellow card: {0}": "पहेँलो कार्ड: {0}",
    "Foul number {0}: 10 m kick": "फाउल नम्बर {0}: १० मिटर किक",
    "Fifth foul: the next one is a 10 m kick": "पाँचौँ फाउल: अर्को भए १० मिटर किक",
    "Foul": "फाउल",
    "own goal": "आत्मघाती गोल",
    "Stopped: too few players left.": "खेल रोकियो: खेलाडी पुगेनन्।",
    "You win.": "तिमीले जित्यौ।",
    "You lose.": "तिमी हार्‍यौ।",
    "A draw.": "बराबरी।",
    "Shots {0} : {1}, fouls {2} : {3}.": "प्रहार {0} : {1}, फाउल {2} : {3}।",
    "Half-time": "मध्यान्तर",
    "Full time": "खेल सकियो",
    "{0} on for {1}": "{1}को सट्टा {0}",
    "{0} back to five": "{0} फेरि पाँच जना",
    "Goal! {0}": "गोल! {0}",
    "Goal!": "गोल!",
    "Double press": "दुई जनाले घेरे",
    "Interception": "बल खोसियो",
    "Off the post": "पोलमा लाग्यो",
    "Second half. You attack to the right": "दोस्रो हाफ। तिमी दायाँतिर आक्रमण गर्छौ",
    "Second half. You attack to the left": "दोस्रो हाफ। तिमी बायाँतिर आक्रमण गर्छौ",
    "Keeper held it over 4 seconds": "गोलरक्षकले ४ सेकेन्डभन्दा बढी समात्यो",
    "Played it twice": "एउटैले दुई पटक छोयो",
    "Own goal straight from a restart does not count": "सुरु किकबाटै आफ्नै गोलमा गएको मान्य हुँदैन",
    "No goal, nobody touched it": "गोल भएन, कसैले छोएन",
    "Four seconds": "चार सेकेन्ड नाघ्यो",
    "Back-pass to the keeper": "गोलरक्षकलाई ब्याक पास",
    "Dipesh Shahi": "दीपेश शाही",
    "Samir Haddad": "समिर हद्दाद",
    "Suman Rai": "सुमन राई",
    "Bikash Karki": "विकास कार्की",
    "Nima Gurung": "निमा गुरुङ",
    "Rajan Thapa": "राजन थापा",
    "Anish Tamang": "अनिश तामाङ",
    "Prakash Bhandari": "प्रकाश भण्डारी",
    "Sagar Limbu": "सागर लिम्बू",
    "Aarav Pun": "आरव पुन",
    "Daniel Okoro": "ड्यानियल ओकोरो",
    "Kiran Magar": "किरण मगर",
    "Prabin Lama": "प्रवीण लामा",
    "Joel Mensah": "जोएल मेन्सा",
    "Milan Thakuri": "मिलन ठकुरी",
    "Roshan Ale": "रोशन आले",
  };
  const KEY = 'futsal-lang';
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
