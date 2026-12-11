// Tiny synthesized sound effects: no audio files to load.
let ctx = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, duration, { type = "triangle", gain = 0.07, slideTo, delay = 0 } = {}) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export const sfx = {
  /** Call from a user gesture so browsers allow audio later. */
  unlock: () => audio(),
  eat: () => {
    tone(523, 0.07);
    tone(784, 0.09, { delay: 0.05 });
  },
  bonusAppears: () => tone(1175, 0.12, { type: "sine", gain: 0.05 }),
  bonus: () => [659, 880, 1047, 1319].forEach((f, i) => tone(f, 0.09, { delay: i * 0.05 })),
  die: () => tone(330, 0.45, { type: "sawtooth", gain: 0.05, slideTo: 70 }),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.14, { delay: i * 0.09 })),
};
