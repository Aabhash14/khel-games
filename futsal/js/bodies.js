// Loads the bodies made by tools/build_players.py: clothes, near skin and far skin per player, with that player's own joints. Skin sheets are shared by complexion.
import { grab } from './faces.js';
const PART = [ // jersey, shorts, sock, shoe, trim, glove, trim 2: [roughness, skin, cloth]
  [0.8, 0, 1], [0.74, 0, 1], [0.92, 0, 0.35], [0.46, 0, 0], [0.82, 0, 0.6], [0.7, 0, 0.2], [0.8, 0, 0.6]];
let cache = null;
export async function loadBodies(T, ids, { half = false } = {}) {
  if (cache) return cache; const get = (f) => grab(new URL(`../bodies/${f}`, import.meta.url));
  const image = async (f) => createImageBitmap(await (await get(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(half ? { resizeWidth: 512, resizeHeight: 512 } : {}) }), list = (await (await get('bodies.json')).json()).filter((m) => ids.includes(m.id)), skins = {}, out = {};
  const [shoe] = await Promise.all([get('shoe.webp').then((r) => r.blob()).then((b) => createImageBitmap(b)), ...[...new Set(list.map((m) => m.skin))].map(async (k) => { const t = new T.Texture(await image(`skin-${k}.webp`)); t.flipY = false; t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true; skins[k] = t; })]);
  await Promise.all(list.map(async (m) => {
    const buf = await (await get(`${m.id}.bin`)).arrayBuffer(), parts = {};
    for (const [name, { v, i, at: a }] of Object.entries(m.parts)) {
      const g = new T.BufferGeometry(), q = new Int16Array(buf, a[0], v * 3), p = new Float32Array(v * 3), mt = new Float32Array(v * 4), pa = new Uint8Array(buf, a[5], v), lo = new Uint8Array(buf, a[6], v); for (let k = 0; k < p.length; k++) p[k] = q[k] / 2e4 + (k % 3 === 1 ? 0.95 : 0); for (let k = 0; k < v; k++) { const d = PART[pa[k]]; mt.set([d[0], d[1], d[2], lo[k] / 255], k * 4); }
      const set = (n, arr, s, norm) => g.setAttribute(n, new T.BufferAttribute(arr, s, norm)); set('position', p, 3); set('normal', new Int8Array(buf, a[1], v * 3), 3, true); set('uv', new Uint16Array(buf, a[2], v * 2), 2, true); set('skinIndex', new Uint8Array(buf, a[3], v * 4), 4); set('skinWeight', new Uint8Array(buf, a[4], v * 4), 4, true); if (name.startsWith('cloth')) set('aM', mt, 4); g.setIndex(new T.BufferAttribute(new Uint16Array(buf, a[7], i), 1)); parts[name] = g;
    }
    out[m.id] = { parts, j: Object.fromEntries(Object.entries(m.j).map(([k, x]) => [k, new T.Vector3(...x)])), h: m.h, skin: skins[m.skin], tone: new T.Color().setRGB(...m.tone), shoe };
  })); return (cache = out);
}
