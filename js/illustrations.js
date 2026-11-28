// Getekende "foto's" voor bibliotheek-items, volledig offline gemaakt in SVG.
// view 'habit'  = de hele plant / het object
// view 'detail' = close-up van bloem of blad (bij materiaal: bovenaanzicht)
//
// Alle kleuren gaan eerst door safeColor (ze kunnen door de gebruikster gekozen zijn).

import { safeColor } from './util.js';

let uid = 0;

function rng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// amt -1..1: donkerder (negatief) of lichter (positief)
function shade(hex, amt) {
  let c = hex.slice(1);
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const n = parseInt(c, 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

const f = n => Math.round(n * 10) / 10;

function colorsOf(item) {
  const a = item.art || {};
  const flowers = (item.flowerColors || []).map(c => safeColor(c, null)).filter(Boolean);
  return {
    F: safeColor(a.foliage, '#6f9a58'),
    Fl: safeColor(a.flower, flowers[0] || '#e58fb5'),
    flowers: flowers.length ? flowers : [safeColor(a.flower, '#e58fb5')],
    T: safeColor(a.trunk, '#7a5a43'),
    C: safeColor(item.color, '#c4825a'),
  };
}

/** Geeft SVG-tekst terug. */
export function illustrationSVG(item, view) {
  const r = rng((item.id || '') + view + (item.art?.form || ''));
  const c = colorsOf(item);
  const id = 'il' + (++uid);
  const form = item.art?.form || 'mound';
  const detail = item.art?.detail || 'leaf';
  const body = view === 'detail' ? detailArt(detail, form, item, c, r, id) : habitArt(form, item, c, r, id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img">${body}</svg>`;
}

// ====================================================================
// Hele plant / object
// ====================================================================

function scene(id, content) {
  return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e4ecdc"/><stop offset="1" stop-color="#f8f3e8"/></linearGradient></defs>
    <rect width="400" height="300" fill="url(#${id}s)"/>
    <circle cx="335" cy="55" r="26" fill="#fbf0cf" opacity=".9"/>
    <ellipse cx="200" cy="305" rx="320" ry="52" fill="#d9c9a5"/>
    <ellipse cx="200" cy="300" rx="260" ry="34" fill="#cdbb94" opacity=".5"/>
    ${content}`;
}

const BASE = 262;

function habitArt(form, item, c, r, id) {
  switch (form) {
    case 'spikes': return scene(id, spikes(c, r));
    case 'grass': return scene(id, grass(c, r));
    case 'fern': return scene(id, fern(c, r));
    case 'shrub': return scene(id, shrub(c, r, item));
    case 'tulip': return scene(id, tulips(c, r));
    case 'daisy': return scene(id, daisies(c, r, item));
    case 'single': return scene(id, daisies(c, r, item, true));
    case 'globe': return scene(id, globes(c, r));
    case 'climber': return scene(id, climber(c, r, item));
    case 'hedge': return scene(id, hedge(c, r));
    case 'trailing': return scene(id, trailing(c, r));
    case 'tree': return scene(id, tree(c, r, item));
    case 'maple': return scene(id, maple(c, r, item));
    case 'birch': return scene(id, birch(c, r));
    case 'pot': return scene(id, pot(c, r));
    case 'planter': return scene(id, planter(c, r));
    case 'birdbath': return scene(id, birdbath(c, r));
    case 'bench': return scene(id, bench(c));
    case 'compost': return scene(id, compost(c, r));
    default: return scene(id, mound(c, r, item));
  }
}

function dome(r, n, cx, rx, ry, rmin, rmax, col, base = BASE) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI * r(), d = Math.sqrt(r());
    pts.push([cx + Math.cos(a) * rx * d, base - Math.sin(a) * ry * d, rmin + r() * (rmax - rmin)]);
  }
  pts.sort((p, q) => p[1] - q[1]);
  return pts.map(([x, y, s]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s)}" fill="${shade(col, (r() - .5) * .35)}"/>`).join('');
}

function leafPath(len, wid) {
  return `M0 0Q${f(wid)} ${f(-len * .4)} 0 ${f(-len)}Q${f(-wid)} ${f(-len * .4)} 0 0Z`;
}

function mound(c, r, item) {
  let s = '';
  if (item.art?.detail === 'smallleaf') {
    s += dome(r, 150, 200, 110, 115, 13, 22, c.F);
  } else {
    for (let i = 0; i < 24; i++) {
      const a = -170 + (i / 23) * 160 + (r() - .5) * 12;
      const len = 80 + r() * 40;
      const col = shade(c.F, (r() - .5) * .3);
      s += `<g transform="translate(${f(200 + (r() - .5) * 30)} ${BASE}) rotate(${f(a + 90)})">
        <path d="${leafPath(len, 26 + r() * 10)}" fill="${col}"/>
        <path d="M0 0L0 ${f(-len * .92)}" stroke="${shade(col, .35)}" stroke-width="1.5"/></g>`;
    }
    if (item.bloomMonths?.length) {
      for (let i = 0; i < 5; i++) {
        const x = 150 + i * 25 + (r() - .5) * 10, top = 90 + r() * 30;
        s += `<path d="M${f(x)} ${BASE - 40}L${f(x)} ${f(top)}" stroke="${shade(c.F, -.2)}" stroke-width="2"/>`;
        for (let k = 0; k < 5; k++) s += `<ellipse cx="${f(x + 5)}" cy="${f(top + k * 9)}" rx="4" ry="6" fill="${c.Fl}"/>`;
      }
    }
  }
  return s;
}

function spikes(c, r) {
  let s = dome(r, 30, 200, 100, 45, 10, 16, c.F);
  for (let i = 0; i < 28; i++) {
    const bx = 200 + (r() - .5) * 150;
    const tx = bx + (bx - 200) * .5 + (r() - .5) * 30, ty = 70 + r() * 60;
    s += `<path d="M${f(bx)} ${BASE - 20}L${f(tx)} ${f(ty)}" stroke="${shade(c.F, -.15)}" stroke-width="2"/>`;
    for (let k = 0; k < 7; k++) {
      const t = k / 7;
      const x = tx + (bx - tx) * t * .35, y = ty + (BASE - ty) * t * .35;
      s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="4.5" ry="6.5" fill="${shade(c.Fl, (r() - .5) * .3)}"/>`;
    }
  }
  return s;
}

function grass(c, r) {
  let s = '';
  for (let i = 0; i < 70; i++) {
    const bx = 200 + (r() - .5) * 60;
    const tx = 200 + (r() - .5) * 330;
    const ty = 50 + Math.abs(tx - 200) * .45 + r() * 50;
    const cx = bx + (tx - bx) * .15, cy = ty - 10;
    s += `<path d="M${f(bx)} ${BASE}Q${f(cx)} ${f(cy)} ${f(tx)} ${f(ty)}" fill="none" stroke="${shade(c.F, (r() - .5) * .4)}" stroke-width="${f(1.5 + r() * 2)}" stroke-linecap="round"/>`;
    if (i % 4 === 0) {
      s += `<ellipse cx="${f(tx)}" cy="${f(ty)}" rx="7" ry="20" transform="rotate(${f((tx - 200) * .15)} ${f(tx)} ${f(ty)})" fill="${c.Fl}" opacity=".85"/>`;
    }
  }
  return s;
}

function frond(len, col, scale = 1) {
  let s = `<path d="M0 0Q8 ${f(-len / 2)} 0 ${f(-len)}" stroke="${shade(col, -.25)}" stroke-width="${2 * scale}" fill="none"/>`;
  for (let t = .08; t < .97; t += .07) {
    const w = (30 * (1 - t) + 5) * scale, y = -len * t;
    s += `<ellipse cx="${f(w / 2 + 2)}" cy="${f(y)}" rx="${f(w / 2)}" ry="${f(4.5 * scale)}" fill="${col}" transform="rotate(-18 ${f(w / 2 + 2)} ${f(y)})"/>`;
    s += `<ellipse cx="${f(-w / 2 - 2)}" cy="${f(y)}" rx="${f(w / 2)}" ry="${f(4.5 * scale)}" fill="${col}" transform="rotate(18 ${f(-w / 2 - 2)} ${f(y)})"/>`;
  }
  return s;
}

function fern(c, r) {
  let s = '';
  for (let i = 0; i < 11; i++) {
    const a = -70 + i * 14 + (r() - .5) * 8;
    s += `<g transform="translate(200 ${BASE}) rotate(${f(a)})">${frond(140 + r() * 40, shade(c.F, (r() - .5) * .3))}</g>`;
  }
  return s;
}

function shrub(c, r, item) {
  let s = dome(r, 80, 200, 150, 170, 18, 30, c.F);
  const det = item.art?.detail;
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * (.1 + r() * .8), d = .3 + r() * .65;
    const x = 200 + Math.cos(a) * 140 * d, y = BASE - 15 - Math.sin(a) * 150 * d;
    const col = c.flowers[i % c.flowers.length];
    if (det === 'spike') {
      s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="8" ry="24" transform="rotate(${f((x - 200) * .25)} ${f(x)} ${f(y)})" fill="${col}"/>`;
    } else if (det === 'rose') {
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="11" fill="${col}"/><circle cx="${f(x)}" cy="${f(y)}" r="5" fill="${shade(col, -.25)}"/>`;
    } else {
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(13 + r() * 6)}" fill="${col}"/><circle cx="${f(x - 4)}" cy="${f(y - 4)}" r="6" fill="${shade(col, .3)}"/>`;
    }
  }
  return s;
}

function tulipHead(x, y, col, sc = 1) {
  return `<path d="M${f(x - 13 * sc)} ${f(y)}Q${f(x - 15 * sc)} ${f(y - 26 * sc)} ${f(x)} ${f(y - 32 * sc)}Q${f(x + 15 * sc)} ${f(y - 26 * sc)} ${f(x + 13 * sc)} ${f(y)}Q${f(x)} ${f(y + 8 * sc)} ${f(x - 13 * sc)} ${f(y)}Z" fill="${col}"/>
    <path d="M${f(x)} ${f(y + 3 * sc)}Q${f(x - 6 * sc)} ${f(y - 14 * sc)} ${f(x)} ${f(y - 30 * sc)}" stroke="${shade(col, -.2)}" stroke-width="${1.5 * sc}" fill="none"/>`;
}

function tulips(c, r) {
  let s = '';
  for (let i = 0; i < 8; i++) {
    const x = 130 + i * 20 + (r() - .5) * 8;
    s += `<g transform="translate(${f(x)} ${BASE}) rotate(${f((r() - .5) * 50)})"><path d="${leafPath(70 + r() * 20, 11)}" fill="${shade(c.F, (r() - .5) * .2)}"/></g>`;
  }
  for (let i = 0; i < 9; i++) {
    const x = 125 + i * 19 + (r() - .5) * 10, top = 115 + r() * 40;
    s += `<path d="M${f(x)} ${BASE}L${f(x + (r() - .5) * 10)} ${f(top)}" stroke="${shade(c.F, -.1)}" stroke-width="3"/>`;
    s += tulipHead(x, top, c.flowers[i % c.flowers.length]);
  }
  return s;
}

function daisyHead(x, y, R, col, center, petals = 14, layers = 1) {
  let s = '';
  for (let l = 0; l < layers; l++) {
    const rr = R * (1 - l * .28), pc = shade(col, l * .12);
    for (let k = 0; k < petals; k++) {
      const a = (k + l * .5) * 360 / petals;
      s += `<ellipse cx="${f(x)}" cy="${f(y - rr * .55)}" rx="${f(rr * .2)}" ry="${f(rr * .5)}" fill="${pc}" transform="rotate(${f(a)} ${f(x)} ${f(y)})"/>`;
    }
  }
  return s + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * .3)}" fill="${center}"/>`;
}

