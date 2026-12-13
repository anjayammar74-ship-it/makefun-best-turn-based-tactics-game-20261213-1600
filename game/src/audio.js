// Tiny synthesized sound effects (WebAudio, no assets). The context is created
// on the first user gesture; M mutes. Every sound is a few oscillators shaped
// by an envelope — a sword swish, a bowstring, a bell toll for the fallen.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t = ac.currentTime;
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => noise(0.12, 0.04, 900),
  swing: () => noise(0.16, 0.09, 2400),
  shoot: () => { tone(900, 0.14, 'sawtooth', 0.03, 300); noise(0.1, 0.05, 3200); },
  hit: () => { tone(160, 0.16, 'square', 0.07, 70); noise(0.12, 0.07, 700); },
  crit: () => { tone(220, 0.25, 'square', 0.09, 55); tone(1180, 0.18, 'triangle', 0.06); },
  miss: () => noise(0.14, 0.05, 1800),
  heal: () => { tone(523, 0.18, 'sine', 0.06); setTimeout(() => tone(784, 0.22, 'sine', 0.06), 90); },
  nova: () => { noise(0.5, 0.14, 400); tone(90, 0.5, 'sine', 0.12, 40); },
  guard: () => tone(330, 0.2, 'triangle', 0.07, 262),
  death: () => { tone(196, 0.7, 'sine', 0.09, 98); tone(392, 0.5, 'sine', 0.04, 196); },
  levelup: () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.07), i * 110)),
  turn: () => tone(440, 0.12, 'triangle', 0.05),
  victory: () => [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.08), i * 160)),
  defeat: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'sine', 0.08), i * 220)),
};
