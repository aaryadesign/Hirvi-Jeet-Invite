import gsap from 'gsap';
import { Hero, bannerTop, BANNER_FOOT } from './hero.js';
import { Music } from './audio.js';
import { setUpSaveDate, SAVE_COPY } from './calendar.js';
import { EVENTS } from './version.js';
import { loadBannerArt, composeBanner, CONTENT } from './banner.js';

const $ = (s) => document.querySelector(s);
// this version's celebrations only (the link decides: see version.js)
document.querySelectorAll('.ev[data-ev]').forEach((el) => { if (!EVENTS.includes(el.dataset.ev)) el.remove(); });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const music = new Music(document.querySelector('#music-btn'));
const hero = new Hero($('#scene'));
const debug = location.search.includes('debug');
if (debug) { window.__hero = hero; window.__music = music; }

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
  document.querySelectorAll('.ev-name, .sv-when').forEach((el) => {
    el.style.fontSize = '';
    const cs = getComputedStyle(el);
    ruler.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const room = Math.min(innerWidth, 720) - 48;
    const m = ruler.measureText(el.textContent.trim());
    const w = Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight); // swashes included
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
  const ev = document.querySelector('.ev:not(.low)');
  if (ev) hero.setEventBox(ev.querySelector('.ev-name').getBoundingClientRect().top / innerHeight, ev.querySelector('.ev-day').getBoundingClientRect().bottom / innerHeight);
}
addEventListener('resize', () => {
  VW = innerWidth; VH = innerHeight;
  if (evScroll.on) {   // stay in front of the same celebration when the screen changes shape
    const i = stop;
    evScroll.h = evScroll.el.clientHeight;
    evScroll.el.scrollTop = (i - EV_FIRST) * evScroll.h;
  }
  layoutBanner();
  centreInk();
  measureText();
  requestAnimationFrame(layoutInvite); // after the scene has laid itself out for the new size
});

// ---------------------------------------------------------------- tap to continue
// The invitation moves on a tap, except among the celebrations, which scroll (see below). Each tap plays the next transition (the walk through the doorway,
// the light of the next hour sweeping in, nightfall, the banner unrolling), then the new section's
// words write themselves in. Positions are measured in screen heights, the units the scenes were
// laid out in: the walk to the courtyard, six celebrations 1.25 apart, the venue, then nightfall.
const N = EVENTS.length;
const COURT_AT = 0.05, COURT_LEN = 1.85, EVENTS_AT = 2.7, EVENT_LEN = 1.25;
const VENUE_AT = EVENTS_AT + N * EVENT_LEN + 0.55, VENUE_LEN = 1.5;
const VENUE_STOP = VENUE_AT + VENUE_LEN, SAVE_STOP = VENUE_STOP + 0.5;
const DUSK_AT = SAVE_STOP + 0.35, DUSK_LEN = 1.0, BANNER_AT = DUSK_AT + 0.65, BANNER_DROP = 0.55, BANNER_REST = 0.2;
const STOPS = [
  0,                                                        // the haveli, with the names
  2.0,                                                      // the courtyard invitation
  ...EVENTS.map((_, k) => EVENTS_AT + (k + 1) * EVENT_LEN),  // this version's celebrations
  VENUE_STOP,                                               // the venue
  SAVE_STOP,                                                // save the date, still at the palace
  BANNER_AT + BANNER_DROP + BANNER_REST,                    // night, and the banner lowered in, rolled
];
let VW = innerWidth, VH = innerHeight;
const state = { v: 0, len: 0 };  // where we are, and how much of the banner is unrolled (css px)
let stop = 0, moving = null, ready = false;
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
  if (evScroll.on && stepEvent(dir)) return;
  // a tap during a transition hurries it along rather than being lost
  if (moving) { moving.timeScale(2.6); return; }
  const atBanner = stop === STOPS.length - 1;
  if (dir > 0) {
    if (atBanner) { glide(1); return; }
    if (stop < STOPS.length - 1) moveTo(stop + 1);
  } else if (stop > 0) moveTo(stop - 1);
}
function moveTo(i) {
  const d = Math.abs(STOPS[i] - state.v);
  stop = i;
  leaveEvents();
  reader.on = false;
  document.body.classList.remove('reading');
  leaving();
  moving = gsap.to(state, { v: STOPS[i], len: 0, duration: i === STOPS.length - 1 ? 2.8 : Math.min(5, 1.6 + d * 1.25), ease: 'sine.inOut', onUpdate: apply, onComplete: arrived });
}