function isYellow(hex) {
  const n = parseInt(hex.slice(1).length === 3 ? hex.slice(1).split('').map(x => x + x).join('') : hex.slice(1), 16);
  return (n >> 16) > 200 && ((n >> 8) & 255) > 160 && (n & 255) < 110;
}

function daisies(c, r, item, single = false) {
  const tall = item.height >= 150 && !single;
  const n = tall ? 3 : single || item.height >= 110 ? 9 : 6;
  const R = tall ? 36 : n === 9 ? (single ? 18 : 16) : 24;
  const layers = n === 6 ? 3 : 1;
  const center = isYellow(c.Fl) ? '#5a3d22' : '#f0c64a';
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = 200 + (i - (n - 1) / 2) * (tall ? 75 : n === 9 ? 28 : 40) + (r() - .5) * 12;
    const y = (tall ? 70 : 85) + r() * 60;
    s += `<path d="M${f(x + (r() - .5) * 20)} ${BASE}Q${f(x + 8)} ${f((y + BASE) / 2)} ${f(x)} ${f(y)}" stroke="${shade(c.F, -.1)}" stroke-width="${tall ? 6 : 3}" fill="none"/>`;
    for (let k = 0; k < (tall ? 4 : 2); k++) {
      const ly = y + 40 + k * 35, side = k % 2 ? 1 : -1;
      s += `<g transform="translate(${f(x)} ${f(ly)}) rotate(${side * 60})"><path d="${leafPath(tall ? 40 : 24, tall ? 16 : 7)}" fill="${c.F}"/></g>`;
    }
  }
  for (let i = 0; i < n; i++) {
    // koppen apart, zodat ze boven de stelen liggen
    const rr = rng(item.id + 'head' + i);
    const x = 200 + (i - (n - 1) / 2) * (tall ? 75 : n === 9 ? 28 : 40) + (rr() - .5) * 6;
    const y = (tall ? 70 : 85) + rr() * 60;
    s += daisyHead(x, y, R, c.flowers[i % c.flowers.length], center, 14, layers);
  }
  return s;
}

