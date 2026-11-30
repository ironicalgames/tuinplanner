// Weergave "Bekijk": het plan als illustratie, van boven of als vooraanzicht, per maand.
// Alleen kijken: hier verandert niets aan de tuin. Alles wordt afgeleid uit de tuin,
// het plan en de bibliotheek (vorm, hoogte, kleuren, bloeimaanden, wintergroen).
// Voorkeuren (zuiden, kijkrichting…) worden alleen op dit toestel onthouden.

import { illustrationSVG } from './illustrations.js';
import { formatCm, formatMonths, MONTHS_LONG } from './library-model.js';
import { safeColor } from './util.js';

const $ = id => document.getElementById(id);
const f1 = v => Math.round(v * 10) / 10;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- kleur en toeval ----------

function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
function rgb(c) {
  let s = safeColor(c, '#888888').slice(1);
  if (s.length === 3) s = s.split('').map(x => x + x).join('');
  const n = parseInt(s, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
const shade = (c, t) => mix(c, t < 0 ? '#000000' : '#ffffff', Math.min(1, Math.abs(t)));
const isLight = c => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.8; };

// ---------- wat voor plant is dit? ----------

const FLOWER_STYLE = {
  spike: 'spike', umbel: 'umbel', daisy: 'daisy', five: 'star', bell: 'bell', cup: 'bell',
  cluster: 'ball', rose: 'ball', blossom: 'ball', fruit: 'ball',
};

function classify(item) {
  const a = item.art || {}, form = a.form || 'mound', cat = item.category;
  const style = FLOWER_STYLE[a.detail] || (form === 'globe' ? 'ball' : form === 'spikes' ? 'spike' : 'star');
  if (cat === 'materiaal') return { t: 'mat', m: form };
  if (cat === 'boom') return { t: 'tree', birch: form === 'birch', style };
  if (cat === 'struik') return { t: form === 'climber' ? 'climber' : form === 'hedge' ? 'hedge' : 'shrub', style };
  if (form === 'grass') return { t: 'grass', style };
  if (form === 'fern') return { t: 'fern', style };
  const body = form === 'spikes' ? 'spike' : form === 'globe' ? 'stems' : form === 'daisy' || form === 'single' ? 'stems'
    : form === 'trailing' ? 'low' : form === 'tulip' ? 'strap' : form === 'shrub' ? 'bushy' : 'mound';
  if (cat === 'bloem') {
    const start = (item.bloomMonths || [])[0] || 6;
    if (form === 'tulip' || form === 'globe' || start <= 5) return { t: 'bulb', body, style };
    return { t: 'annual', body, style };
  }
  return { t: 'per', body, style };
}

function thingFrom(pl, item) {
  const a = (item && item.art) || {};
  const cls = item ? classify(item) : { t: 'per', body: 'mound', style: 'star' };
  const fol = safeColor(a.foliage, '#6f9a58');
  let flowers = ((item && item.flowerColors) || []).map(c => safeColor(c, null)).filter(Boolean);
  if (!flowers.length && item && (item.bloomMonths || []).length) flowers = [safeColor(a.flower, '#e58fb5')];
  const defH = { tree: 500, shrub: 150, hedge: 150, climber: 200, mat: 50 }[cls.t] || 50;
  return {
    ...cls,
    key: pl.id,
    item,
    name: item ? item.name : pl.ref.name,
    x: pl.x + pl.w / 2, y: pl.y + pl.h / 2, w: pl.w, d: pl.h, rect: pl.shape === 'rect',
    height: item && item.height > 0 ? item.height : defH,
    fol, flowers,
    color: safeColor(item ? item.color : pl.ref.color, '#8aa36f'),
    trunk: safeColor(a.trunk, '#7a5a43'),
    bloom: (item && item.bloomMonths) || [],
    ev: !!(item && (item.traits || []).includes('evergreen')),
  };
}

// ---------- seizoen ----------

const GROW = { tree: [.4, .45], shrub: [.5, .55], hedge: [.7, .7], climber: [.5, .5], per: [.6, .85],
  grass: [.6, .85], fern: [.6, .85], annual: [1, 1], bulb: [1, 1], mat: [1, 1] };
const PER_SC = [0, .2, .2, .3, .55, .8, 1, 1, 1, 1, .95, .55, .2];
const ANNUAL_SC = [0, 0, 0, 0, 0, .4, .75, 1, 1, 1, .8, 0, 0];
const AUTUMN = '#c8742e';

/** Hoe ziet dit ding eruit in maand m? */
function look(t, m, grown) {
  const g = grown ? [1, 1] : GROW[t.t] || [1, 1];
  const inB = t.bloom.includes(m);
  let sc = 1, fol = t.fol, fl = inB ? t.flowers : null, bare = false, show = true, note = inB ? 'in bloei' : '';
  const woody = t.t === 'tree' || t.t === 'shrub' || t.t === 'hedge' || t.t === 'climber';
  if (t.t === 'mat') { /* altijd hetzelfde */ }
  else if (woody) {
    if (t.ev) { if (m === 12 || m <= 2) fol = mix(t.fol, '#4a5a3a', .15); note = note || 'wintergroen'; }
    else if (m === 12 || m <= 2 || (m === 3 && !inB)) { bare = true; fol = mix(t.fol, '#8a7a5a', .5); note = note || 'kaal in de winter'; }
    else if (m === 3) bare = 'half';
    else if (m === 4) fol = mix(t.fol, '#c6e08a', .45);
    else if (m === 10) { fol = mix(t.fol, AUTUMN, .8); note = note || 'herfstkleur'; }
    else if (m === 11) { fol = mix(t.fol, '#b0602a', .85); bare = 'half'; note = note || 'blad valt'; }
  } else if (t.t === 'bulb') {
    const s = t.bloom[0] || 4, len = Math.max(1, t.bloom.length);
    let k = null;
    for (let d = -2; d <= len; d++) if (((s - 1 + d + 24) % 12) + 1 === m) k = d;
    if (k === null) { show = false; note = 'bol in rust, niet te zien'; }
    else if (k < 0) { sc = k === -2 ? .35 : .65; note = 'blad komt op'; }
    else if (k === len) { sc = .6; fol = mix(t.fol, '#c8b45a', .6); note = 'blad verwelkt'; }
  } else if (t.t === 'annual') {
    sc = ANNUAL_SC[m];
    if (!sc) { show = false; note = 'eenjarig: nog niet gezaaid of al weg'; }
  } else if (t.ev) {
    if (m >= 11 || m <= 3) { sc = .9; fol = mix(t.fol, '#7a6a4a', .2); note = note || 'wintergroen'; }
  } else if (t.t === 'grass') {
    if (m >= 11 || m <= 2) { sc = .9; fol = '#cbb37c'; note = 'droog gras, mooi in de winter'; }
    else if (m === 3) { sc = .2; fol = mix(t.fol, '#c6e08a', .3); note = 'teruggeknipt'; }
    else sc = PER_SC[m];
  } else {
    sc = PER_SC[m];
    if (m === 12 || m <= 2) { fol = '#a89060'; note = 'boven de grond afgestorven'; }
    else if (m === 3) fol = mix(t.fol, '#c6e08a', .3);
    else if (m === 10) fol = mix(t.fol, '#b8903a', .3);
    else if (m === 11) fol = mix(t.fol, '#9a7a4a', .7);
  }
  const ws = woody || t.t === 'mat' || t.t === 'bulb' ? 1 : .4 + .6 * sc;
  return {
    show, fol, fl, bare, note,
    r: Math.max(4, t.w * g[0] * ws / 2), rd: Math.max(4, t.d * g[0] * ws / 2),
    h: t.height * g[1] * (woody || t.t === 'mat' ? 1 : sc),
  };
}

// ---------- zon (België, rond 14 uur) ----------

const DECL = [0, -21, -13, -2, 10, 19, 23, 21, 14, 3, -9, -18, -23];
const SOUTH = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
function sunFor(month, south) {
  const S = SOUTH[south] || SOUTH.top;
  const Wv = [-S[1], S[0]];                     // west ligt 90° rechtsom van zuid
  let dx = S[0] + .5 * Wv[0], dy = S[1] + .5 * Wv[1];
  const n = Math.hypot(dx, dy); dx /= n; dy /= n;
  const elev = Math.max(8, 39 + DECL[month] - 7);
  const k = Math.min(4, 1 / Math.tan(elev * Math.PI / 180));
  return { dx, dy, k, elev, strength: elev > 35 ? .3 : elev > 20 ? .24 : .17 };
}

// ---------- vormen ----------

function shapePoints(el) {
  if (el.shape === 'polygon') return el.points;
  if (el.shape === 'rect') return [[el.x, el.y], [el.x + el.w, el.y], [el.x + el.w, el.y + el.h], [el.x, el.y + el.h]];
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2, pts = [];
  for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; pts.push([cx + Math.cos(a) * el.w / 2, cy + Math.sin(a) * el.h / 2]); }
  return pts;
}
const pathD = pts => 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
function bounds(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

const EL_HEIGHT = { hedge: 180, building: 260 };
const KIND_COL = {
  bed: '#86684a', lawn: '#93c46e', gravel: '#e3dccd', paving: '#cfc8bd', terrace: '#d6bc94',
  hedge: '#557f3c', water: '#6fa8c4', building: '#b9a48e',
};
function groundCol(kind, m) {
  if (kind === 'lawn') return m === 12 || m <= 2 ? '#9fae80' : m <= 4 ? '#a5c77d' : m <= 6 ? '#8fc068' : m <= 9 ? '#a3bf74' : '#9cb57a';
  if (kind === 'bed') return m === 12 || m <= 2 ? '#76604a' : '#80634a';
  if (kind === 'hedge') return m === 12 || m <= 3 ? '#4a6a3a' : m === 4 ? '#7fae50' : '#4f7a38';
  return KIND_COL[kind] || '#cfc5ad';
}

// ====================================================================
// Van boven
// ====================================================================

function topDefs(m, sun) {
  const soil = groundCol('bed', m), lawn = groundCol('lawn', m);
  // Lichtste kant van een kroon ligt naar de zon toe.
  const fx = f1(.5 + sun.dx * .28), fy = f1(.5 + sun.dy * .28);
  const R = rng('lawn'); let tufts = '';
  for (let i = 0; i < 40; i++) {
    const x = R() * 240, y = R() * 240;
    tufts += `<path d="M${f1(x)} ${f1(y)}l${f1(R() * 4 - 2)} -6" stroke="${shade(lawn, (R() - .5) * .3)}" stroke-width="1.4" stroke-linecap="round"/>`;
  }
  const P = rng('soil'); let mulch = '';
  for (let i = 0; i < 26; i++) mulch += `<ellipse cx="${f1(P() * 60)}" cy="${f1(P() * 60)}" rx="${f1(1.5 + P() * 3)}" ry="${f1(1 + P() * 1.5)}" transform="rotate(${Math.round(P() * 180)} ${f1(P() * 60)} ${f1(P() * 60)})" fill="${shade(soil, (P() - .5) * .35)}"/>`;
  const G = rng('grind'); let peb = '';
  for (let i = 0; i < 22; i++) peb += `<circle cx="${f1(G() * 30)}" cy="${f1(G() * 30)}" r="${f1(1.2 + G() * 1.8)}" fill="${['#cbbfa9', '#d9cfbc', '#bfb39c', '#efe9dd', '#b3a78f'][i % 5]}"/>`;
  return `<defs>
  <filter id="scBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <radialGradient id="scLight" fx="${fx}" fy="${fy}" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
  <pattern id="scSoil" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="${soil}"/>${mulch}</pattern>
  <pattern id="scLawn" width="240" height="240" patternUnits="userSpaceOnUse"><rect width="240" height="240" fill="${lawn}"/><rect width="240" height="120" fill="${shade(lawn, .07)}"/>${tufts}</pattern>
  <pattern id="scGravel" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="#e0d8c8"/>${peb}</pattern>
  <pattern id="scTiles" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#b9b0a3"/><rect x="1.5" y="1.5" width="57" height="57" rx="2" fill="#d3ccc1"/><rect x="1.5" y="1.5" width="57" height="20" fill="#fff" opacity=".08"/></pattern>
  <pattern id="scPlank" width="300" height="16" patternUnits="userSpaceOnUse"><rect width="300" height="16" fill="#d2b48a"/><rect y="14.5" width="300" height="1.5" fill="#a98a60"/><rect x="190" width="1.5" height="16" fill="#a98a60"/><rect width="300" height="5" fill="#fff" opacity=".07"/></pattern>
  <pattern id="scRoof" width="40" height="22" patternUnits="userSpaceOnUse"><rect width="40" height="22" fill="#8f6a55"/><path d="M0 21h40M20 0v11M0 11h40M10 11v11M30 11v11" stroke="#6e4f3f" stroke-width="1.5"/></pattern>
  <linearGradient id="scWater" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8cc0d6"/><stop offset="1" stop-color="#4f8aa8"/></linearGradient>
  </defs>`;
}

const FILL = { bed: 'url(#scSoil)', lawn: 'url(#scLawn)', gravel: 'url(#scGravel)', paving: 'url(#scTiles)', terrace: 'url(#scPlank)', water: 'url(#scWater)', building: 'url(#scRoof)' };

function topElement(el, i, m) {
  const pts = shapePoints(el), d = pathD(pts), k = el.kind;
  if (k === 'hedge') {
    const col = groundCol('hedge', m), b = bounds(pts), R = rng('h' + el.id);
    let bumps = '';
    const step = 26, n = Math.min(900, Math.ceil(b.w / step) * Math.ceil(b.h / step));
    for (let j = 0; j < n; j++) {
      const x = b.x + R() * b.w, y = b.y + R() * b.h;
      bumps += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(14 + R() * 12)}" fill="${shade(col, (R() - .55) * .3)}"/>`;
    }
    return `<clipPath id="scc${i}"><path d="${d}"/></clipPath><g clip-path="url(#scc${i})"><path d="${d}" fill="${shade(col, -.12)}"/>${bumps}<path d="${d}" fill="url(#scLight)"/></g>`;
  }
  if (k === 'water') {
    const b = bounds(pts), R = rng('w' + el.id); let rip = '';
    for (let j = 0; j < 5; j++) {
      const x = b.x + b.w * (.2 + R() * .6), y = b.y + b.h * (.2 + R() * .6), w = Math.min(b.w, b.h) * (.1 + R() * .15);
      rip += `<path d="M${f1(x - w)} ${f1(y)}q${f1(w)} ${f1(-w * .25)} ${f1(w * 2)} 0" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none"/>`;
    }
    return `<path d="${d}" fill="#7a6a52"/><path d="${d}" fill="url(#scWater)" transform="translate(0 0)" stroke="#9a8f7a" stroke-width="8"/>${rip}`;
  }
  if (k === 'building') {
    const b = bounds(pts), horiz = b.w >= b.h;
    const ridge = horiz ? `M${f1(b.x)} ${f1(b.y + b.h / 2)}h${f1(b.w)}` : `M${f1(b.x + b.w / 2)} ${f1(b.y)}v${f1(b.h)}`;
    return `<path d="${d}" fill="url(#scRoof)" stroke="#5e4436" stroke-width="3"/><path d="${ridge}" stroke="#5e4436" stroke-width="6"/>
      <clipPath id="scc${i}"><path d="${d}"/></clipPath><rect x="${f1(horiz ? b.x : b.x + b.w / 2)}" y="${f1(horiz ? b.y + b.h / 2 : b.y)}" width="${f1(horiz ? b.w : b.w / 2)}" height="${f1(horiz ? b.h / 2 : b.h)}" fill="#000" opacity=".14" clip-path="url(#scc${i})"/>`;
  }
  const edge = k === 'bed' ? '#6a523a' : k === 'lawn' ? '#7fa65a' : '#a99f8c';
  return `<path d="${d}" fill="${FILL[k] || '#d6cdb8'}" stroke="${edge}" stroke-width="${k === 'lawn' ? 1.5 : 2.5}" stroke-opacity=".6"/>`;
}

