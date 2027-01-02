// Himal Uddhar: assisted helicopter flight, winch, rescue calls and cameras.
(function () {
  const HU = window.HU, R = HU.R, W = HU.W, L = W.L, V3 = THREE.Vector3, A = HU.A, U = R.U;
  const G = HU.G = { state: 'menu', cam: 0, input: { f: 0, s: 0, y: 0, u: 0 }, look: { x: 0, y: 0, t: 9 }, on: {} };
  const SK = 1.65, RAD = 5.35, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  let heli, climber, hook, cable, people = [], S, M; G.S = () => S;

  // Calls. Everyone in them is made up; the places are real.
  const K = G.MISSIONS = [
    { id: 'c1', name: ['First light', 'पहिलो उज्यालो'], place: ['Tengboche', 'तेङबोचे'], sub: ['A trekker with altitude sickness', 'लेक लागेको पदयात्री'], time: 'morning', from: 'syang', limit: 300, wind: [3, 1, 1], suit: [0x2d6f9e, 0xd9a21b],
      steps: [{ do: 'land', at: 'teng', say: ['Tengboche monastery: trekker with altitude sickness on the pad. Follow the marker and land beside them.', 'तेङबोचे गुम्बा: लेक लागेको पदयात्री प्याडमा छन्। चिन्ह पछ्याएर छेउमा ओर्ल।'] }, { do: 'drop', at: 'khunde', say: ['Patient aboard. Khunde hospital is expecting you.', 'बिरामी चढे। खुन्दे अस्पताल पर्खिरहेको छ।'] }] },
    { id: 'c2', name: ['The Icefall', 'खुम्बु हिमपात'], place: ['Khumbu Icefall', 'खुम्बु आइसफल'], sub: ['Broken leg between the seracs', 'हिउँको चिराबीच खुट्टा भाँचियो'], time: 'late', from: 'ebc', limit: 280, wind: [4, 2, 2], suit: [0xe8541c, 0xf2c230],
      steps: [{ do: 'winch', at: 'fall', say: ['Climber down in the Icefall, broken leg. You cannot land there. Hover above and send the winch.', 'आइसफलमा आरोहीको खुट्टा भाँचियो। त्यहाँ ओर्लन मिल्दैन। माथि अडिएर विन्च झार।'] }, { do: 'drop', at: 'gorak', say: ['Got them. Down the glacier to Gorak Shep.', 'उठाइयो। हिमनदी हुँदै गोरक्षेप जाऊ।'] }] },
    { id: 'c3', name: ['Knife edge', 'छुराको धार'], place: ['Ama Dablam', 'अमा दब्लम'], sub: ['Stranded on the southwest ridge', 'दक्षिणपश्चिम डाँडामा अलपत्र'], time: 'sunset', from: 'phe', limit: 400, wind: [7, -3, 4], suit: [0xc4281c, 0x2f7fc1],
      steps: [{ do: 'winch', at: 'ama', say: ['Climber stuck on the southwest ridge of Ama Dablam. Gusts on the crest, and the light is going.', 'अमा दब्लमको दक्षिणपश्चिम डाँडामा आरोही अड्किए। हावा तेज छ, घाम डुब्दैछ।'] }, { do: 'drop', at: 'phe', say: ['On board. Back down to the Pheriche aid post before the light goes.', 'चढाइयो। उज्यालो हुँदै फेरिचे स्वास्थ्य चौकी फर्क।'] }] },
    { id: 'c4', name: ['Whiteout', 'सेताम्मे'], place: ['Gokyo', 'गोक्यो'], sub: ['Storm over the lake, two trekkers', 'तालमाथि आँधी, दुई पदयात्री'], time: 'storm', from: 'mach', limit: 370, wind: [11, 5, 5], suit: [0x7a2c8f, 0xf2c230], snow: 1,
      steps: [{ do: 'land', at: 'gokyo', say: ['Storm closing on Gokyo. Two trekkers with frostbite. Stay low, follow the valley, trust the marker.', 'गोक्योमा आँधी आउँदैछ। दुई जनालाई हिउँले खायो। उपत्यका पछ्याऊ, चिन्हमा भर पर।'] }, { do: 'drop', at: 'mach', say: ['Both aboard. Same way back to Machhermo, and mind the ridges.', 'दुवै चढे। उही बाटो फर्क, डाँडा हेर।'] }] },
    { id: 'c5', name: ['Camp Two', 'क्याम्प दुई'], place: ['Western Cwm, 6,400 m', 'वेस्टर्न क्वम, ६,४०० मि'], sub: ['The edge of what a helicopter can do', 'हेलिकप्टरको अन्तिम सीमा'], time: 'noon', from: 'gorak', limit: 420, wind: [8, 4, 4], suit: [0xf2a516, 0xd42a20],
      steps: [{ do: 'winch', at: 'camp2w', say: ['Climber collapsed at Camp Two on Sagarmatha. The air is thin and the machine will feel heavy. Climb early.', 'सगरमाथाको क्याम्प दुईमा आरोही ढले। हावा पातलो छ, हेलिकप्टर गह्रौँ लाग्छ। छिट्टै चढ।'] }, { do: 'drop', at: 'ebc', say: ['Hooked and in. Take them down over the Icefall to Base Camp.', 'भित्र ल्याइयो। आइसफलमाथि हुँदै बेस क्याम्प झार।'] }] },
    { id: 'free', name: ['Free flight', 'स्वतन्त्र उडान'], place: ['Everest region', 'सगरमाथा क्षेत्र'], sub: ['No patient, no clock', 'न बिरामी, न समय'], time: 'dawn', from: 'syang', limit: 0, wind: [3, 1, 1], suit: [0xe8541c, 0xf2c230], steps: [] }
  ];
  function gentle(p, r) { let b = null, bs = -1; for (let i = 0; i < 220; i++) { const a = i * 2.399, d = Math.sqrt(i / 220) * r, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, n = R.normalAt(x, z, 4).y, e = R.heightAt(x, z) - (R.heightAt(x + 14, z) + R.heightAt(x - 14, z) + R.heightAt(x, z + 14) + R.heightAt(x, z - 14)) / 4, s = n + clamp(e * .05, -.2, .25); if (s > bs) { bs = s; b = { x, z }; } } return b; }

  G.build = function () {
    L.fallw = 0; Object.assign(L.fall, gentle(L.fall, 160)); Object.assign(L.ama, gentle(L.ama, 130)); L.camp2w = gentle({ x: L.camp2.x + 120, z: L.camp2.z + 40 }, 60);
    heli = W.makeHeli(); R.scene.add(heli); G.heli = heli;
    const m = R.lit(new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: .5, metalness: .6 })); cable = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1, 6), m); cable.geometry.translate(0, -.5, 0); cable.frustumCulled = false; hook = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 10), R.lit(new THREE.MeshStandardMaterial({ color: 0xe8541c, roughness: .4 }))); hook.castShadow = true; R.scene.add(cable, hook);
  };
  function removePerson(p) { R.scene.remove(p); p.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  function clearPeople() { people.forEach(removePerson); people = []; climber = null; }
  function spawn(at, n) {
    clearPeople();
    for (let i = 0; i < n; i++) {
      const p = W.person(M.suit[i % 2], M.suit[(i + 1) % 2]);
      const d = M.steps[S.step].do === 'winch' ? 0 : 13, x = at.x + (d ? Math.cos(2.4 + i * .2) * d : 0), z = at.z + (d ? Math.sin(2.4 + i * .2) * d : 0);
      p.position.set(x, R.heightAt(x, z), z);
      R.scene.add(p);
      people.push(p);
    }
    climber = people[0];
    const f = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(20, 3, .6) }));
    f.position.set(.2, 1.95, 0);
    climber.add(f);
    climber.userData.strobe = f;
  }
  const target = () => { const s = M.steps[S.step]; if (!s) return null; const p = L[s.at]; return { x: p.x, z: p.z, y: p.top || R.heightAt(p.x, p.z), s }; }; G.target = () => S && target();

  G.load = function (i) {
    M = K[i];
    G.mi = i;
    R.setTime(M.time);
    U.uSnow.value = M.snow ? 900 : 0;
    const p = L[M.from];
    S = { p: new V3(p.x, p.top + SK, p.z), v: new V3(), yaw: 0, pit: 0, rol: 0, w: 0, rpm: 0, ground: true, t: 0, left: M.limit, step: 0, dmg: 0, prog: 0, wl: 0, wOut: false, hp: new V3(), hv: new V3(), att: false, vis: 1, gust: new V3(), end: 0, load: 0, pax: 0 };
    const t = target();
    S.yaw = t ? Math.atan2(-(t.x - p.x), -(t.z - p.z)) : -1.15;
    clearPeople();
    if (t) spawn(t, M.id === 'c4' ? 2 : 1);
    heli.visible = true;
    S.hp.copy(S.p);
    camInit = true;
    W.scatterUpdate(S.p, true);
    R.cut();
    G.cam = 0;
    G.look.x = G.look.y = 0;
    heli.position.copy(S.p);
  };
  G.start = function () { G.state = 'fly'; S.rpm = .35; if (M.steps[0]) say(M.steps[0].say); };
  function say(s) { A.radio(); G.on.say && G.on.say(HU.tt(s)); }
  function finish(r) {
    if (S.end) return;
    S.end = 1;
    G.state = 'end';
    const h = M.limit ? Math.round(clamp(S.left / M.limit, 0, 1) * 100) : 0, a = Math.round(100 - S.dmg);
    const done = r === 'done', stars = done ? 1 + (h >= 34 ? 1 : 0) + (h >= 48 && a >= 85 ? 1 : 0) : 0, score = done ? 500 + h * 10 + a * 5 : 0;
    if (done) A.good();
    setTimeout(() => G.on.end && G.on.end({ r, stars, h, a, t: S.t, score }), r === 'crash' ? 1500 : 900);
  }
  function hurt(d) {
    S.dmg = Math.min(100, S.dmg + d);
    R.post.uHit.value = .5;
    A.thud(.9);
    if (S.dmg >= 100) crash();
  }
  function crash() {
    if (S.end) return;
    S.dmg = 100;
    A.thud(1.6);
    S.dead = true;
    finish('crash');
  }

  // ---------- flight ----------
  const des = new V3(), acc = new V3(), tmp = new V3(), nrm = new V3();
  function fly(dt) {
    const I = G.state === 'fly' ? G.input : { f: 0, s: 0, y: 0, u: 0 };
    S.t += dt;
    S.rpm = Math.min(1, S.rpm + dt * .32);
    const lift = clamp((S.rpm - .72) / .28, 0, 1), dens = clamp(1.12 - (S.p.y - 3500) / 6200, .35, 1.05) * (1 - .08 * S.pax);
    const gy = R.heightAt(S.p.x, S.p.z), g2 = gy < 0 ? 0 : gy, agl = S.p.y - SK - g2;
    S.agl = agl;
    S.gy = g2;
    // wind: steady flow, slow gusts, and rotor turbulence close to ridges
    const w = M.wind, q = S.t;
    S.gust.set(Math.sin(q * .53) + .6 * Math.sin(q * 1.31 + 2) + .3 * Math.sin(q * 3.7), .5 * Math.sin(q * .9 + 1) + .4 * Math.sin(q * 2.3), Math.sin(q * .47 + 4) + .6 * Math.sin(q * 1.13)).multiplyScalar(w[2] * .62);
    const sf = -Math.sin(S.yaw), cf = -Math.cos(S.yaw); // forward (x, z)
    if (S.ground) {
      S.v.set(0, 0, 0);
      S.w = 0;
      const n = R.normalAt(S.p.x, S.p.z, 2.2);
      S.pit = lerp(S.pit, Math.atan2(n.x * sf + n.z * cf, n.y) * -1, .1);
      S.rol = lerp(S.rol, Math.atan2(-(n.x * -cf + n.z * sf), n.y), .1);
      if (padUnder()) { S.pit *= .8; S.rol *= .8; }
      if (I.u > .15 && lift > .6) { S.ground = false; S.v.y = .7; S.p.y += .06; }
      S.load = 0;
      return;
    }
    const spd = S.v.x * sf + S.v.z * cf, vmax = I.f > 0 ? 76 : 16, sv = I.s * 15;
    des.set(sf * I.f * vmax - cf * sv, 0, cf * I.f * vmax + sf * sv);
    const calm = clamp(agl / 9, .15, 1);
    des.x += (w[0] * .10 + S.gust.x * .55) * calm;
    des.z += (w[1] * .10 + S.gust.z * .55) * calm;
    const cl = I.u > 0 ? I.u * lerp(5, 25, dens) : I.u * 19;
    des.y = cl * lift - (1 - lift) * 6 + S.gust.y * .32 * calm;
    des.y = Math.max(des.y, -(2.1 + Math.max(0, agl - 1.5) * .42)); // flare: the closer the ground, the gentler the sink
    if (S.p.y > 8950 && des.y > 0) des.y = 0; // ceiling, just above the summit
    acc.copy(des).sub(S.v);
    const ah = Math.hypot(acc.x, acc.z), am = (I.f || I.s ? 8.5 : 7) * (.55 + .45 * dens), kh = Math.min(1, am / Math.max(ah * 1.1, 1e-3)) * 1.1;
    acc.x *= kh;
    acc.z *= kh;
    acc.y = clamp(acc.y * 1.7, -9, 10 * dens);
    S.v.addScaledVector(acc, dt);
    S.load = clamp(.4 + acc.y * .06 + ah * .01, 0, 1);
    const tr = I.y * lerp(1.15, .48, clamp(Math.abs(spd) / 55, 0, 1));
    S.w += (tr - S.w) * Math.min(1, dt * 3.2);
    S.yaw += S.w * dt;
    { const d = S.w * dt, c = Math.cos(d), s = Math.sin(d), x = S.v.x * c + S.v.z * s, z = -S.v.x * s + S.v.z * c; S.v.x = x; S.v.z = z; }
    const af = acc.x * sf + acc.z * cf, as = acc.x * -cf + acc.z * sf, tp = clamp(-af / 9.8 * .85 - spd * .0024 , -.5, .42), trr = clamp(-as / 9.8 * .8 - Math.atan(spd * -S.w / 9.8) * -.9, -.85, .85); // lean into the push
    S.pit += (tp + S.gust.x * .006 - S.pit) * Math.min(1, dt * 3.4);
    S.rol += (trr + S.gust.z * .008 - S.rol) * Math.min(1, dt * 3.4);
    S.p.addScaledVector(S.v, dt);
    const XL = R.W / 2 * R.C - 1500, ZL = R.H / 2 * R.C - 700;
    S.p.x = clamp(S.p.x, -XL, XL);
    S.p.z = clamp(S.p.z, -ZL, ZL);
    collide(dt);
  }
  function padUnder() { for (const k in W.pads) { const p = W.pads[k]; if (Math.hypot(S.p.x - p.x, S.p.z - p.z) < 9.2) return p; } return null; }
  function collide() {
    const pad = padUnder(), gy = Math.max(R.heightAt(S.p.x, S.p.z), pad ? pad.top : -1e9), b = S.p.y - SK;
    // rotor tips and tail against the slope
    for (let i = 0; i < 8; i++) {
      const a = i * .785 + S.yaw, x = S.p.x + Math.cos(a) * RAD, z = S.p.z + Math.sin(a) * RAD, h = R.heightAt(x, z);
      if (h > S.p.y + 1.35) {
        const sp = S.v.length();
        if (sp > 7) return crash();
        nrm.copy(R.normalAt(x, z, 4));
        nrm.y = Math.max(nrm.y, .3);
        S.v.copy(nrm.normalize().multiplyScalar(5));
        if (S.t - (S.lh || -9) > .5) { S.lh = S.t; hurt(24); }
        return;
      }
    }
    if (b <= gy) {
      const n = pad ? tmp.set(0, 1, 0) : R.normalAt(S.p.x, S.p.z, 2.5), vy = -S.v.y, hs = Math.hypot(S.v.x, S.v.z);
      S.p.y = gy + SK;
      if (vy > 8 || hs > 14 || (vy > 5 && hs > 8)) return crash();
      if (vy > 3.6 || hs > 5) hurt((Math.max(0, vy - 3) + Math.max(0, hs - 4)) * 6);
      if (S.end) return;
      if (n.y < .93) { S.v.set(n.x * 4, 1.2, n.z * 4); if (S.t - (S.lh || -9) > 1) { S.lh = S.t; A.thud(.4); } return; }
      S.ground = true;
      A.thud(clamp(vy * .16, .1, .7));
    }
  }

  // ---------- winch and rescue ----------
  G.winch = function () {
    if (G.state !== 'fly') return;
    if (S.wOut) S.wOut = false;
    else if (!S.ground && S.agl > 4) {
      S.wOut = true;
      if (S.wl < .5) { heli.localToWorld(S.hp.copy(heli.userData.hoist)); S.hv.copy(S.v); }
    }
  };
  const an = new V3();
  function winch(dt) {
    heli.localToWorld(an.copy(heli.userData.hoist));
    const c = climber, s = M.steps[S.step], can = s && s.do === 'winch' && c && !S.att;
    if (S.wOut && !S.att) {
      const g = R.heightAt(S.hp.x, S.hp.z) + .9;
      if (S.hp.y > g + .2 && S.wl < 48) S.wl += 9 * dt;
    } else if (S.wl > 0) {
      S.wl = Math.max(0, S.wl - (S.att ? 5.5 : 12) * dt);
      if (S.wl === 0) {
        S.wOut = false;
        if (S.att) { S.att = false; S.pax++; clearPeople(); advance(); }
      }
    }
    S.moving = S.wl > 0 && (S.wOut ? !S.att && S.wl < 48 && S.hp.y > R.heightAt(S.hp.x, S.hp.z) + 1.1 : true);
    if (S.wl > .05) { // pendulum on a rope
      S.hv.y -= 9.8 * dt;
      S.hv.multiplyScalar(1 - .55 * dt);
      S.hv.x += (S.gust.x * .25) * dt;
      S.hv.z += S.gust.z * .25 * dt;
      S.hp.addScaledVector(S.hv, dt);
      const d = tmp.copy(S.hp).sub(an), l = d.length();
      if (l > S.wl) {
        d.divideScalar(l);
        S.hp.copy(an).addScaledVector(d, S.wl);
        const vr = S.hv.dot(d) - S.v.dot(d);
        if (vr > 0) S.hv.addScaledVector(d, -vr);
      }
      const g = R.heightAt(S.hp.x, S.hp.z) + (S.att ? 0 : .12);
      if (S.hp.y < g) { S.hp.y = g; S.hv.multiplyScalar(.6); S.hv.y = Math.max(0, S.hv.y); }
      if (can) { // the climber reaches for the hook
        const dh = Math.hypot(S.hp.x - c.position.x, S.hp.z - c.position.z), dv = Math.abs(S.hp.y - c.position.y - 1);
        if (dh < 3.4 && dv < 3.4) {
          S.prog += dt / 1.3;
          if (S.prog >= 1) {
            S.prog = 0;
            S.att = true;
            S.wOut = false;
            A.beep(880, .2, .12);
            G.on.toast && G.on.toast(HU.t('hoist'));
          }
        } else S.prog = Math.max(0, S.prog - dt);
        if (dh < 10 && dv < 5) {
          S.hv.x += (c.position.x - S.hp.x) * dt * 3;
          S.hv.z += (c.position.z - S.hp.z) * dt * 3;
          if (dh > 2) { S.hp.x += (c.position.x - S.hp.x) / dh * 2.2 * dt; S.hp.z += (c.position.z - S.hp.z) / dh * 2.2 * dt; }
        }
      }
      if (S.att) { c.position.set(S.hp.x, S.hp.y - 1.55, S.hp.z); c.rotation.y += dt * .5; }
    } else S.hp.copy(an);
    const v = S.wl > .05;
    cable.visible = hook.visible = v;
    if (v) {
      cable.position.copy(an);
      const d = tmp.copy(an).sub(S.hp), l = d.length();
      cable.scale.set(1, l, 1);
      cable.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
      hook.position.copy(S.hp);
    }
    // assist: magnetise the machine a little once it is close, so hovering is about judgement, not twitching
    if (can && !G.input.f && !G.input.s) {
      const dx = c.position.x - an.x, dz = c.position.z - an.z, d = Math.hypot(dx, dz);
      if (d < 9 && S.agl < 45 && Math.hypot(S.v.x, S.v.z) < 7) { S.v.x += dx * dt * 1.5; S.v.z += dz * dt * 1.5; }
    }
  }
  function advance() {
    S.step++;
    const s = M.steps[S.step];
    if (!s) return finish('done');
    say(s.say);
  }
  function rescue(dt) {
    if (M.limit && !S.end) { S.left -= dt; if (S.left <= 0) { S.left = 0; finish('lost'); } }
    const t = target();
    if (!t || S.end) return;
    const d = Math.hypot(t.x - S.p.x, t.z - S.p.z);
    S.dist = Math.hypot(d, t.y - S.p.y);
    let hint = '';
    if (t.s.do === 'winch') {
      const c = climber;
      if (c && !S.att && d < 90) {
        const hd = Math.hypot(c.position.x - S.p.x, c.position.z - S.p.z), up = S.p.y - c.position.y;
        hint = hd > 9 ? 'centre' : up > 40 ? 'down' : up < 9 ? 'up' : S.wOut ? 'hold' : 'lower';
      } else if (S.att) hint = 'hoist';
    }
    else if (d < 400) {
      const on = S.ground && d < (t.s.do === 'land' ? 30 : 16);
      if (on) {
        hint = t.s.do === 'land' ? 'board' : 'unload';
        S.prog += dt / 2.6;
        if (t.s.do === 'land') people.forEach((p) => { tmp.copy(S.p).sub(p.position).setY(0); if (tmp.length() > 1.8) { p.position.addScaledVector(tmp.normalize(), dt * 4.6); p.position.y = Math.max(R.heightAt(p.position.x, p.position.z), padUnder() ? padUnder().top : 0); p.rotation.y = Math.atan2(-tmp.x, -tmp.z); } });
        if (S.prog >= 1) {
          S.prog = 0;
          if (t.s.do === 'land') { S.pax += people.length; clearPeople(); }
          A.beep(880, .2, .12);
          advance();
        }
      } else {
        S.prog = 0;
        hint = t.s.do === 'land' ? 'landNear' : 'landHere';
      }
    }
    S.hint = hint;
    if (climber && !S.att) {
      const a = climber.userData.arms, k = Math.sin(S.t * 6);
      a[0].rotation.z = -2.5 + k * .35;
      a[1].rotation.z = 2.5 + k * .35;
      climber.userData.strobe.visible = (S.t * 1.6) % 1 < .14;
      if (!S.ground) climber.rotation.y = Math.atan2(-(S.p.x - climber.position.x), -(S.p.z - climber.position.z));
    }
  }

  // ---------- cameras ----------
  let camInit = true, cy = 0, shake = 0, cinP = new V3(), cinT = 0; const cp = new V3(), ct = new V3(), cpos = new V3(), ctgt = new V3();
  function camera(dt) {
    const c = R.camera, sf = -Math.sin(S.yaw), cf = -Math.cos(S.yaw), sp = S.v.length(), lk = G.look;
    lk.t += dt;
    if (lk.t > 2.2 && sp > 6) { lk.x *= 1 - Math.min(1, dt * 1.6); lk.y *= 1 - Math.min(1, dt * 1.6); }
    let fov = 56 + Math.min(14, sp * .16);
    let hard = false;
    if (G.cam === 0) {
      let d = S.yaw - cy;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      cy += d * Math.min(1, dt * 2.6);
      if (camInit) cy = S.yaw;
      const a = cy + lk.x, e = clamp(.17 + lk.y, -.25, 1.35), r = 16.5 + sp * .05;
      cp.set(S.p.x + Math.sin(a) * Math.cos(e) * r, S.p.y + 1.1 + Math.sin(e) * r, S.p.z + Math.cos(a) * Math.cos(e) * r);
      ct.set(S.p.x, S.p.y + 1.7, S.p.z).addScaledVector(S.v, .05);
      if (innerWidth < innerHeight) fov += 14;
    }
    else if (G.cam === 1) {
      hard = true;
      heli.updateMatrixWorld();
      heli.localToWorld(cp.set(0, -.25, -2.95));
      tmp.set(-Math.sin(lk.x) * 9, Math.sin(-lk.y) * 9 - .5, -Math.cos(lk.x) * 9 - 3);
      heli.localToWorld(ct.copy(tmp));
      fov = 70;
    }
    else if (G.cam === 2) {
      hard = true;
      heli.localToWorld(cp.set(2.5, .7, -.6));
      const q = S.wl > 2 ? S.hp : climber && S.dist < 200 ? climber.position : null;
      if (q) ct.copy(q); else ct.copy(S.p).add(tmp.set(-cf * 3 + sf * 6, -12, sf * 3 + cf * 6));
      fov = 62;
    }
    else {
      cinT -= dt;
      if (cinT <= 0 || cinP.distanceTo(S.p) > 420) {
        cinT = 11;
        cinP.copy(S.p).addScaledVector(S.v, 3.2);
        const a = S.yaw + (Math.random() < .5 ? 1 : -1) * (.6 + Math.random());
        cinP.x += Math.cos(a) * 38;
        cinP.z += Math.sin(a) * 38;
        cinP.y = Math.max(cinP.y + Math.random() * 24 - 8, R.heightAt(cinP.x, cinP.z) + 3);
        hard = true;
        R.cut();
      }
      cp.copy(cinP);
      ct.copy(S.p);
      hard = true;
      fov = clamp(58 - cinP.distanceTo(S.p) * .13, 16, 58);
    }
    if (hard || camInit) {
      cpos.copy(cp);
      ctgt.copy(ct);
    } else {
      cpos.lerp(cp, 1 - Math.exp(-dt * 7));
      ctgt.lerp(ct, 1 - Math.exp(-dt * 12));
      const lag = cpos.distanceTo(cp);
      if (lag > 9) cpos.lerp(cp, 1 - 9 / lag);
    }
    camInit = false;
    const g = R.heightAt(cpos.x, cpos.z) + 1.7;
    if (G.cam !== 1 && cpos.y < g) cpos.y = g;
    c.position.copy(cpos);
    c.up.set(0, 1, 0);
    if (G.cam === 1) c.up.applyQuaternion(heli.quaternion);
    c.lookAt(ctgt);
    shake = lerp(shake, R.post.uHit.value * .03 + M.wind[2] * .00035 * Math.min(1, S.agl / 10), .1);
    if (shake > 1e-4) { c.rotateX((Math.random() - .5) * shake); c.rotateZ((Math.random() - .5) * shake); }
    if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * (hard ? 1 : Math.min(1, dt * 3)); c.updateProjectionMatrix(); }
  }
  G.cycleCam = () => { G.cam = (G.cam + 1) % 4; camInit = true; cinT = 0; G.look.x = G.look.y = 0; R.cut(); A.click(); };

  let menuA = 0; const gp = new V3();
  function present(dt) {
    const h = heli, u = h.userData;
    h.position.copy(S.p);
    if (S.dead) {
      S.fall = (S.fall || 0) + dt;
      h.rotation.set(-.3, S.yaw + S.fall * .4, .7);
      h.position.y = Math.max(R.heightAt(S.p.x, S.p.z) + .5, S.p.y);
      u.disc.opacity = 0;
    } else h.rotation.set(S.pit, S.yaw, S.rol);
    h.updateMatrixWorld();
    const r = S.dead ? 0 : S.rpm;
    u.rot.rotation.y += dt * r * 42;
    u.tr.rotation.y += dt * r * 90;
    const bl = clamp((r - .3) / .4, 0, 1);
    u.disc.opacity = bl;
    u.td.opacity = bl;
    u.blades.forEach((b) => { b.visible = r < .62 || (S.t * 60 | 0) % 2 === 0; });
    u.tb.visible = r < .5;
    const bk = (S.t * .9) % 1;
    u.nav[2].visible = bk < .09;
    u.nav[3].visible = bk > .5 && bk < .59;
    (W.socks || []).forEach((s) => { s.rotation.y = Math.atan2(M.wind[0], M.wind[1]) + Math.PI + S.gust.x * .03; });
    const dark = M.time === 'storm' ? 1 : M.time === 'sunset' ? .5 : 0;
    U.uSpot.value = dark && r > .5 ? dark * 2.2 : 0;
    u.glow.visible = dark > 0;
    h.localToWorld(U.uSpotP.value.set(-.42, -1.25, -1.6));
    const tt = climber && S.dist < 160 && !S.att ? climber.position : null;
    if (tt) U.uSpotD.value.copy(tt).sub(U.uSpotP.value).normalize();
    else U.uSpotD.value.set(-Math.sin(S.yaw) * .8, -.75, -Math.cos(S.yaw) * .8).normalize();
    R.aimSun(S.p);
    W.scatterUpdate(R.camera.position);
    const gy = S.gy == null ? R.heightAt(S.p.x, S.p.z) : S.gy;
    gp.set(S.p.x, gy, S.p.z);
    const near = clamp(1 - (S.p.y - SK - gy) / 26, 0, 1) * clamp((r - .5) * 2, 0, 1);
    const line = 5150 - U.uSnow.value;
    S.vis += (R.sunVisAt(S.p) - S.vis) * Math.min(1, dt * 4);
    W.fxUpdate(dt, R.camera, { wind: { x: M.wind[0] + S.gust.x, z: M.wind[1] + S.gust.z }, snow: M.snow ? .95 : S.p.y > 5200 ? clamp((S.p.y - 5200) / 1500, 0, .5) : 0, ground: gp, wash: near * near * (padUnder() ? .55 : 1), snowy: gy > line - 100, vis: S.vis });
    const bright = M.snow ? 0 : clamp((gy - line) / 500, 0, 1) * S.vis;
    S.eye = S.eye == null ? bright : lerp(S.eye, bright, Math.min(1, dt * 1.2));
    R.post.uExp.value = R.time.exp * (1 - .46 * S.eye); // eyes adapt to sunlit snow
    const p = R.post;
    p.uHit.value *= Math.exp(-dt * 2.4);
    p.uFrost.value = lerp(p.uFrost.value, M.snow ? .62 : clamp((S.p.y - 6000) / 3500, 0, .3), Math.min(1, dt));
    p.uFade.value = Math.max(0, Math.min(1, p.uFade.value + (G.fade ? dt * 3 : -dt * 1.6)));
    A.update({ on: G.state === 'fly' || G.state === 'end' ? r : 0, load: S.load, spd: S.v.length(), gust: G.state === 'fly' ? M.wind[2] : 0, winch: S.moving && S.wl > 0 && G.state === 'fly' });
  }
  G.step = function (dt) {
    if (G.state === 'pause') return;
    const n = Math.max(1, Math.ceil(dt / .02));
    if (G.state !== 'menu' && !S.dead) for (let i = 0; i < n; i++) {
      fly(dt / n);
      if (S.dead) break;
      heli.position.copy(S.p);
      heli.rotation.set(S.pit, S.yaw, S.rol);
      heli.updateMatrixWorld();
      winch(dt / n);
      rescue(dt / n);
    }
    if (G.state === 'menu') {
      S.t += dt;
      S.rpm = 0;
      menuA += dt * .035;
      const c = R.camera, a = 2.05 + Math.sin(menuA) * .55;
      cpos.set(S.p.x + Math.sin(a) * 13.5, S.p.y + .1 + .7 * Math.sin(menuA * .7), S.p.z + Math.cos(a) * 13.5);
      cpos.y = Math.max(cpos.y, R.heightAt(cpos.x, cpos.z) + .8);
      c.position.copy(cpos);
      const port = innerWidth < innerHeight, sx = port ? 0 : -3.6;
      c.lookAt(S.p.x + Math.cos(a) * sx, S.p.y + (port ? -3.4 : 1.5), S.p.z - Math.sin(a) * sx);
      const f = port ? 72 : 48;
      if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); }
    } else camera(dt);
    present(dt);
  };
  G.debug = { warp: (x, y, z) => { S.p.set(x, y, z); S.v.set(0, 0, 0); S.ground = false; S.rpm = 1; camInit = true; W.scatterUpdate(S.p, true); R.cut(); } };
})();
