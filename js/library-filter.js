// Filters voor de bibliotheek (en het paneel "Toevoegen"):
// bloeimaand, standplaats, vorst, water, hoogte en kenmerken.

import { SUN, FROST, WATER, TRAITS, MONTHS } from './library-model.js';

export const HEIGHTS = {
  laag:   { label: 'Laag (tot 50 cm)',     test: h => h < 50 },
  middel: { label: 'Middel (50 cm – 1,5 m)', test: h => h >= 50 && h <= 150 },
  hoog:   { label: 'Hoog (meer dan 1,5 m)', test: h => h > 150 },
};

export function createFilter() {
  return { months: new Set(), sun: new Set(), frost: new Set(), water: new Set(), height: new Set(), traits: new Set() };
}

export function filterCount(f) {
  return f.months.size + f.sun.size + f.frost.size + f.water.size + f.height.size + f.traits.size;
}

export function clearFilter(f) {
  for (const k of Object.keys(f)) f[k].clear();
}

const intersects = (arr, set) => arr.some(x => set.has(x));

/** Binnen één groep: "één van"; tussen groepen: "en". Kenmerken: alle gekozen. */
export function matchesFilter(it, f) {
  if (f.months.size && !intersects(it.bloomMonths, f.months)) return false;
  if (f.sun.size && !intersects(it.sun, f.sun)) return false;
  if (f.frost.size && !f.frost.has(it.frost)) return false;
  if (f.water.size && (it.category === 'materiaal' || !f.water.has(it.water))) return false;
  if (f.height.size && ![...f.height].some(k => HEIGHTS[k].test(it.height))) return false;
  if (f.traits.size && ![...f.traits].every(t => it.traits.includes(t))) return false;
  return true;
}

/** Korte omschrijving, bv. "bloeit in jun, jul · halfschaduw". */
export function describeFilter(f) {
  const parts = [];
  if (f.months.size) parts.push('bloeit in ' + [...f.months].sort((a, b) => a - b).map(m => MONTHS[m - 1]).join(', '));
  if (f.sun.size) parts.push([...f.sun].map(s => SUN[s].toLowerCase()).join(' of '));
  if (f.frost.size) parts.push([...f.frost].map(s => FROST[s].toLowerCase()).join(' of '));
  if (f.water.size) parts.push([...f.water].map(s => WATER[s].toLowerCase()).join(' of '));
  if (f.height.size) parts.push([...f.height].map(s => s).join(' of '));
  if (f.traits.size) parts.push([...f.traits].map(t => TRAITS[t].toLowerCase()).join(' + '));
  return parts.join(' · ');
}

// ---------- Venster ----------

const dlg = document.getElementById('filter-dialog');

/**
 * Opent het filtervenster. Wijzigingen gelden meteen (onChange), zodat de lijst
 * erachter live meeverandert.
 * @param {ReturnType<typeof createFilter>} f
 * @param {{ count: () => number, onChange: () => void }} o
 */
export function openFilterDialog(f, { count, onChange }) {
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'onclick') n.addEventListener('click', v);
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids.filter(k => k != null));
    return n;
  };
  const toggles = [];
  const section = (title, set, entries, cls = 'toggle') => {
    const wrap = el('div', { class: 'toggles' });
    for (const [key, label] of entries) {
      const b = el('button', { type: 'button', class: cls, 'aria-pressed': String(set.has(key)) }, label);
      b.addEventListener('click', () => {
        if (set.has(key)) set.delete(key); else set.add(key);
        b.setAttribute('aria-pressed', String(set.has(key)));
        changed();
      });
      toggles.push([b, set, key]);
      wrap.append(b);
    }
    return el('div', { class: 'filter-section' }, el('h3', {}, title), wrap);
  };

  const countBtn = el('button', { type: 'button', class: 'btn btn-primary', onclick: () => dlg.close() });
  const clearBtn = el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => {
    clearFilter(f);
    for (const [b] of toggles) b.setAttribute('aria-pressed', 'false');
    changed();
  } }, 'Wis alles');
  function changed() {
    onChange();
    const n = count();
    countBtn.textContent = n === 1 ? 'Toon 1 resultaat' : `Toon ${n} resultaten`;
    clearBtn.disabled = filterCount(f) === 0;
  }

  dlg.replaceChildren(el('div', { class: 'filter-body' },
    el('div', { class: 'filter-head' },
      el('h2', {}, 'Filter'),
      el('button', { type: 'button', class: 'btn btn-ghost btn-icon', 'aria-label': 'Sluiten', onclick: () => dlg.close() }, '✕')),
    section('Bloeit in', f.months, MONTHS.map((m, i) => [i + 1, m]), 'toggle toggle-month'),
    section('Standplaats', f.sun, Object.entries(SUN)),
    section('Hoogte', f.height, Object.entries(HEIGHTS).map(([k, v]) => [k, v.label])),
    section('Water', f.water, Object.entries(WATER)),
    section('Vorst', f.frost, Object.entries(FROST)),
    section('Kenmerken', f.traits, Object.entries(TRAITS)),
    el('p', { class: 'field-help' }, 'Binnen een groep is één keuze genoeg; bij Kenmerken moeten ze allemaal kloppen.'),
  ), el('div', { class: 'sheet-buttons sticky' }, clearBtn, el('span', { class: 'spacer' }), countBtn));
  changed();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
}
