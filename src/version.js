// Three versions of the invitation share one site; the link decides which celebrations a guest
// is invited to:   /           all six
//                  /reception  the Reception only
//                  /evening    Sangeet, Reception & Pheras
export const ALL_EVENTS = ['ganesh', 'haldi', 'sangeet', 'baraat', 'reception', 'pheras'];
const VERSIONS = {
  all: ALL_EVENTS,
  reception: ['reception'],
  evening: ['sangeet', 'reception', 'pheras'],
};
const path = location.pathname.replace(/\.html$/, '').replace(/\/+$/, '').toLowerCase();
export const VERSION = path === '/reception' ? 'reception' : path === '/evening' ? 'evening' : 'all';
export const EVENTS = VERSIONS[VERSION];
