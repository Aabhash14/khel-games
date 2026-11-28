// Bus Yatra sounds, all synthesised with WebAudio: diesel engine, musical horn, door hiss, coins, bumps.
(function () {
  const BY = window.BY = window.BY || {};
  let ctx = null, master = null, eng = null, hornNodes = null;
  const A = BY.A = { on: true };
  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = A.on ? 0.6 : 0; master.connect(ctx.destination);
    // engine: two detuned sawtooths through a lowpass + a pulsing amplitude for diesel knock
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 2;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square';
    o1.frequency.value = 38; o2.frequency.value = 19.3;
    const o2g = ctx.createGain(); o2g.gain.value = 0.4;
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 12; lfoG.gain.value = 0.25; lfo.connect(lfoG);
    const am = ctx.createGain(); am.gain.value = 0.75; lfoG.connect(am.gain);
    o1.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(am); am.connect(g); g.connect(master);
    o1.start(); o2.start(); lfo.start();
    eng = { g, lp, o1, o2, lfo };
  };
  A.setOn = function (on) { A.on = on; if (master) master.gain.value = on ? 0.6 : 0; };
  A.engine = function (rpm, v, running) {
    if (!eng) return;
    const t = ctx.currentTime, f = 34 + rpm * 70;
    eng.o1.frequency.setTargetAtTime(f, t, 0.1); eng.o2.frequency.setTargetAtTime(f * 0.505, t, 0.1);
    eng.lfo.frequency.setTargetAtTime(f / 3, t, 0.1);
    eng.lp.frequency.setTargetAtTime(260 + rpm * 900, t, 0.1);
    eng.g.gain.setTargetAtTime(running ? 0.12 + rpm * 0.14 : 0, t, 0.15);
  };
  // classic two-tone musical bus horn
  A.horn = function (on) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (on && !hornNodes) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.connect(master);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(g);
      const os = [349, 440, 523].map((f, k) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); return o; });
      // little melody: rises through the triad while held
      os[0].frequency.setValueAtTime(349, t); os[0].frequency.setValueAtTime(392, t + 0.25); os[0].frequency.setValueAtTime(440, t + 0.5);
      hornNodes = { g, os };
    } else if (!on && hornNodes) {
      const h = hornNodes; hornNodes = null;
      h.g.gain.setTargetAtTime(0, t, 0.04); h.os.forEach((o) => o.stop(t + 0.3));
    }
  };
  A.honk = function (vol) { // distant traffic honk
    if (!ctx) return; const t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 * vol * 3, t + 0.02); g.gain.setTargetAtTime(0, t + 0.35, 0.05); g.connect(master);
    [415, 523].forEach((f) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.6); });
  };
  function noise(dur) {
    const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b; return s;
  }
  A.hiss = function () {
    if (!ctx) return; const t = ctx.currentTime;
    const s = noise(0.8), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  };
  A.bump = function () {
    if (!ctx) return; const t = ctx.currentTime;
    const s = noise(0.3), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  };
  A.coin = function () {
    if (!ctx) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(1320, t); o.frequency.setValueAtTime(1760, t + 0.06);
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  };
  A.tick = function () {
    if (!ctx) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 1800;
    g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.05);
  };
})();