// Lange stelen met bolronde hoofdjes (sierui, kogeldistel, Afrikaanse lelie).
function globes(c, r) {
  let s = '';
  for (let i = 0; i < 12; i++) {
    s += `<g transform="translate(${f(165 + r() * 70)} ${BASE}) rotate(${f((r() - .5) * 100)})"><path d="${leafPath(45 + r() * 35, 9)}" fill="${shade(c.F, (r() - .5) * .2)}"/></g>`;
  }
  for (let i = 0; i < 5; i++) {
    const x = 110 + i * 45 + (r() - .5) * 14, y = 70 + r() * 60, R = 22 + r() * 8;
    s += `<path d="M${f(x + (r() - .5) * 24)} ${BASE}Q${f(x + 6)} ${f((y + BASE) / 2)} ${f(x)} ${f(y)}" stroke="${shade(c.F, -.1)}" stroke-width="3" fill="none"/>`;
    const col = c.flowers[i % c.flowers.length];
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" fill="${shade(col, -.18)}"/>`;
    for (let k = 0; k < 28; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * .92;
      s += `<circle cx="${f(x + Math.cos(a) * d)}" cy="${f(y + Math.sin(a) * d)}" r="${f(2.5 + r() * 2.5)}" fill="${shade(col, (r() - .3) * .4)}"/>`;
    }
  }
  return s;
}

// Klimplant tegen een houten rek.
function climber(c, r, item) {
  const wood = '#b08a62';
  let s = '';
  for (const x of [130, 200, 270]) s += `<rect x="${x - 4}" y="38" width="8" height="${BASE - 38}" fill="${wood}"/>`;
  for (let y = 58; y < BASE - 10; y += 46) s += `<rect x="116" y="${y}" width="168" height="6" fill="${shade(wood, -.12)}"/>`;
  for (let k = 0; k < 4; k++) {
    let x = 145 + k * 36, d = `M${x} ${BASE}`;
    for (let y = BASE - 20; y > 45; y -= 20) {
      x = Math.max(118, Math.min(282, x + (r() - .5) * 40));
      d += `L${f(x)} ${y}`;
    }
    s += `<path d="${d}" stroke="${shade(c.F, -.35)}" stroke-width="2.5" fill="none" stroke-linejoin="round"/>`;
  }
  s += blob(r, 80, 200, 150, 88, 108, 8, 15, c.F);
  const det = item.art?.detail;
  if (det === 'fruit') {
    for (let i = 0; i < 6; i++) {
      const x = 135 + r() * 130, y = 90 + r() * 140;
      for (let k = 0; k < 10; k++) {
        const row = k < 4 ? 0 : k < 7 ? 1 : k < 9 ? 2 : 3;
        const col = k < 4 ? k : k < 7 ? k - 4 : k < 9 ? k - 7 : 0;
        const n = 4 - row;
        s += `<circle cx="${f(x + (col - (n - 1) / 2) * 9)}" cy="${f(y + row * 8)}" r="5" fill="${shade(c.Fl, (r() - .5) * .25)}"/>`;
      }
    }
  } else if (item.bloomMonths?.length) {
    for (let i = 0; i < 22; i++) {
      const x = 122 + r() * 156, y = 55 + r() * 190, col = c.flowers[i % c.flowers.length];
      s += det === 'bell'
        ? `<ellipse cx="${f(x)}" cy="${f(y)}" rx="5" ry="10" fill="${col}"/>`
        : fiveFlower(x, y, 8 + r() * 5, col);
    }
  }
  return s;
}

