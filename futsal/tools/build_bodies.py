"""Bodies and kit, used by build_players.py. Skin comes from the MakeHuman body mesh, clothes are cut from its clothing layer ("helper-tights") so they follow each build.
Everything is in metres in the game's frame: x ahead, y up, z to the player's right, soles on y = 0."""
import json, functools, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
B = ['pelvis', 'chest', 'head', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'uaL', 'uaR', 'faL', 'faR']; BI = {n: i for i, n in enumerate(B)}
PART = {'jersey': 0, 'shorts': 1, 'sock': 2, 'shoe': 3, 'trim': 4, 'glove': 5, 'trim2': 6}
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def bone(n): # rig bone -> one of our thirteen
    s = {'L': 'L', 'R': 'R'}.get(n[-1] if n[-2:-1] == '.' else '', ''); b = n.split('.')[0]
    if b.startswith(('root', 'spine05', 'spine04', 'pelvis')): return 'pelvis'
    if b.startswith(('spine', 'clavicle', 'shoulder', 'breast', 'neck01')): return 'chest'
    for k, v in (('upperarm', 'ua'), ('lowerarm', 'fa'), ('wrist', 'fa'), ('finger', 'fa'), ('metacarpal', 'fa'), ('upperleg', 'th'), ('lowerleg', 'sh'), ('foot', 'ft'), ('toe', 'ft')):
        if b.startswith(k): return v + s
    return 'head'
@functools.lru_cache(None)
def rig(S, nv):
    raw = json.load(open(f'{S}/src/rigs/default_weights.mhw'))['weights']; W = np.zeros((nv, 13)); F = {}
    for n, l in raw.items():
        a = np.array(l); np.add.at(W, (a[:, 0].astype(int), BI[bone(n)]), a[:, 1])
        if n.startswith('finger'): F[n] = (a[:, 0].astype(int), a[:, 1])
    sk = json.load(open(f'{S}/src/rigs/default.mhskel')); J = {b: [sk['joints'][v[e]] for e in ('head', 'tail')] for b, v in sk['bones'].items()}
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9), F, J
def rot(ax, a):
    x, y, z = ax / np.linalg.norm(ax); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def relax(V, F, J): # a resting hand: every finger joint bends a little, more towards the little finger
    V = V.copy(); at = lambda b, e=0: V[J[b][e]].mean(0)
    for s in 'LR':
        w = at(f'wrist.{s}'); pn = np.cross(at(f'finger2-1.{s}') - w, at(f'finger5-1.{s}') - w)
        for f in range(1, 6):
            for k in (1, 2, 3):
                o = at(f'finger{f}-{k}.{s}'); d = at(f'finger{f}-{k}.{s}', 1) - o; ax = np.cross(pn, d) * (1 if s == 'R' else -1); a = (.10 if f == 1 else .22 + .05 * (f - 2)) * (1 if k == 1 else 1.15); R = rot(ax, a)
                wt = np.zeros(len(V))
                for q in range(k, 4): i, x = F[f'finger{f}-{q}.{s}']; np.add.at(wt, i, x)
                wt = np.clip(wt, 0, 1)[:, None]; T = np.array([v for v in J[f'finger{f}-{k}.{s}'][0]]); V2 = (V - o) @ R.T + o; j = np.concatenate([J[f'finger{f}-{q}.{s}'][e] for q in range(k, 4) for e in (0, 1)]); keep = V[T].copy(); V = V * (1 - wt) + V2 * wt; V[j] = V2[j]; V[T] = keep
    return V

# ---------- small mesh kit: a mesh is {'p': n x 3, 'w': n x 13, ...} plus triangles ----------
def sub(M, tri): u, inv = np.unique(tri, return_inverse=True); return {k: v[u] for k, v in M.items()}, inv.reshape(-1, 3)
def clip(M, tri, f): # keep the side where f >= 0 and cut triangles exactly on the line, so hems are clean
    keys = list(M); cols = [M[k].shape[1] for k in keys]; A = np.hstack([M[k] for k in keys]); f = f.copy(); f[np.abs(f) < 1e-6] = 1e-6; new, at, out, n = [], {}, [], len(A)
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in at: t = f[a] / (f[a] - f[b]); at[k] = n + len(new); new.append(A[a] * (1 - t) + A[b] * t)
        return at[k]
    for t in tri:
        s = f[t] > 0; c = s.sum()
        if c == 3: out.append(t)
        elif c:
            i = int(np.argmax(s) if c == 1 else np.argmin(s)); a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, q = cut(a, b), cut(a, d); out += [[a, p, q]] if c == 1 else [[p, b, d], [p, d, q]]
    A = np.vstack([A] + ([np.array(new)] if new else [])); parts = np.split(A, np.cumsum(cols)[:-1], 1); return sub(dict(zip(keys, parts)), np.array(out, int).reshape(-1, 3))
