// Meegeleverde voorbeelden voor de bibliotheek: de eerste 25 (5 per categorie),
// aangevuld met de plantencatalogus (catalog-plants.js en catalog-woody.js).
// Vaste id's ('ex-…') zodat ze op Mac en iPad hetzelfde item zijn.
// ⚠️ Nieuwe voorbeelden toevoegen? Verhoog SEED_VERSION; bestaande items van
//    de gebruikster (ook aangepaste of verwijderde voorbeelden) blijven ongemoeid.

import { CATALOG_PLANTS } from './catalog-plants.js';
import { CATALOG_WOODY } from './catalog-woody.js';
import { CATALOG_OWN } from './catalog-own.js';

// 1 = eerste 25 voorbeelden, 2 = + 150 planten uit de catalogus, 3 = + planten uit haar eigen tuinplan
export const SEED_VERSION = 3;
const T = '2026-11-28T00:00:00.000Z';

const ex = (id, data) => ({
  id: 'ex-' + id,
  latinName: '', notes: '', depth: 50, shape: 'circle',
  bloomMonths: [], flowerColors: [], sun: [], frost: 'winterhard', water: 'normaal', traits: [],
  photos: [
    { id: `ex-${id}-1`, type: 'illustration', view: 'habit' },
    { id: `ex-${id}-2`, type: 'illustration', view: 'detail' },
  ],
  builtin: true,
  updatedAt: T,
  ...data,
});