// Bloemen van boven gezien, binnen straal r rond (cx, cy).
function topFlowers(t, L, cx, cy, r, R, n, maxSz = Infinity) {
  if (!L.fl) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, d = r * .85 * Math.sqrt(R()), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    const col = L.fl[i % L.fl.length], dark = shade(col, -.28);
    const sz = Math.min(maxSz, Math.max(2.5, r * (t.style === 'umbel' ? .2 : t.style === 'spike' ? .07 : .1) * (.75 + R() * .5)));
    if (t.style === 'spike') {
      s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(sz)}" ry="${f1(sz * 2.2)}" transform="rotate(${Math.round(a * 57.3 + 90)} ${f1(x)} ${f1(y)})" fill="${col}" stroke="${dark}" stroke-width=".6"/>`;
    } else if (t.style === 'umbel') {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz)}" fill="${col}"/><circle cx="${f1(x - sz * .2)}" cy="${f1(y - sz * .2)}" r="${f1(sz * .55)}" fill="${shade(col, .18)}"/>`;
    } else if (t.style === 'daisy' || t.style === 'star') {
      const np = t.style === 'daisy' ? 8 : 5;
      let p = '';
      for (let k = 0; k < np; k++) {
        const b = k / np * 6.283 + a;
        p += `<ellipse cx="${f1(x + Math.cos(b) * sz * .55)}" cy="${f1(y + Math.sin(b) * sz * .55)}" rx="${f1(sz * .5)}" ry="${f1(sz * .25)}" transform="rotate(${Math.round(b * 57.3)} ${f1(x + Math.cos(b) * sz * .55)} ${f1(y + Math.sin(b) * sz * .55)})" fill="${col}"/>`;
      }
      s += p + `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz * .28)}" fill="${isLight(col) ? '#e8c440' : shade(col, -.45)}"/>`;
    } else if (t.style === 'bell') {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz)}" fill="${col}" stroke="${dark}" stroke-width=".6"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz * .4)}" fill="${dark}" opacity=".5"/>`;
    } else {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz)}" fill="${col}"/><circle cx="${f1(x - sz * .3)}" cy="${f1(y - sz * .3)}" r="${f1(sz * .45)}" fill="#fff" opacity=".3"/>`;
    }
  }
  return s;
}

