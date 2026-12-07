// Ambient background soundtrack with smooth fade-in / fade-out and seamless looping.
const TRACK_URL = '/audio/ambient.mp3';
const TARGET_VOL = 0.72;

export function initMusic(button) {
  let audio = null;
  let playing = false;
  let fadeRaf = 0;

  function ensureAudio() {
    if (!audio) {
      audio = new Audio(TRACK_URL);
      audio.loop = true;
      audio.preload = 'none';
      audio.volume = 0;
    }
    return audio;
  }

  function fadeTo(target, durationMs, onDone) {
    cancelAnimationFrame(fadeRaf);
    if (!audio) return;
    const from = audio.volume;
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / durationMs);
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * ease));
      if (k < 1) fadeRaf = requestAnimationFrame(step);
      else onDone?.();
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function setUI(state) {
    playing = state;
    button.setAttribute('aria-pressed', String(state));
    button.setAttribute('aria-label', state ? 'Pause ambient music' : 'Play ambient music');
  }

  function play() {
    const a = ensureAudio();
    setUI(true);
    const p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (playing) fadeTo(TARGET_VOL, 1200);
      }).catch(() => {
        setUI(false);
      });
    } else {
      fadeTo(TARGET_VOL, 1200);
    }
  }

  function stop() {
    setUI(false);
    if (!audio) return;
    fadeTo(0, 800, () => {
      if (!playing && audio) audio.pause();
    });
  }

  button.addEventListener('click', () => {
    playing ? stop() : play();
  });
}
