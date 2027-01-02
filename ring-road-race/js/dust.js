// Ring Road Race tyre dust: rolling dust, tyre smoke and flying grit. Each particle is written once when it leaves the wheel;
// the graphics card works out the rest of its life. Dust is lit by the sun (and glows against it), and is dull in shadow.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K; if (!T) return;
  const LITE = matchMedia('(pointer:coarse)').matches, N = LITE ? 450 : 1400, DUST = 0, SMOKE = 1, GRIT = 2;
  let tex = null; // four different puffs side by side
  const puffs = () => tex || (tex = K.canvas(256, 64, (g) => {
    const im = g.createImageData(256, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) { const k = x >> 6, u = ((x & 63) - 31.5) / 31.5, v = (y - 31.5) / 31.5, r = Math.hypot(u, v), n = K.fbm(u * 2.6 + k * 17 + 40, v * 2.6 + 40, 4), a = Math.max(0, 1 - r) ** 0.8 * K.ss(0.2, 0.62, n + (1 - r) * 0.35), i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 150 + n * 105; im.data[i + 3] = Math.min(1, a) * 255; }
    g.putImageData(im, 0, 0);
  }, false, false));

  RR.makeDust = function (W) {
    const g = new T.InstancedBufferGeometry(), at = {}; g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N;
    for (const k of ['aP', 'aV', 'aS', 'aC']) g.setAttribute(k, at[k] = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(T.DynamicDrawUsage)); // place + birth, velocity + life, size growth opacity kind, colour + ground height
    const sky = RR.sky(W.th), SH = W.sun.shadow, u = { t: { value: 0 }, map: { value: puffs() }, sun: { value: sky.dir }, sunC: { value: sky.sun.clone().multiplyScalar(W.th.sunI * 0.3) }, amb: { value: sky.zenith.clone().lerp(sky.horizon, 0.3) }, wind: { value: new T.Vector3(0.55, 0, 0.3) }, sm: { value: null }, sM: { value: SH.matrix }, zD: { value: null }, zS: { value: new T.Vector3() } };
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
      vertexShader: `attribute vec4 aP, aV, aS, aC; uniform float t; uniform vec3 wind, sun; uniform sampler2D sm; uniform mat4 sM; varying vec2 q, uvA; varying vec3 tint; varying vec4 life; varying float lit, wy, vz, ph; varying vec2 turn;
        #include <packing>
        void main(){ float age = t - aP.w, f = age / max(aV.w, .01); q = position.xy; tint = aC.rgb; lit = 1.; wy = 1.; vz = 1.; ph = 0.; uvA = vec2(0.); turn = vec2(1., 0.); life = vec4(f, aS.z, aS.w, aC.w);
          if (f < 0. || f >= 1. || aS.z <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          bool grit = aS.w > 1.5; float drag = grit ? .6 : 2.2, go = (1. - exp(-drag * age)) / drag; vec3 p = aP.xyz + aV.xyz * go;
          if (grit) { p.y -= 4.9 * age * age; if (p.y < aC.w) p.y = aC.w + .02; } else p += wind * age * min(1., age);
          float s = grit ? aS.x : aS.x + aS.y * sqrt(f); if (!grit) p.y = max(p.y, aC.w + s * .35);
          vec4 c = sM * vec4(p, 1.); c.xyz /= c.w; if (all(lessThan(abs(c.xyz - .5), vec3(.5)))) { lit = 0.; for (int i = 0; i < 4; i++) lit += step(c.z - .0006, unpackRGBAToDepth(texture2D(sm, c.xy + (vec2(float(i & 1), float(i >> 1)) - .5) * .005))) * .25; }
          float a = aP.w * 37. + (aP.w * 11. - floor(aP.w * 11.) - .5) * f * 1.6; turn = vec2(cos(a), sin(a)); vec2 r = vec2(q.x * turn.x - q.y * turn.y, q.x * turn.y + q.y * turn.x);
          uvA = vec2((q.x * .48 + .5 + floor(fract(aP.w * 91.7) * 4.)) / 4., q.y * .5 + .5);
          vec4 v = viewMatrix * vec4(p, 1.); v.xy += r * s; wy = p.y + (vec4(r * s, 0., 0.) * viewMatrix).y - aC.w; vz = -v.z;
          ph = pow(max(dot(normalize(p - cameraPosition), sun), 0.), 6.); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D map, zD; uniform vec3 sun, sunC, amb, zS; varying vec2 q, uvA, turn; varying vec3 tint; varying vec4 life; varying float lit, wy, vz, ph;
        void main(){ bool grit = life.z > 1.5; vec4 x = texture2D(map, uvA); float a = life.y;
          if (grit) { if (dot(q, q) > 1.) discard; a *= 1. - life.x * life.x; }
          else { a *= x.a * smoothstep(0., .08, life.x) * pow(1. - life.x, 1.4) * smoothstep(0., .45, wy) * smoothstep(1.2, 4., vz); // thins with age, at the ground and close to the camera
            if (zS.z > .5) { float d = texture2D(zD, gl_FragCoord.xy * zS.xy).r; a *= smoothstep(0., .5, .15 * 150. / (150. - d * 149.85) - vz); } } // and where it meets something solid
          if (a < .004) discard;
          vec3 n = normalize((vec4(q.x * turn.x - q.y * turn.y, q.x * turn.y + q.y * turn.x, .8, 0.) * viewMatrix).xyz);
          vec3 c = tint * (grit ? 1. : x.r) * (amb * 1.3 + sunC * lit * (.55 + .45 * dot(n, sun) + (grit ? 0. : 1.5 * ph)));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }` });
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; W.scene.add(mesh);
    const dustC = new T.Color(W.th.dust), smokeC = new T.Color(0xcfcfd2), R = Math.random; let k = 0, dirty = false, now = 0;
    const put = (x, y, z, vx, vy, vz, life, size, grow, op, kind, c, ground) => { k = (k + 1) % N; const i = k * 4, s = 0.8 + R() * 0.4; at.aP.array.set([x, y, z, now - R() * 0.01], i); at.aV.array.set([vx, vy, vz, life], i); at.aS.array.set([size, grow, op, kind], i); at.aC.array.set([c.r * s, c.g * s, c.b * s, ground], i); dirty = true; };
    return {
      clear() { at.aS.array.fill(0); dirty = true; },
      // one wheel for one frame. (x, y, z): where it touches; (vx, vz): travel in real metres a second; loose: how dusty the surface is; slip: sliding or spinning
      wheel(c, j, x, y, z, vx, vz, dt, loose, slip, side) {
        const sp = Math.hypot(vx, vz), e = c.emit || (c.emit = []), big = c.def.id === 'bus' ? 1.35 : c.def.id === 'rickshaw' ? 0.7 : 1, many = c.def.id === 'bike' ? 1.9 : 1, go = Math.min(1, sp / 14), q = LITE ? 0.5 : 1, w = e[j] || (e[j] = [R(), R(), R()]);
        const fx = sp > 0.5 ? vx / sp : Math.sin(c.yaw), fz = sp > 0.5 ? vz / sp : Math.cos(c.yaw), some = (n, rate, fn) => { w[n] += rate * dt * q * many; /* a bike digs in with one wheel, not two */ while (w[n] > 1) { w[n]--; const b = R() * dt; fn(x - vx * b, z - vz * b); } }; // spread along the path, so there are no gaps at speed
        some(0, loose * (go * 19 + slip * 16), (px, pz) => { const o = side * (0.3 + R() * 0.9) + (R() - 0.5) * 0.8; put(px, y + 0.12, pz, vx * 0.28 + fz * o, 0.5 + R() * 1.1 * go + slip * 0.6, vz * 0.28 - fx * o, 1.2 + R() * 1.3, 0.22 * big, (1.2 + R() * 1.5) * big, (0.22 + 0.5 * loose) * (0.5 + 0.5 * go + slip * 0.3), DUST, dustC, y); });
        some(1, loose > 0.5 ? 0 : slip * 26, (px, pz) => put(px, y + 0.12, pz, vx * 0.2 + (R() - 0.5) * 1.2, 0.5 + R() * 0.8, vz * 0.2 + (R() - 0.5) * 1.2, 0.8 + R() * 0.8, 0.2 * big, 1.3 * big, 0.3, SMOKE, smokeC, y));
        some(2, loose > 0.5 ? go * 7 + slip * 34 : 0, (px, pz) => { const b = 0.5 + R() * 2 + slip * 2.5; put(px, y + 0.06, pz, vx * 0.55 - fx * b + fz * (side + (R() - 0.5) * 2), 1 + R() * 2.2, vz * 0.55 - fz * b - fx * (side + (R() - 0.5) * 2), 0.35 + R() * 0.4, 0.012 + R() * R() * 0.03, 0, 0.95, GRIT, dustC, y); });
      },
      update(clock, size) { now = clock; u.t.value = clock; u.sm.value = SH.map ? SH.map.texture : null; const z = RR.AO.depth(); u.zD.value = z; u.zS.value.set(1 / size.x, 1 / size.y, z ? 1 : 0); if (dirty) { for (const n in at) at[n].needsUpdate = true; dirty = false; } }
    };
  };
})();