function topPlant(t, L, sun) {
  const R = rng(t.key), cx = t.x, cy = t.y, r = L.r;
  let s = '';
  const leaves = (n, spread, len, wid, base) => {
    let o = '';
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = r * spread * Math.sqrt(R()), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      const lit = (Math.cos(a) * sun.dx + Math.sin(a) * sun.dy) * .12;
      o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r * len)}" ry="${f1(r * wid)}" transform="rotate(${Math.round(a * 57.3 + R() * 40)} ${f1(x)} ${f1(y)})" fill="${shade(base, lit + (R() - .55) * .2)}"/>`;
    }
    return o;
  };
  const woody = t.t === 'tree' || t.t === 'shrub' || t.t === 'hedge' || t.t === 'climber';
  if (t.t === 'mat') return topMaterial(t, L);
  if (woody) {
    if (L.bare) {
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * 6.283 + R() * .3, len = r * (.65 + .3 * R());
        const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
        const mx = cx + Math.cos(a) * len * .55, my = cy + Math.sin(a) * len * .55, b = a + (R() > .5 ? .55 : -.55);
        s += `<path d="M${f1(cx)} ${f1(cy)}L${f1(ex)} ${f1(ey)}M${f1(mx)} ${f1(my)}l${f1(Math.cos(b) * len * .35)} ${f1(Math.sin(b) * len * .35)}" stroke="${t.trunk}" stroke-width="${f1(Math.max(1.5, r * .025))}" stroke-linecap="round" fill="none"/>`;
      }
      s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Math.max(3, r * .07))}" fill="${t.trunk}"/>`;
    }
    if (L.bare !== true) {
      const half = L.bare === 'half';
      if (!half) s += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * .97)}" ry="${f1(L.rd * .97)}" fill="${shade(L.fol, -.18)}"/>`;
      const n = Math.min(26, Math.round(8 + r / 12)) * (half ? .5 : 1);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, d = Math.sqrt(R()) * .58, x = cx + Math.cos(a) * r * d, y = cy + Math.sin(a) * L.rd * d;
        const lit = (Math.cos(a) * sun.dx + Math.sin(a) * sun.dy) * d * .2;
        s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * (.26 + R() * .14))}" fill="${shade(L.fol, lit + (R() - .5) * .14)}"/>`;
      }
      s += leaves(Math.min(70, Math.round(r / 3)), .9, .06, .035, L.fol);
      if (!half) s += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r)}" ry="${f1(L.rd)}" fill="url(#scLight)"/>`;
    }
    if (L.fl) s += topFlowers({ ...t, style: t.style === 'umbel' ? 'umbel' : 'ball' }, L, cx, cy, r, R, Math.min(160, Math.round(r * .9)), t.style === 'umbel' ? 9 : 5);
    return s;
  }
  if (t.t === 'grass') {
    const varieg = isLight(mix(t.fol, '#ffffff', .3));
    for (let i = 0; i < 30; i++) {
      const a = i / 30 * 6.283 + R() * .2, len = r * (.7 + .3 * R()), b = a + .35;
      const col = i % 3 === 0 && varieg ? '#eef0d8' : shade(L.fol, (R() - .5) * .3);
      s += `<path d="M${f1(cx)} ${f1(cy)}Q${f1(cx + Math.cos(b) * len * .6)} ${f1(cy + Math.sin(b) * len * .6)} ${f1(cx + Math.cos(a) * len)} ${f1(cy + Math.sin(a) * len)}" stroke="${col}" stroke-width="${f1(Math.max(1.2, r * .05))}" stroke-linecap="round" fill="none"/>`;
    }
    return s + topFlowers({ ...t, style: 'spike' }, L, cx, cy, r, R, 6);
  }
  if (t.t === 'fern') {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283 + R() * .3, ex = cx + Math.cos(a) * r, ey = cy + Math.sin(a) * r;
      const px = -Math.sin(a) * r * .2, py = Math.cos(a) * r * .2, mx = (cx + ex) / 2, my = (cy + ey) / 2;
      const col = shade(L.fol, (R() - .5) * .25);
      s += `<path d="M${f1(cx)} ${f1(cy)}Q${f1(mx + px)} ${f1(my + py)} ${f1(ex)} ${f1(ey)}Q${f1(mx - px)} ${f1(my - py)} ${f1(cx)} ${f1(cy)}Z" fill="${col}"/>`;
      let ribs = `M${f1(cx)} ${f1(cy)}L${f1(ex)} ${f1(ey)}`;
      for (let k = 1; k < 6; k++) { const qx = cx + (ex - cx) * k / 6, qy = cy + (ey - cy) * k / 6, wv = (1 - k / 7) * .9;
        ribs += `M${f1(qx - px * wv)} ${f1(qy - py * wv)}L${f1(qx + px * wv)} ${f1(qy + py * wv)}`; }
      s += `<path d="${ribs}" stroke="${shade(col, -.3)}" stroke-width="1"/>`;
    }
    return s;
  }
  if (t.body === 'strap') {
    for (let i = 0; i < 6; i++) { const a = R() * 6.283;
      s += `<path d="M${f1(cx)} ${f1(cy)}l${f1(Math.cos(a) * r * .9)} ${f1(Math.sin(a) * r * .9)}" stroke="${shade(L.fol, (R() - .5) * .2)}" stroke-width="${f1(Math.max(2, r * .12))}" stroke-linecap="round"/>`; }
    return s + topFlowers(t, L, cx, cy, r * .6, R, 4);
  }
  // vaste planten, eenjarigen en de meeste bollen: een pol blad met bloemen erop
  s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * .8)}" fill="${shade(L.fol, -.2)}"/>`;
  s += leaves(Math.min(40, Math.round(10 + r / 3)), .7, .28, .13, L.fol);
  s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * .85)}" fill="url(#scLight)"/>`;
  const nf = t.style === 'umbel' ? Math.round(3 + r / 10) : t.style === 'spike' ? Math.round(5 + r / 5) : Math.round(6 + r / 3);
  return s + topFlowers(t, L, cx, cy, r, R, Math.min(60, nf));
}

