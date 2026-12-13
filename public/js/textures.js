// Procedural low-res textures, painted on canvases (PS1 VRAM-friendly sizes).
import { nearestTex } from './ps1.js';

let seed = 1234;
export function srand(s) { seed = s >>> 0 || 1; }
export function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function hex(c) { return typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c; }
function shade(hexc, f) {
  const c = hex(hexc).replace('#', '');
  const n = parseInt(c, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, r * f)); g = Math.max(0, Math.min(255, g * f)); b = Math.max(0, Math.min(255, b * f));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export { shade };

const cache = {};
function memo(key, fn) { return cache[key] || (cache[key] = fn()); }

export function grassTex() {
  return memo('grass', () => {
    const c = cv(64, 64), g = c.getContext('2d');
    srand(7);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 900; i++) {
      const v = 0.82 + rnd() * 0.3;
      g.fillStyle = `rgb(${(v * 235) | 0},${(v * 255) | 0},${(v * 225) | 0})`;
      g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1 + (rnd() * 2 | 0));
    }
    return nearestTex(c, true);
  });
}

export function roughGrassTex() {
  return memo('rough', () => {
    const c = cv(64, 64), g = c.getContext('2d');
    srand(9);
    g.fillStyle = '#e8f0e0'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 1400; i++) {
      const v = 0.65 + rnd() * 0.45;
      g.fillStyle = `rgb(${(v * 220) | 0},${(v * 250) | 0},${(v * 200) | 0})`;
      g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 2 + (rnd() * 3 | 0));
    }
    for (let i = 0; i < 14; i++) { // daisies
      g.fillStyle = rnd() < 0.5 ? '#ffffff' : '#ffe27a';
      g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1);
    }
    return nearestTex(c, true);
  });
}

export function leafTex(base = '#3f7a32') {
  return memo('leaf' + base, () => {
    const c = cv(64, 64), g = c.getContext('2d');
    srand(11);
    g.fillStyle = shade(base, 0.8); g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) {
      const v = 0.55 + rnd() * 0.8;
      g.fillStyle = shade(base, v);
      const x = rnd() * 64, y = rnd() * 64, r = 1 + rnd() * 3;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    return nearestTex(c, true);
  });
}

export function barkTex() {
  return memo('bark', () => {
    const c = cv(16, 32), g = c.getContext('2d');
    srand(3);
    g.fillStyle = '#5a4230'; g.fillRect(0, 0, 16, 32);
    for (let i = 0; i < 40; i++) { g.fillStyle = shade('#5a4230', 0.6 + rnd() * 0.7); g.fillRect((rnd() * 16) | 0, (rnd() * 32) | 0, 1, 3 + (rnd() * 6 | 0)); }
    return nearestTex(c, true);
  });
}

export function woodTex(base = '#8a5a32') {
  return memo('wood' + base, () => {
    const c = cv(32, 32), g = c.getContext('2d');
    srand(5);
    g.fillStyle = base; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) {
      g.fillStyle = shade(base, 0.6); g.fillRect(0, y, 32, 1);
      for (let i = 0; i < 18; i++) { g.fillStyle = shade(base, 0.8 + rnd() * 0.4); g.fillRect((rnd() * 32) | 0, y + 1 + (rnd() * 7 | 0), 3 + (rnd() * 8 | 0), 1); }
    }
    return nearestTex(c, true);
  });
}

export function roofTex(base = '#7a3a2a') {
  return memo('roof' + base, () => {
    const c = cv(32, 32), g = c.getContext('2d');
    srand(8);
    g.fillStyle = base; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) {
      const off = (y / 4) % 2 ? 2 : 0;
      for (let x = -4; x < 32; x += 4) {
        g.fillStyle = shade(base, 0.8 + rnd() * 0.4);
        g.fillRect(x + off, y, 3, 3);
      }
    }
    return nearestTex(c, true);
  });
}