def normals(p, tri):
    N = np.zeros_like(p); n = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    for i in range(3): np.add.at(N, tri[:, i], n)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
fan = lambda F: np.array([(f[0][0], f[i][0], f[i + 1][0]) for f in F for i in range(1, len(f) - 1)])
def in_head(H, T, f): return all(T[t][0] > H.SKIN[0] - .004 and 1 - H.SKIN[3] - .01 < T[t][1] < 1 - H.SKIN[1] + .01 for _, t in f) # drawn with the face, not here
def edges(tri):
    e = np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); s = np.sort(e, 1); u, inv, c = np.unique(s, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); return u, e[c[inv] == 1] # all edges, and the directed open ones
def smooth(x, tri, n, k=.5): # hem points only follow their neighbours along the hem
    u, b = edges(tri); rim = np.zeros(len(x), bool); rim[b] = True; E = np.vstack([u, u[:, ::-1]]); E = E[~rim[E[:, 0]]]; E = np.vstack([E, b, b[:, ::-1]])
    for _ in range(n):
        s = np.zeros_like(x); c = np.zeros(len(x)); np.add.at(s, E[:, 0], x[E[:, 1]]); np.add.at(c, E[:, 0], 1); x = x + (s / np.maximum(c, 1)[:, None] - x) * k * (c > 0)[:, None]
    return x
def lip(M, tri, part): # turn every hem inwards, so cloth has an edge and is not paper thin
    N = normals(M['p'], tri); _, b = edges(tri); v = np.unique(b); m = {int(a): len(M['p']) + i for i, a in enumerate(v)}; c = np.zeros_like(M['p']); nb = np.zeros(len(c)); u, _ = edges(tri)
    for a, d in ((0, 1), (1, 0)): np.add.at(c, u[:, a], M['p'][u[:, d]]); np.add.at(nb, u[:, a], 1)
    inn = c[v] / nb[v][:, None] - M['p'][v]; inn -= N[v] * (inn * N[v]).sum(1, keepdims=True); inn /= np.linalg.norm(inn, axis=1, keepdims=True) + 1e-9
    X = {k: np.vstack([q, q[v]]) for k, q in M.items()}; X['p'][len(M['p']):] = M['p'][v] - N[v] * .0045 + inn * .009; return X, np.vstack([tri] + [np.array([[b1, a1, m[int(a1)]], [b1, m[int(a1)], m[int(b1)]]]) for a1, b1 in b])

