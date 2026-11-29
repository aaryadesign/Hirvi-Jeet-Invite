// "Save the date" at the end of the banner. iPhones, iPads and Macs open the calendar file with all
// six celebrations (their Calendar offers to add them all); everyone else gets Google Calendar with
// both days and the programme written in.
const ICS = '/hirvi-jeet-wedding.ics';
const SITE = 'https://hirvi-jeet-invite.vercel.app';
const MAPS = 'https://maps.app.goo.gl/PijSTAWbsDKicdR77';

const programme = [
  'Monday, 25 January',
  '10:00 AM  Ganesh Pujan',
  '2:00 PM  Haldi',
  '7:30 PM  Sangeet',
  '',
  'Tuesday, 26 January',
  '11:00 AM  Baraat Welcome',
  '12:30 PM  Reception',
  '5:00 PM  Pheras',
  '',
  `Directions: ${MAPS}`,
  `Invitation: ${SITE}`,
].join('\n');

const google = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
  action: 'TEMPLATE',
  text: 'Hirvi & Jeet’s Wedding',
  dates: '20270125T043000Z/20270126T143000Z',   // 25 Jan, 10:00 AM to 26 Jan, 8:00 PM (IST)
  ctz: 'Asia/Kolkata',
  location: 'Varay Grande, Mahavir Tapobhumi Square, Indore Road, Ujjain, Madhya Pradesh',
  details: programme,
});

const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

export function setUpSaveDate(a) {
  a.href = apple ? ICS : google;
  if (!apple) { a.target = '_blank'; a.rel = 'noopener'; }
}
