"""Builds futsal/faces/ and futsal/bodies/ from MakeHuman's CC0 data: sixteen synthetic players, each with their own head, build, kit and hands.
Get the inputs from github.com/makehumancommunity/makehuman and files.makehumancommunity.org. Needs numpy and Pillow.
usage: python -I build_players.py <source dir> <futsal dir>
source dir holds src/ (makehuman/data: 3dobjs, targets, eyes, rigs) and pack/ (makehuman_system_assets_cc0.zip, unpacked). No real person is modelled."""
import sys, os, json, functools, site
sys.path.append(site.getusersitepackages())       # python -I leaves it out
import concurrent.futures as cf, concurrent.futures.process
import numpy as np
from PIL import Image, ImageFilter
S, O = sys.argv[1], sys.argv[2] + '/faces'; OB = sys.argv[2] + '/bodies'; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
A = 1024
SKIN = (0.627, 0.170, 1.0, 0.862)                 # head island in the MakeHuman skin map (u0, v0 from the top, u1, v1)
BOX = {'skin': (0, 0, 556, 1024), 'hair': (560, 0, 1024, 464), 'eye': (560, 468, 812, 720), 'brow': (560, 724, 1024, 844), 'lash': (560, 848, 1024, 1024)}
SK = {'asian': 'young_asian_male/young_lightskinned_male_diffuse3', 'asian2': 'middleage_asian_male/middleage_lightskinned_male_diffuse2', 'dark': 'young_african_male/young_darkskinned_male_diffuse', 'dark2': 'middleage_african_male/middleage_darkskinned_male_diffuse', 'fair': 'young_caucasian_male/young_lightskinned_male_diffuse', 'fair2': 'young_caucasian_male2/young_lightskinned_male_diffuse2'}

