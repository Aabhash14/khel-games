// Ring Road Race volumetric fog: low mist that the sun shines through. For each patch of screen we walk out through the air, asking the sun's
// shadow map at every step whether light gets there; the gaps between buildings, trees and vehicles become god rays.
// Worked out at quarter size, smoothed at half size, then laid over the finished frame. Needs the depth pass in ao.js, so phones go without.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K; if (!T) return;
  const LITE = matchMedia('(pointer:coarse)').matches, FAR = 150, STEPS = 15;
  const FOG = RR.FOG = { on: !LITE && new URLSearchParams(location.search).get('fog') !== '0' };
  const PACK = `vec2 pk(float z){ float v = clamp(z / ${FAR}., 0., .9999) * 255.; return vec2(floor(v) / 255., fract(v)); }
    float un(vec2 p){ return (p.x * 255. + p.y) / 255. * ${FAR}.; }`;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
  const pass = (uniforms, fragmentShader, more) => new T.ShaderMaterial(Object.assign({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader }, more));

  const u = { tD: { value: null }, sm: { value: null }, sM: { value: null }, nT: { value: null }, tf: { value: new T.Vector2() }, cM: { value: new T.Matrix4() }, eye: { value: new T.Vector3() }, mist: { value: new T.Vector3() }, dir: { value: new T.Vector3() }, sp: { value: new T.Vector3() }, t: { value: 0 } };
  // red: sunlight scattered on the way; green: how much the fog hides; blue and alpha: depth
  const march = pass(u, `uniform sampler2D tD, sm, nT; uniform mat4 sM, cM; uniform vec2 tf; uniform vec3 eye, mist, dir, sp; uniform float t; ${PACK}
    #include <packing>
    void main(){
      ivec2 m = textureSize(tD, 0), c = min(ivec2(gl_FragCoord.xy) * 2 + (int(gl_FragCoord.x + gl_FragCoord.y) & 1), m - 1);
      float z = .15 * ${FAR}. / (${FAR}. - texelFetch(tD, c, 0).r * ${FAR - 0.15}); vec3 d = mat3(cM) * vec3(((vec2(c) + .5) / vec2(m) * 2. - 1.) * tf, -1.); float len = length(d); // d goes one metre deep
      float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), clear = 1., sun = 0., a = 0.; vec3 sx = normalize(vec3(dir.z, 0., -dir.x)), sy = cross(dir, sx);
      for (int i = 0; i < ${STEPS}; i++) {
        float k = float(i + 1) / ${STEPS}., b = z * k * sqrt(k), q = mix(a, b, noise); vec3 p = eye + d * q;
        float n = texture2D(nT, p.xz / 90. + p.y * .011 + t * vec2(.006, .0035)).r * .65 + texture2D(nT, p.zx / 31. - p.y * .03 + t * vec2(.011, -.008)).r * .35; // drifting banks
        float up = exp(-max(p.y - mist.z, 0.) / mist.y * .25), thick = mist.x * (.65 * up * up * up * up + .35 * up) * (.25 + 1.5 * smoothstep(.25, .8, n)), pass = exp(-thick * (b - a) * len); a = b;
        vec4 s = sM * vec4(p, 1.); s.xyz /= s.w; vec2 e = abs(s.xy * 2. - 1.); float lit = 1.;
        if (max(e.x, e.y) < 1. && s.z < 1.) lit = step(s.z - .0004, unpackRGBAToDepth(textureLod(sm, s.xy, 0.)));
        lit = mix(lit, .6, smoothstep(.8, 1., max(e.x, e.y))); // past the edge of the shadow map: an average
        lit *= .25 + 1.5 * smoothstep(.36, .66, texture2D(nT, vec2(dot(p, sx), dot(p, sy) * 1.3) / 105. + t * .0012).r); // patchy cloud and leaves split the light into beams along the sun's direction
        sun += clear * (1. - pass) * lit; clear *= pass;
      }
      // how open is the view from here to the sun? treetops and rooflines cut streaks that fan out from it, further than the shadow map reaches
      if (sp.z > 0.) { vec2 uv = (vec2(c) + .5) / vec2(m), st = (sp.xy - uv) * .9; st *= min(1., .7 / max(length(st), 1e-4)) / 16.; float o = 0.;
        for (int i = 0; i < 16; i++) o += step(.99999, texelFetch(tD, ivec2(clamp(uv + st * (float(i) + noise), 0., .999) * vec2(m)), 0).r) / 16.;
        vec2 r = vec2(dot(d, sx), dot(d, sy)) / len; float away = length(r), ray = texture2D(nT, r / max(away, 1e-4) * .42 + t * .0016).r * .6 + texture2D(nT, r / max(away, 1e-4) * 1.1 - t * .002).r * .4;
        ray = mix(.6, smoothstep(.38, .62, ray), smoothstep(.02, .12, away)); // cloud gaps near the sun: broad rays, fixed to the sky and not to the camera
        sun *= mix(1., (.25 + .9 * o) * (.45 + 1.1 * ray), sp.z); float glow = .5 * o * o * ray * pow(max(dot(d / len, dir), 0.), 5.) * sp.z; sun += clear * glow; clear *= 1. - glow; }
      gl_FragColor = vec4(min(sun * .5, 1.), 1. - clear, pk(z));
    }`);
  const ub = { t: { value: null }, tD: { value: null } };
  // sixteen neighbours average out the grain of the steps; those at another depth are left out
  const smooth = pass(ub, `uniform sampler2D t, tD;  ${PACK}
    void main(){ ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(t, 0) - 1, b = (c - 3) / 2; float z = .15 * ${FAR}. / (${FAR}. - texelFetch(tD, c, 0).r * ${FAR - 0.15}), w = 0.; vec2 r = vec2(0.);
      for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { ivec2 o = b + ivec2(x, y); vec2 g = (vec2(o) * 2. + 1. - vec2(c) - .5) / 5.5; vec4 s = texelFetch(t, clamp(o, ivec2(0), m), 0); float k = max(0., 1. - dot(g, g)) * (.002 + max(0., 1. - abs(un(s.ba) - z) / (.12 * z + .3))); r += s.rg * k; w += k; }
      gl_FragColor = vec4(r / max(w, 1e-5), 0., 1.); }`);
  const uc = { t: { value: null }, px: { value: new T.Vector2() }, tf: u.tf, cM: u.cM, sun: { value: new T.Vector3() }, sunC: { value: new T.Color() }, amb: { value: new T.Color() } };
  const lay = pass(uc, `uniform sampler2D t; uniform vec2 px, tf; uniform mat4 cM; uniform vec3 sun, sunC, amb;
    float hg(float c, float g){ return (1. - g * g) / (12.566 * pow(1. + g * g - 2. * g * c, 1.5)); }
    void main(){ vec2 uv = gl_FragCoord.xy * px, f = texture2D(t, uv).rg; if (f.g < .002) discard;
      float c = dot(normalize(mat3(cM) * vec3((uv * 2. - 1.) * tf, -1.)), sun), ph = .5 * hg(c, .72) + .5 * hg(c, .15); // mist glows most when you look towards the sun
      gl_FragColor = vec4(amb + sunC * ph * 2. * f.r / f.g, 1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 128.; gl_FragColor.a = f.g;
    }`, { transparent: true, toneMapped: true });

  const size = new T.Vector2(), v = new T.Vector3(); let a = null, b = null, base = null;
  const noise = () => { const N = 128, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = K.fbm(x / 14 + 5, y / 14 + 5, 4) * 255; d[i + 3] = 255; } const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };

  // after the scene is on screen. ground: height of the road where you are; the mist lies on it
  FOG.render = function (ren, W, cam, ground, clock) {
    const depth = FOG.on && RR.AO.depth(), SH = W.sun.shadow, th = W.th; if (!depth || !SH.map || !th.mist) return;
    ren.getDrawingBufferSize(size); const w = depth.image.width, h = depth.image.height, qw = Math.ceil(w / 2), qh = Math.ceil(h / 2);
    if (!a) { const o = { depthBuffer: false, generateMipmaps: false }; a = new T.WebGLRenderTarget(qw, qh, Object.assign({ minFilter: T.NearestFilter, magFilter: T.NearestFilter }, o)); b = new T.WebGLRenderTarget(w, h, Object.assign({ minFilter: T.LinearFilter, magFilter: T.LinearFilter }, o)); u.nT.value = noise(); }
    if (a.width !== qw || a.height !== qh) a.setSize(qw, qh); if (b.width !== w || b.height !== h) b.setSize(w, h);
    base = base === null || Math.abs(ground - base) > 6 ? ground : base + (ground - base) * 0.04;
    const sky = RR.sky(th), ty = Math.tan(cam.fov * Math.PI / 360); u.tf.value.set(ty * cam.aspect, ty); u.cM.value.copy(cam.matrixWorld); u.eye.value.copy(cam.position); u.mist.value.set(th.mist[0], th.mist[1], base); u.t.value = clock; u.dir.value.copy(sky.dir);
    const ahead = cam.getWorldDirection(v).dot(sky.dir); v.copy(sky.dir).multiplyScalar(1000).add(cam.position).project(cam); u.sp.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.max(0, Math.min(1, (ahead - 0.25) / 0.4))); // where the sun is on screen, and how much we face it
    u.tD.value = ub.tD.value = depth; u.sm.value = SH.map.texture; u.sM.value = SH.matrix;
    uc.sun.value.copy(sky.dir); uc.sunC.value.copy(sky.sun).multiplyScalar(th.sunI * th.mist[2]); uc.amb.value.copy(sky.zenith).lerp(sky.horizon, 0.45).multiplyScalar(th.mist[3]); uc.px.value.set(1 / size.x, 1 / size.y);
    quad.material = march; ren.setRenderTarget(a); ren.render(qs, qc);
    ub.t.value = a.texture; quad.material = smooth; ren.setRenderTarget(b); ren.render(qs, qc);
    uc.t.value = b.texture; quad.material = lay; ren.setRenderTarget(null); ren.autoClear = false; ren.render(qs, qc); ren.autoClear = true;
  };
})();
