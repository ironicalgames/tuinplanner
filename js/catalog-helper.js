// Hulpje om de meegeleverde plantencatalogus compact te kunnen schrijven.
//
// item(categorie, slug, naam, Latijnse naam, {
//   h   hoogte (cm)              w   volwassen breedte (cm)
//   b   bloeimaanden [1..12]     fc  bloemkleuren ['#rrggbb']
//   sun 'v' vol, 'h' half, 's' schaduw (bv. 'vh')
//   fr  vorst: 'w' winterhard (standaard), 'm' beschermen, 'g' niet winterhard
//   wa  water: 'd' droog, 'n' normaal (standaard), 'v' vochtig
//   t   kenmerken, gescheiden door spaties (bees scent edible cut evergreen toxic)
//   a   tekening 'vorm/detail'   fo bladkleur   fl kleur voor de tekening   tr stamkleur
//   c   kleur in het plan (standaard: bloemkleur, of bladkleur bij witte bloemen)
//   d   beschrijving             n   tips
//   shape/depth  voor elementen die als rechthoek in het plan komen
// })

const T = '2026-11-28T00:00:00.000Z';
const SUNS = { v: 'vol', h: 'half', s: 'schaduw' };
const FR = { w: 'winterhard', m: 'matig', g: 'gevoelig' };
const WA = { d: 'droog', n: 'normaal', v: 'vochtig' };

/** Maanden van a t.e.m. b. */
export const m = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.82;
}

export function item(category, slug, name, latinName, o) {
  const [form, detail] = o.a.split('/');
  const fc = o.fc || [];
  const fo = o.fo || '#6f9a58';
  return {
    id: 'ex-' + slug,
    category, name, latinName,
    description: o.d || '',
    notes: o.n || '',
    color: o.c || (fc[0] && !isLight(fc[0]) ? fc[0] : fo),
    spread: o.w,
    depth: o.depth || 50,
    shape: o.shape || 'circle',
    height: o.h,
    bloomMonths: o.b || [],
    flowerColors: fc,
    sun: [...(o.sun || '')].map(k => SUNS[k]),
    frost: FR[o.fr || 'w'],
    water: WA[o.wa || 'n'],
    traits: o.t ? o.t.split(' ') : [],
    art: { form, detail, foliage: fo, flower: o.fl || fc[0] || fo, trunk: o.tr || '#7a5a43' },
    photos: [
      { id: `ex-${slug}-1`, type: 'illustration', view: 'habit' },
      { id: `ex-${slug}-2`, type: 'illustration', view: 'detail' },
    ],
    builtin: true,
    updatedAt: T,
  };
}