// Building facade: walls with windows. kind: 'weather'|'stone'|'brick'|'tudor'|'render'
export function facadeTex(kind, opts = {}) {
  const key = 'fac' + kind + JSON.stringify(opts);
  return memo(key, () => {
    const c = cv(64, 64), g = c.getContext('2d');
    srand(21);
    const wall = opts.wall || ({ weather: '#efeee6', stone: '#c9bda4', brick: '#9a4b36', tudor: '#efe8d6', render: '#e9dcc4', shed: '#6a4a2c' }[kind]);
    g.fillStyle = wall; g.fillRect(0, 0, 64, 64);
    if (kind === 'weather' || kind === 'shed') {
      for (let y = 0; y < 64; y += 4) { g.fillStyle = shade(wall, 0.82); g.fillRect(0, y, 64, 1); }
    } else if (kind === 'stone') {
      for (let y = 0; y < 64; y += 6) for (let x = (y / 6) % 2 * 5; x < 64; x += 10) { g.fillStyle = shade(wall, 0.85 + rnd() * 0.25); g.fillRect(x, y, 9, 5); }
    } else if (kind === 'brick') {
      for (let y = 0; y < 64; y += 4) for (let x = (y / 4) % 2 * 4; x < 64; x += 8) { g.fillStyle = shade(wall, 0.85 + rnd() * 0.3); g.fillRect(x, y, 7, 3); }
    } else if (kind === 'tudor') {
      g.fillStyle = '#2a1e16';
      g.fillRect(0, 0, 64, 3); g.fillRect(0, 30, 64, 3); g.fillRect(0, 61, 64, 3);
      for (let x = 0; x < 64; x += 16) { g.fillRect(x, 0, 3, 64); }
      g.beginPath(); g.lineWidth = 2; g.strokeStyle = '#2a1e16'; g.moveTo(3, 33); g.lineTo(16, 61); g.moveTo(29, 33); g.lineTo(16, 61); g.stroke();
    }
    if (!opts.noWindow) {
      // window
      const wx = 20, wy = 14, ww = 24, wh = 30;
      const lit = opts.lit;
      g.fillStyle = opts.frame || '#f5f3ea'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const grd = g.createLinearGradient(0, wy, 0, wy + wh);
      if (lit) { grd.addColorStop(0, '#ffe7a0'); grd.addColorStop(1, '#f3b54a'); }
      else { grd.addColorStop(0, '#8fb2c8'); grd.addColorStop(1, '#2a3a4a'); }
      g.fillStyle = grd; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = opts.frame || '#f5f3ea'; g.fillRect(wx + ww / 2 - 1, wy, 2, wh); g.fillRect(wx, wy + wh / 2 - 1, ww, 2);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(wx + 2, wy + 2, 3, 8);
      if (opts.sill !== false) { g.fillStyle = shade(wall, 0.7); g.fillRect(wx - 3, wy + wh + 2, ww + 6, 3); }
    }
    return nearestTex(c, true);
  });
}

export function doorTex() {
  return memo('door', () => {
    const c = cv(32, 64), g = c.getContext('2d');
    g.fillStyle = '#efeee6'; g.fillRect(0, 0, 32, 64);
    g.fillStyle = '#2d4a33'; g.fillRect(4, 8, 24, 56);
    g.fillStyle = '#233a28'; g.fillRect(7, 12, 8, 20); g.fillRect(17, 12, 8, 20); g.fillRect(7, 36, 8, 24); g.fillRect(17, 36, 8, 24);
    g.fillStyle = '#d4b04a'; g.fillRect(23, 36, 2, 2);
    return nearestTex(c);
  });
}

// Perimeter advertising boards
const SPONSORS = [
  ['PRO CROQUET LEAGUE', '#14361f', '#f4e7b8'],
  ['IVEY & SONS MALLETS', '#6b1d1d', '#f7e9c8'],
  ["HOOPSMITH IRONWORKS", '#1d2b4a', '#e6e6e6'],
  ['LEMON BARLEY WATER', '#f2d43a', '#2c4a1a'],
  ['CUCUMBER SANDWICH CO.', '#e8f2df', '#2f6b2a'],
  ['THE GILDED MALLET', '#121212', '#e8c25a'],
  ['ROQUET RADIO 94.5', '#c8461d', '#ffffff'],
  ['STRAWBERRIES & CREAM', '#f6f0f0', '#c22a2a'],
];
export function bannerTex(i) {
  const s = SPONSORS[i % SPONSORS.length];
  return memo('ban' + i, () => {
    const c = cv(128, 16), g = c.getContext('2d');
    g.fillStyle = s[1]; g.fillRect(0, 0, 128, 16);
    g.fillStyle = s[2];
    g.font = 'bold 11px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s[0], 64, 8.5, 122);
    g.fillRect(0, 0, 128, 1); g.fillRect(0, 15, 128, 1);
    return nearestTex(c);
  });
}
export const SPONSOR_COUNT = SPONSORS.length;