// Strak geschoren haag.
function hedge(c, r) {
  let s = `<rect x="70" y="105" width="260" height="${BASE - 105}" rx="14" fill="${shade(c.F, -.15)}"/>`;
  for (let i = 0; i < 240; i++) {
    const x = 80 + r() * 240, y = 114 + r() * (BASE - 122);
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(5 + r() * 5)}" fill="${shade(c.F, (r() - .5) * .35)}"/>`;
  }
  return s + `<rect x="74" y="105" width="252" height="10" rx="5" fill="${shade(c.F, .25)}" opacity=".45"/>`;
}

function fiveFlower(x, y, R, col) {
  let s = '';
  for (let k = 0; k < 5; k++) s += `<circle cx="${f(x)}" cy="${f(y - R * .55)}" r="${f(R * .5)}" fill="${col}" transform="rotate(${k * 72} ${f(x)} ${f(y)})"/>`;
  return s + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * .25)}" fill="#f3d36b"/>`;
}

function trailing(c, r) {
  let s = '';
  for (let i = 0; i < 46; i++) {
    const x = 70 + r() * 260, y = 215 + r() * 47, R = 11 + r() * 5;
    const col = shade(c.F, (r() - .5) * .3);
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" fill="${col}"/><circle cx="${f(x)}" cy="${f(y)}" r="1.6" fill="${shade(col, .4)}"/>`;
  }
  for (let i = 0; i < 15; i++) s += fiveFlower(80 + r() * 240, 205 + r() * 50, 12, c.flowers[i % c.flowers.length]);
  return s;
}

function trunk(x, top, w, col) {
  return `<path d="M${x - w} ${BASE}Q${x - w * .5} ${f((top + BASE) / 2)} ${x - w * .4} ${top}L${x + w * .4} ${top}Q${x + w * .5} ${f((top + BASE) / 2)} ${x + w} ${BASE}Z" fill="${col}"/>`;
}

function crownDots(c, r, det, cx, cy, rx, ry) {
  let s = '';
  if (det === 'fruit') {
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * .85;
      s += `<circle cx="${f(cx + Math.cos(a) * rx * d)}" cy="${f(cy + Math.sin(a) * ry * d)}" r="6" fill="${c.Fl}"/>`;
    }
  } else if (det === 'blossom') {
    for (let i = 0; i < 60; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * .95;
      s += `<circle cx="${f(cx + Math.cos(a) * rx * d)}" cy="${f(cy + Math.sin(a) * ry * d)}" r="${f(3 + r() * 3)}" fill="${shade(c.flowers[0], (r() - .3) * .3)}"/>`;
    }
  }
  return s;
}

function blob(r, n, cx, cy, rx, ry, rmin, rmax, col) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    pts.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rmin + r() * (rmax - rmin)]);
  }
  pts.sort((p, q) => p[1] - q[1]);
  return pts.map(([x, y, s]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s)}" fill="${shade(col, (r() - .5) * .35)}"/>`).join('');
}

function tree(c, r, item) {
  return trunk(200, 170, 14, c.T)
    + `<path d="M200 195L160 150M202 185L245 145" stroke="${c.T}" stroke-width="7" stroke-linecap="round"/>`
    + blob(r, 46, 200, 125, 100, 62, 22, 34, c.F)
    + crownDots(c, r, item.art?.detail, 200, 125, 100, 62);
}

function maple(c, r, item) {
  return trunk(200, 180, 12, c.T)
    + `<path d="M200 200L140 155M200 190L265 150M198 185L200 130" stroke="${c.T}" stroke-width="6" stroke-linecap="round" fill="none"/>`
    + blob(r, 60, 200, 132, 155, 50, 20, 28, c.F)
    + crownDots(c, r, item.art?.detail, 200, 132, 155, 50);
}

