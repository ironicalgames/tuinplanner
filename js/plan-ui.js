// Alles rond tuinplannen in het tekenvlak:
// - wisselen tussen "Tuin" en een plan, plannen maken / hernoemen / verwijderen
// - paneel "Toevoegen" (bibliotheek doorzoeken, tikken of slepen om te plaatsen)
// - paneel met het geselecteerde element (foto, gegevens, maat)
// - kaartje bij muis boven een element (Mac)

import { h, photoNode, searchText, sizeText, monthBar, icon } from './library-view.js';
import { CATEGORIES, LIVING, formatCm } from './library-model.js';
import { createPlan, copyPlan, suggestPlanName } from './model.js';
import { showDialog, confirmDialog, toast } from './ui.js';
import { normalizeText, safeColor } from './util.js';
import { inHeightRange } from './editor.js';
import { createFilter, matchesFilter, filterCount, openFilterDialog } from './library-filter.js';

const $ = id => document.getElementById(id);
const DRAG_SLOP = 10;

/**
 * @param {object} o
 * @param {import('./editor.js').Editor} o.editor
 * @param {() => object} o.getGarden
 * @param {() => object[]} o.getLibraryItems
 * @param {(id:string) => object|null} o.getItem
 * @param {(item:object) => void} o.openLibraryDetail
 * @param {() => void} o.onGardenChanged       plannen toegevoegd/verwijderd → bewaren
 * @param {(ui:{mode:string, planId:string|null}) => void} o.onUiState  onthouden welk plan open was
 */
