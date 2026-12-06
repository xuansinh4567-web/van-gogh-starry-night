// Generative ambient music — a slow, dreamy piano-pad drifting under the stars.
// Everything is synthesised live with the Web Audio API (no audio files, no licensing).
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const CHORDS = [
  [43, 55, 59, 62, 66],      // Gmaj7
  [38, 54, 57, 61, 64],      // Dmaj7(9)
  [40, 55, 59, 62, 66],      // Em9
  [36, 52, 55, 59, 62, 66],  // Cmaj7(#11)
];
const MELODY = [74, 76, 78, 79, 81, 83, 86, 88]; // D major pentatonic-ish, upper register

function impulse(ctx, seconds, decay) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export function initMusic(button) {
  let ctx, master, bus, playing = false, timer = null, step = 0, nextTime = 0;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 6, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.7;
    const dry = ctx.createGain(); dry.gain.value = 0.55;
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    bus = ctx.createGain();
    bus.connect(dry).connect(comp);
    bus.connect(verb).connect(wet).connect(comp);
    bus.connect(delay); delay.connect(fb).connect(delay); delay.connect(verb);
    comp.connect(master).connect(ctx.destination);
  }

  function pad(chord, t, dur) {
    chord.forEach((m, k) => {
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700 + k * 120; f.Q.value = 0.4;
      const amp = (k === 0 ? 0.05 : 0.026);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 2.8);
      g.gain.setValueAtTime(amp, t + dur - 1);
      g.gain.linearRampToValueAtTime(0, t + dur + 3);
      g.connect(bus); f.connect(g);
      ['triangle', 'sine'].forEach((type, j) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = mtof(m); o.detune.value = j ? 6 : -6;
        o.connect(f); o.start(t); o.stop(t + dur + 3.2);
      });
    });
  }

  function bell(m, t, vel) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = mtof(m);
    o2.type = 'sine'; o2.frequency.value = mtof(m) * 2.001;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    o.connect(g); o2.connect(g2).connect(g); g.connect(bus);
    o.start(t); o2.start(t); o.stop(t + 3.3); o2.stop(t + 3.3);
  }

  function schedule() {
    const BAR = 8;
    while (nextTime < ctx.currentTime + 1.5) {
      const chord = CHORDS[step % CHORDS.length];
      pad(chord, nextTime, BAR);
      const notes = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < notes; i++) {
        const m = MELODY[Math.floor(Math.random() * MELODY.length)];
        bell(m, nextTime + 0.6 + Math.random() * (BAR - 1.5), 0.03 + Math.random() * 0.035);
      }
      nextTime += BAR; step++;
    }
    timer = setTimeout(schedule, 400);
  }

  function play() {
    if (!ctx) setup();
    ctx.resume();
    nextTime = Math.max(nextTime, ctx.currentTime + 0.1);
    if (!timer) schedule();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 2.5);
    playing = true;
  }
  function stop() {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
    clearTimeout(timer); timer = null;
    setTimeout(() => !playing && ctx.suspend(), 1400);
    playing = false;
  }

  button.addEventListener('click', () => {
    playing ? stop() : play();
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? 'Pause ambient music' : 'Play ambient music');
  });
}
