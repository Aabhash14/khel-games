// Loads the heads made by tools/build_players.py. Each player is one mesh and one atlas (skin, hair, eyes, brows, lashes), with a near and a far version.
let cache = null;
// One lost request out of fifty should not cost the whole game: try three times.
export async function grab(url) { for (let n = 0; ; n++) { try { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; } catch (e) { if (n === 2) throw e; await new Promise((k) => setTimeout(k, 300 * (n + 1))); } } }
export async function loadFaces(T, ids, { half = false } = {}) {
  if (cache) return cache; const at = (f) => new URL(`../faces/${f}`, import.meta.url), get = (f) => grab(at(f));
  const list = await (await get('faces.json')).json(), out = {};
  await Promise.all(list.filter((m) => ids.includes(m.id)).map(async (m) => {
    const [buf, blob] = await Promise.all([get(`${m.id}.bin`).then((r) => r.arrayBuffer()), get(`${m.id}.webp`).then((r) => r.blob())]), img = await createImageBitmap(blob, { premultiplyAlpha: 'none', ...(half ? { resizeWidth: 512, resizeHeight: 512 } : {}) });
    const tex = new T.Texture(img); tex.flipY = false; tex.encoding = T.sRGBEncoding; tex.anisotropy = 4; tex.needsUpdate = true;
    const lods = m.lods.map(({ v, i, at: a }) => { const q = new Int16Array(buf, a[0], v * 3), p = new Float32Array(v * 3); for (let k = 0; k < p.length; k++) p[k] = q[k] * 1e-5 + (k % 3 === 1 ? 1.65 : 0); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, a[1], v * 3), 3, true)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(buf, a[2], v * 2), 2, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(buf, a[3], i), 1)); g.computeBoundingSphere(); return g; });
    out[m.id] = { lods, tex, skin: new T.Color().setRGB(...m.skin).convertSRGBToLinear() };
  })); return (cache = out);
}
export function faceMaterial(T, tex) {
  const m = new T.MeshStandardMaterial({ map: tex, roughness: 0.62, envMapIntensity: 0.75, alphaTest: 0.35, side: T.DoubleSide, bumpMap: tex, bumpScale: 0.0012 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => { // atlas boxes: skin on the left, hair top right, eyes under it
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float isSkin = step(vUv.x, .545), isHair = step(.545, vUv.x) * step(vUv.y, .455), isEye = step(.545, vUv.x) * step(.455, vUv.y) * step(vUv.y, .705) * step(vUv.x, .795); float roughnessFactor = mix(roughness + isHair * .1, .06, isEye);')
      // light that has gone under the skin comes back red, most of all at grazing angles
      .replace('#include <aomap_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.5); reflectedLight.indirectDiffuse += isSkin * diffuseColor.rgb * vec3(.30, .11, .07) * (.12 + rim * .6); reflectedLight.directSpecular *= mix(1., .55, isHair);'); };
  m.customProgramCacheKey = () => 'face'; return m;
}
