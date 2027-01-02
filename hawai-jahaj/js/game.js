// Hawai Jahaj: flight model, missions, input and cameras. Positions are kilometres here and
// metres in the scene. Distance runs KMAX times faster than real at cruise and eases to KMIN
// near the ground, so crossings are short but takeoffs and landings feel their true size.
(function () {
  const HJ = window.HJ, W = HJ.W, N = window.NEPAL, R = HJ.R, T = HJ.T;
  const KMIN = 3, KMAX = 12, D2R = Math.PI / 180, M = 1000;
  const PLANES = {
    atr: { key: 'atr', vs0: 175, flapK: 22, vmax: 520, A: 58, roll: 1.2, pitch: 0.42 },
    otter: { key: 'otter', vs0: 110, flapK: 14, vmax: 310, A: 52, roll: 1.5, pitch: 0.5 }
  };
  const A = (code) => W.RWY.find((r) => r.code === code);
  const MISSIONS = [
    { id: 'ktm-pkr', from: 'KTM', to: 'PKR', plane: 'atr', par: 240, tod: 'morning' },
    { id: 'pkr-jmo', from: 'PKR', to: 'JMO', plane: 'otter', par: 300, tod: 'noon', wps: [[83.63, 28.47, 'Kali Gandaki', 'कालीगण्डकी', 3.6], [83.655, 28.695, 'Marpha', 'मार्फा', 3.6]] },
    { id: 'ktm-lua', from: 'KTM', to: 'LUA', plane: 'otter', par: 330, tod: 'morning', wps: [[86.45, 27.62, 'Dudh Koshi', 'दूधकोशी', 4.6]] },
    { id: 'mtn', from: 'KTM', to: 'KTM', plane: 'atr', par: 400, tod: 'dawn', wps: [[86.75, 27.9, 'Everest view', 'सगरमाथा दृश्य', 7.4]] },
    { id: 'bir-ktm', from: 'BIR', to: 'KTM', plane: 'atr', par: 290, tod: 'sunset', wps: [[86.0, 27.25, 'Sindhuli', 'सिन्धुली', 3.4]] }
  ];

  let scene, over, camera, plane = null, deck = null, guide, crashT = 0, sm = 1 / 60, last = 0;
  const S = {}; // flight state
  const G = { MISSIONS, PLANES, S, running: false, paused: false, loading: false, cam: 0, manual: false, onEnd: null, onEvent: null, menuAt: 'KTM', menuTod: 'morning' };
  const keys = {};
  G.touch = { pitch: 0, roll: 0 };
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  G.init = async function (canvas, progress) {
    if (!R.init(canvas)) return false;
    scene = R.scene; camera = R.camera; over = new THREE.Scene(); scene.add(camera);
    const phone = matchMedia('(pointer: coarse)').matches; G.phone = phone;
    G.setQuality(HJ.D.q || 0, true); progress(0.05);
    const [A] = await Promise.all([fetch('data/airports.json?v=2').then((r) => r.json()), T.load(progress)]);
    R.buildMaps(); progress(0.65); T.start(scene); W.setAirports(A); guide = W.build(scene, over); progress(0.8);
    setTime('morning'); progress(0.9);
    warmUp();
    window.addEventListener('resize', () => R.resize());
    G.menuCam = true; last = performance.now(); requestAnimationFrame(loop);
    return true;
  };
  // Draw one of everything behind the loading screen so nothing has to be prepared in mid-air. These
  // materials are never disposed: they keep the shader programs alive when an aircraft is thrown away.
  function warmUp() {
    const w = W.warm(), a = HJ.P.build('atr'), b = HJ.P.build('otter'), d = HJ.P.cockpit('atr');
    camera.position.set(0, 3000, 0);
    camera.lookAt(0, 3000, -100);
    w.add(a, b, d);
    w.position.set(0, 3000, -90);
    w.traverse((o) => { o.frustumCulled = false; });
    scene.add(w);
    T.update(0.016, camera.position, null);
    T.finishLocal(camera.position);
    R.aimSun(w.position);
    guide.grp.visible = true;
    guide.grp.traverse((o) => { o.frustumCulled = false; });
    for (let i = 0; i < 2; i++) R.render(scene, camera, over);
    scene.remove(w);
    R.cut();
  }
  // 0 = automatic: starts high on a computer, medium on a phone, and steps down if frames run long
  G.setQuality = function (q, first) { const a = q <= 0, v = q ? Math.abs(q) : G.phone ? 1 : 3; R.setQuality(v, a); W.setQuality(v); T.setQuality(v); if (!first) W.clearNear(); };
  let tod = ''; function setTime(n) { if (tod === n) return; tod = n; R.setTime(n); W.lampMat.uniforms.uK.value = n === 'noon' || n === 'morning' ? 0.35 : 1; T.dirty = true; }

  // Take the aircraft away: a new one is built for every flight, so its memory has to be handed back.
  function clearAircraft() {
    clearTimeout(crashT); // a crash result still on its way must not end the next flight
    for (const o of [plane, deck]) {
      if (!o) continue;
      scene.remove(o);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (o === deck && m.material.map) m.material.map.dispose(); // the instrument panel; the liveries are shared
        m.material.dispose();
      });
    }
    plane = deck = null;
  }

  G.start = function (m) {
    clearAircraft();
    const P = PLANES[m.plane];
    plane = HJ.P.build(m.plane); scene.add(plane); deck = HJ.P.cockpit(m.plane); deck.visible = false; scene.add(deck);
    const from = A(m.from), to = A(m.to);
    const wps = (m.wps || []).map((w) => { const p = N.project(w[0], w[1]); return { x: p.x, z: p.z, y: w[4], name: w[2], ne: w[3], done: false }; });
    const firstT = wps[0] || to;
    let dirS = (from.dx * (firstT.x - from.x) + from.dz * (firstT.z - from.z)) >= 0 ? 1 : -1;
    if (from.code === 'LUA') dirS = -1;                      // Lukla: always down the slope, into the valley
    const lastFrom = wps.length ? wps[wps.length - 1] : from;
    let endL = (to.dx * (to.x - lastFrom.x) + to.dz * (to.z - lastFrom.z)) >= 0 ? 1 : -1;
    endL = { LUA: 1, KTM: -1, SKH: 1, JMO: 1 }[to.code] || endL; // hills leave these fields one way in; Lukla is always landed uphill
    Object.assign(S, {
      m, P, from, to, wps, wpi: 0, endL,
      x: from.x - from.dx * dirS * (from.len / 2 - 0.05), z: from.z - from.dz * dirS * (from.len / 2 - 0.05), y: from.y,
      psi: (from.hdg + (dirS < 0 ? 180 : 0)) * D2R, th: 0, ph: 0, gam: 0, spd: 0, thr: 0, flaps: 1, gear: 1, gearT: 1, brake: false, brakeLatch: false,
      ground: true, phase: 'roll', t: 0, vs: 0, stall: false, touch: null, liftT: -9, lastCam: null, k: KMIN, ended: false, why: null, inP: 0, inR: 0, inY: 0, shake: 0, agl: 0, y0agl: 0, lookX: 0, lookY: 0, lookT: 0, camYaw: 0, camTh: 0, camPh: 0
    });
    S.y = W.groundY(S.x, S.z) + plane.userData.gearDrop / M; S.camYaw = S.psi;
    guide.set(to, endL, wps[0]); setTime(m.tod || 'morning'); T.shared.uCloudShade.value = 1;
    G.running = true; G.paused = false; G.menuCam = false; G.loading = true; G.loadT = 0; R.cut();
    if (G.onEvent) G.onEvent('start');
  };
  G.stop = function () { G.running = false; G.loading = false; G.menuCam = true; clearAircraft(); R.cut(); };

  // ---------- input ----------
  const isTyping = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    keys[e.code] = true;
    if (!G.running || G.loading || G.paused) return;
    const c = e.code;
    if (!e.repeat) { // holding the key down must not toggle again and again
      if (c === 'KeyG') G.toggleGear();
      else if (c === 'KeyF') G.cycleFlaps();
      else if (c === 'KeyC') G.cycleCam();
      else if (c === 'KeyB') S.brakeLatch = !S.brakeLatch;
    }
    // Ctrl is throttle down, so Ctrl + S and the like must not open browser dialogs
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c) || (e.ctrlKey && /^Key[WASDQEFGBC]$/.test(c))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  G.toggleGear = function () {
    if (S.P === PLANES.otter) { G.emit('fixedGear'); return; }
    if (S.ground && S.gear) return;
    S.gear = S.gear ? 0 : 1; G.emit('gear');
  };
  G.cycleFlaps = function () { S.flaps = (S.flaps + 1) % 3; G.emit('flaps'); };
  G.cycleCam = function () { G.cam = (G.cam + 1) % 4; R.cut(); G.emit('cam'); };
  G.emit = function (e, d) { if (G.onEvent) G.onEvent(e, d); };

  // drag anywhere to look around; the view drifts back by itself
  G.look = function (dx, dy) { if (!G.running) return; S.lookX = Math.max(-3.1, Math.min(3.1, S.lookX - dx * 0.005)); S.lookY = Math.max(-0.5, Math.min(1.1, S.lookY + dy * 0.004)); S.lookT = 2.2; };

  // ---------- flight model ----------
  function step(dt) {
    const P = S.P;
    S.t += dt;
    const kPitch = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); // S/down = nose up (pull back)
    const kRoll = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const kYaw = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    const pitchIn = Math.max(-1, Math.min(1, kPitch + G.touch.pitch));
    const rollIn = Math.max(-1, Math.min(1, kRoll + G.touch.roll));
    const thrUp = keys.ShiftLeft || keys.ShiftRight || keys.Equal || keys.NumpadAdd || keys.KeyR;
    const thrDn = keys.ControlLeft || keys.ControlRight || keys.Minus || keys.NumpadSubtract || keys.KeyX;
    if (thrUp) S.thr = Math.min(1, S.thr + dt * 0.6);
    if (thrDn) S.thr = Math.max(0, S.thr - dt * 0.6);
    S.brake = !!(keys.KeyB || keys.Space || S.brakeLatch);
    S.gearT += ((S.gear ? 1 : 0) - S.gearT) * Math.min(1, dt * 0.9);
    if (thrUp || thrDn) S.brakeLatch = S.brakeLatch && !thrUp;
    S.inP += (pitchIn - S.inP) * Math.min(1, dt * 9); S.inR += (rollIn - S.inR) * Math.min(1, dt * 9); S.inY += (kYaw - S.inY) * Math.min(1, dt * 9);
    const gNow = W.groundY(S.x, S.z); S.agl = (S.y - gNow) * M; S.y0agl = S.agl;
    let kT = S.ground ? KMIN : KMIN + (KMAX - KMIN) * smooth(180, 1500, S.agl);
    if (!S.ground && S.wpi >= S.wps.length) { const d = Math.hypot(S.x - S.to.x, S.z - S.to.z); if (S.t > 20 && S.y - S.to.y < 1.3) kT = Math.min(kT, KMIN + (KMAX - KMIN) * smooth(3, 13, d)); }
    S.k += (kT - S.k) * Math.min(1, dt * 0.9);
    const vs = P.vs0 - S.flaps * P.flapK;
    const gearDrag = S.P === PLANES.otter ? 0.1 : 0.25 * S.gearT;
    const drag = P.A * Math.pow(S.spd / P.vmax, 2) * (1 + 0.3 * S.flaps + gearDrag);
    let dv = P.A * S.thr - drag - 170 * Math.sin(S.gam);
    if (S.ground) { dv -= (S.brake ? 62 : 2.5) * (S.spd > 0.5 ? 1 : 0); dv *= 0.42; }
    S.spd = Math.max(0, S.spd + dv * dt);
    const vg = S.spd / 3600 * S.k;
    const ud = plane.userData;
    if (S.ground) {
      const canRotate = S.spd > vs * 0.85;
      S.th += (S.inP > 0 ? S.inP * 0.22 : S.inP * 0.4) * dt; S.th = Math.max(0, Math.min(canRotate ? 0.16 : 0, S.th));
      S.ph *= Math.max(0, 1 - dt * 6);
      S.psi += (S.inY * 0.45 + S.inR * 0.22) * dt * Math.min(1, S.spd / 30) * (1 - 0.55 * Math.min(1, S.spd / 160));
      S.gam = 0; S.vs = 0;
      S.x += Math.sin(S.psi) * vg * dt; S.z -= Math.cos(S.psi) * vg * dt;
      S.y = W.groundY(S.x, S.z) + ud.gearDrop / M;
      S.stall = false;
      if (S.phase === 'roll' && S.spd > vs * 1.02 && S.th > 0.03) { S.ground = false; S.phase = 'air'; S.liftT = S.t; S.gam = Math.max(0, (W.groundY(S.x + Math.sin(S.psi) * 0.05, S.z - Math.cos(S.psi) * 0.05) - W.groundY(S.x, S.z)) / 0.05); G.emit('liftoff'); }
      if (S.phase === 'landed' && S.spd < 12) end(true);
      // ran off the runway into rough ground at speed
      if (S.spd > 60 && !W.onRunway(S.x, S.z, 0.35) && S.t > 1) {
        const gy = W.groundY(S.x, S.z), ahead = W.groundY(S.x + Math.sin(S.psi) * 0.05, S.z - Math.cos(S.psi) * 0.05);
        if (Math.abs(ahead - gy) > 0.012 || T.waterAt(S.x * M, S.z * M) > 0.5) crash('overrun'); S.shake = Math.max(S.shake, 0.5);
      }
    } else {
      S.th += S.inP * P.pitch * dt;
      S.ph += S.inR * P.roll * dt;
      if (!rollIn) S.ph -= S.ph * 0.6 * dt;
      S.ph = Math.max(-1.15, Math.min(1.15, S.ph));
      const lift = Math.min(1.25, Math.pow(S.spd / vs, 2));
      S.stall = S.spd < vs;
      if (S.stall) S.th -= (1 - lift) * 0.9 * dt;
      S.th = Math.max(-0.7, Math.min(0.6, S.th));
      const target = S.th - (1 - Math.min(1, lift)) * 0.7 - (1 - Math.cos(S.ph)) * 0.35;
      S.gam += (target - S.gam) * Math.min(1, dt * 2.5);
      S.psi += (Math.tan(S.ph) * 9.8 / Math.max(25, S.spd / 3.6) * 2 + kYaw * 0.1) * dt;
      S.x += Math.sin(S.psi) * Math.cos(S.gam) * vg * dt; S.z -= Math.cos(S.psi) * Math.cos(S.gam) * vg * dt;
      S.y += Math.sin(S.gam) * vg * dt;
      S.vs = Math.sin(S.gam) * S.spd / 3.6; // m/s, real
      const B = W.bounds;
      if (S.x < B.X0 + 5 || S.x > B.X1 - 5 || S.z < B.Z0 + 5 || S.z > B.Z1 - 5) { S.psi += Math.PI; S.x = Math.max(B.X0 + 6, Math.min(B.X1 - 6, S.x)); S.z = Math.max(B.Z0 + 6, Math.min(B.Z1 - 6, S.z)); G.emit('edge'); }
      if (S.y > 11) S.y = 11;
      const gy = W.groundY(S.x, S.z), bottom = S.y - (ud.fixedGear ? ud.gearDrop : ud.belly + (ud.gearDrop - ud.belly) * S.gearT) / M;
      if (bottom <= gy) { if (S.t - S.liftT < 3 && S.vs > -1 && W.onRunway(S.x, S.z, 0.1)) S.y += gy - bottom; else touchdown(gy); }
    }
    // waypoints
    const w = S.wps[S.wpi];
    if (w && Math.hypot(S.x - w.x, S.z - w.z) < 5) {
      w.done = true; S.wpi++; G.emit('wp', w);
      const nw = S.wps[S.wpi];
      guide.set(S.to, S.endL, nw);
    }
  }
  function touchdown(gy) {
    const r = W.onRunway(S.x, S.z, 0.15);
    const gearOk = S.P === PLANES.otter || S.gearT > 0.9;
    const vs = -S.vs;
    let ali = 0;
    if (r) { const d = Math.abs(((S.psi / D2R - r.hdg) % 180 + 540) % 180 - 90); ali = 90 - d; }
    if (r && gearOk && vs < 5.5 && Math.abs(S.ph) < 0.35 && S.th > -0.2 && ali < 25) {
      S.ground = true; S.phase = 'landed';
      S.touch = { vs, rating: vs < 2 ? 'butter' : vs < 3.5 ? 'firm' : 'hard', r, center: Math.abs(W.rwLocal(r, S.x, S.z).c) };
      S.y = gy + plane.userData.gearDrop / M; S.gam = 0; S.th = Math.max(0, S.th);
      S.thr = Math.min(S.thr, 0.1);
      S.shake = 0.5 + vs * 0.35; G.emit('touchdown', S.touch);
    } else {
      crash(!r ? 'terrain' : !gearOk ? 'gear' : vs >= 5.5 ? 'hard' : 'attitude');
    }
  }
  function crash(why) {
    S.phase = 'crashed'; S.why = why; S.spd = 0; G.emit('crash', why);
    S.shake = 3; boom();
    crashT = setTimeout(() => end(false), 1600);
  }
  function end(ok) {
    if (S.ended) return; S.ended = true;
    const okDest = ok && S.touch && S.touch.r === S.to && S.wpi >= S.wps.length;
    const res = { ok: okDest, landed: ok, at: S.touch && S.touch.r, rating: S.touch && S.touch.rating, vs: S.touch && S.touch.vs, t: S.t, why: S.why, m: S.m };
    if (okDest) {
      const bonus = { butter: 600, firm: 350, hard: 100 }[res.rating];
      res.score = Math.round(1000 + bonus + Math.max(0, S.m.par - S.t) * 4 + Math.max(0, 1 - S.touch.center / 0.03) * 150);
      res.stars = 1 + (res.rating !== 'hard' ? 1 : 0) + (res.rating !== 'hard' && S.t <= S.m.par ? 1 : 0);
    } else { res.score = 0; res.stars = 0; }
    G.running = false;
    if (G.onEnd) G.onEnd(res);
  }

  // ---------- crash: a fireball that turns to smoke ----------
  let puffs = null;
  function boom() {
    const n = 46, p = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, u = Math.random();
      v.push([Math.cos(a) * (3 + 16 * u), 5 + 20 * Math.random(), Math.sin(a) * (3 + 16 * u)]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, h: { value: innerHeight } }, vertexShader: 'uniform float t, h; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(600., h * (7. + t * 11.) / -m.z); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform float t; void main(){ float r = length(gl_PointCoord - .5) * 2., a = pow(max(0., 1. - r), 1.4); vec3 c = mix(vec3(9., 3.2, .7), vec3(.045, .042, .04), smoothstep(.15, .9, t)); gl_FragColor = vec4(c, a * .5 * (1. - smoothstep(1.2, 2.6, t))); }' });
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    o.position.set(S.x * M, S.y * M, S.z * M);
    scene.add(o);
    puffs = { o, v, t: 0 };
    if (plane) plane.visible = false;
  }
  function puffStep(dt) {
    if (!puffs) return;
    const f = puffs;
    f.t += dt;
    const a = f.o.geometry.attributes.position;
    for (let i = 0; i < f.v.length; i++) {
      const q = f.v[i], k = Math.exp(-dt * 1.1);
      q[0] *= k;
      q[2] *= k;
      q[1] = q[1] * k + 5 * dt;
      a.array[i * 3] += q[0] * dt;
      a.array[i * 3 + 1] += q[1] * dt;
      a.array[i * 3 + 2] += q[2] * dt;
    }
    a.needsUpdate = true;
    f.o.material.uniforms.t.value = f.t;
    if (f.t > 2.7) { scene.remove(f.o); f.o.geometry.dispose(); f.o.material.dispose(); puffs = null; }
  }

  // ---------- cameras ----------
  const V3 = THREE.Vector3, pp = new V3(), look = new V3(), fly = new V3(), qB = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  let menuA = 0.6, fov = 60, clockT = 0; const vel = { x: 0, z: 0 };
  const setFov = (f, near) => { const p = innerWidth < innerHeight ? 14 : 0; if (Math.abs(camera.fov - f - p) > 0.02 || camera.near !== near) { camera.fov = f + p; camera.near = near; camera.updateProjectionMatrix(); } };
  const above = (v, h) => { const g = T.heightAt(v.x, v.z) + h; if (v.y < g) v.y = g; };
  function updateCamera(dt) {
    camera.up.set(0, 1, 0);
    if (!plane || G.menuCam) {
      const v = MENU[G.menuAt] || MENU.KTM, p = N.project(v[0], v[1]); menuA += dt * 0.018; const a = v[3] + Math.sin(menuA) * 0.35, d = v[4] * M;
      camera.position.set(p.x * M - Math.sin(a) * d, v[2], p.z * M + Math.cos(a) * d); above(camera.position, 350);
      const l = N.project(v[5], v[6]); look.set(l.x * M, v[7], l.z * M); camera.lookAt(look); setFov(50, 4); vel.x = vel.z = 0; return;
    }
    S.shake *= Math.exp(-dt * 3.2); const rum = S.ground ? Math.min(1, S.spd / 140) * 0.10 : 0.012 + (S.stall ? 0.35 : 0), sh = S.shake + rum, n = (f, o) => Math.sin(clockT * f + o) * Math.sin(clockT * f * 0.61 + o * 2.1);
    pp.set(S.x * M, S.y * M, S.z * M); plane.position.copy(pp); plane.rotation.set(S.th + n(31, 1) * sh * 0.004, -S.psi, -S.ph + n(27, 4) * sh * 0.005);
    const v = S.spd / 3.6 * S.k; vel.x = Math.sin(S.psi) * v; vel.z = -Math.cos(S.psi) * v;
    if ((S.lookT -= dt) < 0) { const k = Math.exp(-dt * 2.2); S.lookX *= k; S.lookY *= k; }
    let dy = S.psi - S.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); S.camYaw += dy * Math.min(1, dt * 2.6); S.camTh += (S.th * 0.55 - S.camTh) * Math.min(1, dt * 2.4); S.camPh += (S.ph - S.camPh) * Math.min(1, dt * 2.2);
    const L = plane.userData.len; plane.visible = G.cam !== 1 && S.phase !== 'crashed'; deck.visible = G.cam === 1 && S.phase !== 'crashed'; document.body.classList.toggle('incab', G.cam === 1);
    if (G.cam === 0) {
      const back = L * (1.30 + 0.45 * Math.min(1, S.spd / S.P.vmax)), yaw = S.camYaw + S.lookX, el = 0.17 - S.camTh * 0.75 + S.lookY;
      camera.position.set(pp.x - Math.sin(yaw) * Math.cos(el) * back, pp.y + Math.sin(el) * back + L * 0.06, pp.z + Math.cos(yaw) * Math.cos(el) * back); above(camera.position, 2.2);
      look.set(pp.x + Math.sin(yaw) * L * 0.55, pp.y + L * 0.13, pp.z - Math.cos(yaw) * L * 0.55); camera.lookAt(look); camera.rotateZ(-S.camPh * 0.22);
      fov += (56 + 9 * Math.min(1, S.spd / S.P.vmax) + (S.k - KMIN) * 0.35 - fov) * Math.min(1, dt * 2); setFov(fov, 2);
    } else if (G.cam === 1) {
      plane.updateMatrixWorld(true); camera.position.copy(plane.userData.eye).applyMatrix4(plane.matrixWorld); deck.position.copy(camera.position); deck.quaternion.copy(plane.quaternion); deck.userData.update(S, G.info(), dt);
      E.set(-0.10 + S.lookY * -0.6, S.lookX * 0.8, 0); camera.quaternion.copy(plane.quaternion).multiply(qB.setFromEuler(E)); setFov(66, 0.12);
    } else if (G.cam === 2) {
      S.orb = (S.orb || 0) + dt * 0.16; const a = S.orb + S.lookX, d = L * 1.75; camera.position.set(pp.x + Math.cos(a) * d, pp.y + L * (0.28 + 0.22 * Math.sin(S.orb * 0.7)) + S.lookY * d, pp.z + Math.sin(a) * d); above(camera.position, 2); camera.lookAt(pp); setFov(44, 2);
    } else { // fly-by: stand still in the air ahead and let the aircraft pass
      const ahead = Math.max(180, v * 2.4); if (S.lastCam !== 3 || (fly.distanceTo(pp) > ahead * 1.6 && (fly.x - pp.x) * vel.x + (fly.z - pp.z) * vel.z < 0) || fly.distanceTo(pp) > ahead * 3) { const sd = Math.random() < 0.5 ? -1 : 1, off = 28 + v * 0.10; fly.set(pp.x + Math.sin(S.psi) * ahead + Math.cos(S.psi) * off * sd, pp.y + Math.sin(S.gam) * ahead + (Math.random() - 0.3) * off * 0.5, pp.z - Math.cos(S.psi) * ahead + Math.sin(S.psi) * off * sd); above(fly, 5); R.cut(); }
      camera.position.copy(fly); camera.lookAt(pp); setFov(Math.max(7, Math.min(50, 2 * Math.atan(L * 1.5 / Math.max(1, fly.distanceTo(pp))) / D2R * 0.95)), 2);
    }
    if (sh > 0.002) { camera.rotateX(n(43, 0) * sh * 0.006); camera.rotateZ(n(37, 2) * sh * 0.005); }
    S.lastCam = G.cam;
  }
  // menu views: where, height, bearing, distance (km), and what to look at
  const MENU = {
    KTM: [85.345, 27.700, 2700, 0.05, 9, 85.40, 28.02, 2300], PKR: [83.985, 28.205, 1850, -0.10, 7, 83.945, 28.42, 2700], LUA: [86.73, 27.70, 4300, 0.35, 8, 86.86, 27.93, 4700],
    MTN: [86.86, 27.93, 7300, 0.55, 17, 86.94, 27.985, 7300], BIR: [87.27, 26.46, 900, -0.5, 5, 87.2, 26.8, 300]
  };

  const eye = new V3();
  function loop(now) {
    requestAnimationFrame(loop);
    if (G.manual) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    sm += (dt - sm) * 0.18;
    if (Math.abs(dt - sm) > 0.025) sm = dt;
    frame(Math.max(0.001, sm), true);
  }
  function frame(dt, draw) {
    const live = G.running && !G.paused && !G.loading;
    clockT += dt;
    R.U.uT.value += dt;
    if (live) { const n = Math.max(1, Math.ceil(dt * 100)); for (let i = 0; i < n && G.running && S.phase !== 'crashed'; i++) step(dt / n); }
    if (G.loading) {
      G.loadT += dt;
      if (G.loadT > 0.4 && (T.pending(S.x * M, S.z * M, 2500) === 0 || G.loadT > 20)) {
        T.flush();
        T.finishLocal(plane.position);
        if (S.ground) S.y = W.groundY(S.x, S.z) + plane.userData.gearDrop / M;
        W.clearNear();
        G.loading = false;
        if (S.onReady) { S.onReady(); S.onReady = null; }
        G.emit('ready');
      }
    }
    if (!G.paused || !G.running) { updateCamera(dt); if (plane && S.phase !== 'crashed') HJ.P.animate(plane, S, dt, clockT); puffStep(dt); }
    eye.copy(camera.position);
    T.update(dt, plane && !G.menuCam ? plane.position : eye, vel);
    const agl = eye.y - T.heightAt(eye.x, eye.z);
    W.update(eye, dt, agl);
    if (plane && !G.menuCam) R.aimSun(plane.position); else R.aimSun(eye);
    guide.grp.visible = !!plane && !G.menuCam && S.phase !== 'landed' && G.cam < 2;
    const dtx = R.depthTex();
    for (const m of guide.mats) { m.uniforms.tD.value = dtx; m.uniforms.uR.value.set(dtx.image.width, dtx.image.height); }
    if (guide.wp.visible) guide.wp.lookAt(plane ? plane.position : eye);
    W.lampMat.uniforms.uPx.value = dtx.image.height / (2 * Math.tan(camera.fov * D2R / 2));
    if (draw) R.render(scene, camera, over);
    if (G.onFrame) G.onFrame(dt);
  }
  G.setMenu = function (at, t) { if (at === G.menuAt && t === G.menuTod) return; G.menuAt = at; G.menuTod = t; if (G.menuCam) { setTime(t); R.cut(); } };
  G.light = setTime;
  G.backToMenu = function () { setTime(G.menuTod); };
  G.step = function (dt, n, draw) { for (let i = 0; i < n; i++) frame(dt, draw && i === n - 1); };
  // helpers for HUD
  G.info = function () {
    const tgt = S.wps[S.wpi] || S.to;
    const dx = tgt.x - S.x, dz = tgt.z - S.z;
    const brg = (Math.atan2(dx, -dz) / D2R + 360) % 360;
    const dist = Math.hypot(dx, dz);
    return { tgt, brg, dist, agl: S.ground ? 0 : S.agl - plane.userData.gearDrop, alt: S.y * 1000, hdg: ((S.psi / D2R) % 360 + 360) % 360, vsMin: S.P.vs0 - S.flaps * S.P.flapK };
  };
  G.A = A;
  HJ.G = G;
})();
// dev: HJ.G.place(lon, lat, altitude m, heading, camera, light) puts the aircraft anywhere
(function () { const G = window.HJ.G; G.place = function (lon, lat, alt, hdg, cam, tod, o) { const S = G.S, p = window.NEPAL.project(lon, lat); Object.assign(S, { x: p.x, z: p.z, y: alt / 1000, psi: hdg * Math.PI / 180, camYaw: hdg * Math.PI / 180, th: 0.03, gam: 0, ph: 0, spd: 330, thr: 0.62, gear: 0, gearT: 0, flaps: 0, ground: false, phase: 'air', k: 12, lastCam: null }, o || {}); G.cam = cam || 0; G.loading = true; G.loadT = 0; if (tod) G.light(tod); }; })();
