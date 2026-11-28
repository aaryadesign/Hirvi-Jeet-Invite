// Procedural canvas textures — no image assets needed.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// antique brass, not shiny yellow
function brass(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#d8b878');
  g.addColorStop(0.4, '#a9823f');
  g.addColorStop(0.75, '#7a5a26');
  g.addColorStop(1, '#c4a060');
  return g;
}

function rosette(ctx, x, y, r, petals, fill, center = '#2a0c0a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  for (let i = 0; i < petals; i++) {
    ctx.rotate((Math.PI * 2) / petals);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.2, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = center;
  ctx.fill();
  ctx.restore();
}

/** Carved wooden palace door with brass inlay */
export function doorTexture() {
  const W = 512, H = 1024;
  const [c, ctx] = canvas(W, H);
  const base = ctx.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0, '#2c0d0a');
  base.addColorStop(0.5, '#4a1712');
  base.addColorStop(1, '#2c0d0a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  // wood grain
  for (let i = 0; i < 220; i++) {
    ctx.globalAlpha = Math.random() * 0.08;
    ctx.strokeStyle = i % 3 ? '#000' : '#7a3a22';
    ctx.lineWidth = Math.random() * 2.5;
    ctx.beginPath();
    const x = Math.random() * W;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 14, H * 0.3, x - 12, H * 0.6, x + 5, H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const b = brass(ctx, 0, 0, W, H);
  ctx.strokeStyle = b;
  ctx.fillStyle = b;

  ctx.lineWidth = 12;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(38, 38, W - 76, H - 76);
  // studs
  for (let y = 70; y < H - 50; y += 58) for (const x of [28, W - 28]) {
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  // arched jaali panel
  const ax = 70, aw = W - 140, ay = 80, ah = 360;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, ay + ah);
  ctx.lineTo(ax, ay + aw / 2);
  ctx.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0);
  ctx.lineTo(ax + aw, ay + ah);
  ctx.closePath();
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = 'rgba(8,2,2,.6)';
  ctx.fillRect(ax, ay, aw, ah);
  ctx.strokeStyle = b;
  ctx.lineWidth = 2.5;
  const s = 44;
  for (let y = ay; y < ay + ah + s; y += s) for (let x = ax; x < ax + aw + s; x += s) {
    ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  // medallion
  ctx.fillStyle = b; ctx.strokeStyle = b;
  const my = 590;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(W / 2, my, 104, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(W / 2, my, 90, 0, Math.PI * 2); ctx.stroke();
  rosette(ctx, W / 2, my, 82, 12, b);
  // lower panel
  ctx.lineWidth = 5;
  ctx.strokeRect(70, 740, W - 140, 220);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(84, 754, W - 168, 192);
  for (let i = 0; i < 3; i++) rosette(ctx, 140 + i * 116, 850, 48, 8, b);
  return toTex(c);
}

export function wallTexture() {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#1d0a08';
  ctx.fillRect(0, 0, 256, 256);
  // lime-plaster noise
  const img = ctx.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n * 0.6; img.data[i + 2] += n * 0.5;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(169,130,63,.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = 64 + i * 128, y = 64 + j * 128;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); ctx.ellipse(x, y, 50, 18, (k * Math.PI) / 4, 0, Math.PI * 2); ctx.stroke();
    }
  }
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Fine-line brass mandala (alpha) */
export function mandalaTexture() {
  const S = 1024;
  const [c, ctx] = canvas(S, S);
  ctx.translate(S / 2, S / 2);
  ctx.strokeStyle = '#c9a463';
  ctx.fillStyle = '#c9a463';
  const ring = (r, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); };
  ring(500, 2); ring(490, 0.8); ring(340, 1.5); ring(210, 1.5); ring(120, 1);
  for (let i = 0; i < 36; i++) {
    ctx.save();
    ctx.rotate((i / 36) * Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -345);
    ctx.quadraticCurveTo(34, -415, 0, -482);
    ctx.quadraticCurveTo(-34, -415, 0, -345);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -470, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 18; i++) {
    ctx.save();
    ctx.rotate((i / 18) * Math.PI * 2);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -215);
    ctx.bezierCurveTo(55, -245, 46, -305, 0, -332);
    ctx.bezierCurveTo(-46, -305, -55, -245, 0, -215);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 170, Math.sin(a) * 170, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 2; k++) {
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (k * Math.PI) / 8;
      const r = i % 2 ? 60 : 116;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  }
  return toTex(c);
}

export function glowTexture() {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,214,150,1)');
  g.addColorStop(0.2, 'rgba(255,170,80,.45)');
  g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTex(c);
}

/** A single marigold petal: scalloped tip, narrow base, veins */
export function marigoldPetalTexture() {
  const W = 128, H = 192;
  const [c, ctx] = canvas(W, H);
  ctx.beginPath();
  ctx.moveTo(W / 2, H - 6);
  ctx.bezierCurveTo(W * 0.18, H * 0.7, W * 0.04, H * 0.35, W * 0.08, H * 0.16);
  // scalloped tip
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x0 = W * 0.08 + (i / n) * W * 0.84;
    const x1 = W * 0.08 + ((i + 1) / n) * W * 0.84;
    ctx.quadraticCurveTo((x0 + x1) / 2, 2 + (i % 2) * 6, x1, H * 0.14 + (i % 2 ? 0 : 6));
  }
  ctx.bezierCurveTo(W * 0.96, H * 0.35, W * 0.82, H * 0.7, W / 2, H - 6);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, '#b8360a');
  g.addColorStop(0.35, '#e8720f');
  g.addColorStop(0.8, '#f59a1c');
  g.addColorStop(1, '#f7b03a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(150,40,0,.35)';
  ctx.lineWidth = 1.2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2, H - 8);
    ctx.quadraticCurveTo(W / 2 + i * 10, H * 0.5, W / 2 + i * 17, 8);
    ctx.stroke();
  }
  // edge darkening
  const e = ctx.createRadialGradient(W / 2, H * 0.55, W * 0.2, W / 2, H * 0.55, W * 0.75);
  e.addColorStop(0, 'rgba(0,0,0,0)');
  e.addColorStop(1, 'rgba(90,20,0,.35)');
  ctx.fillStyle = e;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  return toTex(c);
}

/** A deep red rose petal, cupped and velvety */
export function rosePetalTexture() {
  const W = 160, H = 160;
  const [c, ctx] = canvas(W, H);
  ctx.beginPath();
  ctx.moveTo(W / 2, H - 6);
  ctx.bezierCurveTo(W * 0.05, H * 0.75, W * 0.0, H * 0.2, W * 0.3, H * 0.08);
  ctx.quadraticCurveTo(W * 0.5, H * 0.2, W * 0.7, H * 0.08);
  ctx.bezierCurveTo(W, H * 0.2, W * 0.95, H * 0.75, W / 2, H - 6);
  ctx.closePath();
  const g = ctx.createRadialGradient(W / 2, H * 0.85, 4, W / 2, H * 0.5, W * 0.6);
  g.addColorStop(0, '#5a0612');
  g.addColorStop(0.5, '#8e0f1f');
  g.addColorStop(1, '#b3243a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(40,0,6,.25)';
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2, H - 6);
    ctx.quadraticCurveTo(W / 2 + i * 9, H * 0.5, W / 2 + i * 15, 10);
    ctx.stroke();
  }
  ctx.restore();
  return toTex(c);
}
