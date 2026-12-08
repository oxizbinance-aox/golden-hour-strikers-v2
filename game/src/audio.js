// Synthesized WebAudio sounds — no external assets.
// Whistle (kickoff / full-time), kick thump, crowd cheer on goals,
// soft ambient crowd loop. Everything is generated; mute toggles it all.
let ctx = null;
let muted = false;
let ambient = null;

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; if (ambient) ambient.gain.value = muted ? 0 : 0.05; return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { ctx = null; }
  if (!ctx) return;
  // Ambient crowd: looped filtered noise, very low.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = muted ? 0 : 0.05;
  src.connect(filt); filt.connect(g); g.connect(ctx.destination);
  src.start();
  ambient = { gain: g };
}

export function playCue(name) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  if (name === 'whistle') {
    // Two short blasts.
    for (const [at, dur] of [[0, 0.28], [0.36, 0.5]]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2350;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(0.12, t + at + 0.03);
      g.gain.setValueAtTime(0.12, t + at + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t + at); o.stop(t + at + dur + 0.05);
    }
  } else if (name === 'kick') {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.2);
  } else if (name === 'cheer') {
    // Swelling crowd noise, 2.2s.
    const len = Math.floor(ctx.sampleRate * 2.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.7;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 900; filt.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    src.connect(filt); filt.connect(g); g.connect(ctx.destination);
    src.start(t);
  }
}
