// Tiny synthesized sound effects, made with the Web Audio API and nothing else: no sound
// files, no network. Everything is guarded, so a browser with no audio still plays the game.

export function createSound() {
  let context = null;
  let muted = false;

  function audio() {
    if (muted) return null;
    try {
      if (context === null) context = new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') void context.resume();
      return context;
    } catch {
      return null;
    }
  }

  /** One oscillator note: a frequency sweep over `seconds`, at `volume`. */
  function note(type, from, to, seconds, volume, delay = 0) {
    const ctx = audio();
    if (ctx === null) return;
    try {
      const start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.02);
    } catch {
      // A note that cannot play is a note skipped, never a broken game.
    }
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A quick hop chirp. */
    jump() {
      note('square', 300, 620, 0.12, 0.08);
    },
    /** A bright corn ding. */
    corn() {
      note('sine', 880, 1320, 0.09, 0.12);
    },
    /** A low thud for a hit. */
    hit() {
      note('sawtooth', 170, 55, 0.22, 0.16);
    },
    /** Two rising notes when the farm changes under the turkey's feet. */
    stage() {
      note('triangle', 523, 523, 0.1, 0.1);
      note('triangle', 784, 784, 0.14, 0.1, 0.1);
    },
    /** A little fanfare for getting away. */
    escape() {
      [523, 659, 784, 1047].forEach((frequency, index) => note('triangle', frequency, frequency, 0.16, 0.12, index * 0.11));
    },
    /** Three falling notes for being caught. */
    caught() {
      [392, 330, 262].forEach((frequency, index) => note('sawtooth', frequency, frequency * 0.94, 0.22, 0.1, index * 0.16));
    },
  };
}
