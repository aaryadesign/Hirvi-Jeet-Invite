import gsap from 'gsap';
import { Hero, bannerTop, BANNER_FOOT } from './hero.js';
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
  // a long celebration name (Baraat Welcome) stays on one line, a little smaller, so the words
  // under it keep clear of the painting
  document.querySelectorAll('.ev-name').forEach((el) => {
    el.style.fontSize = '';
    const cs = getComputedStyle(el);
    ruler.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const room = Math.min(innerWidth, 720) - 48;
    const w = ruler.measureText(el.textContent.trim()).width;
    if (w > room) el.style.fontSize = `${(parseFloat(cs.fontSize) * room / w).toFixed(1)}px`;
  });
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
  if (ev) hero.setEventBox(ev.querySelector('.ev-day').getBoundingClientRect().top / innerHeight, ev.querySelector('.ev-theme').getBoundingClientRect().bottom / innerHeight);
}
addEventListener('resize', () => {
  VW = innerWidth; VH = innerHeight;
  layoutBanner();
  centreInk();
  measureText();
  requestAnimationFrame(layoutInvite); // after the scene has laid itself out for the new size
});

// ---------------------------------------------------------------- tap to continue
// The invitation moves on a tap. Each tap plays the next transition (the walk through the doorway,
// the light of the next hour sweeping in, nightfall, the banner unrolling), then the new section's
// words write themselves in. Positions are measured in screen heights, the units the scenes were
// laid out in: the walk to the courtyard, six celebrations 1.25 apart, the venue, then nightfall.
const COURT_AT = 0.05, COURT_LEN = 1.85, EVENTS_AT = 2.7, EVENT_LEN = 1.25, VENUE_AT = 10.75, VENUE_LEN = 1.5;
const DUSK_AT = 12.6, DUSK_LEN = 1.0, BANNER_AT = 13.25, BANNER_DROP = 0.55, BANNER_REST = 0.2;
const STOPS = [
  0,                                                        // the haveli, with the names
  2.0,                                                      // the courtyard invitation
  ...[1, 2, 3, 4, 5, 6].map((k) => EVENTS_AT + k * EVENT_LEN), // the six celebrations
  VENUE_AT + VENUE_LEN,                                     // the venue
  BANNER_AT + BANNER_DROP + BANNER_REST,                    // night, and the banner lowered in, rolled
];
let VW = innerWidth, VH = innerHeight;
const state = { v: 0, len: 0 };  // where we are, and how much of the banner is unrolled (css px)
let stop = 0, step = 0, bnSteps = [0], moving = null, ready = false;
function apply() {
  const v = state.v;
  hero.setTravel((v - COURT_AT) / COURT_LEN, true);
  hero.setWalk((v - EVENTS_AT) / EVENT_LEN, true);
  hero.setVenue((v - VENUE_AT) / VENUE_LEN, true);
  hero.setDusk((v - DUSK_AT) / DUSK_LEN, true);
  hero.setBanner(smooth(BANNER_AT, BANNER_AT + BANNER_DROP, v), state.len);
}
function next() { go(1); }
function back() { go(-1); }
function go(dir) {
  if (!ready) return;
  // a tap during a transition hurries it along rather than being lost
  if (moving) { moving.timeScale(2.6); return; }
  const atBanner = stop === STOPS.length - 1;
  if (dir > 0) {
    if (atBanner) { if (step < bnSteps.length - 1) unrollTo(step + 1); return; }
    if (stop < STOPS.length - 1) moveTo(stop + 1);
  } else {
    if (atBanner && step > 0) { unrollTo(step - 1); return; }
    if (stop > 0) moveTo(stop - 1);
  }
}
function moveTo(i) {
  const d = Math.abs(STOPS[i] - state.v);
  stop = i; step = 0;
  leaving();
  moving = gsap.to(state, { v: STOPS[i], len: 0, duration: Math.min(5, 1.6 + d * 1.25), ease: 'sine.inOut', onUpdate: apply, onComplete: arrived });
}
function unrollTo(k) {
  const d = Math.abs(bnSteps[k] - state.len);
  step = k;
  leaving();
  moving = gsap.to(state, { len: bnSteps[k], duration: Math.min(4.2, 1.4 + d / 320), ease: 'power1.inOut', onUpdate: apply, onComplete: arrived });
}
// the banner pauses where a family's names end, each pause showing what the last one could not
function planBanner(art) {
  const R = Math.sqrt(art.rodR ** 2 + (1.6 * art.Lmax) / Math.PI);
  const room = (VH - bannerTop(VH) - (art.topH - 4) - R - (art.botH - art.rodY) - BANNER_FOOT) * 0.92;
  bnSteps = [0];
  let L = 0;
  while (L < art.Lmax - 1) {
    const lim = L + room;
    const fits = art.breaks.filter((b) => b > L + 40 && b <= lim);
    L = art.Lmax <= lim ? art.Lmax : fits.length ? fits[fits.length - 1] : lim;
    bnSteps.push(L);
  }
}

