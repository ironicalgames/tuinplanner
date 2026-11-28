// Paneel "Inhoud" links van het tekenvlak:
// - in een plan: welke planten en materialen erin staan, met aantallen
// - in de tuin: welke vormen (bedden, paden, gazon…) er zijn, met maten
// Tikken selecteert (en bij meerdere exemplaren: het volgende), muis erboven laat oplichten.

import { h, photoNode } from './library-view.js';
import { CATEGORIES, formatCm } from './library-model.js';
import { ELEMENT_KINDS, elementArea, formatMeters, formatArea } from './model.js';
import { safeColor } from './util.js';

const $ = id => document.getElementById(id);
const CAT_ORDER = ['boom', 'struik', 'plant', 'bloem', 'materiaal'];

function loadOpen() {
  try {
    const v = localStorage.getItem('tuinplanner.contentsOpen');
    if (v != null) return v === '1';
  } catch { /* */ }
  return matchMedia('(min-width: 1100px)').matches; // standaard open op brede schermen
}
function saveOpen(v) {
  try { localStorage.setItem('tuinplanner.contentsOpen', v ? '1' : '0'); } catch { /* */ }
}

export function createContentsUI({ editor, getItem }) {
  let open = loadOpen();
  const box = $('contents');

  const setOpen = v => { open = v; saveOpen(v); update(); };
  $('btn-contents').addEventListener('click', () => setOpen(!open));
  $('contents-close').addEventListener('click', () => setOpen(false));
  box.addEventListener('pointerleave', () => editor.setHighlight(null));

  function row({ key, media, title, meta, count, selected, onClick, highlight }) {
    const b = h('button', { type: 'button', class: 'contents-row' + (selected ? ' selected' : ''), dataset: { key } },
      media,
      h('span', { class: 'contents-text' },
        h('span', { class: 'contents-name' }, title),
        meta ? h('span', { class: 'contents-meta' }, meta) : null),
      count != null ? h('span', { class: 'contents-count' }, '×' + count) : null);
    b.addEventListener('click', onClick);
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') editor.setHighlight(highlight); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') editor.setHighlight(null); });
    return b;
  }

  function group(title, extra, rows) {
    return h('section', { class: 'contents-group' },
      h('h3', {}, title, extra ? h('span', { class: 'contents-group-extra' }, extra) : null),
      rows);
  }

  // Selecteer het volgende exemplaar uit een lijst (bij herhaald tikken).
  function selectNext(ids) {
    const i = ids.indexOf(editor.selectedId);
    const id = ids[(i + 1) % ids.length];
    editor.select(id);
    editor.reveal(id);
  }

  function renderPlan() {
    const plan = editor.plan;
    $('contents-title').textContent = 'In dit plan';
    const byItem = new Map();
    for (const pl of plan.placements) {
      if (!byItem.has(pl.itemId)) byItem.set(pl.itemId, []);
      byItem.get(pl.itemId).push(pl);
    }
    const n = plan.placements.length;
    $('contents-summary').textContent = n
      ? `${n} ${n === 1 ? 'element' : 'elementen'} · ${byItem.size} ${byItem.size === 1 ? 'soort' : 'soorten'}`
      : 'Nog leeg. Voeg planten toe met de knop Toevoegen.';
    const sel = editor.getSelected();
    const groups = new Map(CAT_ORDER.map(c => [c, []]));
    for (const [itemId, pls] of byItem) {
      const item = getItem(itemId);
      const ref = pls[0].ref;
      const cat = item ? item.category : ref.category;
      const media = item ? photoNode(item, item.photos[0], 'contents-thumb')
        : h('span', { class: 'contents-dot', style: `background:${safeColor(ref.color)}` });
      (groups.get(cat) || groups.get('plant')).push({
        name: item ? item.name : ref.name,
        el: row({
          key: itemId,
          media,
          title: item ? item.name : ref.name,
          meta: item ? (item.category === 'materiaal' ? null : `⌀ ${formatCm(item.spread)}`) : 'niet meer in de bibliotheek',
          count: pls.length,
          selected: sel && sel.itemId === itemId,
          highlight: { itemId },
          onClick: () => selectNext(pls.map(p => p.id)),
        }),
      });
    }
    const out = [];
    for (const [cat, rows] of groups) {
      if (!rows.length) continue;
      rows.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
      const count = rows.reduce((s, r) => s + Number(r.el.querySelector('.contents-count').textContent.slice(1)), 0);
      out.push(group(CATEGORIES[cat].plural, String(count), rows.map(r => r.el)));
    }
    return out;
  }

  function sizeOf(el) {
    if (el.shape === 'rect') return `${formatMeters(el.w)} × ${formatMeters(el.h)} m`;
    if (el.shape === 'ellipse') return el.w === el.h ? `⌀ ${formatMeters(el.w)} m` : `${formatMeters(el.w)} × ${formatMeters(el.h)} m`;
    return formatArea(elementArea(el));
  }

  function renderGarden() {
    const g = editor.garden;
    $('contents-title').textContent = 'In deze tuin';
    const n = g.elements.length;
    $('contents-summary').textContent = n
      ? `${n} ${n === 1 ? 'vorm' : 'vormen'} · tuin ${formatMeters(g.width)} × ${formatMeters(g.depth)} m`
      : 'Nog leeg. Teken bedden, paden of gazon met de knoppen bovenaan.';
    const out = [];
    for (const [kind, k] of Object.entries(ELEMENT_KINDS)) {
      const els = g.elements.filter(e => e.kind === kind);
      if (!els.length) continue;
      const area = els.reduce((s, e) => s + elementArea(e), 0);
      out.push(group(k.label, formatArea(area), els.map((el, i) => row({
        key: el.id,
        media: h('span', { class: 'contents-swatch', style: `background:${k.fill};border-color:${k.stroke}` }),
        title: el.name || (els.length > 1 ? `${k.label} ${i + 1}` : k.label),
        meta: sizeOf(el),
        selected: editor.selectedId === el.id,
        highlight: { id: el.id },
        onClick: () => { editor.select(el.id); editor.reveal(el.id); },
      }))));
    }
    return out;
  }

  function update() {
    $('btn-contents').setAttribute('aria-pressed', String(open));
    box.hidden = !open;
    if (!open || !editor.garden) return;
    const list = $('contents-list');
    const scroll = list.scrollTop;
    list.replaceChildren(...(editor.mode === 'plan' && editor.plan ? renderPlan() : renderGarden()));
    list.scrollTop = scroll;
  }

  return { update };
}