const FIRST_ITEMS = [
  // ---------------- Planten (vaste planten en kruiden) ----------------
  ex('lavendel', {
    category: 'plant', name: 'Lavendel', latinName: 'Lavandula angustifolia',
    description: 'Geurende, grijsgroene plant met paarse bloeiaren. Een bijenmagneet, mooi langs paden en in borders.',
    notes: 'Na de bloei licht terugsnoeien, in het voorjaar in vorm knippen (niet in het oude hout).',
    color: '#8e7cc3', spread: 50, height: 60,
    bloomMonths: [6, 7, 8], flowerColors: ['#8e7cc3'], sun: ['vol'], water: 'droog',
    traits: ['bees', 'scent', 'evergreen'],
    art: { form: 'spikes', detail: 'spike', foliage: '#97a88f', flower: '#8e7cc3', trunk: '#7a5a43' },
  }),
  ex('salie', {
    category: 'plant', name: 'Bossalie', latinName: 'Salvia nemorosa',
    description: 'Rechtopstaande violetblauwe aren die lang bloeien. Sterk en makkelijk.',
    notes: 'Na de eerste bloei terugknippen: dan bloeit ze in september opnieuw.',
    color: '#5b4b9a', spread: 45, height: 50,
    bloomMonths: [6, 7, 8, 9], flowerColors: ['#5b4b9a'], sun: ['vol'], water: 'droog',
    traits: ['bees'],
    art: { form: 'spikes', detail: 'spike', foliage: '#6f8f5a', flower: '#5b4b9a', trunk: '#7a5a43' },
  }),
  ex('hosta', {
    category: 'plant', name: 'Hosta (hartlelie)', latinName: 'Hosta',
    description: 'Bladplant met grote, sierlijke bladeren. Ideaal voor schaduwrijke plekjes.',
    notes: 'Let op slakken in het voorjaar.',
    color: '#7fa18f', spread: 70, height: 45,
    bloomMonths: [7, 8], flowerColors: ['#c3b4dc'], sun: ['half', 'schaduw'], water: 'vochtig',
    traits: [],
    art: { form: 'mound', detail: 'leaf', foliage: '#7fa18f', flower: '#c3b4dc', trunk: '#7a5a43' },
  }),
  ex('siergras', {
    category: 'plant', name: 'Prachtriet (siergras)', latinName: 'Miscanthus sinensis',
    description: 'Hoog siergras met zilverachtige pluimen in de nazomer. Mooi in de wind en de hele winter door.',
    notes: 'Pas in maart terugknippen tot vlak boven de grond.',
    color: '#b5b07a', spread: 100, height: 150,
    bloomMonths: [8, 9, 10], flowerColors: ['#d6c39b'], sun: ['vol'],
    traits: [],
    art: { form: 'grass', detail: 'grass', foliage: '#9aa86a', flower: '#d6c39b', trunk: '#7a5a43' },
  }),
  ex('varen', {
    category: 'plant', name: 'Mannetjesvaren', latinName: 'Dryopteris filix-mas',
    description: 'Stoere, groene varen met sierlijk uitwaaierende bladeren. Geeft rust in schaduwhoeken.',
    color: '#4f7f45', spread: 80, height: 80,
    sun: ['half', 'schaduw'], water: 'vochtig',
    traits: [],
    art: { form: 'fern', detail: 'fern', foliage: '#4f8a45', flower: '#4f8a45', trunk: '#7a5a43' },
  }),

  // ---------------- Struiken ----------------
  ex('hortensia', {
    category: 'struik', name: 'Hortensia', latinName: 'Hydrangea macrophylla',
    description: 'Struik met grote bolle bloemschermen. In kalkarme grond worden ze blauw, anders roze.',
    notes: 'Niet snoeien in het najaar: de bloemknoppen voor volgend jaar zitten al aan de takken.',
    color: '#d98cb3', spread: 120, height: 120,
    bloomMonths: [7, 8, 9], flowerColors: ['#d98cb3', '#8fa8d8'], sun: ['half'], frost: 'matig', water: 'vochtig',
    traits: ['cut'],
    art: { form: 'shrub', detail: 'cluster', foliage: '#5f8f4e', flower: '#d98cb3', trunk: '#7a5a43' },
  }),
  ex('buxus', {
    category: 'struik', name: 'Buxus', latinName: 'Buxus sempervirens',
    description: 'Kleinbladige, wintergroene struik. Laat zich goed in bolletjes of haagjes knippen.',
    notes: 'Let op de buxusmot (rupsen) in de zomer.',
    color: '#4f7a3f', spread: 60, height: 60,
    sun: ['vol', 'half', 'schaduw'],
    traits: ['evergreen', 'toxic'],
    art: { form: 'mound', detail: 'smallleaf', foliage: '#4f7a3f', flower: '#4f7a3f', trunk: '#7a5a43' },
  }),
  ex('vlinderstruik', {
    category: 'struik', name: 'Vlinderstruik', latinName: 'Buddleja davidii',
    description: 'Snelgroeiende struik met lange, geurende bloeipluimen waar vlinders op afkomen.',
    notes: 'In maart flink terugsnoeien tot ongeveer 30 cm.',
    color: '#7b5ea7', spread: 200, height: 250,
    bloomMonths: [7, 8, 9], flowerColors: ['#7b5ea7'], sun: ['vol'],
    traits: ['bees', 'scent'],
    art: { form: 'shrub', detail: 'spike', foliage: '#7c9a6a', flower: '#7b5ea7', trunk: '#7a5a43' },
  }),
  ex('sering', {
    category: 'struik', name: 'Sering', latinName: 'Syringa vulgaris',
    description: 'Grote struik met heerlijk geurende lila trossen in mei.',
    notes: 'Uitgebloeide trossen wegknippen.',
    color: '#b79fd1', spread: 250, height: 300,
    bloomMonths: [5], flowerColors: ['#b79fd1'], sun: ['vol'],
    traits: ['scent', 'cut', 'bees'],
    art: { form: 'shrub', detail: 'cluster', foliage: '#5f8f4e', flower: '#b79fd1', trunk: '#7a5a43' },
  }),
  ex('roos', {
    category: 'struik', name: 'Struikroos', latinName: 'Rosa',
    description: 'Klassieke roos die de hele zomer door bloeit. Veel soorten geuren heerlijk.',
    notes: 'Snoeien in maart (als de forsythia bloeit). Uitgebloeide bloemen wegknippen.',
    color: '#e07a8f', spread: 80, height: 100,
    bloomMonths: [6, 7, 8, 9], flowerColors: ['#e07a8f'], sun: ['vol'],
    traits: ['scent', 'cut', 'bees'],
    art: { form: 'shrub', detail: 'rose', foliage: '#4f7a3f', flower: '#e07a8f', trunk: '#7a5a43' },
  }),

  // ---------------- Bloemen (eenjarigen en bollen) ----------------
  ex('tulp', {
    category: 'bloem', name: 'Tulp', latinName: 'Tulipa',
    description: 'Voorjaarsbloeier in bijna elke kleur. Plant de bollen in groepjes voor het mooiste effect.',
    notes: 'Bollen planten in oktober–november, ongeveer 10 cm diep.',
    color: '#d9483b', spread: 15, height: 40,
    bloomMonths: [4, 5], flowerColors: ['#d9483b'], sun: ['vol', 'half'],
    traits: ['cut', 'toxic'],
    art: { form: 'tulip', detail: 'cup', foliage: '#7fa36b', flower: '#d9483b', trunk: '#7a5a43' },
  }),
  ex('zonnebloem', {
    category: 'bloem', name: 'Zonnebloem', latinName: 'Helianthus annuus',
    description: 'Eenjarige reus met grote gele bloemen. Leuk om te zaaien met kinderen.',
    notes: 'Zaaien in mei, na de ijsheiligen. Vogels eten graag de zaden.',
    color: '#f2c230', spread: 50, height: 200,
    bloomMonths: [7, 8, 9], flowerColors: ['#f2c230'], sun: ['vol'], frost: 'gevoelig',
    traits: ['bees', 'edible', 'cut'],
    art: { form: 'daisy', detail: 'daisy', foliage: '#6f9a4a', flower: '#f2c230', trunk: '#7a5a43' },
  }),
  ex('dahlia', {
    category: 'bloem', name: 'Dahlia', latinName: 'Dahlia',
    description: 'Rijk bloeiende knolplant met bloemen in alle vormen en kleuren, tot aan de eerste vorst.',
    notes: 'Knollen na de eerste nachtvorst opgraven en vorstvrij bewaren.',
    color: '#e2725b', spread: 60, height: 100,
    bloomMonths: [7, 8, 9, 10], flowerColors: ['#e2725b'], sun: ['vol'], frost: 'gevoelig',
    traits: ['cut', 'bees'],
    art: { form: 'daisy', detail: 'daisy', foliage: '#5f8a4a', flower: '#e2725b', trunk: '#7a5a43' },
  }),
  ex('cosmos', {
    category: 'bloem', name: 'Cosmos', latinName: 'Cosmos bipinnatus',
    description: 'Luchtige eenjarige met fijn blad en roze, witte of paarse bloemen. Bloeit tot de herfst.',
    notes: 'Zaaien vanaf april binnen of mei buiten. Uitgebloeide bloemen wegknippen.',
    color: '#e58fb5', spread: 50, height: 120,
    bloomMonths: [7, 8, 9, 10], flowerColors: ['#e58fb5', '#ffffff'], sun: ['vol'], frost: 'gevoelig', water: 'droog',
    traits: ['bees', 'cut'],
    art: { form: 'daisy', detail: 'daisy', foliage: '#86ad62', flower: '#e58fb5', trunk: '#7a5a43' },
  }),
  ex('oost-indische-kers', {
    category: 'bloem', name: 'Oost-Indische kers', latinName: 'Tropaeolum majus',
    description: 'Kruipende of klimmende eenjarige met ronde blaadjes en oranje bloemen. Bloemen en blad zijn eetbaar.',
    notes: 'Zaaien in mei. Arme grond geeft meer bloemen.',
    color: '#ec7f2c', spread: 100, height: 30,
    bloomMonths: [6, 7, 8, 9, 10], flowerColors: ['#ec7f2c', '#f2c230'], sun: ['vol', 'half'], frost: 'gevoelig',
    traits: ['edible', 'bees'],
    art: { form: 'trailing', detail: 'daisy', foliage: '#86ad62', flower: '#ec7f2c', trunk: '#7a5a43' },
  }),

  // ---------------- Bomen ----------------
  ex('japanse-esdoorn', {
    category: 'boom', name: 'Japanse esdoorn', latinName: 'Acer palmatum',
    description: 'Sierlijke kleine boom met handvormige bladeren die in de herfst vurig rood kleuren.',
    notes: 'Beschut planten, uit de felle middagzon en de wind.',
    color: '#a8322d', spread: 400, height: 400,
    sun: ['half'],
    traits: [],
    art: { form: 'maple', detail: 'palm', foliage: '#b2412f', flower: '#b2412f', trunk: '#6b4a3a' },
  }),
  ex('appelboom', {
    category: 'boom', name: 'Appelboom (halfstam)', latinName: 'Malus domestica',
    description: 'Fruitboom met witroze bloesem in het voorjaar en appels in de herfst.',
    notes: 'Snoeien in de winter. Voor een goede oogst helpt een tweede appelboom in de buurt.',
    color: '#6f9a4a', spread: 400, height: 400,
    bloomMonths: [4, 5], flowerColors: ['#f4d6dc'], sun: ['vol'],
    traits: ['edible', 'bees'],
    art: { form: 'tree', detail: 'fruit', foliage: '#6f9a4a', flower: '#d9483b', trunk: '#7a5a43' },
  }),
  ex('sierkers', {
    category: 'boom', name: 'Japanse sierkers', latinName: "Prunus serrulata 'Kanzan'",
    description: 'Spectaculaire boom met dubbele roze bloesem in april. Mooie herfstkleur.',
    color: '#f1a7c1', spread: 500, height: 600,
    bloomMonths: [4, 5], flowerColors: ['#f1a7c1'], sun: ['vol'],
    traits: ['bees'],
    art: { form: 'maple', detail: 'blossom', foliage: '#f1a7c1', flower: '#f1a7c1', trunk: '#6b4a3a' },
  }),
  ex('berk', {
    category: 'boom', name: 'Ruwe berk', latinName: 'Betula pendula',
    description: 'Hoge, luchtige boom met witte stam en overhangende takken. Geeft lichte schaduw.',
    notes: 'Groeit snel en wordt groot: niet te dicht bij het huis planten.',
    color: '#9ab86a', spread: 600, height: 1500,
    bloomMonths: [4], flowerColors: ['#c9b56a'], sun: ['vol', 'half'],
    traits: [],
    art: { form: 'birch', detail: 'leaf', foliage: '#9ab86a', flower: '#c9b56a', trunk: '#efece4' },
  }),
  ex('krentenboompje', {
    category: 'boom', name: 'Krentenboompje', latinName: 'Amelanchier lamarckii',
    description: 'Kleine meerstammige boom: witte bloesem in april, eetbare bessen in juni en een prachtige herfstkleur.',
    color: '#c46a45', spread: 400, height: 500,
    bloomMonths: [4], flowerColors: ['#f7f3ea'], sun: ['vol', 'half'],
    traits: ['edible', 'bees'],
    art: { form: 'tree', detail: 'blossom', foliage: '#7a9a55', flower: '#f7f3ea', trunk: '#6b5a4a' },
  }),

  // ---------------- Materialen ----------------
  ex('terracotta-pot', {
    category: 'materiaal', name: 'Terracotta bloempot', latinName: '',
    description: 'Klassieke pot van gebakken klei. Ademt goed, dus planten krijgen geen natte voeten.',
    notes: 'Niet elke terracotta is vorstbestendig: in de winter leeg of beschut zetten.',
    color: '#c4825a', spread: 40, height: 35, frost: 'matig',
    art: { form: 'pot', detail: 'top', foliage: '#6f9a58', flower: '#c4825a', trunk: '#7a5a43' },
  }),
  ex('plantenbak', {
    category: 'materiaal', name: 'Houten plantenbak', latinName: '',
    description: 'Rechthoekige bak van hout, voor kruiden, groenten of bloemen op het terras.',
    notes: 'Binnenkant bekleden met worteldoek of folie zodat het hout langer meegaat.',
    color: '#a67c52', spread: 100, depth: 40, shape: 'rect', height: 40,
    art: { form: 'planter', detail: 'top', foliage: '#6f9a58', flower: '#a67c52', trunk: '#7a5a43' },
  }),
  ex('vogelbad', {
    category: 'materiaal', name: 'Vogelbad', latinName: '',
    description: 'Schaal met water op een voet. Vogels komen er drinken en badderen.',
    notes: 'Water regelmatig verversen; in de winter ijsvrij houden.',
    color: '#a9b4b8', spread: 50, height: 70, frost: 'matig',
    art: { form: 'birdbath', detail: 'top', foliage: '#6f9a58', flower: '#a9b4b8', trunk: '#7a5a43' },
  }),
  ex('tuinbank', {
    category: 'materiaal', name: 'Tuinbank', latinName: '',
    description: 'Houten bank voor twee à drie personen. Zet hem waar je het mooiste zicht hebt.',
    color: '#8a6a4a', spread: 150, depth: 60, shape: 'rect', height: 85,
    art: { form: 'bench', detail: 'top', foliage: '#6f9a58', flower: '#8a6a4a', trunk: '#7a5a43' },
  }),
  ex('compostbak', {
    category: 'materiaal', name: 'Compostbak', latinName: '',
    description: 'Houten bak voor tuin- en keukenafval. Na een jaar heb je je eigen compost.',
    notes: 'Op een halfschaduwrijke plek, rechtstreeks op de grond.',
    color: '#7a5a43', spread: 100, depth: 100, shape: 'rect', height: 80,
    art: { form: 'compost', detail: 'top', foliage: '#6f9a58', flower: '#7a5a43', trunk: '#7a5a43' },
  }),
];

export const EXAMPLE_ITEMS = [...FIRST_ITEMS, ...CATALOG_PLANTS, ...CATALOG_WOODY, ...CATALOG_OWN];