def make(p, V, H):
    S = H.S; W, FG, JN = rig(S, len(V)); V = relax(V, FG, JN); at = lambda b, e=0: V[JN[b][e]].mean(0)
    bodyv = np.array(sorted({v for f, g in zip(H.F0, H.G0) if g == 'body' for v, _ in f})); gk = p['id'][1] == '4'
    shoe = H.obj(f'{S}/pack/clothes/shoes05/shoes05.obj'); SV = H.fit(V, H.clo(f'{S}/pack/clothes/shoes05/shoes05.mhclo')); sole = SV[:, 1].min(); K = p['h'] / (V[bodyv, 1].max() - V[bodyv, 1].min()); o = (at('upperleg01.L') + at('upperleg01.R')) / 2
    def place(q): return np.stack([(q[:, 2] - o[2]) * K, (q[:, 1] - sole) * K, -q[:, 0] * K], 1)
    j3 = lambda b, e=0: place(at(b, e)[None])[0]
    J = {'pelvis': (j3('upperleg01.L') + j3('upperleg01.R')) / 2 + [0, .035, 0], 'chest': j3('spine03'), 'neck': j3('neck01'), 'head': j3('neck03')}
    for s in 'LR': J.update({'hip' + s: j3('upperleg01.' + s), 'knee' + s: j3('lowerleg01.' + s), 'ank' + s: j3('foot.' + s), 'sh' + s: j3('upperarm01.' + s), 'el' + s: j3('lowerarm01.' + s), 'wr' + s: j3('wrist.' + s), 'tip' + s: j3('finger3-3.' + s, 1)})
    J['eye'] = place(((H.center(V, 'joint-l-eye') + H.center(V, 'joint-r-eye')) / 2)[None])[0]; P = place(V)
    # how far along a limb: arm 0 shoulder, 1 elbow, 2 wrist; leg 0 hip, 1 knee, 2 ankle
    def limbs(q, w):
        side = q[:, 2] > 0; arm = np.zeros(len(q)); leg = np.zeros(len(q)); axis = np.zeros((len(q), 3)); lax = np.zeros((len(q), 3))
        for s, m in (('L', ~side), ('R', side)):
            a, b, c = J['sh' + s], J['el' + s], J['wr' + s]; u = ((q - a) @ (b - a)) / ((b - a) @ (b - a)); v = ((q - b) @ (c - b)) / ((c - b) @ (c - b)); fa = w[:, BI['fa' + s]] > w[:, BI['ua' + s]]; t = np.where(fa, 1 + np.maximum(v, -.2), np.minimum(u, 1.2)); arm[m] = t[m]; axis[m] = np.where(fa[:, None], b + np.clip(v, 0, 2)[:, None] * (c - b), a + np.clip(u, 0, 1)[:, None] * (b - a))[m]
            a, b, c = J['hip' + s], J['knee' + s], J['ank' + s]; y = q[:, 1]; u = (a[1] - y) / (a[1] - b[1]); v = (b[1] - y) / (b[1] - c[1]); t = np.where(u < 1, u, 1 + v); leg[m] = t[m]; lax[m] = np.where((u < 1)[:, None], a + u[:, None] * (b - a), b + v[:, None] * (c - b))[m]
        return arm, leg, axis, lax, w[:, 9:].sum(1), w[:, 3:9].sum(1)
    TI = fan([f for f, g in zip(H.F0, H.G0) if g == 'helper-tights']); M0, T0 = sub({'p': P, 'w': W}, TI); arm, leg, axis, lax, wa, wl = limbs(M0['p'], M0['w'])
    M0['a'] = np.stack([arm, leg, wa, wl], 1); M0['x'] = axis; M0['l'] = lax; y = M0['p'][:, 1]; hip = J['pelvis'][1] - .035; cloth = []
    def emit(M, tri, part, loose, uv): cloth.append(({**M, 'part': np.full(len(M['p']), PART[part]), 'loose': np.clip(loose, 0, 1), 'uv': uv}, tri))
    swatch = lambda M, x: np.tile([(x + .5) / 16, 15.5 / 16], (len(M['p']), 1))

    # ---- jersey ----
    hem = hip - .035; cut = 1.93 if gk else .60; L1 = np.linalg.norm(J['elR'] - J['shR']); nk = J['neck']; isarm = (M0['a'][:, 2] > .3) & (np.abs(M0['p'][:, 2]) > abs(J['shR'][2]) * .8)
    fs = np.where(isarm, (cut - arm) * L1, .3); fh = np.where(isarm, .3, y - hem); fn = (nk[1] + .012 - y) - (M0['p'][:, 0] - nk[0]) * .62
    M0['f'] = np.stack([fs, fh, fn], 1); M, T = M0, T0
    for i in range(3): M, T = clip(M, T, M['f'][:, i])
    q = smooth(M['p'], T, 5); N = normals(q, T); wa = M['a'][:, 2]; tor = 1 - ss(.15, .6, wa); chest = J['shR'][1] - .13
    cx = np.median(q[tor > .9, 0]); TH = 40; YS = np.linspace(q[:, 1].max(), hem - .01, 48); th = np.arctan2(q[:, 2], (q[:, 0] - cx) * 1.35); r = np.hypot(q[:, 2], (q[:, 0] - cx) * 1.35); R = np.zeros((48, TH)); ok = tor > .7   # cloth hangs straight down from the widest point above it
    ti = ((th / (2 * np.pi)) % 1) * TH
    for a, b, c in zip(np.clip(np.searchsorted(-YS, -q[ok, 1]), 0, 47), ti[ok].astype(int) % TH, r[ok]): R[a, b] = max(R[a, b], c)
    for i in range(48): # fill gaps round the ring
        g = R[i] > 0
        if g.sum() > 5: R[i] = np.interp(np.arange(TH), np.concatenate([np.nonzero(g)[0] + d for d in (-TH, 0, TH)]), np.tile(R[i][g], 3))
        elif i: R[i] = R[i - 1]
    hang = R.copy()
    for i in range(1, 48): hang[i] = np.maximum(hang[i], hang[i - 1] * .9955) if YS[i] < chest else hang[i]
    for _ in range(3): hang = (np.roll(hang, 1, 1) + hang * 2 + np.roll(hang, -1, 1)) / 4; hang[1:-1] = (hang[:-2] + hang[1:-1] * 2 + hang[2:]) / 4
    yi = np.clip((YS[0] - q[:, 1]) / (YS[0] - YS[-1]) * 47, 0, 46.999); y0 = yi.astype(int); fy = yi - y0; t0 = ti.astype(int) % TH; ft = ti % 1; h = lambda a, b: hang[a, b % TH]; Rh = (h(y0, t0) * (1 - ft) + h(y0, t0 + 1) * ft) * (1 - fy) + (h(y0 + 1, t0) * (1 - ft) + h(y0 + 1, t0 + 1) * ft) * fy
    down = ss(chest + .05, chest - .10, q[:, 1]) * tor; k = np.where(r > 1e-6, (np.maximum(Rh, r) / np.maximum(r, 1e-6)), 1); g = 1 + (k - 1) * down; low = ss(chest, hem, q[:, 1]) * tor
    q = np.stack([cx + (q[:, 0] - cx) * g, q[:, 1], q[:, 2] * g], 1); rad = q - M['x']; rad /= np.linalg.norm(rad, axis=1, keepdims=True) + 1e-9; sl = ss(.0, cut, M['a'][:, 0]) * (1 - tor)
    q += N * (.0075 + .006 * down + .007 * low)[:, None] * tor[:, None] + (N * .006 + rad * (.004 if gk else .017) * sl[:, None] + np.array([0, -1, 0]) * (.0 if gk else .010) * sl[:, None]) * (1 - tor)[:, None]; q = smooth(q, T, 3, .4)
    M['p'] = q; N = normals(q, T)
    def planar(q, front, y0, hh, box): x0, yy, x1, y1 = box; u = np.where(front, .5 - q[:, 2] / .70, .5 + q[:, 2] / .70); return np.stack([x0 + np.clip(u, .01, .99) * (x1 - x0), y1 - np.clip((q[:, 1] - y0) / hh, .004, .996) * (y1 - yy)], 1)
    def two(M, tri, part, loose, y0, hh, fb, bb): # front and back halves each have their own picture
        n = normals(M['p'], tri); front = n[tri][:, :, 0].mean(1) > 0
        for f, box in ((True, fb), (False, bb)): m, t = sub({**M, 'n': n, 'lo': loose[:, None]}, tri[front == f]); lo = m.pop('lo')[:, 0]; emit(m, t, part, lo, planar(m['p'], f, y0, hh, box))
    def hem_band(M, tri, f, w, part, sw): # split off a coloured band along a hem
        b, bt = clip({**M, 'ff': f[:, None]}, tri, w - f); a, t = clip({**M, 'ff': f[:, None]}, tri, f - w)
        if len(bt): b['n'] = normals(b['p'], bt); emit(b, bt, part, np.zeros(len(b['p'])), swatch(b, sw))
        return a, t
    loose = np.maximum(ss(chest, hem, q[:, 1]) * tor, 0 if gk else sl * .7); M['lo'] = loose[:, None]; ref_n = N; M['n'] = N; M, T = lip(M, T, 'jersey')
    M, T = hem_band(M, T, M['f'][:, 2], .017, 'trim', 0); M, T = hem_band(M, T, M['f'][:, 0], .016, 'trim', 0); two(M, T, 'jersey', M['lo'][:, 0], hem, .66, (0, 0, .5, .5), (.5, 0, 1, .5))

    # ---- shorts ----
    M, T = clip(M0, T0, np.where(M0['a'][:, 2] > .3, -1, hem + .06 - y)); M, T = clip(M, T, .80 - M['a'][:, 1]); q = smooth(M['p'], T, 6); N = normals(q, T); t = ss(-.1, .8, M['a'][:, 1]); rad = (q - M['l']) * [1, 0, 1]; rad /= np.linalg.norm(rad, axis=1, keepdims=True) + 1e-9; s = np.sign(q[:, 2])
    q = q + N * .005 + rad * (t * .030)[:, None]; mid = ss(-.02, .25, M['a'][:, 1]); q[:, 2] = np.where(mid > .1, s * np.maximum(np.abs(q[:, 2]), .008 * mid), q[:, 2]); M['p'] = q = smooth(q, T, 3, .4); M['f'] = (.80 - M['a'][:, 1])[:, None]; M['lo'] = (t * .8)[:, None]; M['n'] = normals(q, T); M, T = lip(M, T, 'shorts'); two(M, T, 'shorts', M['lo'][:, 0], hip - .42, .52, (0, .5, .5, .84), (0, .5, .5, .84))
    # ---- socks ----
    M, T = clip(M0, T0, np.where(M0['a'][:, 3] > .5, M0['a'][:, 1] - 1.13, -1)); M, T = clip(M, T, M['p'][:, 1] - (J['ankR'][1] - .035)); q = smooth(M['p'], T, 2); N = normals(q, T); t = M['a'][:, 1]; M['p'] = q + N * (.0025 + .004 * ss(1.2, 1.3, t) * ss(1.75, 1.6, t) * (N[:, 0] > .2) - .0065 * ss(J['ankR'][1] + .035, J['ankR'][1] + .005, q[:, 1]))[:, None]; M['n'] = normals(M['p'], T); M, T = lip(M, T, 'sock'); emit(M, T, 'sock', np.zeros(len(M['p'])), np.stack([.5 + .11 * (.5 + np.arctan2(M['n'][:, 2], M['n'][:, 0]) / 2 / np.pi), .5 + np.clip((M['a'][:, 1] - 1.1) / .9, 0, 1) * .34], 1))
    # ---- shoes ---- (the model comes with a sock of its own, in the corner of its picture: left out)
    SF = [f for f in shoe[2] if not all(shoe[1][t][0] > .77 and shoe[1][t][1] < .15 for _, t in f)]
    key = {}; st = np.array([[key.setdefault(c, len(key)) for c in (f[0], f[i], f[i + 1])] for f in SF for i in range(1, len(f) - 1)]); ks = list(key); q = place(SV); n = normals(q, np.array([[ks[i][0] for i in t] for t in st])); vi = [k[0] for k in ks]; uv = shoe[1][[k[1] for k in ks]]; w = np.zeros((len(vi), 13)); w[np.arange(len(vi)), np.where(q[vi, 2] > 0, BI['ftR'], BI['ftL'])] = 1
    emit({'p': q[vi], 'w': w, 'n': n[vi]}, st, 'shoe', np.zeros(len(vi)), np.stack([.62 + uv[:, 0] * .38, .5 + (1 - uv[:, 1]) * .38], 1))
    # ---- keeper's gloves ----
    BF = [f for f, g in zip(H.F0, H.G0) if g == 'body']; arm, leg, _, _, wa, wl = limbs(P, W)
    if gk:
        T = fan([f for f in BF if all(wa[v] > .8 and arm[v] > 1.7 for v, _ in f)]); M, T = sub({'p': P, 'w': W, 'a': arm[:, None]}, T); M, T = clip(M, T, M['a'][:, 0] - 1.84); q = smooth(M['p'], T, 2, .4); q = q + normals(q, T) * .0055; M['p'] = q; M['n'] = normals(q, T); M, T = lip(M, T, 'glove'); emit(M, T, 'glove', np.zeros(len(M['p'])), swatch(M, 2))

    # ---- skin: arms, hands and the leg between shorts and sock ----
    def skin(P, W, T, F):
        full = normals(P, fan(F)); y = P[:, 1]; ax = np.hypot(P[:, 0] - J['neck'][0], P[:, 2]); near = (ax < .13) & (y > J['neck'][1] - .06 - (P[:, 0] - J['neck'][0]) * .62) & (y < J['eye'][1]); W = W.copy()
        k = ss(0, 1, (y - J['neck'][1] + .01) / (J['head'][1] - J['neck'][1] + .03)); W[near] = 0; W[near, BI['head']] = k[near]; W[near, BI['chest']] = 1 - k[near]  # same blend as the head mesh, see figure.js
        arm, leg, _, _, wa, wl = limbs(P, W); F = [f for f in F if all((wa[v] > .6 and arm[v] > cut - .22 and not gk) or (wl[v] > .8 and 1 and .55 < leg[v] < 1.24) for v, _ in f) or (all(near[v] for v, _ in f) and not in_head(H, T, f))]; key = {}; t = np.array([[key.setdefault(c, len(key)) for c in (f[0], f[i], f[i + 1])] for f in F for i in range(1, len(f) - 1)]); ks = list(key); n = full; vi = [k[0] for k in ks]; uv = T[[k[1] for k in ks]].copy(); uv[:, 1] = 1 - uv[:, 1]; return {'p': P[vi], 'w': W[vi], 'n': n[vi], 'uv': uv, 'part': np.zeros(len(vi)), 'loose': np.zeros(len(vi))}, t
    px = H.obj(f'{S}/pack/proxymeshes/male1591/male1591.obj'); c = H.clo(f'{S}/pack/proxymeshes/male1591/male1591.proxy'); PW = np.einsum('nij,ni->nj', W[c[1]], c[2]); PW = np.clip(PW, 0, 1); PW /= PW.sum(1, keepdims=True)
    cl = cat(cloth); out = {'cloth': cl, 'clothFar': far(*cl), 'skin': skin(P, W, H.T0, BF), 'skinFar': skin(place(H.fit(V, c)), PW, px[1], px[2])}
    blob, meta = b'', {'id': p['id'], 'h': p['h'], 'skin': p['skin'], 'tone': [round(x ** 2.2, 4) for x in p['tone']], 'j': {k: [round(float(x), 4) for x in v] for k, v in J.items()}, 'parts': {}}
    for name, (M, t) in out.items():
        ix = np.argsort(-M['w'], 1)[:, :4]; w = np.take_along_axis(M['w'], ix, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); assert len(M['p']) < 65536 and np.abs(M['p'] - [0, .95, 0]).max() < 1.6
        bs = [np.round((M['p'] - [0, .95, 0]) * 2e4).astype('<i2'), np.round(np.clip(M['n'], -1, 1) * 127).astype('i1'), np.round(np.clip(M['uv'], 0, 1) * 65535).astype('<u2'), ix.astype('u1'), w.astype('u1'), M['part'].astype('u1'), np.round(M['loose'] * 255).astype('u1'), t.astype('<u2')]; e = {'v': len(M['p']), 'i': int(t.size), 'at': []}
        for x in bs: blob += b'\0' * (-len(blob) % 4); e['at'].append(len(blob)); blob += x.tobytes()
        meta['parts'][name] = e
    return {'place': place, 'meta': meta, 'blob': blob}
