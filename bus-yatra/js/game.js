// Bus Yatra game loop: renderer, bus dynamics on the road frame, traffic, stops, cameras, HUD.
(function () {
  const BY = window.BY;
  const T = THREE;
  const $ = (id) => document.getElementById(id);
  const G = BY.G = { on: {}, input: { thr: 0, brk: 0, steer: 0, hand: 0 }, manual: false };
  let renderer, scene, camera, sun, hemi, sky, peaks, world;
  let P = null, bus = null, S = null, traffic = [], state = 'menu', camMode = 0, routeIdx = 0;
  const TOD = {
    morning: { top: 0x3f7fd0, hor: 0xf3d9b8, fog: 0xbfcfd8, sun: 0xfff1d6, sunI: 0.95, hemiI: 0.55, dir: [0.5, 0.7, 0.4], lamps: false },
    noon: { top: 0x2f6fd0, hor: 0xbfdcf0, fog: 0xb4cde0, sun: 0xffffff, sunI: 1.0, hemiI: 0.6, dir: [0.2, 1, 0.3], lamps: false },
    evening: { top: 0x3c4c8c, hor: 0xffa060, fog: 0xe8a878, sun: 0xffb070, sunI: 0.9, hemiI: 0.6, dir: [-0.8, 0.35, 0.2], lamps: true }
  };

  G.init = function (canvas) {
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return false; }
    if (!renderer.getContext()) return false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = T.sRGBEncoding;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(60, 1, 0.1, 14000);
    hemi = new T.HemisphereLight(0xdfefff, 0x4a5a30, 0.6); scene.add(hemi);
    sun = new T.DirectionalLight(0xffffff, 1); scene.add(sun); scene.add(sun.target);
    const sg = new T.SphereGeometry(12000, 24, 12);
    sky = new T.Mesh(sg, new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vp; void main(){ float t = clamp(vp.y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(hor, top, pow(t, 0.7)), 1.0); }'
    }));
    scene.add(sky);
    scene.fog = new T.Fog(0xcfd9de, 500, 3400);
    peaks = BY.makePeaks(); scene.add(peaks);
    resize(); window.addEventListener('resize', resize);
    requestAnimationFrame(loop);
    return true;
  };
  function resize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 58; camera.updateProjectionMatrix();
  }

  G.state = () => state;
  G.start = function (idx, preview) {
    routeIdx = idx;
    const def = BY.ROUTES[idx];
    if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    traffic.forEach((v) => scene.remove(v.m)); traffic = [];
    if (bus) scene.remove(bus);
    P = BY.buildPath(def);
    world = BY.buildWorld(scene, P);
    bus = BY.makeBus(); scene.add(bus);
    const tod = TOD[def.tod];
    sky.material.uniforms.top.value.setHex(tod.top); sky.material.uniforms.hor.value.setHex(tod.hor);
    scene.fog.color.setHex(tod.fog); scene.fog.far = def.hill ? 2600 : 3400;
    sun.color.setHex(tod.sun); sun.intensity = tod.sunI; hemi.intensity = tod.hemiI;
    sun.userData.dir = new T.Vector3(...tod.dir).normalize();
    peaks.children.forEach((m) => { m.material.color.setHex(def.tod === 'evening' ? 0xffc6a0 : 0xffffff); });
    const st0 = P.stops[0];
    S = {
      s: st0.s + 4, l: -2, yaw: 0, v: 0, steer: 0, t: 0, clock: def.depart, comfort: 100, comfortSum: 0, comfortN: 0, damage: 0, rs: 0,
      pax: 18 + (Math.random() * 8 | 0), next: 1, door: 0, doorOpen: false, dwell: 0, onTime: 0, stopsDone: 0, missed: 0, horn: 0, hornBonus: 0,
      fines: 0, gear: 1, rpm: 0, lastHit: 0, speeding: 0, boardQ: 0, alightQ: 0, walkers: [], ended: false, snap: true, wheelRot: 0, camT: 0, cine: null, bubbleT: 0
    };
    // schedule: realistic average 13 m/s game speed + 25 s dwell per stop
    P.stops.forEach((st, k) => { st.due = k === 0 ? 0 : P.stops[k - 1].due + (st.s - P.stops[k - 1].s) / 12 + 25; st.passed = false; });
    S.realPerM = P.realKm / Math.max(1, P.stops[P.stops.length - 1].s - P.stops[0].s);
    S.timeScale = S.realPerM * 1000 / 13 / 2.6; // game clock minutes per second ≈ realistic trip length
    for (let k = 0; k < 12; k++) spawnVehicle(true);
    buildStrip(); buildMinimap();
    bus.userData.tail.color.setHex(0x661111);
    state = preview ? 'menu-preview' : 'drive';
    if (preview) camMode = 2; else if (camMode === 2) camMode = 0;
    applyCam();
    if (!preview && G.on.start) G.on.start();
  };
  G.stop = function () { state = 'menu'; };
  G.pause = function (p) { if (state === 'drive' && p) state = 'pause'; else if (state === 'pause' && !p) state = 'drive'; };
  G.cycleCam = function () { camMode = (camMode + 1) % 3; applyCam(); BY.toast && BY.toast(BY.t(['camChase', 'camCab', 'camCine'][camMode]), ''); };
  function applyCam() { if (bus) bus.userData.cab.visible = camMode === 1; S && (S.cine = null); }

  // ---------- frame helpers ----------
  function sampleAt(s) {
    const f = Math.max(0, Math.min(P.n - 1.001, s / P.ds)), i = Math.floor(f), t = f - i;
    return { i, t, x: P.x[i] + (P.x[i + 1] - P.x[i]) * t, z: P.z[i] + (P.z[i + 1] - P.z[i]) * t, y: P.y[i] + (P.y[i + 1] - P.y[i]) * t,
      tx: P.tx[i], tz: P.tz[i], curv: P.curv[i], vs: P.vs[i] };
  }
  function worldPos(s, l, out) {
    const a = sampleAt(s);
    out.x = a.x - a.tz * l; out.z = a.z + a.tx * l; out.y = a.y; out.h = Math.atan2(a.tx, a.tz); out.a = a; return out;
  }

  // ---------- traffic ----------
  const TYPES = ['truck', 'car', 'car', 'bike', 'bus', 'truck'];
  function spawnVehicle(initial) {
    const type = TYPES[(Math.random() * TYPES.length) | 0];
    const m = BY.makeVehicle(type); scene.add(m);
    const onc = Math.random() < 0.55;
    const range = initial ? 200 + Math.random() * 900 : 700 + Math.random() * 300;
    let s = S.s + (onc ? range : (Math.random() < 0.8 ? range * 0.6 : -range * 0.5));
    s = Math.max(10, Math.min(P.len - 10, s));
    const vmax = { truck: 9, car: 15, bike: 13, bus: 12 }[type] * (BY.ROUTES[routeIdx].hill ? 1 : 1.5);
    traffic.push({ m, type, onc, s, l: onc ? 2 : -2, v: vmax * (onc ? 1 : 0.7), vmax: onc ? vmax : vmax * 0.7, L: m.userData.L, honk: 0 });
  }
  function updateTraffic(dt) {
    const tmp = {};
    for (let k = traffic.length - 1; k >= 0; k--) {
      const c = traffic[k];
      const dir = c.onc ? -1 : 1;
      // keep distance from the bus or the vehicle ahead in the same lane
      let gap = 1e9;
      const ds = (S.s - c.s) * dir;
      if (ds > 0 && Math.abs(S.l - c.l) < 2.6) gap = ds - (c.L + bus.userData.L) / 2;
      for (const o of traffic) { if (o === c || o.onc !== c.onc) continue; const d = (o.s - c.s) * dir; if (d > 0) gap = Math.min(gap, d - (c.L + o.L) / 2); }
      const curvSlow = Math.abs(sampleAt(c.s).curv) > 0.012 ? 0.7 : 1;
      let target = c.vmax * curvSlow;
      if (gap < 30) target = Math.min(target, Math.max(0, (gap - 6) * 0.5));
      // honk behind a slow vehicle and it edges onto the shoulder so the bus can pass
      if (!c.onc) {
        const ahead = c.s - S.s;
        if (G.hornHeld && ahead > 0 && ahead < 70) c.yieldT = 5;
        if (c.yieldT > 0) { c.yieldT -= dt; target = Math.min(target, c.vmax * 0.6); }
        const tl = c.yieldT > 0 ? -3.3 : -2;
        c.l += Math.max(-1.5 * dt, Math.min(1.5 * dt, tl - c.l));
      }
      c.v += Math.max(-6 * dt, Math.min(2 * dt, target - c.v));
      c.s += c.v * dt * dir;
      worldPos(c.s, c.l, tmp);
      c.m.position.set(tmp.x, tmp.y, tmp.z); c.m.rotation.y = tmp.h + (c.onc ? Math.PI : 0);
      if (c.onc && gap < 25 && c.v < 2 && (c.honk -= dt) < 0) { c.honk = 2.5; BY.A && BY.A.honk(0.3); }
      const away = (c.s - S.s);
      if (away < -500 || away > 1300 || c.s < 2 || c.s > P.len - 2) { scene.remove(c.m); traffic.splice(k, 1); spawnVehicle(false); }
    }
  }

  // ---------- stops ----------
  function nextStop() { return P.stops[S.next]; }
  function tryDoor() {
    if (state !== 'drive') return;
    const st = nextStop();
    if (S.doorOpen) { if (S.boardQ + S.alightQ === 0 && S.walkers.length === 0) closeDoor(); return; }
    if (!st) return;
    const d = st.s - S.s;
    if (Math.abs(d) < 14 && S.l < 0.2 && Math.abs(S.v) < 0.8) {
      S.v = 0; S.doorOpen = true; BY.A && BY.A.hiss();
      const last = S.next === P.stops.length - 1;
      S.alightQ = last ? S.pax : Math.min(S.pax, 1 + (Math.random() * 4 | 0));
      S.boardQ = last ? 0 : st.wait;
      S.walkQ = st.people.slice();
      const late = S.t - st.due;
      st.passed = true; S.stopsDone++;
      if (late < 20) { S.onTime++; S.rs += 100; BY.toast(BY.t('onTime'), '+Rs 100'); }
      else BY.toast(BY.t('late'), Math.round(late) + ' s');
      bubble(last ? BY.t('arrived') : callName(P.stops[S.next + 1] || st));
      S.dwell = 0;
    } else if (Math.abs(d) < 40) {
      BY.toast(BY.t('alignBay'), '');
    }
  }
  function closeDoor() {
    S.doorOpen = false; BY.A && BY.A.hiss();
    if (S.next === P.stops.length - 1) { finish(); return; }
    S.next++;
    bubble(callName(P.stops[P.stops.length - 1]));
  }
  function callName(st) { const n = BY.lang === 'ne' ? st.ne : st.en.split(',')[0]; return n + '! ' + n + '!'; }
  function bubble(txt) { const b = $('bubble'); if (!b) return; b.textContent = txt; b.classList.add('show'); S.bubbleT = 3.5; }
  function updateStop(dt) {
    const st = nextStop();
    if (!st) return;
    if (S.doorOpen) {
      S.dwell += dt;
      bus.userData.door.position.z = bus.userData.L / 2 - 1.3 - Math.min(1, S.dwell * 2) * 0.9;
      // passengers: alight then board, one every 0.6 s
      S.paxT = (S.paxT || 0) - dt;
      if (S.paxT <= 0) {
        S.paxT = 0.6;
        if (S.alightQ > 0) {
          S.alightQ--; S.pax--;
          const fare = Math.round(30 + Math.random() * 60);
          S.rs += fare;
          const f = BY.makePerson(); const p = doorWorld(); f.position.copy(p); scene.add(f);
          S.walkers.push({ m: f, dir: 1, t: 0, h: bus.rotation.y });
          BY.A && BY.A.coin();
        } else if (S.boardQ > 0) {
          S.boardQ--; S.pax++;
          const fig = S.walkQ.shift();
          if (fig) S.walkers.push({ m: fig, dir: -1, t: 0, target: doorWorld() });
          const remainKm = P.realKm - st.km;
          S.rs += Math.round(40 + remainKm * 1.2);
          BY.A && BY.A.coin();
        } else if (S.walkers.length === 0 && S.dwell > 2) {
          closeDoor();
        }
      }
    } else {
      bus.userData.door.position.z = bus.userData.L / 2 - 1.3;
      if (S.s > st.s + 30) { // drove past
        st.passed = true; S.missed++; S.rs -= 150; BY.toast(BY.t('missed'), '-Rs 150');
        st.people.forEach((f) => (f.visible = false));
        if (S.next === P.stops.length - 1) { finish(); return; }
        S.next++;
      }
    }
    for (let k = S.walkers.length - 1; k >= 0; k--) {
      const w = S.walkers[k]; w.t += dt;
      if (w.dir > 0) { // walk away from the door
        w.m.position.x += Math.cos(w.h) * dt * 1.4; w.m.position.z -= Math.sin(w.h) * dt * 1.4;
        w.m.rotation.y = w.h + Math.PI / 2;
        if (w.t > 3) { scene.remove(w.m); S.walkers.splice(k, 1); }
      } else {
        const wp = new T.Vector3(); w.m.getWorldPosition(wp);
        const d = w.target.clone().sub(wp); d.y = 0;
        if (d.length() < 0.5 || w.t > 4) { w.m.visible = false; S.walkers.splice(k, 1); }
        else { d.normalize(); w.m.position.x += d.x * dt * 2; w.m.position.z += d.z * dt * 2; w.m.rotation.y = Math.atan2(d.x, d.z); w.m.position.y = wp.y + Math.abs(Math.sin(w.t * 9)) * 0.08; }
      }
    }
  }
  function doorWorld() { const p = new T.Vector3(1.6, 0, bus.userData.L / 2 - 1.3); return bus.localToWorld(p).setY(bus.position.y); }

  function finish() {
    if (S.ended) return;
    S.ended = true; state = 'over';
    const comfortAvg = S.comfortN ? S.comfortSum / S.comfortN : 100;
    const stopsTotal = P.stops.length - 1;
    const res = {
      route: routeIdx, earnings: Math.round(S.rs), comfort: Math.round(comfortAvg), damage: Math.round(S.damage),
      onTime: S.onTime, stops: stopsTotal, missed: S.missed, horn: S.hornBonus, fines: Math.round(S.fines), time: S.t, km: P.realKm
    };
    let stars = 1;
    if (comfortAvg > 70 && S.damage < 35) stars++;
    if (S.onTime >= Math.ceil(stopsTotal * 0.6) && S.missed === 0) stars++;
    res.stars = stars;
    res.score = Math.max(0, Math.round(res.earnings + comfortAvg * 10 - S.damage * 10 + S.onTime * 50));
    if (G.on.over) G.on.over(res);
  }
  G._finish = () => finish();

  // ---------- dynamics ----------
  const tmpW = {};
  function autopilot() {
    const I = G.input, st = nextStop();
    const a = sampleAt(S.s + 8 + S.v);
    const lock = 0.55 / (1 + S.v * 0.06);
    I.steer = Math.max(-1, Math.min(1, (-(S.l + 2) * 0.08 - S.yaw * 1.2 + Math.atan(6.2 * a.curv)) / lock));
    let tv = 14;
    for (const c of traffic) { if (!c.onc && c.s > S.s && c.s - S.s < 50) c.s = S.s + 900; } // test autopilot: clear slow traffic ahead
    for (const c of traffic) { const d = c.s - S.s; if (d > 0 && d < 60 && Math.abs(c.l - S.l) < 2.6) tv = Math.min(tv, c.onc ? 0 : c.v * 0.9, Math.max(0, (d - 14) * 0.4)); }
    if (st) { const d = st.s - S.s; if (d > -5) tv = Math.min(tv, Math.max(0, Math.sqrt(Math.max(0, d - 2) * 2.2))); }
    I.thr = S.v < tv - 0.5 ? 1 : 0; I.brk = S.v > tv + 0.8 ? Math.min(1, (S.v - tv) / 4) : 0;
    if (st && Math.abs(st.s - S.s) < 10 && S.v < 0.5 && !S.doorOpen) { S.v = 0; tryDoor(); }
  }
  function step(dt) {
    const def = BY.ROUTES[routeIdx];
    const I = G.input;
    if (G.auto) { autopilot(); S.logT = (S.logT || 0) + dt; if (S.logT > 10) { S.logT = 0; console.log('BYDBG', JSON.stringify({ t: S.t.toFixed(0), s: S.s.toFixed(0), l: S.l.toFixed(2), v: S.v.toFixed(1), next: S.next, pax: S.pax, rs: S.rs, door: S.doorOpen, done: S.stopsDone, missed: S.missed, comfort: S.comfort.toFixed(0), dmg: S.damage.toFixed(0), clock: S.clock.toFixed(0) })); } }
    S.t += dt; S.clock += dt * S.timeScale;
    // steering: rate-limited, self-centring, less lock at speed
    const lock = 0.55 / (1 + S.v * 0.06);
    const target = I.steer * lock;
    S.steer += Math.max(-1.6 * dt, Math.min(1.6 * dt, target - S.steer));
    // longitudinal
    const a0 = sampleAt(S.s);
    const grade = (P.y[Math.min(P.n - 1, a0.i + 2)] - P.y[a0.i]) / (2 * P.ds);
    let acc = 0;
    if (!S.doorOpen) {
      const gearMax = [0, 6, 11, 16, 21, 26, 34];
      while (S.gear < 6 && S.v > gearMax[S.gear] * 0.95) S.gear++;
      while (S.gear > 1 && S.v < gearMax[S.gear - 1] * 0.7) S.gear--;
      const force = [0, 2.4, 1.9, 1.5, 1.15, 0.85, 0.6][S.gear];
      acc += I.thr * force;
      S.rpm = Math.min(1, (S.v / gearMax[S.gear]) * 0.8 + I.thr * 0.2);
    } else S.rpm = 0.1;
    acc -= 0.012 * S.v + 0.0009 * S.v * S.v + 0.12;
    acc -= grade * 9.8 * 0.9;
    if (I.brk) acc -= 6.2 * I.brk;
    if (I.hand) acc -= 7.5;
    S.v = Math.max(0, S.v + acc * dt);
    if (S.doorOpen) S.v = 0;
    const offroad = Math.abs(S.l) > 4.3;
    if (offroad) S.v *= 1 - 0.6 * dt;
    // lateral, in the road frame
    const yawRate = S.v * Math.tan(S.steer) / 6.2;
    S.yaw += (yawRate - S.v * a0.curv) * dt;
    S.yaw *= 1 - 0.02 * dt;
    S.s += S.v * Math.cos(S.yaw) * dt;
    S.l += S.v * Math.sin(S.yaw) * dt;
    // edges: rail/wall on hill roads, ditch on flat roads
    const lim = def.hill ? 4.6 : 6.5;
    if (Math.abs(S.l) > lim) {
      const side = Math.sign(S.l);
      S.l = side * lim;
      if (S.v > 2 && S.t - S.lastHit > 0.6) { S.damage = Math.min(100, S.damage + 2 + S.v * 0.3); S.comfort -= 8; S.lastHit = S.t; BY.A && BY.A.bump(); BY.toast(BY.t('hitRail'), ''); }
      S.v *= 0.7; S.yaw *= 0.3;
    }
    if (offroad && S.v > 3) { S.comfort -= dt * 6; S.damage = Math.min(100, S.damage + dt * 0.4); }
    // comfort
    const lat = S.v * yawRate, lon = acc;
    if (Math.abs(lat) > 3) S.comfort -= (Math.abs(lat) - 3) * dt * 5;
    if (lon < -4) S.comfort -= (-lon - 4) * dt * 7;
    S.comfort = Math.max(0, Math.min(100, S.comfort + dt * 1.5));
    S.comfortSum += S.comfort * dt; S.comfortN += dt;
    // speed limit near villages
    const st = nextStop(), prev = P.stops[S.next - 1];
    const near = (st && Math.abs(st.s - S.s) < 150) || (prev && Math.abs(prev.s - S.s) < 120);
    S.limit = near ? 40 : def.limit;
    const grace = S.next <= 1 && S.s - P.stops[0].s < 160; // no fine while pulling out of the starting bus park
    if (!grace && S.v * 3.6 > S.limit + 8) { S.speeding += dt; if (S.speeding > 2) { S.fines += 50; S.rs -= 50; S.speeding = 0; BY.toast(BY.t('fine'), '-Rs 50'); } } else S.speeding = 0;
    // horn bonus before blind bends
    if (S.horn > 0) S.horn -= dt;
    for (const hm of P.hornMarks) {
      if (hm.done) continue;
      const d = hm.s - S.s;
      if (d < 140 && d > 0 && G.hornHeld) { hm.done = true; S.hornBonus++; S.rs += 20; BY.toast(BY.t('hornOk'), '+Rs 20'); }
      else if (d < 0) hm.done = true;
    }
    // collisions with traffic
    for (const c of traffic) {
      const need = (c.L + bus.userData.L) / 2 - 0.3, ds = c.s - S.s, dl = Math.abs(c.l - S.l);
      if (Math.abs(ds) < need && dl < (c.type === 'bike' ? 1.4 : 2.2)) {
        if (!c.hit) {
          c.hit = true;
          const rel = Math.abs(S.v - (c.onc ? -c.v : c.v));
          S.damage = Math.min(100, S.damage + 4 + rel * 0.8); S.comfort -= 20; S.lastHit = S.t;
          BY.A && BY.A.bump(); BY.toast(BY.t('crash'), '-Rs 300'); S.rs -= 300;
        }
        // separate: push the bus back out of the vehicle
        if (ds > 0) { S.s = c.s - need; S.v = Math.min(S.v, c.onc ? 0 : c.v); } else { c.s = S.s + (ds < 0 ? -need : need); }
        c.v = Math.min(c.v, 2);
      }
    }
    updateTraffic(dt);
    updateStop(dt);
    if (S.s > P.len - 20) finish();
    if (S.damage >= 100) { S.rs -= 500; finish(); }
  }

  // ---------- render placement ----------
  const camPos = new T.Vector3(), camLook = new T.Vector3(), v3 = new T.Vector3();
  function place(dt) {
    const w = worldPos(S.s, S.l, tmpW);
    bus.position.set(w.x, w.y, w.z);
    const pitch = Math.atan2(P.y[Math.min(P.n - 1, w.a.i + 3)] - P.y[Math.max(0, w.a.i - 3)], 6 * P.ds);
    bus.rotation.set(0, 0, 0);
    bus.rotation.order = 'YXZ';
    bus.rotation.y = w.h - S.yaw;
    bus.rotation.x = -pitch;
    const roll = Math.max(-0.06, Math.min(0.06, S.v * S.v * Math.tan(S.steer) / 6.2 * 0.006));
    bus.rotation.z = roll + (Math.abs(S.l) > 4.3 ? Math.sin(S.t * 30) * 0.01 * Math.min(1, S.v / 5) : 0);
    S.wheelRot += S.v * dt / 0.52;
    bus.userData.wheels.forEach((wh) => (wh.rotation.x = S.wheelRot));
    bus.userData.steer.forEach((p) => (p.rotation.y = S.steer));
    bus.userData.wheel.rotation.z = -S.steer * 5;
    bus.userData.charm.rotation.z = Math.sin(S.t * 3) * 0.2 - roll * 4;
    bus.userData.tail.color.setHex(G.input.brk || G.input.hand ? 0xff2a2a : 0x661111);
    // camera
    const fwd = v3.set(Math.sin(bus.rotation.y), 0, Math.cos(bus.rotation.y));
    if (camMode === 0) {
      const back = 15 + S.v * 0.12;
      camPos.lerp(new T.Vector3(w.x - fwd.x * back, w.y + 6.2, w.z - fwd.z * back), S.snap ? 1 : Math.min(1, dt * 3)); S.snap = false;
      const g = BY.groundAt(P, camPos.x, camPos.z, w.a.i);
      camPos.y = Math.max(camPos.y, g.h + 1.5);
      camera.position.copy(camPos);
      camLook.set(w.x + fwd.x * 8, w.y + 2.2, w.z + fwd.z * 8);
      camera.lookAt(camLook);
    } else if (camMode === 1) {
      const p = bus.localToWorld(new T.Vector3(-0.6, 2.45, bus.userData.L / 2 - 1.5));
      camera.position.copy(p);
      const t = bus.localToWorld(new T.Vector3(-0.6 - S.steer * 6, 2.0, bus.userData.L / 2 + 20));
      camera.lookAt(t);
      camPos.copy(camera.position);
    } else {
      S.camT -= dt;
      if (!S.cine || S.camT <= 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const p = worldPos(Math.min(P.len - 5, S.s + 60 + S.v * 3), side * (BY.ROUTES[routeIdx].hill ? -6.5 : 9), {});
        S.cine = new T.Vector3(p.x, p.y + 1.6 + Math.random() * 4, p.z); S.camT = 6;
      }
      camera.position.copy(S.cine);
      camera.lookAt(w.x, w.y + 1.8, w.z);
      if (camera.position.distanceTo(bus.position) > 160) S.camT = 0;
      camPos.copy(camera.position);
    }
    sky.position.copy(camera.position);
    const d = sun.userData.dir; sun.position.set(camera.position.x + d.x * 100, camera.position.y + d.y * 100, camera.position.z + d.z * 100); sun.target.position.copy(camera.position);
    // skyline peaks by real bearing from the bus's real map position
    const rx = P.rx[w.a.i], rz = P.rz[w.a.i];
    const ox = P.x[w.a.i], oz = P.z[w.a.i];
    // align real-map bearings with the game frame: rotate by local difference between real and game heading
    const st = P.stops[Math.min(P.stops.length - 1, S.next)], pv = P.stops[Math.max(0, S.next - 1)];
    const ra = Math.atan2(st.rx - pv.rx, st.rz - pv.rz), ga = Math.atan2(st.gx - pv.gx, st.gz - pv.gz), rot = ga - ra;
    for (const pk of peaks.userData.peaks) {
      const dx = pk.x - rx, dz = pk.z - rz, dist = Math.hypot(dx, dz);
      const b = Math.atan2(dx, dz) + rot;
      const R = 7000 + dist * 15;
      pk.m.position.set(camera.position.x + Math.sin(b) * R, w.y - 300, camera.position.z + Math.cos(b) * R);
      const hgt = (pk.h - 1500) * 0.42 * (7000 + dist * 15) / (dist * 1000 + 1) * 1.1;
      const hh = Math.min(2600, Math.max(500, hgt));
      pk.m.scale.set(hh * 1.5, hh, hh * 1.5);
    }
    // villages visible only nearby
    P.villages.forEach((vg, k) => (vg.visible = Math.abs(P.stops[k].s - S.s) < 900));
  }

  // ---------- HUD ----------
  let stripEl, mapCtx, mapBg, spdCtx;
  function buildStrip() {
    stripEl = $('strip'); if (!stripEl) return;
    const total = P.stops[P.stops.length - 1].s - P.stops[0].s;
    stripEl.innerHTML = '<i class="fill"></i><b class="me"></b>' + P.stops.map((st, k) => `<span class="dot" style="left:${((st.s - P.stops[0].s) / total * 100).toFixed(2)}%" title="${st.en}"></span>`).join('');
  }
  function buildMinimap() {
    const c = $('map'); if (!c) return;
    mapCtx = c.getContext('2d');
    const N = window.NEPAL, w = c.width, h = c.height;
    const pts = N.RING.map((p) => N.project(p[0], p[1]));
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    pts.forEach((p) => { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); minz = Math.min(minz, p.z); maxz = Math.max(maxz, p.z); });
    const sc = Math.min((w - 12) / (maxx - minx), (h - 12) / (maxz - minz));
    const ox = (w - (maxx - minx) * sc) / 2, oz = (h - (maxz - minz) * sc) / 2;
    G._mp = (x, z) => [ox + (x - minx) * sc, oz + (z - minz) * sc];
    const off = document.createElement('canvas'); off.width = w; off.height = h; const g = off.getContext('2d');
    g.fillStyle = 'rgba(253,243,223,.92)'; g.strokeStyle = '#d42a20'; g.lineWidth = 2;
    g.beginPath(); pts.forEach((p, k) => { const q = G._mp(p.x, p.z); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); g.stroke();
    // all three routes faint, current bold
    Object.keys(N.ROUTES).forEach((key) => {
      const R = N.ROUTES[key][2]; const cur = key === BY.ROUTES[routeIdx].key;
      g.strokeStyle = cur ? '#2457c5' : 'rgba(36,87,197,.3)'; g.lineWidth = cur ? 3 : 1.5;
      g.beginPath(); R.forEach((s, k) => { const p = N.project(s[2], s[3]); const q = G._mp(p.x, p.z); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke();
    });
    g.fillStyle = '#13292c';
    N.CITIES.filter((c2) => c2[4] === 1).forEach((c2) => { const p = N.project(c2[2], c2[3]); const q = G._mp(p.x, p.z); g.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); });
    mapBg = off;
  }
  function hud() {
    const def = BY.ROUTES[routeIdx];
    const kmh = Math.round(S.v * 3.6);
    $('spd').textContent = kmh;
    $('gear').textContent = S.doorOpen ? 'P' : (S.v < 0.1 && !G.input.thr ? 'N' : 'D' + S.gear);
    $('lim').textContent = S.limit;
    $('lim').parentElement.classList.toggle('over', kmh > S.limit + 3);
    // dial
    const c = $('dial'); if (!spdCtx) spdCtx = c.getContext('2d');
    const g = spdCtx, W = c.width, R = W / 2 - 8;
    g.clearRect(0, 0, W, W);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, vmax = 120;
    g.lineWidth = 8; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,246,230,.18)'; g.beginPath(); g.arc(W / 2, W / 2, R, a0, a1); g.stroke();
    const lf = a0 + (a1 - a0) * Math.min(1, S.limit / vmax);
    g.strokeStyle = 'rgba(212,42,32,.75)'; g.beginPath(); g.arc(W / 2, W / 2, R, lf, a1); g.stroke();
    g.strokeStyle = '#f2c230'; g.beginPath(); g.arc(W / 2, W / 2, R, a0, a0 + (a1 - a0) * Math.min(1, kmh / vmax)); g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,246,230,.6)';
    for (let k = 0; k <= 12; k++) { const a = a0 + (a1 - a0) * k / 12; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * (R - 10), W / 2 + Math.sin(a) * (R - 10)); g.lineTo(W / 2 + Math.cos(a) * (R - (k % 2 ? 14 : 18)), W / 2 + Math.sin(a) * (R - (k % 2 ? 14 : 18))); g.stroke(); }
    const an = a0 + (a1 - a0) * Math.min(1, kmh / vmax);
    g.strokeStyle = '#ff6b3d'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, W / 2); g.lineTo(W / 2 + Math.cos(an) * (R - 16), W / 2 + Math.sin(an) * (R - 16)); g.stroke();
    // stops
    const st = nextStop();
    const lang = BY.lang;
    if (st) {
      const realLeft = Math.max(0, (st.s - S.s) * S.realPerM);
      $('nextName').textContent = lang === 'ne' ? st.ne : st.en;
      $('nextKm').textContent = realLeft.toFixed(1) + ' ' + BY.t('km');
      const due = st.due - S.t;
      $('nextDue').textContent = due >= 0 ? BY.t('dueIn') + ' ' + fmtMin(due * S.timeScale) : BY.t('lateBy') + ' ' + fmtMin(-due * S.timeScale);
      $('nextDue').classList.toggle('late', due < 0);
    }
    const last = P.stops[P.stops.length - 1];
    $('totKm').textContent = Math.max(0, (last.s - S.s) * S.realPerM).toFixed(0) + ' ' + BY.t('kmTo') + ' ' + (lang === 'ne' ? last.ne : last.en.split(',')[0]);
    $('comfort').style.setProperty('--v', S.comfort.toFixed(0) + '%');
    $('damage').style.setProperty('--v', S.damage.toFixed(0) + '%');
    $('pax').textContent = S.pax;
    $('rs').textContent = Math.round(S.rs).toLocaleString('en-IN');
    const mins = Math.floor(S.clock) % (24 * 60);
    $('clock').textContent = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
    if (stripEl) {
      const total = last.s - P.stops[0].s, f = Math.max(0, Math.min(1, (S.s - P.stops[0].s) / total));
      stripEl.style.setProperty('--p', (f * 100).toFixed(2) + '%');
      const dots = stripEl.querySelectorAll('.dot');
      P.stops.forEach((s2, k) => { dots[k].classList.toggle('done', k < S.next || s2.passed); dots[k].classList.toggle('nx', k === S.next); });
    }
    if (mapCtx) {
      const w = mapCtx.canvas.width, h = mapCtx.canvas.height;
      mapCtx.clearRect(0, 0, w, h); mapCtx.drawImage(mapBg, 0, 0);
      const i = Math.max(0, Math.min(P.n - 1, Math.round(S.s / P.ds)));
      const q = G._mp(P.rx[i], P.rz[i]);
      mapCtx.fillStyle = '#ff6b3d'; mapCtx.strokeStyle = '#fff'; mapCtx.lineWidth = 2;
      mapCtx.beginPath(); mapCtx.arc(q[0], q[1], 5, 0, 7); mapCtx.fill(); mapCtx.stroke();
    }
    // door prompt
    const near = st && Math.abs(st.s - S.s) < 14 && S.v < 0.8 && S.l < 0.2 && !S.doorOpen;
    $('doorHint').classList.toggle('show', !!near);
    $('bayHint').classList.toggle('show', !!(st && st.s - S.s < 160 && st.s - S.s > 14 && !S.doorOpen));
    if (S.bubbleT > 0) { S.bubbleT -= 1 / 30; if (S.bubbleT <= 0) $('bubble').classList.remove('show'); }
  }
  function fmtMin(m) { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; }

  // ---------- loop ----------
  let last = 0, hudT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (G.manual) return;
    frame(dt);
  }
  function frame(dt) {
    if (state === 'menu-preview' && S) { S.v = 12; S.s += S.v * dt; updateTraffic(dt); if (S.s > P.len - 300) S.s = P.stops[0].s + 4; }
    if (state === 'drive' && S) {
      const n = Math.ceil(dt / 0.02); for (let k = 0; k < n; k++) step(dt / n);
      if (BY.A) BY.A.engine(S.rpm, S.v, true);
    } else if (BY.A) BY.A.engine(0, 0, state === 'pause' && false);
    if (S && bus) {
      place(dt);
      hudT += dt; if (hudT > 1 / 30 && state === 'drive') { hudT = 0; hud(); }
    } else {
      // menu flyover: slow orbit
      camera.position.set(Math.sin(now() / 9000) * 50, 30, Math.cos(now() / 9000) * 50); camera.lookAt(0, 0, 0);
      sky.position.copy(camera.position);
    }
    if (BY.riverMat && BY.riverMat.map) BY.riverMat.map.offset.y -= dt * 0.1;
    renderer.render(scene, camera);
  }
  function now() { return performance.now(); }
  G.step = (dt, n, draw) => { for (let k = 0; k < n; k++) { if (state === 'drive') step(dt); } if (draw) { place(dt); hud(); renderer.render(scene, camera); } };
  G.door = tryDoor;
  G.horn = function (on) { G.hornHeld = on; BY.A && BY.A.horn(on); };
  G._dbg = () => ({ S, P, traffic, camMode });
  G.preview = function (idx) { // build a route as the menu backdrop
    if (state === 'drive') return;
    G.start(idx, true);
  };
  // keep rendering a gentle cinematic behind the menu
  G.menuTick = function (dt) {};
})();