# h = height in metres, mus/wt = muscle and weight 0..1 (body), eth = (caucasian, asian, african) shape mix; tone multiplies the skin; beard 0..1 full, stub 0..1, mus 0..1
P = [
  dict(id='h0', h=1.8, bm=0.75, bw=0.3, eth=(.35, .6, .05), age=.05, skin='asian', tone=(.76, .66, .60), hair='short04', brow='eyebrow001', beard=.0, stub=.35, mus=.0, d={'head/head-oval': .6, 'nose/nose-width2-decr': .3, 'chin/chin-jaw-drop-incr': .2}),
  dict(id='h1', h=1.73, bm=0.45, bw=0.15, eth=(.65, .3, .05), age=.2, skin='fair2', tone=(.70, .59, .52), hair='short02', brow='eyebrow005', beard=.75, stub=.6, mus=.8, d={'head/head-square': .5, 'nose/nose-hump-incr': .45, 'nose/nose-scale-vert-incr': .3}),
  dict(id='h2', h=1.7, bm=0.5, bw=0.25, eth=(.15, .8, .05), age=.0, skin='asian', tone=(.84, .74, .66), hair='short01', brow='eyebrow001', beard=.0, stub=.1, mus=.0, d={'head/head-round': .7, 'nose/nose-scale-vert-decr': .3, 'cheek/l-cheek-bones-incr': .5, 'cheek/r-cheek-bones-incr': .5}),
  dict(id='h3', h=1.79, bm=0.65, bw=0.4, eth=(.5, .35, .15), age=.1, skin='fair', tone=(.62, .50, .42), hair='short04', brow='eyebrow005', beard=.0, stub=.65, mus=.0, d={'head/head-triangular': .4, 'nose/nose-width1-incr': .3, 'nose/nose-point-down': .35}),
  dict(id='h4', h=1.85, bm=0.6, bw=0.45, eth=(.5, .45, .05), age=.35, skin='asian2', tone=(.72, .62, .55), hair=None, brow='eyebrow001', beard=.5, stub=.7, mus=.6, d={'head/head-rectangular': .7, 'nose/nose-scale-horiz-incr': .3}),
  dict(id='a0', h=1.82, bm=0.7, bw=0.25, eth=(.75, .15, .1), age=.05, skin='fair2', tone=(.66, .55, .47), hair='short03', brow='eyebrow005', beard=.35, stub=.7, mus=.5, d={'head/head-invertedtriangular': .5, 'nose/nose-greek-incr': .4, 'chin/chin-prominent-incr': .4}),
  dict(id='a1', h=1.77, bm=0.8, bw=0.2, eth=(.2, .1, .7), age=.05, skin='dark', tone=(1.12, 1.08, 1.05), hair=None, brow='eyebrow001', beard=.0, stub=.0, mus=.0, d={'head/head-oval': .5}),
  dict(id='a2', h=1.71, bm=0.5, bw=0.3, eth=(.25, .7, .05), age=.15, skin='asian2', tone=(.80, .70, .61), hair='short02', brow='eyebrow001', beard=.0, stub=.2, mus=.95, d={'head/head-diamond': .6, 'nose/nose-flaring-incr': .3}),
  dict(id='a3', h=1.78, bm=0.6, bw=0.35, eth=(.45, .5, .05), age=.0, skin='fair', tone=(.72, .61, .53), hair='short01', brow='eyebrow005', beard=.0, stub=.25, mus=.0, d={'head/head-triangular': .5, 'nose/nose-curve-concave': .4, 'mouth/mouth-scale-horiz-incr': .3}),
  dict(id='a4', h=1.87, bm=0.65, bw=0.5, eth=(.55, .15, .3), age=.3, skin='dark2', tone=(1.3, 1.22, 1.15), hair=None, brow='eyebrow005', beard=.8, stub=.5, mus=.7, d={'head/head-square': .6, 'nose/nose-scale-vert-incr': .25}),
  # the benches
  dict(id='h5', h=1.72, bm=.45, bw=.15, eth=(.25, .7, .05), age=.0, skin='asian', tone=(.72, .61, .54), hair='short02', brow='eyebrow005', beard=.0, stub=.2, mus=.0, d={'head/head-oval': .3, 'nose/nose-width2-decr': .4, 'cheek/l-cheek-bones-incr': .3, 'cheek/r-cheek-bones-incr': .3}),
  dict(id='h6', h=1.81, bm=.65, bw=.40, eth=(.6, .3, .1), age=.25, skin='fair2', tone=(.62, .51, .44), hair='short03', brow='eyebrow001', beard=.6, stub=.7, mus=.7, d={'head/head-rectangular': .5, 'nose/nose-hump-incr': .3}),
  dict(id='h7', h=1.77, bm=.70, bw=.30, eth=(.3, .65, .05), age=.1, skin='asian2', tone=(.76, .66, .58), hair='short04', brow='eyebrow001', beard=.0, stub=.4, mus=.6, d={'head/head-square': .5, 'chin/chin-prominent-incr': .3}),
  dict(id='a5', h=1.74, bm=.55, bw=.20, eth=(.4, .1, .5), age=.0, skin='dark2', tone=(1.45, 1.36, 1.26), hair='short02', brow='eyebrow005', beard=.0, stub=.25, mus=.0, d={'head/head-triangular': .3, 'nose/nose-width1-incr': .3}),
  dict(id='a6', h=1.83, bm=.65, bw=.40, eth=(.7, .25, .05), age=.2, skin='fair', tone=(.78, .69, .62), hair='short01', brow='eyebrow001', beard=.3, stub=.8, mus=.4, d={'head/head-diamond': .4, 'nose/nose-greek-incr': .3}),
  dict(id='a7', h=1.79, bm=.75, bw=.30, eth=(.2, .75, .05), age=.05, skin='asian', tone=(.78, .67, .59), hair='short03', brow='eyebrow005', beard=.0, stub=.3, mus=.3, d={'head/head-round': .4, 'nose/nose-scale-horiz-incr': .3}),
]