export function createPlanUI({ editor, getGarden, getLibraryItems, getItem, openLibraryDetail, onGardenChanged, onUiState, onUpdate = () => {} }) {
  const picker = { open: false, category: 'all', query: '', filter: createFilter() };
  const menu = $('plan-menu');

  // ======================================================================
  // Modus en plannen
  // ======================================================================

  function enterGarden() {
    closeMenu();
    editor.setMode('garden');
    onUiState({ mode: 'garden', planId: null });
    update();
  }

  function enterPlan(planId) {
    closeMenu();
    editor.setMode('plan', planId);
    onUiState({ mode: 'plan', planId });
    if (editor.plan && !editor.plan.placements.length && matchMedia('(min-width: 761px)').matches) {
      picker.open = true;
    }
    update();
  }

  function latestPlan() {
    const plans = getGarden().plans;
    return plans.length ? [...plans].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] : null;
  }

  async function newPlanDialog() {
    closeMenu();
    const garden = getGarden();
    const wrap = h('div', { class: 'form-grid' });
    const name = h('input', { type: 'text', name: 'name', required: true, maxlength: '60', value: suggestPlanName(garden), autocomplete: 'off' });
    wrap.append(h('label', { class: 'field field-wide' }, h('span', {}, 'Naam van het plan'), name));
    let start = null;
    if (garden.plans.length) {
      const latest = latestPlan();
      start = h('select', { name: 'start' },
        h('option', { value: '' }, 'Een leeg plan'),
        garden.plans.map(p => h('option', { value: p.id, selected: p === latest }, `Een kopie van "${p.name}"`)));
      wrap.append(h('label', { class: 'field field-wide' }, h('span', {}, 'Begin met'), start),
        h('p', { class: 'field-help field-wide' }, 'Met een kopie van vorig jaar hoef je de vaste planten niet opnieuw te zetten.'));
    }
    const res = await showDialog({
      title: 'Nieuw plan',
      message: wrap,
      buttons: [{ label: 'Annuleer', value: 'cancel' }, { label: 'Maak plan', value: 'ok', variant: 'primary', validate: true }],
      onOpen: () => { if (matchMedia('(pointer: fine)').matches) name.select(); },
    });
    if (res !== 'ok') return;
    const n = name.value.trim() || suggestPlanName(garden);
    const src = start && start.value ? garden.plans.find(p => p.id === start.value) : null;
    const plan = src ? copyPlan(src, n) : createPlan(n);
    garden.plans.push(plan);
    garden.updatedAt = new Date().toISOString();
    onGardenChanged();
    enterPlan(plan.id);
    toast(src ? `"${n}" gemaakt als kopie van "${src.name}".` : `"${n}" gemaakt.`);
  }

  async function renamePlan() {
    closeMenu();
    const plan = editor.plan;
    if (!plan) return;
    const name = h('input', { type: 'text', required: true, maxlength: '60', value: plan.name, autocomplete: 'off' });
    const res = await showDialog({
      title: 'Plan hernoemen',
      message: h('label', { class: 'field' }, h('span', {}, 'Naam van het plan'), name),
      buttons: [{ label: 'Annuleer', value: 'cancel' }, { label: 'Bewaar', value: 'ok', variant: 'primary', validate: true }],
      onOpen: () => { if (matchMedia('(pointer: fine)').matches) name.select(); },
    });
    if (res !== 'ok' || !name.value.trim()) return;
    plan.name = name.value.trim();
    plan.updatedAt = getGarden().updatedAt = new Date().toISOString();
    onGardenChanged();
    update();
  }

  async function deletePlan() {
    closeMenu();
    const plan = editor.plan;
    if (!plan) return;
    const n = plan.placements.length;
    const ok = await confirmDialog(`"${plan.name}" verwijderen?`,
      `Het plan${n ? ` met ${n} ${n === 1 ? 'element' : 'elementen'}` : ''} wordt verwijderd. De tuin zelf blijft bestaan.` +
      '\n\nAls je het plan eerder als bestand bewaard hebt, zit het daar nog in.',
      'Verwijder', 'danger');
    if (!ok) return;
    const garden = getGarden();
    garden.plans = garden.plans.filter(p => p.id !== plan.id);
    garden.updatedAt = new Date().toISOString();
    editor.forgetHistory(plan.id);
    onGardenChanged();
    const next = latestPlan();
    if (next) enterPlan(next.id); else enterGarden();
    toast(`"${plan.name}" is verwijderd.`);
  }

  // ---------- Menu met plannen ----------

  function openMenu() {
    const garden = getGarden();
    menu.replaceChildren(
      h('div', { class: 'menu-title' }, 'Plannen'),
      ...garden.plans.map(p => h('button', {
        type: 'button', role: 'menuitemradio', class: 'menu-item', 'aria-checked': String(editor.plan === p),
        onclick: () => enterPlan(p.id),
      }, h('span', { class: 'menu-check' }, editor.plan === p ? '✓' : ''), p.name,
        h('span', { class: 'menu-meta' }, `${p.placements.length}`))),
      h('hr'),
      h('button', { type: 'button', role: 'menuitem', class: 'menu-item', onclick: newPlanDialog },
        h('span', { class: 'menu-check' }, '+'), 'Nieuw plan…'),
      editor.plan ? h('button', { type: 'button', role: 'menuitem', class: 'menu-item', onclick: renamePlan },
        h('span', { class: 'menu-check' }), 'Naam wijzigen…') : null,
      editor.plan ? h('button', { type: 'button', role: 'menuitem', class: 'menu-item danger', onclick: deletePlan },
        h('span', { class: 'menu-check' }), 'Verwijder dit plan…') : null,
    );
    const r = $('btn-mode-plan').getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - 280)) + 'px';
    menu.style.top = (r.bottom + 6) + 'px';
    menu.hidden = false;
  }
  function closeMenu() { menu.hidden = true; }
  document.addEventListener('pointerdown', e => {
    if (!menu.hidden && !menu.contains(e.target) && !$('btn-mode-plan').contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

  $('btn-mode-garden').addEventListener('click', () => { if (editor.mode !== 'garden') enterGarden(); });
  $('btn-mode-plan').addEventListener('click', () => {
    if (!menu.hidden) return closeMenu();
    if (editor.mode === 'plan') return openMenu();
    const p = latestPlan();
    if (p) enterPlan(p.id); else newPlanDialog();
  });

  // ======================================================================
  // Paneel "Toevoegen"
  // ======================================================================

  const tabs = $('picker-tabs');
  for (const [key, label] of [['all', 'Alles'], ['fav', '★'], ...Object.entries(CATEGORIES).map(([k, c]) => [k, c.plural])]) {
    tabs.append(h('button', { type: 'button', class: 'tab', dataset: { cat: key },
      onclick: () => { picker.category = key; renderPicker(); } }, label));
  }
  $('picker-search').addEventListener('input', e => { picker.query = e.target.value; renderPicker(); });
  $('picker-filter').addEventListener('click', () => openFilterDialog(picker.filter, {
    count: () => pickerItems().length,
    onChange: renderPicker,
  }));
  $('picker-close').addEventListener('click', () => { picker.open = false; if (editor.tool === 'place') editor.setTool('select'); update(); });
  $('btn-picker').addEventListener('click', () => {
    picker.open = !picker.open || !!editor.getSelected();
    if (editor.getSelected()) editor.select(null);
    update();
  });
  $('btn-empty-add').addEventListener('click', () => { picker.open = true; update(); });

  function pickerItems() {
    const words = normalizeText(picker.query).split(/\s+/).filter(Boolean);
    return getLibraryItems().filter(it =>
      (picker.category === 'all' || (picker.category === 'fav' ? it.favorite : it.category === picker.category)) &&
      matchesFilter(it, picker.filter) &&
      (!words.length || words.every(w => searchText(it).includes(w))));
  }

  function renderPicker() {
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.cat === picker.category));
    const n = filterCount(picker.filter);
    $('picker-filter-count').hidden = !n;
    $('picker-filter-count').textContent = n;
    $('picker-filter').classList.toggle('active', n > 0);
    const items = pickerItems();
    const list = $('picker-list');
    list.replaceChildren();
    if (!items.length) {
      list.append(h('p', { class: 'muted small' }, picker.category === 'fav' && !getLibraryItems().some(i => i.favorite)
        ? 'Nog geen favorieten. Maak ze in de bibliotheek met het sterretje.'
        : 'Niets gevonden.'));
    }
    for (const it of items) list.append(pickerItem(it));
  }

  function pickerItem(it) {
    const active = editor.tool === 'place' && editor.placeItem && editor.placeItem.id === it.id;
    const btn = h('button', { type: 'button', class: 'picker-item' + (active ? ' active' : ''), 'aria-pressed': String(active) },
      photoNode(it, it.photos[0], 'picker-thumb', true),
      h('span', { class: 'picker-text' },
        h('span', { class: 'picker-name' }, it.favorite ? h('span', { class: 'fav-mark' }, '★ ') : null, it.name),
        h('span', { class: 'picker-meta' },
          h('span', { class: 'color-dot', style: `background:${safeColor(it.color)}` }),
          LIVING(it.category) ? `⌀ ${formatCm(it.spread)}` : sizeText(it))));
    let drag = null, suppressClick = false;
    btn.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, active: false, ghost: null };
      // Muis: meteen vasthouden, anders mist het lijstje bewegingen als de muis snel wegschuift.
      // (Bij aanraking gebeurt dat vanzelf.)
      if (e.pointerType === 'mouse') { try { btn.setPointerCapture(e.pointerId); } catch { /* */ } }
    });
    btn.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.active) {
        // Alleen naar links (richting tuin) begint slepen; op en neer = lijst scrollen.
        if (Math.hypot(dx, dy) < DRAG_SLOP || !(dx < 0 && Math.abs(dx) > Math.abs(dy))) return;
        drag.active = true;
        try { btn.setPointerCapture(e.pointerId); } catch { /* */ }
        drag.ghost = makeGhost(it);
      }
      drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.active) return;
      d.ghost.remove();
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      if (e.type === 'pointerup') {
        const pl = editor.placeAtClient(it, e.clientX, e.clientY);
        if (pl) toast(`${it.name} geplaatst.`, 2000);
      }
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('click', () => {
      if (suppressClick) return;
      if (active) editor.setTool('select');
      else editor.startPlacing(it);
    });
    return btn;
  }

  function makeGhost(it) {
    const size = Math.max(28, Math.min(240, it.spread * editor.view.s));
    const g = h('div', { class: 'drag-ghost' + (it.shape === 'rect' ? ' rect' : '') });
    const col = safeColor(it.color);
    g.style.width = size + 'px';
    g.style.height = (it.shape === 'rect' ? Math.max(20, it.depth * editor.view.s) : size) + 'px';
    g.style.background = col;
    document.body.append(g);
    return g;
  }

  // ======================================================================
  // Paneel met het geselecteerde element
  // ======================================================================

  const pi = {
    box: $('plan-inspector'), title: $('pi-title'), body: $('pi-body'),
    w: $('pi-w'), h: $('pi-h'), hField: $('pi-h-field'), wLabel: $('pi-w-label'), help: $('pi-size-help'),
  };
  let piShownFor = null;

  function renderPlanInspector(pl) {
    const item = getItem(pl.itemId);
    pi.title.textContent = item ? item.name : pl.ref.name;
    const setIfIdle = (input, v) => { if (document.activeElement !== input) input.value = v; };
    const toM = cm => String(Math.round(cm) / 100);
    const round = pl.shape !== 'rect';
    pi.hField.hidden = round;
    pi.wLabel.textContent = round ? 'Breedte in het plan (m)' : 'Breedte (m)';
    setIfIdle(pi.w, toM(pl.w));
    setIfIdle(pi.h, toM(pl.h));
    pi.help.textContent = item && LIVING(item.category) ? `Volgroeid wordt hij ongeveer ${formatCm(item.spread)} breed.` : '';
    $('pi-library').hidden = !item;
    $('pi-place-more').hidden = !item;

    // De rest enkel opnieuw opbouwen als het om een ander element gaat.
    const key = pl.id + '|' + (item ? item.updatedAt : 'x');
    if (piShownFor === key) return;
    piShownFor = key;
    if (!item) {
      pi.body.replaceChildren(h('p', { class: 'notes' }, 'Dit element staat niet meer in de bibliotheek. Het blijft wel in je plan staan.'));
      return;
    }
    const facts = h('div', { class: 'lib-facts' }, h('span', {}, sizeText(item)),
      item.sun.length ? h('span', { class: 'sun-icons' }, item.sun.map(icon)) : null);
    pi.body.replaceChildren(
      photoNode(item, item.photos[0], 'pi-photo'),
      h('div', { class: 'pi-head' },
        h('span', { class: 'cat-chip cat-' + item.category }, CATEGORIES[item.category].label),
        item.latinName ? h('p', { class: 'latin' }, item.latinName) : null),
      facts,
      LIVING(item.category) && item.bloomMonths.length ? monthBar(item) : null,
      item.description ? h('p', { class: 'pi-desc' }, item.description) : null,
    );
  }

  const sizeChange = (input, apply) => {
    input.addEventListener('change', () => {
      const pl = editor.getSelected();
      const v = Math.round(parseFloat(String(input.value).replace(',', '.')) * 100);
      if (!pl || !(v > 0)) { update(); return; }
      editor.updateElement(pl.id, e => apply(e, Math.max(5, v)));
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  };
  // Bij een ronde plant: midden blijft op zijn plaats.
  sizeChange(pi.w, (e, v) => {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    e.w = v;
    if (e.shape !== 'rect') { e.h = v; e.y = cy - v / 2; }
    e.x = cx - v / 2;
  });
  sizeChange(pi.h, (e, v) => { const cy = e.y + e.h / 2; e.h = v; e.y = cy - v / 2; });

  $('pi-close').addEventListener('click', () => editor.select(null));
  $('pi-delete').addEventListener('click', () => editor.deleteSelected());
  $('pi-duplicate').addEventListener('click', () => editor.duplicateSelected());
  $('pi-library').addEventListener('click', () => {
    const pl = editor.getSelected();
    const item = pl && getItem(pl.itemId);
    if (item) openLibraryDetail(item);
  });
  $('pi-place-more').addEventListener('click', () => {
    const pl = editor.getSelected();
    const item = pl && getItem(pl.itemId);
    if (item) editor.startPlacing(item);
  });

  // ======================================================================
  // Kaartje bij muis boven een element
  // ======================================================================

  const card = $('hover-card');
  let cardFor = null;
  function hover(pl, clientX, clientY) {
    if (!pl) { card.hidden = true; cardFor = null; return; }
    const item = getItem(pl.itemId);
    if (cardFor !== pl.id) {
      cardFor = pl.id;
      card.replaceChildren(
        item ? photoNode(item, item.photos[0], 'hover-photo') : null,
        h('div', { class: 'hover-text' },
          h('strong', {}, item ? item.name : pl.ref.name),
          h('span', {}, pl.shape === 'rect'
            ? `${formatCm(pl.w)} × ${formatCm(pl.h)}`
            : `⌀ ${formatCm(pl.w)}${item && LIVING(item.category) ? ` · ↕ ${formatCm(item.height)}` : ''}`)));
    }
    card.hidden = false;
    const wr = $('canvas-wrap').getBoundingClientRect();
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x = clientX - wr.left + 18, y = clientY - wr.top + 18;
    if (x + cw > wr.width - 8) x = clientX - wr.left - cw - 18;
    if (y + ch > wr.height - 8) y = clientY - wr.top - ch - 18;
    card.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  }

  // ======================================================================
  // Alles bijwerken
  // ======================================================================

  // ======================================================================
  // Hoogtefilter: alleen planten van een bepaalde hoogte tonen
  // ======================================================================

  const HEIGHT_PRESETS = [
    { min: 0, max: 40, label: 'Tot 40 cm', hint: 'bodembedekkers, bollen' },
    { min: 40, max: 60, label: '40 – 60 cm', hint: 'lage vaste planten' },
    { min: 60, max: 150, label: '60 cm – 1,5 m', hint: 'hoge vaste planten' },
    { min: 150, max: 300, label: '1,5 – 3 m', hint: 'struiken' },
    { min: 300, max: Infinity, label: 'Vanaf 3 m', hint: 'bomen' },
  ];
  // Vaste keuzes: ondergrens niet inbegrepen (behalve bij 0), zodat een plant van 60 cm
  // alleen onder "40 – 60 cm" valt en niet ook onder "60 cm – 1,5 m".
  const presetFilter = p => ({ min: p.min, max: p.max, above: p.min > 0 });
  const heightMenu = $('height-menu');
  const heightBtn = $('btn-height');

  function heightLabel(f) {
    if (!f) return 'Alle planten';
    const p = f.above && HEIGHT_PRESETS.find(x => x.min === f.min && x.max === f.max);
    if (p) return p.label;
    if (f.max === Infinity) return `Vanaf ${formatCm(f.min)}`;
    if (f.min <= 0) return `Tot ${formatCm(f.max)}`;
    return `${formatCm(f.min)} – ${formatCm(f.max)}`;
  }

  // Hoeveel planten in dit plan zouden met deze filter zichtbaar zijn?
  function countFor(f) {
    let n = 0;
    for (const pl of editor.plan ? editor.plan.placements : []) {
      const hgt = editor.placementHeight(pl);
      if (hgt == null) continue;
      if (!f || inHeightRange(hgt, f)) n++;
    }
    return n;
  }

  function setHeight(f) {
    editor.setHeightFilter(f);
    closeHeightMenu();
    update();
  }

  function openHeightMenu() {
    const cur = editor.heightFilter;
    const same = (a, b) => a && b && a.min === b.min && a.max === b.max && !!a.above === !!b.above;
    const item = (f, label, hint) => h('button', {
      type: 'button', role: 'menuitemradio', class: 'menu-item', 'aria-checked': String(f ? same(f, cur) : !cur),
      onclick: () => setHeight(f),
    }, h('span', { class: 'menu-check' }, (f ? same(f, cur) : !cur) ? '✓' : ''),
      h('span', { class: 'height-item-text' }, label, hint ? h('small', {}, hint) : null),
      h('span', { class: 'menu-meta' }, String(countFor(f))));

    // Eigen grenzen, in cm.
    const minIn = h('input', { type: 'number', min: '0', step: '5', inputmode: 'numeric', placeholder: '0',
      value: cur && cur.min > 0 ? String(cur.min) : '' });
    const maxIn = h('input', { type: 'number', min: '0', step: '5', inputmode: 'numeric', placeholder: 'geen',
      value: cur && cur.max !== Infinity ? String(cur.max) : '' });
    const apply = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Toon');
    const form = h('form', { class: 'height-custom', onsubmit: e => {
      e.preventDefault();
      let min = parseFloat(minIn.value.replace(',', '.')), max = parseFloat(maxIn.value.replace(',', '.'));
      min = min > 0 ? min : 0;
      max = max > 0 ? max : Infinity;
      if (max < min) [min, max] = [max, min];
      setHeight(min === 0 && max === Infinity ? null : { min, max });
    } },
      h('div', { class: 'menu-title' }, 'Of kies zelf (in cm)'),
      h('div', { class: 'height-fields' },
        h('label', { class: 'field' }, h('span', {}, 'Van'), minIn),
        h('label', { class: 'field' }, h('span', {}, 'Tot'), maxIn),
        apply));

    heightMenu.replaceChildren(
      h('div', { class: 'menu-title' }, 'Toon planten met hoogte'),
      item(null, 'Alle planten'),
      ...HEIGHT_PRESETS.map(p => item(presetFilter(p), p.label, p.hint)),
      h('hr'),
      form,
    );
    heightMenu.hidden = false;
    const r = heightBtn.getBoundingClientRect();
    const w = heightMenu.offsetWidth;
    heightMenu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    heightMenu.style.top = (r.bottom + 6) + 'px';
    heightBtn.setAttribute('aria-expanded', 'true');
  }
  function closeHeightMenu() {
    heightMenu.hidden = true;
    heightBtn.setAttribute('aria-expanded', 'false');
  }
  heightBtn.addEventListener('click', () => (heightMenu.hidden ? openHeightMenu() : closeHeightMenu()));
  document.addEventListener('pointerdown', e => {
    if (!heightMenu.hidden && !heightMenu.contains(e.target) && !heightBtn.contains(e.target)) closeHeightMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeHeightMenu(); });

  function renderHeightButton() {
    const f = editor.heightFilter;
    $('height-label').textContent = heightLabel(f);
    heightBtn.classList.toggle('active', !!f);
  }

  function renderRecent() {
    const wrap = $('recent-chips');
    wrap.replaceChildren();
    if (!editor.plan) return;
    const seen = new Set(), recent = [];
    for (let i = editor.plan.placements.length - 1; i >= 0 && recent.length < 5; i--) {
      const id = editor.plan.placements[i].itemId;
      const item = getItem(id);
      if (!seen.has(id) && item) { seen.add(id); recent.push(item); }
    }
    for (const it of recent) {
      const active = editor.tool === 'place' && editor.placeItem && editor.placeItem.id === it.id;
      wrap.append(h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(active), title: `${it.name} plaatsen`,
        onclick: () => (active ? editor.setTool('select') : editor.startPlacing(it)),
      }, h('span', { class: 'swatch round', style: `background:${safeColor(it.color)};border-color:${safeColor(it.color)}` }), it.name));
    }
  }

  function update() {
    const garden = getGarden();
    if (!garden) return;
    const inPlan = editor.mode === 'plan';
    $('btn-mode-garden').setAttribute('aria-pressed', String(!inPlan));
    $('btn-mode-plan').setAttribute('aria-pressed', String(inPlan));
    $('plan-name').textContent = inPlan ? editor.plan.name : garden.plans.length ? 'Plan' : 'Plan maken';
    $('garden-tools').hidden = inPlan;
    $('plan-tools').hidden = !inPlan;

    const sel = inPlan ? editor.getSelected() : null;
    pi.box.hidden = !sel;
    if (sel) renderPlanInspector(sel); else piShownFor = null;
    const showPicker = inPlan && picker.open && !sel;
    $('picker').hidden = !showPicker;
    $('btn-picker').setAttribute('aria-pressed', String(showPicker));
    if (showPicker) renderPicker();
    $('empty-plan').hidden = !(inPlan && !editor.plan.placements.length && !showPicker && editor.tool !== 'place');
    $('editor-view').classList.toggle('has-selection', !!sel || showPicker || !!editor.getSelected());
    renderRecent();
    renderHeightButton();
    if (!inPlan) { hover(null); closeHeightMenu(); }
    onUpdate();
  }

  return {
    update, hover, enterPlan, enterGarden, latestPlan, newPlanDialog,
    resetForGarden() { picker.open = false; picker.query = ''; $('picker-search').value = ''; closeMenu(); closeHeightMenu(); },
  };
}
