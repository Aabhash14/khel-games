// Hawai Jahaj: every sound is synthesised (no audio files). Turboprop drone tied to throttle,
// wind tied to airspeed, gear clunk, stall horn, touchdown chirp, crash rumble, UI clicks.
(function () {
  const HJ = window.HJ;
  let ctx = null, master = null, muted = HJ.D.muted;
  let eng = null, wind = null, stallOn = false, nextHorn = 0;
  function noise(sec) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3; }
    return b;
  }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
    // engine: two detuned saws + a buzzy square for the prop beat, through a low-pass
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o3.type = 'square';
    const g3 = ctx.createGain(); g3.gain.value = 0.25;
    o1.connect(f); o2.connect(f); o3.connect(g3); g3.connect(f); f.connect(g); g.connect(master);
    o1.start(); o2.start(); o3.start();
    eng = { o1, o2, o3, f, g };
    const ws = ctx.createBufferSource(); ws.buffer = noise(3); ws.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 600; wf.Q.value = 0.5;
    const wg = ctx.createGain(); wg.gain.value = 0;
    ws.connect(wf); wf.connect(wg); wg.connect(master); ws.start();
    wind = { wf, wg };
  }
  function blip(freq, dur, type, vol, slide) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function burst(dur, freq, vol, type) {
    if (!ctx || muted) return;
    const s = ctx.createBufferSource(); s.buffer = noise(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  HJ.audio = {
    init,
    click: () => blip(880, 0.06, 'triangle', 0.12),
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    update(on, thr, spd, stall) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const base = 55 + thr * 45 + spd * 0.02;
      eng.o1.frequency.setTargetAtTime(base, t, 0.3); eng.o2.frequency.setTargetAtTime(base * 1.007 + 0.6, t, 0.3);
      eng.o3.frequency.setTargetAtTime(base * 0.5, t, 0.3);
      eng.f.frequency.setTargetAtTime(300 + thr * 900, t, 0.3);
      eng.g.gain.setTargetAtTime(on ? 0.05 + thr * 0.11 : 0, t, 0.25);
      wind.wf.frequency.setTargetAtTime(300 + spd * 2.5, t, 0.4);
      wind.wg.gain.setTargetAtTime(on ? Math.min(0.35, spd / 1500) : 0, t, 0.4);
      if (on && stall && t > nextHorn) { blip(620, 0.22, 'square', 0.08); nextHorn = t + 0.45; }
      stallOn = stall;
    },
    gear: () => { burst(0.25, 300, 0.5); setTimeout(() => burst(0.15, 180, 0.6), 400); },
    flaps: () => blip(240, 0.4, 'sawtooth', 0.05, 180),
    touch: (hard) => { burst(0.35, 1800, hard ? 0.6 : 0.3, 'bandpass'); burst(0.2, 120, hard ? 0.9 : 0.4); },
    crash: () => { burst(1.6, 160, 1); burst(0.8, 900, 0.5); },
    ding: () => { blip(988, 0.5, 'sine', 0.15); setTimeout(() => blip(1319, 0.7, 'sine', 0.13), 120); },
    chime: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.6, 'triangle', 0.12), i * 110)),
    warn: () => blip(440, 0.18, 'square', 0.06)
  };
  void stallOn;
})();
