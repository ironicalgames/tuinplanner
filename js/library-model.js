// Datamodel van de bibliotheek (planten, struiken, bloemen, bomen, materialen).
//
// Een item:
// {
//   id, category, name, latinName, description, notes,
//   color          kleur in het tuinplan
//   spread         volwassen breedte in cm (bij materiaal: breedte)
//   depth          alleen materiaal met shape 'rect': diepte in cm
//   shape          'circle' | 'rect'   (hoe het in het plan komt)
//   height         hoogte in cm
//   bloomMonths    [1..12]
//   flowerColors   ['#rrggbb', ...]
//   sun            ['vol' | 'half' | 'schaduw']
//   frost          'winterhard' | 'matig' | 'gevoelig'
//   water          'droog' | 'normaal' | 'vochtig'
//   traits         ['bees', 'scent', ...]  zie TRAITS
//   art            { form, detail, foliage, flower, trunk } voor de tekeningen
//   photos         [{ id, type: 'illustration', view: 'habit'|'detail' }
//                   | { id, type: 'image', src: 'data:image/jpeg;base64,…' }]
//   favorite       true = favoriet (sterretje); optioneel veld, oudere bestanden hebben het niet
//   builtin        true voor de meegeleverde voorbeelden
//   updatedAt      ISO-tijd; bij samenvoegen wint de nieuwste
//   deleted        true = verwijderd (blijft bestaan zodat verwijderen ook
//                  naar het andere toestel meegaat)
// }

import { newId, safeColor } from './util.js';

export const CATEGORIES = {
  plant:     { label: 'Plant',     plural: 'Planten',    hint: 'Vaste planten en kruiden' },
  struik:    { label: 'Struik',    plural: 'Struiken',   hint: '' },
  bloem:     { label: 'Bloem',     plural: 'Bloemen',    hint: 'Eenjarigen en bollen' },
  boom:      { label: 'Boom',      plural: 'Bomen',      hint: '' },
  materiaal: { label: 'Materiaal', plural: 'Materialen', hint: 'Potten, bakken, meubels…' },
};
export const LIVING = cat => cat !== 'materiaal';

export const SUN = {
  vol:     'Volle zon',
  half:    'Halfschaduw',
  schaduw: 'Schaduw',
};
export const FROST = {
  winterhard: 'Winterhard',
  matig:      'Beschermen bij strenge vorst',
  gevoelig:   'Niet winterhard',
};
export const WATER = {
  droog:   'Weinig water',
  normaal: 'Gemiddeld water',
  vochtig: 'Veel water',
};
export const TRAITS = {
  bees:      'Bijen & vlinders',
  scent:     'Geurend',
  edible:    'Eetbaar',
  cut:       'Snijbloem',
  evergreen: 'Wintergroen',
  toxic:     'Giftig voor huisdieren',
};
export const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const MONTHS_LONG = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
  'augustus', 'september', 'oktober', 'november', 'december'];

// Vormen voor de tekeningen, met een begrijpelijke naam.
export const ART_FORMS = {
  mound:   'Bolle plant',
  spikes:  'Bloeiaren',
  grass:   'Gras',
  fern:    'Varen',
  shrub:   'Struik met bloemen',
  tulip:   'Bolbloem (tulp)',
  daisy:   'Bloem op steel',
  single:  'Enkele bloemen met hart',
  globe:   'Bolronde bloemhoofden',
  climber: 'Klimplant',
  hedge:   'Haag (geschoren)',
  trailing:'Kruipend',
  tree:    'Boom (rond)',
  maple:   'Boom (breed)',
  birch:   'Boom (berk)',
  pot:     'Bloempot',
  planter: 'Plantenbak',
  birdbath:'Vogelbad',
  bench:   'Bank',
  compost: 'Kist / bak',
};
export const ART_DETAILS = ['spike', 'daisy', 'cup', 'cluster', 'rose', 'leaf', 'palm', 'smallleaf',
  'grass', 'fern', 'blossom', 'fruit', 'top', 'five', 'bell', 'umbel', 'needle'];

const DEFAULT_ART = {
  plant:     { form: 'mound',  detail: 'leaf' },
  struik:    { form: 'shrub',  detail: 'cluster' },
  bloem:     { form: 'daisy',  detail: 'daisy' },
  boom:      { form: 'tree',   detail: 'leaf' },
  materiaal: { form: 'pot',    detail: 'top' },
};
const DEFAULT_COLOR = { plant: '#7aa35f', struik: '#5f8f4e', bloem: '#e58fb5', boom: '#4f7f45', materiaal: '#c4825a' };

