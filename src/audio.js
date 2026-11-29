// The background song. It starts when the doors are opened (browsers only allow sound after a
// tap), fades in gently, loops, pauses while the invitation is in the background, and can be
// muted with the small button in the corner. If the file is missing, the invitation stays silent.
export const SONG = '/audio/phulla-naam-sajanaa.mp3';
const VOLUME = 0.55;

export class Music {
  constructor(button) {
    this.btn = button;
    this.muted = false;
    this.started = false;
    this.el = new Audio();
    this.el.src = SONG;
    this.el.loop = true;
    this.el.preload = 'auto';
    this.el.volume = 0;
    this.ok = true;
    this.el.addEventListener('error', () => { this.ok = false; this.btn?.classList.remove('on'); });
    this.btn?.addEventListener('click', () => this.toggle());
    document.addEventListener('visibilitychange', () => {
      if (!this.started || this.muted) return;
      if (document.hidden) this.el.pause(); else this.play();
    });
  }

  /** Call from the tap that opens the doors. */
  start() {
    if (this.started || !this.ok) return;
    this.started = true;
    this.play();
    this.btn?.classList.add('on');
  }

  play() {
    const p = this.el.play();
    if (p) p.catch(() => {});
    this.fade(VOLUME, 2.4);
  }

  toggle() {
    this.muted = !this.muted;
    this.btn?.classList.toggle('muted', this.muted);
    this.btn?.setAttribute('aria-pressed', String(this.muted));
    this.btn?.setAttribute('aria-label', this.muted ? 'Play music' : 'Mute music');
    if (this.muted) this.fade(0, 0.5, () => this.el.pause());
    else this.play();
  }

  fade(to, secs, done) {
    cancelAnimationFrame(this.raf);
    const from = this.el.volume, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / (secs * 1000));
      this.el.volume = from + (to - from) * k * k * (3 - 2 * k);
      if (k < 1) this.raf = requestAnimationFrame(step); else done?.();
    };
    this.raf = requestAnimationFrame(step);
  }
}