def obj(path):
    v, t, f, g, cur = [], [], [], [], ''
    for l in open(path, encoding='utf8', errors='replace'):
        s = l.split()
        if not s: continue
        if s[0] == 'v': v.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt': t.append([float(x) for x in s[1:3]])
        elif s[0] == 'g': cur = s[1] if len(s) > 1 else ''
        elif s[0] == 'f': f.append([tuple(int(y or 0) - 1 for y in (x.split('/') + ['0'])[:2]) for x in s[1:]]); g.append(cur)
    return np.array(v), np.array(t), f, g
@functools.lru_cache(None)
def target(name):
    p = f'{S}/src/targets/{name}.target'
    if not os.path.exists(p): return None
    r = [l.split() for l in open(p, encoding='utf8', errors='replace') if l.strip() and l[0] != '#']; return np.array([int(x[0]) for x in r], int), np.array([[float(y) for y in x[1:4]] for x in r]).reshape(-1, 3)
def clo(path):
    sc, ix, w, off, on = {}, [], [], [], False
    for l in open(path, encoding='utf8', errors='replace'):
        s = l.split()
        if not s or s[0] == '#': continue
        if s[0] in ('x_scale', 'y_scale', 'z_scale'): sc['xyz'.index(s[0][0])] = (int(s[1]), int(s[2]), float(s[3]))
        elif s[0] == 'verts': on = True
        elif on:
            try: n = [float(x) for x in s]
            except ValueError: on = not s[0].startswith(('delete', 'weights')); continue
            if len(n) == 1: n = [n[0], 0, 0, 1, 0, 0, 0, 0, 0]
            if len(n) < 9: n = n[:6] + [0, 0, 0]
            ix.append([int(x) for x in n[:3]]); w.append(n[3:6]); off.append(n[6:9])
    return sc, np.array(ix), np.array(w), np.array(off)
def fit(V, c):
    sc, ix, w, off = c; s = np.array([abs(V[sc[k][0], k] - V[sc[k][1], k]) / sc[k][2] if k in sc else 1 for k in range(3)]); return (V[ix] * w[..., None]).sum(1) + off * s

BASE = obj(f'{S}/src/3dobjs/base.obj'); V0, T0, F0, G0 = BASE
def center(V, g): return V[sorted({v for f, k in zip(F0, G0) if k == g for v, _ in f})].mean(0)
def shape(p):
    V = V0.copy(); c, a, k = p['eth']; m = [(f'macrodetails/{e}-male-{y}', w * q) for e, w in (('caucasian', c), ('asian', a), ('african', k)) for y, q in (('young', 1 - p['age']), ('old', p['age']))]
    u, q = p['bm'], p['bw']; g = 'macrodetails/universal-male-young-'; m += [(g + 'maxmuscle-minweight', u * (1 - q)), (g + 'maxmuscle-averageweight', u * q), (g + 'averagemuscle-minweight', (1 - u) * (1 - q)), (g + 'averagemuscle-averageweight', (1 - u) * q)] + list(p['d'].items())
    for n, w in m:
        t = target(n)
        if t is None: print('missing target', n); continue
        V[t[0]] += t[1] * w
    return V
def part(V, T, F, rect, keep=None, src=(0, 0, 1, 1), N=None):
    """triangles with one vertex per (position, uv) pair, smooth normals, uv moved into its atlas box"""
    F = [f for f in F if keep is None or all(keep[v] for v, _ in f)]; tri = [(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)]; key = {}; I = [[key.setdefault(c, len(key)) for c in t] for t in tri]; ks = list(key)
    vi = np.array([k[0] for k in ks]); uv = T[[k[1] for k in ks]].copy(); uv[:, 1] = 1 - uv[:, 1]
    whole = N; N = np.zeros_like(V); t = np.array([[c[0] for c in x] for x in tri]); n = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]])
    for i in range(3): np.add.at(N, t[:, i], n)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; N = N if whole is None else whole   # normals of the uncut mesh hide the seam at the neck
    x0, y0, x1, y1 = rect; u = (uv - [src[0], src[1]]) / [src[2] - src[0], src[3] - src[1]]; px = np.clip(u, .002, .998) * [x1 - x0, y1 - y0] + [x0, y0]
    return V[vi], N[vi], px / A, np.array(I)