function birch(c, r) {
  let s = trunk(200, 30, 10, c.T);
  for (let i = 0; i < 14; i++) {
    const y = 60 + i * 14 + r() * 6, x = 200 + (r() - .5) * 8;
    s += `<path d="M${f(x - 5)} ${f(y)}h${f(6 + r() * 6)}" stroke="#3b3a30" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  s += blob(r, 70, 200, 122, 80, 82, 10, 17, c.F);
  for (let i = 0; i < 16; i++) {
    const x = 125 + r() * 150, y = 75 + r() * 80;
    s += `<path d="M${f(x)} ${f(y)}q${f((r() - .5) * 20)} 40 ${f((r() - .5) * 10)} ${f(70 + r() * 40)}" stroke="${shade(c.F, -.15)}" stroke-width="2" fill="none"/>`;
  }
  return s;
}

function pot(c, r) {
  return `<path d="M140 ${BASE}L260 ${BASE}L276 178L124 178Z" fill="${c.C}"/>
    <path d="M140 ${BASE}L160 ${BASE}L150 178L124 178Z" fill="${shade(c.C, .15)}"/>
    <rect x="114" y="160" width="172" height="24" rx="5" fill="${shade(c.C, .08)}"/>
    ${dome(r, 30, 200, 80, 70, 10, 18, c.F, 162)}`;
}

function planter(c, r) {
  let s = dome(r, 26, 140, 55, 55, 9, 15, c.F, 178) + dome(r, 26, 260, 55, 55, 9, 15, c.F, 178);
  for (let i = 0; i < 8; i++) s += fiveFlower(110 + r() * 180, 135 + r() * 40, 9, '#e58fb5');
  s += `<rect x="70" y="172" width="260" height="90" rx="3" fill="${c.C}"/>`;
  for (let y = 194; y < BASE; y += 22) s += `<path d="M70 ${y}H330" stroke="${shade(c.C, -.25)}" stroke-width="2"/>`;
  s += `<rect x="64" y="166" width="272" height="12" rx="2" fill="${shade(c.C, -.1)}"/>`;
  return s;
}

function birdbath(c) {
  return `<path d="M180 ${BASE}L220 ${BASE}L210 160L190 160Z" fill="${c.C}"/>
    <ellipse cx="200" cy="${BASE}" rx="45" ry="8" fill="${shade(c.C, -.15)}"/>
    <path d="M100 140Q200 205 300 140Z" fill="${c.C}"/>
    <ellipse cx="200" cy="140" rx="100" ry="16" fill="${shade(c.C, .15)}"/>
    <ellipse cx="200" cy="141" rx="86" ry="11" fill="#bfe0ea"/>
    <ellipse cx="268" cy="118" rx="17" ry="11" fill="#8a6a4a"/>
    <circle cx="283" cy="108" r="8" fill="#8a6a4a"/>
    <path d="M290 107l8 2-8 3z" fill="#e2a03a"/>
    <path d="M252 114l-14 -6 4 10z" fill="#6e5238"/>
    <circle cx="285" cy="106" r="1.6" fill="#222"/>
    <path d="M265 128l-2 10M272 128l1 10" stroke="#6e5238" stroke-width="2"/>`;
}

function bench(c) {
  const d = shade(c.C, -.25);
  let s = `<path d="M95 ${BASE}V200M305 ${BASE}V200M110 ${BASE}V200M290 ${BASE}V200" stroke="${d}" stroke-width="8"/>`;
  for (let i = 0; i < 3; i++) s += `<rect x="70" y="${110 + i * 22}" width="260" height="15" rx="3" fill="${c.C}"/>`;
  s += `<path d="M95 200V105M305 200V105" stroke="${d}" stroke-width="9"/>`;
  for (let i = 0; i < 3; i++) s += `<rect x="60" y="${190 + i * 9}" width="280" height="7" rx="2" fill="${shade(c.C, .1)}"/>`;
  s += `<rect x="58" y="170" width="40" height="8" rx="3" fill="${d}"/><rect x="302" y="170" width="40" height="8" rx="3" fill="${d}"/>`;
  return s;
}

function compost(c, r) {
  let s = `<ellipse cx="200" cy="148" rx="120" ry="18" fill="#5a4030"/>`;
  for (let i = 0; i < 14; i++) {
    const x = 100 + r() * 200, y = 140 + r() * 12;
    s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="3.5" fill="${['#7a9a55', '#c4825a', '#d9b24a'][i % 3]}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})"/>`;
  }
  for (let y = 150; y < BASE; y += 20) {
    s += `<rect x="80" y="${y}" width="240" height="14" rx="2" fill="${shade(c.C, (r() - .5) * .15)}"/>`;
  }
  s += `<rect x="76" y="140" width="12" height="${BASE - 140}" fill="${shade(c.C, -.25)}"/><rect x="312" y="140" width="12" height="${BASE - 140}" fill="${shade(c.C, -.25)}"/>`;
  return s;
}

// ====================================================================
// Close-up
// ====================================================================

function bokeh(id, c, r) {
  let s = `<rect width="400" height="300" fill="#eef2e6"/>`;
  for (let i = 0; i < 12; i++) {
    s += `<circle cx="${f(r() * 400)}" cy="${f(r() * 300)}" r="${f(30 + r() * 60)}" fill="${shade(c.F, .2 + r() * .3)}" opacity=".35"/>`;
  }
  return s;
}

