// Himal Uddhar sound, all synthesised: blade slap, turbine, wind, winch, radio and warnings.
(function () {
  const HU = window.HU, A = HU.A = {}; let c, out, chop, chopG, turb, tg, wind, wf, wg, win, wing, lfo;
  const noise = (s) => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.start(); return n; };
  const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (t, f, q, to) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  A.init = () => { if (c) { if (c.state === 'suspended') c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; c = new AC();
    const cp = c.createDynamicsCompressor(); cp.connect(c.destination); out = G(HU.D.muted ? 0 : .6, cp);
    chopG = G(0, out); const m = G(.35, F('lowpass', 420, .8, chopG)); noise(2).connect(m); const th = c.createOscillator(); th.type = 'triangle'; th.frequency.value = 38; th.connect(G(.5, m)); th.start();
    lfo = c.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 19; lfo.connect(G(.55, m.gain)); lfo.start(); chop = m;
    tg = G(0, out); turb = [740, 1487, 2210].map((f, i) => { const o = c.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; o.connect(G([.05, .03, .016][i], tg)); o.start(); o.f0 = f; return o; });
    wg = G(0, out); wf = F('bandpass', 500, .6, wg); noise(3).connect(wf); wing = G(0, out); win = c.createOscillator(); win.type = 'sawtooth'; win.frequency.value = 210; win.connect(F('bandpass', 900, 2, wing)); win.start(); };
  const to = (p, v, t) => p.setTargetAtTime(v, c.currentTime, t || .12);
  A.update = (o) => { if (!c) return; to(chopG.gain, o.on * (.75 + .5 * o.load), .15); to(lfo.frequency, 4 + 15.5 * o.on, .3); to(tg.gain, o.on * .55, .3); turb.forEach((t) => to(t.frequency, t.f0 * (.35 + .65 * o.on) * (1 + .03 * o.load), .3)); to(wg.gain, Math.min(.5, o.spd * .0045 + o.gust * .045), .3); to(wf.frequency, 300 + o.spd * 9 + o.gust * 30, .3); to(wing.gain, o.winch ? .12 : 0, .06); };
  A.beep = (f, d, v, ty) => { if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = ty || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(v || .12, c.currentTime + .01); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d); o.connect(g); g.connect(out); o.start(); o.stop(c.currentTime + d + .02); };
  A.radio = () => { A.beep(1250, .07, .06, 'square'); setTimeout(() => A.beep(980, .06, .05, 'square'), 80); }; A.click = () => A.beep(620, .05, .08, 'triangle'); A.good = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => A.beep(f, .7, .1), i * 120)); A.warn = () => A.beep(880, .16, .1, 'square');
  A.thud = (v) => { if (!c) return; const n = noise(.5), g = c.createGain(); g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .45); n.connect(F('lowpass', 260, 1, g)); g.connect(out); n.stop(c.currentTime + .5); };
  A.mute = () => { if (c) to(out.gain, HU.D.muted ? 0 : .6, .05); }; A.hush = (h) => { if (c && out) to(out.gain, h || HU.D.muted ? 0 : .6, .1); };
})();
