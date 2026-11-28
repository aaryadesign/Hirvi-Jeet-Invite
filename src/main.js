import gsap from 'gsap';
import Lenis from 'lenis';
import { Hero } from './hero.js';
import { Sound } from './audio.js';
import { loadBannerArt, composeBanner, CONTENT } from './banner.js';

const $ = (s) => document.querySelector(s);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const sound = new Sound();
const hero = new Hero($('#scene'));
const debug = location.search.includes('debug');
if (debug) window.__hero = hero;

// text starts hidden; it arrives once the doors are open
gsap.set(['.shubh', '.names .and', '.when', '.where'], { opacity: 0 });
gsap.set(['.names .name', '.inv-name', '.ev-name', '.vn-name'], { '--wipe': '100%' });
gsap.set('.inv-parents', { opacity: 0 });

// Script capitals throw their swashes far to one side, so centring the letter boxes leaves the
// words visibly off-centre. Measure the actual ink of each line and shift it so the ink is centred.
const ruler = document.createElement('canvas').getContext('2d');
function centreInk() {
  document.querySelectorAll('.names .name, .names .and, .inv-name, .ev-name, .vn-name').forEach((el) => {
    const cs = getComputedStyle(el);
    ruler.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = ruler.measureText(el.textContent.trim());
    const inkCentre = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
    el.style.setProperty('--ink', `${(m.width / 2 - inkCentre).toFixed(1)}px`);
  });
}
// tell the scene where the words are, so the haveli is always laid out below them
function measureText() {
  const top = $('.shubh').getBoundingClientRect().top;
  const bottom = $('.where').getBoundingClientRect().bottom; // last line of text
  hero.setTextBox(top / innerHeight, bottom / innerHeight);
}
// fit the invitation inside the marble arch's opening, above the diyas, and put the mist behind it
function layoutInvite() {
  const a = hero.archInfo;
  if (!a) return;
  const inv = $('#invite');
  inv.style.setProperty('--inv-w', `${Math.min(a.width * innerWidth * 0.9, 520)}px`);
  inv.style.setProperty('--inv-top', `${(a.top + 0.04) * innerHeight}px`);
  inv.style.setProperty('--inv-bottom', `${(a.ledge + 0.03) * innerHeight}px`);
  const top = $('.inv-lead').getBoundingClientRect().top;
  const bottom = $('.inv-close').getBoundingClientRect().bottom;
  hero.setInviteBox(top / innerHeight, bottom / innerHeight);
  // the celebrations' words sit in the upper part, always above the tallest vignette
  if (hero.eventInfo) $('#events').style.setProperty('--ev-bottom', `${(1 - hero.eventInfo.top + 0.035) * innerHeight}px`);
  const ev = document.querySelector('.ev');
  if (ev) hero.setEventBox(ev.querySelector('.ev-day').getBoundingClientRect().top / innerHeight, ev.querySelector('.ev-dress').getBoundingClientRect().bottom / innerHeight);
}
addEventListener('resize', () => {
  VW = innerWidth; VH = innerHeight;
  layoutBanner();
  centreInk();
  measureText();
  requestAnimationFrame(layoutInvite); // after the scene has laid itself out for the new size
});

// ---------------------------------------------------------------- scrolling
// Lenis gives the wheel a soft, weighted feel; the scene eases on top of that, so touch is calm too.
const lenis = new Lenis({ lerp: 0.08, wheelMultiplier: 0.8 });
lenis.stop();
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
// Scroll is measured in screen heights: the walk to the courtyard takes ~1.9 screens, the courtyard
// rests a while, then each celebration takes 1.25 screens (see #track's height in the CSS).
const COURT_AT = 0.05, COURT_LEN = 1.85, EVENTS_AT = 2.7, EVENT_LEN = 1.25, VENUE_AT = 10.75, VENUE_LEN = 1.5;
// then night falls on the palace, and the closing banner is lowered and unrolls with the scroll
const DUSK_AT = 12.6, DUSK_LEN = 1.0, BANNER_AT = 13.25, BANNER_DROP = 0.55, BANNER_REST = 0.2, END_REST = 0.35;
let VW = innerWidth, VH = innerHeight; // the screen size the scroll is measured in
function follow(y) {
  const v = y / VH;
  hero.setTravel((v - COURT_AT) / COURT_LEN);
  hero.setWalk((v - EVENTS_AT) / EVENT_LEN);
  hero.setVenue((v - VENUE_AT) / VENUE_LEN);
  hero.setDusk((v - DUSK_AT) / DUSK_LEN);
}
lenis.on('scroll', () => follow(lenis.scroll));