export function newLibraryItem(category = 'plant') {
  return {
    id: newId(),
    category,
    name: '',
    latinName: '',
    description: '',
    notes: '',
    color: DEFAULT_COLOR[category],
    // Standaardbreedte voor een nieuw item (aanpasbaar): vaste planten 40 cm.
    spread: category === 'boom' ? 400 : category === 'struik' ? 120 : category === 'plant' ? 40 : 50,
    depth: 50,
    shape: 'circle',
    height: category === 'boom' ? 500 : category === 'struik' ? 150 : 50,
    bloomMonths: [],
    flowerColors: [],
    sun: [],
    frost: 'winterhard',
    water: 'normaal',
    traits: [],
    art: { ...DEFAULT_ART[category], foliage: '#6f9a58', flower: '#e58fb5', trunk: '#7a5a43' },
    photos: [illustrationPhoto('habit'), illustrationPhoto('detail')],
    favorite: false,
    builtin: false,
    updatedAt: new Date().toISOString(),
  };
}

export function illustrationPhoto(view) {
  return { id: newId(), type: 'illustration', view };
}

// ---------- Controle van ingelezen gegevens ----------

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : d);
const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const pick = (v, allowed, d) => (Object.prototype.hasOwnProperty.call(allowed, v) ? v : d);
const list = (v, allowed) => (Array.isArray(v) ? [...new Set(v.filter(x => Object.prototype.hasOwnProperty.call(allowed, x)))] : []);

export function sanitizeLibraryItem(it) {
  if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !it.id) return null;
  const updatedAt = typeof it.updatedAt === 'string' && !isNaN(Date.parse(it.updatedAt)) ? it.updatedAt : new Date(0).toISOString();
  if (it.deleted) return { id: it.id, deleted: true, updatedAt };
  const category = pick(it.category, CATEGORIES, 'plant');
  const art = it.art && typeof it.art === 'object' ? it.art : {};
  const photos = Array.isArray(it.photos) ? it.photos.map(sanitizePhoto).filter(Boolean) : [];
  return {
    ...it, // onbekende velden behouden
    id: it.id,
    category,
    name: str(it.name, 120) || 'Naamloos',
    latinName: str(it.latinName, 120),
    description: str(it.description),
    notes: str(it.notes),
    color: safeColor(it.color, DEFAULT_COLOR[category]),
    spread: num(it.spread, 50),
    depth: num(it.depth, 50),
    shape: it.shape === 'rect' ? 'rect' : 'circle',
    height: num(it.height, 50),
    bloomMonths: Array.isArray(it.bloomMonths)
      ? [...new Set(it.bloomMonths.map(Number).filter(m => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b)
      : [],
    flowerColors: Array.isArray(it.flowerColors) ? it.flowerColors.map(c => safeColor(c, null)).filter(Boolean).slice(0, 4) : [],
    sun: list(it.sun, SUN),
    frost: pick(it.frost, FROST, 'winterhard'),
    water: pick(it.water, WATER, 'normaal'),
    traits: list(it.traits, TRAITS),
    art: {
      form: pick(art.form, ART_FORMS, DEFAULT_ART[category].form),
      detail: ART_DETAILS.includes(art.detail) ? art.detail : DEFAULT_ART[category].detail,
      foliage: safeColor(art.foliage, '#6f9a58'),
      flower: safeColor(art.flower, '#e58fb5'),
      trunk: safeColor(art.trunk, '#7a5a43'),
    },
    photos,
    favorite: !!it.favorite,
    builtin: !!it.builtin,
    updatedAt,
  };
}

function sanitizePhoto(p) {
  if (!p || typeof p !== 'object') return null;
  const id = typeof p.id === 'string' && p.id ? p.id : newId();
  if (p.type === 'illustration') return { id, type: 'illustration', view: p.view === 'detail' ? 'detail' : 'habit' };
  if (p.type === 'image' && typeof p.src === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(p.src)) {
    return { id, type: 'image', src: p.src };
  }
  return null;
}

/**
 * Voegt items uit een bestand samen met de lokale bibliotheek.
 * Per item wint de nieuwste versie (updatedAt). Niets gaat stil verloren:
 * een lokaal item dat nieuwer is blijft staan.
 * @returns {{ toWrite: object[], added: number, updated: number }}
 */
export function planLibraryMerge(localItems, incoming) {
  const local = new Map(localItems.map(i => [i.id, i]));
  const toWrite = [];
  let added = 0, updated = 0;
  for (const it of incoming) {
    const cur = local.get(it.id);
    if (!cur) {
      toWrite.push(it);
      if (!it.deleted) added++;
    } else if (Date.parse(it.updatedAt) > Date.parse(cur.updatedAt)) {
      toWrite.push(it);
      updated++;
    }
  }
  return { toWrite, added, updated };
}

// ---------- Weergave ----------

export function formatCm(cm) {
  if (cm >= 100) return (Math.round(cm / 10) / 10).toString().replace('.', ',') + ' m';
  return Math.round(cm) + ' cm';
}

// "juni – augustus", of "april en juni" bij losse maanden.
export function formatMonths(months) {
  if (!months || !months.length) return '';
  const ranges = [];
  let start = months[0], prev = months[0];
  for (const m of months.slice(1).concat([null])) {
    if (m === prev + 1) { prev = m; continue; }
    ranges.push(start === prev ? MONTHS_LONG[start - 1] : `${MONTHS_LONG[start - 1]} – ${MONTHS_LONG[prev - 1]}`);
    start = prev = m;
  }
  return ranges.join(', ');
}
