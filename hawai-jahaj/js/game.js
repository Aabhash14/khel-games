// Hawai Jahaj: renderer, flight model, missions, input and cameras.
(function () {
  const HJ = window.HJ, W = HJ.W, N = window.NEPAL;
  const K = 12; // travel time compression: displayed speeds are real, the map passes 12x faster
  const D2R = Math.PI / 180;
  const PLANES = {
    atr: { key: 'atr', vs0: 175, flapK: 22, vmax: 520, A: 58, roll: 1.2, pitch: 0.42 },
    otter: { key: 'otter', vs0: 110, flapK: 14, vmax: 310, A: 52, roll: 1.5, pitch: 0.5 }
  };
  const A = (code) => W.RWY.find((r) => r.code === code);
  const MISSIONS = [
    { id: 'ktm-pkr', from: 'KTM', to: 'PKR', plane: 'atr', par: 230 },
    { id: 'pkr-jmo', from: 'PKR', to: 'JMO', plane: 'otter', par: 200, wps: [[83.63, 28.47, 'Kali Gandaki', 'कालीगण्डकी', 3.6]] },
    { id: 'ktm-lua', from: 'KTM', to: 'LUA', plane: 'otter', par: 330, wps: [[86.45, 27.62, 'Dudh Koshi', 'दूधकोशी', 4.6]] },
    { id: 'mtn', from: 'KTM', to: 'KTM', plane: 'atr', par: 480, wps: [[86.75, 27.9, 'Everest view', 'सगरमाथा दृश्य', 7.4]] },
    { id: 'bir-ktm', from: 'BIR', to: 'KTM', plane: 'atr', par: 330, wps: [[86.0, 27.25, 'Sindhuli', 'सिन्धुली', 3.4]] }
  ];

  let renderer, scene, camera, plane = null, guide, clock;
  const S = {}; // flight state
  const G = { MISSIONS, PLANES, S, K, running: false, paused: false, cam: 0, manual: false, onEnd: null, onEvent: null };
  const keys = {};
  G.touch = { pitch: 0, roll: 0, active: false };

  G.init = function (canvas) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    } catch (e) { return false; }
    if (!renderer.getContext()) return false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = THREE.sRGBEncoding;
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbcd3e6, 25, 320);
    camera = new THREE.PerspectiveCamera(62, 1, 0.004, 3000);
    scene.add(new THREE.HemisphereLight(0xdfeeff, 0x5a6a48, 0.75));
    const sun = new THREE.DirectionalLight(0xfff1d8, 1.05); sun.position.set(0.5, 0.45, -0.3); scene.add(sun);
    W.buildTerrain(scene); W.buildFeatures(scene); W.buildSky(scene);
    guide = W.buildGuide(scene);
    clock = new THREE.Clock();
    resize(); window.addEventListener('resize', resize);
    // menu backdrop: slow orbit over Kathmandu valley toward the Himalaya
    G.menuCam = true;
    requestAnimationFrame(loop);
    return true;
  };
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 75 : 62; camera.updateProjectionMatrix();
  }

  G.start = function (m) {
    // m: {from, to, plane, wps, par, id}
    if (plane) scene.remove(plane);
    const P = PLANES[m.plane];
    plane = W.buildPlane(m.plane); scene.add(plane);
    const from = A(m.from), to = A(m.to);
    const wps = (m.wps || []).map((w) => { const p = N.project(w[0], w[1]); return { x: p.x, z: p.z, y: w[4] / 1000 * W.EX, name: w[2], ne: w[3], done: false }; });
    const firstT = wps[0] || to;
    let dirS = (from.dx * (firstT.x - from.x) + from.dz * (firstT.z - from.z)) >= 0 ? 1 : -1;
    if (from === to && !wps.length) dirS = 1;
    const lastFrom = wps.length ? wps[wps.length - 1] : from;
    const endL = (to.dx * (to.x - lastFrom.x) + to.dz * (to.z - lastFrom.z)) >= 0 ? 1 : -1;
    Object.assign(S, {
      m, P, from, to, wps, wpi: 0, endL,
      x: from.x - from.dx * dirS * (from.len / 2 - 0.06), z: from.z - from.dz * dirS * (from.len / 2 - 0.06), y: from.y,
      psi: (from.hdg + (dirS < 0 ? 180 : 0)) * D2R, th: 0, ph: 0, gam: 0, spd: 0, thr: 0, flaps: 1, gear: 1, gearT: 1, brake: false,
      ground: true, phase: 'roll', t: 0, vs: 0, stall: false, touch: null, lastCam: null, maxG: 0, camYaw: 0, msg: null, ended: false
    });
    S.y = W.groundY(S.x, S.z) + plane.userData.gearDrop;
    S.camYaw = S.psi;
    guide.set(to, endL, wps[0] ? { x: wps[0].x, y: wps[0].y, z: wps[0].z } : null);
    G.running = true; G.paused = false; G.menuCam = false;
    clock.getDelta();
    if (G.onEvent) G.onEvent('start');
  };
  G.stop = function () { G.running = false; G.menuCam = true; if (plane) { scene.remove(plane); plane = null; } };

  // ---------- input ----------
  const isTyping = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    keys[e.code] = true;
    if (!G.running) return;
    const c = e.code;
    if (c === 'KeyG') G.toggleGear();
    else if (c === 'KeyF') G.cycleFlaps();
    else if (c === 'KeyC') G.cycleCam();
    else if (c === 'KeyB') S.brakeLatch = !S.brakeLatch;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  G.toggleGear = function () {
    if (S.P === PLANES.otter) { G.emit('fixedGear'); return; }
    if (S.ground && S.gear) return;
    S.gear = S.gear ? 0 : 1; G.emit('gear');
  };
  G.cycleFlaps = function () { S.flaps = (S.flaps + 1) % 3; G.emit('flaps'); };
  G.cycleCam = function () { G.cam = (G.cam + 1) % 3; G.emit('cam'); };
  G.emit = function (e, d) { if (G.onEvent) G.onEvent(e, d); };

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
    const vs = P.vs0 - S.flaps * P.flapK;
    const gearDrag = S.P === PLANES.otter ? 0.1 : 0.25 * S.gearT;
    const drag = P.A * Math.pow(S.spd / P.vmax, 2) * (1 + 0.3 * S.flaps + gearDrag);
    let dv = P.A * S.thr - drag - 170 * Math.sin(S.gam);
    if (S.ground) dv -= (S.brake ? 58 : 2.5) * (S.spd > 0.5 ? 1 : 0);
    S.spd = Math.max(0, S.spd + dv * dt);
    const vg = S.spd / 3600 * K;
    const ud = plane.userData;
    if (S.ground) {
      const canRotate = S.spd > vs * 0.85;
      S.th += pitchIn * 0.5 * dt; S.th = Math.max(0, Math.min(canRotate ? 0.16 : 0, S.th));
      S.ph *= Math.max(0, 1 - dt * 6);
      S.psi += (kYaw * 0.5 + rollIn * 0.25) * dt * Math.min(1, S.spd / 30);
      S.gam = 0; S.vs = 0;
      S.x += Math.sin(S.psi) * vg * dt; S.z -= Math.cos(S.psi) * vg * dt;
      S.y = W.groundY(S.x, S.z) + ud.gearDrop;
      S.stall = false;
      if (S.phase === 'roll' && S.spd > vs * 1.02 && S.th > 0.03) { S.ground = false; S.phase = 'air'; G.emit('liftoff'); }
      if (S.phase === 'landed' && S.spd < 12) end(true);
      // ran off the runway into rough ground at speed
      if (S.spd > 60 && !W.onRunway(S.x, S.z, 0.35) && S.t > 1) {
        const gy = W.groundY(S.x, S.z), ahead = W.groundY(S.x + Math.sin(S.psi) * 0.05, S.z - Math.cos(S.psi) * 0.05);
        if (Math.abs(ahead - gy) > 0.01) crash('overrun');
      }
    } else {
      S.th += pitchIn * P.pitch * dt;
      S.ph += rollIn * P.roll * dt;
      if (!rollIn) S.ph -= S.ph * 0.5 * dt;
      S.ph = Math.max(-1.15, Math.min(1.15, S.ph));
      const lift = Math.min(1.25, Math.pow(S.spd / vs, 2));
      S.stall = S.spd < vs;
      if (S.stall) S.th -= (1 - lift) * 0.9 * dt;
      S.th = Math.max(-0.7, Math.min(0.6, S.th));
      const target = S.th - (1 - Math.min(1, lift)) * 0.7 - (1 - Math.cos(S.ph)) * 0.35;
      S.gam += (target - S.gam) * Math.min(1, dt * 2.5);
      S.psi += (Math.tan(S.ph) * 9.8 / Math.max(25, S.spd / 3.6) * 2 + kYaw * 0.1) * dt;
      S.x += Math.sin(S.psi) * Math.cos(S.gam) * vg * dt; S.z -= Math.cos(S.psi) * Math.cos(S.gam) * vg * dt;
      S.y += Math.sin(S.gam) * vg * W.EX * W.VF * dt;
      S.vs = Math.sin(S.gam) * S.spd / 3.6; // m/s, real
      const B = W.bounds;
      if (S.x < B.X0 + 5 || S.x > B.X1 - 5 || S.z < B.Z0 + 5 || S.z > B.Z1 - 5) { S.psi += Math.PI; S.x = Math.max(B.X0 + 6, Math.min(B.X1 - 6, S.x)); S.z = Math.max(B.Z0 + 6, Math.min(B.Z1 - 6, S.z)); G.emit('edge'); }
      if (S.y > 22) S.y = 22;
      const gy = W.groundY(S.x, S.z), bottom = S.y - (ud.fixedGear ? ud.gearDrop : ud.belly + (ud.gearDrop - ud.belly) * S.gearT);
      if (bottom <= gy) touchdown(gy);
    }
    // waypoints
    const w = S.wps[S.wpi];
    if (w && Math.hypot(S.x - w.x, S.z - w.z) < 7) {
      w.done = true; S.wpi++; G.emit('wp', w);
      const nw = S.wps[S.wpi];
      guide.set(S.to, S.endL, nw ? { x: nw.x, y: nw.y, z: nw.z } : null);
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
      S.y = gy + plane.userData.gearDrop; S.gam = 0; S.th = Math.max(0, S.th);
      S.thr = Math.min(S.thr, 0.1);
      G.emit('touchdown', S.touch);
    } else {
      crash(!r ? 'terrain' : !gearOk ? 'gear' : vs >= 5.5 ? 'hard' : 'attitude');
    }
  }
  function crash(why) {
    S.phase = 'crashed'; S.why = why; S.spd = 0; G.emit('crash', why);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fb.position.set(S.x, S.y, S.z); scene.add(fb); fire = { m: fb, t: 0 };
    if (plane) plane.rotation.z += 0.6;
    setTimeout(() => end(false), 1600);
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

  // ---------- cameras ----------
  const tmpV = new THREE.Vector3(), camPos = new THREE.Vector3(), look = new THREE.Vector3();
  let menuA = 0;
  function updateCamera(dt) {
    if (!plane || G.menuCam) {
      menuA += dt * 0.03;
      const k = A('KTM');
      camera.position.set(k.x + Math.sin(menuA) * 30, 9, k.z + 20 + Math.cos(menuA) * 12);
      camera.lookAt(k.x + 40, 5, k.z - 60);
      return;
    }
    plane.position.set(S.x, S.y, S.z);
    plane.rotation.set(S.th, -S.psi, -S.ph);
    plane.visible = G.cam !== 1;
    let dy = S.psi - S.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); S.camYaw += dy * Math.min(1, dt * 2.2);
    const fx = Math.sin(S.camYaw), fz = -Math.cos(S.camYaw);
    if (G.cam === 0) {
      const back = 0.085 + S.spd / 9000;
      camPos.set(S.x - fx * back, S.y + 0.024, S.z - fz * back);
      const gy = W.groundY(camPos.x, camPos.z) + 0.01; if (camPos.y < gy) camPos.y = gy;
      if (S.lastCam !== 0) camera.position.copy(camPos); else camera.position.lerp(camPos, Math.min(1, dt * 6));
      look.set(S.x + fx * 0.08, S.y + 0.012, S.z + fz * 0.08);
      camera.up.set(0, 1, 0); camera.lookAt(look);
    } else if (G.cam === 1) {
      plane.updateMatrixWorld(true);
      tmpV.set(0, 0.0012, -0.026); tmpV.applyMatrix4(plane.matrixWorld);
      camera.position.copy(tmpV); camera.quaternion.copy(plane.quaternion);
      camera.rotateX(-0.08);
    } else {
      S.orb = (S.orb || 0) + dt * 0.25;
      camPos.set(S.x + Math.cos(S.orb) * 0.22, S.y + 0.05 + Math.sin(S.orb * 0.7) * 0.03, S.z + Math.sin(S.orb) * 0.22);
      const gy = W.groundY(camPos.x, camPos.z) + 0.01; if (camPos.y < gy) camPos.y = gy;
      camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(S.x, S.y, S.z);
    }
    S.lastCam = G.cam;
  }

  let fire = null, labT = 1;
  let acc = 0, fpsT = 0, frames = 0, low = false;
  function loop() {
    requestAnimationFrame(loop);
    if (G.manual) return;
    const dt = Math.min(0.05, clock.getDelta());
    frame(dt, true);
    fpsT += dt; frames++;
    if (fpsT > 3) { const fps = frames / fpsT; if (fps < 32 && !low) { low = true; renderer.setPixelRatio(1); resize(); } fpsT = 0; frames = 0; }
  }
  function frame(dt, draw) {
    if (G.running && !G.paused && S.phase !== 'crashed') {
      acc += dt; const h = 1 / 120;
      while (acc >= h) { step(h); acc -= h; if (!G.running) break; }
    }
    if (plane && plane.userData && S.phase !== 'crashed') {
      const ud = plane.userData, rate = (0.4 + S.thr * 1.8) * 40;
      ud.props.forEach((p, i) => { p.rotation.z += rate * dt * (i ? 1 : -1); });
      const gs = ud.fixedGear ? 1 : S.gearT;
      ud.gear.scale.y = Math.max(0.01, gs); ud.gear.visible = gs > 0.05;
      const tt = performance.now() / 1000;
      ud.strobe.visible = (tt % 1.2) < 0.08; ud.beacon.visible = (tt % 1) < 0.5;
    }
    if (fire) {
      fire.t += dt; const k = fire.t / 1.6; fire.m.scale.setScalar(1 + k * 5); fire.m.material.opacity = Math.max(0, 1 - k);
      fire.m.material.color.setHSL(0.08 - k * 0.06, 1, 0.55 - k * 0.3);
      if (k >= 1) { scene.remove(fire.m); fire = null; }
    }
    if (HJ.borderWall) HJ.borderWall.material.uniforms.t.value = performance.now() / 1000;
    guide.pil.material.opacity = 0.18 + 0.08 * Math.sin(performance.now() / 300);
    guide.grp.visible = !!plane;
    updateCamera(dt);
    if (HJ.sky) HJ.sky.position.copy(camera.position);
    if (HJ.labels && (labT += dt) > 0.25) {
      labT = 0; const cp = camera.position, far = 70 + Math.max(0, cp.y) * 6;
      HJ.labels.forEach((l) => { const d = Math.hypot(l.s.position.x - cp.x, l.s.position.z - cp.z); l.s.visible = d < (l.big ? far * 1.8 : far); });
    }
    if (draw) renderer.render(scene, camera);
    if (G.onFrame) G.onFrame(dt);
  }
  G.step = function (dt, n, draw) { for (let i = 0; i < n; i++) frame(dt, draw && i === n - 1); };
  // helpers for HUD
  G.info = function () {
    const tgt = S.wps[S.wpi] || S.to;
    const dx = tgt.x - S.x, dz = tgt.z - S.z;
    const brg = (Math.atan2(dx, -dz) / D2R + 360) % 360;
    const dist = Math.hypot(dx, dz);
    const gy = W.groundY(S.x, S.z);
    return { tgt, brg, dist, agl: (S.y - gy) / W.EX * 1000 - (S.ground ? 0 : 0), alt: S.y / W.EX * 1000, hdg: ((S.psi / D2R) % 360 + 360) % 360, vsMin: S.P.vs0 - S.flaps * S.P.flapK };
  };
  G.A = A;
  HJ.G = G;
})();