// ---- the celebrations scroll instead of tapping. While we stand among them an empty scrolling
// layer lies over the scene, one screen tall for each, and its position moves the scene; so it has
// the phone's own momentum. Scrolling on past the last one goes to the venue, and pulling down at
// the first returns to the invitation. (With a single celebration there is nothing to scroll.)
const EV_FIRST = 2, EV_LAST = 1 + N;     // where the celebrations sit in STOPS
const evScroll = { el: $('#ev-scroll'), on: false, h: 1, startTop: 0, startY: null, wheelAt: 0, wheelSum: 0 };
evScroll.el.innerHTML = '<i></i>'.repeat(N);
const evMax = () => evScroll.el.scrollHeight - evScroll.el.clientHeight;
const evAtEnd = (top = evScroll.el.scrollTop) => top >= evMax() - 3;
function enterEvents() {
  if (N < 2) return;
  evScroll.el.classList.add('on');
  evScroll.h = evScroll.el.clientHeight;
  evScroll.el.scrollTop = (stop - EV_FIRST) * evScroll.h;
  evScroll.wheelAt = performance.now(); evScroll.wheelSum = 0; evScroll.startY = null;
  evScroll.on = true;
}
function leaveEvents() {
  evScroll.on = false;
  clearTimeout(evScroll.settle);
  evScroll.el.classList.remove('on', 'free');
}
const scrollToEvent = (i) => evScroll.el.scrollTo({ top: (i - EV_FIRST) * evScroll.h, behavior: 'smooth' });
/** One celebration along (the arrow keys, the back button); false at either end, to leave them. */
function stepEvent(dir) {
  const i = stop + dir;
  if (i < EV_FIRST || i > EV_LAST) return false;
  scrollToEvent(i);
  return true;
}
function eventHint() { hint.textContent = stop === EV_LAST ? 'Tap to continue' : 'Scroll to continue'; }
evScroll.el.addEventListener('scroll', () => {
  if (!evScroll.on) return;
  const at = Math.max(0, Math.min(N - 1, evScroll.el.scrollTop / evScroll.h));
  state.v = STOPS[EV_FIRST] + at * EVENT_LEN;
  stop = EV_FIRST + Math.round(at);
  eventHint();
  apply();
}, { passive: true });
// a fresh swipe that starts at either end, and pulls past it, leaves the celebrations
evScroll.el.addEventListener('touchstart', (e) => {
  evScroll.startY = e.touches.length === 1 ? e.touches[0].clientY : null;
  evScroll.startTop = evScroll.el.scrollTop;
}, { passive: true });
evScroll.el.addEventListener('touchend', (e) => {
  if (!evScroll.on || evScroll.startY === null) return;
  const dy = e.changedTouches[0].clientY - evScroll.startY;
  evScroll.startY = null;
  if (dy < -50 && evAtEnd(evScroll.startTop)) moveTo(EV_LAST + 1);
  else if (dy > 50 && evScroll.startTop <= 3) moveTo(EV_FIRST - 1);
}, { passive: true });
// the same with a wheel or trackpad, but never on the momentum of the scroll that got us there
evScroll.el.addEventListener('wheel', (e) => {
  if (!evScroll.on) return;
  const now = performance.now(), fresh = now - evScroll.wheelAt > 220;
  evScroll.wheelAt = now;
  const past = e.deltaY > 0 ? evAtEnd() : evScroll.el.scrollTop <= 3;
  if (fresh) {
    evScroll.wheelSum = 0; evScroll.wheelFrom = past;
    evScroll.rolled = 0; evScroll.from = Math.round(evScroll.el.scrollTop / evScroll.h);
  }
  evScroll.rolled += e.deltaY;
  // the browser's snapping would pull back every small notch: let the wheel roll freely, then
  // settle on a celebration, leaning the way it was going
  evScroll.el.classList.add('free');
  clearTimeout(evScroll.settle);
  const dir = Math.sign(e.deltaY);
  evScroll.settle = setTimeout(() => {
    if (!evScroll.on) return;
    const at = evScroll.el.scrollTop / evScroll.h;
    let to = Math.round(at + dir * 0.38);
    if (evScroll.rolled > 40) to = Math.max(to, evScroll.from + 1);        // even one notch moves on
    else if (evScroll.rolled < -40) to = Math.min(to, evScroll.from - 1);
    scrollToEvent(EV_FIRST + Math.max(0, Math.min(N - 1, to)));
    evScroll.settle = setTimeout(() => evScroll.el.classList.remove('free'), 900);
  }, 170);
  if (!past || !evScroll.wheelFrom) return;
  evScroll.wheelSum += e.deltaY;
  if (Math.abs(evScroll.wheelSum) > 40) moveTo(evScroll.wheelSum > 0 ? EV_LAST + 1 : EV_FIRST - 1);
}, { passive: true });

