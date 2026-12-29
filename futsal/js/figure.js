// One player: clothes, skin and head are skinned to the same thirteen bones. The skeleton is that player's own, so a tall keeper has long legs, not a scaled-up body.
// Poses are procedural: feet are planted by distance travelled, legs and arms are solved with two-bone IK, and the kicking foot goes to the real ball.
import { KICK } from './constants.js';
import { speedOf } from './players.js';
import { faceMaterial } from './faces.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const B = { pelvis: 0, chest: 1, head: 2, thL: 3, thR: 4, shL: 5, shR: 6, ftL: 7, ftR: 8, uaL: 9, uaR: 10, faL: 11, faR: 12 }; // same order as in the build script
const REST = ['pelvis', 'chest', 'head', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'shL', 'shR', 'elL', 'elR'];

// The kit is one picture per player: shirt front, shirt back, shorts, socks, shoes and a row of plain colours.
function kit(T, look, shoe) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d'), box = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); }, num = (t, px, X, Y, c = look.num, a = 'center') => { x.fillStyle = c; x.textAlign = a; x.font = `400 ${px}px Anton, Impact, sans-serif`; x.fillText(t, X, Y); };
  for (const X of [0, 512]) { // 512 px = 0.7 m across, 0.66 m up from the hem
    x.save(); x.beginPath(); x.rect(X, 0, 512, 512); x.clip(); box(look.shirt, X, 0, 512, 512);
    if (look.gk) { x.globalAlpha = 0.16; for (let i = -6; i < 14; i++) { x.fillStyle = '#000'; x.beginPath(); x.moveTo(X + i * 64, 512); x.lineTo(X + i * 64 + 30, 512); x.lineTo(X + i * 64 + 230, 0); x.lineTo(X + i * 64 + 200, 0); x.fill(); } x.globalAlpha = 1; }
    else if (look.band) { box(look.trim, X, 206, 512, 66); box('rgba(255,255,255,.9)', X, 200, 512, 4); box(look.sleeve, X, 0, 96, 512); box(look.sleeve, X + 416, 0, 96, 512); }
    else { for (let i = 2; i < 7; i++) box(look.trim, X + 28 + i * 56, 0, 8, 512); box(look.sleeve, X, 0, 92, 512); box(look.sleeve, X + 420, 0, 92, 512); }
    if (X) { if (!look.gk && !look.band) box(look.shirt, X + 166, 128, 180, 196); num(look.n, 170, X + 256, 306); num(look.name.split(' ').pop().toUpperCase(), 30, X + 256, 112); } else { if (!look.band && !look.gk) box(look.shirt, 206, 176, 100, 100); num(look.n, 74, 256, 264, look.band && !look.gk ? '#fff' : look.num); x.fillStyle = look.num; x.beginPath(); x.moveTo(302, 104); x.lineTo(334, 104); x.lineTo(334, 126); x.quadraticCurveTo(332, 142, 318, 150); x.quadraticCurveTo(304, 142, 302, 126); x.fill(); x.fillStyle = look.shirt; x.font = '400 15px Anton, sans-serif'; x.fillText(look.gk ? 'GK' : look.crest ?? '', 318, 128); }
    x.restore();
  }
  box(look.shorts, 0, 512, 512, 348); box(look.gk ? look.shirt : look.trim, 0, 838, 512, 9); num(look.n, 58, 356, 800, look.sn ?? '#fff');                                    // shorts
  box(look.socks, 512, 512, 116, 348); box(look.trim, 512, 526, 116, 9); box(look.trim, 512, 544, 116, 9);                               // socks
  const S = 389, sx = 635, sy = 512; x.drawImage(shoe, sx, sy, S, S); x.globalCompositeOperation = 'multiply'; box(look.shoe, sx, sy, S, S); x.globalCompositeOperation = 'source-over'; x.save(); x.beginPath(); x.rect(sx + S * 0.2, sy, S * 0.8, S * 0.3); x.clip(); x.globalAlpha = 0.75; box('#c9b48c', sx, sy, S, S * 0.3); x.restore(); // gum sole
  [look.collar ?? look.trim, look.sleeve, '#eceae0', '#fff'].forEach((c, i) => box(c, i * 64, 960, 64, 64));
  // a little dirt in the colour, so flat cloth is not perfectly flat
  const im = x.getImageData(0, 0, 1024, 1024), d = im.data; let r = 7; for (let i = 0; i < d.length; i += 4) { r = (r * 1103515245 + 12345) & 0x7fffffff; const k = 1 + ((r >> 16) % 100 - 50) * 0.0009; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(cv); t.flipY = false; t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
}
function clothMaterial(T, map, U, near) { // the far one leaves out weave and folds: they are smaller than a pixel from there
  const mat = new T.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.75, side: T.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vMt; varying vec3 vLp; uniform float uFl, uT;')
      // cloth: ripples travel down and grow with speed; aM.w is how free the cloth is, 1 at the hem
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt = aM; vLp = position; transformed += normal * aM.w * (sin(position.y * 34. + uT * 13. + position.z * 9.) * .35 + sin(position.y * 19. - uT * 17. + position.x * 23.) * .3) * (.002 + uFl * .014); transformed.x -= aM.w * uFl * .05 * max(0., -normal.x); // wind lifts the back, never pushes the front through the body');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMt; varying vec3 vLp;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMt.x; diffuseColor.rgb *= gl_FrontFacing ? 1. : .35; // the inside of a hem is in shade')
      .replace('#include <normal_fragment_maps>', !near ? '' : `float wv = vMt.z / max(1., length(fwidth(vLp)) * 900.); normal = normalize(normal + wv * .11 * vec3(sin(vLp.z * 1400.), sin(vLp.y * 1400.), 0.)); // woven mesh, faded out before it can shimmer
        vec3 fp = vLp * vec3(1., .55, 1.); float fo = sin(fp.y * 52. + sin(fp.z * 21. + fp.x * 13.) * 2.2) + .6 * sin(fp.y * 31. - fp.z * 47. + sin(fp.x * 19.) * 1.7); normal = normalize(normal + (.3 + vMt.w * .7) * vMt.z * .3 * vec3(fo * .6, fo, 0.)); // folds, deepest where the cloth hangs free`)
      .replace('#include <aomap_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.5); reflectedLight.indirectDiffuse += vMt.z * diffuseColor.rgb * rim * .25; // cloth fuzz');
  };
  mat.customProgramCacheKey = () => (near ? 'cloth' : 'clothFar'); return mat;
}
function skinMaterial(T, map, tone) {
  const m = new T.MeshStandardMaterial({ map, color: tone, roughness: 0.52, envMapIntensity: 0.6, bumpMap: map, bumpScale: 0.0012 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.5); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.30, .11, .07) * (.12 + rim * .6); // light that has gone under the skin comes back red'); };
  m.customProgramCacheKey = () => 'skin'; return m;
}