export function ballTex(color) {
  return memo('ball' + color, () => {
    const c = cv(32, 16), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 32, 16);
    // milled grip pattern
    g.fillStyle = shade(color, 0.72);
    for (let x = 0; x < 32; x += 4) g.fillRect(x, 0, 1, 16);
    for (let y = 2; y < 16; y += 4) g.fillRect(0, y, 32, 1);
    g.fillStyle = shade(color, 1.25);
    g.fillRect(6, 3, 2, 2); g.fillRect(22, 10, 2, 2);
    return nearestTex(c, true);
  });
}

export function skyTex(top, mid, horizon, clouds = 0.5, cloudColor = '#ffffff', stars = false, seedN = 1) {
  const key = 'sky' + top + mid + horizon + clouds + cloudColor + stars;
  return memo(key, () => {
    const W = 256, H = 128;
    const c = cv(W, H), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, top); grd.addColorStop(0.55, mid); grd.addColorStop(0.98, horizon); grd.addColorStop(1, horizon);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    srand(seedN * 99);
    if (stars) {
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.7})`; g.fillRect((rnd() * W) | 0, (rnd() * H * 0.7) | 0, 1, 1); }
    }
    // clouds: clusters of soft ellipses
    const n = Math.round(clouds * 22);
    for (let i = 0; i < n; i++) {
      const cx = rnd() * W, cy = 20 + rnd() * 70, s = 6 + rnd() * 14;
      for (let k = 0; k < 7; k++) {
        const x = cx + (rnd() - 0.5) * s * 3, y = cy + (rnd() - 0.5) * s * 0.6;
        const r = s * (0.5 + rnd() * 0.6);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, cloudColor);
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = 0.55;
        g.fillStyle = rg;
        g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.7, 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
    const t = nearestTex(c, true);
    return t;
  });
}

export function treelineTex(col = '#2f5a2a') {
  return memo('tl' + col, () => {
    const W = 256, H = 64;
    const c = cv(W, H), g = c.getContext('2d');
    srand(42);
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, r = 6 + rnd() * 14, y = H - r * (0.8 + rnd() * 1.6);
      g.fillStyle = shade(col, 0.7 + rnd() * 0.5);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillRect(x - r, y, r * 2, H - y);
      g.beginPath(); g.arc(x + W, y, r, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x - W, y, r, 0, Math.PI * 2); g.fill();
    }
    // poplars
    for (let i = 0; i < 10; i++) {
      const x = rnd() * W, h = 30 + rnd() * 25;
      g.fillStyle = shade(col, 0.6 + rnd() * 0.3);
      g.beginPath(); g.ellipse(x, H - h / 2, 4, h / 2, 0, 0, Math.PI * 2); g.fill();
    }
    return nearestTex(c, true);
  });
}

export function hillTex(col) {
  return memo('hill' + col, () => {
    const W = 256, H = 32;
    const c = cv(W, H), g = c.getContext('2d');
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const y = 10 + Math.sin(x / W * Math.PI * 4) * 6 + Math.sin(x / W * Math.PI * 10 + 1) * 3;
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.fill();
    return nearestTex(c, true);
  });
}

export function stripeTex(a, b, n = 8) {
  return memo('str' + a + b + n, () => {
    const c = cv(32, 8), g = c.getContext('2d');
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 32 / n, 0, 32 / n, 8); }
    return nearestTex(c, true);
  });
}

export function radialTex() {
  return memo('radial', () => {
    const c = cv(32, 32), g = c.getContext('2d');
    const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
    const t = nearestTex(c);
    return t;
  });
}

export function shadowTex() {
  return memo('shadow', () => {
    const c = cv(16, 16), g = c.getContext('2d');
    const rg = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    rg.addColorStop(0, 'rgba(0,0,0,0.75)'); rg.addColorStop(0.6, 'rgba(0,0,0,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 16, 16);
    return nearestTex(c);
  });
}

// --- Character textures ---------------------------------------------------
export function faceTex(look) {
  return memo('face' + JSON.stringify(look), () => {
    const c = cv(32, 32), g = c.getContext('2d');
    const skin = look.skin;
    g.fillStyle = skin; g.fillRect(0, 0, 32, 32);
    // cheek shading
    g.fillStyle = shade(skin, 0.88); g.fillRect(0, 0, 3, 32); g.fillRect(29, 0, 3, 32);
    const hair = look.hair;
    // hairline
    if (look.hairStyle !== 'bald') {
      g.fillStyle = hair;
      if (look.hairStyle === 'ivey') {
        g.fillRect(0, 0, 32, 5); g.fillRect(0, 5, 4, 4); g.fillRect(28, 5, 4, 4);
        g.fillStyle = look.hairSide || hair; g.fillRect(0, 7, 2, 8); g.fillRect(30, 7, 2, 8);
      } else if (look.hairStyle === 'long' || look.hairStyle === 'bun') {
        g.fillRect(0, 0, 32, 6); g.fillRect(0, 6, 5, 14); g.fillRect(27, 6, 5, 14);
      } else if (look.hairStyle === 'swoop') {
        g.fillRect(0, 0, 32, 6); g.fillRect(14, 6, 14, 3);
      } else {
        g.fillRect(0, 0, 32, 5); g.fillRect(0, 5, 3, 5); g.fillRect(29, 5, 3, 5);
      }
    } else {
      g.fillStyle = look.hair; g.fillRect(0, 9, 2, 8); g.fillRect(30, 9, 2, 8);
    }
    // brows
    const brow = look.beard && look.hairStyle === 'ivey' ? '#5a4636' : shade(look.hairStyle === 'bald' ? '#8a7a6a' : hair, 0.8);
    g.fillStyle = brow;
    g.fillRect(7, 11, 7, 2); g.fillRect(18, 11, 7, 2);
    // eyes
    g.fillStyle = '#ffffff'; g.fillRect(8, 14, 5, 3); g.fillRect(19, 14, 5, 3);
    g.fillStyle = look.eye || '#4a3424'; g.fillRect(10, 14, 2, 3); g.fillRect(21, 14, 2, 3);
    if (look.shades) { g.fillStyle = '#0c0c0c'; g.fillRect(6, 13, 9, 5); g.fillRect(17, 13, 9, 5); g.fillRect(15, 14, 2, 1); g.fillStyle = '#5a6a8a'; g.fillRect(7, 14, 2, 1); g.fillRect(18, 14, 2, 1); }
    // nose
    g.fillStyle = shade(skin, 0.78); g.fillRect(15, 15, 2, 6); g.fillRect(14, 20, 4, 1);
    // mouth
    g.fillStyle = shade(skin, 0.6); g.fillRect(12, 25, 8, 1);
    if (look.moustache) { g.fillStyle = look.moustache; g.fillRect(9, 22, 14, 2); g.fillRect(8, 23, 3, 2); g.fillRect(21, 23, 3, 2); }
    if (look.beard) {
      // salt-and-pepper beard & moustache
      srand(17);
      const bx = (x, y, w, h) => {
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
          const r = rnd();
          g.fillStyle = r < 0.45 ? look.beard : r < 0.75 ? shade(look.beard, 1.25) : (look.beardDark || shade(look.beard, 0.6));
          g.fillRect(xx, yy, 1, 1);
        }
      };
      bx(10, 22, 12, 2);            // moustache
      bx(9, 23, 2, 3); bx(21, 23, 2, 3);
      bx(3, 20, 3, 6); bx(26, 20, 3, 6); // cheeks
      bx(4, 26, 24, 6);             // chin
      bx(6, 24, 4, 3); bx(22, 24, 4, 3);
      g.fillStyle = shade(skin, 0.55); g.fillRect(12, 25, 8, 1);
      g.fillStyle = '#b97a6a'; g.fillRect(13, 26, 6, 1);
    }
    if (look.glasses && !look.rectGlasses) {
      g.fillStyle = look.glasses;
      g.strokeStyle = look.glasses; g.lineWidth = 1;
      g.strokeRect(6.5, 12.5, 8, 6); g.strokeRect(17.5, 12.5, 8, 6); g.fillRect(14, 14, 4, 1);
    }
    return nearestTex(c);
  });
}

export function hairTex(look, side = false) {
  return memo('hair' + look.hair + (look.hairSide || '') + look.hairStyle + side + (look.skin), () => {
    const c = cv(16, 16), g = c.getContext('2d');
    srand(31);
    if (look.hairStyle === 'bald' && !side) {
      g.fillStyle = look.skin; g.fillRect(0, 0, 16, 16);
      g.fillStyle = look.hair; g.fillRect(0, 10, 16, 6);
      return nearestTex(c);
    }
    const base = side && look.hairSide ? look.hairSide : look.hair;
    g.fillStyle = base; g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 50; i++) { g.fillStyle = shade(base, 0.75 + rnd() * 0.5); g.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 2); }
    if (side) {
      // ear
      g.fillStyle = look.skin; g.fillRect(6, 7, 4, 6); g.fillStyle = shade(look.skin, 0.8); g.fillRect(7, 8, 2, 4);
      if (look.hairStyle === 'bald') { g.fillStyle = look.skin; g.fillRect(0, 0, 16, 6); }
      if (look.beard) {
        for (let y = 12; y < 16; y++) for (let x = 0; x < 16; x++) { const r = rnd(); g.fillStyle = r < 0.5 ? look.beard : (look.beardDark || '#444'); g.fillRect(x, y, 1, 1); }
      } else if (!['long', 'bun'].includes(look.hairStyle)) {
        g.fillStyle = look.skin; g.fillRect(0, 12, 16, 4);
      }
    }
    return nearestTex(c);
  });
}

export function torsoTex(look) {
  return memo('torso' + JSON.stringify(look), () => {
    const c = cv(32, 32), g = c.getContext('2d');
    if (look.coat) {
      g.fillStyle = look.top; g.fillRect(0, 0, 32, 32);
      srand(4);
      for (let i = 0; i < 60; i++) { g.fillStyle = shade(look.top, 0.8 + rnd() * 0.6); g.fillRect((rnd() * 32) | 0, (rnd() * 32) | 0, 1, 1); }
      // shirt V and lapels
      g.fillStyle = look.shirt; g.beginPath(); g.moveTo(11, 0); g.lineTo(21, 0); g.lineTo(16, 13); g.fill();
      g.fillStyle = shade(look.top, 1.8);
      g.beginPath(); g.moveTo(10, 0); g.lineTo(13, 0); g.lineTo(16, 13); g.lineTo(14, 15); g.fill();
      g.beginPath(); g.moveTo(22, 0); g.lineTo(19, 0); g.lineTo(16, 13); g.lineTo(18, 15); g.fill();
      g.fillStyle = shade(look.top, 1.5); g.fillRect(16, 15, 1, 17);
      g.fillStyle = '#3a3a40'; g.fillRect(13, 18, 2, 2); g.fillRect(13, 25, 2, 2);
      return nearestTex(c);
    }
    g.fillStyle = look.top; g.fillRect(0, 0, 32, 32);
    if (look.collar) { g.fillStyle = '#ffffff'; g.fillRect(13, 0, 6, 3); }
    if (look.vest) {
      g.fillStyle = look.vest;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(11, 0); g.lineTo(16, 12); g.lineTo(21, 0); g.lineTo(32, 0); g.lineTo(32, 32); g.lineTo(0, 32); g.fill();
      // cable knit
      g.fillStyle = shade(look.vest, 0.75);
      for (let x = 3; x < 32; x += 7) for (let y = 14; y < 30; y += 3) g.fillRect(x + ((y / 3) % 2), y, 2, 1);
      g.fillStyle = '#ffffff'; g.fillRect(0, 29, 32, 1); g.fillRect(11, 0, 1, 1);
      g.fillStyle = shade(look.vest, 1.4);
      g.fillRect(0, 30, 32, 2);
    } else {
      g.fillStyle = shade(look.top, 0.85); g.fillRect(15, 3, 1, 29);
      g.fillStyle = shade(look.top, 0.7); g.fillRect(14, 8, 1, 1); g.fillRect(14, 15, 1, 1); g.fillRect(14, 22, 1, 1);
    }
    return nearestTex(c);
  });
}

export function glassesTex(col, sun) {
  return memo('glasses' + col + sun, () => {
    const c = cv(32, 8), g = c.getContext('2d');
    g.clearRect(0, 0, 32, 8);
    g.fillStyle = col;
    // rectangular frames
    g.fillRect(1, 1, 13, 2); g.fillRect(1, 1, 2, 6); g.fillRect(12, 1, 2, 6); g.fillRect(1, 6, 13, 1);
    g.fillRect(18, 1, 13, 2); g.fillRect(18, 1, 2, 6); g.fillRect(29, 1, 2, 6); g.fillRect(18, 6, 13, 1);
    g.fillRect(14, 2, 4, 1);
    g.fillStyle = 'rgba(190,220,235,0.0)';
    return nearestTex(c);
  });
}

export function scoreboardCanvas() { return cv(128, 64); }

export function flagTex(color) {
  return memo('flag' + color, () => {
    const c = cv(16, 16), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 16, 16);
    g.fillStyle = shade(color, 0.8); g.fillRect(0, 12, 16, 4);
    return nearestTex(c);
  });
}

export function plaqueTex(text, bg = '#14361f', fg = '#f4e7b8') {
  return memo('plq' + text + bg, () => {
    const c = cv(128, 32), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 128, 32);
    g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(3, 3, 122, 26);
    g.fillStyle = fg; g.font = 'bold 14px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 17, 116);
    return nearestTex(c);
  });
}
