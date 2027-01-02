// Ring Road Race worlds: sky, light, terrain, road and scenery for each circuit, all generated.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K; if (!T) return;
  const { fbm, noise, ridge, ss, mat4, canvas } = K;

  // el, az: sun height and bearing in degrees; haze: 1 is clear; air: above 1 reddens the light; amb: brightness of the sky's own light (see sky.js)
  // mist: thickness per metre at the road, height it thins over, strength of the sun and of the sky in it
  const TH = {
    city: { el: 5.5, az: -63, haze: 2.4, air: 2, amb: 0.32, sunI: 4.2, gnd: 0x5d4a3c, fd: 0.00135, cloud: 0.55, exp: 1.0, night: 1, dust: 0xb8a590, mist: [0.014, 12, 2.4, 0.5] }, // dusk
    lake: { el: 8, az: 48, haze: 1.5, air: 1.4, amb: 0.27, sunI: 5, gnd: 0x52663a, fd: 0.00085, cloud: 0.5, exp: 0.95, night: 0, dust: 0xa89878, mist: [0.013, 9, 1.9, 0.5] }, // just after sunrise
    desert: { el: 7, az: -60, haze: 0.9, air: 1.3, amb: 0.25, sunI: 5, gnd: 0x8c6a45, fd: 0.0008, cloud: 0.28, exp: 0.95, night: 0, dust: 0xcdb189, mist: [0.008, 14, 2, 0.5] } // early, clear mountain air
  };
  const LITE = matchMedia('(pointer:coarse)').matches; // phones: fewer background props, cheaper shadows
  let R; // renderer
  RR.worldInit = (r) => { R = r; };

  // ---------- shared textures ----------
  const tex = {};
  function makeTextures() {
    if (tex.done) return; tex.done = 1;
    const r = K.rng(7);
    tex.road = (kind) => tex['r' + kind] || (tex['r' + kind] = canvas(512, 1024, (g, w, h) => {
      const dirt = kind === 'desert';
      g.fillStyle = dirt ? '#a58a68' : '#4b4a4d'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const a = (fbm(x / 60, (y % h) / 60, 3) - 0.5) * (1 - Math.abs(y / h * 2 - 1) ** 8); g.fillStyle = a > 0 ? `rgba(255,240,220,${a * 0.35})` : `rgba(0,0,0,${-a * 0.5})`; g.fillRect(x, y, 8, 8); }
      if (dirt) { K.speckle(g, w, h, 16000, ['#b39a75', '#97805f', '#bda57f', '#8c7556'], 1, 2.5, r); for (const x of [120, 205, 307, 392]) { const q = g.createLinearGradient(x - 34, 0, x + 34, 0); q.addColorStop(0, 'rgba(70,50,30,0)'); q.addColorStop(0.5, 'rgba(70,50,30,.38)'); q.addColorStop(1, 'rgba(70,50,30,0)'); g.fillStyle = q; g.fillRect(x - 34, 0, 68, h); } return; }
      K.speckle(g, w, h, 22000, ['#535256', '#424144', '#59585b', '#464549'], 1, 2, r);
      for (const x of [135, 215, 297, 377]) { const q = g.createLinearGradient(x - 30, 0, x + 30, 0); q.addColorStop(0, 'rgba(10,10,14,0)'); q.addColorStop(0.5, 'rgba(10,10,14,.3)'); q.addColorStop(1, 'rgba(10,10,14,0)'); g.fillStyle = q; g.fillRect(x - 30, 0, 60, h); }
      g.strokeStyle = 'rgba(15,15,18,.55)'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { let x = r() * w, y = 80 + r() * (h - 300); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { x += (r() - 0.5) * 50; y += r() * 24; g.lineTo(x, y); } g.stroke(); }
      const line = (x, w2, c, d) => { g.fillStyle = c; if (d) { g.fillRect(x, 0, w2, 250); g.fillRect(x, 512, w2, 250); } else g.fillRect(x, 0, w2, h); };
      line(14, 8, 'rgba(244,190,50,.88)'); line(490, 8, 'rgba(244,190,50,.88)'); line(252, 8, 'rgba(238,236,228,.85)', true);
      g.globalCompositeOperation = 'destination-out'; g.globalCompositeOperation = 'source-over'; K.speckle(g, w, h, 2200, ['rgba(75,74,77,.7)'], 1, 5, r);
    }));
    // finish of the road (white = rough): tyres polish the wheel tracks, paint and oil are smoother, cracks are dull
    tex.roadR = (kind) => tex['q' + kind] || (tex['q' + kind] = canvas(512, 1024, (g, w, h) => {
      const dirt = kind === 'desert', gr = (v, a = 1) => `rgba(${v},${v},${v},${a})`; g.fillStyle = gr(dirt ? 245 : 205); g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const a = (fbm(x / 45 + 30, y / 45, 3) - 0.5) * (1 - Math.abs(y / h * 2 - 1) ** 8); g.fillStyle = a > 0 ? gr(255, a) : gr(0, -a * (dirt ? 0.5 : 1)); g.fillRect(x, y, 8, 8); }
      for (const x of dirt ? [120, 205, 307, 392] : [135, 215, 297, 377]) { const q = g.createLinearGradient(x - 34, 0, x + 34, 0), v = dirt ? 150 : 70; q.addColorStop(0, gr(v, 0)); q.addColorStop(0.5, gr(v, 0.6)); q.addColorStop(1, gr(v, 0)); g.fillStyle = q; g.fillRect(x - 34, 0, 68, h); }
      K.speckle(g, w, h, 9000, [gr(255, 0.35), gr(60, 0.25)], 1, 2.5, r); if (dirt) return;
      for (let k = 0; k < 7; k++) { const x = 90 + r() * (w - 180), y = 70 + r() * (h - 140), s = 14 + r() * 26, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, gr(45, 0.75)); q.addColorStop(0.6, gr(60, 0.5)); q.addColorStop(1, gr(60, 0)); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
      g.fillStyle = gr(125); g.fillRect(14, 0, 8, h); g.fillRect(490, 0, 8, h); g.fillRect(252, 0, 8, 250); g.fillRect(252, 512, 8, 250);
    }, false));
    tex.grain = canvas(256, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = i % w, y = i / w | 0; const wx = Math.min(1, Math.min(x, w - x) / 24), wy = Math.min(1, Math.min(y, h - y) / 24), b = (fbm(x / 22, y / 22, 4) - 0.5) * wx * wy * 130; const v = 205 + b + (r() - 0.5) * 60; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); });
    tex.kerb = canvas(64, 64, (g) => { g.fillStyle = '#e9e4da'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c4161d'; g.fillRect(0, 0, 64, 32); });
    tex.wall = { city: canvas(256, 64, (g) => { g.fillStyle = '#d6d2c8'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#1e5fae'; g.fillRect(0, 0, 128, 64); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(126, 0, 4, 64); g.fillRect(0, 0, 3, 64); K.speckle(g, 256, 64, 300, ['rgba(50,40,30,.13)', 'rgba(255,255,255,.1)'], 1, 3, r); const q = g.createLinearGradient(0, 30, 0, 64); q.addColorStop(0, 'rgba(60,45,30,0)'); q.addColorStop(1, 'rgba(60,45,30,.6)'); g.fillStyle = q; g.fillRect(0, 0, 256, 64); }) };
    const stone = (a, cols) => canvas(256, 128, (g) => { g.fillStyle = a; g.fillRect(0, 0, 256, 128); for (let row = 0; row < 6; row++) { let x = -r() * 20; while (x < 256) { const w = 18 + r() * 30; g.fillStyle = cols[r() * cols.length | 0]; g.beginPath(); g.roundRect(x + 1.5, row * 21.3 + 1.5, w - 3, 18.5, 5); g.fill(); x += w; } } });
    tex.wall.lake = stone('#4e4a43', ['#a39d90', '#8c877d', '#b6b0a2', '#7d7a72']); tex.wall.desert = stone('#5f4a36', ['#b59672', '#a08260', '#c9ac86', '#94795a']);

    // one 4x4 tile of window bays; emissive twin lights some of them
    const facade = (name, base, win) => {
      const lit = Array.from({ length: 16 }, () => r() < 0.42 ? ['#ffce7a', '#ffe2a8', '#ffb95a', '#cfe6ff'][r() * 4 | 0] : null);
      const draw = (em) => (g) => {
        g.fillStyle = em === 2 ? '#e8e8e8' : em ? '#000' : base; g.fillRect(0, 0, 512, 512);
        if (!em && name === 'brick') { for (let y = 0; y < 512; y += 8) for (let x = (y / 8 % 2) * 8 - 8; x < 512; x += 16) { const v = 150 + r() * 70 | 0; g.fillStyle = `rgb(${v},${v * 0.56 | 0},${v * 0.42 | 0})`; g.fillRect(x + 1, y + 1, 14, 6); } }
        if (!em) K.speckle(g, 512, 512, 2500, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.07)'], 2, 10, r);
        for (let i = 0; i < 16; i++) { const x = (i % 4) * 128, y = (i >> 2) * 128; win(g, x, y, em, lit[i]); }
      };
      return { map: canvas(512, 512, draw(false)), em: canvas(512, 512, draw(true)), ro: canvas(512, 512, draw(2), false) };
    };
    const pane = (g, x, y, w, h, em, lit, fr) => {
      if (em === 2) { g.fillStyle = '#8c8c8c'; g.fillRect(x - 5, y - 5, w + 10, h + 10); g.fillStyle = '#1c1c1c'; g.fillRect(x, y, w, h); g.fillStyle = '#8c8c8c'; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.3, w, 3); return; }
      if (em) { if (lit) { g.fillStyle = lit; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, w * 0.25, h); } return; }
      g.fillStyle = fr; g.fillRect(x - 5, y - 5, w + 10, h + 10); const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#5d7b95'); q.addColorStop(1, '#1f2c3b'); g.fillStyle = q; g.fillRect(x, y, w, h);
      g.fillStyle = fr; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.3, w, 3);
    };
    tex.fa = {
      plaster: facade('plaster', '#f2efe9', (g, x, y, em, lit) => { pane(g, x + 30, y + 30, 68, 66, em, lit, '#f8f6f0'); if (!em) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + 22, y + 18, 84, 6); g.fillStyle = 'rgba(70,60,50,.35)'; g.fillRect(x, y + 124, 128, 4); } }),
      brick: facade('brick', '#7c4030', (g, x, y, em, lit) => { pane(g, x + 38, y + 34, 52, 62, em, lit, '#4a2b17'); if (!em) { g.fillStyle = '#d8d0c2'; g.fillRect(x + 28, y + 102, 72, 7); g.fillStyle = '#cfc6b6'; g.fillRect(x, y + 120, 128, 8); } }),
      mud: facade('mud', '#efe9dc', (g, x, y, em, lit) => { if (!em) { g.fillStyle = '#2b2320'; g.beginPath(); g.moveTo(x + 36, y + 96); g.lineTo(x + 42, y + 30); g.lineTo(x + 86, y + 30); g.lineTo(x + 92, y + 96); g.fill(); } pane(g, x + 46, y + 40, 36, 48, em, lit, '#6b3d20'); if (!em) { g.fillStyle = '#8d2f22'; g.fillRect(x + 34, y + 20, 60, 8); } })
    };
    tex.shop = (() => {
      const cols = ['#2c7a4b', '#b3322a', '#2864a8', '#c98a1b', '#6a3f8f', '#4d5a61', '#d8662a', '#17857f'], names = ['किराना पसल', 'मःम घर', 'मोबाइल सेन्टर', 'चिया पसल', 'गिफ्ट हाउस', 'टायर मर्मत', 'फेन्सी स्टोर', 'मेडिकल'];
      const open = cols.map(() => r() < 0.5);
      const d = (em) => (g) => { g.fillStyle = em ? '#000' : '#b9b2a6'; g.fillRect(0, 0, 1024, 128); cols.forEach((c, i) => { const x = i * 128; if (!em) { g.fillStyle = c; g.fillRect(x + 4, 4, 120, 30); g.fillStyle = '#fff6df'; g.font = '800 20px Mukta'; g.textAlign = 'center'; g.fillText(names[i], x + 64, 26); } if (open[i]) { g.fillStyle = em ? '#ffbf66' : '#54402c'; g.fillRect(x + 10, 42, 108, 82); for (let k = 0; k < 24; k++) { g.fillStyle = em ? ['#c98a3a', '#ffe2a8', '#8d4a20'][k % 3] : ['#c33', '#e5b53a', '#3a8', '#ddd'][k % 4]; g.fillRect(x + 14 + (k % 8) * 13, 50 + (k >> 3) * 24, 9, 15); } } else if (!em) { g.fillStyle = '#7d8790'; g.fillRect(x + 10, 42, 108, 82); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 46; y < 124; y += 7) g.fillRect(x + 10, y, 108, 2); } }); };
      return { map: canvas(1024, 128, d(false)), em: canvas(1024, 128, d(true)), ro: canvas(1024, 128, (g) => { g.fillStyle = '#dedede'; g.fillRect(0, 0, 1024, 128); cols.forEach((c, i) => { const x = i * 128; g.fillStyle = '#5a5a5a'; g.fillRect(x + 4, 4, 120, 30); g.fillStyle = open[i] ? '#b4b4b4' : '#6e6e6e'; g.fillRect(x + 10, 42, 108, 82); if (!open[i]) { g.fillStyle = '#bbb'; for (let y = 46; y < 124; y += 7) g.fillRect(x + 10, y, 108, 2); } }); }, false) };
    })();
    tex.glow = canvas(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.42)'); q.addColorStop(0.6, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, true, false);
    const WV = Array.from({ length: 22 }, (_, k) => { const an = r() * 6.283, f = 3 + k * 0.9; return [Math.round(Math.cos(an) * f), Math.round(Math.sin(an) * f), r() * 6]; });
    tex.water = canvas(256, 256, (g, w, h) => { const H = (x, y) => { let s = 0; for (const [a, b, c] of WV) s += Math.sin((a * x + b * y) / 256 * 6.2832 + c * 2) / Math.sqrt(Math.abs(a) + 1); return s; }; const im = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = i % w, y = i / w | 0, dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1); im.data[i * 4] = 128 - dx * 110; im.data[i * 4 + 1] = 128 - dy * 110; im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }, false);
    tex.eyes = canvas(256, 256, (g) => { g.fillStyle = '#d9a021'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#8f1d16'; g.fillRect(0, 0, 256, 22); g.fillRect(0, 234, 256, 22); for (const s of [-1, 1]) { g.save(); g.translate(128 + s * 58, 112); g.scale(s, 1); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-42, 8); g.quadraticCurveTo(0, -30, 46, -4); g.quadraticCurveTo(4, 30, -42, 8); g.fill(); g.fillStyle = '#1b3f86'; g.beginPath(); g.arc(2, 0, 15, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 9; g.beginPath(); g.moveTo(-46, 4); g.quadraticCurveTo(0, -38, 50, -8); g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(-44, -28); g.quadraticCurveTo(0, -66, 50, -36); g.stroke(); g.restore(); } g.strokeStyle = '#8f1d16'; g.lineWidth = 9; g.beginPath(); g.arc(128, 168, 16, Math.PI, 7.2); g.stroke(); g.fillStyle = '#c4161d'; g.beginPath(); g.arc(128, 74, 9, 0, 7); g.fill(); }, true, false);
  }
  RR.glowTex = () => { makeTextures(); return tex.glow; };

  const FLAGS = [0x2457c5, 0xf4f1ea, 0xd42a20, 0x2e9a4a, 0xf2c230];

  // ---------- build ----------
  RR.buildWorld = function (ti) {
    makeTextures(); const own = [], canvas = (...a) => { const t = K.canvas(...a); own.push(t); return t; }; // pictures for this circuit alone, freed with it
    const Tr = RR.buildTrack(ti), q = Tr.q, N = Tr.N, kind = Tr.D.theme, th = TH[kind], rnd = K.rng(ti * 97 + 5), half = Tr.half, wall = Tr.wall;
    const scene = new T.Scene(), W = { scene, T: Tr, th, kind, obstacles: [], holes: [], anim: [] };
    const sky = RR.sky(th), sunV = sky.dir; W.sunV = sunV;
    scene.fog = new T.FogExp2(sky.fog, th.fd);

    // sky, image light, sun
    const sm = RR.skyMat(th), su = sm.uniforms;
    const dome = new T.Mesh(new T.SphereGeometry(3600, 32, 20), sm); dome.frustumCulled = false; dome.renderOrder = 10; /* last, so only the sky you can see is worked out */
    const es = new T.Scene(), ed = new T.Mesh(new T.SphereGeometry(50, 32, 20), sm); es.add(ed);
    su.disc.value = 0; const pm = new T.PMREMGenerator(R), rt = pm.fromScene(es, 0.01, 0.1, 100); pm.dispose(); su.disc.value = 1; /* the sun itself is the lamp below */ scene.environment = rt.texture; scene.add(dome); W.dome = dome;
    const sun = new T.DirectionalLight(sky.sun, th.sunI); sun.castShadow = true; sun.shadow.mapSize.set(LITE ? 1024 : 1536, LITE ? 1024 : 1536); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    const sc = sun.shadow.camera; SH = RR.SHADOW; sc.left = sc.bottom = -SH.half; sc.right = sc.top = SH.half; sc.near = SH.near; sc.far = SH.far; scene.add(sun, sun.target); W.sun = sun;
    const M = (o) => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.8 }, o));
    const X = K.surface, plain = X(M({}), 'concrete', 3, 0.75, 0.02), wood = X(M({}), 'wood', 1.6, 0.9, 0.02), hide = X(M({}), 'hide', 0.9, 0.9, 0.01), roof = X(M({}), 'tile', 2.4, 0.85, 0.06), brickM = X(M({}), 'brick', 2, 0.8, 0.03), rockM = X(M({ roughness: 1 }), 'rock', 2.6, 1, 0.12), shiny = X(M({ roughness: 0.35, metalness: 0.5 }), 'metal', 1.5, 0.6, 0, false, 0.5), gold = X(M({ roughness: 0.28, metalness: 0.95, envMapIntensity: 1.3 }), 'metal', 2, 0.6, 0.01), glowM = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
    const two = X(M({ side: T.DoubleSide }), 'cloth', 0.5, 0.6, 0, false, 0.3, 0.5);

    // ---------- terrain ----------
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; q.forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
    const MG = 430; x0 -= MG; z0 -= MG; x1 += MG; z1 += MG; const C = 7.5, GX = Math.ceil((x1 - x0) / C), GZ = Math.ceil((z1 - z0) / C), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const inside = (x, z) => { let c = false; for (let i = 0, j = N - 3; i < N; j = i, i += 3) { const a = q[i], b = q[Math.min(j, N - 1)]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
    const WY = 0.6; // lake level
    const placeAt = (en) => { const p = Tr.places.find((c) => c.en === en); return p && q[p.i]; };
    // Swayambhu's hill stands just inside the ring, as in the real city
    const sway = placeAt('Swayambhu'), swd = sway && inside(sway.x + sway.nx * 66, sway.z + sway.nz * 66) ? 66 : -66, hillX = sway ? sway.x + sway.nx * swd : 0, hillZ = sway ? sway.z + sway.nz * swd : 0;
    const pagX = cx + 60, pagZ = z1 - MG + 175;
    const natural = (x, z, near, ins) => {
      const e = Math.max(Math.abs(x - cx) / (x1 - x0), Math.abs(z - cz) / (z1 - z0)) * 2, rim = ss(0.6, 1, e);
      if (kind === 'city') return near - 1.5 + (fbm(x / 90, z / 90) - 0.5) * 7 + rim * 40 * fbm(x / 120, z / 120) + 30 * Math.exp(-((x - hillX) ** 2 + (z - hillZ) ** 2) / 1100);
      if (kind === 'lake') { if (ins) return -7; return near + (fbm(x / 80, z / 80) - 0.4) * 12 + rim * 60 * fbm(x / 130, z / 130) + ss(z1 - MG + 20, z1 - MG + 190, z) * 90 * (0.5 + fbm(x / 110, z / 110)) * (1 - 0.3 * rim); }
      const c = ridge(x / 130, z / 130, 5), t = Math.floor(c * 9) / 9; return near + (c * 0.5 + t * 0.5 - 0.42) * 95 + rim * 70 * c;
    };
    const H = new Float32Array((GX + 1) * (GZ + 1)), DD = new Float32Array(H.length);
    const paths = Tr.cuts.filter((c) => !c.bridge).map((c) => c.q.filter((p, k) => k % 2 === 0 && p.dm > 6)).flat(); // shortcuts on land level the ground too
    for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) {
      const x = x0 + i * C, z = z0 + j * C; let w = 0, y = 0, m = 1e9;
      for (let k = 0; k < N; k += 2) { const p = q[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; const a = 1 / ((d + 30) * (d + 30) * (d + 30)); w += a; y += a * p.y; }
      for (const p of paths) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; const a = 1 / ((d + 30) * (d + 30) * (d + 30)); w += a; y += a * p.y; }
      const d = Math.sqrt(m), near = y / w, ins = kind === 'lake' && inside(x, z), b = kind === 'lake' && ins ? ss(20, 46, d) : ss(20, kind === 'desert' ? 85 : 100, d), a = j * (GX + 1) + i;
      DD[a] = d; H[a] = (near - 1.3) * (1 - b) + natural(x, z, near, ins) * b;
    }
    W.ground = (x, z) => { const u = Math.max(0, Math.min(GX - 0.001, (x - x0) / C)), v = Math.max(0, Math.min(GZ - 0.001, (z - z0) / C)), i = u | 0, j = v | 0, f = u - i, g = v - j, a = j * (GX + 1) + i; return f + g <= 1 ? H[a] + (H[a + 1] - H[a]) * f + (H[a + GX + 1] - H[a]) * g : H[a + GX + 2] + (H[a + GX + 1] - H[a + GX + 2]) * (1 - f) + (H[a + 1] - H[a + GX + 2]) * (1 - g); };
    const col = new T.Color(), c2 = new T.Color();
    const groundCol = (x, z, y, slope, d) => {
      const n = fbm(x / 28, z / 28, 3), n2 = noise(x / 9, z / 9);
      if (kind === 'desert') { const s = Math.sin(y * 0.55 + n * 3) * 0.5 + 0.5; col.set(0xb58a5c).lerp(c2.set(0xdcc09a), s * 0.7).lerp(c2.set(0x9c5b3c), ss(0.55, 0.8, noise(y * 0.16, 3.1)) * ss(0.15, 0.5, slope) * 0.8); if (slope < 0.25 && n > 0.56) col.lerp(c2.set(0x7f8350), 0.5); return col.multiplyScalar(0.85 + n2 * 0.25); }
      col.set(kind === 'city' ? 0x77824a : 0x5d8a3c).lerp(c2.set(kind === 'city' ? 0x9b8a62 : 0x8aa04c), ss(0.35, 0.7, n)).lerp(c2.set(0x3f6a34), ss(0.25, 0.6, slope) * 0.8);
      if (kind === 'city' && d < 110) col.lerp(c2.set(0xa39078), 0.55);
      if (kind === 'lake' && y < WY + 0.9) col.lerp(c2.set(0x8d7d5c), 0.8);
      return col.multiplyScalar(0.8 + n2 * 0.35);
    };
    {
      const p = new Float32Array(H.length * 3), c = new Float32Array(H.length * 3), u = new Float32Array(H.length * 2), idx = [];
      for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) {
        const a = j * (GX + 1) + i, x = x0 + i * C, z = z0 + j * C; p.set([x, H[a], z], a * 3); u.set([x / 11, z / 11], a * 2);
        const sx = (H[j * (GX + 1) + Math.min(GX, i + 1)] - H[j * (GX + 1) + Math.max(0, i - 1)]) / (2 * C), sz = (H[Math.min(GZ, j + 1) * (GX + 1) + i] - H[Math.max(0, j - 1) * (GX + 1) + i]) / (2 * C);
        const k = groundCol(x, z, H[a], Math.hypot(sx, sz), DD[a]); c.set([k.r, k.g, k.b], a * 3);
        if (i < GX && j < GZ) idx.push(a, a + GX + 1, a + 1, a + 1, a + GX + 1, a + GX + 2);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new T.Mesh(g, X(M({ map: tex.grain, roughness: 1, envMapIntensity: 0.5 }), kind === 'desert' ? 'gravel' : 'grass', 3.2, 0.85, 0.05, true)); m.receiveShadow = true; scene.add(m);
    }

    // ---------- ribbons along the road ----------
    // rows: [offset, height above road] pairs, left to right
    const ribbon = (prof, mat, vlen, opt = {}) => {
      const path = opt.path, sd = path ? path.ds : Tr.ds, n = prof.length, a = opt.from || 0, cnt = path ? path.M : opt.count || N, P = [], U = [], CC = [], I = []; let on = false, base = 0;
      for (let k = 0; k <= cnt; k++) {
        const i = path ? k : (a + k + N) % N, p = path ? path.q[k] : q[i], use = !opt.when || opt.when(i);
        prof.forEach(([o, h], j) => { const sink = opt.sink && Math.abs(Tr.find(p.x + p.nx * o, p.z + p.nz * o, p.mi, {}).d) < half + 0.5 ? 0.5 : 0; /* a shortcut's surface dives under the edge of the road */ P.push(p.x + p.nx * o, p.y + h - sink, p.z + p.nz * o); U.push(opt.flip ? k * sd / vlen : j / (n - 1), opt.flip ? j / (n - 1) : k * sd / vlen); let c = opt.col || null; if (opt.ground) c = groundCol(p.x + p.nx * o, p.z + p.nz * o, p.y + h, 0.1, Math.abs(o)); else c = col.set(c == null ? 0xffffff : c); CC.push(c.r, c.g, c.b); });
        if (k && use && on) for (let j = 0; j < n - 1; j++) { const b = base + (k - 1) * n + j; I.push(b, b + 1, b + n, b + 1, b + n + 1, b + n); }
        on = use;
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(CC, 3)); g.setIndex(I); g.computeVertexNormals();
      const m = new T.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !!opt.cast; scene.add(m); return m;
    };
    const lapsOf = (v) => Tr.len / Math.round(Tr.len / v);
    const rt2 = tex.road(kind);
    ribbon([-half, -half / 2, 0, half / 2, half].map((o) => [o, 0]), X(M({ map: rt2, bumpMap: rt2, bumpScale: 0.02, roughnessMap: tex.roadR(kind), roughness: 1, envMapIntensity: kind === 'city' ? 1 : 0.6 }), kind === 'desert' ? 'gravel' : 'asphalt', kind === 'desert' ? 2.2 : 1.3, 0.5, kind === 'desert' ? 0.015 : 0.006, false, 0.2), lapsOf(24));
    const dirtM = X(M({ map: tex.grain, roughness: 1, envMapIntensity: 0.5, side: T.DoubleSide }), 'gravel', 2.2, 0.8, 0.03);
    for (const s of [-1, 1]) {
      const pr = (a) => s < 0 ? a.map(([o, h]) => [-o, h]).reverse() : a;
      ribbon(pr([[half, 0], [half + 1, -0.04], [wall + 0.6, 0]]), dirtM, 6, { ground: true });
      ribbon(pr([[wall + 0.4, 0], [wall + 4, -0.35], [wall + 9, -2.4]]), dirtM, 8, { ground: true });
      const wh = kind === 'city' ? 0.95 : 0.85, pf = [[wall, 0], [wall + 0.06, wh], [wall + 0.5, wh], [wall + 0.56, -0.6]];
      const wm = ribbon(pr(pf), X(M({ map: tex.wall[kind], roughness: 0.85 }), 'concrete', 1.6, 0.55, 0.012), lapsOf(5), { cast: true, flip: true, when: (i) => !Tr.gap(i, s) }); // v runs up the wall
      const uv = wm.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) { const j = s < 0 ? 3 - k % 4 : k % 4; uv.setY(k, [0, 0.96, 0.99, 0][j]); }
      if (kind !== 'desert') ribbon(pr([[half - 0.15, 0.02], [half + 0.35, 0.09], [half + 0.85, 0.02]]), X(M({ map: tex.kerb, roughness: 0.6 }), 'concrete', 1.2, 0.6, 0.008, false, 0.5), lapsOf(3), { when: (i) => { for (let o = -5; o <= 5; o++) if (Math.abs(q[(i + o + N) % N].k) > 0.011) return true; return false; } });
    }

    const B = new K.Batch(260), bx = K.box;
    const along = (i, o, h = 0) => { const p = q[(i + N) % N]; return new T.Vector3(p.x + p.nx * o, p.y + h, p.z + p.nz * o); };
    const yawOf = (i) => { const p = q[(i + N) % N]; return Math.atan2(p.tx, p.tz); };

    // ---------- hidden shortcuts ----------
    W.cover = []; const clearOf = (x, z, r) => Tr.cutDist(x, z) > 4.6 + r;
    for (const c of Tr.cuts) {
      const P = c.q, cw = c.wall, out = (k) => P[k].dm > half - 0.4;
      if (c.bridge) { // planks on piles, with rails
        ribbon([[-cw - 0.1, -0.4], [-cw - 0.1, 0.03], [0, 0.05], [cw + 0.1, 0.03], [cw + 0.1, -0.4]], X(M({ side: T.DoubleSide }), 'wood', 0.7, 0.5, 0.004), 4, { path: c, col: 0x8a6a48, when: out, sink: true, cast: true });
        for (let k = 0; k <= c.M; k++) { const p = P[k], yw = Math.atan2(p.tx, p.tz); if (p.dm > half + 4.6) for (let j = 0; j < 4; j++) { const e = P[Math.min(c.M, k + 1)], f = j / 4; B.add(wood, bx, mat4(p.x + (e.x - p.x) * f, p.y + (e.y - p.y) * f + 0.05, p.z + (e.z - p.z) * f, yw, cw * 2, 0.02, 0.05), 0x3f2e20); }
          for (const s of [-1, 1]) { if ((s < 0 ? p.el : p.er) < wall + 0.4) continue; const at = (r, o, h) => new T.Vector3(r.x + r.nx * s * o, r.y + h, r.z + r.nz * s * o), a = at(p, cw + 0.05, 0); if (k % 2 === 0) { B.add(wood, bx, mat4(a.x, p.y + 0.45, a.z, yw, 0.16, 1.1, 0.16), 0x6b4a2c); if (k % 4 === 0) B.add(wood, K.cyl6, mat4(a.x, (p.y + WY - 8) / 2, a.z, 0, 0.2, p.y - WY + 8, 0.2), 0x54402c); } const n = P[k + 1]; if (n && (s < 0 ? n.el : n.er) >= wall + 0.4) for (const h of [0.5, 0.95]) B.add(wood, bx, K.rod(a.clone().setY(p.y + h), at(n, cw + 0.05, h), 0.1), 0x7a5a38); } }
      } else {
        ribbon([[-cw - 0.3, 0.02], [-cw / 2, 0.035], [0, 0.05], [cw / 2, 0.035], [cw + 0.3, 0.02]], kind === 'city' ? X(M({ map: tex.grain, roughness: 1, envMapIntensity: 0.5 }), 'brick', 1.5, 0.9, 0.02) : dirtM, 6, { path: c, col: kind === 'city' ? 0xa58a72 : kind === 'lake' ? 0x9a7a52 : 0xb58d60, when: out, sink: true });
        for (const s of [-1, 1]) { const pr = (a) => s < 0 ? a.map(([o, h]) => [-o, h]).reverse() : a, far = (k) => (s < 0 ? P[k].el : P[k].er) > wall + 0.5;
          ribbon(pr([[cw + 0.2, 0.02], [cw + 3, -0.5], [cw + 7, -2.6]]), dirtM, 8, { path: c, ground: true, when: far });
          const wm = ribbon(pr([[cw, 0], [cw + 0.06, 0.8], [cw + 0.42, 0.8], [cw + 0.48, -0.6]]), X(M({ map: tex.wall.desert, roughness: 0.9 }), 'concrete', 1.6, 0.55, 0.012), 5, { path: c, cast: true, flip: true, when: far }), uv = wm.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) { const j = s < 0 ? 3 - k % 4 : k % 4; uv.setY(k, [0, 0.96, 0.99, 0][j]); } }
      }
      // the way in and the way out are hidden: old roofing sheets in the city, bushes elsewhere. They give way when hit
      for (const e of [c.a, c.b]) for (let i = e - 24; i <= e + 24; i++) { if (!Tr.gap(i, c.side)) { for (const o of [-1, 1]) if (Tr.gap(i + o, c.side)) { const p = along(i, c.side * (wall + 0.3)); B.add(plain, bx, mat4(p.x, p.y + 0.5, p.z, yawOf(i), 0.8, 1.5, 0.8), kind === 'city' ? 0xb9b2a4 : 0x8d8072); } continue; } for (const o of kind === 'city' ? [0] : [0, 0.5]) { const a = along(i, c.side * (wall + 0.3)), b = along(i + 1, c.side * (wall + 0.3)); a.lerp(b, o); W.cover.push({ x: a.x, y: a.y, z: a.z, yaw: yawOf(i), hit: 0 }); } }
    }
    if (W.cover.length) {
      const ico = new T.IcosahedronGeometry(1, 1), cb = new K.Batch(), g0 = new T.Group(), tin = kind === 'city', cm = tin ? X(M({ roughness: 0.6, metalness: 0.3 }), 'metal', 1.2, 0.8, 0.01, false, 0.5) : X(M({ roughness: 1, envMapIntensity: 0.4 }), 'leaf', 1.2, 1, 0.1);
      if (tin) for (let k = 0; k < 14; k++) cb.add(cm, bx, mat4(0, 0.85, -1.5 + (k + 0.5) * 3 / 14, 0, k % 2 ? 0.05 : 0.09, 1.7, 3 / 14), k % 2 ? 0xffffff : 0xd8d8d8); else for (const [x, y, z, r] of [[0, 0.55, 0, 0.95], [0.15, 0.5, 0.75, 0.75], [-0.1, 0.45, -0.75, 0.75], [0.05, 1.1, 0.2, 0.6]]) cb.add(cm, ico, mat4(x, y, z, x * 9, r * 0.8, r, r), 0xffffff);
      const geo = cb.build(g0)[0].geometry; if (!tin) { const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), n = 0.8 + 0.5 * noise(x * 5 + 9, z * 5 + y * 4); p.setXYZ(k, x * n, y * n, z * n); } geo.computeVertexNormals(); }
      // the same things also stand about where there is no way through
      const extra = []; for (let k = 0; k < (tin ? 16 : 34); k++) { const i = 20 + rnd() * (N - 40) | 0, s = rnd() < 0.5 ? -1 : 1, n = tin ? 1 + (rnd() * 3 | 0) : 1 + (rnd() * 4 | 0); for (let j = 0; j < n; j++) { const p = along(i + j, s * (wall + 0.95)); if (!Tr.gap(i + j, s) && !Tr.gap(i + j + 2, s) && !Tr.gap(i + j - 2, s)) extra.push({ x: p.x, y: p.y - 0.1, z: p.z, yaw: yawOf(i + j), fixed: true }); } }
      const all = W.cover.concat(extra), im = new T.InstancedMesh(geo, cm, all.length); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
      const TIN = [0x3f6f9a, 0x8a4a2e, 0x7d8a8f, 0x4d7a5c], BUSH = kind === 'desert' ? [0x8a8a4e, 0x77793f, 0x9a8a55] : [0x5d8a38, 0x4b7a30, 0x789a40];
      const set = (o, k, u) => { const s = o.size; im.setMatrixAt(k, tin ? mat4(o.x, o.y, o.z, o.yaw, 1, s, 1, 0, u * 1.5 * (o.side || 1)) : mat4(o.x, o.y, o.z, o.yaw, s * (1 + u * 0.3), s * (1 - u * 0.88), s * (1 + u * 0.3))); };
      all.forEach((o, k) => { o.size = tin ? 0.92 + rnd() * 0.16 : 0.9 + rnd() * 0.35; o.col = (tin ? TIN : BUSH)[rnd() * (tin ? TIN : BUSH).length | 0]; im.setColorAt(k, col.set(o.col)); set(o, k, 0); });
      W.cover.forEach((o) => { const i = Tr.cuts.map((c) => c.side)[0]; o.side = i; });
      W.resetCover = () => { W.cover.forEach((o, k) => { o.hit = 0; o.u = 0; set(o, k, 0); }); im.instanceMatrix.needsUpdate = true; };
      W.anim.push((t) => { let any = false; W.cover.forEach((o, k) => { if (!o.hit || o.u >= 1) return; o.u = Math.min(1, Math.max(0.02, (t - o.hit) / 0.35)); set(o, k, o.u); any = true; }); if (any) im.instanceMatrix.needsUpdate = true; });
    } else W.resetCover = () => {};

    // ---------- start line, grid and gantry ----------
    const decal = (w, l, t, i, o, y = 0.03) => { const g = new T.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false })); m.position.copy(along(i, o, y)); m.rotation.y = yawOf(i); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan(q[(i + N) % N].sl); m.receiveShadow = true; scene.add(m); return m; };
    decal(half * 2, 3, canvas(512, 96, (g) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#f4f2ec' : '#17171a'; g.fillRect(x * 32, y * 32, 32, 32); } }), 0, 0);
    const banner = canvas(1024, 160, (g) => { g.fillStyle = '#b8101a'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(12, 12, 1000, 136); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 84px Mukta'; g.fillText('रिङरोड रेस', 290, 92); g.font = '78px Anton'; g.fillText('RING ROAD RACE', 715, 84); }, true, false);
    const gw = wall * 2 + 1.6, gy = yawOf(0), g0 = along(0, 0);
    for (const s of [-1, 1]) { const p = along(0, s * (wall + 0.9)); B.add(shiny, bx, mat4(p.x, p.y + 3.2, p.z, gy, 0.5, 7.4, 0.5), 0xcfd3d8); B.add(plain, bx, mat4(p.x, p.y + 0.4, p.z, gy, 1.3, 1.2, 1.3), 0xb8101a); }
    const bm = new T.Mesh(new T.BoxGeometry(gw, 1.9, 0.5), [0, 1, 2, 3, 4, 5].map((f) => new T.MeshStandardMaterial({ map: f > 3 ? banner : null, color: f > 3 ? 0xffffff : 0x8d0c14, roughness: 0.6, emissive: th.night && f > 3 ? 0xffffff : 0, emissiveMap: th.night && f > 3 ? banner : null, emissiveIntensity: 0.35 })));
    bm.position.set(g0.x, g0.y + 6.3, g0.z); bm.rotation.y = gy; bm.castShadow = true; scene.add(bm);
    // start lights hang under the banner, facing the grid
    W.lights = [-2, -1, 0, 1, 2].map((k) => { const m = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.2, 20).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x25080a, emissive: 0xff1a10, emissiveIntensity: 0, roughness: 0.4 })); m.position.copy(along(0, k * 1.15, 4.85)); m.position.x -= q[0].tx * 0.3; m.position.z -= q[0].tz * 0.3; m.rotation.y = gy; scene.add(m); B.add(plain, bx, mat4(m.position.x + q[0].tx * 0.2, m.position.y, m.position.z + q[0].tz * 0.2, gy, 1.05, 1, 0.3), 0x17171a); return m; });
    const slotT = canvas(128, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7; g.beginPath(); g.moveTo(5, 60); g.lineTo(5, 5); g.lineTo(123, 5); g.lineTo(123, 60); g.stroke(); }, true, false);
    W.grid = (k) => ({ s: -(7 + k * 6.5), d: k % 2 ? 2.6 : -2.6 });
    if (kind !== 'desert') for (let k = 0; k < 6; k++) { const g = W.grid(k); const m = decal(2.4, 1.3, slotT, Math.round((g.s + 2.6) / Tr.ds), g.d); m.rotation.y += Math.PI; m.rotation.x *= -1; }

    // ---------- scenery ----------
    const free = (x, z, r) => Tr.dist(x, z) > wall + r;
    const canopyPts = [], coneTrees = [];
    const nightGlow = []; // [x,y,z,size,color]
    const tank = (x, y, z) => { B.add(plain, K.cyl, mat4(x, y + 1.5, z, 0, 0.7, 1.5, 0.7), 0x1c1d20); B.add(plain, K.cone, mat4(x, y + 2.4, z, 0, 0.7, 0.3, 0.7), 0x1c1d20); B.add(plain, bx, mat4(x, y + 0.4, z, 0, 1.3, 0.8, 1.3), 0x9a948a); };
    const fm = {}; for (const k of ['plaster', 'brick', 'mud']) fm[k] = M({ map: tex.fa[k].map, emissive: 0xffffff, emissiveMap: tex.fa[k].em, emissiveIntensity: th.night ? 0.95 : 0.0, roughnessMap: tex.fa[k].ro, roughness: 1 });
    const shopM = M({ map: tex.shop.map, emissive: 0xffffff, emissiveMap: tex.shop.em, emissiveIntensity: th.night ? 1.1 : 0.15, roughnessMap: tex.shop.ro, roughness: 1 });
    const facadeUV = (w, d, fl, ou, ov) => (u, v, nx, ny) => Math.abs(ny) > 0.5 ? [0.02, 0.02] : [(u * Math.max(1, Math.round((Math.abs(nx) > 0.5 ? d : w) / 3))) / 4 + ou, v * fl / 4 + ov];
    const PAL = [0xf0c27a, 0xe59a86, 0x9ec6c2, 0xf2ead6, 0xc9d79a, 0xd9a6b8, 0xa9b9dd, 0xf4d9a0, 0xe3e0d8, 0xb7d3b0];
    const house = (x, z, yaw, w, d, fl, style, lite) => {
      const y = W.ground(x, z) - 1, mud = style === 'mud', hgt = fl * 3, tint = style === 'brick' ? 0xffffff : mud ? [0xffffff, 0xe6c8a0, 0xf4eadb, 0xb8583e][rnd() * 4 | 0] : PAL[rnd() * PAL.length | 0], ou = (rnd() * 4 | 0) / 4, ov = (rnd() * 4 | 0) / 4, cs = Math.cos(yaw), sn = Math.sin(yaw), L = (a, b) => [x + a * cs + b * sn, z - a * sn + b * cs];
      const g0 = mud ? 0 : 3.4;
      if (!mud) { const o = rnd() * 8 | 0; B.add(shopM, bx, mat4(x, y + 2.2, z, yaw, w, 4.4, d), 0xffffff, (u, v, nx, ny) => Math.abs(ny) > 0.5 ? [0.001, 0.02] : [(u * Math.max(1, Math.round((Math.abs(nx) > 0.5 ? d : w) / 3.6)) + o) / 8, v]); }
      B.add(fm[style], bx, mat4(x, y + 1 + g0 + hgt / 2, z, yaw, w, hgt, d), tint, facadeUV(w, d, fl, ou, ov));
      const ry = y + 1 + g0 + hgt;
      B.add(mud ? wood : plain, bx, mat4(x, ry + 0.1, z, yaw, w + 0.9, 0.25, d + 0.9), mud ? 0x7a5232 : 0xc9c2b6);
      if (mud) { for (const s of [-1, 1]) { let p = L(s * w / 2, 0); B.add(wood, bx, mat4(p[0], ry + 0.45, p[1], yaw, 0.5, 0.5, d), 0x5d3a22); p = L(0, s * d / 2); B.add(wood, bx, mat4(p[0], ry + 0.45, p[1], yaw, w, 0.5, 0.5), 0x5d3a22); } if (rnd() < 0.6) { const p = L(w * 0.35, d * 0.35); B.add(wood, bx, mat4(p[0], ry + 2, p[1], 0, 0.1, 4, 0.1), 0x6b4a2c); B.add(two, K.plane, mat4(p[0], ry + 2.7, p[1] + 0.3, yaw + 0.6, 0.6, 2.4, 1), FLAGS[rnd() * 5 | 0]); } return; }
      if (lite) { const s = L(-w * 0.25, -d * 0.2); B.add(plain, bx, mat4(s[0], ry + 1.2, s[1], yaw, w * 0.35, 2.2, d * 0.4), tint); return; }
      for (let f = 1; f < fl; f++) if (rnd() < 0.55) { const p = L(0, d / 2 + 0.55); B.add(plain, bx, mat4(p[0], y + 1 + g0 + f * 3, p[1], yaw, w * 0.8, 0.14, 1.1), 0xbdb5a8); const r = L(0, d / 2 + 1.05); B.add(shiny, bx, mat4(r[0], y + 1.9 + g0 + f * 3, r[1], yaw, w * 0.8, 0.07, 0.07), 0x7c3b2b); for (let k = -4; k <= 4; k++) { const t = L(k * w * 0.1, d / 2 + 1.05); B.add(shiny, bx, mat4(t[0], y + 1.5 + g0 + f * 3, t[1], yaw, 0.05, 0.85, 0.05), 0x7c3b2b); } }
      const st = L(-w * 0.25, -d * 0.2); B.add(plain, bx, mat4(st[0], ry + 1.3, st[1], yaw, w * 0.35, 2.4, d * 0.4), tint);
      const tk = L(w * 0.22, -d * 0.15); tank(tk[0], ry, tk[1]);
      if (rnd() < 0.5) for (const [a, b] of [[-1, 1], [1, 1], [1, -1]]) { const p = L(a * w * 0.44, b * d * 0.44); B.add(plain, bx, mat4(p[0], ry + 0.9, p[1], yaw, 0.35, 1.6, 0.35), 0x9b948a); for (let k = 0; k < 3; k++) B.add(plain, bx, mat4(p[0] + (k - 1) * 0.1, ry + 2, p[1], 0, 0.04, 0.9, 0.04), 0x6b3a24); }
      if (rnd() < 0.3) { const a = L(-w * 0.45, d * 0.3), b = L(w * 0.45, d * 0.3); FLAGS.concat(FLAGS).forEach((c, k) => { const t = k / 9, hx = a[0] + (b[0] - a[0]) * t, hz = a[1] + (b[1] - a[1]) * t; B.add(two, K.plane, mat4(hx, ry + 2.1 - Math.sin(t * 3.14) * 0.5, hz, yaw, 0.5, 0.5, 1), c); }); }
    };
    const rowHouses = (step, off, gap, style, fl, only) => { for (const s of [-1, 1]) { let dd = 0; while (dd < Tr.len - 8) { const w = 8 + rnd() * 6, i = Math.round((dd + w / 2) / Tr.ds) % N; dd += w + step * rnd(); if (only && !only(i, s)) continue; if (rnd() < gap || (i < 6 || i > N - 4)) continue; const d = 8 + rnd() * 5, o = s * (wall + off + d / 2 + rnd() * 3), p = along(i, o); if (!free(p.x, p.z, off + d * 0.45)) continue; if (Math.hypot(p.x - hillX, p.z - hillZ) < 42 && kind === 'city') continue; house(p.x, p.z, yawOf(i) + (s > 0 ? 1 : -1) * Math.PI / 2, w, d, fl[0] + (rnd() * fl[1] | 0), typeof style === 'function' ? style() : style); } } };
    const tree = (x, z, s, type) => { (type ? coneTrees : canopyPts).push([x, W.ground(x, z) - 0.2, z, s, rnd()]); };
    const scatter = (n, r0, fn) => { if (LITE) n *= 0.5; for (let k = 0; k < n; k++) { const x = x0 + 60 + rnd() * (x1 - x0 - 120), z = z0 + 60 + rnd() * (z1 - z0 - 120); if (free(x, z, r0)) fn(x, z); } };
    const stupa = (x, y, z, s, tower = true) => {
      for (let k = 0; k < 3; k++) B.add(plain, bx, mat4(x, y + (k * 1 + 0.5) * s, z, 0, (22 - k * 3.4) * s, 1.1 * s, (22 - k * 3.4) * s), 0xf2efe6);
      B.add(plain, K.sph, mat4(x, y + 3 * s, z, 0, 7 * s, 6 * s, 7 * s), 0xfaf8f1);
      for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283; B.add(plain, K.sph, mat4(x + Math.sin(a) * 6.3 * s, y + 5.7 * s, z + Math.cos(a) * 6.3 * s, 0, 0.9 * s, 0.35 * s, 0.9 * s), 0xe3a62a); }
      const eye = new T.Mesh(new T.BoxGeometry(3.4 * s, 3 * s, 3.4 * s), [0, 1, 2, 3, 4, 5].map((f) => new T.MeshStandardMaterial(f === 2 || f === 3 ? { color: 0xd9a021, metalness: 0.7, roughness: 0.35 } : { map: tex.eyes, roughness: 0.5, metalness: 0.3, emissive: th.night ? 0x443010 : 0 }))); eye.position.set(x, y + 10.2 * s, z); eye.castShadow = true; scene.add(eye);
      if (tower) for (let k = 0; k < 13; k++) B.add(gold, K.cyl, mat4(x, y + (12 + k * 0.48) * s, z, 0, (1.7 - k * 0.1) * s, 0.36 * s, (1.7 - k * 0.1) * s), 0xffc43a);
      B.add(gold, K.cone, mat4(x, y + 19.6 * s, z, 0, 1.1 * s, 1.3 * s, 1.1 * s), 0xffc43a); B.add(gold, K.cyl, mat4(x, y + 18.6 * s, z, 0, 1.5 * s, 0.15 * s, 1.5 * s), 0xffc43a);
      for (let a = 0; a < 6; a++) { const an = a / 6 * 6.283 + 0.3; for (let k = 1; k < 16; k++) { const t = k / 16; B.add(two, K.plane, mat4(x + Math.sin(an) * t * 15 * s, y + (18 - 16 * t - Math.sin(t * 3.14) * 2) * s, z + Math.cos(an) * t * 15 * s, an + 1.57, 0.75 * s, 0.75 * s, 1), FLAGS[k % 5]); } }
    };
    const flagsAcross = (i, h = 7.5) => { const a = along(i, -(wall + 1.2)), b = along(i + 3, wall + 1.2); for (const p of [a, b]) B.add(wood, bx, mat4(p.x, p.y + h / 2, p.z, 0, 0.16, h + 1, 0.16), 0x6b4a2c); const n = 26; for (let k = 1; k < n; k++) { const t = k / n; B.add(two, K.plane, mat4(a.x + (b.x - a.x) * t, (a.y + (b.y - a.y) * t) + h - Math.sin(t * Math.PI) * 1.9 - 0.25, a.z + (b.z - a.z) * t, yawOf(i) + 0.1 * Math.sin(k), 0.55, 0.6, 1, 0.25 * Math.sin(k * 2.3)), FLAGS[k % 5]); } B.add(plain, bx, K.rod(a.clone().setY(a.y + h), along(i + 1, 0, h - 1.9), 0.03), 0xdddddd); B.add(plain, bx, K.rod(along(i + 1, 0, h - 1.9), b.clone().setY(b.y + h), 0.03), 0xdddddd); };
    const board = (pl, overhead) => {
      const t = canvas(512, 192, (g) => { g.fillStyle = '#0c6b3c'; g.beginPath(); g.roundRect(0, 0, 512, 192, 16); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.roundRect(11, 11, 490, 170, 10); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 74px Mukta'; g.fillText(pl.ne, 256, 92); g.font = '800 46px Mukta'; g.fillText(pl.en, 256, 152); }, true, false);
      const m = new T.Mesh(K.plane, new T.MeshStandardMaterial({ map: t, roughness: 0.5, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: th.night ? 0.3 : 0.05 })); const p = overhead ? along(pl.i, 0, 6.05) : along(pl.i, -(wall + 1.8), 3.3); m.position.copy(p); m.rotation.y = yawOf(pl.i) + Math.PI + (overhead ? 0 : -0.25); m.scale.set(overhead ? 5 : 3.6, overhead ? 1.5 : 1.35, 1); if (overhead) { m.position.x -= q[pl.i].tx * 1.35; m.position.z -= q[pl.i].tz * 1.35; } scene.add(m); m.castShadow = true;
      if (!overhead) for (const s of [-1, 1]) { const u = along(pl.i, -(wall + 1.8) + s * 1.3); B.add(shiny, bx, mat4(u.x, u.y + 1.3, u.z, 0, 0.12, 3.6, 0.12), 0xb7bcc2); }
    };
    const obstacle = (i, side, r, type) => { const o = { i, s: i * Tr.ds, d: side, r, type }; const p = along(i, side); o.x = p.x; o.z = p.z; o.y = p.y; W.obstacles.push(o); return o; };
    const cow = (o, yak) => { // lying down, unbothered
      const a = yawOf(o.i) + 0.9 + rnd() * 1.4, c = yak ? 0x2a211d : [0xe8e0d2, 0x8a5a36, 0x33302e][rnd() * 3 | 0], f = (x, y, z, sx, sy, sz, k = c, rx = 0) => { const cs = Math.cos(a), sn = Math.sin(a); B.add(hide, K.sph, mat4(o.x + x * cs + z * sn, o.y + y, o.z - x * sn + z * cs, a, sx, sy, sz, rx), k); };
      f(0, 0.5, 0, 0.55, 0.52, 1.05); f(0, 0.85, 0.75, 0.3, 0.42, 0.38, c, 0.6); f(0, 1.18, 1.18, 0.22, 0.22, 0.38); f(0, 1.1, 1.48, 0.16, 0.14, 0.14, 0xd8a08e); for (const s of [-1, 1]) { f(s * 0.32, 1.28, 1.02, 0.18, 0.07, 0.1); f(s * 0.2, 1.48, 1.02, 0.05, 0.2, 0.05, 0xe8dfc8); f(s * 0.45, 0.18, 0.7, 0.16, 0.16, 0.42); f(s * 0.45, 0.18, -0.5, 0.18, 0.18, 0.5); } f(0, 0.82, -0.05, 0.3, 0.3, 0.3); if (yak) f(0, 0.35, 0, 0.72, 0.36, 1.0, 0x1b1512);
    };
    const offLine = (i, a) => (Tr.line[i] > 0 ? -1 : 1) * a;

    if (kind === 'city') {
      rowHouses(2, 2.6, 0.12, () => rnd() < 0.38 ? 'brick' : 'plaster', [2, 4]);
      scatter(1500, 24, (x, z) => { if (Math.hypot(x - hillX, z - hillZ) < 48) { if (rnd() < 0.9) tree(x, z, 1 + rnd() * 0.6); return; } const d = Tr.dist(x, z); if (rnd() < (d < 190 ? 0.8 : 0.35)) house(x, z, Math.round(rnd() * 4) * 1.571 + 0.2, 8 + rnd() * 5, 8 + rnd() * 5, 1 + (rnd() * 4 | 0), rnd() < 0.45 ? 'brick' : 'plaster', true); else tree(x, z, 0.9 + rnd() * 0.7); });
      for (const c of Tr.cuts) for (const s of [-1, 1]) for (let f = 4; f < c.len - 4;) { const w = 7 + rnd() * 5, d = 6 + rnd() * 1.5, p = c.q[Math.min(c.M, Math.round((f + w / 2) / c.ds))], o = s * (c.wall + 1 + d / 2 + rnd()), x = p.x + p.nx * o, z = p.z + p.nz * o; f += w + 0.6 + rnd() * 2; // back alleys
        if (Math.abs(Tr.find(x, z, p.mi, {}).d) < wall + 20 || Tr.cutDist(x, z) < c.wall + d / 2 + 0.4 || Math.hypot(x - hillX, z - hillZ) < 42) continue; house(x, z, Math.atan2(p.tx, p.tz) + s * Math.PI / 2, w, d, 1 + (rnd() * 3 | 0), rnd() < 0.55 ? 'brick' : 'plaster'); }
      const hy = W.ground(hillX, hillZ); stupa(hillX, hy - 1.5, hillZ, 1);
      // Dharahara in the middle of the ring
      { const y = W.ground(0, 0) - 1; for (let k = 0; k < 10; k++) B.add(plain, K.cyl, mat4(0, y + 2.9 + k * 5.6, 0, 0, 5 - k * 0.3, 5.6, 5 - k * 0.3), 0xf6f3ea); for (let k = 1; k < 10; k += 2) B.add(plain, K.cyl, mat4(0, y + 0.3 + k * 5.6, 0, 0, 5.4 - k * 0.3, 0.4, 5.4 - k * 0.3), 0xd8d2c4); B.add(gold, K.sph, mat4(0, y + 58.5, 0, 0, 2.6, 2.2, 2.6), 0xffc43a); B.add(gold, K.cone, mat4(0, y + 63, 0, 0, 0.5, 5, 0.5), 0xffc43a); }
      // overhead footbridges, each carrying the junction's name
      Tr.places.forEach((pl, k) => { if (k % 4 !== 1) { board(pl); return; } const i = pl.i, y = yawOf(i), c = along(i, 0); B.add(shiny, bx, mat4(c.x, c.y + 5.9, c.z, y, gw + 5, 0.4, 2.4), 0x2b6fa8); for (const s of [-1, 1]) { for (let j = 0; j <= 16; j++) { const o = along(i, (j / 16 - 0.5) * (gw + 5)); B.add(shiny, bx, mat4(o.x + q[i].tx * 1.15 * s, o.y + 6.7, o.z + q[i].tz * 1.15 * s, y, 0.07, 1.3, 0.07), 0xe8e4d8); } B.add(shiny, bx, mat4(c.x + q[i].tx * 1.15 * s, c.y + 7.35, c.z + q[i].tz * 1.15 * s, y, gw + 5, 0.1, 0.1), 0xe8e4d8); const o = along(i, s * (wall + 1.6)); B.add(shiny, bx, mat4(o.x, o.y + 2.8, o.z, y, 0.6, 6.4, 1.2), 0x2b6fa8); } board(pl, true); });
      for (let i = 4; i < N; i += 9) { let s = (i / 9 | 0) % 2 ? 1 : -1; { const e = along(i, s * (wall + 0.9)); if (!clearOf(e.x, e.z, 1.5)) s = -s; } const a = along(i, s * (wall + 0.9)), b = along(i, s * (wall - 1.8), 7.2); B.add(shiny, bx, mat4(a.x, a.y + 3.4, a.z, 0, 0.14, 7.6, 0.14), 0x8b9096); B.add(shiny, bx, K.rod(a.clone().setY(a.y + 7.1), b, 0.1), 0x8b9096); B.add(glowM, bx, mat4(b.x, b.y - 0.06, b.z, yawOf(i), 0.7, 0.1, 0.32), 0xffe3ad); nightGlow.push([b.x, b.y - 0.1, b.z, 3.4, 0xffc070]); W.pools = W.pools || []; W.pools.push(along(i, s * (half - 1.5), 0.05)); }
      for (let i = 12; i < N; i += 7) if (rnd() < 0.3) { const p = along(i, (rnd() < 0.5 ? 1 : -1) * (wall + 1.7)); if (clearOf(p.x, p.z, 2)) canopyPts.push([p.x, p.y - 0.5, p.z, 0.55 + rnd() * 0.2, 2 + rnd()]); } // jacaranda
      for (const k of [0.23, 0.47, 0.71]) { const i = k * N | 0; cow(obstacle(i, offLine(i, half - 1.4), 1.2, 'cow')); }
      // a small plane climbing out over Sinamangal
      const pl = new T.Group(), pb = new K.Batch(); pb.add(plain, K.sph, mat4(0, 0, 0, 0, 1.5, 1.5, 11), 0xf4f4f2); pb.add(plain, bx, mat4(0, 1.2, 1, 0, 24, 0.25, 2.4), 0xf4f4f2); pb.add(plain, bx, mat4(0, 2.6, -9.6, 0, 0.3, 4, 2), 0xc4161d); pb.add(plain, bx, mat4(0, 4.5, -10, 0, 8, 0.2, 1.5), 0xf4f4f2); for (const s of [-1, 1]) pb.add(plain, K.sph, mat4(s * 4.4, 0.8, 2.4, 0, 0.7, 0.7, 2), 0xc4161d); pb.build(pl, false, false); scene.add(pl);
      W.anim.push((t) => { const u = (t * 0.02) % 1; pl.position.set(120 + 260 * u, 50 + 190 * u, 700 - 1500 * u); pl.rotation.set(-0.12, Math.PI - 0.17, 0, 'YXZ'); });
    } else if (kind === 'lake') {
      const wg = new T.PlaneGeometry(x1 - x0 - 2 * MG, z1 - z0 - 2 * MG); wg.rotateX(-Math.PI / 2); const wa = W.water = RR.WATER.make(wg, tex.water, WY); wa.mesh.position.set(cx, WY, cz); scene.add(wa.mesh); W.anim.push(wa.tick);
      const east = (i) => q[i].x > 60 && q[i].z < 130;
      rowHouses(5, 2.6, 0.22, 'plaster', [1, 3], (i, s) => east(i) && !inside(q[i].x + q[i].nx * s * 30, q[i].z + q[i].nz * s * 30));
      scatter(950, 7, (x, z) => { if (!inside(x, z) || Tr.dist(x, z) < 20) tree(x, z, 0.8 + rnd() * 0.9, rnd() < 0.22 ? 1 : 0); });
      for (const c of Tr.cuts) if (!c.bridge) for (let k = 0; k < 90; k++) { const p = c.q[rnd() * c.M | 0], o = (rnd() < 0.5 ? -1 : 1) * (c.wall + 2.5 + rnd() * 10), x = p.x + p.nx * o, z = p.z + p.nz * o; if (Math.abs(Tr.find(x, z, p.mi, {}).d) > wall + 4 && Tr.cutDist(x, z) > c.wall + 2.2 && W.ground(x, z) > WY + 0.8) tree(x, z, 0.5 + rnd() * 0.45); } // a wood hides the lakeside path
      scatter(70, 30, (x, z) => { if (!inside(x, z) && Tr.dist(x, z) < 200) house(x, z, rnd() * 6, 7 + rnd() * 3, 7 + rnd() * 3, 1 + (rnd() * 2 | 0), 'plaster'); });
      // Tal Barahi: small two-roofed temple on its island
      { let ix = 110, iz = -28; B.add(plain, K.cyl, mat4(ix, WY - 0.4, iz, 0, 13, 1.8, 11), 0x8f8a7e); B.add(brickM, bx, mat4(ix, WY + 2.4, iz, 0, 6, 4, 6), 0x9d4a32); B.add(roof, K.pyr, mat4(ix, WY + 5.5, iz, 0, 11, 2.8, 11), 0x6b4a34); B.add(brickM, bx, mat4(ix, WY + 7, iz, 0, 3.4, 2, 3.4), 0x9d4a32); B.add(gold, K.pyr, mat4(ix, WY + 9, iz, 0, 6.6, 2.4, 6.6), 0xffc43a); B.add(gold, K.cone, mat4(ix, WY + 11, iz, 0, 0.35, 2.2, 0.35), 0xffc43a); for (let k = 0; k < 9; k++) { const a = k * 0.7; canopyPts.push([ix + Math.cos(a) * 9.5, WY, iz + Math.sin(a) * 8, 0.6 + rnd() * 0.35, rnd()]); } }
      for (let k = 0; k < 26; k++) { const x = cx + (rnd() - 0.45) * 460, z = cz + (rnd() - 0.5) * 220; if (!inside(x, z) || Tr.dist(x, z) < 42) continue; const bo = new T.Group(), b2 = new K.Batch(), c = [0xd42a20, 0x2457c5, 0xf2c230, 0x2e9a4a][k % 4]; b2.add(plain, K.sph, mat4(0, 0, 0, 0, 0.9, 0.55, 3.2), c); b2.add(plain, K.sph, mat4(0, 0.28, 0, 0, 0.72, 0.4, 2.8), 0x6b4a2c); for (const s of [-0.8, 0.9]) { b2.add(plain, K.sph, mat4(0, 0.85, s, 0, 0.26, 0.45, 0.2), [0xe5195e, 0xf4f1ea, 0x17857f][k % 3]); b2.add(plain, K.sph, mat4(0, 1.42, s, 0, 0.17, 0.19, 0.17), 0xa8744f); } b2.build(bo, false, true); bo.position.set(x, WY + 0.1, z); bo.rotation.y = rnd() * 6; scene.add(bo); W.anim.push((t) => { bo.position.y = WY + 0.1 + Math.sin(t + k) * 0.05; bo.rotation.z = Math.sin(t * 0.9 + k) * 0.04; }); }
      stupa(pagX, W.ground(pagX, pagZ) - 2, pagZ, 1.5);
      Tr.places.forEach((p) => board(p)); for (const f of [0.1, 0.36, 0.6, 0.85]) flagsAcross(f * N | 0);
      for (const k of [0.3, 0.55, 0.88]) { const i = k * N | 0; cow(obstacle(i, offLine(i, half - 1.3), 1.2, 'cow')); }
      // paragliders over Sarangkot
      for (let k = 0; k < 5; k++) { const g = new T.Group(), b3 = new K.Batch(); for (let j = -5; j <= 5; j++) b3.add(two, bx, mat4(j * 0.8, 4 - j * j * 0.07, 0, 0, 0.85, 0.12, 2, 0, -j * 0.14), [0xe5195e, 0xf2c230, 0x2457c5, 0xd8662a, 0x2e9a4a][k]); b3.add(plain, K.sph, mat4(0, -2.5, 0, 0, 0.35, 0.6, 0.35), 0x222222); b3.build(g, false, false); scene.add(g); W.anim.push((t) => { const a = t * 0.09 + k * 1.3; g.position.set(-60 + k * 50 + Math.cos(a) * 60, 105 + k * 14 + Math.sin(a * 0.7) * 10, -250 + Math.sin(a) * 50); g.rotation.set(0, -a, 0.3, 'YXZ'); }); }
    } else {
      const near = (i) => Tr.places.some((p) => Math.min(Math.abs(p.i - i), N - Math.abs(p.i - i)) < 24);
      rowHouses(3, 2.6, 0.25, 'mud', [1, 3], near);
      Tr.places.forEach((p) => board(p));
      const chorten = (x, z, s) => { const y = W.ground(x, z) - 0.4; B.add(plain, bx, mat4(x, y + 0.9 * s, z, 0, 3 * s, 1.8 * s, 3 * s), 0xf4efe4); B.add(plain, bx, mat4(x, y + 2 * s, z, 0, 2.3 * s, 0.6 * s, 2.3 * s), 0xa83a28); B.add(plain, K.sph, mat4(x, y + 2.8 * s, z, 0, 1.1 * s, 1 * s, 1.1 * s), 0xf8f4ea); B.add(plain, K.cone, mat4(x, y + 4.6 * s, z, 0, 0.45 * s, 2 * s, 0.45 * s), 0xe3a62a); };
      for (let i = 14; i < N; i += 29) { const s = rnd() < 0.5 ? 1 : -1, p = along(i, s * (wall + 11)); if (free(p.x, p.z, 8)) chorten(p.x, p.z, 1 + rnd() * 0.5); }
      for (const f of [0.08, 0.27, 0.5, 0.53, 0.56, 0.8]) flagsAcross(f * N | 0);
      for (let i = 0; i < N; i += 3) if (near(i) && rnd() < 0.5) { const s = rnd() < 0.5 ? 1 : -1, p = along(i, s * (wall + 15 + rnd() * 12)); if (free(p.x, p.z, 13)) tree(p.x, p.z, 0.9 + rnd() * 0.5, 2); } // poplars
      // Muktinath gompa: red walls, gold roof
      { const i = Tr.places.find((p) => p.en === 'Muktinath').i, s = inside(along(i, 40).x, along(i, 40).z) ? -1 : 1, p = along(i, s * 44), y = W.ground(p.x, p.z) - 1.5, a = yawOf(i); B.add(fm.mud, bx, mat4(p.x, y + 4.5, p.z, a, 16, 9, 12), 0xb0402c, facadeUV(16, 12, 3, 0, 0)); B.add(plain, bx, mat4(p.x, y + 9.4, p.z, a, 17, 0.9, 13), 0x5d1f16); B.add(fm.mud, bx, mat4(p.x, y + 11.4, p.z, a, 8, 3.4, 7), 0xb0402c, facadeUV(8, 7, 1, 0, 0)); B.add(gold, K.pyr, mat4(p.x, y + 14.6, p.z, a, 12, 3, 10.5), 0xffc43a); B.add(gold, K.cone, mat4(p.x, y + 17, p.z, 0, 0.4, 2.4, 0.4), 0xffc43a); }
      const rock = new T.IcosahedronGeometry(1, 1), rp = rock.attributes.position; for (let k = 0; k < rp.count; k++) { const s = 0.75 + 0.5 * noise(rp.getX(k) * 3 + 9, rp.getY(k) * 3 + rp.getZ(k) * 5); rp.setXYZ(k, rp.getX(k) * s, rp.getY(k) * s * 0.8, rp.getZ(k) * s); } rock.computeVertexNormals();
      scatter(520, 3, (x, z) => { const s = 0.4 + rnd() ** 3 * 3.4; if (Tr.dist(x, z) < wall + 2 + s * 1.5) return; B.add(rockM, rock, mat4(x, W.ground(x, z), z, rnd() * 6, s, s, s), [0x9a7a58, 0xb59470, 0x7d6650][rnd() * 3 | 0]); });
      scatter(500, 4, (x, z) => { if (W.ground(x, z) < 60) canopyPts.push([x, W.ground(x, z) - 0.9, z, 0.16 + rnd() * 0.14, 4]); });
      for (const k of [0.2, 0.44, 0.78]) { const i = k * N | 0; cow(obstacle(i, offLine(i, half - 1.3), 1.25, 'cow'), true); }
    }

    // potholes: off the racing line, but not by much
    const holeT = canvas(128, 128, (g) => { g.translate(64, 64); for (const [s, c] of [[1, 'rgba(25,22,20,.55)'], [0.82, '#211d1a'], [0.6, kind === 'desert' ? '#3b2d1f' : '#15181c']]) { g.fillStyle = c; g.beginPath(); for (let a = 0; a < 40; a++) { const t = a / 40 * 6.283, r = (44 + 14 * noise(Math.cos(t) * 2 + 5, Math.sin(t) * 2 + 5)) * s; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.fill(); } }, true, false);
    for (let k = 0; k < 9; k++) { const i = ((k + 0.5 + (rnd() - 0.5) * 0.5) / 9 * N) | 0; if (i < 25 || W.obstacles.some((o) => Math.abs(o.i - i) < 10)) continue; const d = Math.max(-half + 1.2, Math.min(half - 1.2, Tr.line[i] + (Tr.line[i] > 0 ? -1 : 1) * (2.4 + rnd() * 1.6))); decal(2.2, 2.4, holeT, i, d, 0.025); W.holes.push({ i, s: i * Tr.ds, d, r: 1.15 }); }

    // spectators along the start straight and at a few corners
    { const body = new T.SphereGeometry(1, 8, 6), n = 150, im = new T.InstancedMesh(body, new T.MeshStandardMaterial({ roughness: 0.9 }), n * 2), info = []; im.castShadow = true;
      const spots = [0, 0, 0.17, 0.33, 0.52, 0.68]; for (let k = 0; k < n; k++) { const i = Math.round(spots[k % 6] * N + (rnd() - 0.5) * 34), s0 = k % 12 < 6 ? 1 : -1, sw = wall + 1 + rnd() * 1.1, p0 = along(i, s0 * sw), p = clearOf(p0.x, p0.z, 0.8) ? p0 : along(i, -s0 * sw); info.push([p.x, p.y, p.z, rnd() * 6, 0.9 + rnd() * 0.15, yawOf(i)]); im.setColorAt(k * 2, col.set([0xe5195e, 0xf2c230, 0x2457c5, 0xf4f1ea, 0x2e9a4a, 0xd8662a, 0x6a3f8f, 0x17857f][rnd() * 8 | 0])); im.setColorAt(k * 2 + 1, col.set([0xa8744f, 0x8d5a3a, 0xc08a62][rnd() * 3 | 0])); }
      const upd = (t) => { info.forEach(([x, y, z, ph, s, a], k) => { const b = Math.max(0, Math.sin(t * 5 + ph)) * 0.16; im.setMatrixAt(k * 2, mat4(x, y + 0.82 * s + b, z, a, 0.27, 0.8 * s, 0.2)); im.setMatrixAt(k * 2 + 1, mat4(x, y + 1.66 * s + b, z, a, 0.15, 0.18, 0.16)); }); im.instanceMatrix.needsUpdate = true; }; upd(0); im.frustumCulled = false; scene.add(im); let f = 0; W.anim.push((t) => { if (++f % 2) upd(t); }); }

    // trees
    { const ico = new T.IcosahedronGeometry(1, 1), rough = new T.IcosahedronGeometry(1.08, 0), crown = (parts, ico_ = ico) => { const b = new K.Batch(), m = new T.MeshBasicMaterial(), g2 = new T.Group(); parts.forEach(([x, y, z, sx, sy]) => b.add(m, ico_, mat4(x, y, z, x * 3, sx, sy, sx))); const g = b.build(g2)[0].geometry, p = g.attributes.position, c = g.attributes.color; let y0 = 1e9, y1 = -1e9; for (let k = 0; k < p.count; k++) { y0 = Math.min(y0, p.getY(k)); y1 = Math.max(y1, p.getY(k)); } for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), n = noise(x * 2.3 + y * 1.7 + 20, z * 2.3 - y + 20) - 0.5; p.setXYZ(k, x + x * n * 0.35, y + n * 0.9, z + z * n * 0.35); const s = 0.45 + 0.6 * (y - y0) / (y1 - y0) + n * 0.5; c.setXYZ(k, s, s, s); } g.computeVertexNormals(); return g; };
      // planted in tiles, so those out of view cost nothing, and drawn with a simpler crown in the distance
      const put = (list, parts, trunkH, colf, tr) => {
        const cg = crown(parts), cl = crown(parts, rough), leaf = X(M({ roughness: 1, envMapIntensity: 0.4 }), 'leaf', 2.4, 1, 0.12), bark = X(new T.MeshStandardMaterial({ color: 0x5d4631, roughness: 1 }), 'bark', 1, 1), cells = new Map(), far = LITE ? 45 : 85;
        for (const e of list) { const key = Math.round(e[0] / 210) + ',' + Math.round(e[2] / 210); cells.has(key) ? cells.get(key).push(e) : cells.set(key, [e]); }
        cells.forEach((l) => {
          const box = new T.Box3(); l.forEach(([x, y, z, s]) => { box.expandByPoint(new T.Vector3(x - 4 * s, y, z - 4 * s)); box.expandByPoint(new T.Vector3(x + 4 * s, y + 13 * s, z + 4 * s)); }); const ball = box.getBoundingSphere(new T.Sphere());
          const make = (src, mat) => { const g = src === K.cyl6 ? src.clone() : new T.BufferGeometry(); if (src !== K.cyl6) for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.boundingSphere = ball; const m = new T.InstancedMesh(g, mat, l.length); m.castShadow = !LITE; scene.add(m); return m; };
          const a = make(cg, leaf), lo = make(cl, leaf), b = make(K.cyl6, bark); a.receiveShadow = true; l.forEach(([x, y, z, s, r], k) => { const m = mat4(x, y, z, r * 20, s, s * (0.9 + (r % 1) * 0.3), s).clone(); a.setMatrixAt(k, m); lo.setMatrixAt(k, m); b.setMatrixAt(k, mat4(x, y + trunkH * s / 2, z, 0, tr * s, trunkH * s, tr * s)); const c = colf(r); a.setColorAt(k, c); lo.setColorAt(k, c); });
          lo.visible = false; W.anim.push((t, cam) => { const near = cam.position.distanceTo(ball.center) - ball.radius < far; a.visible = near; lo.visible = !near; });
        });
      };
      const green = (r) => r === 4 ? col.set(0x6f7a45) : r >= 2 ? col.set(0x8f74d6) : col.set(kind === 'city' ? 0x5d8038 : 0x4b8a34).lerp(c2.set(0x91a83e), r * 0.5);
      put(canopyPts, [[0, 5.4, 0, 2.5, 2], [1.6, 4.5, 0.6, 1.7, 1.4], [-1.5, 4.7, 0.7, 1.7, 1.5], [0.2, 4.6, -1.6, 1.8, 1.5], [0.3, 6.6, 0.3, 1.6, 1.3]], 4.4, green, 0.28);
      const pine = coneTrees.filter((t) => kind !== 'desert'), pop = kind === 'desert' ? coneTrees : [];
      put(pine, [[0, 3.2, 0, 2, 1.4], [0, 5, 0, 1.6, 1.4], [0, 6.8, 0, 1.15, 1.4], [0, 8.4, 0, 0.6, 1.2]], 3, () => col.set(0x2f6238), 0.22);
      put(pop, [[0, 4, 0, 0.9, 2.6], [0.1, 6.6, 0, 0.8, 2.6], [0, 9, 0.1, 0.5, 2]], 3, (r) => col.set(0x9aa63a).lerp(c2.set(0xe0b23a), r * 0.8), 0.18); }

    B.build(scene);

    // night glows and light pools
    const sprites = (list, flat) => { const im = new T.InstancedMesh(K.plane, new T.MeshBasicMaterial({ map: tex.glow, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: flat ? 0.3 : 0.85, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), list.length); im.frustumCulled = false; scene.add(im); return im; };
    if (nightGlow.length) { const im = sprites(nightGlow); const m = new T.Matrix4(), v = new T.Vector3(); nightGlow.forEach((n, k) => im.setColorAt(k, col.set(n[4]))); W.anim.push((t, cam) => { nightGlow.forEach((n, k) => { m.compose(v.set(n[0], n[1], n[2]), cam.quaternion, new T.Vector3(n[3], n[3], 1)); im.setMatrixAt(k, m); }); im.instanceMatrix.needsUpdate = true; }); }
    if (W.pools) { const im = sprites(W.pools, true); W.pools.forEach((p, k) => { const i = T.MathUtils.euclideanModulo(4 + k * 9, N); im.setMatrixAt(k, mat4(p.x, p.y, p.z, yawOf(i), 12, 15, 1, -Math.PI / 2 - Math.atan(q[i].sl))); im.setColorAt(k, col.set(0xff9a48)); }); }

    // ---------- mountains on the horizon ----------
    const range = (r0, r1, hf, cf, rough = 0.95) => { const A = 640, Z = 26, P = [], CC = [], I = []; for (let j = 0; j <= Z; j++) for (let a = 0; a <= A; a++) { const t = a / A * Math.PI * 2, u = j / Z, r = r0 + (r1 - r0) * u, x = Math.sin(t) * r, z = -Math.cos(t) * r, pr = 1 - Math.abs(u * 2 - 1) ** 1.3, y = hf(a / A, x, z, pr, t); P.push(cx + x, y - 12, cz + z); const c = cf(y, x, z, pr); CC.push(c.r, c.g, c.b); if (j < Z && a < A) { const k = j * (A + 1) + a; I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(CC, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, X(M({ roughness: rough, fog: false, envMapIntensity: 0.4 }), kind !== 'desert' && r0 < 1000 ? 'leaf' : 'rock', r0 < 1000 ? 110 : 260, 0.5, 0, true)); scene.add(m); return m; };
    const north = (t, w) => ss(-1 + w, 1, Math.cos(t));
    const haze = sky.fog.clone();
    const hillC = kind === 'desert' ? 0xa17a54 : kind === 'city' ? 0x3a4f3c : 0x3f6b3a;
    range(760, 1500, (a, x, z, pr) => pr * (kind === 'desert' ? 250 : 170) * (0.35 + ridge(x / 420 + 3, z / 420, 5)) , (y, x, z) => col.set(hillC).lerp(c2.set(kind === 'desert' ? 0xcba67a : kind === 'city' ? 0x566048 : 0x7c8a50), fbm(x / 120, z / 120, 3) * 0.6).lerp(haze, 0.38));
    const peaks = kind === 'lake' ? [[0.02, 620, 0.085], [-0.4, 400, 0.17], [0.42, 400, 0.15], [0.62, 380, 0.1], [-0.72, 410, 0.12]] : kind === 'city' ? [[0.1, 230, 0.2], [-0.35, 260, 0.16], [0.5, 240, 0.18], [0.85, 210, 0.15]] : [[2.5, 520, 0.25], [-2.3, 620, 0.28], [0.5, 300, 0.3], [-0.9, 330, 0.3], [3.14, 380, 0.3]];
    range(1700, 2900, (a, x, z, pr, t) => { let h = (kind === 'desert' ? 190 : 70 + 190 * north(t, 0.5)); peaks.forEach(([p, ht, w]) => { let d = Math.abs(Math.atan2(Math.sin(t - p), Math.cos(t - p))); let b = Math.max(0, 1 - d / (w * 1.9)); h += ht * b ** 1.25; }); if (kind === 'lake') { const d = t > 3.14 ? t - 6.283 : t; h -= 70 * Math.exp(-(((d - 0.032) / 0.009) ** 2)); } return pr * h * (0.3 + 0.95 * ridge(x / 330 + 7, z / 330 + 2, 6)) * 1.12; },
      (y, x, z) => { const n = fbm(x / 90, z / 90, 3) * 90; const snow = ss(130, 250, y + n - 40) * (1 - 0.75 * ss(0.6, 0.74, ridge(x / 110, z / 110, 4))); return col.set(0x5d6472).lerp(c2.set(0xdde6f0), snow).lerp(haze, kind === 'city' ? 0.3 : 0.24); }, 0.8);
    const fl = new T.Mesh(new T.CircleGeometry(3000, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: col.set(hillC).getHex(), roughness: 1 })); fl.position.set(cx, -14, cz); scene.add(fl);

    // cut big surfaces (ground, road, walls, hills) into tiles that share their points, so the parts out of view are skipped
    for (const m of [...scene.children]) {
      const g = m.geometry; if (!m.isMesh || m.isInstancedMesh || !g.index || !m.material.isMeshStandardMaterial || g.index.count < 6000 || (W.water && m === W.water.mesh)) continue;
      g.computeBoundingSphere(); const size = Math.max(260, g.boundingSphere.radius / 2.5), I = g.index.array, p = g.attributes.position, cells = new Map();
      for (let k = 0; k < I.length; k += 3) { const key = Math.round(p.getX(I[k]) / size) * 1000 + Math.round(p.getZ(I[k]) / size); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(I[k], I[k + 1], I[k + 2]); }
      const v = new T.Vector3(); cells.forEach((l) => { const t = new T.BufferGeometry(), box = new T.Box3(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex(l); for (const k of l) box.expandByPoint(v.fromBufferAttribute(p, k)); t.boundingSphere = box.getBoundingSphere(new T.Sphere()); const o = new T.Mesh(t, m.material); o.position.copy(m.position); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.renderOrder = m.renderOrder; scene.add(o); }); scene.remove(m);
    }
    scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh && o.parent === scene && o !== dome) o.matrixAutoUpdate = !o.geometry.boundingSphere; });

    W.update = function (t, focus, cam) {
      dome.position.copy(cam.position); su.t.value = t;
      const g = 150 / (LITE ? 1024 : 1536) * 4; sun.target.position.set(Math.round(focus.x / g) * g, focus.y, Math.round(focus.z / g) * g); sun.position.copy(sun.target.position).addScaledVector(sunV, 320);
      for (const f of W.anim) f(t, cam);
    };
    W.dispose = function () { if (W.water) W.water.dispose(); const keep = new Set([K.box, K.cyl, K.cyl6, K.cone, K.sph, K.pyr, K.plane]); scene.traverse((o) => { if (o.userData.car) return; if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); const ms = o.material ? [].concat(o.material) : []; ms.forEach((m) => m.dispose()); if (o.isInstancedMesh) o.dispose(); }); own.forEach((t) => t.dispose()); sun.dispose(); rt.dispose(); };
    return W;
  };
})();
