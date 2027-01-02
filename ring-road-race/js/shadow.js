// Ring Road Race soft shadows: percentage-closer filtering with a blur that grows with distance from whatever casts the shadow,
// so a wheel's shadow is crisp where it touches the road and a rooftop's is soft across the street.
// Replaces the body of three.js's PCFShadowMap filter; phones keep the built-in one.
(function () {
  const RR = window.RR, T = window.THREE; if (!T) return;
  RR.SHADOW = { half: 75, near: 1, far: 620 }; // metres covered by the sun's shadow map: half its width, and its depth range
  if (matchMedia('(pointer:coarse)').matches) return;
  const S = RR.SHADOW, f = (x) => x.toFixed(6), key = 'shadowmap_pars_fragment', src = T.ShaderChunk[key];
  const soft = `
    vec2 vogel(int i, float n, float a){ float t = float(i) * 2.399963 + a; return sqrt((float(i) + .5) / n) * vec2(cos(t), sin(t)); }
    float softShadow(sampler2D map, vec2 size, vec3 c, vec3 dx, vec3 dy){
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283185;
      const float M = ${f(1 / (2 * S.half))}, D = ${f(S.far - S.near)};
      // slope of this surface as the sun sees it, so a wide blur does not make it shade itself
      float det = dx.x * dy.y - dx.y * dy.x; vec2 g = abs(det) > 1e-12 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.); g = clamp(g, vec2(-1.5), vec2(1.5));
      // how far away is whatever blocks the sun?
      float sum = 0., hits = 0.; for (int i = 0; i < 5; i++) { vec2 o = vogel(i, 5., turn) * .9 * M; float z = unpackRGBAToDepth(textureLod(map, c.xy + o, 0.)), r = c.z + min(dot(o, g), 0.); if (z < r) { sum += z; hits += 1.; } }
      if (hits < .5) return 1.;
      float r = clamp((c.z - sum / hits) * D * .03, .1, 1.2) * M, lit = 0.;
      for (int i = 0; i < 9; i++) { vec2 o = vogel(i, 9., turn) * r; lit += step(c.z + min(dot(o, g), 0.), unpackRGBAToDepth(textureLod(map, c.xy + o, 0.))); }
      lit /= 9.; vec2 e = abs(c.xy * 2. - 1.); return mix(lit, 1., smoothstep(.88, 1., max(e.x, e.y))); // fades out at the edge of the map
    }
    float getShadow(`;
  const out = src.replace('float getShadow(', soft).replace('shadowCoord.z += shadowBias;', 'shadowCoord.z += shadowBias; vec3 sdx = dFdx(shadowCoord.xyz), sdy = dFdy(shadowCoord.xyz);')
    .replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if defined( SHADOWMAP_TYPE_PCF )\n shadow = softShadow(shadowMap, shadowMapSize, shadowCoord.xyz, sdx, sdy);\n#elif defined( SHADOWMAP_TYPE_PCF_STOCK )');
  if (out.includes('softShadow(shadowMap') && out.includes('sdx =')) T.ShaderChunk[key] = out; else console.warn('soft shadows: three.js shader changed, using its own filter');
})();