// The invitation writes itself in once we arrive in the courtyard, the same way the names did.
const invite = gsap.timeline({ paused: true })
  .to('.inv-lead', { opacity: 1, y: 0, duration: 1.1, ease: 'power2.out', startAt: { y: 8 } }, 0)
  .set('.inv-person', { opacity: 1 }, 0.4)
  .to('.inv-person:nth-of-type(1) .inv-name', { '--wipe': '0%', duration: 1.5, ease: 'power1.inOut' }, 0.4)
  .to('.inv-person:nth-of-type(1) .inv-parents', { opacity: 1, duration: 1.1 }, 1.2)
  .to('.inv-and', { opacity: 1, duration: 0.8 }, 1.7)
  .to('.inv-person:nth-of-type(2) .inv-name', { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 2.0)
  .to('.inv-person:nth-of-type(2) .inv-parents', { opacity: 1, duration: 1.1 }, 2.7)
  .to('.inv-close', { opacity: 1, y: 0, duration: 1.2, ease: 'power2.out', startAt: { y: 6 } }, 3.2);
let inviteShown = false;
let cue = 0; // the scroll cue fades in after the hero's text is written

// ---- the celebrations: each one's words write themselves in when we stop in front of it
const evTimelines = [...document.querySelectorAll('.ev')].map((el) => gsap.timeline({ paused: true })
  .set(el, { visibility: 'visible' })
  .to(el.querySelector('.ev-day'), { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', startAt: { y: 8 } }, 0)
  .to(el.querySelector('.ev-name'), { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 0.25)
  .to(el.querySelectorAll('.ev-theme, .ev-dress'), { opacity: 1, y: 0, duration: 1, stagger: 0.15, ease: 'power2.out', startAt: { y: 6 } }, 1.0));
let evShown = -1;

// ---- the venue: its words arrive in the sky once the palace has settled in
const venueTl = gsap.timeline({ paused: true })
  .set('#venue', { visibility: 'visible' })
  .to('.vn-lead', { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', startAt: { y: 8 } }, 0)
  .to('.vn-name', { '--wipe': '0%', duration: 1.4, ease: 'power1.inOut' }, 0.25)
  .to(['.vn-addr', '.vn-cta'], { opacity: 1, y: 0, duration: 1, stagger: 0.2, ease: 'power2.out', startAt: { y: 6 } }, 1.1);
let venueShown = false;


// DOM text follows the camera (hero.travel is already eased), not the raw scroll
gsap.ticker.add(() => {
  const e = hero.travel;
  // which celebration we are standing in front of (the camera settles at whole numbers)
  const w = hero.walk;
  const here = Math.abs(w - Math.round(w)) < 0.12 && Math.round(w) >= 1 && hero.venue < 0.08 ? Math.round(w) - 1 : -1;
  if (here !== evShown) {
    if (evShown >= 0) evTimelines[evShown].timeScale(2.6).reverse();
    if (here >= 0) evTimelines[here].timeScale(1).play();
    evShown = here;
  }
  const heroText = 1 - smooth(0.0, 0.16, e);
  const hero$ = $('#hero');
  hero$.style.opacity = heroText;
  hero$.style.transform = `translateY(${(-24 * (1 - heroText)).toFixed(1)}px)`;
  hero$.style.visibility = heroText > 0 ? 'visible' : 'hidden';
  $('.scroll-cue').style.opacity = cue * (1 - smooth(0, 0.05, e));
  const atVenue = hero.venue > 0.92 && hero.dusk < 0.06;
  if (!venueShown && atVenue) { venueShown = true; venueTl.timeScale(1).play(); }
  else if (venueShown && (hero.venue < 0.8 || hero.dusk > 0.1)) { venueShown = false; venueTl.timeScale(2.6).reverse(); }
  tickBanner();
  const inCourt = e > 0.95 && w < 0.12;
  if (!inviteShown && inCourt) { inviteShown = true; invite.timeScale(1).play(); }
  else if (inviteShown && (e < 0.8 || w > 0.15)) { inviteShown = false; invite.timeScale(2.4).reverse(); }
});

// ---------------------------------------------------------------- boot
async function boot() {
  const fonts = ['80px "Parisienne"', '20px "Yatra One"', '500 16px "Cormorant Garamond"', '600 16px "Cormorant Garamond"', 'italic 500 19px "Cormorant Garamond"', 'italic 600 36px "Cormorant Garamond"'];
  await Promise.all([
    hero.load(),
    Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]),
  ]);
  centreInk();
  measureText();
  hero.init();
  layoutInvite();
  layoutBanner();
  $('#loader').classList.add('done');
  gsap.from('.gate-shri', { opacity: 0, y: -6, duration: 1.6, delay: 0.5 });
  gsap.from('.gate-hint', { opacity: 0, duration: 1.4, delay: 1.1 });
  if (location.search.includes('open')) { $('#gate').classList.add('gone'); hero.skipIntro(); reveal(0); }
}
boot();

let opened = false;
$('#open-btn').addEventListener('click', () => {
  if (opened || !hero.renderer) return;
  opened = true;
  sound.unlock();
  sound.bell();
  hero.requestTilt();
  // the captions fade, then the doors slide apart onto a close view of the haveli
  $('#gate').classList.add('opening');
  gsap.to(['.gate-shri', '.gate-hint'], { opacity: 0, duration: 0.5 });
  gsap.timeline({ delay: 0.25, onComplete: () => $('#gate').classList.add('gone') })
    .to('.door.l', { xPercent: -102, duration: 2.6, ease: 'power2.inOut' }, 0)
    .to('.door.r', { xPercent: 102, duration: 2.6, ease: 'power2.inOut' }, 0);
  hero.open();
  reveal(5.6);
});

function reveal(delay) {
  document.body.classList.add('opened');
  gsap.timeline({ delay, onComplete: unlockScroll })
    .to('.shubh', { opacity: 1, y: 0, duration: 1.2, ease: 'power2.out', startAt: { y: 8 } })
    // the names write themselves in, one after the other
    .to('.names .name:first-child', { '--wipe': '0%', duration: 1.6, ease: 'power1.inOut' }, 0.4)
    .to('.names .and', { opacity: 1, duration: 0.8 }, 1.6)
    .to('.names .name:last-child', { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 1.9)
    .to(['.when', '.where'], { opacity: 1, y: 0, duration: 1.2, stagger: 0.2, ease: 'power2.out', startAt: { y: 6 } }, 3.0);
}

// the page only scrolls once the opening has finished, so nobody skips past it by accident
function unlockScroll() {
  document.body.classList.remove('locked');
  lenis.resize();
  lenis.start();
  gsap.to({ v: 0 }, { v: 1, duration: 1.4, delay: 0.6, onUpdate() { cue = this.targets()[0].v; } });
}

// screenshots: __go(0.5) jumps half-way through the walk without easing
if (debug) {
  // __go(v) jumps to v screen-heights down the page
  window.__go = (v) => {
    lenis.scrollTo(v * innerHeight, { immediate: true, force: true });
    hero.setTravel((v - COURT_AT) / COURT_LEN, true);
    hero.setWalk((v - EVENTS_AT) / EVENT_LEN, true);
    hero.setVenue((v - VENUE_AT) / VENUE_LEN, true);
    hero.setDusk((v - DUSK_AT) / DUSK_LEN, true);
  };
}

// ---------------------------------------------------------------- the closing banner
// A rolled silk banner is lowered into the night sky and comes to rest. Then, as you scroll, its
// weighted roll drops and turns, unwinding the silk one scroll-pixel per pixel, so the names arrive
// one family at a time. The banner itself is drawn in the scene (banner.js + hero.js); the words are
// also here in the page, for screen readers.
$('#closing').innerHTML = `<h2>${CONTENT.head.join(' ')}</h2>${CONTENT.groups.map(([t, ns]) => `<h3>${t}</h3><ul>${ns.map((n) => `<li>${n}</li>`).join('')}</ul>`).join('')}<p>${CONTENT.note} ${CONTENT.by}</p><p>${CONTENT.love} ${CONTENT.family}</p><p>${CONTENT.tag}</p>`;
let bnLmax = 0, bnBuiltW = 0;
async function layoutBanner() {
  if (!hero.renderer) return;
  if (innerWidth !== bnBuiltW || !bnLmax) {
    bnBuiltW = innerWidth;
    const img = await loadBannerArt();
    const big = innerWidth >= 600;
    const art = composeBanner(img, { width: big ? 580 : Math.min(innerWidth - 4, 440), k: big ? 0.5 : 0.31, big });
    hero.setBannerArt(art);
    bnLmax = art.Lmax;
  }
  // the page is exactly as long as the banner needs
  $('#track').style.height = `${(BANNER_AT + BANNER_DROP + BANNER_REST + bnLmax / VH + END_REST + 1) * VH}px`;
  lenis.resize();
}
function tickBanner() {
  const v = lenis.scroll / VH;
  hero.setBanner(smooth(BANNER_AT, BANNER_AT + BANNER_DROP, v), (v - BANNER_AT - BANNER_DROP - BANNER_REST) * VH);
}
