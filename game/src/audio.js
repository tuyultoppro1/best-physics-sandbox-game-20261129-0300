// audio.js — all sound is synthesized with WebAudio, no audio files at all.
// The context is created on the first user gesture; shot mode never calls it.

let ctx = null;
let enabled = true;
let master = null;

export function setSoundEnabled(value) {
  enabled = value;
}

export function isSoundEnabled() {
  return enabled;
}

function audioContext() {
  if (ctx) return ctx;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  ctx = new AudioContextClass();
  master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);
  return ctx;
}

export function unlockAudio() {
  const ac = audioContext();
  if (ac && ac.state === 'suspended') ac.resume();
}

/** Short filtered noise burst + low thump, scaled by impact speed. */
export function playThud(speed) {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac || ac.state !== 'running') return;
  const volume = Math.min(0.5, speed / 900);
  const now = ac.currentTime;
  const noise = ac.createBufferSource();
  const buffer = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  noise.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  noise.start(now);
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);
  const og = ac.createGain();
  og.gain.setValueAtTime(volume * 0.8, now);
  og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(og);
  og.connect(master);
  osc.start(now);
  osc.stop(now + 0.13);
}

/** UI click / wood knock when a part is placed. */
export function playPlace() {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + 0.07);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.09);
}

/** A short pluck when a rope is tied. */
export function playTie() {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime;
  for (const [offset, freq] of [[0, 520], [0.07, 780]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.18, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.13);
  }
}

/** Little rising jingle when a level is cleared. */
export function playWin() {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime;
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => {
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.22, now + i * 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now + i * 0.11);
    osc.stop(now + i * 0.11 + 0.26);
  });
}
