// Ring Road Race ambient occlusion: shade in creases (SSAO) and short contact shadows, worked out from the depth of each frame.
// The result goes into the lighting of every standard material, so sky, smoke, glows and flames are never darkened.
(function () {
  const RR = window.RR, T = window.THREE; if (!T) return;
  const LITE = matchMedia('(pointer:coarse)').matches, FAR = 150, SCALE = 0.5;
  const shared = { aoT: { value: null }, aoS: { value: new T.Vector3() } }; // texture; its size over the screen's (x, y), on or off (z)
  const AO = RR.AO = { flag: shared.aoS.value, on: !LITE && new URLSearchParams(location.search).get('ao') !== '0' };

  const PACK = `vec2 pk(float z){ float v = clamp(z / ${FAR}., 0., .9999) * 255.; return vec2(floor(v) / 255., fract(v)); }
    float un(vec2 p){ return (p.x * 255. + p.y) / 255. * ${FAR}.; }`;

  // ---------- material side: read the four nearest AO texels, trusting those at the same depth ----------
  AO.patch = (s) => {
    Object.assign(s.uniforms, shared);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D aoT; uniform vec3 aoS; ${PACK}
      vec2 aoRead(float z){ vec2 p = gl_FragCoord.xy * aoS.xy - .5; ivec2 b = ivec2(floor(p)), m = textureSize(aoT, 0) - 1; vec2 f = fract(p), r = vec2(0.); float w = 0.;
        for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1); vec4 t = texelFetch(aoT, clamp(b + o, ivec2(0), m), 0); float k = (o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y) + .001; k /= .02 + abs(un(t.ba) - z) / z; r += t.rg * k; w += k; }
        return r / w; }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      if (aoS.z > .5 && vViewPosition.z < ${FAR}.) { vec2 ao = aoRead(vViewPosition.z);
        reflectedLight.indirectDiffuse *= ao.x; reflectedLight.indirectSpecular *= ao.x;
        float di = ao.y * mix(1., ao.x, .4); reflectedLight.directDiffuse *= di; reflectedLight.directSpecular *= ao.y; }`);
  };
  if (!LITE) T.MeshStandardMaterial.prototype.onBeforeCompile = function (s) { AO.patch(s); };

  // ---------- screen passes ----------
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
  const pass = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader });
  const u = { tD: { value: null }, tf: { value: new T.Vector2() }, nf: { value: new T.Vector2(0.15, FAR) }, sun: { value: new T.Vector3() } };
  const calc = pass(u, `uniform sampler2D tD; uniform vec2 tf, nf; uniform vec3 sun; ${PACK}
    ivec2 mx; vec2 sz;
    float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
    vec3 at(ivec2 c){ c = clamp(c, ivec2(0), mx); float z = lin(texelFetch(tD, c, 0).r); return vec3(((vec2(c) + .5) / sz * 2. - 1.) * tf * z, -z); }
    void main(){
      mx = textureSize(tD, 0) - 1; sz = vec2(mx + 1); ivec2 c = ivec2(gl_FragCoord.xy); vec3 p = at(c); float z = -p.z;
      if (z > ${FAR}. * .98) { gl_FragColor = vec4(1., 1., pk(z)); return; }
      // surface direction from whichever neighbour is closer in depth, so edges stay crisp
      vec3 l = p - at(c - ivec2(1, 0)), r = at(c + ivec2(1, 0)) - p, d = p - at(c - ivec2(0, 1)), t = at(c + ivec2(0, 1)) - p;
      vec3 n = normalize(cross(c.x == mx.x || (c.x > 0 && abs(l.z) < abs(r.z)) ? l : r, c.y == mx.y || (c.y > 0 && abs(d.z) < abs(t.z)) ? d : t));
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      const float R = 1.3; const int N = 9; vec2 px = min(R / (z * tf) * .5 * sz, sz * .12); float sum = 0., bias = .025 + .003 * z;
      for (int i = 0; i < N; i++) { float q = (float(i) + noise) / float(N), a = float(i) * 2.39996 + noise * 6.2832; ivec2 e = c + ivec2(vec2(cos(a), sin(a)) * q * px); if (e != clamp(e, ivec2(0), mx)) continue; vec3 v = at(e) - p; float vv = dot(v, v), f = max(R * R - vv, 0.) / (R * R); sum += f * f * f * max(dot(v, n) - bias, 0.) / (vv + .02); }
      float ao = clamp(1. - sum * 2.6 * R / float(N), 0., 1.); ao = pow(ao, 1.5);
      // contact shadow: a short walk towards the sun, looking for something in the way
      float sh = 1.; if (dot(n, sun) > .02) { const int M = 9; float len = .9 + z * .01; vec3 o = p + n * (.02 + z * .003);
        for (int i = 0; i < M; i++) { float k = (float(i) + .3 + noise * .7) / float(M); vec3 s = o + sun * len * k; if (s.z > -nf.x) break; vec2 uv = s.xy / (-s.z * tf) * .5 + .5; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) break; float g = -s.z - lin(texelFetch(tD, ivec2(uv * sz), 0).r); if (g > .015 + z * .003 && g < .6) { sh = smoothstep(.55, 1., k); break; } } }
      float fade = smoothstep(${FAR}. * .4, ${FAR}. * .85, z); gl_FragColor = vec4(mix(ao, 1., fade), mix(sh, 1., fade), pk(z));
    }`);
  const ub = { t: { value: null } };
  const blur = pass(ub, `uniform sampler2D t; ${PACK}
    void main(){ ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(t, 0) - 1; vec4 o = texelFetch(t, c, 0); float z = un(o.ba), w = 0.; vec2 r = vec2(0.);
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { if (((x + y) & 1) == 1) continue; vec4 s = texelFetch(t, clamp(c + ivec2(x, y), ivec2(0), m), 0); float k = max(0., 1. - abs(un(s.ba) - z) / (.03 * z + .05)) * (1. - .12 * float(x * x + y * y) * .5) + (x == 0 && y == 0 ? .01 : 0.); r += s.rg * k; w += k; }
      gl_FragColor = vec4(r / w, o.ba); }`);

  const solid = [T.FrontSide, T.DoubleSide].map((side) => new T.MeshBasicMaterial({ colorWrite: false, side, fog: false })), pc = new T.PerspectiveCamera(60, 1, 0.15, FAR);
  let depth = null, a = null, b = null, key = null; const size = new T.Vector2();
  const mark = (scene) => scene.traverse((o) => { if (!o.isMesh) return; const m = [].concat(o.material)[0]; if (m.isMeshStandardMaterial && !m.transparent && m.fog !== false) o.layers.enable(m.side === T.DoubleSide ? 2 : 1); });

  // draw the scene; tag changes whenever its set of vehicles does
  AO.render = function (ren, scene, cam, sunDir, tag) {
    shared.aoS.value.z = AO.on ? 1 : 0; if (!AO.on) { ren.render(scene, cam); return; }
    if (key !== tag) { key = tag; mark(scene); }
    ren.getDrawingBufferSize(size); const w = Math.max(2, Math.ceil(size.x * SCALE)), h = Math.max(2, Math.ceil(size.y * SCALE));
    if (!depth) { const o = { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false }; depth = new T.WebGLRenderTarget(w, h, o); depth.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); a = new T.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: false }, o)); b = a.clone(); }
    if (depth.width !== w || depth.height !== h) [depth, a, b].forEach((r) => r.setSize(w, h));
    cam.updateMatrixWorld(); pc.position.copy(cam.position); pc.quaternion.copy(cam.quaternion); pc.fov = cam.fov; pc.aspect = cam.aspect; pc.updateProjectionMatrix();
    const ty = Math.tan(cam.fov * Math.PI / 360); u.tf.value.set(ty * cam.aspect, ty); pc.updateMatrixWorld(); u.sun.value.copy(sunDir).transformDirection(pc.matrixWorldInverse);
    // solid things only, without redoing the shadow map: one-sided surfaces first, then cloth and flags, which show both sides
    ren.shadowMap.autoUpdate = false; ren.setRenderTarget(depth);
    pc.layers.set(1); scene.overrideMaterial = solid[0]; ren.render(scene, pc); scene.matrixWorldAutoUpdate = ren.autoClear = false;
    pc.layers.set(2); scene.overrideMaterial = solid[1]; ren.render(scene, pc); scene.overrideMaterial = null; ren.shadowMap.autoUpdate = ren.autoClear = true;
    u.tD.value = depth.depthTexture; quad.material = calc; ren.setRenderTarget(a); ren.render(qs, qc);
    ub.t.value = a.texture; quad.material = blur; ren.setRenderTarget(b); ren.render(qs, qc); ren.setRenderTarget(null);
    shared.aoT.value = b.texture; shared.aoS.value.set(w / size.x, h / size.y, 1);
    ren.render(scene, cam); scene.matrixWorldAutoUpdate = true;
  };
  AO.depth = () => (AO.on && depth ? depth.depthTexture : null); // this frame's depth, half size, reaching FAR metres
  AO.debug = () => b;
})();
