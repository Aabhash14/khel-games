// Ring Road Race colour grade: runs straight after the ACES filmic curve, inside three.js's own tone mapping step, so it costs no extra pass
// and everything drawn gets it, reflections and phones included. Warm light, slightly cool shadows, a little more contrast and colour.
(function () {
  const RR = window.RR, T = window.THREE; if (!T) return;
  const GR = RR.GRADE = { on: new URLSearchParams(location.search).get('grade') !== '0', light: [1.1, 0.98, 0.84], dark: [0.98, 0.995, 1.04], sat: 1.08, con: 0.22 };
  const LUM = [0.2126, 0.7152, 0.0722], ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // the same sums as the shader below, for colours that are fixed beforehand (the distance haze)
  GR.apply = (c) => {
    if (!GR.on) return c; const lum = (v) => v[0] * LUM[0] + v[1] * LUM[1] + v[2] * LUM[2], l = lum(c), w = ss(0.01, 0.3, l), keep = Math.max(ss(0.7, 1, l) * 0.7, ss(-0.12, 0.3, (c[2] - c[0]) / (l + 0.02)) * 0.85);
    let v = c.map((x, i) => { const k = GR.dark[i] + (GR.light[i] - GR.dark[i]) * w; return x * (k + (1 - k) * keep); }); const m = lum(v);
    return v.map((x) => { const y = Math.sqrt(Math.max(0, Math.min(1, m + (x - m) * GR.sat))), z = y + (y * y * (3 - 2 * y) - y) * GR.con; return z * z; });
  };
  if (!GR.on) return;

  const key = 'tonemapping_pars_fragment', src = T.ShaderChunk[key], f = (x) => x.toFixed(4), v3 = (a) => `vec3(${a.map(f).join(', ')})`, head = 'vec3 ACESFilmicToneMapping( vec3 color ) {';
  const at = src.indexOf(head), end = src.indexOf('return saturate( color );', at);
  if (at < 0 || end < 0) { console.warn('colour grade: three.js shader changed, left out'); GR.on = false; return; }
  T.ShaderChunk[key] = src.slice(0, at) + `vec3 warmGrade( vec3 c ) {
    const vec3 L = ${v3(LUM)}; float l = dot(c, L);
    c *= mix(mix(${v3(GR.dark)}, ${v3(GR.light)}, smoothstep(.01, .3, l)), vec3(1.), max(smoothstep(.7, 1., l) * .7, smoothstep(-.12, .3, (c.b - c.r) / (l + .02)) * .85)); // whites stay nearly white, and blue sky stays blue
    l = dot(c, L); c = sqrt(clamp(l + (c - l) * ${f(GR.sat)}, 0., 1.)); c += (c * c * (3. - 2. * c) - c) * ${f(GR.con)}; return c * c;
  }
  ` + src.slice(at, end) + 'return warmGrade( saturate( color ) );' + src.slice(end + 'return saturate( color );'.length);
})();
