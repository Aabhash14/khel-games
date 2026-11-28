// Nepal geography shared by Hawai Jahaj and Bus Yatra.
// Real coordinates (lon, lat in degrees, elevations in metres) for the border, peaks,
// airports, cities, lakes, rivers and highways, plus a terrain height function.
// World units: 1 unit = 1 km. +x = east, -z = north, origin at 84.1E 28.2N.
(function () {
  const LON0 = 84.1, LAT0 = 28.2, KX = 98.2, KZ = 110.9;
  const project = (lon, lat) => ({ x: (lon - LON0) * KX, z: -(lat - LAT0) * KZ });
  const unproject = (x, z) => ({ lon: x / KX + LON0, lat: -z / KZ + LAT0 });

  // Border, west to east. SOUTH runs along the Terai (India), NORTH along Tibet.
  const SOUTH = [[80.06, 28.84], [80.3, 28.66], [80.6, 28.65], [81.0, 28.4], [81.3, 28.16], [81.6, 28.02], [81.9, 27.9],
    [82.2, 27.75], [82.5, 27.67], [82.8, 27.5], [83.2, 27.45], [83.4, 27.47], [83.85, 27.35], [84.1, 27.5], [84.25, 27.43],
    [84.6, 27.35], [84.75, 27.05], [85.2, 26.82], [85.6, 26.85], [85.9, 26.6], [86.4, 26.58], [86.8, 26.45], [87.2, 26.37],
    [87.5, 26.41], [87.95, 26.38], [88.1, 26.37]];
  const NORTH = [[80.06, 28.95], [80.25, 29.3], [80.4, 29.75], [80.6, 29.97], [80.85, 30.2], [81.05, 30.22], [81.25, 30.42],
    [81.55, 30.38], [81.95, 30.22], [82.15, 30.07], [82.5, 29.88], [82.75, 29.72], [83.0, 29.55], [83.3, 29.35], [83.55, 29.2],
    [83.75, 29.25], [83.95, 29.33], [84.15, 29.25], [84.3, 29.0], [84.5, 28.8], [84.85, 28.6], [85.1, 28.45], [85.25, 28.3],
    [85.6, 28.25], [85.8, 28.15], [85.97, 27.95], [86.2, 28.07], [86.45, 28.1], [86.6, 28.1], [86.93, 27.99], [87.15, 27.85],
    [87.5, 27.92], [87.85, 27.95], [88.15, 27.88]];
  const EAST = [[88.15, 27.88], [88.15, 27.6], [88.05, 27.3], [88.0, 26.9], [88.15, 26.6], [88.1, 26.37]];
  // Closed ring (counter-clockwise on the map): south W->E, east N->S reversed, north E->W.
  const RING = SOUTH.concat(EAST.slice().reverse().slice(1, -1), NORTH.slice().reverse());

  function lerpLine(line, lon) {
    if (lon <= line[0][0]) return line[0][1];
    for (let i = 1; i < line.length; i++) {
      if (lon <= line[i][0]) { const a = line[i - 1], b = line[i], t = (lon - a[0]) / (b[0] - a[0] || 1); return a[1] + (b[1] - a[1]) * t; }
    }
    return line[line.length - 1][1];
  }
  function inside(lon, lat) {
    let c = false;
    for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) {
      const [xi, yi] = RING[i], [xj, yj] = RING[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // name, lon, lat, metres
  const PEAKS = [
    ['Sagarmatha (Everest)', 'सगरमाथा', 86.925, 27.988, 8849], ['Kangchenjunga', 'कञ्चनजङ्घा', 88.147, 27.703, 8586],
    ['Lhotse', 'ल्होत्से', 86.933, 27.962, 8516], ['Makalu', 'मकालु', 87.089, 27.890, 8485], ['Cho Oyu', 'चो ओयु', 86.661, 28.094, 8188],
    ['Dhaulagiri', 'धौलागिरि', 83.488, 28.697, 8167], ['Manaslu', 'मनास्लु', 84.560, 28.550, 8163], ['Annapurna I', 'अन्नपूर्ण', 83.820, 28.596, 8091],
    ['Machhapuchhre', 'माछापुच्छ्रे', 83.949, 28.495, 6993], ['Annapurna II', 'अन्नपूर्ण २', 84.122, 28.536, 7937],
    ['Langtang Lirung', 'लाङटाङ लिरुङ', 85.517, 28.255, 7227], ['Gauri Shankar', 'गौरीशङ्कर', 86.336, 27.953, 7134],
    ['Ama Dablam', 'अमा डब्लम', 86.861, 27.861, 6812], ['Ganesh Himal', 'गणेश हिमाल', 85.064, 28.391, 7422],
    ['Api', 'आपी', 80.920, 30.007, 7132], ['Saipal', 'साइपाल', 81.493, 29.887, 7031], ['Kanjiroba', 'कान्जिरोबा', 82.643, 29.392, 6883],
    ['Himalchuli', 'हिमालचुली', 84.640, 28.435, 7893], ['Jugal', 'जुगल', 85.765, 28.170, 6962], ['Nilgiri', 'नीलगिरि', 83.700, 28.680, 7061]
  ];
  // code, name, nepali, lon, lat, metres, runway heading (deg from north), runway length km
  const AIRPORTS = [
    ['KTM', 'Kathmandu', 'काठमाडौँ', 85.3591, 27.6966, 1338, 20, 3.05],
    ['PKR', 'Pokhara', 'पोखरा', 84.0133, 28.1858, 820, 120, 2.5],
    ['BWA', 'Bhairahawa', 'भैरहवा', 83.4163, 27.5057, 105, 100, 3.0],
    ['BIR', 'Biratnagar', 'विराटनगर', 87.2640, 26.4815, 72, 90, 1.5],
    ['KEP', 'Nepalgunj', 'नेपालगञ्ज', 81.6670, 28.1036, 165, 80, 1.5],
    ['DHI', 'Dhangadhi', 'धनगढी', 80.5819, 28.7533, 210, 90, 1.2],
    ['LUA', 'Lukla', 'लुक्ला', 86.7298, 27.6869, 2860, 60, 0.53],
    ['JMO', 'Jomsom', 'जोमसोम', 83.7230, 28.7804, 2736, 60, 0.74],
    ['SIF', 'Simara', 'सिमरा', 84.9801, 27.1646, 137, 90, 1.2],
    ['BHR', 'Bharatpur', 'भरतपुर', 84.4294, 27.6781, 182, 100, 1.2],
    ['JKR', 'Janakpur', 'जनकपुर', 85.9224, 26.7088, 78, 90, 1.0],
    ['BDP', 'Bhadrapur', 'भद्रपुर', 88.0796, 26.5708, 91, 90, 1.2],
    ['SKH', 'Surkhet', 'सुर्खेत', 81.636, 28.586, 720, 50, 1.0],
    ['TMI', 'Tumlingtar', 'तुम्लिङटार', 87.193, 27.315, 410, 20, 1.2]
  ];
  // name, nepali, lon, lat, size (1 = big city)
  const CITIES = [
    ['Kathmandu', 'काठमाडौँ', 85.324, 27.717, 1], ['Lalitpur', 'ललितपुर', 85.318, 27.666, 2], ['Bhaktapur', 'भक्तपुर', 85.428, 27.671, 2],
    ['Pokhara', 'पोखरा', 83.986, 28.210, 1], ['Biratnagar', 'विराटनगर', 87.272, 26.452, 1], ['Birgunj', 'वीरगञ्ज', 84.877, 27.012, 1],
    ['Bharatpur', 'भरतपुर', 84.433, 27.683, 1], ['Butwal', 'बुटवल', 83.465, 27.700, 2], ['Dharan', 'धरान', 87.284, 26.813, 2],
    ['Hetauda', 'हेटौँडा', 85.032, 27.429, 2], ['Janakpur', 'जनकपुर', 85.926, 26.729, 2], ['Nepalgunj', 'नेपालगञ्ज', 81.617, 28.050, 2],
    ['Dhangadhi', 'धनगढी', 80.596, 28.700, 2], ['Itahari', 'इटहरी', 87.274, 26.665, 2], ['Mahendranagar', 'महेन्द्रनगर', 80.181, 28.964, 3],
    ['Birendranagar', 'वीरेन्द्रनगर', 81.633, 28.602, 3], ['Tansen', 'तानसेन', 83.544, 27.867, 3], ['Gorkha', 'गोरखा', 84.629, 28.000, 3],
    ['Damauli', 'दमौली', 84.267, 27.983, 3], ['Mugling', 'मुग्लिन', 84.560, 27.855, 3], ['Jomsom', 'जोमसोम', 83.723, 28.780, 3],
    ['Namche Bazaar', 'नाम्चे बजार', 86.714, 27.805, 3], ['Ilam', 'इलाम', 87.927, 26.910, 3], ['Lumbini', 'लुम्बिनी', 83.276, 27.469, 3],
    ['Bhairahawa', 'भैरहवा', 83.451, 27.505, 2], ['Dhulikhel', 'धुलिखेल', 85.555, 27.622, 3], ['Simikot', 'सिमिकोट', 81.819, 29.970, 3],
    ['Jumla', 'जुम्ला', 82.183, 29.274, 3], ['Lukla', 'लुक्ला', 86.730, 27.687, 3], ['Bandipur', 'बन्दीपुर', 84.408, 27.938, 3]
  ];
  // name, nepali, lon, lat, radius km
  const LAKES = [['Phewa Tal', 'फेवा ताल', 83.945, 28.212, 1.6], ['Begnas Tal', 'बेगनास ताल', 84.093, 28.175, 1.0],
    ['Rara Tal', 'रारा ताल', 82.088, 29.527, 2.2], ['Tilicho', 'तिलिचो', 83.866, 28.685, 1.6], ['Gokyo', 'गोक्यो', 86.684, 27.955, 0.8]];
  // Rough courses, upstream to downstream.
  const RIVERS = [
    ['Karnali', 'कर्णाली', [[81.3, 30.15], [81.55, 29.75], [81.75, 29.35], [81.55, 29.0], [81.35, 28.75], [81.28, 28.45], [81.18, 28.2]]],
    ['Kali Gandaki', 'कालीगण्डकी', [[83.95, 29.25], [83.72, 28.8], [83.62, 28.5], [83.6, 28.2], [83.75, 27.95], [84.1, 27.8], [84.43, 27.7], [84.3, 27.4], [84.1, 27.35]]],
    ['Trishuli', 'त्रिशूली', [[85.35, 28.3], [85.2, 28.0], [85.0, 27.85], [84.83, 27.82], [84.56, 27.855], [84.43, 27.7]]],
    ['Marsyangdi', 'मर्स्याङ्दी', [[84.3, 28.65], [84.4, 28.3], [84.42, 27.97], [84.56, 27.855]]],
    ['Seti', 'सेती', [[83.95, 28.5], [83.99, 28.21], [84.15, 28.0], [84.27, 27.97], [84.42, 27.95]]],
    ['Sapta Koshi', 'सप्तकोशी', [[86.6, 27.8], [86.8, 27.3], [87.15, 27.0], [87.17, 26.8], [87.0, 26.37]]],
    ['Bagmati', 'बागमती', [[85.42, 27.8], [85.33, 27.7], [85.27, 27.55], [85.4, 27.2], [85.5, 26.85]]]
  ];
  // Highways as waypoint lists [name, nepali, lon, lat] (stops in order).
  const ROUTES = {
    prithvi: ['Prithvi Highway', 'पृथ्वी राजमार्ग', [['Kalanki, Kathmandu', 'कलङ्की', 85.281, 27.694], ['Thankot', 'थानकोट', 85.206, 27.689], ['Naubise', 'नौबिसे', 85.100, 27.720], ['Galchhi', 'गल्छी', 84.930, 27.787], ['Malekhu', 'मलेखु', 84.833, 27.817], ['Benighat', 'बेनीघाट', 84.770, 27.825], ['Mugling', 'मुग्लिन', 84.560, 27.855], ['Abukhaireni', 'आँबुखैरेनी', 84.450, 27.900], ['Dumre', 'डुम्रे', 84.417, 27.967], ['Damauli', 'दमौली', 84.267, 27.983], ['Khairenitar', 'खैरेनीटार', 84.100, 28.030], ['Pokhara Bus Park', 'पोखरा बसपार्क', 83.986, 28.210]]],
    siddhartha: ['Siddhartha Highway', 'सिद्धार्थ राजमार्ग', [['Pokhara', 'पोखरा', 83.986, 28.210], ['Naudanda', 'नौडाँडा', 83.860, 28.150], ['Syangja', 'स्याङ्जा', 83.870, 28.090], ['Waling', 'वालिङ', 83.770, 27.985], ['Galyang', 'गल्याङ', 83.660, 27.930], ['Tansen', 'तानसेन', 83.544, 27.867], ['Dobhan', 'दोभान', 83.520, 27.800], ['Butwal', 'बुटवल', 83.465, 27.700]]],
    mahendra: ['East-West Highway', 'महेन्द्र राजमार्ग', [['Narayangadh', 'नारायणगढ', 84.431, 27.687], ['Danda', 'डण्डा', 84.120, 27.625], ['Daunne', 'दाउन्ने', 83.950, 27.590], ['Bardaghat', 'बर्दघाट', 83.830, 27.545], ['Sunwal', 'सुनवल', 83.650, 27.610], ['Butwal', 'बुटवल', 83.465, 27.700]]]
  };

  // ---------- terrain ----------
  function hash(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function vnoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
  function ridged(x, y, oct) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += a * (1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)); f *= 2.1; a *= 0.5; } return s; }
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  const PK = PEAKS.map((p) => { const q = project(p[2], p[3]); return { x: q.x, z: q.z, h: p[4] }; });
  const BASINS = [[85.33, 27.70, 1340, 14], [83.98, 28.20, 820, 9], [81.64, 28.59, 720, 8], [84.43, 27.68, 180, 0]]
    .map((b) => { const q = project(b[0], b[1]); return { x: q.x, z: q.z, h: b[2], r: b[3] }; });
  const LK = LAKES.map((l) => { const q = project(l[2], l[3]); return { x: q.x, z: q.z, r: l[4] }; });

  // Height in metres at world (x, z) km. detail: 0..1 adds fine noise (costlier).
  function heightAt(x, z, detail) {
    const { lon, lat } = unproject(x, z);
    const s = lerpLine(SOUTH, lon), n = lerpLine(NORTH, lon);
    const t = (lat - s) / Math.max(0.3, n - s); // 0 at India border, 1 at Tibet border
    const nx = x * 0.035, nz = z * 0.035;
    const hill = fbm(nx, nz, 4), rid = ridged(nx * 1.6, nz * 1.6, 4);
    let h;
    if (t < 0) h = 70 + 30 * hill;                                   // Indo-Gangetic plain
    else {
      const terai = 90 + 60 * hill;
      const chure = 100 + 1050 * rid * smooth(0.12, 0.2, t) * (1 - smooth(0.24, 0.3, t));
      const dun = 200 + 200 * hill;
      const mahab = 600 + 1800 * rid * smooth(0.27, 0.36, t);
      const mid = 700 + 1900 * rid + 600 * hill;
      const high = 3000 + 3500 * rid * rid + 1500 * hill;
      const tib = 4500 + 900 * rid;
      h = terai;
      h = Math.max(h, chure);
      if (t > 0.26) h = Math.max(dun, h * (1 - smooth(0.24, 0.3, t)) + dun * smooth(0.24, 0.3, t));
      if (t > 0.27) h = h + (mahab - h) * smooth(0.28, 0.38, t);
      if (t > 0.4) h = h + (mid - h) * smooth(0.4, 0.5, t);
      if (t > 0.66) h = h + (high - h) * smooth(0.66, 0.85, t);
      if (t > 1.0) h = h + (tib - h) * smooth(1.0, 1.25, t);
    }
    // real peaks
    for (let i = 0; i < PK.length; i++) {
      const p = PK[i], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
      if (d2 < 400) { const k = Math.exp(-d2 / (p.h > 8000 ? 30 : 18)); h = h + (p.h - h) * k * (0.82 + 0.18 * rid); }
    }
    // valleys
    for (let i = 0; i < BASINS.length; i++) {
      const b = BASINS[i]; if (!b.r) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r * 1.8) { const k = 1 - smooth(b.r * 0.6, b.r * 1.8, d); h = h + (b.h + 60 * hill - h) * k; }
    }
    if (detail) h += (fbm(x * 0.6, z * 0.6, 3) - 0.5) * 120 * detail * smooth(0.05, 0.5, t);
    return h;
  }
  function lakeAt(x, z) { for (const l of LK) if (Math.hypot(x - l.x, z - l.z) < l.r) return true; return false; }
  // Colour (r, g, b 0..1) by height and slope-ish noise, for vertex colouring.
  function colourAt(h, x, z) {
    const n = vnoise(x * 0.3, z * 0.3);
    if (h > 5200 - 400 * n) return [0.95, 0.96, 0.99];                       // snow
    if (h > 4200) return [0.55 + 0.1 * n, 0.52, 0.5];                        // rock
    if (h > 3200) return [0.42, 0.45 + 0.05 * n, 0.32];                      // alpine scrub
    if (h > 1600) return [0.2 + 0.05 * n, 0.38 + 0.06 * n, 0.2];             // forest
    if (h > 400) return [0.3 + 0.08 * n, 0.5 + 0.05 * n, 0.24];              // terraced hills
    return [0.52 + 0.1 * n, 0.62 + 0.06 * n, 0.3];                           // Terai fields
  }

  window.NEPAL = { LON0, LAT0, KX, KZ, project, unproject, SOUTH, NORTH, EAST, RING, inside, lerpLine, PEAKS, AIRPORTS, CITIES, LAKES, RIVERS, ROUTES, heightAt, lakeAt, colourAt, vnoise, fbm };
})();
