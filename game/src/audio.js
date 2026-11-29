// Small synthesised sounds, made with the Web Audio API so the game needs no audio files. Each
// call is one short oscillator envelope; the audio context starts on the first user gesture.

const SkyAudio = (function () {
  let ctx = null;
  let master = null;

  function ensure() {
    try {
      if (!ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.16;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (err) {
      return null;
    }
  }

  function tone(freq, duration, type, volume, slideTo) {
    const audio = ensure();
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.5, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function chord(freqs, duration, type, volume) {
    freqs.forEach((f, i) => setTimeout(() => tone(f, duration, type, volume), i * 70));
  }

  function play(name) {
    switch (name) {
      case 'break':
        tone(180 + Math.random() * 50, 0.12, 'square', 0.3, 90);
        break;
      case 'place':
        tone(150, 0.08, 'triangle', 0.35, 210);
        break;
      case 'push':
        tone(220, 0.16, 'sine', 0.3, 110);
        break;
      case 'hurt':
        tone(160, 0.22, 'sawtooth', 0.28, 60);
        break;
      case 'shard':
        chord([660, 880, 1180], 0.5, 'sine', 0.25);
        break;
      case 'craft':
        chord([520, 700], 0.3, 'triangle', 0.3);
        break;
      case 'win':
        chord([523, 659, 784, 1047], 0.9, 'sine', 0.3);
        break;
      default:
        break;
    }
  }

  return { play, ensure };
})();
