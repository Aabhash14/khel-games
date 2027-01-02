// All sound is synthesised: noise bursts, thumps and a crowd bed. Nothing starts until the first touch.
let ac = null, out, noise, crowd, muted = false;
export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const A = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!A) return; ac = new A({ latencyHint: 'interactive' }); out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.6; crowd = ac.createGain(); crowd.gain.value = 0.035; s.connect(f).connect(crowd).connect(out); s.start();
}
export function setAsleep(on) { if (ac) { if (on) ac.suspend(); else ac.resume(); } }
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.02); }
function hit(freq, dur, vol, type = 'bandpass', q = 1) { const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); }
function tone(f0, f1, dur, vol, type = 'sine') { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
const swell = (v, up, down) => { const t = ac.currentTime; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(v, t, up); crowd.gain.setTargetAtTime(0.035, t + up * 4 + 0.8, down); };
export function play(e) {
  if (!ac) return; const v = Math.min(1, (e.v || 6) / 26);
  if (e.type === 'kick') { tone(170, 60, 0.13, 0.35 + v * 0.5); hit(900 + v * 1500, 0.05, 0.2 + v * 0.4); } else if (e.type === 'touch') tone(150, 80, 0.06, 0.16); else if (e.type === 'bounce') { tone(210, 90, 0.09, 0.1 + v * 0.4); hit(500, 0.05, v * 0.3); }
  else if (e.type === 'post') { tone(690, 660, 0.5, 0.2 + v * 0.3, 'triangle'); tone(1130, 1100, 0.3, 0.12); swell(0.16, 0.1, 0.8); } else if (e.type === 'board') hit(260, 0.16, 0.2 + v * 0.5, 'lowpass'); else if (e.type === 'net') hit(2600, 0.22, 0.12 + v * 0.2);
  else if (e.type === 'save' || e.type === 'block') { tone(120, 70, 0.1, 0.4); swell(0.13, 0.12, 0.9); } else if (e.type === 'goal') { swell(0.42, 0.15, 1.6); tone(2350, 2300, 0.7, 0.1, 'square'); } else if (e.type === 'half' || e.type === 'end') { for (let i = 0; i < (e.type === 'end' ? 3 : 2); i++) setTimeout(() => tone(2350, 2300, i === 1 ? 0.6 : 0.3, 0.09, 'square'), i * 420); swell(0.3, 0.2, 1.4); } else if (e.type === 'ref') { tone(2350, 2280, 0.4, 0.1, 'square'); swell(e.card ? 0.22 : 0.12, 0.1, 0.9); } else if (e.type === 'out' || e.type === 'late') tone(2350, 2300, 0.22, 0.08, 'square'); else if (e.type === 'skill' || e.type === 'plant') hit(3200, 0.08, 0.12, 'bandpass', 9); else if (e.type === 'tackle' || e.type === 'charge') { hit(320, 0.1, 0.35, 'lowpass'); hit(3000, 0.07, 0.1, 'bandpass', 8); }
}