function topMaterial(t, L) {
  const cx = t.x, cy = t.y, r = L.r, c = t.color;
  if (t.m === 'pot') return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${c}" stroke="${shade(c, -.3)}" stroke-width="2"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * .78)}" fill="#5e4a38"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="url(#scLight)"/>`;
  if (t.m === 'birdbath') return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="#b8b4aa" stroke="#8a867c" stroke-width="2"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * .72)}" fill="url(#scWater)"/><path d="M${f1(cx - r * .3)} ${f1(cy - r * .2)}q${f1(r * .3)} ${f1(-r * .1)} ${f1(r * .6)} 0" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/>`;
  const x = t.x - L.r, y = t.y - L.rd, w = L.r * 2, h = L.rd * 2;
  if (t.m === 'bench') {
    let s = `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="3" fill="${shade(c, -.25)}"/>`;
    for (let i = 0; i < 5; i++) s += `<rect x="${f1(x + 2)}" y="${f1(y + 2 + i * (h - 4) / 5)}" width="${f1(w - 4)}" height="${f1((h - 4) / 5 - 2)}" rx="2" fill="${shade(c, (i % 2) * .06)}"/>`;
    return s;
  }
  if (t.m === 'planter' || t.m === 'compost') {
    const b = Math.max(5, Math.min(w, h) * .1);
    let s = `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="3" fill="${c}" stroke="${shade(c, -.35)}" stroke-width="2"/>`;
    s += `<rect x="${f1(x + b)}" y="${f1(y + b)}" width="${f1(w - 2 * b)}" height="${f1(h - 2 * b)}" fill="${t.m === 'compost' ? '#5a4632' : '#5e4a38'}"/>`;
    if (t.m === 'compost') { const R = rng(t.key); for (let i = 0; i < 14; i++) s += `<ellipse cx="${f1(x + b + R() * (w - 2 * b))}" cy="${f1(y + b + R() * (h - 2 * b))}" rx="5" ry="2.5" fill="${['#7a9a55', '#c4825a', '#d9b24a'][i % 3]}"/>`; }
    return s;
  }
  return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${c}" stroke="${shade(c, -.3)}" stroke-width="2"/>`;
}

function topShadow(t, L, sun) {
  const len = L.h * sun.k, ox = -sun.dx * len, oy = -sun.dy * len;
  if (t.t === 'mat' && t.m !== 'pot' && t.m !== 'birdbath') {
    return `<rect x="${f1(t.x - L.r + ox * .9)}" y="${f1(t.y - L.rd + oy * .9)}" width="${f1(L.r * 2)}" height="${f1(L.rd * 2)}"/>`;
  }
  const woody = t.t === 'tree' || t.t === 'shrub' || t.t === 'hedge' || t.t === 'climber';
  if (t.t === 'tree') {
    const op = L.bare === true ? .3 : 1;
    return `<line x1="${f1(t.x)}" y1="${f1(t.y)}" x2="${f1(t.x + ox * .55)}" y2="${f1(t.y + oy * .55)}" stroke="#000" stroke-width="${f1(Math.max(6, L.r * .1))}"/>
      <ellipse cx="${f1(t.x + ox * .78)}" cy="${f1(t.y + oy * .78)}" rx="${f1(L.r * .95)}" ry="${f1(L.rd * .95)}" opacity="${op}"/>`;
  }
  let s = '';
  const steps = Math.max(1, Math.min(6, Math.round(len / Math.max(10, L.r))));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps * .85;
    s += `<ellipse cx="${f1(t.x + ox * k)}" cy="${f1(t.y + oy * k)}" rx="${f1(L.r * (woody ? .95 : .8))}" ry="${f1(L.rd * (woody ? .95 : .8))}"${L.bare === true ? ' opacity=".3"' : ''}/>`;
  }
  return s;
}

function elementShadow(el, sun) {
  const hgt = EL_HEIGHT[el.kind];
  if (!hgt) return '';
  const pts = shapePoints(el), len = hgt * sun.k, ox = -sun.dx * len, oy = -sun.dy * len;
  const moved = pts.map(p => [p[0] + ox, p[1] + oy]);
  return `<path d="${pathD(hull(pts.concat(moved)))}"/>`;
}

function drawTop(ctx) {
  const { garden, things, month, sun } = ctx;
  let s = topDefs(month, sun);
  s += `<rect x="0" y="0" width="${garden.width}" height="${garden.depth}" fill="#c9bc9b"/>`;
  s += `<rect x="0" y="0" width="${garden.width}" height="${garden.depth}" fill="url(#scLawn)" opacity=".35"/>`;
  garden.elements.forEach((el, i) => { s += topElement(el, i, month); });
  // Alle schaduwen in één wazige laag: overlappende schaduwen worden niet donkerder.
  let sh = '';
  for (const el of garden.elements) sh += elementShadow(el, sun);
  const vis = things.map((t, i) => [t, i, look(t, month, ctx.grown)]).filter(x => x[2].show);
  for (const [t, , L] of vis) sh += topShadow(t, L, sun);
  // Schaduwen alleen binnen de tuin (de vervaging zelf mag niet buiten de rand lekken).
  s += `<clipPath id="scGardenClip"><rect x="0" y="0" width="${garden.width}" height="${garden.depth}"/></clipPath>`;
  s += `<g clip-path="url(#scGardenClip)"><g filter="url(#scBlur)" opacity="${sun.strength}" fill="#14200c" stroke="#14200c">${sh}</g></g>`;
  // Lage planten eerst, hoge erbovenop (zoals je ze van boven ziet).
  vis.sort((a, b) => a[2].h - b[2].h || b[2].r - a[2].r);
  for (const [t, i, L] of vis) s += `<g data-i="${i}">${topPlant(t, L, sun)}</g>`;
  s += `<rect x="0" y="0" width="${garden.width}" height="${garden.depth}" fill="none" stroke="#7a6a50" stroke-width="4"/>`;
  return s;
}