// how much silk fits on the screen at once; the banner first opens to the end of the last
// family whose names fit, then reads on by itself
let bnRoom = 400, bnOpen = 400;
function planBanner(art) {
  const R = Math.sqrt(art.rodR ** 2 + (1.6 * art.Lmax) / Math.PI);
  bnRoom = (VH - bannerTop(VH) - (art.topH - 4) - R - (art.botH - art.rodY) - BANNER_FOOT) * 0.92;
  const fits = art.breaks.filter((b) => b > 40 && b <= bnRoom);
  bnOpen = Math.min(art.Lmax, fits.length ? fits[fits.length - 1] : bnRoom);
}

// ---- the banner reads itself out. Once lowered, it opens and then keeps unrolling, slowly
// enough to read. Holding a finger (or the mouse) on the screen stops it; letting go starts it
// again. A swipe or the wheel moves it along faster, and a tap glides it on by most of a screen.
const READ_SPEED = 24, OPEN_SPEED = 300;   // css px a second
const reader = { on: false, held: false, speed: 0, vel: 0, quietUntil: 0, lastY: 0, lastT: 0, moved: 0, downT: 0 };
function startReading() {
  document.body.classList.add('reading');   // the finger moves the silk, not the page
  Object.assign(reader, { on: true, held: false, speed: 0, vel: 0, quietUntil: 0, opened: state.len >= bnOpen - 1 });
  showReadHint();
}
function glide(dir) {
  if (!reader.on) return;
  reader.vel = dir * bnRoom * 0.6 * 3.2;   // decays at 3.2/s, so it travels ~60% of a screen
}
gsap.ticker.add((time, deltaMs) => {
  if (!reader.on || moving) return;
  const dt = Math.min(deltaMs, 50) / 1000, now = performance.now();
  let len = state.len;
  if (!reader.held) {
    if (Math.abs(reader.vel) > 2) {
      len += reader.vel * dt;
      reader.vel *= Math.exp(-3.2 * dt);
      reader.speed = 0;
    } else if (now > reader.quietUntil) {
      reader.vel = 0;
      // quick at first while it opens, then a slow reading pace (only the first time: after
      // someone has moved it back to the top themselves, it reads from there)
      if (len >= bnOpen - 1) reader.opened = true;
      const target = reader.opened ? READ_SPEED : READ_SPEED + (OPEN_SPEED - READ_SPEED) * (1 - smooth(bnOpen * 0.5, bnOpen, len));
      reader.speed += (target - reader.speed) * Math.min(1, dt * (reader.opened ? 2.2 : 3.5));
      len += reader.speed * dt;
    }
  }
  len = Math.max(0, Math.min(bnLmax, len));
  if (len !== state.len) { state.len = len; apply(); }
  const done = len >= bnLmax - 0.5;
  if (done && hint.classList.contains('on')) hint.classList.remove('on');
  else if (!done && !hint.classList.contains('on') && now > reader.hintAt) hint.classList.add('on');
});
const fine = matchMedia('(pointer: fine)').matches;
function showReadHint() {
  hint.textContent = fine ? 'Hold to pause · scroll to read' : 'Hold to pause · swipe to scroll';
  hint.classList.add('long');
  reader.hintAt = performance.now() + 1600;
}
function setHeld(on) {
  reader.held = on;
  hint.textContent = on ? 'Release to continue' : (fine ? 'Hold to pause · scroll to read' : 'Hold to pause · swipe to scroll');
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
  if (stop === STOPS.length - 1) {          // the banner: it opens and reads itself from here
    startReading();
    hintTimer = setTimeout(() => backBtn.classList.add('on'), 1600);
    return;
  }
  hint.textContent = 'Tap to continue';
  hint.classList.remove('long');
  if (stop >= EV_FIRST && stop <= EV_LAST && N > 1) { enterEvents(); eventHint(); }
  reader.hintAt = Infinity;
  // show it soon after the section settles (a little later on the invitation, which writes itself in)
  const wait = stop === 1 ? 2600 : stop === 0 ? 400 : 800;
  hintTimer = setTimeout(() => {
    hint.classList.add('on');
    if (stop > 0) backBtn.classList.add('on');
  }, wait);
}
backBtn.addEventListener('click', (e) => { e.stopPropagation(); back(); });

