// Ring Road Race sounds, all synthesised: engine, tyres, nitro, bumps, horn, start beeps.
(function () {
  const RR = window.RR; let ctx = null, master, eng, skid, wind, nit, nb;
  const A = RR.A = { on: true };
  const noiseBuf = () => { if (nb) return nb; nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return nb; };
  const loop = (type, f, Q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = Q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(master); s.start(); return { f: fl, g }; };
  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = A.on ? 0.5 : 0; const cp = ctx.createDynamicsCompressor(); master.connect(cp); cp.connect(ctx.destination);
    const g = ctx.createGain(); g.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5; lp.connect(g); g.connect(master);
    const os = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 1.503, 0.18]].map(([t, m, v]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = t; og.gain.value = v; o.connect(og); og.connect(lp); o.start(); return { o, m }; });
    eng = { g, lp, os }; skid = loop('bandpass', 1500, 3); wind = loop('lowpass', 500, 0.5); nit = loop('bandpass', 2600, 0.7);
  };
  A.setOn = (on) => { A.on = on; if (master) master.gain.value = on ? 0.5 : 0; };
  A.drive = function (run, v, thr, slip, rough, boost, id) {
    if (!ctx) return; A.kind = id || A.kind; const ev = id === 'tempo', ped = id === 'rickshaw', mx = id === 'bike'; const t = ctx.currentTime, gear = Math.min(5, 1 + Math.floor(v / 11)), rpm = v < 1 ? 0.15 : Math.min(1.15, 0.35 + 0.65 * ((v - (gear - 1) * 11) / 11)), f = ev ? 90 + v * 9 : mx ? 46 + rpm * 118 : 30 + rpm * 62; // the dirt bike's single revs higher
    eng.os.forEach(({ o, m }) => o.frequency.setTargetAtTime(f * m, t, 0.05)); eng.lp.frequency.setTargetAtTime(300 + rpm * (mx ? 2300 : 1300) + thr * 900, t, 0.06);
    eng.g.gain.setTargetAtTime(run && !ped ? (ev ? 0.06 : 0.17) + thr * 0.09 : 0, t, 0.08);
    // rickshaw: chain and freewheel ticking faster with speed
    if (ped && run && v > 0.5 && t > (A.next || 0)) { A.next = t + Math.max(0.045, 0.5 / v); tone('square', 2300 + Math.random() * 500, 0.035, 0.018); }
    skid.f.frequency.setTargetAtTime(rough ? 500 : 1500, t, 0.1); skid.g.gain.setTargetAtTime(run ? Math.min(0.28, slip * 0.5) + (rough ? Math.min(0.2, v * 0.006) : 0) : 0, t, 0.06);
    wind.g.gain.setTargetAtTime(run ? Math.min(0.3, v * v * 0.000035) : 0, t, 0.2); nit.g.gain.setTargetAtTime(run && boost ? 0.22 : 0, t, 0.08);
  };
  A.idle = () => A.drive(false, 0, 0, 0, 0, 0); // engine, tyres, wind and nitro fade out
  const tone = (type, f, v, d, when = 0, f2) => { if (!ctx) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02); };
  A.beep = (go) => tone('square', go ? 880 : 440, 0.16, go ? 0.6 : 0.2);
  A.hit = function (p) { if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); f.type = 'lowpass'; f.frequency.value = 700 + p * 900; g.gain.setValueAtTime(Math.min(0.9, 0.2 + p), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random(), 0.3); tone('sine', 90, 0.4 * Math.min(1, p + 0.2), 0.16, 0, 40); };
  A.horn = () => { if (A.kind === 'rickshaw') for (let k = 0; k < 6; k++) { tone('sine', 2100, 0.14, 0.22, k * 0.07); tone('sine', 3150, 0.06, 0.16, k * 0.07); } else if (A.kind === 'bus') [349, 440, 523, 440].forEach((f, k) => { tone('sawtooth', f, 0.13, 0.2, k * 0.16); tone('sawtooth', f * 1.25, 0.08, 0.2, k * 0.16); }); else { tone('square', 480, 0.1, 0.16); tone('square', 480, 0.1, 0.2, 0.2); } };
  A.moo = () => { tone('sawtooth', 150, 0.2, 0.9, 0, 105); tone('triangle', 300, 0.14, 0.9, 0, 215); };
  A.chime = () => [660, 880, 1320].forEach((f, k) => tone('triangle', f, 0.16, 0.3, k * 0.08));
  A.win = () => [523, 659, 784, 1046, 784, 1046].forEach((f, k) => tone('triangle', f, 0.2, 0.35, k * 0.13));
  A.click = () => tone('square', 1500, 0.05, 0.04);
})();