// ====================================================================
// Vooraanzicht
// ====================================================================

// Kijkrichting: u = van links naar rechts op het scherm, v = van ver (0) naar dichtbij.
function viewTransform(garden, side) {
  const W = garden.width, D = garden.depth;
  if (side === 'top') return { U: W, V: D, t: (x, y) => [W - x, D - y] };
  if (side === 'left') return { U: D, V: W, t: (x, y) => [y, W - x] };
  if (side === 'right') return { U: D, V: W, t: (x, y) => [D - y, x] };
  return { U: W, V: D, t: (x, y) => [x, y] };
}

function drawFront(ctx, Wp, Hp) {
  const { garden, things, month } = ctx;
  const vt = viewTransform(garden, ctx.side);
  const EYE = ctx.eye === 'window' ? 450 : 170;
  const d0 = Math.max(350, vt.U * .45);
  const Vc = vt.V + d0;
  let f = 1.05 * Wp * d0 / vt.U;
  let hor = Hp * .97 - f * EYE / d0;
  if (hor < Hp * .2) { f = (Hp * .97 - Hp * .2) * d0 / EYE; hor = Hp * .2; }
  const P = (u, v, h = 0) => { const z = Vc - v; return [Wp / 2 + f * (u - vt.U / 2) / z, hor + f * (EYE - h) / z, f / z, z]; };
  const PT = (x, y, h = 0) => { const [u, v] = vt.t(x, y); return P(u, v, h); };
  const winter = month === 12 || month <= 2, autumn = month >= 10;
  const sky1 = winter ? '#c3cfd6' : autumn ? '#cfd2c8' : '#a9cde2', sky2 = winter ? '#eceee8' : '#f5efdf';
  const haze = mix(sky1, sky2, .65);
  const fade = z => Math.min(.45, Math.max(0, (z - d0) / (vt.V + 1) * .45));

  let s = `<defs><linearGradient id="scSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient>
    <linearGradient id="scGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
    <filter id="scSoft"><feGaussianBlur stdDeviation="2"/></filter></defs>
    <rect width="${Wp}" height="${Hp}" fill="url(#scSky)"/>`;
  // wolken
  const C = rng('wolk' + month);
  for (let i = 0; i < 4; i++) {
    const cx = C() * Wp, cy = hor * (.15 + C() * .45), w = Wp * (.08 + C() * .08);
    s += `<g opacity="${winter ? .55 : .7}" fill="#fff">` + [0, 1, 2, 3].map(k => `<ellipse cx="${f1(cx + (k - 1.5) * w * .45)}" cy="${f1(cy - (k % 2) * w * .12)}" rx="${f1(w * .4)}" ry="${f1(w * .18)}"/>`).join('') + '</g>';
  }
  // bomenrij in de verte
  const far = Vc + Math.max(800, vt.V * .6), farY = hor + f * EYE / far, R0 = rng('verte');
  // twee rijen boomkruinen in de verte (achterste lichter door de nevel)
  for (const [layer, dist, op] of [[0, far * 1.6, .55], [1, far, .4]]) {
    const baseY = hor + f * EYE / dist, col = mix(haze, winter ? '#8a8f80' : '#6f8e62', op);
    let crowns = '';
    for (let x = -40; x < Wp + 60;) {
      const r = f * (110 + R0() * 160) / dist, top = baseY - f * (250 + R0() * 380) / dist;
      crowns += `<circle cx="${f1(x)}" cy="${f1(top + r)}" r="${f1(r)}"/><rect x="${f1(x - r)}" y="${f1(top + r)}" width="${f1(2 * r)}" height="${f1(baseY - top - r + 1)}"/>`;
      x += r * (1.1 + R0() * .6);
    }
    s += `<g fill="${col}">${crowns}</g>`;
    if (layer === 0) s += `<rect x="0" y="${f1(baseY)}" width="${Wp}" height="${f1(Hp - baseY)}" fill="${mix(groundCol('lawn', month), haze, .6)}"/>`;
  }
  s += `<rect x="0" y="${f1(farY)}" width="${Wp}" height="${f1(Hp - farY)}" fill="${mix(groundCol('lawn', month), haze, .5)}"/>`;

  const poly = (pts, h = 0) => pts.map(p => PT(p[0], p[1], h));
  const polyD = q => 'M' + q.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
  // grond van de tuin
  s += `<path d="${polyD(poly([[0, 0], [garden.width, 0], [garden.width, garden.depth], [0, garden.depth]]))}" fill="${mix('#b9ab88', haze, .1)}"/>`;
  const tall = [];
  garden.elements.forEach((el, i) => {
    const pts = shapePoints(el);
    const q = poly(pts), k = el.kind;
    if (EL_HEIGHT[k]) { tall.push({ el, i }); }
    let fill = groundCol(k, month);
    if (k === 'water') fill = '#6f9fb8';
    s += `<path d="${polyD(q)}" fill="${fill}"/>`;
    if (k === 'lawn') {   // maaistroken
      const b = bounds(pts); let stripes = '';
      const vertical = vt.U === garden.width;
      for (let j = 0; j < 40; j++) {
        const a0 = j * 120, a1 = a0 + 60; if (a0 > (vertical ? b.w : b.h)) break;
        const r = vertical ? [[b.x + a0, b.y], [b.x + Math.min(b.w, a1), b.y], [b.x + Math.min(b.w, a1), b.y + b.h], [b.x + a0, b.y + b.h]]
          : [[b.x, b.y + a0], [b.x + b.w, b.y + a0], [b.x + b.w, b.y + Math.min(b.h, a1)], [b.x, b.y + Math.min(b.h, a1)]];
        stripes += `<path d="${polyD(poly(r))}"/>`;
      }
      s += `<clipPath id="scl${i}"><path d="${polyD(q)}"/></clipPath><g clip-path="url(#scl${i})" fill="#fff" opacity=".07">${stripes}</g>`;
    }
    if (k === 'water') s += `<path d="${polyD(q)}" fill="#fff" opacity=".18"/>`;
  });
  s += `<rect x="0" y="${f1(hor)}" width="${Wp}" height="${f1(Hp - hor)}" fill="url(#scGround)"/>`;

  // Alles wat rechtop staat, van ver naar dichtbij
  const items = [];
  for (const { el, i } of tall) {
    const pts = shapePoints(el), vs = pts.map(p => vt.t(p[0], p[1])[1]);
    items.push({ v: vs.reduce((a, b) => a + b, 0) / vs.length, draw: () => frontTall(el, pts, PT, month, haze, fade) });
  }
  things.forEach((t, i) => {
    const L = look(t, month, ctx.grown);
    if (!L.show) return;
    const [, v] = vt.t(t.x, t.y);
    items.push({ v, draw: () => `<g data-i="${i}">${frontThing(t, L, PT, haze, fade, month)}</g>` });
  });
  items.sort((a, b) => a.v - b.v);
  for (const it of items) s += it.draw();
  return s;
}

