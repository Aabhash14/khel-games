// Ring Road Race sky: sunlight scattered through air, haze and ozone, baked at high dynamic range.
// The same sky is what you see, what lights and reflects in every surface, and what colours the sun and the fog.
(function () {
  const RR = window.RR, T = window.THREE; if (!T) return;
  const NU = 64, NV = 64, RE = 6360e3, RA = 6440e3, AIR = [5.8e-6, 13.5e-6, 33.1e-6], OZ = [0.65e-6, 1.88e-6, 0.085e-6], BM = 4e-6, HR = 8000, HM = 1200, PI = Math.PI;
  const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

  // what the renderer's ACES curve and the grade turn a linear colour into (fog is mixed in after tone mapping)
  const aces = (c, exp) => {
    const v = c.map((x) => x * exp / 0.6), m = (r, a) => r.map((k) => k[0] * a[0] + k[1] * a[1] + k[2] * a[2]);
    const a = m([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], v).map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
    return RR.GRADE.apply(m([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], a).map((x) => Math.max(0, Math.min(1, x))));
  };

  // th: el and az (sun height and bearing, degrees), haze (1 = clear), air (1 = real; more reddens a low sun), amb (how bright the sky's light is), exp (exposure)
  function bake(th) {
    const el = th.el * PI / 180, az = th.az * PI / 180, sx = Math.cos(el), sy = Math.sin(el), bm = BM * th.haze, BR = AIR.map((x) => x * th.air), h0 = 1400, oy = RE + h0;
    const exitT = (x, y, dx, dy, r2) => { const b = x * dx + y * dy, c = x * x + y * y - r2, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); }; // z handled by callers through x²
    const dens = (h) => [Math.exp(-h / HR), Math.exp(-h / HM), Math.max(0, 1 - Math.abs(h - 25000) / 15000)];
    // optical depth from a point towards the sun; null when the Earth is in the way
    const toSun = (p) => {
      const b = p[0] * sx + p[1] * sy, r2 = p[0] * p[0] + p[1] * p[1] + p[2] * p[2]; if (b < 0 && r2 - b * b < RE * RE) return null;
      const L = -b + Math.sqrt(b * b - r2 + RA * RA), o = [0, 0, 0], n = 10; let t0 = 0;
      for (let k = 1; k <= n; k++) { const t1 = L * (k / n) ** 2, t = (t0 + t1) / 2, d = dens(Math.hypot(p[0] + sx * t, p[1] + sy * t, p[2]) - RE), s = t1 - t0; o[0] += d[0] * s; o[1] += d[1] * s; o[2] += d[2] * s; t0 = t1; } return o;
    };
    const through = (o) => [0, 1, 2].map((c) => Math.exp(-(BR[c] * o[0] + bm * 1.1 * o[1] + OZ[c] * o[2])));
    const sun = through(toSun([0, oy, 0])), px = new Float32Array(NU * NV * 3);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const y = Math.min(1, (j / (NV - 1)) ** 2 + 0.002), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i / (NU - 1) * PI, d = [r * Math.cos(a), y, r * Math.sin(a)], mu = d[0] * sx + d[1] * sy, g = 0.76;
      const pR = 3 / (16 * PI) * (1 + mu * mu), pM = 3 / (8 * PI) * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
      const L = exitT(0, oy, 0, y, RA * RA), od = [0, 0, 0], out = [0, 0, 0], n = 28; let t0 = 0;
      for (let k = 1; k <= n; k++) {
        const t1 = L * (k / n) ** 2, t = (t0 + t1) / 2, s = t1 - t0, p = [d[0] * t, oy + d[1] * t, d[2] * t], q = dens(Math.hypot(...p) - RE); for (let c = 0; c < 3; c++) od[c] += q[c] * s * 0.5;
        const tv = through(od), ls = toSun(p), ts = ls ? through(ls) : [0, 0, 0];
        for (let c = 0; c < 3; c++) { const sR = BR[c] * q[0], sM = bm * q[1]; out[c] += tv[c] * s * ((sR * pR + sM * pM) * ts[c] + (sR + sM) * 0.03 * (ts[c] * 0.8 + [0.012, 0.018, 0.034][c])); od[c] += q[c] * s * 0.5; } // second part: light that bounced more than once
        t0 = t1;
      }
      px.set(out, (j * NU + i) * 3);
    }
    // level it: the light falling on flat ground from the whole sky comes to th.amb
    let e = 0, w = 0; for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = (j * NU + i) * 3, y = (j / (NV - 1)) ** 2, q = y * (j + 0.5); e += lum([px[k], px[k + 1], px[k + 2]]) * q; w += q; }
    const sc = th.amb / (e / w), hf = new Uint16Array(NU * NV * 4), at = (i, j) => [0, 1, 2].map((c) => px[(j * NU + i) * 3 + c] * sc);
    for (let k = 0; k < NU * NV; k++) { for (let c = 0; c < 3; c++) hf[k * 4 + c] = T.DataUtils.toHalfFloat(Math.min(6e4, px[k * 3 + c] * sc)); hf[k * 4 + 3] = T.DataUtils.toHalfFloat(1); }
    const map = new T.DataTexture(hf, NU, NV, T.RGBAFormat, T.HalfFloatType); map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true;
    const hor = [0, 0, 0]; for (let i = 8; i < NU; i++) at(i, 10).forEach((v, c) => hor[c] += v / (NU - 8)); // just above the horizon, leaving out the glare
    const m = Math.max(...sun), f = aces(hor, th.exp);
    return { map, dir: new T.Vector3(Math.sin(az) * sx, sy, Math.cos(az) * sx), sun: new T.Color(sun[0] / m, sun[1] / m, sun[2] / m), zenith: new T.Color(...at(32, NV - 1)), horizon: new T.Color(...hor), fog: new T.Color().setRGB(f[0], f[1], f[2]) };
  }

  const memo = new Map();
  RR.sky = (th) => { if (!memo.has(th)) memo.set(th, bake(th)); return memo.get(th); };

  RR.skyMat = (th) => {
    const s = RR.sky(th), gnd = new T.Color(th.gnd), lit = s.sun.clone().multiplyScalar(th.sunI * s.dir.y * 0.32).add(s.zenith); gnd.multiply(lit);
    return new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { sky: { value: s.map }, sun: { value: s.dir }, sunC: { value: s.sun }, zen: { value: s.zenith }, hor: { value: s.horizon }, gnd: { value: gnd }, cl: { value: th.cloud }, t: { value: 0 }, disc: { value: 1 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform sampler2D sky; uniform vec3 sun, sunC, zen, hor, gnd; uniform float cl, t, disc;
        float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fb(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * n(p); p = p * 2.03 + 11.; a *= .5; } return r; }
        void main(){ vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sun), 0.);
          float u = acos(clamp(dot(normalize(v.xz + 1e-5), normalize(sun.xz)), -1., 1.)) / 3.14159;
          vec3 c = texture2D(sky, (vec2(u, sqrt(y)) * 63. + .5) / 64.).rgb;
          c += sunC * (.16 * pow(s, 40.) + .9 * pow(s, 700.) + disc * 30. * smoothstep(.99965, .9998, s));
          // clouds: lit from low down on the sun's side, sky-coloured in the shade
          vec2 p = v.xz / (y + .16); float a = smoothstep(1. - cl, 1.25 - cl * .6, fb(p * 1.5 + t * .004) * .75 + fb(p * 5. - t * .006) * .35), b = fb(p * 1.5 + sun.xz * .14);
          vec3 cc = mix(sunC * (.55 + 1.3 * pow(s, 5.)) + hor * .25, mix(zen, hor, .5) * .8, smoothstep(.3, .72, b));
          c = mix(c, cc, a * .78 * smoothstep(.02, .2, y));
          c = mix(c, gnd, smoothstep(0., -.1, v.y)); gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }` });
  };
})();