def raster(img, uv, I, val):
    px = uv * A
    for t in I:
        a, b, c = px[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or val[t].max() <= 0: continue
        X, Y = np.meshgrid(np.arange(x0, min(x1, A)) + .5, np.arange(y0, min(y1, A)) + .5); u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; m = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
        img[y0:y0 + X.shape[0], x0:x0 + X.shape[1]][m] = (val[t[0]] * (1 - u - v) + val[t[1]] * u + val[t[2]] * v)[m]
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def box(a, r):
    for ax in (0, 1):
        q = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(3)], mode='edge'), axis=ax); n = q.shape[ax]; a = (np.take(q, range(2 * r + 1, n), ax) - np.take(q, range(0, n - 2 * r - 1), ax)) / (2 * r + 1)
    return a
def spread(im):
    """push colour out under transparent pixels, so mip levels do not pick up a pale fringe"""
    a = np.asarray(im).astype(np.float32); w = a[..., 3:] / 255; c, k = a[..., :3] * w, w.copy()
    out = np.where(w > .02, a[..., :3], 0); done = w > .02
    for r in (2, 6, 18, 60):
        b = box(np.dstack([c, k]), r); ok = (b[..., 3:] > 1e-4) & ~done; out = np.where(ok, b[..., :3] / np.maximum(b[..., 3:], 1e-4), out); done |= ok
    return Image.fromarray(np.dstack([out, a[..., 3]]).clip(0, 255).astype(np.uint8), 'RGBA')

