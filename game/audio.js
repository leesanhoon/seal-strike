// Tiny WebAudio synth. window.Sfx
(function () {
  let ac = null, master = null, muted = false, noiseBuf = null;
  function ensure() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone(freq, dur, type, peak, slideTo) {
    if (muted || !ensure()) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env(g, t, 0.01, peak || 0.3, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, f0, f1, peak, q) {
    if (muted || !ensure()) return;
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.02, peak || 0.4, dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33];
  window.Sfx = {
    unlock() { ensure(); if (ac && ac.state === 'suspended') ac.resume(); },
    toggle() { muted = !muted; return muted; },
    get muted() { return muted; },
    seal(i) { const f = 330 * Math.pow(2, PENTA[i % PENTA.length] / 12); tone(f, 0.18, 'triangle', 0.25); tone(f * 2, 0.12, 'sine', 0.08); },
    cast() { noise(0.5, 400, 3000, 0.35, 0.8); tone(220, 0.4, 'sawtooth', 0.08, 880); },
    fire() { noise(0.8, 1200, 200, 0.5, 0.6); },
    boom() { noise(0.9, 600, 60, 0.7, 0.5); tone(90, 0.6, 'sine', 0.5, 35); },
    water() { noise(1.0, 300, 1800, 0.4, 2); tone(160, 0.8, 'sine', 0.15, 320); },
    zap() { for (let i = 0; i < 3; i++) setTimeout(() => noise(0.15, 5000, 1500, 0.4, 3), i * 60); tone(1200, 0.25, 'square', 0.06, 200); },
    wind() { noise(0.7, 800, 4000, 0.35, 4); },
    shield() { tone(523, 0.6, 'sine', 0.2); tone(784, 0.8, 'sine', 0.15); tone(1046, 1.0, 'sine', 0.1); },
    ult() { noise(2.2, 200, 1500, 0.6, 0.4); tone(110, 2, 'sawtooth', 0.15, 55); },
    hit() { noise(0.12, 1500, 500, 0.25, 1); },
    hurt() { tone(160, 0.3, 'square', 0.18, 70); noise(0.2, 800, 200, 0.3, 1); },
    die() { tone(500, 0.3, 'triangle', 0.15, 120); },
    gong() { tone(196, 1.6, 'sine', 0.35); tone(294, 1.4, 'sine', 0.15); noise(0.4, 2000, 500, 0.1, 2); },
    fail() { tone(240, 0.25, 'triangle', 0.15, 160); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.25), i * 160)); },
  };
})();
