// The closing banner's artwork. The painted banner is cut into pieces (art-src/cut.py, section 5);
// here they are composed at the size the screen needs: the top rod with its finials, the silk with
// the words set onto it, and the weighted bottom rod with its tassels. hero.js hangs them as real
// cloth in the scene.

export const CONTENT = {
  head: ['We can’t wait to', 'celebrate with you all'],
  groups: [
    ['In loving memory & blessings of', ['Lt. Mr. Suresh Ji BabaBhai Shah', 'Lt. Mrs. Bharti Ji – Lt. Mr. Vikram Ji Shah', 'Lt. Mr. Rajendra Ji BabaBhai Shah', 'Lt. Mr. Neeraj Ji Shah']],
    ['With warm regards', ['Mrs. Pramoda Ji – Lt. Mr. Suresh Ji Shah', 'Mrs. Sheela Ji – Mr. Bharat Ji Shah', 'Mrs. Rita Ji – Lt. Mr. Rajendra Ji Shah', 'Mrs. Dinita Ji – Mr. Harshad Ji Shah', 'Mrs. Dewal Ji – Mr. Neelesh Ji Shah']],
    ['Warmly welcoming you', ['Amit Jindal', 'Gajendra Kasliwal', 'Ashok Patel', 'Gyanchand Dhakad', 'Sachin Agrawal']],
    ['With warm anticipation', ['Mrs. Shreya Ji Neeraj Ji Shah', 'Mrs. Saloni – Yash Shah']],
    ['Maternal family', ['Mrs. Virbala Ji – Lt. Mr. PramodKumar Ji Shah', 'Hemal Ji, Aarya Ji', 'Shah Family, Ahmedabad']],
  ],
  note: '“Lots of love and a tiny request… Don’t miss my Bua’s wedding!”',
  by: 'Dharv Shah',
  love: 'With love,',
  family: 'the Shah family',
  tag: '#HirviJeetGayi',
  save: 'Save the date',
  saveWhen: '25 & 26 January 2027 · Ujjain',
};

const PIECES = ['tl2', 'tc', 'loop', 'tr2', 'cl', 'cc', 'cr', 'hl', 'hc', 'hr', 'bl', 'bc', 'br'];
let images;
export async function loadBannerArt() {
  if (!images) {
    const load = (n) => new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res([n, i]);
      i.onerror = rej;
      i.src = `/art/banner/${n}.webp`;
    });
    images = Object.fromEntries(await Promise.all(PIECES.map(load)));
  }
  return images;
}

const MAROON = '#6a1424', SEPIA = '#4a2c1c', GOLD = '#8a5a22';
const SERIF = '"Cormorant Garamond", Georgia, serif';

/** Set the words onto the silk (or, without a context, just measure how tall they are).
 *  `breaks` collects where each block of words ends: good places for the banner to pause. */
