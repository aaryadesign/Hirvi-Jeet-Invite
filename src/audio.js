// A brass temple bell, synthesised from its inharmonic partials. No audio files needed.
export class Sound {
  unlock() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  bell() {
    this.unlock();
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime + 0.02;
    const out = c.createGain();
    out.gain.value = 0.28;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    out.connect(lp).connect(c.destination);
    // strikes follow the swing of the bell
    [[0, 1], [0.7, 0.55], [1.4, 0.3]].forEach(([delay, vel]) => {
      [[1, 0.5, 6], [2.01, 0.28, 4.5], [2.74, 0.2, 3.2], [3.6, 0.1, 2.4], [5.33, 0.07, 1.6], [8.1, 0.03, 0.9]].forEach(([ratio, amp, decay]) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.value = 392 * ratio;
        o.detune.value = (Math.random() - 0.5) * 6;
        g.gain.setValueAtTime(0, now + delay);
        g.gain.linearRampToValueAtTime(amp * vel, now + delay + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + decay);
        o.connect(g).connect(out);
        o.start(now + delay);
        o.stop(now + delay + decay + 0.05);
      });
    });
  }
}