def build(n):
    p = P[n]; V = shape(p); eyeY = (center(V, 'joint-l-eye') + center(V, 'joint-r-eye'))[1] / 2; hj = center(V, 'joint-head'); K = .104
    def place(q): return np.stack([(q[:, 2] - hj[2]) * K + .004, (q[:, 1] - eyeY) * K + 1.655, -q[:, 0] * K], 1)   # decimetres facing +z -> metres facing +x, eyes at 1.655 m
    def turn(q): return np.stack([q[:, 2], q[:, 1], -q[:, 0]], 1)
    bod = bodies.make(p, V, sys.modules[__name__]); real = bod['place']   # thresholds below use the old frame, the file uses the real one
    Q = place(V); body = np.zeros(len(V), bool); body[[v for f, g in zip(F0, G0) if g == 'body' for v, _ in f]] = True;
    keep = body & (Q[:, 1] > 1.42) & (np.hypot(Q[:, 0], Q[:, 2]) < .16); FB = [f for f, g in zip(F0, G0) if g == 'body']
    # drop the inside of the mouth: its uv lies outside the head island
    uvok = lambda T, f: all(T[t][0] > SKIN[0] - .004 and 1 - SKIN[3] - .01 < T[t][1] < 1 - SKIN[1] + .01 for _, t in f); FB = [f for f in FB if uvok(T0, f)]
    head = part(V, T0, FB, BOX['skin'], keep, SKIN, bodies.normals(V, bodies.fan([f for f, g in zip(F0, G0) if g == 'body'])))
    parts, far = [head], []
    px = obj(f'{S}/pack/proxymeshes/male1591/male1591.obj'); PV = fit(V, clo(f'{S}/pack/proxymeshes/male1591/male1591.proxy')); q = place(PV); kp = (q[:, 1] > 1.42) & (np.hypot(q[:, 0], q[:, 2]) < .16); far.append(part(PV, px[1], [f for f in px[2] if uvok(px[1], f)], BOX['skin'], kp, SKIN, bodies.normals(PV, bodies.fan(px[2]))))
    def add(o, c, box, lods, src=(0, 0, 1, 1)):
        m = obj(o); W = fit(V, clo(c)); F = m[2] if box != 'eye' else [f for f in m[2] if not all(m[1][t][0] > .86 and m[1][t][1] < .14 for _, t in f)]; r = part(W, m[1], F, BOX[box], None, src); [l.append(r) for l in lods]
    add(f'{S}/src/eyes/high-poly/high-poly.obj', f'{S}/src/eyes/high-poly/high-poly.mhclo', 'eye', [parts]); add(f'{S}/src/eyes/low-poly/low-poly.obj', f'{S}/src/eyes/low-poly/low-poly.mhclo', 'eye', [far])
    b = p['brow']; add(f'{S}/pack/eyebrows/{b}/{b}.obj', f'{S}/pack/eyebrows/{b}/{b}.mhclo', 'brow', [parts, far], (0, .3, 1, .8)); add(f'{S}/pack/eyelashes/eyelashes01/eyelashes01.obj', f'{S}/pack/eyelashes/eyelashes01/eyelashes01.mhclo', 'lash', [parts])
    if p['hair']: h = p['hair']; add(f'{S}/pack/hair/{h}/{h}.obj', f'{S}/pack/hair/{h}/{h}.mhclo', 'hair', [parts, far])

    # ---- atlas ----
    at = Image.new('RGBA', (A, A), (60, 40, 30, 0)); full = Image.open(f'{S}/pack/skins/{SK[p["skin"]]}.png').convert('RGB'); z = full.size[0]; crop = full.crop(tuple(int(c * z) for c in SKIN)).resize((556, 1024), Image.LANCZOS); a = np.asarray(crop).astype(np.float32) / 255
    a = a ** 2.2 * (np.array(p['tone']) ** 2.2); a = a ** (1 / 2.2); arm = [float(x) for x in np.median(a[490:534, 262:286].reshape(-1, 3), 0)]   # forehead tone, for arms and legs
    hv, _, huv, hi = head; hq = place(hv); mth = hq[np.argmin(((huv * A - [418, 512]) ** 2).sum(1) - 1e3 * (hq[:, 0] > .05))]; d = hq - mth; lat = np.abs(d[:, 2]); up = d[:, 1]; fr = hq[:, 0]
    lips = np.exp(-((lat / .030) ** 4 + ((up - .001) / .0125) ** 4)); edge = .000 + np.clip((lat - .022) / .045, 0, 1.3) * .040     # the beard line climbs from the mouth corner to the ear
    jaw = ss(edge + .012, edge - .012, up) * ss(-.078, -.056, up) * ss(-.025, .005, fr) * (1 - lips); mus = ss(.034, .022, lat) * ss(.004, .010, up) * ss(.028, .019, up) * (fr > .03); chin = ss(.034, .018, lat) * ss(-.010, -.018, up) * ss(-.06, -.045, up) * (fr > .02)
    dens = np.clip(np.maximum(np.maximum(jaw, mus) * p['stub'] * .5, np.maximum(np.maximum(jaw, chin) * p['beard'], mus * p['mus'])), 0, 1); m = np.zeros((A, A), np.float32); raster(m, huv, hi, dens); m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)[:1024, :556] / 255
    rng = np.random.default_rng(n); nz = np.asarray(Image.fromarray(rng.integers(0, 255, (1024, 556), np.uint8)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32); nz = np.clip((nz - 128) / 40 + .5, 0, 1); cov = np.clip(m * (.74 + .5 * nz), 0, .95)[..., None]; a = a * (1 - cov) + np.array([.085, .066, .055]) * cov
    at.paste(Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8)).convert('RGBA'), (0, 0))
    def put(im, box, grey=None):
        x0, y0, x1, y1 = BOX[box]; im = im.convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS); im = spread(im)
        if grey: q = np.asarray(im).astype(np.float32); l = q[..., :3].mean(2, keepdims=True); l = l / max(1, np.percentile(l[q[..., 3] > 128], 90)); q[..., :3] = np.clip(l, 0, 1.6) * np.array(grey); im = Image.fromarray(q.clip(0, 255).astype(np.uint8), 'RGBA')
        at.paste(im, (x0, y0))
    e = Image.open(f'{S}/src/eyes/brown_eye.png').convert('RGBA'); q = np.asarray(e).astype(np.float32); q[..., 3] = 255; q[..., :3] *= np.where((q[..., 0] > q[..., 2] * 1.6)[..., None], [.42, .55, .7], [.86, .84, .82]); put(Image.fromarray(q.clip(0, 255).astype(np.uint8), 'RGBA'), 'eye')
    b = Image.open(f'{S}/pack/eyebrows/{p["brow"]}/{p["brow"]}.png').convert('RGBA'); put(b.crop((0, int(.3 * b.size[1]), b.size[0], int(.8 * b.size[1]))), 'brow', (26, 19, 16)); put(Image.open(f'{S}/pack/eyelashes/eyelashes01/eyelashes01.png'), 'lash', (14, 11, 10))
    if p['hair']: put(Image.open(f'{S}/pack/hair/{p["hair"]}/{p["hair"]}_diffuse.png'), 'hair', (54, 43, 38))
    at.save(f'{O}/{p["id"]}.webp', quality=86, method=4, exact=True)

    # ---- mesh: int16 position (0.01 mm from 1.65 m), int8 normal, uint16 uv, uint16 index ----
    blob, meta = b'', {'id': p['id'], 'skin': arm, 'lods': []}
    for L in (parts, far):
        pos, nor, uv, idx, base = [], [], [], [], 0
        for v, nn, t, i in L: pos.append(real(v)); nor.append(turn(nn)); uv.append(t); idx.append(i + base); base += len(v)
        q = np.concatenate(pos) - [0, 1.65, 0]; bs = [np.round(q * 1e5).astype('<i2').tobytes(), np.round(np.concatenate(nor) * 127).astype('i1').tobytes(), np.round(np.clip(np.concatenate(uv), 0, 1) * 65535).astype('<u2').tobytes(), np.concatenate(idx).astype('<u2').tobytes()]; e = {'v': base, 'i': int(sum(x[3].size for x in L)), 'at': []}
        for x in bs: blob += b'\0' * (-len(blob) % 4); e['at'].append(len(blob)); blob += x
        meta['lods'].append(e)
    open(f'{O}/{p["id"]}.bin', 'wb').write(blob); return meta, bod['meta'], bod['blob']
