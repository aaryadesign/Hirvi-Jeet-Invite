import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { World } from './world.js';
import { Sound } from './audio.js';
import { COUPLE, WEDDING_AT, VENUE, RSVP_WHATSAPP, FAMILIES, EVENTS, BLESSINGS, CHEERLEADER } from './data.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ------------------------------------------------------------ content
// keep honorifics with names, and put each parent on their own line
const parents = (s) => s
  .replace(/^(Daughter|Son) of /, (_, w) => `${w.toLowerCase()} of<br>`)
  .replace(/(Lt\.|Mr\.|Mrs\.|Ji) /g, '$1 ')
  .replace(' & ', '<br>&amp; ');
$$('[data-fill="bride"]').forEach((el) => (el.innerHTML = parents(FAMILIES.bride)));
$$('[data-fill="groom"]').forEach((el) => (el.innerHTML = parents(FAMILIES.groom)));
$$('[data-fill-href="maps"]').forEach((el) => (el.href = VENUE.maps));

const fmt = (hm) => {
  const [h, m] = hm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
const days = [];
EVENTS.forEach((e) => {
  let d = days.find((x) => x.date === e.date);
  if (!d) days.push((d = { date: e.date, title: e.day.replace(/, (\d+) Jan 2027/, ', $1 January'), items: [] }));
  d.items.push(e);
});
$('#schedule').innerHTML = days.map((d) => `
  <div class="day">
    <h3>${d.title}</h3>
    ${d.items.map((e) => `
      <div class="event"><time>${fmt(e.start)}</time><div><b>${e.name}</b><small>${e.dress[0] + e.dress.slice(1).toLowerCase()}</small></div></div>`).join('')}
  </div>`).join('');

$('#blessings').innerHTML = BLESSINGS.map((b) => `
  <div><h3>${b.title}</h3><ul>${b.names.map((n) => `<li>${n}</li>`).join('')}</ul></div>`).join('');
$('#cheer').innerHTML = `“${CHEERLEADER.quote}”<cite>${CHEERLEADER.by}, our little cheerleader</cite>`;

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2200);
}

// ------------------------------------------------------------ boot
const sound = new Sound();
const world = new World($('#scene'));
if (location.search.includes('debug')) window.__world = world;

