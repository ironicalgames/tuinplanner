// Datamodel van een tuin + bestandsformaat + migraties.
// Alle maten zijn intern in CENTIMETERS. De gebruikster ziet meters.
//
// ⚠️ Bij elke wijziging van het formaat: SCHEMA_VERSION verhogen en een stap in
// MIGRATIONS toevoegen, zodat oude bestanden altijd blijven openen.

import { newId, safeColor } from './util.js';
import { sanitizeLibraryItem } from './library-model.js';

// Versie 1: alleen de tuin.
// Versie 2: + `library` (kopie van de bibliotheek, om ze tussen toestellen mee te nemen).
// Versie 3: `garden.plans` krijgt inhoud (plannen met geplaatste elementen, zie createPlan).
//           In v1/v2 was `plans` altijd een lege lijst, dus omzetten is niet nodig.
export const SCHEMA_VERSION = 3;
export const FILE_APP = 'tuinplanner';
export const FILE_TYPE = 'garden';

// Soorten vaste elementen in de tuin.
export const ELEMENT_KINDS = {
  bed:      { label: 'Bed / border',    fill: '#c9a47a', stroke: '#8a6844', pattern: 'soil' },
  lawn:     { label: 'Gazon',           fill: '#a9cf8f', stroke: '#6f9b57', pattern: 'lawn' },
  gravel:   { label: 'Grindpad',        fill: '#e6dfd1', stroke: '#a99f8c', pattern: 'gravel' },
  paving:   { label: 'Tegelpad',        fill: '#d3ccc3', stroke: '#8f877e', pattern: 'tiles' },
  terrace:  { label: 'Terras',          fill: '#dcc6a6', stroke: '#9c8160', pattern: 'planks' },
  hedge:    { label: 'Haag',            fill: '#5f8f4e', stroke: '#3e6633', pattern: 'hedge' },
  water:    { label: 'Vijver',          fill: '#9cc9dc', stroke: '#5b93ab', pattern: 'water' },
  building: { label: 'Gebouw / schuur', fill: '#bfae9e', stroke: '#6e5f52', pattern: 'roof' },
};
export const DEFAULT_KIND = 'bed';
export const SHAPES = ['rect', 'ellipse', 'polygon'];

export { newId };

export function createGarden({ name, widthCm, depthCm }) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: name || 'Mijn tuin',
    width: widthCm,
    depth: depthCm,
    elements: [],
    plans: [],
    createdAt: now,
    updatedAt: now,
  };
}

// ---------- Plannen ----------
//
// Plan:      { id, name, notes, placements: [...], createdAt, updatedAt }
// Placement: { id, itemId, shape: 'ellipse'|'rect', x, y, w, h, ref }
//   - x, y, w, h in cm (omsluitende rechthoek, zoals bij vormen in de tuin)
//   - itemId verwijst naar de bibliotheek
//   - ref: { name, color, category } — kopie, zodat het plan leesbaar blijft
//     als het element ooit uit de bibliotheek verdwijnt

export function createPlan(name) {
  const now = new Date().toISOString();
  return { id: newId(), name: name || 'Plan', notes: '', placements: [], createdAt: now, updatedAt: now };
}

export function copyPlan(plan, name) {
  const p = createPlan(name);
  p.notes = plan.notes || '';
  p.placements = plan.placements.map(pl => ({ ...JSON.parse(JSON.stringify(pl)), id: newId() }));
  return p;
}

// Voorstel voor de naam van een nieuw plan: vanaf september al het volgende jaar.
export function suggestPlanName(garden) {
  const now = new Date();
  let year = now.getFullYear() + (now.getMonth() >= 8 ? 1 : 0);
  const names = new Set(garden.plans.map(p => p.name));
  let name = `Plan ${year}`;
  for (let i = 2; names.has(name); i++) name = `Plan ${year} (${i})`;
  return name;
}

export function placementRef(item) {
  return { name: item.name, color: item.color, category: item.category };
}

export function newPlacement(item, cx, cy) {
  const rect = item.shape === 'rect';
  const w = item.spread, h = rect ? item.depth : item.spread;
  return {
    id: newId(),
    itemId: item.id,
    shape: rect ? 'rect' : 'ellipse',
    x: cx - w / 2, y: cy - h / 2, w, h,
    ref: placementRef(item),
  };
}

// ---------- Geometrie van elementen ----------