function frontTall(el, pts, PT, month, haze, fade) {
  const hgt = EL_HEIGHT[el.kind];
  const base = pts.map(p => PT(p[0], p[1], 0)), top = pts.map(p => PT(p[0], p[1], hgt));
  const t = fade(base.reduce((a, b) => a + b[3], 0) / base.length);
  const col = mix(el.kind === 'hedge' ? groundCol('hedge', month) : '#b9a48e', haze, t);
  const outline = hull(base.concat(top).map(p => [p[0], p[1]]));
  const d = 'M' + outline.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
  const topD = 'M' + top.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
  if (el.kind === 'hedge') {
    const R = rng('fh' + el.id); let bumps = '';
    const minX = Math.min(...outline.map(p => p[0])), maxX = Math.max(...outline.map(p => p[0]));
    const topY = Math.min(...top.map(p => p[1])), botY = Math.max(...base.map(p => p[1]));
    const sc = (botY - topY) / 6;
    for (let x = minX; x < maxX; x += Math.max(6, sc * .8)) {
      for (let k = 0; k < 3; k++) bumps += `<circle cx="${f1(x + R() * sc)}" cy="${f1(topY + (botY - topY) * R())}" r="${f1(sc * (.5 + R() * .4))}" fill="${shade(col, (R() - .55) * .25)}"/>`;
    }
    return `<clipPath id="sch${el.id}"><path d="${d}"/></clipPath><path d="${d}" fill="${shade(col, -.1)}"/><g clip-path="url(#sch${el.id})">${bumps}</g><path d="${topD}" fill="${shade(col, .12)}" opacity=".6"/>`;
  }
  return `<path d="${d}" fill="${shade(col, -.08)}"/><path d="${topD}" fill="${mix('#8f6a55', haze, t)}"/>`;
}

function frontFlowers(t, L, X, Y, w, h, R, n, haze, tf, top = .95, bottom = .45) {
  if (!L.fl) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const col = mix(L.fl[i % L.fl.length], haze, tf), x = X + (R() - .5) * w * .85, y = Y - h * (bottom + (top - bottom) * R());
    const sz = Math.max(1.3, w * .045);
    if (t.style === 'spike') s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(sz * .6)}" ry="${f1(Math.max(2.5, h * .1))}" fill="${col}"/>`;
    else if (t.style === 'umbel') s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(sz * 2)}" ry="${f1(sz * .8)}" fill="${col}"/>`;
    else s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz)}" fill="${col}"/><circle cx="${f1(x - sz * .3)}" cy="${f1(y - sz * .3)}" r="${f1(sz * .4)}" fill="#fff" opacity=".3"/>`;
  }
  return s;
}

function frontThing(t, L, PT, haze, fade, month) {
  const [X, Y, sc, z] = PT(t.x, t.y, 0), tf = fade(z), R = rng(t.key + 'v');
  const w = L.r * 2 * sc, h = L.h * sc, fol = mix(L.fol, haze, tf);
  const C = c => mix(c, haze, tf);
  let s = `<ellipse cx="${f1(X + w * .08)}" cy="${f1(Y)}" rx="${f1(w * .55)}" ry="${f1(Math.max(1.5, w * .07))}" fill="#14200c" opacity=".22"/>`;
  const blobs = (n, cx, cy, rx, ry, rr, col, light = true) => {
    let o = '';
    for (let k = 0; k < n; k++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * .62, x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
      const lit = light ? ((cy - y) / (ry + 1) * .14 + (cx - x) / (rx + 1) * .06) : 0;
      o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr * (.75 + R() * .45))}" fill="${shade(col, lit + (R() - .55) * .16)}"/>`;
    }
    return o;
  };
  const lw = Math.max(.8, w * .025);
  if (t.t === 'mat') return s + frontMaterial(t, L, X, Y, w, h, C);
  if (t.t === 'tree') {
    const tr = C(t.trunk), stems = t.birch ? 1 : t.w > 300 && !t.ev ? 3 : 1;
    for (let k = 0; k < stems; k++) {
      const ox = (k - (stems - 1) / 2) * w * .08, tw = Math.max(1.5, w * (stems > 1 ? .035 : .05));
      s += `<path d="M${f1(X + ox - tw)} ${f1(Y)}L${f1(X + ox * 2.2 - tw * .4)} ${f1(Y - h * .55)}L${f1(X + ox * 2.2 + tw * .4)} ${f1(Y - h * .55)}L${f1(X + ox + tw)} ${f1(Y)}Z" fill="${tr}"/>`;
      if (t.birch) for (let j = 0; j < 6; j++) s += `<rect x="${f1(X - tw * .8)}" y="${f1(Y - h * (.08 + j * .07))}" width="${f1(tw * .9)}" height="${f1(Math.max(1, h * .012))}" fill="#3a3a34" opacity=".7"/>`;
    }
    const cy = Y - h * .62, rx = w / 2, ry = h * .38;
    if (L.bare) {
      for (let k = 0; k < 14; k++) {
        const a = .12 * Math.PI + k / 13 * .76 * Math.PI, ex = X + Math.cos(a) * rx * .95, ey = cy - Math.sin(a) * ry * .95 + ry * .15;
        s += `<path d="M${f1(X)} ${f1(Y - h * .45)}Q${f1(X + (ex - X) * .3)} ${f1(ey + ry * .45)} ${f1(ex)} ${f1(ey)}" stroke="${tr}" stroke-width="${f1(Math.max(.8, w * .012))}" fill="none" stroke-linecap="round"/>`;
      }
    }
    if (L.bare !== true) {
      const n = L.bare === 'half' ? 9 : Math.min(30, Math.round(14 + w / 25));
      if (L.bare !== 'half') s += `<ellipse cx="${f1(X)}" cy="${f1(cy + ry * .1)}" rx="${f1(rx * .9)}" ry="${f1(ry * .85)}" fill="${shade(fol, -.2)}"/>`;
      s += blobs(n, X, cy, rx, ry, Math.min(rx, ry) * .42, fol);
    }
    return s + frontFlowers({ ...t, style: 'ball' }, L, X, cy + ry, w * .9, ry * 2, R, Math.min(70, Math.round(w * .4) + 8), haze, tf, .95, .1);
  }
  if (t.t === 'shrub' || t.t === 'hedge' || t.t === 'climber') {
    const cy = Y - h * .5, rx = w / 2, ry = h / 2;
    if (L.bare) for (let k = 0; k < 12; k++) {
      const a = .1 * Math.PI + k / 11 * .8 * Math.PI;
      s += `<path d="M${f1(X)} ${f1(Y)}Q${f1(X + Math.cos(a) * rx * .3)} ${f1(Y - h * .4)} ${f1(X + Math.cos(a) * rx * .9)} ${f1(Y - Math.sin(a) * h * .95)}" stroke="${C(t.trunk)}" stroke-width="${f1(Math.max(.8, w * .015))}" fill="none"/>`;
    }
    if (L.bare !== true) {
      if (L.bare !== 'half') s += `<ellipse cx="${f1(X)}" cy="${f1(cy + ry * .1)}" rx="${f1(rx * .92)}" ry="${f1(ry * .88)}" fill="${shade(fol, -.2)}"/>`;
      s += blobs(L.bare === 'half' ? 7 : Math.min(24, Math.round(10 + w / 20)), X, cy, rx, ry, Math.min(rx, ry) * .45, fol);
    }
    return s + frontFlowers({ ...t, style: t.style === 'umbel' ? 'umbel' : 'ball' }, L, X, Y, w * .95, h, R, Math.min(50, Math.round(w * .3) + 6), haze, tf, .95, .2);
  }
  if (t.t === 'grass') {
    for (let k = 0; k < 18; k++) {
      const side = (R() - .5) * 2, tx = X + side * w * .55, ty = Y - h * (.55 + .45 * R());
      s += `<path d="M${f1(X + side * w * .05)} ${f1(Y)}Q${f1(X + side * w * .12)} ${f1(Y - h)} ${f1(tx)} ${f1(ty)}" stroke="${shade(fol, (R() - .5) * .25)}" stroke-width="${f1(lw)}" fill="none" stroke-linecap="round"/>`;
    }
    return s;
  }
  if (t.t === 'fern') {
    for (let k = 0; k < 9; k++) {
      const side = k % 2 ? 1 : -1, sp = .2 + R() * .35, tx = X + side * w * sp * 1.4, ty = Y - h * (.3 + .55 * R());
      const col = shade(fol, (R() - .5) * .2);
      s += `<path d="M${f1(X)} ${f1(Y)}Q${f1(X + side * w * sp * .3)} ${f1(Y - h * 1.1)} ${f1(tx)} ${f1(ty)}" stroke="${col}" stroke-width="${f1(Math.max(2, w * .1))}" fill="none" stroke-linecap="round" stroke-dasharray="${f1(Math.max(1.5, w * .035))} ${f1(Math.max(.8, w * .012))}"/>`;
    }
    return s;
  }
  // kruidachtig: blad onderaan, stengels en bloemen erboven
  const body = t.body || 'mound';
  const leafTop = body === 'mound' || body === 'bushy' || body === 'low' ? 1 : body === 'strap' ? .5 : .42;
  s += `<ellipse cx="${f1(X)}" cy="${f1(Y - h * leafTop * .4)}" rx="${f1(w * .42)}" ry="${f1(h * leafTop * .42)}" fill="${shade(fol, -.2)}"/>`;
  if (body === 'strap') {
    for (let k = 0; k < 5; k++) { const lean = (R() - .5) * w * .8;
      s += `<path d="M${f1(X)} ${f1(Y)}Q${f1(X + lean * .3)} ${f1(Y - h * .35)} ${f1(X + lean)} ${f1(Y - h * .5)}" stroke="${shade(fol, (R() - .5) * .2)}" stroke-width="${f1(Math.max(1.2, w * .08))}" fill="none" stroke-linecap="round"/>`; }
  } else {
    s += blobs(Math.min(16, Math.round(7 + w / 10)), X, Y - h * leafTop * .45, w * .45, h * leafTop * .45, Math.max(1.5, w * .17), fol);
  }
  if (body !== 'mound' && body !== 'bushy' && body !== 'low') {
    const n = Math.min(12, Math.round(4 + w / 12));
    for (let k = 0; k < n; k++) {
      const ox = (R() - .5) * w * .8, ty = Y - h * (.78 + .22 * R());
      s += `<path d="M${f1(X + ox * .25)} ${f1(Y - h * leafTop * .3)}L${f1(X + ox)} ${f1(ty)}" stroke="${shade(fol, -.18)}" stroke-width="${f1(Math.max(.7, w * .02))}"/>`;
      if (L.fl) {
        const col = C(L.fl[k % L.fl.length]);
        if (t.style === 'spike') s += `<ellipse cx="${f1(X + ox)}" cy="${f1(ty)}" rx="${f1(Math.max(1.2, w * .035))}" ry="${f1(Math.max(2.5, h * .12))}" fill="${col}"/>`;
        else if (t.style === 'umbel') s += `<ellipse cx="${f1(X + ox)}" cy="${f1(ty)}" rx="${f1(Math.max(2, w * .12))}" ry="${f1(Math.max(1.2, w * .045))}" fill="${col}"/>`;
        else if (t.style === 'bell') s += `<path d="M${f1(X + ox - w * .05)} ${f1(ty - w * .03)}q${f1(w * .05)} ${f1(w * .12)} ${f1(w * .1)} 0z" fill="${col}"/>`;
        else s += `<circle cx="${f1(X + ox)}" cy="${f1(ty)}" r="${f1(Math.max(1.5, w * .07))}" fill="${col}"/><circle cx="${f1(X + ox)}" cy="${f1(ty)}" r="${f1(Math.max(.6, w * .025))}" fill="${isLight(col) ? '#e8c440' : shade(col, -.4)}"/>`;
      } else if (body === 'spike') {
        s += `<ellipse cx="${f1(X + ox)}" cy="${f1(ty)}" rx="${f1(Math.max(1, w * .03))}" ry="${f1(Math.max(2, h * .09))}" fill="${shade(fol, .12)}"/>`;
      }
    }
  } else {
    s += frontFlowers(t, L, X, Y, w, h, R, Math.min(40, Math.round(6 + w / 3)), haze, tf, .98, .35);
  }
  return s;
}

