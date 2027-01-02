// Bus Yatra strings, English and Nepali.
(function () {
  const BY = window.BY = window.BY || {};
  const S = {
    en: {
      loading: 'Warming up the engine…', tag: 'Drive the real highways of Nepal. Stop at every bazaar, keep the passengers happy, and reach on time.',
      drive: 'Start trip', howTitle: 'How to drive', ok: 'Got it', paused: 'Paused', resume: 'Resume', restart: 'Restart trip', home: 'Menu',
      again: 'Drive again', next: 'Next route', newBest: 'New best!',
      r0: 'Kathmandu → Pokhara', r0s: 'Prithvi Highway · along the Trishuli', r1: 'Pokhara → Butwal', r1s: 'Siddhartha Highway · hill bends via Tansen',
      r2: 'Narayangadh → Butwal', r2s: 'East-West Highway · fast flat Terai', morning: 'Morning', noon: 'Midday', evening: 'Evening',
      locked: 'Earn a star on the previous route', best: 'Best', stopsN: 'stops',
      km: 'km', kmTo: 'km to', dueIn: 'due in', lateBy: 'late', next2: 'Next stop', comfort: 'Comfort', damage: 'Damage', pax: 'Passengers', limit: 'Limit',
      onTime: 'On time!', late: 'Late', missed: 'Missed the stop!', alignBay: 'Stop inside the yellow bay (left lane)', arrived: 'Last stop! Everyone off!',
      hitRail: 'Scraped the rail!', crash: 'Collision!', fine: 'Speeding fine', hornOk: 'Horn before the blind bend',
      doorHint: 'Press E / Door to open', bayHint: 'Bus stop ahead: slow down',
      camChase: 'Chase camera', camCab: "Driver's cab", camCine: 'Cinematic',
      resTitle: 'Trip complete', wrecked: 'The bus broke down', earnings: 'Earnings', comfortAvg: 'Comfort', dmg: 'Damage', ontime: 'On-time stops', hornB: 'Horn bonuses', fines: 'Fines', score: 'Score',
      how1: 'Nepal drives on the LEFT. Keep to the left lane; oncoming trucks and buses use the right.',
      how2: 'W / ↑ accelerate, S / ↓ brake, A D / ← → steer, Space handbrake. Gears are automatic.',
      how3: 'At each bazaar, stop inside the yellow bay and press E (Door). Passengers get off and on and pay their fare.',
      how4: 'Smooth driving keeps comfort high. Hard braking, fast bends and hitting the rail upset passengers and damage the bus.',
      how5: 'Honk (H) before blind bends marked by the horn sign for a bonus. Mind the 40 km/h limit in villages.',
      how6: 'C changes camera: chase, driver\'s cab, cinematic. P or Esc pauses.',
      noGL: 'This game needs WebGL 2, which your browser could not start.', wheel: 'Steer', door: 'Door', horn: 'Horn', cam: 'Cam'
    },
    ne: {
      loading: 'इन्जिन तताउँदै…', tag: 'नेपालका साँचो राजमार्गमा बस चलाउनुहोस्। हरेक बजारमा रोक्नुहोस्, यात्रुलाई खुसी राख्नुहोस्, समयमै पुग्नुहोस्।',
      drive: 'यात्रा सुरु', howTitle: 'कसरी चलाउने', ok: 'बुझेँ', paused: 'रोकियो', resume: 'जारी राख्नुहोस्', restart: 'फेरि सुरु', home: 'मेनु',
      again: 'फेरि चलाऊ', next: 'अर्को रुट', newBest: 'नयाँ उत्कृष्ट!',
      r0: 'काठमाडौँ → पोखरा', r0s: 'पृथ्वी राजमार्ग · त्रिशूलीको किनार', r1: 'पोखरा → बुटवल', r1s: 'सिद्धार्थ राजमार्ग · तानसेन हुँदै घुम्ती',
      r2: 'नारायणगढ → बुटवल', r2s: 'महेन्द्र राजमार्ग · समथर तराई', morning: 'बिहान', noon: 'मध्यान्ह', evening: 'साँझ',
      locked: 'अघिल्लो रुटमा एक तारा जित्नुहोस्', best: 'उत्कृष्ट', stopsN: 'बिसौनी',
      km: 'कि.मि.', kmTo: 'कि.मि. बाँकी', dueIn: 'समय', lateBy: 'ढिला', next2: 'अर्को बिसौनी', comfort: 'आराम', damage: 'क्षति', pax: 'यात्रु', limit: 'सीमा',
      onTime: 'समयमै!', late: 'ढिला', missed: 'बिसौनी छुट्यो!', alignBay: 'पहेँलो बे भित्र रोक्नुहोस् (बायाँ लेन)', arrived: 'अन्तिम बिसौनी! सबै झर्नुस्!',
      hitRail: 'रेलिङमा ठोक्कियो!', crash: 'ठोक्कियो!', fine: 'तीव्र गति जरिवाना', hornOk: 'घुम्तीअघि हर्न',
      doorHint: 'E / ढोका थिच्नुहोस्', bayHint: 'अगाडि बस बिसौनी: बिस्तारै',
      camChase: 'पछाडिको क्यामेरा', camCab: 'चालकको सिट', camCine: 'सिनेमा',
      resTitle: 'यात्रा सम्पन्न', wrecked: 'बस बिग्रियो', earnings: 'कमाइ', comfortAvg: 'आराम', dmg: 'क्षति', ontime: 'समयमै बिसौनी', hornB: 'हर्न बोनस', fines: 'जरिवाना', score: 'अंक',
      how1: 'नेपालमा बायाँ चलाइन्छ। बायाँ लेनमा रहनुहोस्; उल्टो दिशाका ट्रक र बस दायाँबाट आउँछन्।',
      how2: 'W / ↑ गति, S / ↓ ब्रेक, A D / ← → स्टियरिङ, Space ह्यान्डब्रेक। गियर स्वचालित।',
      how3: 'हरेक बजारमा पहेँलो बे भित्र रोकेर E (ढोका) थिच्नुहोस्। यात्रु झर्छन्, चढ्छन्, भाडा तिर्छन्।',
      how4: 'बिस्तारै चलाए आराम बढ्छ। कडा ब्रेक, छिटो घुम्ती र रेलिङमा ठोक्किँदा यात्रु दुःखी र बस बिग्रिन्छ।',
      how5: 'हर्न चिन्ह भएको अन्धा घुम्तीअघि H थिचेर बोनस पाउनुहोस्। गाउँमा ४० कि.मि./घण्टा सीमा।',
      how6: 'C ले क्यामेरा बदल्छ। P वा Esc ले रोक्छ।',
      noGL: 'यो खेललाई WebGL 2 चाहिन्छ, जुन तपाईंको ब्राउजरमा चलेन।', wheel: 'स्टियर', door: 'ढोका', horn: 'हर्न', cam: 'क्यामेरा'
    }
  };
  BY.lang = 'en';
  BY.t = (k) => (S[BY.lang] && S[BY.lang][k]) || S.en[k] || k;
  BY.applyLang = function () {
    document.documentElement.lang = BY.lang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = BY.t(el.dataset.t); });
    document.body.classList.toggle('ne', BY.lang === 'ne');
  };
})();