function typeset(g, w, big, breaks = [], meta = {}) {
  let y = big ? 40 : 34;
  const cx = w / 2;
  const font = (style, size) => `${style} ${size}px ${SERIF}`;
  const text = (s, size, style, color, lh, spacing = 0) => {
    const lines = wrap(s, w, measure(font(style, size), spacing));
    for (const l of lines) {
      if (g) {
        g.font = font(style, size);
        g.fillStyle = color;
        g.letterSpacing = `${spacing}px`;
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillText(l, cx + spacing / 2, y + lh * 0.72);
      }
      y += lh;
    }
  };
  const gap = (h) => { y += h; };
  const ornament = () => {
    if (g) {
      const yy = y + 6, half = 52;
      const grad = g.createLinearGradient(cx - half, 0, cx + half, 0);
      grad.addColorStop(0, 'rgba(166,120,52,0)');
      grad.addColorStop(0.36, 'rgba(166,120,52,.85)');
      grad.addColorStop(0.45, 'rgba(166,120,52,0)');
      grad.addColorStop(0.55, 'rgba(166,120,52,0)');
      grad.addColorStop(0.64, 'rgba(166,120,52,.85)');
      grad.addColorStop(1, 'rgba(166,120,52,0)');
      g.fillStyle = grad;
      g.fillRect(cx - half, yy - 0.6, half * 2, 1.2);
      g.fillStyle = '#a67834';
      g.beginPath();
      g.moveTo(cx, yy - 4); g.lineTo(cx + 4, yy); g.lineTo(cx, yy + 4); g.lineTo(cx - 4, yy); g.closePath();
      g.fill();
    }
    y += 12;
  };

  const H = big ? 42 : Math.min(36, w / 7.4);
  for (const l of CONTENT.head) text(l, H, 'italic 600', MAROON, H * 1.16);
  breaks.push(y + 24);
  CONTENT.groups.forEach(([title, names]) => {
    gap(34); ornament(); gap(34);
    text(title.toUpperCase(), big ? 13 : 12, '600', GOLD, 19, 2.6);
    gap(12);
    for (const n of names) { text(n, big ? 19 : 16.5, '500', MAROON, big ? 28 : 24); gap(5); }
    breaks.push(y + 24);
  });
  gap(34); ornament(); gap(34);
  text(CONTENT.note, big ? 20 : 17.5, 'italic 500', SEPIA, big ? 29 : 25);
  gap(10);
  text(CONTENT.by.toUpperCase(), big ? 13 : 12, '600', GOLD, 19, 2.6);
  breaks.push(y + 24);
  gap(40);
  text(CONTENT.love, big ? 21 : 19.5, 'italic 500', SEPIA, 28);
  gap(2);
  text(CONTENT.family, big ? 38 : 33, 'italic 600', MAROON, big ? 46 : 40);
  gap(18);
  text(CONTENT.tag, big ? 14 : 13, '600', GOLD, 20, 2.4);
  // the last thing on the silk: a button to put the days in the calendar (main.js lays a real
  // link over it)
  gap(big ? 34 : 30);
  {
    const bh = big ? 48 : 44, size = big ? 13.5 : 12.5, spacing = 2.4;
    const label = CONTENT.save.toUpperCase();
    const tw = measure(`600 ${size}px ${SERIF}`, spacing)(label);
    const icon = 15, bw = Math.min(w, tw + icon + 10 + 2 * 24);
    const x = cx - bw / 2;
    meta.cta = { x, y, w: bw, h: bh };
    if (g) {
      const r = bh / 2;
      const pill = (inset) => {
        g.beginPath();
        g.roundRect(x + inset, y + inset, bw - 2 * inset, bh - 2 * inset, r - inset);
      };
      g.save();
      g.shadowColor = 'rgba(60, 20, 10, .28)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
      pill(0); g.fillStyle = MAROON; g.fill();
      g.restore();
      pill(3); g.strokeStyle = 'rgba(214, 170, 92, .85)'; g.lineWidth = 1; g.stroke();
      // a small calendar leaf
      const ix = cx - (tw + icon + 10) / 2, iy = y + bh / 2 - icon / 2 + 0.5;
      g.strokeStyle = '#e3bd72'; g.lineWidth = 1.3;
      g.beginPath(); g.roundRect(ix, iy + 1.5, icon, icon - 1.5, 2); g.stroke();
      g.beginPath(); g.moveTo(ix, iy + 5.5); g.lineTo(ix + icon, iy + 5.5); g.stroke();
      g.beginPath(); g.moveTo(ix + 4, iy); g.lineTo(ix + 4, iy + 3.5); g.moveTo(ix + icon - 4, iy); g.lineTo(ix + icon - 4, iy + 3.5); g.stroke();
      g.fillStyle = '#e3bd72'; g.fillRect(ix + 3.5, iy + 8.5, 3, 3);
      // the words
      g.font = `600 ${size}px ${SERIF}`;
      g.fillStyle = '#fbefdc';
      g.letterSpacing = `${spacing}px`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(label, ix + icon + 10 + spacing / 2, y + bh / 2 + 1);
    }
    y += bh;
  }
  gap(10);
  text(CONTENT.saveWhen, big ? 15.5 : 14.5, 'italic 500', SEPIA, 22);
  gap(big ? 44 : 38);
  return y;
}

// Break a line only where it reads well: when two lines are needed, after a dash if there is one,
// otherwise where the two halves are most even (never leaving one word on its own).
function wrap(s, w, m) {
  if (m(s) <= w) return [s];
  const words = s.split(' ');
  const options = [];
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (m(a) > w || m(b) > w) continue;
    const dash = /[–—]$/.test(a) ? -1000 : 0;
    options.push([Math.abs(m(a) - m(b)) + dash, [a, b]]);
  }
  if (options.length) return options.sort((x, y) => x[0] - y[0])[0][1];
  // too long for two lines: fill greedily
  const lines = [];
  let line = '';
  for (const word of words) {
    const t = line ? `${line} ${word}` : word;
    if (m(t) > w && line) { lines.push(line); line = word; } else line = t;
  }
  lines.push(line);
  return lines;
}

const scratch = document.createElement('canvas').getContext('2d');
function measure(f, spacing) {
  return (s) => { scratch.font = f; scratch.letterSpacing = `${spacing}px`; return scratch.measureText(s).width; };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  return c;
}

/**
 * Compose the banner for a given width (finial to finial, css px) and painting scale k
 * (css px per painted px). Returns three canvases and the measurements hero.js needs.
 */