function frontMaterial(t, L, X, Y, w, h, C) {
  const c = C(t.color);
  if (t.m === 'pot') return `<path d="M${f1(X - w * .5)} ${f1(Y - h)}L${f1(X + w * .5)} ${f1(Y - h)}L${f1(X + w * .38)} ${f1(Y)}L${f1(X - w * .38)} ${f1(Y)}Z" fill="${c}"/><rect x="${f1(X - w * .54)}" y="${f1(Y - h)}" width="${f1(w * 1.08)}" height="${f1(Math.max(2, h * .12))}" fill="${shade(c, .1)}"/><path d="M${f1(X)} ${f1(Y - h)}L${f1(X + w * .5)} ${f1(Y - h)}L${f1(X + w * .38)} ${f1(Y)}L${f1(X)} ${f1(Y)}Z" fill="#000" opacity=".1"/>`;
  if (t.m === 'birdbath') return `<rect x="${f1(X - w * .08)}" y="${f1(Y - h * .85)}" width="${f1(w * .16)}" height="${f1(h * .85)}" fill="${C('#b8b4aa')}"/><path d="M${f1(X - w * .5)} ${f1(Y - h * .85)}Q${f1(X)} ${f1(Y - h * .6)} ${f1(X + w * .5)} ${f1(Y - h * .85)}Z" fill="${C('#a8a49a')}"/><ellipse cx="${f1(X)}" cy="${f1(Y - h * .86)}" rx="${f1(w * .5)}" ry="${f1(Math.max(1.5, w * .06))}" fill="${C('#7fb3cc')}"/>`;
  if (t.m === 'bench') return `<rect x="${f1(X - w / 2)}" y="${f1(Y - h * .5)}" width="${f1(w)}" height="${f1(Math.max(2, h * .08))}" fill="${c}"/><rect x="${f1(X - w / 2)}" y="${f1(Y - h)}" width="${f1(w)}" height="${f1(h * .3)}" fill="${shade(c, -.1)}"/><rect x="${f1(X - w * .45)}" y="${f1(Y - h * .5)}" width="${f1(Math.max(1.5, w * .04))}" height="${f1(h * .5)}" fill="${shade(c, -.25)}"/><rect x="${f1(X + w * .41)}" y="${f1(Y - h * .5)}" width="${f1(Math.max(1.5, w * .04))}" height="${f1(h * .5)}" fill="${shade(c, -.25)}"/>`;
  let s = `<rect x="${f1(X - w / 2)}" y="${f1(Y - h)}" width="${f1(w)}" height="${f1(h)}" fill="${c}"/>`;
  for (let k = 1; k < 4; k++) s += `<rect x="${f1(X - w / 2)}" y="${f1(Y - h + k * h / 4)}" width="${f1(w)}" height="${f1(Math.max(.8, h * .02))}" fill="${shade(c, -.3)}"/>`;
  return s + `<rect x="${f1(X)}" y="${f1(Y - h)}" width="${f1(w / 2)}" height="${f1(h)}" fill="#000" opacity=".08"/>`;
}

// ====================================================================
// Scherm
// ====================================================================

const SIDE_LABEL = { bottom: 'de onderkant', top: 'de bovenkant', left: 'links', right: 'rechts' };
const SOUTH_LABEL = { top: 'boven', right: 'rechts', bottom: 'onder', left: 'links' };