function detailArt(detail, form, item, c, r, id) {
  let s = form === 'pot' || form === 'planter' || form === 'birdbath' || form === 'bench' || form === 'compost'
    ? `<rect width="400" height="300" fill="#d9c9a5"/><rect width="400" height="300" fill="#cdbb94" opacity=".35"/>`
    : bokeh(id, c, r);
  switch (detail) {
    case 'spike': {
      s += `<path d="M110 310Q190 160 270 20" stroke="${shade(c.F, -.15)}" stroke-width="7" fill="none"/>`;
      for (let t = .35; t < 1; t += .045) {
        const x = 110 + 160 * t + (t > .5 ? 0 : 0), y = 310 - 290 * t;
        const col = shade(c.Fl, (r() - .5) * .35);
        s += `<ellipse cx="${f(x - 14)}" cy="${f(y)}" rx="14" ry="9" fill="${col}" transform="rotate(-30 ${f(x - 14)} ${f(y)})"/>`;
        s += `<ellipse cx="${f(x + 14)}" cy="${f(y)}" rx="14" ry="9" fill="${shade(col, .1)}" transform="rotate(30 ${f(x + 14)} ${f(y)})"/>`;
      }
      return s;
    }
    case 'daisy': {
      const center = isYellow(c.Fl) ? '#5a3d22' : '#f0c64a';
      const layers = item.art?.form === 'daisy' && item.height < 110 && item.height >= 80 ? 3 : 1;
      s += daisyHead(200, 150, 120, c.Fl, center, 16, layers);
      for (let i = 0; i < 30; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 30;
        s += `<circle cx="${f(200 + Math.cos(a) * d)}" cy="${f(150 + Math.sin(a) * d)}" r="2.5" fill="${shade(center, -.3)}"/>`;
      }
      return s;
    }
    case 'cup':
      return s + `<path d="M200 300V200" stroke="${c.F}" stroke-width="10"/>
        <g transform="translate(150 300) rotate(-25)"><path d="${leafPath(170, 30)}" fill="${shade(c.F, -.05)}"/></g>`
        + tulipHead(200, 205, shade(c.Fl, -.1), 4.2) + tulipHead(200, 212, c.Fl, 3.6);
    case 'cluster': {
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 115;
        const x = 200 + Math.cos(a) * d, y = 150 + Math.sin(a) * d * .9;
        const col = shade(c.flowers[i % c.flowers.length], (r() - .5) * .3);
        for (let k = 0; k < 4; k++) s += `<ellipse cx="${f(x)}" cy="${f(y - 9)}" rx="7" ry="10" fill="${col}" transform="rotate(${k * 90 + r() * 20} ${f(x)} ${f(y)})"/>`;
        s += `<circle cx="${f(x)}" cy="${f(y)}" r="2.5" fill="${shade(col, -.35)}"/>`;
      }
      return s;
    }
    case 'rose': {
      for (let k = 0; k < 7; k++) {
        const R = 120 - k * 16, col = shade(c.Fl, -k * .06);
        const n = 5 + (k % 2);
        for (let p = 0; p < n; p++) {
          const a = (p * 360 / n) + k * 23;
          s += `<ellipse cx="200" cy="${f(150 - R * .45)}" rx="${f(R * .42)}" ry="${f(R * .5)}" fill="${col}" stroke="${shade(col, -.15)}" stroke-width="1" transform="rotate(${f(a)} 200 150)"/>`;
        }
      }
      return s + `<path d="M200 150m-10 0a10 10 0 1 1 10 10a16 16 0 1 1 -16 -16" fill="none" stroke="${shade(c.Fl, -.35)}" stroke-width="2"/>`;
    }
    case 'palm': {
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const t = i / 120 * Math.PI * 2;
        const rad = 125 * (.45 + .55 * Math.pow(Math.abs(Math.cos(3.5 * t)), .6));
        d += (i ? 'L' : 'M') + f(200 + Math.cos(t - Math.PI / 2) * rad) + ' ' + f(160 + Math.sin(t - Math.PI / 2) * rad);
      }
      s += `<path d="${d}Z" fill="${c.F}"/>`;
      for (let k = 0; k < 7; k++) {
        const a = k * 360 / 7;
        s += `<path d="M200 160L200 50" stroke="${shade(c.F, -.25)}" stroke-width="2" transform="rotate(${f(a)} 200 160)"/>`;
      }
      return s + `<path d="M200 160L215 300" stroke="${shade(c.F, -.3)}" stroke-width="4"/>`;
    }
    case 'smallleaf': {
      s += `<path d="M40 260Q200 160 370 60" stroke="#7a5a43" stroke-width="5" fill="none"/>`;
      for (let t = .05; t < 1; t += .06) {
        const x = 40 + 330 * t, y = 260 - 200 * t;
        for (const side of [-1, 1]) {
          s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${side * 55 + 30})"><path d="${leafPath(38, 14)}" fill="${shade(c.F, (r() - .5) * .3)}"/></g>`;
        }
      }
      return s;
    }
    case 'grass': {
      for (let i = 0; i < 14; i++) {
        const x = 40 + i * 25;
        s += `<path d="M${x} 300Q${x + 30} 150 ${f(x + 80 + r() * 40)} ${f(40 + r() * 40)}" stroke="${shade(c.F, (r() - .5) * .3)}" stroke-width="5" fill="none"/>`;
      }
      for (let p = 0; p < 3; p++) {
        const x0 = 110 + p * 90, y0 = 200;
        for (let i = 0; i < 26; i++) {
          s += `<path d="M${x0} ${y0}q${f((r() - .2) * 40)} ${f(-60 - r() * 60)} ${f((r() - .2) * 70)} ${f(-120 - r() * 50)}" stroke="${shade(c.Fl, (r() - .5) * .25)}" stroke-width="2" fill="none"/>`;
        }
      }
      return s;
    }
    case 'fern':
      return s + `<g transform="translate(90 310) rotate(40)">${frond(380, c.F, 2)}</g>`;
    case 'five': {
      s += `<g transform="translate(70 300) rotate(35)"><path d="${leafPath(170, 50)}" fill="${shade(c.F, -.05)}"/></g>`;
      const big = c.flowers[0];
      for (let k = 0; k < 5; k++) {
        s += `<ellipse cx="200" cy="88" rx="52" ry="66" fill="${shade(big, (k % 2) * .06)}" stroke="${shade(big, -.15)}" stroke-width="1.5" transform="rotate(${k * 72} 200 150)"/>`;
      }
      for (let k = 0; k < 5; k++) s += `<path d="M200 150L200 60" stroke="${shade(big, -.25)}" stroke-width="2" opacity=".6" transform="rotate(${k * 72} 200 150)"/>`;
      s += `<circle cx="200" cy="150" r="20" fill="${isYellow(big) ? '#c98a1a' : '#f1d36a'}"/>`;
      for (let i = 0; i < 12; i++) {
        const a = i * 30 * Math.PI / 180;
        s += `<circle cx="${f(200 + Math.cos(a) * 26)}" cy="${f(150 + Math.sin(a) * 26)}" r="3" fill="${shade(big, -.4)}"/>`;
      }
      return s;
    }
    case 'bell': {
      s += `<path d="M90 310Q150 150 250 40" stroke="${shade(c.F, -.15)}" stroke-width="6" fill="none"/>`;
      for (let i = 0; i < 6; i++) {
        const t = .3 + i * .12;
        const x = (1 - t) * (1 - t) * 90 + 2 * (1 - t) * t * 150 + t * t * 250;
        const y = (1 - t) * (1 - t) * 310 + 2 * (1 - t) * t * 150 + t * t * 40;
        const bx = x + 34, by = y + 46, col = shade(c.flowers[i % c.flowers.length], (r() - .5) * .2);
        s += `<path d="M${f(x)} ${f(y)}Q${f(bx)} ${f(y - 8)} ${f(bx)} ${f(by - 26)}" stroke="${shade(c.F, -.15)}" stroke-width="2.5" fill="none"/>`;
        s += `<path d="M${f(bx - 20)} ${f(by + 10)}Q${f(bx - 20)} ${f(by - 28)} ${f(bx)} ${f(by - 30)}Q${f(bx + 20)} ${f(by - 28)} ${f(bx + 20)} ${f(by + 10)}Q${f(bx + 12)} ${f(by + 2)} ${f(bx + 6)} ${f(by + 12)}Q${f(bx)} ${f(by + 2)} ${f(bx - 6)} ${f(by + 12)}Q${f(bx - 12)} ${f(by + 2)} ${f(bx - 20)} ${f(by + 10)}Z" fill="${col}" stroke="${shade(col, -.2)}" stroke-width="1"/>`;
      }
      return s;
    }
    case 'umbel': {
      const pts = [];
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 110;
        pts.push([200 + Math.cos(a) * d, 140 + Math.sin(a) * d * .85]);
      }
      s += `<path d="M200 300V175" stroke="${shade(c.F, -.1)}" stroke-width="9"/>`;
      for (const [x, y] of pts) s += `<path d="M200 178L${f(x)} ${f(y)}" stroke="${shade(c.F, .15)}" stroke-width="1.3"/>`;
      pts.forEach(([x, y], i) => {
        const col = shade(c.flowers[i % c.flowers.length], (r() - .5) * .3);
        for (let k = 0; k < 6; k++) s += `<ellipse cx="${f(x)}" cy="${f(y - 6)}" rx="3.5" ry="7" fill="${col}" transform="rotate(${k * 60} ${f(x)} ${f(y)})"/>`;
      });
      return s;
    }
    case 'needle': {
      const P = t => [(1 - t) * (1 - t) * 20 + 2 * (1 - t) * t * 200 + t * t * 390, (1 - t) * (1 - t) * 250 + 2 * (1 - t) * t * 200 + t * t * 80];
      s += `<path d="M20 250Q200 200 390 80" stroke="#6b4a33" stroke-width="7" fill="none"/>`;
      for (let t = .03; t < .98; t += .022) {
        const [x, y] = P(t);
        for (const side of [-1, 1]) {
          const a = (side * 62 - 30) * Math.PI / 180, L = 34 + r() * 10;
          s += `<path d="M${f(x)} ${f(y)}l${f(Math.cos(a) * L)} ${f(Math.sin(a) * L)}" stroke="${shade(c.F, (r() - .5) * .3)}" stroke-width="5" stroke-linecap="round"/>`;
        }
      }
      return s;
    }
    case 'blossom': {
      s += `<path d="M20 250Q140 200 230 150T390 70" stroke="#5a4030" stroke-width="9" fill="none" stroke-linecap="round"/>
        <path d="M150 200Q170 140 230 110" stroke="#5a4030" stroke-width="5" fill="none"/>`;
      const spots = [[90, 225], [150, 192], [215, 158], [280, 120], [345, 88], [190, 128], [232, 108], [120, 205]];
      spots.forEach(([x, y], i) => {
        const col = c.flowers[i % c.flowers.length];
        const R = 26 + r() * 8;
        for (let k = 0; k < 5; k++) s += `<ellipse cx="${f(x)}" cy="${f(y - R * .5)}" rx="${f(R * .36)}" ry="${f(R * .5)}" fill="${col}" stroke="${shade(col, -.12)}" stroke-width="1" transform="rotate(${k * 72 + i * 9} ${f(x)} ${f(y)})"/>`;
        s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * .18)}" fill="#e7b04a"/>`;
      });
      return s;
    }
    case 'fruit': {
      if (form === 'trailing') { // aardbeien
        s += `<g transform="translate(60 300) rotate(30)"><path d="${leafPath(160, 55)}" fill="${shade(c.F, -.05)}"/></g>`;
        for (const [x, y, sc] of [[150, 160, 1], [255, 185, .85], [205, 95, .7]]) {
          s += `<g transform="translate(${x} ${y}) scale(${sc})">
            <path d="M0 -55C45 -60 62 -20 45 15C30 50 10 70 0 75C-10 70 -30 50 -45 15C-62 -20 -45 -60 0 -55Z" fill="${c.Fl}"/>
            <ellipse cx="-18" cy="-30" rx="10" ry="6" fill="#fff" opacity=".3"/>`;
          for (let k = 0; k < 16; k++) s += `<ellipse cx="${f((r() - .5) * 70)}" cy="${f(-35 + r() * 90)}" rx="2" ry="3" fill="#f3d36b"/>`;
          s += `<path d="M0 -55l-26 -10l14 -4l-10 -16l18 10l4 -18l4 18l18 -10l-10 16l14 4Z" fill="${shade(c.F, -.1)}"/></g>`;
        }
        return s;
      }
      if (form !== 'tree' && form !== 'maple') { // trossen bessen (druif, bes, braam…)
        s += `<path d="M0 70Q200 30 400 80" stroke="#5a4030" stroke-width="8" fill="none"/>`;
        for (let i = 0; i < 6; i++) {
          s += `<g transform="translate(${30 + i * 68} ${f(62 + Math.sin(i) * 8)}) rotate(${f(150 + (r() - .5) * 60)})"><path d="${leafPath(70, 24)}" fill="${shade(c.F, (r() - .5) * .3)}"/></g>`;
        }
        for (const [x0, y0] of [[130, 120], [270, 130]]) {
          s += `<path d="M${x0} 60L${x0} ${y0}" stroke="#5a4030" stroke-width="3"/>`;
          for (let row = 0; row < 5; row++) {
            const n = 5 - row;
            for (let k = 0; k < n; k++) {
              const x = x0 + (k - (n - 1) / 2) * 30 + (r() - .5) * 4, y = y0 + 12 + row * 27;
              s += `<circle cx="${f(x)}" cy="${f(y)}" r="16" fill="${shade(c.Fl, (r() - .5) * .25)}"/><circle cx="${f(x - 5)}" cy="${f(y - 5)}" r="4" fill="#fff" opacity=".35"/>`;
            }
          }
        }
        return s;
      }
      s += `<path d="M0 80Q200 40 400 90" stroke="#5a4030" stroke-width="10" fill="none"/>`;
      for (let i = 0; i < 7; i++) {
        const x = 30 + i * 55;
        s += `<g transform="translate(${x} ${f(70 + Math.sin(i) * 8)}) rotate(${f(150 + (r() - .5) * 60)})"><path d="${leafPath(80, 26)}" fill="${shade(c.F, (r() - .5) * .3)}"/></g>`;
      }
      for (const [x, y] of [[130, 190], [215, 205], [295, 180]]) {
        s += `<path d="M${x} ${y - 52}L${x - 5} 85" stroke="#5a4030" stroke-width="3"/>
          <circle cx="${x - 14}" cy="${y}" r="44" fill="${c.Fl}"/><circle cx="${x + 14}" cy="${y}" r="44" fill="${c.Fl}"/>
          <ellipse cx="${x - 18}" cy="${y - 18}" rx="12" ry="8" fill="#fff" opacity=".35"/>`;
      }
      return s;
    }
    case 'top':
      return s + topView(form, c, r);
    default: { // 'leaf'
      const col = c.F;
      s += `<g transform="translate(200 290) rotate(15)">
        <path d="${leafPath(280, 120)}" fill="${col}"/>
        <path d="${leafPath(280, 120)}" fill="none" stroke="${shade(col, .45)}" stroke-width="8" opacity=".7"/>
        <path d="M0 0L0 -265" stroke="${shade(col, .3)}" stroke-width="3"/>`;
      for (let t = .15; t < .9; t += .1) {
        const y = -280 * t;
        s += `<path d="M0 ${f(y)}q50 -20 ${f(70 * (1 - t) + 15)} -50M0 ${f(y)}q-50 -20 ${f(-70 * (1 - t) - 15)} -50" stroke="${shade(col, .25)}" stroke-width="2" fill="none"/>`;
      }
      return s + '</g>';
    }
  }
}