export function composeBanner(img, { width, k, big }) {
  const Wb = width;
  const clothW = Wb - (94 + 95) * k;               // the silk sits between the finials
  const sideL = 76 * k, sideR = 77 * k;            // the woven borders
  const pad = big ? 22 : 10;
  const textW = clothW - 2 * (sideL + pad);
  const breaks = [], meta = {};
  const textH = typeset(null, textW, big, breaks, meta);
  const hemH = 110 * k, tileH = 391 * k;
  const Lmax = textH + hemH;                       // the whole length of silk, top to the bottom rod
  const scale = Math.min(2, 4096 / Lmax);          // canvas px per css px (kept within texture limits)

  // ---- the silk
  const cloth = canvas(clothW * scale, Lmax * scale);
  const g = cloth.getContext('2d');
  g.scale(scale, scale);
  for (let y = 0; y < textH + tileH; y += tileH) {
    g.drawImage(img.cc, sideL - 1, y, clothW - sideL - sideR + 2, tileH);
    g.drawImage(img.cl, 0, y, sideL, tileH);
    g.drawImage(img.cr, clothW - sideR, y, sideR, tileH);
  }
  // the hem, melting in over the last of the silk so the join never shows
  {
    const fade = 44 * k;
    const hem = canvas(clothW * scale, hemH * scale);
    const h = hem.getContext('2d');
    h.scale(scale, scale);
    const cw = clothW - sideL - sideR, n = Math.max(1, Math.round(cw / (114 * k))), tw = cw / n;
    h.drawImage(img.hl, 0, 0, sideL, hemH);
    h.drawImage(img.hr, clothW - sideR, 0, sideR, hemH);
    for (let i = 0; i < n; i++) h.drawImage(img.hc, sideL + i * tw - 0.5, 0, tw + 1, hemH);
    h.globalCompositeOperation = 'destination-in';
    const grad = h.createLinearGradient(0, 0, 0, fade);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    h.fillStyle = grad;
    h.fillRect(0, 0, clothW, hemH);
    g.drawImage(hem, 0, Lmax - hemH, clothW, hemH);
  }
  // the silk's back, plain (what shows on the outside of the roll): one repeat, no words
  const silk = canvas(clothW * scale, tileH * scale);
  {
    const b = silk.getContext('2d');
    b.scale(scale, scale);
    b.drawImage(img.cc, sideL - 1, 0, clothW - sideL - sideR + 2, tileH);
    b.drawImage(img.cl, 0, 0, sideL, tileH);
    b.drawImage(img.cr, clothW - sideR, 0, sideR, tileH);
  }
  g.save();
  g.translate(sideL + pad, 0);
  typeset(g, textW, big);
  g.restore();

  // ---- the top rod: its two carved ends, the plain rod stretched between, the cord loop at the centre
  const topH = 236 * k;
  const top = canvas(Wb * scale, topH * scale);
  {
    const t = top.getContext('2d');
    t.scale(scale, scale);
    const l = 170 * k, r = 172 * k;
    t.drawImage(img.tc, l - 1, 0, Wb - l - r + 2, topH);
    t.drawImage(img.tl2, 0, 0, l, topH);
    t.drawImage(img.tr2, Wb - r, 0, r, topH);
    t.drawImage(img.loop, Wb / 2 - 50 * k, 0, 100 * k, topH);
  }

  // ---- the bottom rod and tassels (from just above the rod down to the tassels' tips)
  const cut = 82, botH = (320 - cut) * k;
  const bottom = canvas(Wb * scale, botH * scale);
  {
    const b = bottom.getContext('2d');
    b.scale(scale, scale);
    const l = 169 * k, r = 172 * k, cw = Wb - l - r;
    const n = Math.max(1, Math.round(cw / (114 * k))), tw = cw / n;
    for (let i = 0; i < n; i++) b.drawImage(img.bc, 0, cut, 114, 320 - cut, l + i * tw - 0.5, 0, tw + 1, botH);
    b.drawImage(img.bl, 0, cut, 169, 320 - cut, 0, 0, l, botH);
    b.drawImage(img.br, 0, cut, 172, 320 - cut, Wb - r, 0, r, botH);
    // only the rod and tassels: the silk above the rod belongs to the cloth
    b.globalCompositeOperation = 'destination-in';
    const grad = b.createLinearGradient(0, 0, 0, 16 * k);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    b.fillStyle = grad;
    b.fillRect(0, 0, Wb, botH);
  }

  return {
    top, cloth, silk, tileH, bottom, Wb, clothW, Lmax, topH, botH, breaks,
    // the Save the date button, in silk coordinates (css px from the silk's left edge and top)
    cta: { ...meta.cta, x: meta.cta.x + sideL + pad },
    rodY: (1285 - 1180 - cut) * k,   // the rod's centre, down from the top of the bottom piece
    rodR: 15 * k,                    // the rod's radius: the cloth winds onto it
  };
}