if __name__ == '__main__':
    import build_bodies as bodies
    for d in (O, OB): os.makedirs(d, exist_ok=True)
    sys.modules['build_players'] = sys.modules[__name__]
    only = sys.argv[3].split(',') if len(sys.argv) > 3 else None; ids = [i for i, p in enumerate(P) if not only or p['id'] in only]
    # two workers, and a new pair for every six players: the meshes take a lot of memory. Body files are written once everything has worked.
    M = []; bodies.textures(SK, S, OB)
    for k in range(0, len(ids), 6):
        for n in (2, 1): # a worker that runs out of memory takes its pool with it: do that batch again, one at a time
            try:
                with cf.ProcessPoolExecutor(n) as e: M += list(e.map(build, ids[k:k + 6]))
                break
            except cf.process.BrokenProcessPool:
                if n == 1: raise
    for f, b, x in M: open(f'{OB}/{b["id"]}.bin', 'wb').write(x)
    if not only: json.dump([m[0] for m in M], open(f'{O}/faces.json', 'w'), separators=(',', ':')); json.dump([m[1] for m in M], open(f'{OB}/bodies.json', 'w'), separators=(',', ':'))
    for f, b, _ in M: print(f['id'], 'head', [(l['v'], l['i'] // 3) for l in f['lods']], 'body', {k: (b['parts'][k]['v'], b['parts'][k]['i'] // 3) for k in b['parts']}, 'joints', {k: b['j'][k] for k in ('hipR', 'kneeR', 'ankR', 'shR', 'elR', 'wrR')})
else:
    import build_bodies as bodies
