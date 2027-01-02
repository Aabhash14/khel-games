// Himal Uddhar text, English and Nepali, plus the save file.
(function () {
  const HU = window.HU = window.HU || {}, KEY = 'himal-uddhar-v1';
  let D = {}; try { D = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private window */ }
  let hub = null; try { hub = localStorage.getItem('khel.lang'); } catch (e) { /* ignore */ }
  HU.D = Object.assign({ lang: hub === 'ne' ? 'ne' : 'en', muted: false, stars: {}, best: {}, q: 0, sel: 0 }, D);
  HU.save = () => { try { localStorage.setItem(KEY, JSON.stringify(HU.D)); } catch (e) { /* ignore */ } };
  const S = {
    loading: ['Reading the survey of the Khumbu', 'खुम्बुको नक्सा पढ्दै'], tag: ['Fly rescue in the highest valleys on Earth, over real elevation data of Sagarmatha.', 'सगरमाथाको वास्तविक उचाइ नक्सामाथि, संसारकै अग्ला उपत्यकामा उद्धार उडान भर।'],
    fly: ['Start engine', 'इन्जिन सुरु'], how: ['Controls', 'नियन्त्रण'], graphics: ['Graphics', 'ग्राफिक्स'], q0: ['Auto', 'स्वचालित'], q1: ['Low', 'न्यून'], q2: ['Medium', 'मध्यम'], q3: ['High', 'उच्च'], q4: ['Ultra', 'अति उच्च'],
    paused: ['Paused', 'रोकिएको'], resume: ['Resume', 'जारी राख'], restart: ['Restart call', 'फेरि सुरु'], quit: ['Back to base', 'बेसमा फर्क'], ok: ['Got it', 'बुझेँ'], again: ['Fly again', 'फेरि उड'], next: ['Next call', 'अर्को उद्धार'],
    alt: ['ALT m', 'उचाइ मि'], spd: ['km/h', 'किमी/घण्टा'], agl: ['above ground', 'जमिनमाथि'], patient: ['Patient', 'बिरामी'], hull: ['Aircraft', 'हेलिकप्टर'], wind: ['Wind', 'हावा'],
    hold: ['Hold it steady', 'स्थिर राख'], lower: ['Press E to lower the winch', 'विन्च झार्न E थिच'], lowerT: ['Tap WINCH to lower the cable', 'डोरी झार्न विन्च थिच'], hoist: ['On the hook. Hoisting', 'हुकमा बाँधियो, तान्दै'], down: ['Come down: 12 to 30 m above the climber', 'तल झर: आरोहीभन्दा १२ देखि ३० मि माथि'], up: ['Climb a little', 'अलि माथि'], centre: ['Drift over the climber', 'आरोहीमाथि आऊ'],
    board: ['Boarding', 'चढ्दै'], unload: ['Handing over', 'जिम्मा लगाउँदै'], landHere: ['Land on the pad', 'प्याडमा ओर्ल'], landNear: ['Land beside them', 'छेउमा ओर्ल'], terrain: ['TERRAIN', 'जमिन'], sink: ['SINK RATE', 'झर्ने गति'],
    done: ['Handed over alive', 'सकुशल जिम्मा'], crash: ['Aircraft down', 'दुर्घटना'], lost: ['Too late', 'ढिलो भयो'], doneS: ['The clinic has them now.', 'अब क्लिनिकले हेर्छ।'], crashS: ['Slow down before you reach the slope, and watch your rotor clearance.', 'भिरालोमा पुग्नुअघि गति घटाऊ, पङ्खाको दूरी हेर।'], lostS: ['The patient ran out of time. Cut a straighter line.', 'बिरामीको समय सकियो। सिधा बाटो रोज।'],
    time: ['Time', 'समय'], health: ['Patient condition', 'बिरामीको अवस्था'], damage: ['Aircraft condition', 'हेलिकप्टरको अवस्था'], score: ['Score', 'अंक'], best: ['Best', 'उत्कृष्ट'], locked: ['Finish the call before this', 'यसअघिको उद्धार पूरा गर'], freeE: ['No patient, no clock. Fly anywhere.', 'न बिरामी, न समय। जता पनि उड।'],
    noload: ['The map could not be loaded. Check your connection and try again.', 'नक्सा लोड हुन सकेन। इन्टरनेट जाँचेर फेरि प्रयास गर।'],
    noGL: ['This game needs WebGL 2 with float textures, which this browser or device does not offer.', 'यो खेललाई WebGL 2 चाहिन्छ, जुन यो उपकरणमा छैन।'], winch: ['WINCH', 'विन्च'], cam: ['VIEW', 'दृश्य'],
    k1: ['Forward / back', 'अघि / पछि'], k2: ['Turn', 'घुम'], k3: ['Slide sideways', 'छेउ सर'], k4: ['Up', 'माथि'], k5: ['Down', 'तल'], k6: ['Winch', 'विन्च'], k7: ['Camera', 'क्यामेरा'], k8: ['Pause', 'रोक'], kd: ['Drag to look around. Let go of everything and the helicopter holds its height. On a phone, the left stick climbs and turns, the right stick moves. Gamepads work too.', 'हेर्न तान। सबै छोडे हेलिकप्टर उचाइमै अडिन्छ। फोनमा बायाँ स्टिकले चढ्ने र घुम्ने, दायाँले सर्ने। गेमप्याड पनि चल्छ।']
  };
  HU.t = (k) => (S[k] || [k, k])[HU.D.lang === 'ne' ? 1 : 0]; HU.tt = (a) => a[HU.D.lang === 'ne' ? 1 : 0];
  HU.num = (n) => HU.D.lang === 'ne' ? String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]) : String(n);
  HU.applyLang = () => { document.documentElement.lang = HU.D.lang; document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = HU.t(e.dataset.t); }); };
})();
