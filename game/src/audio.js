// Lanterndeep — sounds.
// Every sound is synthesised with the Web Audio API at play time: short
// oscillators and filtered noise, no audio files, nothing fetched. The
// first user gesture creates the context (browsers require it), and M mutes.

let audioContext = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureContext() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audioContext = new Ctor();
  return audioContext;
}

// One soft tone: an oscillator that rises or falls and fades out.
function tone({ frequency = 440, endFrequency = null, duration = 0.12, type = 'sine', volume = 0.12, delay = 0 }) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const startAt = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startAt);
  if (endFrequency !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.05);
}

// A short burst of filtered noise, for footsteps and the spike sting.
function noiseBurst({ duration = 0.06, volume = 0.06, frequency = 1200, delay = 0 }) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const startAt = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(startAt);
}

export function playStep() {
  noiseBurst({ duration: 0.05, volume: 0.045, frequency: 900 });
}

export function playBump() {
  tone({ frequency: 140, endFrequency: 90, duration: 0.09, type: 'triangle', volume: 0.08 });
}

export function playEmber() {
  tone({ frequency: 880, endFrequency: 1320, duration: 0.14, type: 'sine', volume: 0.1 });
  tone({ frequency: 1320, duration: 0.1, type: 'sine', volume: 0.06, delay: 0.07 });
}

export function playKey() {
  tone({ frequency: 659, duration: 0.1, type: 'triangle', volume: 0.1 });
  tone({ frequency: 988, duration: 0.16, type: 'triangle', volume: 0.1, delay: 0.09 });
}

export function playGateOpen() {
  tone({ frequency: 262, endFrequency: 523, duration: 0.4, type: 'triangle', volume: 0.12 });
  tone({ frequency: 392, endFrequency: 784, duration: 0.4, type: 'sine', volume: 0.08, delay: 0.1 });
}

export function playGateLocked() {
  tone({ frequency: 220, duration: 0.08, type: 'square', volume: 0.05 });
  tone({ frequency: 185, duration: 0.08, type: 'square', volume: 0.05, delay: 0.1 });
}

export function playSpike() {
  tone({ frequency: 320, endFrequency: 70, duration: 0.22, type: 'sawtooth', volume: 0.1 });
  noiseBurst({ duration: 0.12, volume: 0.08, frequency: 500 });
}

export function playDepthClear() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((frequency, i) => {
    tone({ frequency, duration: 0.22, type: 'triangle', volume: 0.11, delay: i * 0.11 });
  });
}

export function playWin() {
  const notes = [523, 659, 784, 1047, 784, 1047, 1319];
  notes.forEach((frequency, i) => {
    tone({ frequency, duration: 0.28, type: 'triangle', volume: 0.11, delay: i * 0.13 });
  });
}

// Unlock the audio context from a user gesture; safe to call on any click.
export function unlockAudio() {
  ensureContext();
}