def far(M, tri, cell=.052): # a light version for the wide camera: merge points that share a small cube, a part and a patch of the picture
    leg = (M['p'][:, 2] > 0).astype(int); patch = np.where((M['part'] == PART['shoe'])[:, None], np.floor(M['uv'] * 11), np.where((M['part'] == PART['sock'])[:, None], np.floor(M['uv'] * [27, 1]), np.floor(M['uv'] * [2, 2]))); size = np.where(M['part'] == PART['shoe'], .034, cell)[:, None]
    K = np.hstack([np.floor(M['p'] / size), patch, M['part'][:, None], leg[:, None]]).astype(int); _, inv = np.unique(K, axis=0, return_inverse=True); inv = inv.reshape(-1); n = inv.max() + 1; c = np.bincount(inv, minlength=n); out = {}
    for k, v in M.items(): v2 = v.reshape(len(v), -1).astype(float); a = np.stack([np.bincount(inv, v2[:, i], n) / c for i in range(v2.shape[1])], 1); out[k] = a[:, 0] if v.ndim == 1 else a
    t = inv[tri]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; _, i = np.unique(np.sort(t, 1), axis=0, return_index=True); out['n'] /= np.linalg.norm(out['n'], axis=1, keepdims=True) + 1e-9; return out, t[np.sort(i)]