// ---- the quiet controls: a hint to tap once a section has arrived, and a way back
const hint = $('#tap-hint'), backBtn = $('#back-btn');
let hintTimer;
function leaving() {
  clearTimeout(hintTimer);
  hint.classList.remove('on');
  backBtn.classList.remove('on');
}
function arrived() {
  moving = null;
  const last = stop === STOPS.length - 1 && step === bnSteps.length - 1;
  // wait for the section's words to finish writing themselves in
  const wait = stop === 1 ? 4200 : stop === 0 ? 400 : 2300;
  hintTimer = setTimeout(() => {
    if (!last) hint.classList.add('on');
    if (stop > 0) backBtn.classList.add('on');
  }, wait);
}
backBtn.addEventListener('click', (e) => { e.stopPropagation(); back(); });

// a tap (or a click) anywhere moves on; a swipe up or down works too, for those who try it
let down = null;
addEventListener('pointerdown', (e) => { if (e.isPrimary) down = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  down = null;
  if (e.target.closest('a, button, #gate')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? 1 : -1);
  else if (Math.hypot(dx, dy) < 12) next();
});
addEventListener('keydown', (e) => {
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key) && !e.target.closest('a, button')) { e.preventDefault(); next(); }
  if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); back(); }
});
// on a desktop the wheel steps through too, one section per flick
let wheelAcc = 0, wheelAt = 0;
addEventListener('wheel', (e) => {
  const now = performance.now();
  if (now - wheelAt < 900) return;
  wheelAcc = now - wheelAt > 1400 ? e.deltaY : wheelAcc + e.deltaY;
  if (Math.abs(wheelAcc) > 40) { wheelAt = now; go(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; }
}, { passive: true });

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

// ---- the celebrations: each one's words write themselves in when we stop in front of it
const evTimelines = [...document.querySelectorAll('.ev')].map((el) => gsap.timeline({ paused: true })
  .set(el, { visibility: 'visible' })
  .to(el.querySelector('.ev-day'), { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', startAt: { y: 8 } }, 0)
  .to(el.querySelector('.ev-name'), { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 0.25)
  .to(el.querySelector('.ev-theme'), { opacity: 1, y: 0, duration: 1, ease: 'power2.out', startAt: { y: 6 } }, 1.0));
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
  const atVenue = hero.venue > 0.92 && hero.dusk < 0.06;
  if (!venueShown && atVenue) { venueShown = true; venueTl.timeScale(1).play(); }
  else if (venueShown && (hero.venue < 0.8 || hero.dusk > 0.1)) { venueShown = false; venueTl.timeScale(2.6).reverse(); }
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
  gsap.timeline({ delay, onComplete: begin })
    .to('.shubh', { opacity: 1, y: 0, duration: 1.2, ease: 'power2.out', startAt: { y: 8 } })
    // the names write themselves in, one after the other
    .to('.names .name:first-child', { '--wipe': '0%', duration: 1.6, ease: 'power1.inOut' }, 0.4)
    .to('.names .and', { opacity: 1, duration: 0.8 }, 1.6)
    .to('.names .name:last-child', { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 1.9)
    .to(['.when', '.where'], { opacity: 1, y: 0, duration: 1.2, stagger: 0.2, ease: 'power2.out', startAt: { y: 6 } }, 3.0);
}

// taps only move the invitation on once the opening has finished, so nobody skips past it by accident
function begin() {
  ready = true;
  arrived();
}

// screenshots: __go(v) jumps to v screen-heights along (past the last stop, it unrolls the banner)
if (debug) {
  window.__go = (v) => {
    moving?.kill(); moving = null;
    const end = STOPS[STOPS.length - 1];
    state.v = Math.min(v, end);
    state.len = v > end ? (v - end) * VH : 0;
    stop = STOPS.reduce((best, s, i) => (Math.abs(s - state.v) < Math.abs(STOPS[best] - state.v) ? i : best), 0);
    apply();
  };
}

// ---------------------------------------------------------------- the closing banner
// A rolled silk banner is lowered into the night sky and comes to rest. Then, with each tap, its
// weighted roll drops and turns, unwinding the silk to the end of the next families' names. The banner itself is drawn in the scene (banner.js + hero.js); the words are
// also here in the page, for screen readers.
$('#closing').innerHTML = `<h2>${CONTENT.head.join(' ')}</h2>${CONTENT.groups.map(([t, ns]) => `<h3>${t}</h3><ul>${ns.map((n) => `<li>${n}</li>`).join('')}</ul>`).join('')}<p>${CONTENT.note} ${CONTENT.by}</p><p>${CONTENT.love} ${CONTENT.family}</p><p>${CONTENT.tag}</p>`;
let bnLmax = 0, bnBuiltW = 0, bnArt = null;
async function layoutBanner() {
  if (!hero.renderer) return;
  if (innerWidth !== bnBuiltW || !bnLmax) {
    bnBuiltW = innerWidth;
    const img = await loadBannerArt();
    const big = innerWidth >= 600;
    const art = composeBanner(img, { width: big ? 580 : Math.min(innerWidth - 4, 440), k: big ? 0.5 : 0.31, big });
    hero.setBannerArt(art);
    bnArt = art;
    bnLmax = art.Lmax;
  }
  planBanner(bnArt);
  // after a resize, stay at the same pause (or the nearest one that still exists)
  step = Math.min(step, bnSteps.length - 1);
  if (!moving) { state.len = stop === STOPS.length - 1 ? bnSteps[step] : 0; apply(); }
}