export function createFigure(T, look, face, body) {
  const R = body.j, U = { uFl: { value: 0 }, uT: { value: 0 } }, group = new T.Group(), bones = REST.map(() => new T.Bone()), len = (a, b) => R[a].distanceTo(R[b]), THIGH = len('hipR', 'kneeR'), SHIN = len('kneeR', 'ankR'), UA = len('shR', 'elR'), FA = len('elR', 'wrR'), ANK = R.ankR.y, HIP = ANK + (THIGH + SHIN) * 0.965;
  const v = () => new T.Vector3(), hipL = v(), t0 = v(), t1 = v(), t2 = v(), mid = v(), X = v(), Y = v(), Z = v(), M4 = new T.Matrix4(), feet = [v(), v()], hands = [v(), v()], qP = new T.Quaternion(), qC = new T.Quaternion(), qH = new T.Quaternion(), qF = new T.Quaternion(), E = new T.Euler(), off = v();
  const S = { ph: Math.random(), dive: 0, fall: 0, kick: 0, crouch: 0, cel: 0, yaw: 0, spd: 0, ax: 0, lvx: 0, lvz: 0 };
  // orient a bone whose bind pose points straight down
  const aim = (bone, from, to, fx, fy, fz) => { Y.copy(from).sub(to).normalize(); X.set(fx, fy, fz); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); M4.makeBasis(X, Y, Z); bone.position.copy(from); bone.quaternion.setFromRotationMatrix(M4); };
  const limb = (up, lo, a, target, l1, l2, px, py, pz) => { // two-bone IK, bending towards the pole
    t1.copy(target).sub(a); let d = t1.length(); const max = (l1 + l2) * 0.995; if (d > max) { t1.multiplyScalar(max / d); d = max; target.copy(a).add(t1); } t1.divideScalar(d || 1);
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); t2.set(px, py, pz); t2.addScaledVector(t1, -t2.dot(t1)).normalize(); mid.copy(a).addScaledVector(t1, k).addScaledVector(t2, h); aim(bones[up], a, mid, t2.x, t2.y, t2.z); aim(bones[lo], mid, target, t2.x, t2.y, t2.z);
  };
  // rest pose: every bone starts along the player's real limb, so nothing shears when it bends
  REST.forEach((k, i) => bones[i].position.copy(R[k])); for (const s of ['L', 'R']) { aim(bones[B['th' + s]], R['hip' + s], R['knee' + s], 1, 0, 0); aim(bones[B['sh' + s]], R['knee' + s], R['ank' + s], 1, 0, 0); const w = R['wr' + s], a = R['sh' + s], e = R['el' + s]; t1.copy(w).sub(a).normalize(); t2.copy(e).sub(a); t2.addScaledVector(t1, -t2.dot(t1)).normalize(); aim(bones[B['ua' + s]], a, e, t2.x, t2.y, t2.z); aim(bones[B['fa' + s]], e, w, t2.x, t2.y, t2.z); }
  group.add(...bones); group.updateMatrixWorld(true); const skel = new T.Skeleton(bones), skinned = (g, m) => { const q = new T.SkinnedMesh(g, m); q.bind(skel, new T.Matrix4()); q.castShadow = q.receiveShadow = true; g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.95, 0), 1.7); group.add(q); // roomy enough for a dive or a fall; off screen it is not drawn
    return q; };
  const km = kit(T, look, body.shoe), mesh = skinned(body.parts.cloth, clothMaterial(T, km, U, true)), meshFar = skinned(body.parts.clothFar, clothMaterial(T, km, U, false)), sm = skinMaterial(T, body.skin, body.tone), skins = [skinned(body.parts.skin, sm), skinned(body.parts.skinFar, sm)], fm = faceMaterial(T, face.tex);
  const heads = face.lods.map((g) => { const p = g.attributes.position, si = new Uint8Array(p.count * 4), sw = new Uint8Array(p.count * 4); for (let i = 0; i < p.count; i++) { const h = Math.round(255 * ease(clamp((p.getY(i) - R.neck.y + 0.01) / (R.head.y - R.neck.y + 0.03), 0, 1))); si[i * 4] = B.head; si[i * 4 + 1] = B.chest; sw[i * 4] = h; sw[i * 4 + 1] = 255 - h; } g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true)); return skinned(g, fm); }); // the neck bends, the skull does not
  const from = (a, b) => R[b].clone().sub(R[a]), dHip = [from('pelvis', 'hipL'), from('pelvis', 'hipR')], dCh = from('pelvis', 'chest'), dHead = from('chest', 'head'), dSh = [from('chest', 'shL'), from('chest', 'shR')];
  const out = { group, mesh, look, heads, eye: R.eye.y, h: body.h, feetW: [v(), v()], lod(n) { mesh.visible = heads[0].visible = skins[0].visible = n === 0; meshFar.visible = heads[1].visible = skins[1].visible = n !== 0; },
    // x, z, face are interpolated; ball is in world space
    pose(a, x, z, face, ball, dt, time, st) {
      const cf = Math.cos(face), sf = Math.sin(face), bx = (ball.x - x) * cf + (ball.z - z) * sf, bz = -(ball.x - x) * sf + (ball.z - z) * cf, k = 1 - Math.exp(-dt * 14), v0 = speedOf(a); S.spd += (v0 - S.spd) * k; const V = S.spd;
      S.lvx += ((a.vx * cf + a.vz * sf) - S.lvx) * k; S.lvz += ((-a.vx * sf + a.vz * cf) - S.lvz) * k; const n = Math.hypot(S.lvx, S.lvz) || 1, dx = S.lvx / n, dz = S.lvz / n, w = clamp(V / 0.9, 0, 1), run = clamp((V - 2) / 5, 0, 1);
      const D = 1.05 + V * 0.36, duty = lerp(0.62, 0.32, run), S2 = D * duty; S.ph = (S.ph + V / D * dt) % 1;
      const want = (a.jockey > 0.3 ? 0.15 : 0) + (a.gk ? 0.09 : 0) + (a.plant > 0 ? 0.1 : 0) + (a.skill ? 0.08 : 0) + (a.lock ? 0.05 : 0) + run * 0.03; S.crouch += (want - S.crouch) * k; S.cel += ((st.cheer === a.team ? 1 : 0) - S.cel) * k * 0.5;
      const dv = a.gk && a.dive > 0 ? 1 : 0; S.dive += (dv - S.dive) * (1 - Math.exp(-dt * (dv ? 13 : 5))); const side = Math.sign(a.diveZ * cf) || 1, roll = S.dive * 1.22 * side;
      group.position.set(x, S.dive * 0.12, z); group.rotation.set(0, -face, 0); if (S.dive > 0.01) group.rotateX(roll); S.fall += ((a.down > 0.25 ? 1 : 0) - S.fall) * (1 - Math.exp(-dt * (a.down > 0.25 ? 9 : 5))); if (S.fall > 0.01) { group.rotateZ(-S.fall * 1.32); group.position.y += S.fall * 0.13; }
      const hy = HIP - dHip[1].y - S.crouch + Math.cos(S.ph * Math.PI * 4) * 0.022 * w + S.cel * Math.abs(Math.sin(time * 7 + a.idx)) * 0.12, acc = a.plant > 0 ? -0.22 : a.dash ? 0.1 : 0, pitch = (0.03 + run * 0.17 + S.crouch * 1.5 + acc) * (dx > -0.3 ? 1 : 0.2) + (a.tackleT > 0 ? 0.2 : 0);
      off.set(a.plant > 0 ? -0.1 : 0, hy, 0); E.set(-a.lean * 0.6, Math.sin(S.ph * Math.PI * 2) * 0.12 * w, -pitch * 0.4, 'YXZ'); qP.setFromEuler(E); E.set(-a.lean, -Math.sin(S.ph * Math.PI * 2) * 0.22 * w, -pitch, 'YXZ'); qC.setFromEuler(E);
      bones[0].position.copy(off); bones[0].quaternion.copy(qP); bones[1].position.copy(dCh).applyQuaternion(qP).add(bones[0].position); bones[1].quaternion.copy(qC);
      t0.copy(dHead).applyQuaternion(qC); bones[2].position.copy(bones[1].position).add(t0); const e2 = st.eye && st.hero === a ? st.eye : null, look2 = e2 ? clamp(Math.atan2(-(e2.x - x) * sf + (e2.z - z) * cf, (e2.x - x) * cf + (e2.z - z) * sf), -0.8, 0.8) : clamp(Math.atan2(bz, Math.max(0.2, bx)), -0.9, 0.9); S.yaw += (look2 - S.yaw) * k; E.set(0, -S.yaw, e2 ? pitch * 0.5 : -clamp(0.12 + (a === st.owner ? 0.28 : 0), 0, 0.5), 'YXZ'); bones[2].quaternion.setFromEuler(E);
      // feet
      const L = a.lock, kf = 1, wind = L ? L.wind : 1;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1, p = (S.ph + (i ? 0.5 : 0)) % 1, wide = Math.abs(R.hipR.z) + 0.01 + S.crouch * 0.55; let along, up = 0; if (p < duty) along = S2 * (0.5 - p / duty); else { const q = (p - duty) / (1 - duty); along = S2 * (-0.5 + ease(q)); up = Math.sin(q * Math.PI) * lerp(0.07, 0.27, run) + Math.max(0, 0.5 - q) * run * 0.26; }
        const f = feet[i]; f.set(along * dx * w + (1 - w) * (s * 0.04), ANK + up * w, s * wide + along * dz * w); let toe = p > duty ? -0.5 * run * (1 - (p - duty) / (1 - duty)) : 0;
        if (L && i === kf) { // wind up behind the body, sweep through the ball, follow through
          const q = L.t / wind, big = clamp(wind * 3.2, 0.4, 1), ty = clamp(ball.y - 0.02, 0.09, 0.5); if (q < 0.55) { const e = ease(q / 0.55); f.lerp(t0.set(-0.42 * big, 0.2 + 0.3 * big, 0.16), e); toe = -0.7 * e; } else if (q < 1) { const e = (q - 0.55) / 0.45; f.set(-0.42 * big, 0.2 + 0.3 * big, 0.16).lerp(t0.set(clamp(bx - 0.13, 0, 0.75), ty, clamp(bz, -0.3, 0.4)), e * e); toe = -0.7 + e * 0.35; } else { const e = clamp((L.t - wind) / KICK[L.kind].follow, 0, 1), h = Math.sin(Math.min(1, e * 1.5) * Math.PI * 0.5) * (1 - Math.max(0, e - 0.6) * 2.4); f.lerp(t0.set(0.62, 0.12 + 0.5 * big, 0.02), Math.max(0, h)); toe = 0.3 * h; }
        } else if (a.tapT > 0 && !a.gk && i === (a.foot > 0 ? 1 : 0) && bx > -0.3 && Math.hypot(bx, bz) < 1.1 && ball.y < 0.6) { const e = Math.sin(clamp(a.tapT / 0.13, 0, 1) * Math.PI) * 0.9; f.lerp(t0.set(clamp(bx - 0.14, -0.4, 0.8), ANK + 0.02, clamp(bz, -0.6, 0.6)), e); }
        else if (a === st.owner && !a.gk && i === 1 && V < 0.5 && Math.hypot(bx, bz) < 0.75) { f.lerp(t0.set(bx - 0.05, 0.19 + ANK, bz), 0.85); toe = 0.35; } // sole on the ball
        if (S.dive > 0.02) f.lerp(t0.set(s * 0.12, 0.13 + (s === side ? 0.1 : 0), s * 0.2 - side * 0.05), S.dive);
        hipL.copy(dHip[i]).applyQuaternion(qP).add(bones[0].position); limb(i ? B.thR : B.thL, i ? B.shR : B.shL, hipL, f, THIGH, SHIN, 1, 0.12, s * (0.12 + S.crouch * 1.4)); const b = bones[i ? B.ftR : B.ftL]; b.position.copy(f); E.set(0, -s * 0.05, toe); b.quaternion.setFromEuler(E); out.feetW[i].copy(f);
      }
      // arms
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1, sw = Math.sin(S.ph * Math.PI * 2 + (i ? Math.PI : 0) + 1.2) * w * (0.35 + run * 0.65), h = hands[i], sh = hipL.copy(dSh[i]).applyQuaternion(qC).add(bones[1].position); const bend = 0.3 + run * 0.7;
        h.set(0.03 + sw * 0.27 + bend * 0.07, -0.545 + bend * 0.2 + Math.max(0, sw) * 0.16, s * (0.035 + a.jockey * 0.32 + S.crouch * 0.4) - s * Math.max(0, sw) * 0.08); if (L) h.lerp(t0.set(i ? -0.25 : 0.22, -0.15, s * 0.42), clamp(L.t / wind, 0, 1)); h.lerp(t0.set(0.05, 0.5, s * 0.18), S.cel);
        if (a.gk) { h.lerp(t0.set(0.22, -0.34, s * 0.3), 0.8); if (st.owner === a) h.copy(t0.set(0.34, 1.02, s * 0.1)).sub(sh); else if (S.dive > 0.02) h.lerp(t0.set(0.12, 0.52, side * 0.02 + s * 0.07), S.dive); }
        h.add(sh); limb(i ? B.uaR : B.uaL, i ? B.faR : B.faL, sh, h, UA, FA, -0.8, -0.3, s * 0.35);
      }
      U.uFl.value = clamp(V / 7.5, 0, 1); U.uT.value = time + a.idx * 3 + a.team; group.updateMatrixWorld(true); for (const f of out.feetW) f.applyMatrix4(group.matrixWorld);
    } };
  return out;
}
