// Ring Road Race surfaces: tiling detail textures, all drawn in code, projected from three sides so no model needs UVs.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K; if (!T) return;
  const LITE = matchMedia('(pointer:coarse)').matches, S = 256, TAU = Math.PI * 2, cache = {};
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  // noise that repeats every p cells, so the tile has no seams
  const pn = (x, y, p, q = p) => { const i = Math.floor(x), j = Math.floor(y), m = (a, b) => ((a % b) + b) % b; let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = m(i, p), b = m(i + 1, p), c = m(j, q), d = m(j + 1, q); return (hash(a, c) * (1 - f) + hash(b, c) * f) * (1 - g) + (hash(a, d) * (1 - f) + hash(b, d) * f) * g; };
  const pf = (x, y, p, o = 4) => { let a = 0.5, r = 0, s = 0; for (let k = 0; k < o; k++) { r += a * pn(x / S * p, y / S * p, p); s += a; p *= 2; a *= 0.5; } return r / s; };
  const pixels = (fn) => (g) => { const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = fn(x, y), k = (y * S + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = v * 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); };
  // draw something near an edge on the far side too
  const wrap = (g, x, y, r, fn) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) { g.save(); g.translate(x + a, y + b); fn(); g.restore(); } };
  const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

  const DRAW = {
    concrete: pixels((x, y) => { const n = pf(x, y, 4, 5), st = pn(x / S * 24, y / S * 2, 24, 2); return 0.34 + n * 0.34 + (st - 0.5) * 0.12 + (hash(x, y) - 0.5) * 0.1 - (hash(x >> 1, (y >> 1) + 91) > 0.992 ? 0.22 : 0); }),
    asphalt: pixels((x, y) => { const a = pn(x / S * 64, y / S * 64, 64), b = pn(x / S * 110, y / S * 110, 110); return 0.3 + Math.max(a, b * 0.9) ** 2 * 0.5 + (pf(x, y, 4, 3) - 0.5) * 0.16 + (hash(x, y) - 0.5) * 0.12; }),
    rock: pixels((x, y) => { const w = pf(x, y, 4, 4), a = 1 - Math.abs(pf(x, y + w * 60, 5, 4) * 2 - 1), b = 1 - Math.abs(pf(x + 90, y, 9, 3) * 2 - 1); return 0.25 + w * 0.45 + 0.2 * Math.sin(y / S * TAU * 7 + w * 9) * 0.5 - (a > 0.93 ? 0.2 : 0) - (b > 0.95 ? 0.12 : 0) + (hash(x, y) - 0.5) * 0.08; }),
    paint: pixels((x, y) => 0.46 + (pf(x, y, 3, 5) - 0.5) * 0.2 + (hash(x, y) - 0.5) * 0.03 - Math.max(0, pf(x + 40, y + 70, 12, 3) - 0.7) * 0.45),
    metal: pixels((x, y) => 0.5 + (pn(x / S * 4, y / S * 128, 4, 128) - 0.5) * 0.16 + (pf(x, y, 4, 4) - 0.5) * 0.3),
    cloth: pixels((x, y) => { const u = x >> 2, v = y >> 2, over = (u + v) % 2, t = over ? (x & 3) : (y & 3); return 0.36 + (over ? 0.16 : 0.06) + [0, 0.1, 0.1, 0][t] + (pf(x, y, 4, 3) - 0.5) * 0.22; }),
    hide: pixels((x, y) => { const w = pf(x, y, 4, 2); return 0.4 + (pn(x / S * 64, y / S * 10 + w * 3, 64, 10) - 0.5) * 0.3 + (w - 0.5) * 0.3; }),
    wood: pixels((x, y) => { const w = pf(x, y, 3, 3), g = pn(x / S * 48 + Math.sin(y / S * TAU) * 1.5, y / S * 3, 48, 3); return 0.3 + g * 0.3 + w * 0.2 - (x % 64 < 2 ? 0.22 : 0); }),
    bark: pixels((x, y) => { const g = Math.abs(pn(x / S * 16 + Math.sin(y / S * TAU * 2), y / S * 5, 16, 5) * 2 - 1); return 0.2 + Math.sqrt(g) * 0.45 + (hash(x, y) - 0.5) * 0.12; }),
    brick: (g) => { const r = K.rng(21); g.fillStyle = grey(168); g.fillRect(0, 0, S, S); for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const x = i * 32 + (j % 2) * 16; g.fillStyle = grey(92 + r() * 52 | 0); g.fillRect(x + 1.5, j * 16 + 1.5, 29, 13); if (x > S - 32) g.fillRect(x - S + 1.5, j * 16 + 1.5, 29, 13); } },
    // small overlapping clay roof tiles (jhingati)
    tile: (g) => { const r = K.rng(8); g.fillStyle = grey(45); g.fillRect(0, 0, S, S); for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) { const x = i * 32 + (j % 2) * 16, q = g.createLinearGradient(0, j * 32, 0, j * 32 + 32), v = 110 + hash((i + 8) % 8, j) * 60; q.addColorStop(0, grey(v * 0.5 | 0)); q.addColorStop(0.5, grey(v | 0)); q.addColorStop(1, grey(v * 1.2 | 0)); g.fillStyle = q; g.beginPath(); g.roundRect(x + 1, j * 32, 30, 30, [0, 0, 9, 9]); g.fill(); } },
    grass: (g) => { const r = K.rng(3); pixels((x, y) => 0.25 + pf(x, y, 5, 4) * 0.3)(g); for (let k = 0; k < 5200; k++) { const x = r() * S, y = r() * S, a = r() * TAU, l = 4 + r() * 8, v = 70 + r() * 125 | 0; wrap(g, x, y, 13, () => { g.strokeStyle = `rgba(${v},${v * 1.04 | 0},${v * 0.86 | 0},.75)`; g.lineWidth = 0.8 + r() * 0.8; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.6, Math.cos(a + 0.5) * l, Math.sin(a + 0.5) * l); g.stroke(); }); } },
    gravel: (g) => { const r = K.rng(5); pixels((x, y) => 0.36 + pf(x, y, 5, 4) * 0.24 + (hash(x, y) - 0.5) * 0.1)(g); for (let k = 0; k < 620; k++) { const x = r() * S, y = r() * S, s = 1 + r() ** 3 * 7, a = r() * 3, v = 105 + r() * 90 | 0; wrap(g, x, y, 12, () => { g.rotate(a); g.fillStyle = grey(40, 0.5); g.beginPath(); g.ellipse(0.8, 1.2, s * 1.1, s * 0.8, 0, 0, 7); g.fill(); g.fillStyle = grey(v); g.beginPath(); g.ellipse(0, 0, s, s * 0.7, 0, 0, 7); g.fill(); g.fillStyle = grey(235, 0.25); g.beginPath(); g.ellipse(-s * 0.2, -s * 0.2, s * 0.5, s * 0.3, 0, 0, 7); g.fill(); }); } },
    leaf: (g) => { const r = K.rng(6); g.fillStyle = grey(38); g.fillRect(0, 0, S, S); for (let k = 0; k < 1500; k++) { const x = r() * S, y = r() * S, a = r() * TAU, l = 6 + r() * 6, v = 50 + k / 1500 * 95 + r() * 50 | 0; wrap(g, x, y, 13, () => { g.rotate(a); g.fillStyle = `rgb(${v},${v * 1.03 | 0},${v * 0.82 | 0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.6, l, 0); g.quadraticCurveTo(0, l * 0.6, -l, 0); g.fill(); g.strokeStyle = grey(30, 0.3); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); }); } }
  };
  // every tile is levelled to mid grey, so it adds detail without shifting the colour it sits on
  const tile = (name) => cache[name] || (cache[name] = K.canvas(S, S, (g) => {
    DRAW[name](g); const im = g.getImageData(0, 0, S, S), d = im.data; for (let c = 0; c < 3; c++) { let m = 0; for (let i = c; i < d.length; i += 4) m += d[i]; m = 127.5 / (m / (S * S)); for (let i = c; i < d.length; i += 4) d[i] *= m; } g.putImageData(im, 0, 0);
  }, false));

  // size: metres per tile. amt: how strong the pattern is. bump: relief in metres. far: second, larger layer that hides the repeat.
  // rough: how much the finish varies, in the grain and in larger worn or dusty patches (0..1)
  // thru: how much sunlight passes through, for thin cloth (0..1)
  K.surface = function (mat, name, size, amt = 0.7, bump = 0, far = false, rough = 0.3, thru = 0) {
    if (LITE) { bump = 0; far = false; }
    const u = { dMap: { value: tile(name) }, dK: { value: new T.Vector3(1 / size, amt, bump) }, dR: { value: rough }, dL: { value: thru } };
    mat.onBeforeCompile = (s) => {
      if (!LITE) RR.AO.patch(s);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDP, vDN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDP = position; vDN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vDP, vDN; uniform sampler2D dMap; uniform vec3 dK; uniform float dR;
        // only look up the sides that show: on most surfaces that is one of the three
        vec3 dTri(vec3 p, vec3 dx, vec3 dy, vec3 w){ vec3 c = vec3(0.); if (w.x > 0.) c += textureGrad(dMap, p.zy, dx.zy, dy.zy).rgb * w.x; if (w.y > 0.) c += textureGrad(dMap, p.xz, dx.xz, dy.xz).rgb * w.y; if (w.z > 0.) c += textureGrad(dMap, p.xy, dx.xy, dy.xy).rgb * w.z; return c; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dW = abs(normalize(vDN)); dW *= dW; dW *= dW; dW = max(dW / (dW.x + dW.y + dW.z) - .08, 0.); dW /= dW.x + dW.y + dW.z; vec3 dQ = vDP * dK.x, dQx = dFdx(dQ), dQy = dFdy(dQ), dT = dTri(dQ, dQx, dQy, dW);
        ${far ? 'dT = mix(dT, dT * dTri(dQ.zyx * .173 + .37, dQx.zyx * .173, dQy.zyx * .173, dW.zyx) * 2., .7);' : ''}
        diffuseColor.rgb *= mix(vec3(1.), dT * 2., dK.y);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float dP = (.5 - dT.g) * .8${LITE ? '' : ' + (texture2D(dMap, (vDP.xz + vDP.y * vec2(.7, -.7)) * dK.x * .21).g - .5) * 1.6'};
        roughnessFactor = clamp(roughnessFactor + dP * dR, .05, 1.);`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness = clamp(material.clearcoatRoughness + max(dP, -.1) * dR, .05, 1.);
        #endif`);
      if (thru) s.fragmentShader = s.fragmentShader.replace('uniform float dR;', 'uniform float dR, dL;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { // light from the far side: deeper in colour, brighter through the gaps in the weave, brightest when looking towards the sun
          vec3 sunDir = directionalLights[0].direction; float behind = max(dot(-normal, sunDir), 0.), open = 1.;
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            // look a little way in front of the cloth, so it is not shaded by itself
            if (behind > 0. && receiveShadow) open = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias - ${(0.6 / (RR.SHADOW.far - RR.SHADOW.near)).toFixed(7)}, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]); open = smoothstep(0., .7, open);
          #endif
          float glare = pow(max(dot(-geometry.viewDir, sunDir), 0.), 5.); vec3 dye = pow(diffuseColor.rgb, vec3(1.35)) * mix(.45, 1.55, clamp(dT.g, 0., 1.));
          reflectedLight.directDiffuse += dye * directionalLights[0].color * RECIPROCAL_PI * behind * open * dL * (1. + .8 * glare);
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
            reflectedLight.indirectDiffuse += dye * RECIPROCAL_PI * getIBLIrradiance(-normal) * dL * .4;
          #endif
        }
        #endif`);
      if (bump) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1) * faceDirection, h = dT.g * dK.z;
          normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2)); }`);
    };
    mat.customProgramCacheKey = () => 'surface' + (bump ? 1 : 0) + (far ? 1 : 0) + (thru ? 1 : 0);
    return mat;
  };

  // tyre: tread blocks round the outside (v near 0 and 1), ribbed sidewall between
  K.tread = () => cache.tread || (cache.tread = K.canvas(64, 128, (g) => {
    g.fillStyle = grey(120); g.fillRect(0, 0, 64, 128); g.fillStyle = grey(165); for (const y of [34, 42, 84, 92]) g.fillRect(0, y, 64, 2);
    for (const [y, h] of [[0, 9], [12, 14], [102, 14], [119, 9]]) { g.fillStyle = grey(25); g.fillRect(0, y - 2, 64, h + 4); g.fillStyle = grey(205); g.fillRect(3, y, 26, h); g.fillRect(35, y, 26, h); }
  }));
})();
