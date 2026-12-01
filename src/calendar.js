// "Add to calendar", in the Save the date section after the venue. Each version of the invitation
// saves only the celebrations it invites guests to. iPhones, iPads and Macs open a calendar file
// with each celebration as its own event (their Calendar offers to add them all); everyone else
// gets Google Calendar, with the programme written in.
import { VERSION } from './version.js';

const SITE = 'https://hirvi-jeet-invite.vercel.app';
const MAPS = 'https://maps.app.goo.gl/PijSTAWbsDKicdR77';
const WHERE = 'Varay Grande, Mahavir Tapobhumi Square, Indore Road, Ujjain, Madhya Pradesh';

const V = {
  all: {
    ics: '/hirvi-jeet-wedding.ics',
    link: SITE,
    // 25 Jan, 10:00 AM to 26 Jan, 8:00 PM (IST)
    dates: '20270125T043000Z/20270126T143000Z',
    programme: ['Monday, 25 January', '10:00 AM  Ganesh Pujan', '2:00 PM  Haldi', '7:30 PM  Sangeet', '', 'Tuesday, 26 January', '11:00 AM  Baraat Welcome', '12:30 PM  Reception', '5:00 PM  Pheras'],
    when: '25 & 26 January',
    what: 'From Ganesh Pujan to Pheras <br />2027 · Varay Grande, Ujjain',
  },
  evening: {
    ics: '/hirvi-jeet-evening.ics',
    link: `${SITE}/evening`,
    // 25 Jan, 7:30 PM to 26 Jan, 8:00 PM (IST)
    dates: '20270125T140000Z/20270126T143000Z',
    programme: ['Monday, 25 January', '7:30 PM  Sangeet', '', 'Tuesday, 26 January', '12:30 PM  Reception', '5:00 PM  Pheras'],
    when: '25 & 26 January',
    what: 'Sangeet, Reception &amp; Pheras <br />2027 · Varay Grande, Ujjain',
  },
  reception: {
    ics: '/hirvi-jeet-reception.ics',
    link: `${SITE}/reception`,
    // 26 Jan, 12:30 PM to 3:00 PM (IST)
    dates: '20270126T070000Z/20270126T093000Z',
    programme: ['Tuesday, 26 January', '12:30 PM to 3:00 PM  Reception'],
    when: '26 January',
    what: 'Reception, 12:30 – 3:00 PM <br />2027 · Varay Grande, Ujjain',
  },
}[VERSION];

export const SAVE_COPY = { when: V.when, what: V.what };

const google = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
  action: 'TEMPLATE',
  text: VERSION === 'reception' ? 'Hirvi & Jeet’s Reception' : 'Hirvi & Jeet’s Wedding',
  dates: V.dates,
  ctz: 'Asia/Kolkata',
  location: WHERE,
  details: [...V.programme, '', `Directions: ${MAPS}`, `Invitation: ${V.link}`].join('\n'),
});

const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

export function setUpSaveDate(a) {
  a.href = apple ? V.ics : google;
  if (!apple) { a.target = '_blank'; a.rel = 'noopener'; }
  a.setAttribute('aria-label', `Add to calendar: ${VERSION === 'reception' ? 'the Reception' : 'the celebrations'} on ${V.when.replace('&', 'and')} 2027`);
}