function topView(form, c, r) {
  switch (form) {
    case 'pot':
      return `<circle cx="200" cy="150" r="115" fill="${c.C}"/><circle cx="200" cy="150" r="98" fill="${shade(c.C, -.15)}"/>
        <circle cx="200" cy="150" r="92" fill="#5a4030"/>${blob(r, 30, 200, 150, 70, 70, 14, 22, c.F)}`;
    case 'planter': {
      let s = `<rect x="40" y="90" width="320" height="120" rx="4" fill="${c.C}"/><rect x="52" y="102" width="296" height="96" fill="#5a4030"/>`;
      for (let i = 0; i < 4; i++) s += blob(r, 10, 90 + i * 74, 150, 26, 30, 9, 14, c.F);
      return s;
    }
    case 'birdbath':
      return `<circle cx="200" cy="150" r="120" fill="${c.C}"/><circle cx="200" cy="150" r="100" fill="#bfe0ea"/>
        <circle cx="200" cy="150" r="60" fill="#d4ecf3" opacity=".7"/><circle cx="170" cy="120" r="12" fill="#fff" opacity=".6"/>`;
    case 'bench': {
      let s = '';
      for (let i = 0; i < 5; i++) s += `<rect x="40" y="${95 + i * 24}" width="320" height="18" rx="3" fill="${shade(c.C, (i % 2) * .08)}"/>`;
      return s + `<rect x="40" y="80" width="320" height="10" fill="${shade(c.C, -.25)}"/>`;
    }
    default: {
      let s = `<rect x="80" y="30" width="240" height="240" fill="${shade(c.C, -.2)}"/><rect x="94" y="44" width="212" height="212" fill="#5a4030"/>`;
      for (let i = 0; i < 40; i++) {
        const x = 100 + r() * 200, y = 50 + r() * 200;
        s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="9" ry="4" fill="${['#7a9a55', '#c4825a', '#d9b24a', '#8a6a4a'][i % 4]}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})"/>`;
      }
      return s;
    }
  }
}