export function createSceneView({ getItem, onClose }) {
  const view = $('scene-view'), svg = $('scene-svg'), stage = $('scene-stage');
  const info = $('scene-info');
  const st = { view: 'top', month: new Date().getMonth() + 1, grown: true, south: 'top', side: 'bottom', eye: 'stand' };
  let garden = null, plan = null, things = [], timer = null, frame = 0;

  function loadPrefs() {
    try {
      const g = JSON.parse(localStorage.getItem('tuinplanner.scene') || '{}');
      const p = JSON.parse(localStorage.getItem('tuinplanner.scene.' + garden.id) || '{}');
      if (['top', 'front'].includes(g.view)) st.view = g.view;
      if (['stand', 'window'].includes(g.eye)) st.eye = g.eye;
      if (SOUTH[p.south]) st.south = p.south;
      if (SIDE_LABEL[p.side]) st.side = p.side;
    } catch { /* geen opslag beschikbaar: standaardwaarden */ }
  }
  function savePrefs() {
    try {
      localStorage.setItem('tuinplanner.scene', JSON.stringify({ view: st.view, eye: st.eye }));
      localStorage.setItem('tuinplanner.scene.' + garden.id, JSON.stringify({ south: st.south, side: st.side }));
    } catch { /* niet erg */ }
  }

  function draw() {
    frame = 0;
    if (!garden || view.hidden) return;
    const Wp = stage.clientWidth, Hp = stage.clientHeight;
    if (Wp < 10 || Hp < 10) return;
    const ctx = { garden, things, month: st.month, grown: st.grown, side: st.side, eye: st.eye, sun: sunFor(st.month, st.south) };
    if (st.view === 'front') {
      svg.setAttribute('viewBox', `0 0 ${Wp} ${Hp}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.innerHTML = drawFront(ctx, Wp, Hp);
    } else {
      const m = Math.max(garden.width, garden.depth) * .03;
      svg.setAttribute('viewBox', `${f1(-m)} ${f1(-m)} ${f1(garden.width + 2 * m)} ${f1(garden.depth + 2 * m)}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svg.innerHTML = drawTop(ctx);
    }
    renderChrome(ctx);
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const ro = new ResizeObserver(redraw);
  ro.observe(stage);

  function renderChrome(ctx) {
    $('scene-month-name').textContent = cap(MONTHS_LONG[st.month - 1]);
    $('scene-month').value = String(st.month);
    for (const b of view.querySelectorAll('[data-scene-view]')) b.setAttribute('aria-pressed', String(b.dataset.sceneView === st.view));
    for (const b of view.querySelectorAll('[data-scene-grow]')) b.setAttribute('aria-pressed', String((b.dataset.sceneGrow === '1') === st.grown));
    for (const b of view.querySelectorAll('[data-scene-eye]')) b.setAttribute('aria-pressed', String(b.dataset.sceneEye === st.eye));
    $('scene-south').value = st.south;
    $('scene-side').value = st.side;
    $('scene-top-opts').hidden = st.view !== 'top';
    $('scene-front-opts').hidden = st.view !== 'front';
    const vis = things.filter(t => look(t, st.month, st.grown).show).length;
    const hidden = things.length - vis;
    let sub = st.view === 'top'
      ? `Van boven, rond 14 uur. Het zuiden ligt ${SOUTH_LABEL[st.south]}; de zon staat ${Math.round(ctx.sun.elev)}° hoog.`
      : `Gezien vanaf ${SIDE_LABEL[st.side]}, ${st.eye === 'window' ? 'vanuit een raam op de verdieping' : 'staand op ooghoogte'}.`;
    if (!things.length) sub += ' Dit plan heeft nog geen planten.';
    else if (hidden) sub += ` ${hidden === 1 ? '1 plant is' : hidden + ' planten zijn'} deze maand niet te zien.`;
    $('scene-sub').textContent = sub;
  }

  function showInfo(i) {
    const t = things[i];
    if (!t) { info.hidden = true; return; }
    const L = look(t, st.month, st.grown);
    const it = t.item;
    const pic = it ? illustrationSVG(it, 'habit') : '';
    const facts = [
      `${formatCm(t.height)} hoog`,
      `${formatCm(t.w)} breed`,
      t.bloom.length ? `bloeit ${formatMonths(t.bloom)}` : '',
    ].filter(Boolean).join(' · ');
    $('scene-info-pic').innerHTML = pic;
    $('scene-info-name').textContent = t.name;
    $('scene-info-latin').textContent = it && it.latinName ? it.latinName : '';
    $('scene-info-facts').textContent = facts;
    $('scene-info-now').textContent = L.note ? `In ${MONTHS_LONG[st.month - 1]}: ${L.note}.` : '';
    info.hidden = false;
  }

  function setMonth(m) { st.month = ((m - 1 + 12) % 12) + 1; redraw(); if (!info.hidden) info.hidden = true; }
  function stopPlay() {
    if (timer) { clearInterval(timer); timer = null; }
    $('scene-play').setAttribute('aria-pressed', 'false');
    $('scene-play').setAttribute('aria-label', 'Speel het jaar af');
  }
  function togglePlay() {
    if (timer) return stopPlay();
    $('scene-play').setAttribute('aria-pressed', 'true');
    $('scene-play').setAttribute('aria-label', 'Stop');
    setMonth(st.month + 1);
    timer = setInterval(() => setMonth(st.month + 1), 1100);
  }

  // ---------- bediening ----------
  $('scene-back').addEventListener('click', () => hide());
  $('scene-month').addEventListener('input', e => { stopPlay(); setMonth(+e.target.value); });
  $('scene-prev').addEventListener('click', () => { stopPlay(); setMonth(st.month - 1); });
  $('scene-next').addEventListener('click', () => { stopPlay(); setMonth(st.month + 1); });
  $('scene-play').addEventListener('click', togglePlay);
  for (const b of view.querySelectorAll('[data-scene-view]')) b.addEventListener('click', () => { st.view = b.dataset.sceneView; info.hidden = true; savePrefs(); redraw(); });
  for (const b of view.querySelectorAll('[data-scene-grow]')) b.addEventListener('click', () => { st.grown = b.dataset.sceneGrow === '1'; redraw(); });
  for (const b of view.querySelectorAll('[data-scene-eye]')) b.addEventListener('click', () => { st.eye = b.dataset.sceneEye; savePrefs(); redraw(); });
  $('scene-south').addEventListener('change', e => { st.south = e.target.value; savePrefs(); redraw(); });
  $('scene-side').addEventListener('change', e => { st.side = e.target.value; savePrefs(); redraw(); });
  $('scene-info-close').addEventListener('click', () => { info.hidden = true; });
  svg.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('[data-i]');
    if (g) showInfo(+g.dataset.i); else info.hidden = true;
  });
  document.addEventListener('keydown', e => {
    if (view.hidden) return;
    if (e.key === 'Escape') hide();
    else if (e.key === 'ArrowRight') { stopPlay(); setMonth(st.month + 1); }
    else if (e.key === 'ArrowLeft') { stopPlay(); setMonth(st.month - 1); }
  });

  function show(g, p) {
    garden = g; plan = p || null;
    things = plan ? plan.placements.map(pl => thingFrom(pl, getItem(pl.itemId))) : [];
    loadPrefs();
    $('scene-title').textContent = plan ? `${plan.name} · ${garden.name}` : garden.name;
    info.hidden = true;
    view.hidden = false;
    redraw();
  }
  function hide() {
    stopPlay();
    if (view.hidden) return;
    view.hidden = true;
    svg.innerHTML = '';
    onClose();
  }
  return { show, hide, isOpen: () => !view.hidden };
}
