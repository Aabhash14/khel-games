// Decodes map tiles away from the main thread so flying stays smooth.
// Height tiles are 259 x 259 (256 cells plus a one-sample border): R,G = height, B = water.
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
async function bitmap(url) {
  let r; for (let k = 0; k < 3; k++) { try { r = await fetch(url); if (r.ok) break; } catch (e) { r = null; } await new Promise((q) => setTimeout(q, 400 * (k + 1))); }
  if (!r || !r.ok) throw new Error('tile ' + url);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
function pixels(b) { const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data; }
// whole mip chain here, so the main thread only copies bytes
function chain(d, w, h) {
  const out = [{ data: d, width: w, height: h }];
  while (w > 1 || h > 1) { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4), sx = w > 1 ? 4 : 0, sy = h > 1 ? w * 4 : 0;
    for (let y = 0, q = 0; y < H; y++) { let p = y * (h > 1 ? 2 : 1) * w * 4; for (let x = 0; x < W; x++, p += sx * 2, q += 4) for (let c = 0; c < 4; c++) o[q + c] = (d[p + c] + d[p + sx + c] + d[p + sy + c] + d[p + sx + sy + c] + 2) >> 2; }
    d = o; w = W; h = H; out.push({ data: d, width: w, height: h }); }
  return out;
}
self.onmessage = async (e) => {
  const m = e.data;
  try {
    const [hb, sb] = await Promise.all([bitmap(m.h), bitmap(m.s)]);
    const W = hb.width, H = hb.height, d = pixels(hb), h = new Float32Array(W * H), n = new Uint8Array(W * H * 4); hb.close();
    for (let i = 0; i < W * H; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) * m.q - 10;
    const C = m.cell;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const y0 = y ? y - 1 : 0, y1 = y < H - 1 ? y + 1 : y, x0 = x ? x - 1 : 0, x1 = x < W - 1 ? x + 1 : x, o = y * W + x;
      const dx = (h[y * W + x1] - h[y * W + x0]) / ((x1 - x0) * C), dz = (h[y1 * W + x] - h[y0 * W + x]) / ((y1 - y0) * C), l = 1 / Math.hypot(dx, dz, 1), wa = d[o * 4 + 2];
      n[o * 4] = 128 - dx * l * 127; n[o * 4 + 1] = 128 - dz * l * 127; n[o * 4 + 2] = wa;
      n[o * 4 + 3] = wa > 60 ? 0 : cl((Math.hypot(dx, dz) - 0.16) / 0.9, 0, 1) * 255;      // room for rock and gully detail
    }
    let mm = null, rgb = null;
    if (!m.base) {
      mm = new Float32Array(128);
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { let lo = 1e9, hi = -1e9; for (let y = j * 32; y <= j * 32 + 34; y++) for (let x = i * 32; x <= i * 32 + 34; x++) { const v = h[y * W + x]; if (v < lo) lo = v; if (v > hi) hi = v; } mm[(j * 8 + i) * 2] = lo - 14; mm[(j * 8 + i) * 2 + 1] = hi + 14; }
      const c = new OffscreenCanvas(128, 128), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(sb, 0, 0, 128, 128); rgb = x.getImageData(0, 0, 128, 128).data;
    }
    const sp = pixels(sb), sat = chain(new Uint8Array(sp.buffer), sb.width, sb.height), nm = chain(n, W, H); sb.close();
    self.postMessage({ id: m.id, W, H, h, n: n.slice(), nm, mm, rgb, sat }, [h.buffer].concat(sat.map((q) => q.data.buffer), nm.map((q) => q.data.buffer), mm ? [mm.buffer, rgb.buffer] : []));
  } catch (err) { self.postMessage({ id: m.id, err: String(err) }); }
};
