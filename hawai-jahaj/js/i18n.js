// Hawai Jahaj: English + Nepali strings and the saved profile. HJ.t('key') returns the current language.
(function () {
  const HJ = (window.HJ = window.HJ || {});
  HJ.STR = {
    loading: ['Fuelling up at Tribhuvan…', 'त्रिभुवनमा इन्धन भर्दै…'],
    tag: ['Fly the real map of Nepal. Take off, cross the Himalaya, land on the hardest runways in the world.', 'नेपालको साँचो नक्सामाथि उड। उडान भर, हिमाल पार गर, संसारकै कठिन धावनमार्गमा ओर्ल।'],
    free: ['Free flight', 'स्वतन्त्र उडान'], freeSub: ['Any airport to any airport', 'जुनसुकै विमानस्थलबाट जुनसुकैमा'],
    from: ['From', 'बाट'], to: ['To', 'सम्म'], aircraft: ['Aircraft', 'विमान'],
    atr: ['Himal Air 72', 'हिमाल एयर ७२'], otter: ['Twin Otter', 'ट्विन अटर'],
    fly: ['Fly', 'उड'], locked: ['Land the mission before to unlock', 'अघिल्लो मिसन पूरा गर'], best: ['Best', 'उत्कृष्ट'],
    howTitle: ['How to fly', 'कसरी उड्ने'],
    how1: ['Throttle up (Shift or +), roll down the runway. When the speed tape turns green, pull back (S / ↓) to lift off.', 'थ्रोटल बढाऊ (Shift वा +)। गति हरियो भएपछि पछाडि तान (S / ↓), विमान उड्छ।'],
    how2: ['Roll with A / D or ← → to bank and turn. Q / E for rudder. W / ↑ pushes the nose down.', 'A / D वा ← → ले ढल्काएर मोड। Q / E रडर। W / ↑ ले नाक तल।'],
    how3: ['Follow the pink marker on the heading tape to your waypoint, then fly down through the blue hoops to the runway. Beside it, two red and two white lights mean you are on the right slope.', 'दिशा पट्टीको गुलाबी चिन्ह पछ्याऊ, अनि नीला घेराहरू हुँदै धावनमार्गमा झर। छेउमा दुई रातो र दुई सेतो बत्ती देखिए ढलान ठीक छ।'],
    how4: ['Landing: gear down (G), flaps (F), slow but above stall, sink gently. B or Space brakes.', 'अवतरण: पाङ्ग्रा (G), फ्ल्याप (F), बिस्तारै तर स्टल नहुने गरी, नरम ओर्ल। ब्रेक B वा Space।'],
    how5: ['C changes camera, drag to look around, M opens the map, P pauses. On a phone: throttle slider left, stick right.', 'C क्यामेरा, तानेर वरिपरि हेर, M नक्सा, P रोक। फोनमा: बायाँ थ्रोटल, दायाँ स्टिक।'],
    ok: ['Got it', 'बुझेँ'],
    m1: ['Valley to the lakes', 'उपत्यकादेखि तालसम्म'], m1s: ['Kathmandu → Pokhara, the classic hop', 'काठमाडौँ → पोखरा, चिरपरिचित उडान'],
    m2: ['The deepest gorge', 'सबैभन्दा गहिरो खोंच'], m2s: ['Pokhara → Jomsom up the Kali Gandaki', 'पोखरा → जोमसोम, कालीगण्डकी हुँदै'],
    m3: ['Gateway to Everest', 'सगरमाथाको ढोका'], m3s: ['Kathmandu → Lukla, 530 m of runway', 'काठमाडौँ → लुक्ला, ५३० मिटरको धावनमार्ग'],
    m4: ['Mountain flight', 'माउन्टेन फ्लाइट'], m4s: ['Kathmandu → Everest view → Kathmandu', 'काठमाडौँ → सगरमाथा दृश्य → काठमाडौँ'],
    m5: ['East to the capital', 'पूर्वबाट राजधानी'], m5s: ['Biratnagar → Kathmandu over the Mahabharat', 'विराटनगर → काठमाडौँ, महाभारत पार'],
    spd: ['KM/H', 'कि.मि./घ'], alt: ['ALT M', 'उचाइ मि'], vs: ['V/S M/S', 'ठाडो मि/से'], agl: ['AGL', 'भुइँबाट'],
    thr: ['THR', 'थ्रोटल'], flaps: ['FLAPS', 'फ्ल्याप'], gear: ['GEAR', 'पाङ्ग्रा'], brk: ['BRK', 'ब्रेक'], cam: ['CAM', 'क्यामेरा'], map: ['MAP', 'नक्सा'],
    down: ['DOWN', 'तल'], up: ['UP', 'माथि'], fixed: ['FIXED', 'स्थिर'],
    stall: ['STALL', 'स्टल'], pullUp: ['TERRAIN · PULL UP', 'जमिन · माथि तान'], gearWarn: ['GEAR UP', 'पाङ्ग्रा माथि छ'],
    km: ['km', 'कि.मि.'],
    paused: ['Paused', 'रोकिएको'], resume: ['Resume', 'जारी राख'], restart: ['Restart', 'फेरि सुरु'], menu: ['Menu', 'मेनु'],
    landed: ['Landed', 'अवतरण सफल'], crashed: ['Crashed', 'दुर्घटना'], wrong: ['Wrong airport', 'गलत विमानस्थल'], missed: ['Waypoint missed', 'बिन्दु छुट्यो'],
    butter: ['Butter landing', 'मक्खन जस्तो अवतरण'], firm: ['Firm landing', 'ठिक्कको अवतरण'], hard: ['Hard landing', 'कडा अवतरण'],
    terrain: ['Flew into the terrain.', 'जमिनमा ठोक्कियो।'], gearW: ['Landed with the gear up.', 'पाङ्ग्रा नखोली ओर्लियो।'], hardW: ['Touched down far too hard.', 'धेरै कडा ठोक्कियो।'],
    attitude: ['Wings or nose were not level at touchdown.', 'छुँदा पखेटा वा नाक सिधा थिएन।'], overrun: ['Ran off the runway.', 'धावनमार्गबाट बाहिर गयो।'],
    time: ['Time', 'समय'], score: ['Score', 'अङ्क'], sink: ['Sink', 'झराइ'], share: ['Share', 'सेयर'], copied: ['Copied!', 'कपी भयो!'], again: ['Fly again', 'फेरि उड'],
    nextM: ['Next mission', 'अर्को मिसन'],
    liftoff: ['Positive climb. Gear up!', 'उचाइ बढ्दै। पाङ्ग्रा माथि!'], wpok: ['Waypoint passed', 'बिन्दु पार'],
    toRunway: ['Follow the rings to the runway', 'घेरा पछ्याउँदै धावनमार्गतिर'], fixedGear: ['The Twin Otter has fixed gear', 'ट्विन अटरको पाङ्ग्रा स्थिर हुन्छ'],
    camN: [['Chase cam', 'Cockpit', 'Orbit', 'Fly-by'], ['पछाडिबाट', 'ककपिट', 'घुम्ती', 'छेउबाट']],
    nogl: ['Your browser could not start 3D (WebGL). Try another browser or turn on hardware acceleration.', 'तपाईंको ब्राउजरमा 3D (WebGL) चलेन। अर्को ब्राउजर प्रयोग गर्नुहोस्।'],
    noload: ['The map could not be loaded. Check your connection and try again.', 'नक्सा लोड हुन सकेन। इन्टरनेट जाँचेर फेरि प्रयास गर।'],
    tod: ['Light', 'समय'], quality: ['Graphics', 'ग्राफिक्स'], q0: ['Auto', 'स्वतः'], q1: ['Low', 'न्यून'], q2: ['Medium', 'मध्यम'], q3: ['High', 'उच्च'], q4: ['Ultra', 'अति उच्च'],
    t_morning: ['Morning', 'बिहान'], t_noon: ['Midday', 'मध्याह्न'], t_sunset: ['Sunset', 'साँझ'], t_dawn: ['Dawn', 'झिसमिसे'], t_monsoon: ['Monsoon', 'बर्खा'],
    credit: ['Map data', 'नक्सा स्रोत'],
    back: ['Back', 'फर्क'], edge: ['Edge of the map, turning back', 'नक्साको किनार, फर्किँदै']
  };
  const KEY = 'hawai-jahaj-v1';
  let D = {};
  try { D = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { D = {}; }
  let hub = null; try { hub = localStorage.getItem('khel.lang'); } catch (e) { /* storage blocked */ }
  D = Object.assign({ lang: hub === 'ne' || hub === 'en' ? hub : (navigator.language || '').startsWith('ne') ? 'ne' : 'en', muted: false, stars: {}, best: {}, sel: 0, seenHow: false, free: { from: 'KTM', to: 'PKR', plane: 'atr' } }, D);
  HJ.D = D;
  HJ.save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* private mode */ } };
  HJ.t = (k) => { const s = HJ.STR[k]; if (!s) return k; return D.lang === 'ne' ? s[1] : s[0]; };
  const NE = '०१२३४५६७८९';
  HJ.num = (n) => (D.lang === 'ne' ? String(n).replace(/[0-9]/g, (d) => NE[d]) : String(n));
  HJ.applyLang = () => {
    document.documentElement.lang = D.lang;
    document.body.classList.toggle('ne', D.lang === 'ne');
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = HJ.t(el.dataset.t); });
  };
})();