// a tap (or a click) anywhere moves on; a swipe up or down works too, for those who try it
let down = null;
addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  down = { x: e.clientX, y: e.clientY };
  // on the banner: holding stops it, dragging moves the silk under the finger
  if (reader.on && !moving && !e.target.closest('a, button, #gate') && !(e.pointerType === 'mouse' && e.button !== 0)) {
    setHeld(true);
    reader.vel = 0;
    Object.assign(reader, { lastY: e.clientY, lastT: performance.now(), moved: 0, downT: performance.now(), drag: 0 });
  }
});
addEventListener('pointermove', (e) => {
  if (!reader.held || !e.isPrimary) return;
  const dy = e.clientY - reader.lastY, now = performance.now();
  reader.moved += Math.abs(dy);
  state.len = Math.max(0, Math.min(bnLmax, state.len - dy));
  apply();
  const v = -dy / Math.max(1, now - reader.lastT) * 1000;
  reader.drag = reader.drag * 0.6 + v * 0.4;
  reader.lastY = e.clientY; reader.lastT = now;
});
function releaseBanner() {
  if (!reader.held) return false;
  setHeld(false);
  const now = performance.now();
  if (reader.moved > 10) {
    // a swipe carries on a little, then the slow reading picks up again
    reader.vel = now - reader.lastT < 80 ? Math.max(-2600, Math.min(2600, reader.drag)) : 0;
    reader.quietUntil = now + 700;
  } else if (now - reader.downT < 260) glide(1);  // a quick tap: on by most of a screen
  return true;
}
addEventListener('pointercancel', () => { releaseBanner(); down = null; });
addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  down = null;
  if (releaseBanner()) return;
  if (e.target.closest('a, button, #gate')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (evScroll.on) {   // among the celebrations a tap does nothing, until the last of them
    if (stop === EV_LAST && evAtEnd() && Math.hypot(dx, dy) < 12) next();
    return;
  }
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? 1 : -1);
  else if (Math.hypot(dx, dy) < 12) next();
});
addEventListener('keydown', (e) => {
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key) && !e.target.closest('a, button')) { e.preventDefault(); next(); }
  if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); if (reader.on && state.len > 1) glide(-1); else back(); }
});
// on a desktop the wheel steps through too, one section per flick
let wheelAcc = 0, wheelAt = 0;
addEventListener('wheel', (e) => {
  if (evScroll.on) return;      // the celebrations scroll by themselves
  const now = performance.now();
  if (reader.on && !moving) {   // on the banner the wheel scrolls the silk
    state.len = Math.max(0, Math.min(bnLmax, state.len + e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
    reader.speed = 0; reader.vel = 0; reader.quietUntil = now + 900;
    apply();
    return;
  }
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
  .to(el.querySelector('.ev-name'), { '--wipe': '0%', duration: 1.3, ease: 'power1.inOut' }, 0)
  .to(el.querySelector('.ev-day'), { opacity: 1, y: 0, duration: 1, ease: 'power2.out', startAt: { y: 6 } }, 0.9));
let evShown = -1;

// ---- the venue: its words arrive in the sky once the palace has settled in
const wordsIn = (id) => gsap.timeline({ paused: true })
  .set(id, { visibility: 'visible' })
  .to(`${id} .vn-lead`, { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', startAt: { y: 8 } }, 0)
  .to(`${id} .vn-name`, { '--wipe': '0%', duration: 1.4, ease: 'power1.inOut' }, 0.25)
  .to([`${id} .vn-addr`, `${id} .vn-cta, ${id} .sv-cta`], { opacity: 1, y: 0, duration: 1, stagger: 0.2, ease: 'power2.out', startAt: { y: 6 } }, 1.1);
const venueTl = wordsIn('#venue');
let venueShown = false;

// ---- save the date: the venue's words give way to the days, and a way to put them in the calendar
$('#save .sv-when').innerHTML = SAVE_COPY.when.replace('&', '<span class="amp">&amp;</span>');
$('#save .sv-what').innerHTML = SAVE_COPY.what;
setUpSaveDate($('#sv-cta'));
const saveTl = wordsIn('#save');
let saveShown = false;


// DOM text follows the camera (hero.travel is already eased), not the raw scroll
gsap.ticker.add(() => {
  const e = hero.travel;
  // which celebration we are standing in front of (the camera settles at whole numbers)
  const w = hero.walk;
  const here = Math.abs(w - Math.round(w)) < (evScroll.on ? 0.24 : 0.12) && Math.round(w) >= 1 && hero.venue < 0.08 ? Math.round(w) - 1 : -1;
  if (here !== evShown) {
    if (evShown >= 0) evTimelines[evShown].timeScale(2.6).reverse();
    if (here >= 0) evTimelines[here].timeScale(evScroll.on ? 1.7 : 1).play(); // quicker under a scrolling thumb
    evShown = here;
  }
  // the hint and the two small buttons turn ivory once night has fallen
  const dark = hero.night > 0.5;
  if (dark !== document.body.classList.contains('dark')) document.body.classList.toggle('dark', dark);
  const heroText = 1 - smooth(0.0, 0.16, e);
  const hero$ = $('#hero');
  hero$.style.opacity = heroText;
  hero$.style.transform = `translateY(${(-24 * (1 - heroText)).toFixed(1)}px)`;
  hero$.style.visibility = heroText > 0 ? 'visible' : 'hidden';
  // the venue's words, then (one tap on, at the same palace) the save the date
  const near = (at) => Math.abs(state.v - at) < 0.12;
  const atVenue = hero.venue > 0.92 && near(VENUE_STOP);
  if (!venueShown && atVenue) { venueShown = true; venueTl.timeScale(1).play(); }
  else if (venueShown && !atVenue) { venueShown = false; venueTl.timeScale(2.6).reverse(); }
  const atSave = hero.venue > 0.92 && near(SAVE_STOP);
  if (!saveShown && atSave) { saveShown = true; saveTl.timeScale(1).play(); }
  else if (saveShown && !atSave) { saveShown = false; saveTl.timeScale(2.6).reverse(); }
  const inCourt = e > 0.95 && w < 0.12;
  if (!inviteShown && inCourt) { inviteShown = true; invite.timeScale(1).play(); }
  else if (inviteShown && (e < 0.8 || w > 0.15)) { inviteShown = false; invite.timeScale(2.4).reverse(); }
});

// ---------------------------------------------------------------- boot
async function boot() {
  const fonts = ['80px "Parisienne"', '80px "Pinyon Script"', '20px "Yatra One"', '500 16px "Cormorant Garamond"', '600 16px "Cormorant Garamond"', 'italic 500 19px "Cormorant Garamond"', 'italic 600 36px "Cormorant Garamond"'];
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
  music.start();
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
    moving?.kill(); moving = null; leaveEvents();
    const end = STOPS[STOPS.length - 1];
    state.v = Math.min(v, end);
    state.len = v > end ? (v - end) * VH : 0;
    stop = STOPS.reduce((best, s, i) => (Math.abs(s - state.v) < Math.abs(STOPS[best] - state.v) ? i : best), 0);
    apply();
  };
}

// ---------------------------------------------------------------- the closing banner
// A rolled silk banner is lowered into the night sky, and its weighted roll drops and turns,
// unwinding the silk slowly enough to read every name (see the reader above). The banner itself is drawn in the scene (banner.js + hero.js); the words are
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
  if (!moving) { state.len = stop === STOPS.length - 1 ? Math.min(state.len, bnLmax) : 0; apply(); }
}