def cat(l):
    o, T, n = {k: [] for k in ('p', 'w', 'n', 'uv', 'part', 'loose')}, [], 0
    for M, t in l:
        for k in o: o[k].append(M[k])
        T.append(t + n); n += len(M['p'])
    return {k: np.concatenate(v) for k, v in o.items()}, np.vstack(T)

def textures(SK, S, out):
    """One skin sheet per complexion, with only arms, hands and the middle of the leg left in it; everything the kit covers is painted over with plain skin colour."""
    import build_players as H
    W, _, JN = rig(S, len(H.V0)); arm = W[:, 9:].sum(1) > .5; at = lambda b: H.V0[JN[b][0]].mean(0); hip, kn, an = at('upperleg01.L')[1], at('lowerleg01.L')[1], at('foot.L')[1]; y = H.V0[:, 1]; leg = (W[:, 3:9].sum(1) > .8) & (y < hip - (hip - kn) * .5) & (y > kn - (kn - an) * .32); sh, el = at('upperarm01.L'), at('lowerarm01.L'); X = H.V0 * [1, 1, 1]; X[:, 0] = np.abs(X[:, 0]); t = ((X - sh) @ (el - sh)) / ((el - sh) @ (el - sh)); keep = (arm & (t > .3)) | leg; Z = 1024; nk = at('neck01'); neck = (np.hypot(H.V0[:, 0], H.V0[:, 2] - nk[2]) < 1.35) & (y > nk[1] - .7 - (H.V0[:, 2] - nk[2]) * .62) & (y < H.center(H.V0, 'joint-l-eye')[1])
    m = Image.new('L', (Z, Z)); from_ = ImageDraw.Draw(m); mn = Image.new('L', (Z, Z)); dn = ImageDraw.Draw(mn)
    for f, g in zip(H.F0, H.G0):
        if g == 'body' and all(keep[v] for v, _ in f): from_.polygon([(H.T0[t][0] * Z, (1 - H.T0[t][1]) * Z) for _, t in f], fill=255)
        if g == 'body' and all(neck[v] for v, _ in f) and not in_head(H, H.T0, f): dn.polygon([(H.T0[t][0] * Z, (1 - H.T0[t][1]) * Z) for _, t in f], fill=255)
    k, kn = (np.asarray(x.filter(ImageFilter.MaxFilter(7))).astype(np.float32)[..., None] / 255 for x in (m, mn))
    for n, f in SK.items():
        a = np.asarray(Image.open(f'{S}/pack/skins/{f}.png').convert('RGB').resize((Z, Z), Image.LANCZOS)).astype(np.float32); c = np.median(a[k[..., 0] > .5], 0); x0, y0, x1, y1 = H.SKIN; q = a[int((y0 + (y1 - y0) * .62) * Z):int((y0 + (y1 - y0) * .72) * Z), int((x0 + (x1 - x0) * .2) * Z):int((x0 + (x1 - x0) * .8) * Z)]; face = np.median(q.reshape(-1, 3), 0); fix = np.clip(face / c, .7, 1.15) ** .8; print(n, 'arm', c.round(), 'cheek', face.round()); s = a * fix; c = c * fix; k1 = np.maximum(k, kn); a = s * (1 - kn) + a * kn; Image.fromarray((a * k1 + c * (1 - k1)).clip(0, 255).astype(np.uint8)).save(f'{out}/skin-{n}.webp', quality=82, method=4)
    im = Image.open(f'{S}/pack/clothes/shoes05/shoes05_diffuse.png').convert('RGB').resize((512, 512), Image.LANCZOS); a = np.asarray(im).astype(np.float32); g = a.max(2); g = np.where((a[..., 1] > a[..., 0] * 1.25) & (a[..., 1] > 60), a.min(2) + 30, a.mean(2)); 
    for x0, x1 in ((.22, .372), (.605, .755)): # the side stripes look like a brand's mark: fill them with the upper's own white
        q = g[int(.535 * 512):int(.725 * 512), int(x0 * 512):int(x1 * 512)]; m = np.asarray(Image.fromarray((q < 120).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255; q[:] = q * (1 - m) + np.percentile(q, 80) * m
    Image.fromarray(g.clip(0, 255).astype(np.uint8)).save(f'{out}/shoe.webp', quality=84)
