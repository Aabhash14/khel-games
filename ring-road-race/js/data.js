// Ring Road Race data: circuits, vehicles, strings (English and Nepali).
(function () {
  const RR = window.RR = window.RR || {};

  // ---------- circuits ----------
  // Ring Road points are the real junctions (lat, lon); the shape is true, the size is about 1:14.
  const KTM = [
    ['Kalanki', 'कलंकी', 27.6935, 85.2816], ['Balkhu', 'बल्खु', 27.6849, 85.2985], ['Ekantakuna', 'एकान्तकुना', 27.6668, 85.3085],
    ['Satdobato', 'सातदोबाटो', 27.6587, 85.3247], ['Gwarko', 'ग्वार्को', 27.6668, 85.3325], ['Balkumari', 'बालकुमारी', 27.6727, 85.3405],
    ['Koteshwor', 'कोटेश्वर', 27.6788, 85.3496], ['Tinkune', 'तीनकुने', 27.6868, 85.349], ['Sinamangal', 'सिनामंगल', 27.6975, 85.3548],
    ['Gaushala', 'गौशाला', 27.7075, 85.3437], ['Chabahil', 'चाबहिल', 27.7175, 85.3466], ['Sukedhara', 'सुकेधारा', 27.7273, 85.3455],
    ['Maharajgunj', 'महाराजगञ्ज', 27.74, 85.337], ['Basundhara', 'बसुन्धरा', 27.7422, 85.326], ['Gongabu', 'गोंगबु', 27.7349, 85.3088],
    ['Balaju', 'बालाजु', 27.727, 85.303], ['Swayambhu', 'स्वयम्भू', 27.716, 85.2836], ['Sitapaila', 'सितापाइला', 27.7077, 85.2826]
  ];
  const ktm = KTM.map((p, i) => ({ en: p[0], ne: p[1], x: (p[3] - 85.318) * 98500, z: -(p[2] - 27.7) * 110900, y: 6 + 3.5 * Math.sin(i * 0.9) + 2 * Math.sin(i * 2.1) }));
  const pt = (en, ne, x, z, y) => ({ en, ne, x, z, y });

  // cuts: hidden shortcuts. They leave the road at sample a and rejoin at b (a sample is about 3 m), turning off by th radians;
  // hl shapes the bend, pace is the share of top speed a vehicle that hates rough ground can keep up there, turn the speed the computer turns in at
  RR.TRACKS = [
    { id: 'ring', len: 1950, laps: 1, pts: ktm, half: 7, mu: 22, theme: 'city', cuts: [{ a: 204, b: 268, th: 0.42, hl: 0.25, pace: 1.12, turn: 26 }, { a: 345, b: 426, th: 0.35, hl: 0.25, pace: 1, turn: 28 }] },
    { id: 'lake', len: 1750, laps: 1, half: 6.5, mu: 21, theme: 'lake', cuts: [{ a: 44, b: 136, th: 0.6, hl: 0.25, pace: 0.95, turn: 24, bridge: true }, { a: 276, b: 384, th: 0.6, hl: 0.25, pace: 0.96, turn: 25 }], pts: [
      pt('Damside', 'ड्यामसाइड', 265, 95, 5), pt('Lakeside', 'लेकसाइड', 245, -25, 5), pt('Barahi Chowk', 'बाराही चोक', 180, -95, 6),
      pt('Hallan Chowk', 'हल्लनचोक', 95, -100, 7), pt('Khahare', 'खहरे', 25, -145, 6), pt('Sedi', 'सेदी', -80, -180, 9),
      pt('Pame', 'पामे', -235, -160, 5), pt('', '', -300, -85, 5), pt('', '', -215, -20, 11), pt('Raniban', 'रानीवन', -105, -40, 16),
      pt('', '', -15, 25, 19), pt('Chisapani', 'चिसापानी', 75, 40, 14), pt('', '', 150, 125, 9), pt('Chhorepatan', 'छोरेपाटन', 225, 150, 6)] },
    { id: 'mustang', len: 1800, laps: 1, half: 6.5, mu: 18, theme: 'desert', cuts: [{ a: 153, b: 225, th: 0.35, hl: 0.25, pace: 0.82, turn: 28 }, { a: 360, b: 456, th: 0.5, hl: 0.25, pace: 0.8, turn: 28 }], pts: [
      pt('Jomsom', 'जोमसोम', 0, 205, 5), pt('', '', 125, 195, 7), pt('Ekle Bhatti', 'एक्ले भट्टी', 235, 115, 9), pt('Kagbeni', 'कागबेनी', 245, -20, 13),
      pt('', '', 150, -60, 21), pt('Khingar', 'खिंगार', 175, -150, 30), pt('Jharkot', 'झारकोट', 60, -195, 38), pt('Muktinath', 'मुक्तिनाथ', -65, -205, 43),
      pt('', '', -140, -125, 39), pt('', '', -55, -45, 29), pt('Lubra', 'लुब्रा', -140, 20, 21), pt('', '', -235, 90, 12), pt('Syang', 'स्याङ', -140, 195, 6)] }
  ];

  // ---------- vehicles ----------
  // top m/s, acc m/s², turn = how quickly it answers the wheel, grip multiplier, off = how little rough ground hurts (0..1), nit = nitro charge rate,
  // hit = centres (along z) and rad = radius of the collision circles, mass, cam = chase distance and height
  RR.CARS = [
    { id: 'tempo', top: 36.5, acc: 11, turn: 1, grip: 1.02, off: 0.45, nit: 1.2, color: 0, hit: [-0.95, 0.85], rad: 0.85, mass: 1, cam: [6, 2.5] },
    { id: 'bus', top: 38, acc: 9.5, turn: 0.78, grip: 0.98, off: 0.75, nit: 0.9, color: 0, hit: [-2.8, -0.95, 0.95, 2.85], rad: 1.2, mass: 3.2, cam: [10.6, 4.2] },
    { id: 'rickshaw', top: 35.5, acc: 13, turn: 1.1, grip: 1.05, off: 0.25, nit: 1.5, color: 2, hit: [-0.6, 0.75], rad: 0.7, mass: 0.5, cam: [5.3, 2.35] },
    { id: 'bike', top: 37, acc: 12, turn: 1.15, grip: 1, off: 1, nit: 1.3, color: 3, hit: [-0.6, 0.6], rad: 0.5, mass: 0.45, cam: [4.9, 2.2] }
  ];
  RR.COLORS = ['#17963f', '#c3131d', '#1f5f9e', '#f0a500', '#6a3f8f', '#12a594'];
  RR.RIVALS = [['Sujal', 'सुजल'], ['Asmita', 'अस्मिता'], ['Bibek', 'विवेक'], ['Prakriti', 'प्रकृति'], ['Kanchha', 'कान्छा']];

  // ---------- strings ----------
  const S = {
    en: {
      title: 'Ring Road Race', tag: 'Bandh today. The roads are empty. Six rides, one lap.', loading: 'Closing the road…',
      ring: 'Ring Road', ringS: 'Kathmandu · dusk · tarmac', lake: 'Phewa Loop', lakeS: 'Pokhara · morning · tarmac', mustang: 'Mustang', mustangS: 'Jomsom to Muktinath · gravel',
      tempo: 'Safa Tempo', tempoS: 'Three wheels, electric. Good at everything.', bus: 'Sajha Bus', busS: 'Fastest on the straight. Shoves everyone aside.',
      rickshaw: 'Rickshaw', rickshawS: 'Quick off the line. Nitro fills fast, but it is light.',
      bike: 'Dirt Bike', bikeS: 'Leans hard, loves gravel. A nudge sends it flying.',
      top: 'Speed', acc: 'Launch', grip: 'Grip', off: 'Rough', race: 'Race', easy: 'Easy', mid: 'Normal', hard: 'Hard', best: 'Best', notRaced: 'Not raced yet',
      circuit: 'Circuit', vehicle: 'Vehicle', rivals: 'Rivals', colour: 'Colour', khel: 'Khel home', language: 'Change language', sound: 'Sound', prevCar: 'Previous vehicle', nextCar: 'Next vehicle', pause: 'Pause',
      lap: 'Distance', pos: 'Position', nitro: 'Nitro', drift: 'Drift', brake: 'Brake', go: 'GO!', final: 'Final lap', draft: 'Slipstream', wrong: 'Wrong way!', cow: 'Mind the cow!', hole: 'Pothole!', cut: 'Hidden shortcut found!',
      fast: 'Fastest lap', launch: 'Perfect launch!', stuck: 'Stuck? Press R', stuckT: 'Stuck? Tap the arrow button',
      paused: 'Paused', resume: 'Resume', restart: 'Restart', menu: 'Menu', again: 'Race again', next: 'Next circuit', share: 'Share', copied: 'Copied',
      r1: 'You won!', r2: 'Second place', r3: 'Third place', r4: 'Finished', you: 'You', record: 'New record', time: 'Time', bestLap: 'Best lap',
      how: 'How to race', ok: 'Got it', h1: 'Steer with A D or ← →. Accelerate with W or ↑, brake with S or ↓.',
      h2: 'Hold Space while turning to drift. Drifting fills your nitro.', h3: 'Sit close behind a rival: the slipstream makes you faster and fills nitro too.',
      h4: 'Shift or N burns nitro. Spend it now, or save it for the last straight?', h5: 'Hit the gas just as the last light goes out for a perfect launch.',
      cam0: 'Near view', cam1: 'Bonnet view', cam2: 'Far view', cam3: 'Drone view',
      h6: 'C changes camera (near, bonnet, far, drone), H horn, R puts you back on the road, Esc pauses.',
      h2T: 'The car accelerates by itself. Hold Drift while turning to slide: drifting fills your nitro.', h4T: 'The Nitro button burns it. Spend it now, or save it for the last straight?', h6T: 'The arrow button puts you back on the road, the camera button changes the view.',
      noGL: 'This game needs WebGL 2, which your browser could not start.', shareT: (p, t, tm) => `I finished ${p}/6 on ${t} in ${tm} in Ring Road Race. Beat me:`
    },
    ne: {
      title: 'रिङरोड रेस', tag: 'आज बन्द छ। बाटो खाली छ। छ गाडी, एक फन्को।', loading: 'बाटो बन्द गर्दै…',
      ring: 'रिङरोड', ringS: 'काठमाडौँ · साँझ · पिच', lake: 'फेवा फन्को', lakeS: 'पोखरा · बिहान · पिच', mustang: 'मुस्ताङ', mustangS: 'जोमसोमदेखि मुक्तिनाथ · ग्राभेल',
      tempo: 'सफा टेम्पो', tempoS: 'तीन पाङ्ग्रा, बिजुलीले चल्ने। सबैमा ठिक्क।', bus: 'साझा बस', busS: 'सिधा बाटोमा सबैभन्दा छिटो। सबैलाई धकेल्छ।',
      rickshaw: 'रिक्सा', rickshawS: 'उठान छिटो, नाइट्रो चाँडै भरिन्छ, तर हलुका छ।',
      bike: 'डर्ट बाइक', bikeS: 'ढल्किएर मोडिन्छ, ग्राभेलमा रमाउँछ। अरूले ठोक्दा उछिट्टिन्छ।',
      top: 'गति', acc: 'उठान', grip: 'पकड', off: 'खस्रो', race: 'रेस सुरु', easy: 'सजिलो', mid: 'ठिक्क', hard: 'गाह्रो', best: 'उत्कृष्ट', notRaced: 'अझै दौडेको छैन',
      circuit: 'बाटो', vehicle: 'गाडी', rivals: 'प्रतिद्वन्द्वी', colour: 'रङ', khel: 'खेल गृहपृष्ठ', language: 'भाषा फेर', sound: 'आवाज', prevCar: 'अघिल्लो गाडी', nextCar: 'अर्को गाडी', pause: 'रोक',
      lap: 'दूरी', pos: 'स्थान', nitro: 'नाइट्रो', drift: 'ड्रिफ्ट', brake: 'ब्रेक', go: 'गुड!', final: 'अन्तिम फन्को', draft: 'पछिल्तिरको हावा', wrong: 'उल्टो बाटो!', cow: 'गाई बचाऊ!', hole: 'खाल्डो!', cut: 'लुकेको छोटो बाटो भेटियो!',
      fast: 'सबैभन्दा छिटो फन्को', launch: 'गजब उठान!', stuck: 'अड्कियो? R थिच', stuckT: 'अड्कियो? तीर बटन थिच',
      paused: 'रोकियो', resume: 'जारी राख', restart: 'फेरि सुरु', menu: 'मेनु', again: 'फेरि दौड', next: 'अर्को बाटो', share: 'सेयर', copied: 'कपी भयो',
      r1: 'तिमीले जित्यौ!', r2: 'दोस्रो स्थान', r3: 'तेस्रो स्थान', r4: 'रेस सकियो', you: 'तिमी', record: 'नयाँ रेकर्ड', time: 'समय', bestLap: 'उत्कृष्ट फन्को',
      how: 'कसरी दौडने', ok: 'बुझेँ', h1: 'A D वा ← → ले मोड। W वा ↑ ले गुडाऊ, S वा ↓ ले ब्रेक।',
      h2: 'मोड्दा Space थिचिराख: ड्रिफ्ट हुन्छ। ड्रिफ्टले नाइट्रो भर्छ।', h3: 'अर्को गाडीको ठीक पछाडि बस: गति बढ्छ, नाइट्रो पनि भरिन्छ।',
      h4: 'Shift वा N ले नाइट्रो चल्छ। अहिले खर्चिने कि अन्तिम सिधा बाटोलाई जोगाउने?', h5: 'अन्तिम बत्ती निभ्ने बित्तिकै गुडाए गजब उठान मिल्छ।',
      cam0: 'नजिकको दृश्य', cam1: 'बोनेट दृश्य', cam2: 'टाढाको दृश्य', cam3: 'ड्रोन दृश्य',
      h6: 'C क्यामेरा (नजिक, बोनेट, टाढा, ड्रोन), H हर्न, R ले बाटोमा फर्काउँछ, Esc ले रोक्छ।',
      h2T: 'गाडी आफैँ गुड्छ। मोड्दा ड्रिफ्ट थिचिराख: ड्रिफ्टले नाइट्रो भर्छ।', h4T: 'नाइट्रो बटनले चलाउँछ। अहिले खर्चिने कि अन्तिम सिधा बाटोलाई जोगाउने?', h6T: 'तीर बटनले बाटोमा फर्काउँछ, क्यामेरा बटनले दृश्य बदल्छ।',
      noGL: 'यो खेललाई WebGL 2 चाहिन्छ, तिम्रो ब्राउजरले चलाउन सकेन।', shareT: (p, t, tm) => `रिङरोड रेसमा ${t} मा ${tm} समयमा ${p}/६ भएँ। मलाई जित:`
    }
  };
  RR.lang = 'en';
  RR.t = (k) => S[RR.lang][k] != null ? S[RR.lang][k] : S.en[k];
  RR.num = (n) => RR.lang === 'ne' ? String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]) : String(n);
  RR.fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return RR.num(m + ':' + (s < 10 ? '0' : '') + s.toFixed(2)); };

  // ---------- circuit geometry ----------
  // Returns even samples with position, unit tangent (tx,tz), signed curvature, a racing line and its speed profile.
  // Lateral offset d is positive to the right of travel: right = (-tz, tx).
  const cache = {};
  RR.buildTrack = function (i) {
    if (cache[i]) return cache[i];
    const D = RR.TRACKS[i], P = D.pts, n = P.length;
    let raw = [];
    for (let a = 0; a < n; a++) {
      const p0 = P[(a + n - 1) % n], p1 = P[a], p2 = P[(a + 1) % n], p3 = P[(a + 2) % n];
      const d1 = Math.sqrt(Math.hypot(p1.x - p0.x, p1.z - p0.z)), d2 = Math.sqrt(Math.hypot(p2.x - p1.x, p2.z - p1.z)), d3 = Math.sqrt(Math.hypot(p3.x - p2.x, p3.z - p2.z));
      for (let k = 0; k < 40; k++) {
        const u = k / 40, u2 = u * u, u3 = u2 * u, o = {};
        for (const c of ['x', 'z', 'y']) { // centripetal Catmull-Rom as Hermite
          const m1 = (p2[c] - p1[c]) + d2 * ((p1[c] - p0[c]) / d1 - (p2[c] - p0[c]) / (d1 + d2)), m2 = (p2[c] - p1[c]) + d2 * ((p3[c] - p2[c]) / d3 - (p3[c] - p1[c]) / (d2 + d3));
          o[c] = (2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[c] + (u3 - u2) * m2;
        }
        raw.push(o);
      }
    }
    const N = Math.round(D.len / 3);
    const resample = (src) => {
      const m = src.length, cum = [0];
      for (let k = 0; k < m; k++) { const a = src[k], b = src[(k + 1) % m]; cum.push(cum[k] + Math.hypot(b.x - a.x, b.z - a.z)); }
      const out = []; let j = 0;
      for (let k = 0; k < N; k++) {
        const t = cum[m] * k / N; while (cum[j + 1] < t) j++;
        const f = (t - cum[j]) / (cum[j + 1] - cum[j] || 1), a = src[j], b = src[(j + 1) % m];
        out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f });
      }
      out.len = cum[m]; return out;
    };
    let q = resample(raw);
    const sc = D.len / q.len; q.forEach((p) => { p.x *= sc; p.z *= sc; });
    const turn = (q, k) => {
      const m = q.length, a = q[(k + m - 2) % m], b = q[k], c = q[(k + 2) % m];
      let w = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z);
      w = Math.atan2(Math.sin(w), Math.cos(w)); return w / ((Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(c.x - b.x, c.z - b.z)) / 2);
    };
    // round off anything tighter than a 30 m radius
    for (let it = 0; it < 400; it++) {
      const bad = q.map((_, k) => Math.abs(turn(q, k)) > 1 / 30); if (!bad.some(Boolean)) break;
      const w = bad.map((_, k) => { for (let o = -7; o <= 7; o++) if (bad[(k + o + N) % N]) return 0.5; return 0; });
      q = q.map((p, k) => { const a = q[(k + N - 1) % N], b = q[(k + 1) % N]; return { x: p.x + w[k] * ((a.x + b.x) / 2 - p.x), z: p.z + w[k] * ((a.z + b.z) / 2 - p.z), y: p.y }; });
      if (it % 20 === 19) q = resample(q);
    }
    for (let it = 0; it < 30; it++) q = q.map((p, k) => ({ x: p.x, z: p.z, y: (q[(k + N - 1) % N].y + 2 * p.y + q[(k + 1) % N].y) / 4 }));
    q = resample(q);
    // start on the straightest stretch
    const cur = q.map((_, k) => Math.abs(turn(q, k))); let bs = 0, bv = 1e9;
    for (let k = 0; k < N; k++) { let s = 0; for (let o = -24; o < 20; o++) s += cur[(k + o + N) % N]; if (s < bv) { bv = s; bs = k; } }
    q = q.map((_, k) => q[(k + bs) % N]);
    const ds = (() => { let s = 0; for (let k = 0; k < N; k++) s += Math.hypot(q[(k + 1) % N].x - q[k].x, q[(k + 1) % N].z - q[k].z); return s / N; })();
    const T = { D, N, ds, len: ds * N, half: D.half, wall: D.half + 2.8, q };
    q.forEach((p, k) => {
      const a = q[(k + N - 1) % N], b = q[(k + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z);
      p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.nx = -p.tz; p.nz = p.tx; p.sl = (b.y - a.y) / l; p.k = turn(q, k);
    });
    // racing line: shortest-bend relaxation from coarse to fine
    const o = new Float32Array(N), lim = D.half - 1.7;
    for (const st of [20, 12, 7, 4, 2]) for (let it = 0; it < 260; it++) for (let k = 0; k < N; k++) {
      const p = q[k], ia = (k + N - st) % N, ib = (k + st) % N, a = q[ia], b = q[ib];
      const mx = (a.x + a.nx * o[ia] + b.x + b.nx * o[ib]) / 2 - p.x, mz = (a.z + a.nz * o[ia] + b.z + b.nz * o[ib]) / 2 - p.z;
      o[k] += 0.6 * (Math.max(-lim, Math.min(lim, mx * p.nx + mz * p.nz)) - o[k]);
    }
    const L = q.map((p, k) => ({ x: p.x + p.nx * o[k], z: p.z + p.nz * o[k] }));
    const v = new Float32Array(N);
    for (let k = 0; k < N; k++) v[k] = Math.min(70, Math.sqrt(D.mu * 0.94 / Math.max(1e-4, (Math.abs(turn(L, k)) + Math.abs(turn(L, (k + 1) % N)) + Math.abs(turn(L, (k + N - 1) % N))) / 3)));
    for (let r = 0; r < 2; r++) for (let k = N - 1; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[(k + 1) % N] ** 2 + 2 * 15 * ds));
    T.line = o; T.v = v;
    T.dist = (x, z) => { let m = 1e9; for (let k = 0; k < N; k += 2) { const d = (q[k].x - x) ** 2 + (q[k].z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
    T.places = P.filter((p) => p.en).map((p) => { let m = 1e9, j = 0; q.forEach((c, k) => { const d = (c.x - p.x * sc) ** 2 + (c.z - p.z * sc) ** 2; if (d < m) { m = d; j = k; } }); return { en: p.en, ne: p.ne, i: j }; });
    T.minR = 1 / Math.max(...q.map((p) => Math.abs(p.k)));
    // locate a point: s along the lap, d across it, surface height; searches near the last known sample
    T.find = function (x, z, hint, out) {
      let best = 1e9, bi = 0; const r = hint < 0 ? N : 9;
      for (let j = hint < 0 ? 0 : -r; j <= (hint < 0 ? N - 1 : r); j++) { const k = ((hint < 0 ? 0 : hint) + j + N) % N, p = q[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = k; } }
      const p = q[bi], dx = x - p.x, dz = z - p.z, f = dx * p.tx + dz * p.tz;
      const g = Math.max(-1, Math.min(1, f / ds)), b = q[(bi + (g < 0 ? N - 1 : 1)) % N], h = Math.abs(g);
      out.cut = null; out.p = p; out.i = bi; out.s = bi * ds + f; out.d = dx * p.nx + dz * p.nz; out.y = p.y + (b.y - p.y) * h; out.sl = p.sl + (b.sl - p.sl) * h;
      return out;
    };

    // ---------- hidden shortcuts ----------
    const CW = 4.6, tmp = {}; T.cuts = (D.cuts || []).map((c, id) => {
      const A = q[c.a], B = q[c.b], ch = Math.hypot(B.x - A.x, B.z - A.z), h = ch * c.hl, side = Math.sign((B.x - A.x) * A.nx + (B.z - A.z) * A.nz), rot = (p, w) => [p.tx * Math.cos(w) - p.tz * Math.sin(w), p.tx * Math.sin(w) + p.tz * Math.cos(w)];
      const u = rot(A, side * c.th), v = rot(B, -side * c.th), P = [[A.x, A.z], [A.x + u[0] * h, A.z + u[1] * h], [B.x - v[0] * h, B.z - v[1] * h], [B.x, B.z]], at = (t) => { const m = 1 - t, w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t]; return { x: w.reduce((s, k, j) => s + k * P[j][0], 0), z: w.reduce((s, k, j) => s + k * P[j][1], 0) }; };
      const raw = Array.from({ length: 401 }, (_, k) => at(k / 400)), cum = [0]; for (let k = 1; k <= 400; k++) cum.push(cum[k - 1] + Math.hypot(raw[k].x - raw[k - 1].x, raw[k].z - raw[k - 1].z));
      const len = cum[400], M = Math.round(len / 2.5), cd = len / M, r = []; for (let k = 0, j = 0; k <= M; k++) { const t = Math.min(len, k * cd); while (j < 399 && cum[j + 1] < t) j++; const f = (t - cum[j]) / (cum[j + 1] - cum[j]); r.push({ x: raw[j].x + (raw[j + 1].x - raw[j].x) * f, z: raw[j].z + (raw[j + 1].z - raw[j].z) * f }); }
      // near the road it lies level with it; in between it climbs or drops evenly
      const ia = (k) => k < M / 2 ? c.a : c.b; r.forEach((p, k) => { let m = 1e9; for (let o = -24; o <= 24; o++) { const i = (ia(k) + o + N) % N, d2 = (q[i].x - p.x) ** 2 + (q[i].z - p.z) ** 2; if (d2 < m) { m = d2; p.mi = i; } } p.dm = Math.sqrt(m); T.find(p.x, p.z, p.mi, tmp); p.ym = tmp.y; p.sm = tmp.s; p.dd = tmp.d; p.pin = p.dm < T.wall + 3; });
      let k0 = r.findIndex((p) => !p.pin), k1 = M; while (r[k1].pin) k1--; r.forEach((p, k) => { const t = Math.max(0, Math.min(1, (k - k0) / (k1 - k0))); p.y = p.pin ? p.ym : r[k0 - 1].ym + (r[k1 + 1].ym - r[k0 - 1].ym) * t; });
      for (let it = 0; it < 40; it++) { const y = r.map((p) => p.y); r.forEach((p, k) => { if (!p.pin && k && k < M) p.y = (y[k - 1] + 2 * y[k] + y[k + 1]) / 4; }); }
      r.forEach((p, k) => { const a = r[Math.max(0, k - 1)], b = r[Math.min(M, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.nx = -p.tz; p.nz = p.tx; p.sl = (b.y - a.y) / l; });
      // progress runs evenly from where it leaves the road to where it rejoins
      let ka = 0, kb = M; while (r[ka].dm < T.half) ka++; while (r[kb].dm < T.half) kb--; const sA = r[ka].sm, sB = r[kb].sm, fA = ka * cd, fB = kb * cd;
      const cut = { id, a: c.a, b: c.b, side, q: r, M, ds: cd, len, half: 3.4, wall: CW, pace: c.pace, turn: c.turn, bridge: !!c.bridge, sA, sB, fA, fB };
      r.forEach((p) => { const near = (o) => { let m = 1e9; for (let g = -24; g <= 24; g++) { const e = q[(p.mi + g + N) % N]; m = Math.min(m, (e.x - p.x - p.nx * o) ** 2 + (e.z - p.z - p.nz * o) ** 2); } return Math.sqrt(m); }; p.el = near(-CW - 0.3); p.er = near(CW + 0.3); });
      cut.dist = (x, z) => { let m = 1e9; for (const p of r) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
      cut.find = (x, z, hint, out) => {
        let best = 1e9, k = 0; for (let j = hint < 0 ? 0 : Math.max(0, hint - 8), e = hint < 0 ? M : Math.min(M, hint + 8); j <= e; j++) { const d = (r[j].x - x) ** 2 + (r[j].z - z) ** 2; if (d < best) { best = d; k = j; } }
        const p = r[k], dx = x - p.x, dz = z - p.z, f = dx * p.tx + dz * p.tz, g = Math.max(-1, Math.min(1, f / cd)), b = r[Math.max(0, Math.min(M, k + (g < 0 ? -1 : 1)))], h = Math.abs(g);
        out.cut = cut; out.p = p; out.k = k; out.f = k * cd + f; out.s = sA + (out.f - fA) * (sB - sA) / (fB - fA); out.i = ((Math.round(out.s / ds) % N) + N) % N; out.d = dx * p.nx + dz * p.nz; out.y = p.y + (b.y - p.y) * h; out.sl = p.sl + (b.sl - p.sl) * h; return out;
      };
      return cut;
    });
    // follow a vehicle of radius rad: on the road, or off it where a shortcut opens
    T.track = function (x, z, out, rad) {
      if (out.cut) { const c = out.cut, hint = out.i; c.find(x, z, out.k, out); const p = out.p; if (p.dm < T.wall + 5) { T.find(x, z, p.mi, tmp); const ad = Math.abs(tmp.d); if (ad < T.wall - rad - 2.1 || (ad < T.wall - rad && (Math.abs(out.d) > CW - rad || out.f < 0 || out.f > c.len))) Object.assign(out, tmp); } return out; }
      T.find(x, z, out.i, out);
      if (Math.abs(out.d) > T.wall - rad - 1.7) for (const c of T.cuts) { if (Math.sign(out.d) !== c.side) continue; c.find(x, z, -1, tmp); if (Math.abs(tmp.d) < CW - rad && tmp.f > 0 && tmp.f < c.len) { Object.assign(out, tmp); break; } }
      return out;
    };
    const road = T.dist; T.cutDist = (x, z) => { let m = 1e9; for (const c of T.cuts) m = Math.min(m, c.dist(x, z)); return m; }; T.dist = (x, z) => Math.min(road(x, z), T.cutDist(x, z) + T.wall - CW); // scenery keeps clear of both
    T.gap = (i, s) => { const p = q[(i + N) % N]; return T.cutDist(p.x + p.nx * s * (T.wall + 0.3), p.z + p.nz * s * (T.wall + 0.3)) < CW; }; // is the roadside wall open here?
    return cache[i] = T;
  };
})();
