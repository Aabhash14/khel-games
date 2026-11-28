// Hawai Jahaj: the world. Terrain of all Nepal from NEPAL.heightAt, runways, cities, rivers,
// lakes, the glowing border, peak labels, sky, clouds and the aircraft models.
// 1 unit = 1 km. Heights are exaggerated by EX so the Himalaya feels huge.
(function () {
  const HJ = (window.HJ = window.HJ || {});
  const N = window.NEPAL;
  const EX = 1.8, VF = 1; // VF: vertical travel compression relative to horizontal
  const X0 = -470, X1 = 470, Z0 = -300, Z1 = 280, STEP = 1.5;
  const NX = Math.round((X1 - X0) / STEP) + 1, NZ = Math.round((Z1 - Z0) / STEP) + 1;
  let H = null; // grid heights in world units

  // runways in world space
  const RWY = N.AIRPORTS.map((a) => {
    const p = N.project(a[3], a[4]), hd = a[6] * Math.PI / 180;
    return { code: a[0], name: a[1], ne: a[2], x: p.x, z: p.z, elev: a[5], y: a[5] / 1000 * EX, hdg: a[6], dx: Math.sin(hd), dz: -Math.cos(hd), len: a[7], w: 0.07 };
  });
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  // local runway coordinates: along (0 = centre), across
  function rwLocal(r, x, z) { const ox = x - r.x, oz = z - r.z; return { a: ox * r.dx + oz * r.dz, c: ox * r.dz - oz * r.dx }; }
  // raw height (world units) with runway pads flattened
  function rawY(x, z) {
    let h = N.heightAt(x, z, 0.5) / 1000 * EX;
    for (let i = 0; i < RWY.length; i++) {
      const r = RWY[i], ox = x - r.x, oz = z - r.z;
      if (ox * ox + oz * oz > 36) continue;
      const l = rwLocal(r, x, z);
      const da = Math.max(0, Math.abs(l.a) - r.len / 2 - 0.4), dc = Math.max(0, Math.abs(l.c) - 0.35);
      const d = Math.hypot(da, dc), k = 1 - smooth(0, 2.6, d);
      h = h + (r.y - 0.004 - h) * k;
    }
    if (N.lakeAt(x, z)) h -= 0.01;
    return h;
  }
  function groundY(x, z) {
    if (!H) return rawY(x, z);
    const fx = (x - X0) / STEP, fz = (z - Z0) / STEP;
    if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return 0.1;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = H[j * NX + i], b = H[j * NX + i + 1], c = H[(j + 1) * NX + i], d = H[(j + 1) * NX + i + 1];
    let y = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    // exact flat runway surface
    for (let k = 0; k < RWY.length; k++) {
      const r = RWY[k], ox = x - r.x, oz = z - r.z;
      if (ox * ox + oz * oz > 4) continue;
      const l = rwLocal(r, x, z);
      if (Math.abs(l.a) < r.len / 2 + 0.3 && Math.abs(l.c) < 0.25) return r.y;
    }
    return y;
  }
  function onRunway(x, z, slack) {
    for (const r of RWY) {
      const l = rwLocal(r, x, z);
      if (Math.abs(l.a) <= r.len / 2 + (slack || 0.05) && Math.abs(l.c) <= r.w / 2 + 0.03) return r;
    }
    return null;
  }

  function buildTerrain(scene) {
    H = new Float32Array(NX * NZ);
    const pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3);
    for (let j = 0; j < NZ; j++) {
      const z = Z0 + j * STEP;
      for (let i = 0; i < NX; i++) {
        const x = X0 + i * STEP, k = j * NX + i;
        const y = rawY(x, z); H[k] = y;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        const m = y / EX * 1000;
        let c = N.colourAt(m, x, z);
        if (m < 1600) c = [c[0] * 0.78, c[1] * 0.8, c[2] * 0.72];
        if (N.lakeAt(x, z)) c = [0.2, 0.42, 0.55];
        const ll = N.unproject(x, z);
        if (!N.inside(ll.lon, ll.lat)) { // Tibet / India: desaturated and dimmer
          const g = (c[0] + c[1] + c[2]) / 3;
          c = [c[0] * 0.45 + g * 0.55, c[1] * 0.45 + g * 0.55, c[2] * 0.45 + g * 0.55];
          if (m > 4200 && m < 5200) c = [0.62, 0.56, 0.48];
          c = c.map((v) => v * 0.86);
        }
        col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
      }
    }
    const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
    let p = 0;
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    scene.add(mesh);
    // sea of plains beyond the grid
    const far = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x8a9670 }));
    far.rotation.x = -Math.PI / 2; far.position.y = 0.05; far.renderOrder = -1;
    const hole = new THREE.Group(); hole.add(far); scene.add(hole);
    far.material.polygonOffset = true; far.material.polygonOffsetFactor = 4; far.material.polygonOffsetUnits = 4;
  }

  // ribbon that hugs the terrain along a polyline of world points
  function ribbon(pts, width, lift, mat) {
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.8));
      for (let s = 0; s < n; s++) dense.push({ x: a.x + (b.x - a.x) * s / n, z: a.z + (b.z - a.z) * s / n });
    }
    dense.push(pts[pts.length - 1]);
    const pos = [];
    for (let i = 0; i < dense.length; i++) {
      const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const px = -tz * width / 2, pz = tx * width / 2, d = dense[i];
      pos.push(d.x + px, groundY(d.x + px, d.z + pz) + lift, d.z + pz, d.x - px, groundY(d.x - px, d.z - pz) + lift, d.z - pz);
    }
    const idx = [];
    for (let i = 0; i < dense.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return new THREE.Mesh(g, mat);
  }

  function label(text, sub, colour, big) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 512; c.height = 128;
    x.font = '800 46px Mukta, sans-serif'; x.textAlign = 'center';
    x.shadowColor = 'rgba(0,0,0,.85)'; x.shadowBlur = 10;
    x.fillStyle = colour; x.fillText(text, 256, 56);
    if (sub) { x.font = '500 32px Mukta, sans-serif'; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(sub, 256, 98); }
    const t = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, sizeAttenuation: false, transparent: true, fog: false }));
    s.scale.set(big ? 0.2 : 0.15, big ? 0.05 : 0.0375, 1);
    s.center.set(0.5, 0);
    (HJ.labels = HJ.labels || []).push({ s, big: !!big });
    return s;
  }

  function buildFeatures(scene) {
    const P = (lon, lat) => N.project(lon, lat);
    // rivers
    const riverMat = new THREE.MeshBasicMaterial({ color: 0x4f9fd0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    N.RIVERS.forEach((r) => scene.add(ribbon(r[2].map((q) => P(q[0], q[1])), 0.55, 0.012, riverMat)));
    // lakes
    N.LAKES.forEach((l) => {
      const p = P(l[2], l[3]);
      const m = new THREE.Mesh(new THREE.CircleGeometry(l[4] * 1.05, 32), new THREE.MeshLambertMaterial({ color: 0x3b7fa6, emissive: 0x0b2a40 }));
      m.rotation.x = -Math.PI / 2; m.position.set(p.x, groundY(p.x, p.z) + 0.02, p.z); scene.add(m);
    });
    // border: a glowing crimson wall along the real ring
    const ring = N.RING.map((q) => P(q[0], q[1])); ring.push(ring[0]);
    const dense = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5));
      for (let s = 0; s < n; s++) dense.push({ x: a.x + (b.x - a.x) * s / n, z: a.z + (b.z - a.z) * s / n });
    }
    dense.push(dense[0]);
    const pos = [], al = [];
    dense.forEach((d) => { const y = groundY(d.x, d.z); pos.push(d.x, y - 0.05, d.z, d.x, y + 0.9, d.z); al.push(1, 0); });
    const idx = [];
    for (let i = 0; i < dense.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bg.setAttribute('alpha', new THREE.Float32BufferAttribute(al, 1)); bg.setIndex(idx);
    const wall = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 } },
      vertexShader: 'attribute float alpha; varying float va; void main(){ va = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float t; varying float va; void main(){ float a = pow(va, 2.2) * (0.75 + 0.25*sin(t*2.0)); gl_FragColor = vec4(1.0, 0.25, 0.32, a); }'
    }));
    scene.add(wall); HJ.borderWall = wall;
    // cities: clustered buildings
    const bgeo = new THREE.BoxGeometry(1, 1, 1); bgeo.translate(0, 0.5, 0);
    const cities = N.CITIES;
    let total = 0; cities.forEach((c) => (total += c[4] === 1 ? 320 : c[4] === 2 ? 130 : 40));
    const inst = new THREE.InstancedMesh(bgeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), total);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), cc = new THREE.Color();
    const pal = [0xf1e6d2, 0xe0c9a6, 0xd9784c, 0xc8d4dc, 0xf5f0e8, 0xb85c3c, 0xe8d36a];
    let n = 0, seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    cities.forEach((c) => {
      const p = P(c[2], c[3]), cnt = c[4] === 1 ? 320 : c[4] === 2 ? 130 : 40, R = c[4] === 1 ? 3.2 : c[4] === 2 ? 1.8 : 0.8;
      for (let i = 0; i < cnt; i++) {
        const a = rnd() * 6.283, r = Math.pow(rnd(), 0.7) * R, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (RWY.some((rw) => { const l = rwLocal(rw, x, z); return Math.abs(l.a) < rw.len / 2 + 1 && Math.abs(l.c) < 0.5; })) { m4.makeScale(0, 0, 0); inst.setMatrixAt(n++, m4); continue; }
        const w = 0.035 + rnd() * 0.05, h = (0.015 + rnd() * 0.05) * (1.4 - r / R) * (c[4] === 1 ? 1.3 : 1);
        ps.set(x, groundY(x, z) - 0.01, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 3); sc.set(w, h, w * (0.7 + rnd() * 0.6));
        m4.compose(ps, q, sc); inst.setMatrixAt(n, m4); inst.setColorAt(n, cc.setHex(pal[(rnd() * pal.length) | 0])); n++;
      }
    });
    inst.count = n; scene.add(inst);
    // city lights glow sprites + labels for big cities
    cities.forEach((c) => {
      if (c[4] > 2) return;
      const p = P(c[2], c[3]);
      const s = label(c[0], c[1], '#ffe7b0', false); s.position.set(p.x, groundY(p.x, p.z) + 0.25, p.z); scene.add(s);
    });
    // peaks
    N.PEAKS.forEach((k) => {
      const p = P(k[2], k[3]);
      const s = label(k[0] + ' ' + k[4].toLocaleString('en') + ' m', k[1], '#ffffff', k[4] > 8000);
      s.position.set(p.x, groundY(p.x, p.z) + 0.4, p.z); scene.add(s);
    });
    // runways
    const tc = document.createElement('canvas'); tc.width = 64; tc.height = 512;
    const tx = tc.getContext('2d');
    tx.fillStyle = '#3a3d42'; tx.fillRect(0, 0, 64, 512);
    tx.fillStyle = '#f2f2f2'; for (let y = 40; y < 470; y += 36) tx.fillRect(30, y, 4, 18);
    tx.fillRect(2, 0, 3, 512); tx.fillRect(59, 0, 3, 512);
    for (let i = 0; i < 6; i++) { tx.fillRect(8 + i * 8, 6, 4, 22); tx.fillRect(8 + i * 8, 484, 4, 22); }
    const rtex = new THREE.CanvasTexture(tc); rtex.anisotropy = 4;
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false });
    const lgeo = new THREE.SphereGeometry(0.0018, 6, 4);
    RWY.forEach((r) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.len), new THREE.MeshLambertMaterial({ map: rtex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.rotation.order = 'YXZ'; m.rotation.y = -r.hdg * Math.PI / 180; m.rotation.x = -Math.PI / 2;
      m.position.set(r.x, r.y + 0.002, r.z); scene.add(m);
      // apron
      const ap = new THREE.Mesh(new THREE.PlaneGeometry(0.3, r.len * 0.35), new THREE.MeshLambertMaterial({ color: 0x5c6066, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      ap.rotation.order = 'YXZ'; ap.rotation.y = m.rotation.y; ap.rotation.x = -Math.PI / 2;
      ap.position.set(r.x + r.dz * 0.22, r.y + 0.001, r.z - r.dx * 0.22); scene.add(ap);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.02), new THREE.MeshLambertMaterial({ color: 0xe9e2d0 }));
      tw.position.set(r.x + r.dz * 0.3, r.y + 0.025, r.z - r.dx * 0.3); scene.add(tw);
      // edge lights
      const nL = Math.max(4, Math.round(r.len / 0.12));
      for (let i = 0; i <= nL; i++) for (const s of [-1, 1]) {
        const a = -r.len / 2 + r.len * i / nL, l = new THREE.Mesh(lgeo, lightMat);
        l.position.set(r.x + r.dx * a + r.dz * s * (r.w / 2 + 0.006), r.y + 0.004, r.z + r.dz * a - r.dx * s * (r.w / 2 + 0.006)); scene.add(l);
      }
      const s = label(r.code + ' · ' + r.name, r.ne, '#7fe3ff', false); s.position.set(r.x, r.y + 0.15, r.z); scene.add(s); r.label = s;
    });
  }

  function buildSky(scene) {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: new THREE.Vector3(0.5, 0.45, -0.3).normalize() } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: 'uniform vec3 sun; varying vec3 vd; void main(){ float h = vd.y; vec3 top = vec3(0.16,0.36,0.72); vec3 hor = vec3(0.74,0.84,0.93); vec3 c = mix(hor, top, smoothstep(0.0,0.45,h)); c = mix(c, vec3(0.62,0.66,0.62), smoothstep(0.0,-0.2,h)); float s = max(dot(vd, sun),0.0); c += vec3(1.0,0.9,0.7)*(pow(s,600.0)*2.0 + pow(s,12.0)*0.25); gl_FragColor = vec4(c,1.0); }'
    }));
    sky.renderOrder = -10; scene.add(sky); HJ.sky = sky;
    // clouds
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 14; i++) {
      const cx = 30 + Math.random() * 68, cy = 50 + Math.random() * 30, r = 18 + Math.random() * 22;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85 });
    const grp = new THREE.Group();
    for (let i = 0; i < 260; i++) {
      const s = new THREE.Sprite(mat), sz = 4 + Math.random() * 9;
      const px = X0 + Math.random() * (X1 - X0), pz = Z0 + Math.random() * (Z1 - Z0);
      s.position.set(px, Math.max(groundY(px, pz) + 1.5, 6 + Math.random() * 5), pz); s.scale.set(sz, sz * 0.5, 1); grp.add(s);
    }
    scene.add(grp);
  }

  // ---------- aircraft (built in metres, nose toward -z) ----------
  function buildPlane(type) {
    const otter = type === 'otter';
    const g = new THREE.Group();
    const white = new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }), blue = new THREE.MeshLambertMaterial({ color: 0x1d4fa8 });
    const red = new THREE.MeshLambertMaterial({ color: 0xd2203a }), dark = new THREE.MeshLambertMaterial({ color: 0x1a2230 });
    const grey = new THREE.MeshLambertMaterial({ color: 0x9aa3ad }), glass = new THREE.MeshLambertMaterial({ color: 0x223a55, emissive: 0x0b1a2a });
    const L = otter ? 15.8 : 27, R = otter ? 0.95 : 1.4, span = otter ? 19.8 : 27;
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
    add(new THREE.CylinderGeometry(R, R, L * 0.7, 16), white, 0, 0, 0, Math.PI / 2);
    const nose = add(new THREE.SphereGeometry(R, 16, 12), white, 0, -0.05, -L * 0.35); nose.scale.set(1, 0.92, otter ? 1.6 : 2.2);
    add(new THREE.CylinderGeometry(R * 0.35, R, L * 0.3, 16), white, 0, R * 0.25, L * 0.5, Math.PI / 2).scale.set(1, 1, 1);
    add(new THREE.BoxGeometry(R * 1.3, R * 0.4, 0.9), glass, 0, R * 0.55, -L * 0.35 - (otter ? 1.0 : 1.6), -0.5);
    // livery stripes (Himal Air)
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, R * 0.28, L * 0.78), blue, s * R * 0.98, R * 0.05, 0.6);
      add(new THREE.BoxGeometry(0.06, R * 0.12, L * 0.7), red, s * R * 0.96, -R * 0.28, 0.6);
      for (let i = 0; i < (otter ? 6 : 14); i++) add(new THREE.BoxGeometry(0.07, 0.32, 0.26), glass, s * R * 0.99, R * 0.42, -L * 0.25 + i * (otter ? 1.2 : 1.15));
    }
    // wing
    const wy = otter ? R * 1.05 : R * 1.0;
    add(new THREE.BoxGeometry(span, 0.32, otter ? 1.9 : 2.4), white, 0, wy, -L * 0.06);
    // tail
    const fin = add(new THREE.BoxGeometry(0.25, otter ? 3 : 4.6, otter ? 2.2 : 3.2), blue, 0, R + (otter ? 1.3 : 2.1), L * 0.56, 0.0);
    fin.rotation.x = -0.35;
    add(new THREE.BoxGeometry(0.27, 0.5, 1.6), red, 0, R + (otter ? 1.9 : 3.0), L * 0.6, -0.35);
    add(new THREE.BoxGeometry(otter ? 6.4 : 7.4, 0.2, 1.6), white, 0, otter ? R * 0.6 : R + 4.0, L * (otter ? 0.6 : 0.68));
    // engines and props
    const props = [];
    const ex = otter ? 2.9 : 4.1;
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.55, 0.65, otter ? 3 : 4.4, 12), white, s * ex, wy - 0.25, -L * 0.06 - 0.9, Math.PI / 2);
      add(new THREE.BoxGeometry(0.05, 0.3, 2), blue, s * ex + s * 0.6, wy - 0.25, -L * 0.06 - 0.9);
      const spin = add(new THREE.ConeGeometry(0.32, 0.8, 10), dark, s * ex, wy - 0.25, -L * 0.06 - (otter ? 2.8 : 3.5), -Math.PI / 2);
      const pg = new THREE.Group(); pg.position.set(s * ex, wy - 0.25, -L * 0.06 - (otter ? 2.6 : 3.3));
      const nb = otter ? 3 : 6;
      for (let i = 0; i < nb; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, otter ? 1.3 : 1.95, 0.05), dark); b.position.y = (otter ? 0.65 : 0.97); const h = new THREE.Group(); h.rotation.z = i / nb * Math.PI * 2; h.add(b); pg.add(h); }
      const disc = new THREE.Mesh(new THREE.CircleGeometry(otter ? 1.3 : 1.95, 24), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false }));
      pg.add(disc); g.add(pg); props.push(pg); void spin;
    }
    // gear
    const gear = new THREE.Group(); g.add(gear);
    const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
    const gearH = otter ? 1.4 : 1.6;
    const gpos = otter ? [[-1.4, 0.3], [1.4, 0.3], [0, -L * 0.3]] : [[-1.3, 0.6], [1.3, 0.6], [0, -L * 0.36]];
    gpos.forEach((p) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, gearH, 0.15), grey); leg.position.set(p[0], -R - gearH / 2 + 0.3, p[1]); gear.add(leg);
      const w = new THREE.Mesh(wheel, dark); w.rotation.z = Math.PI / 2; w.position.set(p[0], -R - gearH + 0.3, p[1]); gear.add(w);
    });
    // nav lights
    const navR = add(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2030 }), -span / 2, wy, -L * 0.06);
    const navG = add(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0x20ff60 }), span / 2, wy, -L * 0.06);
    const strobe = add(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, R + (otter ? 3 : 4.6), L * 0.66);
    const beacon = add(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 }), 0, -R, 0);
    void navR; void navG;
    const outer = new THREE.Group(); outer.add(g);
    g.scale.setScalar(0.002); // metres -> km, 2x for visibility
    outer.userData = { props, gear, strobe, beacon, gearDrop: (R + gearH - 0.3) * 0.002, belly: R * 0.002, fixedGear: otter };
    outer.rotation.order = 'YXZ';
    return outer;
  }

  // glide-path guide rings and a light pillar at the destination
  function buildGuide(scene) {
    const grp = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x45e0ff, transparent: true, opacity: 0.7, fog: false, depthWrite: false });
    const rings = [];
    for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 6, 28), ringMat); grp.add(r); rings.push(r); }
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 14, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x45e0ff, transparent: true, opacity: 0.22, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    grp.add(pil);
    const wp = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.8, fog: false }));
    grp.add(wp);
    scene.add(grp);
    return {
      grp, rings, pil, wp,
      set(r, end, wpPos) { // end: +1 or -1, which threshold you land from
        const tx = r.x - r.dx * end * r.len / 2, tz = r.z - r.dz * end * r.len / 2;
        rings.forEach((m, i) => {
          const d = 1.2 + i * 1.6, x = tx - r.dx * end * d, z = tz - r.dz * end * d;
          m.position.set(x, Math.max(r.y + 0.03 + d * Math.tan(3.2 * Math.PI / 180) * EX * VF, groundY(x, z) + 0.12), z);
          m.rotation.set(0, -r.hdg * Math.PI / 180, 0);
        });
        pil.position.set(r.x, r.y + 7, r.z);
        wp.visible = !!wpPos;
        if (wpPos) { wp.position.set(wpPos.x, wpPos.y, wpPos.z); }
      }
    };
  }

  HJ.W = { EX, VF, RWY, groundY, onRunway, rwLocal, buildTerrain, buildFeatures, buildSky, buildPlane, buildGuide, bounds: { X0, X1, Z0, Z1 } };
})();