async function boot() {
  const fonts = ['300 40px "Cormorant Garamond"', 'italic 400 30px "Cormorant Garamond"', '400 18px "EB Garamond"', '20px "Tiro Devanagari Hindi"'];
  await Promise.race([
    Promise.all(fonts.map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  try { world.init(); } catch (e) { console.error(e); }
  $('#loader').classList.add('done');
  gsap.from('.gate-shri', { opacity: 0, duration: 2, delay: 0.6 });
  gsap.from('.gate-hint', { opacity: 0, y: 8, duration: 1.6, delay: 1.4 });
}
boot();

// ------------------------------------------------------------ gate
let lenis;
let opened = false;
$('#open-btn').addEventListener('click', () => {
  if (opened) return;
  opened = true;
  sound.unlock();
  gsap.to('#gate', { opacity: 0, duration: 0.8, onComplete: () => $('#gate').classList.add('gone') });
  world.openGate?.();
  setTimeout(enterSite, 3000);
});

function enterSite() {
  document.body.classList.remove('locked');
  document.body.classList.add('opened');
  scrollTo(0, 0);
  lenis = new Lenis({ lerp: 0.075, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  measure();
  gsap.timeline()
    .from('#hero .deva', { opacity: 0, duration: 1.6 })
    .from('#hero .name', { opacity: 0, y: 18, letterSpacing: '0.08em', duration: 2.2, stagger: 0.35, ease: 'power2.out' }, 0.3)
    .from('#hero .and', { opacity: 0, duration: 1.4 }, 0.9)
    .from('.hero-date', { opacity: 0, duration: 1.6 }, 1.5);
  reveals();
}

function reveals() {
  const targets = ['.prose > *', '.event', '.day h3', '.blessings > div'];
  $$(targets.join(',')).forEach((el) => {
    if (el.closest('#hero')) return;
    gsap.from(el, {
      opacity: 0, y: 22, duration: 1.3, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' },
    });
  });
}

// ------------------------------------------------------------ scroll → camera
let focus = [];
const panels = $$('.panel');
function measure() { focus = panels.map((p) => p.offsetTop); }
addEventListener('resize', () => { measure(); ScrollTrigger.refresh(); });

function sceneIndex(y) {
  if (y <= focus[0]) return 0;
  for (let i = 0; i < focus.length - 1; i++) {
    if (y < focus[i + 1]) return i + (y - focus[i]) / (focus[i + 1] - focus[i]);
  }
  return focus.length - 1;
}
(function frame() {
  if (document.body.classList.contains('opened') && focus.length) world.setScroll(sceneIndex(lenis ? lenis.scroll : scrollY));
  requestAnimationFrame(frame);
})();

// ------------------------------------------------------------ bells
function ring() { world.ringBell?.(); sound.bell(); }
let rungOnce = false;
ScrollTrigger.create({
  trigger: '#date', start: 'top 40%',
  onEnter: () => { if (!rungOnce) { rungOnce = true; setTimeout(ring, 900); } },
});
$('#date .spacer').addEventListener('click', ring);

function tickCountdown() {
  const days = Math.ceil((WEDDING_AT - Date.now()) / 86400000);
  $('#countdown').textContent = days > 1 ? `${days} days to go` : days === 1 ? 'Tomorrow' : 'Today';
}
tickCountdown();
setInterval(tickCountdown, 60000);

// ------------------------------------------------------------ calendar
const icsDate = (date, time) => new Date(`${date}T${time}:00+05:30`).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function downloadICS() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const evs = EVENTS.map((e) => [
    'BEGIN:VEVENT', `UID:${e.id}-hirvi-jeet-2027@invite`, `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(e.date, e.start)}`, `DTEND:${icsDate(e.date, e.end)}`,
    `SUMMARY:${e.name} · ${COUPLE.bride} & ${COUPLE.groom}`,
    `DESCRIPTION:Dress code: ${e.dress}`,
    `LOCATION:${VENUE.name}\\, ${VENUE.address.replace(/,/g, '\\,')}`, 'END:VEVENT',
  ].join('\r\n'));
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HirviJeet//Invite//EN', 'CALSCALE:GREGORIAN', ...evs, 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'hirvi-jeet-wedding.ics' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'calendar') downloadICS();
  if (a === 'copy-address') {
    try { await navigator.clipboard.writeText(`${VENUE.name}, ${VENUE.address}`); toast('Address copied'); } catch { toast(VENUE.address); }
  }
  if (a === 'share') {
    const data = { title: `${COUPLE.bride} & ${COUPLE.groom}`, text: `${COUPLE.dateLong} · ${VENUE.name}, Ujjain`, url: location.href };
    if (navigator.share) { try { await navigator.share(data); } catch { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast(location.href); } }
  }
});

// ------------------------------------------------------------ RSVP
$('#rsvp-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const yes = f.get('attend') === 'Joyfully accepts';
  const lines = [
    `${f.get('name').toString().trim()} ${yes ? 'joyfully accepts' : 'regretfully declines'} the invitation to ${COUPLE.bride} & ${COUPLE.groom}'s wedding.`,
  ];
  if (yes) lines.push(`Guests: ${f.get('guests')}`);
  window.open(`https://wa.me/${RSVP_WHATSAPP}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
});

// ------------------------------------------------------------ debug: ?shot=N jumps straight to a scene (for screenshots)
const shot = new URLSearchParams(location.search).get('shot');
if (shot !== null) {
  const n = +shot;
  const wait = setInterval(() => {
    if (!world.scenes?.length || !world.doorL) return;
    clearInterval(wait);
    world.intro = 1;
    world.doorL.rotation.y = 1.85;
    world.doorR.rotation.y = -1.85;
    $('#gate').classList.add('gone');
    document.body.classList.remove('locked');
    document.body.classList.add('opened');
    scrollTo(0, panels[n].offsetTop);
    world.setScroll(n);
    world.scrollSmooth = n;
  }, 100);
}