export function elementBounds(el) {
  if (el.shape === 'polygon') {
    const xs = el.points.map(p => p[0]);
    const ys = el.points.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}

// Oppervlakte in cm².
export function elementArea(el) {
  if (el.shape === 'rect') return el.w * el.h;
  if (el.shape === 'ellipse') return Math.PI * (el.w / 2) * (el.h / 2);
  let a = 0;
  const p = el.points;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

export function translateElement(el, dx, dy) {
  if (el.shape === 'polygon') {
    el.points = el.points.map(([x, y]) => [x + dx, y + dy]);
  } else {
    el.x += dx;
    el.y += dy;
  }
}

// ---------- Opmaak voor de gebruikster ----------

export function formatMeters(cm, decimals = 1) {
  const m = cm / 100;
  const s = (Math.round(m * 10 ** decimals) / 10 ** decimals).toFixed(decimals);
  return s.replace('.', ',').replace(/,0+$/, '');
}

export function formatArea(cm2) {
  const m2 = cm2 / 10000;
  const d = m2 < 10 ? 1 : 0;
  return (Math.round(m2 * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',').replace(/,0$/, '') + ' m²';
}

// ---------- Bestandsformaat ----------

export function toFileData(garden, library = []) {
  return {
    app: FILE_APP,
    type: FILE_TYPE,
    schemaVersion: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    garden,
    library,
  };
}

// Migraties: index = van-versie. MIGRATIONS[1] zet v1 om naar v2, enz.
const MIGRATIONS = {
  1: data => ({ ...data, library: [], schemaVersion: 2 }),
  2: data => ({ ...data, schemaVersion: 3 }),
};

export class FileFormatError extends Error {}

// Leest de inhoud van een bestand, migreert naar de huidige versie en
// controleert de vorm. Gooit FileFormatError met een Nederlandse uitleg.
export function fromFileData(data) {
  if (!data || typeof data !== 'object' || data.app !== FILE_APP) {
    throw new FileFormatError('Dit bestand is geen tuinplan.');
  }
  let version = Number(data.schemaVersion);
  if (!Number.isInteger(version) || version < 1) {
    throw new FileFormatError('Dit tuinplan-bestand is beschadigd (onbekende versie).');
  }
  if (version > SCHEMA_VERSION) {
    throw new FileFormatError('Dit tuinplan is gemaakt met een nieuwere versie van de app. ' +
      'Herlaad de app (of sluit en open ze opnieuw) en probeer nog eens.');
  }
  while (version < SCHEMA_VERSION) {
    data = MIGRATIONS[version](data);
    version = data.schemaVersion;
  }
  if (data.type !== FILE_TYPE) {
    throw new FileFormatError('Dit bestand bevat geen tuin.');
  }
  const library = Array.isArray(data.library) ? data.library.map(sanitizeLibraryItem).filter(Boolean) : [];
  return { garden: sanitizeGarden(data.garden), library, savedAt: data.savedAt || null };
}

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export function sanitizeGarden(g) {
  if (!g || typeof g !== 'object') throw new FileFormatError('Dit tuinplan-bestand is beschadigd.');
  const width = num(g.width), depth = num(g.depth);
  if (width <= 0 || depth <= 0) throw new FileFormatError('Dit tuinplan-bestand heeft geen geldige afmetingen.');
  const now = new Date().toISOString();
  return {
    ...g, // onbekende velden behouden (vooruitkijkend, geen dataverlies)
    id: typeof g.id === 'string' && g.id ? g.id : newId(),
    name: typeof g.name === 'string' && g.name.trim() ? g.name : 'Tuin',
    width, depth,
    elements: Array.isArray(g.elements) ? g.elements.map(sanitizeElement).filter(Boolean) : [],
    plans: Array.isArray(g.plans) ? g.plans.map(sanitizePlan).filter(Boolean) : [],
    createdAt: g.createdAt || now,
    updatedAt: g.updatedAt || now,
  };
}

function sanitizeElement(el) {
  if (!el || typeof el !== 'object' || !SHAPES.includes(el.shape)) return null;
  const base = {
    ...el,
    id: typeof el.id === 'string' && el.id ? el.id : newId(),
    kind: ELEMENT_KINDS[el.kind] ? el.kind : DEFAULT_KIND,
    name: typeof el.name === 'string' ? el.name : '',
  };
  if (el.shape === 'polygon') {
    if (!Array.isArray(el.points)) return null;
    base.points = el.points
      .filter(p => Array.isArray(p) && p.length >= 2)
      .map(p => [num(p[0]), num(p[1])]);
    return base.points.length >= 3 ? base : null;
  }
  base.x = num(el.x); base.y = num(el.y);
  base.w = Math.max(1, num(el.w, 100)); base.h = Math.max(1, num(el.h, 100));
  return base;
}

function sanitizePlan(p) {
  if (!p || typeof p !== 'object') return null;
  const now = new Date().toISOString();
  return {
    ...p,
    id: typeof p.id === 'string' && p.id ? p.id : newId(),
    name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Plan',
    notes: typeof p.notes === 'string' ? p.notes : '',
    placements: Array.isArray(p.placements) ? p.placements.map(sanitizePlacement).filter(Boolean) : [],
    createdAt: p.createdAt || now,
    updatedAt: p.updatedAt || now,
  };
}

function sanitizePlacement(pl) {
  if (!pl || typeof pl !== 'object' || typeof pl.itemId !== 'string') return null;
  const ref = pl.ref && typeof pl.ref === 'object' ? pl.ref : {};
  return {
    ...pl,
    id: typeof pl.id === 'string' && pl.id ? pl.id : newId(),
    shape: pl.shape === 'rect' ? 'rect' : 'ellipse',
    x: num(pl.x), y: num(pl.y),
    w: Math.max(1, num(pl.w, 50)), h: Math.max(1, num(pl.h, 50)),
    ref: {
      name: typeof ref.name === 'string' ? ref.name : 'Onbekend',
      color: safeColor(ref.color, '#8aa36f'),
      category: typeof ref.category === 'string' ? ref.category : 'plant',
    },
  };
}
