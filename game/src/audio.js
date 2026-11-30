// Tiny synthesised sounds: no audio files, everything is an oscillator or a burst of filtered
// noise through the Web Audio API. The context is created on the first user gesture, so the
// title screen stays silent until the player starts; a muted flag survives the session.
export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, slideTo, delay) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.9, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, filterFreq, delay) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.8, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    chop() { noise(0.09, 900); tone(150, 0.08, 'square', 90); },
    rock() { noise(0.07, 2400); tone(220, 0.06, 'square', 140); },
    pickup() { tone(660, 0.09, 'sine', 880); },
    build() { tone(392, 0.1, 'triangle'); tone(523, 0.14, 'triangle', undefined, 0.09); },
    eat() { tone(520, 0.08, 'sine', 700); tone(760, 0.1, 'sine', 980, 0.08); },
    hurt() { tone(160, 0.25, 'sawtooth', 60); noise(0.12, 500); },
    wolfDie() { tone(220, 0.3, 'sawtooth', 50); },
    trap() { noise(0.15, 1800); tone(300, 0.12, 'square', 90); },
    night() { tone(98, 0.7, 'sine', 65); tone(147, 0.7, 'sine', 98, 0.15); },
    dawn() { tone(523, 0.18, 'sine'); tone(659, 0.18, 'sine', undefined, 0.12); tone(784, 0.26, 'sine', undefined, 0.24); },
    click() { tone(440, 0.05, 'sine'); },
  };
}
