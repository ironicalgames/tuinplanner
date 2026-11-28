// Scherm "Bibliotheek": zoeken, bekijken, toevoegen, aanpassen, verwijderen.
// Later ook te gebruiken om een element te kiezen voor het tuinplan.

import {
  CATEGORIES, LIVING, SUN, FROST, WATER, TRAITS, MONTHS, MONTHS_LONG, ART_FORMS,
  newLibraryItem, illustrationPhoto, formatCm, formatMonths,
} from './library-model.js';
import { getLibrary, saveLibraryItem, deleteLibraryItem, libraryFileStatus } from './library.js';
import { illustrationSVG } from './illustrations.js';
import { newId, normalizeText, safeColor } from './util.js';
import { confirmDialog, toast, relativeTime } from './ui.js';
import { createFilter, matchesFilter, filterCount, describeFilter, clearFilter, openFilterDialog } from './library-filter.js';

const $ = id => document.getElementById(id);

// Kleine hulp om DOM te bouwen: h('div', {class: 'x'}, 'tekst', kind, …)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const ICON = {
  vol: '<svg viewBox="0 0 24 24" class="ico"><circle cx="12" cy="12" r="4.5" fill="#f2c230" stroke="#c99a12"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="#c99a12"/></svg>',
  half: '<svg viewBox="0 0 24 24" class="ico"><circle cx="12" cy="12" r="7" stroke="#c99a12"/><path d="M12 5a7 7 0 010 14z" fill="#f2c230" stroke="none"/></svg>',
  schaduw: '<svg viewBox="0 0 24 24" class="ico"><circle cx="12" cy="12" r="7" fill="#8f8a7a" stroke="#6d6a5c"/></svg>',
};
export function icon(name) {
  const s = h('span', { class: 'sun-icon', title: SUN[name] });
  s.innerHTML = ICON[name];
  return s;
}

export function starButton(it, onToggle, cls = 'fav-btn') {
  const b = h('button', {
    type: 'button', class: cls + (it.favorite ? ' on' : ''), 'aria-pressed': String(!!it.favorite),
    'aria-label': it.favorite ? `${it.name} uit favorieten halen` : `${it.name} als favoriet bewaren`,
    title: it.favorite ? 'Favoriet' : 'Maak favoriet',
  }, it.favorite ? '★' : '☆');
  b.addEventListener('click', e => { e.stopPropagation(); onToggle(it); });
  return b;
}

export async function toggleFavorite(it) {
  return saveLibraryItem({ ...it, favorite: !it.favorite });
}

// Weergave (groot/compact) onthouden op dit toestel; geen ramp als dat niet lukt.
function loadPref(key, fallback) {
  try { return localStorage.getItem('tuinplanner.' + key) || fallback; } catch { return fallback; }
}
function savePref(key, value) {
  try { localStorage.setItem('tuinplanner.' + key, value); } catch { /* */ }
}

// ---------- Foto's ----------

// Lange lijsten: tekeningen pas maken als ze (bijna) in beeld komen.
// Zo blijft de bibliotheek vlot, ook met honderden planten op een iPad.
const lazyFill = new Map();
const lazyObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      lazyObserver.unobserve(e.target);
      const fill = lazyFill.get(e.target);
      lazyFill.delete(e.target);
      if (fill) fill();
    }
  }, { rootMargin: '400px' })
  : null;

export function photoNode(item, photo, cls = 'photo', lazy = false) {
  const box = h('div', { class: cls });
  const fill = () => {
    if (!photo) {
      box.innerHTML = illustrationSVG(item, 'habit');
    } else if (photo.type === 'image') {
      box.append(h('img', { src: photo.src, alt: '', loading: 'lazy', draggable: 'false' }));
    } else {
      box.innerHTML = illustrationSVG(item, photo.view);
      box.classList.add('is-illustration');
    }
  };
  if (lazy && lazyObserver) {
    // Opruimen: tekeningen van een vorige lijst die nooit in beeld kwamen.
    if (lazyFill.size > 400) {
      for (const b of lazyFill.keys()) if (!b.isConnected) { lazyObserver.unobserve(b); lazyFill.delete(b); }
    }
    lazyFill.set(box, fill);
    lazyObserver.observe(box);
  } else {
    fill();
  }
  return box;
}

// Verkleinen, zodat bestanden klein blijven (≈ 50–150 kB per foto).
async function resizeImage(file, max = 1000, quality = 0.78) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Zoeken ----------

export function searchText(it) {
  return normalizeText([
    it.name, it.latinName, it.description, it.notes,
    CATEGORIES[it.category]?.label, CATEGORIES[it.category]?.plural,
    ...it.sun.map(s => SUN[s]), FROST[it.frost], WATER[it.water],
    ...it.traits.map(t => TRAITS[t]),
    ...it.bloomMonths.map(m => MONTHS_LONG[m - 1]),
  ].join(' '));
}

export function sizeText(it) {
  if (it.category === 'materiaal') {
    return it.shape === 'rect' ? `${formatCm(it.spread)} × ${formatCm(it.depth)}` : `⌀ ${formatCm(it.spread)}`;
  }
  return `↕ ${formatCm(it.height)} · ↔ ${formatCm(it.spread)}`;
}

export function monthBar(it, small = false) {
  const col = safeColor(it.flowerColors[0] || it.color, '#e58fb5');
  const bar = h('div', { class: 'month-bar' + (small ? ' small' : ''), 'aria-label': 'Bloei: ' + formatMonths(it.bloomMonths) });
  MONTHS.forEach((m, i) => {
    const on = it.bloomMonths.includes(i + 1);
    const cell = h('span', { class: 'month' + (on ? ' on' : '') }, small ? '' : m[0].toUpperCase());
    if (on) cell.style.background = col;
    bar.append(cell);
  });
  return bar;
}

// ======================================================================

export function createLibraryView({ onBack, onChange = () => {} }) {
  const state = { items: [], category: 'all', query: '', filter: createFilter(), view: loadPref('libView', 'large') };
  const dlg = $('lib-dialog');
  let dialogGuard = null; // functie die true teruggeeft als sluiten mag

  // --- Tabs ---
  const tabs = $('lib-tabs');
  const tabDefs = [['all', 'Alles'], ['fav', '★ Favorieten'], ...Object.entries(CATEGORIES).map(([k, c]) => [k, c.plural])];
  for (const [key, label] of tabDefs) {
    tabs.append(h('button', {
      type: 'button', class: 'tab', dataset: { cat: key },
      onclick: () => { state.category = key; renderList(); },
    }, label));
  }

  $('lib-search').addEventListener('input', e => { state.query = e.target.value; renderList(); });
  $('lib-filter').addEventListener('click', () => openFilterDialog(state.filter, {
    count: () => filtered().length,
    onChange: renderList,
  }));
  $('lib-filter-clear').addEventListener('click', () => { clearFilter(state.filter); renderList(); });
  for (const b of document.querySelectorAll('#library-view .view-btn')) {
    b.addEventListener('click', () => { state.view = b.dataset.view; savePref('libView', state.view); renderList(); });
  }

  async function onStar(it) {
    await toggleFavorite(it);
    await refresh();
  }
  $('lib-back').addEventListener('click', onBack);
  $('lib-new').addEventListener('click', () => {
    const cat = CATEGORIES[state.category] ? state.category : 'plant';
    openEditor(newLibraryItem(cat), true);
  });

  dlg.addEventListener('cancel', e => {
    if (dialogGuard && !dialogGuard()) e.preventDefault();
  });
  dlg.addEventListener('click', e => {
    // Tik naast het venster = sluiten (zoals een gewoon blad op iPad).
    if (e.target === dlg) closeDialog();
  });

  async function closeDialog(force = false) {
    if (!force && dialogGuard && !(await dialogGuard(true))) return;
    dialogGuard = null;
    dlg.close();
  }

  async function show() {
    await refresh();
  }

  async function refresh() {
    state.items = await getLibrary();
    renderList();
    renderStatus();
    onChange(state.items);
  }

  async function renderStatus() {
    const st = await libraryFileStatus();
    const el = $('lib-status');
    if (st.unsaved) {
      el.textContent = 'Er zijn wijzigingen in de bibliotheek die nog in geen enkel bestand zitten. ' +
        'Bewaar een tuin als bestand: de bibliotheek gaat altijd mee.';
      el.className = 'lib-status warn';
    } else {
      el.textContent = 'De bibliotheek wordt mee bewaard in elk tuinbestand' +
        (st.savedAt ? ` · laatst ${relativeTime(st.savedAt)}.` : '.');
      el.className = 'lib-status';
    }
  }

  function filtered() {
    const words = normalizeText(state.query).split(/\s+/).filter(Boolean);
    return state.items.filter(it =>
      (state.category === 'all' || (state.category === 'fav' ? it.favorite : it.category === state.category)) &&
      matchesFilter(it, state.filter) &&
      (!words.length || words.every(w => searchText(it).includes(w))));
  }

  function renderList() {
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.cat === state.category));
    for (const b of document.querySelectorAll('#library-view .view-btn')) b.setAttribute('aria-pressed', String(b.dataset.view === state.view));
    const n = filterCount(state.filter);
    $('lib-filter-count').hidden = !n;
    $('lib-filter-count').textContent = n;
    $('lib-filter').classList.toggle('active', n > 0);
    $('lib-filter-summary').hidden = !n;
    $('lib-filter-text').textContent = n ? 'Filter: ' + describeFilter(state.filter) : '';

    const list = $('lib-list');
    list.classList.toggle('compact', state.view === 'compact');
    list.replaceChildren();
    const items = filtered();
    const empty = $('lib-empty');
    empty.hidden = items.length > 0;
    empty.textContent = state.category === 'fav' && !state.items.some(i => i.favorite)
      ? 'Nog geen favorieten. Tik op het sterretje bij een element om het hier te bewaren.'
      : 'Niets gevonden. Probeer een ander woord, een andere categorie of minder filters.';
    for (const it of items) list.append(card(it));
  }

  function card(it) {
    const facts = h('div', { class: 'lib-facts' });
    facts.append(h('span', {}, sizeText(it)));
    if (it.sun.length) facts.append(h('span', { class: 'sun-icons' }, it.sun.map(icon)));
    return h('div', { class: 'lib-card' },
      h('button', { type: 'button', class: 'lib-card-main', onclick: () => openDetail(it) },
        photoNode(it, it.photos[0], 'lib-card-photo', true),
        h('div', { class: 'lib-card-body' },
          h('span', { class: 'cat-chip cat-' + it.category }, CATEGORIES[it.category].label),
          h('h3', {}, it.name),
          it.latinName ? h('p', { class: 'latin' }, it.latinName) : null,
          facts,
          LIVING(it.category) && it.bloomMonths.length ? monthBar(it, true) : null,
        )),
      starButton(it, onStar));
  }

  // ---------- Detail ----------

  function carousel(it) {
    const track = h('div', { class: 'carousel-track' });
    it.photos.forEach(p => track.append(photoNode(it, p, 'carousel-slide')));
    if (!it.photos.length) track.append(photoNode(it, null, 'carousel-slide'));
    const dots = h('div', { class: 'carousel-dots' });
    const n = track.children.length;
    for (let i = 0; i < n; i++) dots.append(h('span', { class: i ? 'dot' : 'dot on' }));
    const go = d => {
      const i = Math.round(track.scrollLeft / track.clientWidth) + d;
      track.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * track.clientWidth, behavior: 'smooth' });
    };
    track.addEventListener('scroll', () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    }, { passive: true });
    const wrap = h('div', { class: 'carousel' }, track);
    if (n > 1) {
      wrap.append(
        h('button', { type: 'button', class: 'carousel-btn prev', 'aria-label': 'Vorige foto', onclick: () => go(-1) }, '‹'),
        h('button', { type: 'button', class: 'carousel-btn next', 'aria-label': 'Volgende foto', onclick: () => go(1) }, '›'),
        dots);
    }
    return wrap;
  }

  function fact(label, ...value) {
    return [h('dt', {}, label), h('dd', {}, ...value)];
  }

  function openDetail(it) {
    dialogGuard = null;
    const living = LIVING(it.category);
    const facts = h('dl', { class: 'facts' },
      fact('Hoogte', formatCm(it.height)),
      fact(living ? 'Breedte (volgroeid)' : 'Afmeting', living ? formatCm(it.spread) : sizeText(it)),
      living && it.bloomMonths.length ? fact('Bloei', h('div', {}, monthBar(it), h('span', { class: 'muted' }, formatMonths(it.bloomMonths)))) : null,
      living && it.flowerColors.length ? fact('Bloemkleur', h('span', { class: 'swatches' },
        it.flowerColors.map(c => h('span', { class: 'swatch-dot', style: `background:${safeColor(c)}` })))) : null,
      living && it.sun.length ? fact('Standplaats', h('span', { class: 'sun-list' },
        it.sun.map(s => h('span', { class: 'sun-item' }, icon(s), SUN[s])))) : null,
      fact('Vorst', FROST[it.frost]),
      living ? fact('Water', WATER[it.water]) : null,
    );
    const body = h('div', { class: 'detail' },
      carousel(it),
      h('div', { class: 'detail-body' },
        h('div', { class: 'detail-head' },
          h('div', {},
            h('span', { class: 'cat-chip cat-' + it.category }, CATEGORIES[it.category].label),
            h('h2', {}, it.name),
            it.latinName ? h('p', { class: 'latin' }, it.latinName) : null),
          h('div', { class: 'detail-actions' },
            starButton(it, async x => { const saved = await toggleFavorite(x); await refresh(); openDetail(saved); }, 'fav-btn fav-big'),
            h('span', { class: 'plan-color', title: 'Kleur in het tuinplan', style: `background:${safeColor(it.color)}` }))),
        it.description ? h('p', { class: 'detail-desc' }, it.description) : null,
        facts,
        it.traits.length ? h('div', { class: 'trait-list' }, it.traits.map(t => h('span', { class: 'trait' }, TRAITS[t]))) : null,
        it.notes ? h('div', { class: 'notes' }, h('strong', {}, 'Tips: '), it.notes) : null,
        it.photos.some(p => p.type === 'illustration')
          ? h('p', { class: 'muted small' }, 'Tekeningen zijn voorbeelden. Voeg via Bewerk gerust echte foto\'s toe.') : null,
      ),
      h('div', { class: 'sheet-buttons' },
        h('button', { type: 'button', class: 'btn btn-ghost-danger', onclick: () => remove(it) }, 'Verwijder'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', onclick: () => closeDialog() }, 'Sluit'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openEditor(it, false) }, 'Bewerk')),
    );
    dlg.replaceChildren(body);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }

  async function remove(it) {
    const ok = await confirmDialog(`${it.name} verwijderen?`,
      'Het element verdwijnt uit de bibliotheek, ook op je andere toestel zodra je daar een bewaard tuinbestand opent.',
      'Verwijder', 'danger');
    if (!ok) return;
    await deleteLibraryItem(it.id);
    await closeDialog(true);
    toast(`${it.name} is verwijderd.`);
    refresh();
  }

  // ---------- Bewerken ----------

  function openEditor(original, isNew) {
    const it = JSON.parse(JSON.stringify(original));
    let dirty = false;
    const markDirty = () => { dirty = true; };

    const field = (label, input, extra) => h('label', { class: 'field' + (extra ? ' ' + extra : '') }, h('span', {}, label), input);
    const toM = cm => String(Math.round(cm) / 100);
    const num = (value, attrs = {}) => h('input', { type: 'number', inputmode: 'decimal', min: '0.01', step: '0.05', value, ...attrs });

    const name = h('input', { type: 'text', value: it.name, required: true, maxlength: '120', placeholder: 'bv. Lavendel', autocomplete: 'off' });
    const latin = h('input', { type: 'text', value: it.latinName, maxlength: '120', placeholder: 'bv. Lavandula angustifolia', autocomplete: 'off' });
    const category = h('select', {}, Object.entries(CATEGORIES).map(([k, c]) => h('option', { value: k, selected: k === it.category }, c.label)));
    const desc = h('textarea', { rows: '3', placeholder: 'Een korte beschrijving' }, it.description);
    const notes = h('textarea', { rows: '2', placeholder: 'bv. snoeien in maart' }, it.notes);
    const color = h('input', { type: 'color', value: safeColor(it.color, '#7aa35f') });
    const height = num(toM(it.height));
    const spread = num(toM(it.spread));
    const depth = num(toM(it.depth));
    const shape = h('select', {}, h('option', { value: 'circle', selected: it.shape !== 'rect' }, 'Rond'), h('option', { value: 'rect', selected: it.shape === 'rect' }, 'Rechthoekig'));
    const frost = h('select', {}, Object.entries(FROST).map(([k, l]) => h('option', { value: k, selected: k === it.frost }, l)));
    const water = h('select', {}, Object.entries(WATER).map(([k, l]) => h('option', { value: k, selected: k === it.water }, l)));

    const toggles = (entries, selected, cls = 'toggle') => {
      const set = new Set(selected);
      const wrap = h('div', { class: 'toggles' });
      for (const [k, label] of entries) {
        const b = h('button', {
          type: 'button', class: cls, 'aria-pressed': String(set.has(k)),
          onclick: () => {
            if (set.has(k)) set.delete(k); else set.add(k);
            b.setAttribute('aria-pressed', String(set.has(k)));
            markDirty();
          },
        }, label);
        wrap.append(b);
      }
      return { wrap, set };
    };
    const months = toggles(MONTHS.map((m, i) => [i + 1, m]), it.bloomMonths, 'toggle toggle-month');
    const sun = toggles(Object.entries(SUN), it.sun);
    const traits = toggles(Object.entries(TRAITS), it.traits);

    // Bloemkleuren: lijstje kleurvakjes
    const flowerColors = [...it.flowerColors];
    const fcWrap = h('div', { class: 'color-list' });
    const renderFc = () => {
      fcWrap.replaceChildren();
      flowerColors.forEach((c, i) => {
        const inp = h('input', { type: 'color', value: c, oninput: e => { flowerColors[i] = e.target.value; markDirty(); } });
        fcWrap.append(h('span', { class: 'color-item' }, inp,
          h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-mini', 'aria-label': 'Kleur verwijderen',
            onclick: () => { flowerColors.splice(i, 1); markDirty(); renderFc(); } }, '×')));
      });
      if (flowerColors.length < 4) {
        fcWrap.append(h('button', { type: 'button', class: 'btn btn-small', onclick: () => {
          flowerColors.push(flowerColors[0] || '#e58fb5'); markDirty(); renderFc();
        } }, '+ Kleur'));
      }
    };
    renderFc();

    // Tekening
    const artForm = h('select', {}, Object.entries(ART_FORMS).map(([k, l]) => h('option', { value: k, selected: k === it.art.form }, l)));
    const artFoliage = h('input', { type: 'color', value: safeColor(it.art.foliage, '#6f9a58') });
    const artFlower = h('input', { type: 'color', value: safeColor(it.art.flower, '#e58fb5') });
    const syncArt = () => {
      it.art.form = artForm.value; it.art.foliage = artFoliage.value; it.art.flower = artFlower.value;
      it.flowerColors = flowerColors; it.color = color.value;
      it.category = category.value; it.height = Math.round(parseFloat(height.value) * 100) || it.height;
      renderPhotos();
    };
    for (const el of [artForm, artFoliage, artFlower]) el.addEventListener('input', () => { markDirty(); syncArt(); });

    // Foto's
    const photosWrap = h('div', { class: 'photo-grid' });
    const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    fileInput.addEventListener('change', async () => {
      const files = [...fileInput.files];
      fileInput.value = '';
      for (const file of files) {
        try {
          it.photos.push({ id: newId(), type: 'image', src: await resizeImage(file) });
          markDirty();
        } catch (err) {
          console.error(err);
          toast('Deze foto kon niet gelezen worden.');
        }
      }
      renderPhotos();
    });
    function renderPhotos() {
      photosWrap.replaceChildren();
      it.photos.forEach((p, i) => {
        photosWrap.append(h('div', { class: 'photo-thumb' },
          photoNode(it, p, 'thumb-img'),
          i > 0 ? h('button', { type: 'button', class: 'thumb-btn thumb-first', title: 'Maak hoofdfoto', 'aria-label': 'Maak hoofdfoto',
            onclick: () => { it.photos.unshift(...it.photos.splice(i, 1)); markDirty(); renderPhotos(); } }, '★') : h('span', { class: 'thumb-badge' }, 'Hoofdfoto'),
          h('button', { type: 'button', class: 'thumb-btn thumb-remove', 'aria-label': 'Foto verwijderen',
            onclick: () => { it.photos.splice(i, 1); markDirty(); renderPhotos(); } }, '×')));
      });
      photosWrap.append(h('button', { type: 'button', class: 'photo-add', onclick: () => fileInput.click() },
        h('span', { class: 'plus' }, '+'), 'Foto toevoegen'));
      if (!it.photos.some(p => p.type === 'illustration')) {
        photosWrap.append(h('button', { type: 'button', class: 'photo-add', onclick: () => {
          it.photos.push(illustrationPhoto('habit'), illustrationPhoto('detail')); markDirty(); renderPhotos();
        } }, h('span', { class: 'plus' }, '✎'), 'Tekeningen'));
      }
      photoCount.textContent = it.photos.length < 2 ? 'Tip: voeg minstens 2 foto\'s toe.' : '';
    }
    const photoCount = h('p', { class: 'field-help' });

    const livingOnly = h('div', { class: 'form-section' },
      h('div', { class: 'field' }, h('span', {}, 'Bloeimaanden'), months.wrap),
      h('div', { class: 'field' }, h('span', {}, 'Bloemkleuren'), fcWrap),
      h('div', { class: 'field' }, h('span', {}, 'Standplaats'), sun.wrap),
      field('Water', water),
    );
    const depthField = field('Diepte (m)', depth);
    const shapeField = field('Vorm in het plan', shape);
    const spreadLabel = h('span', {}, '');
    const spreadField = h('label', { class: 'field' }, spreadLabel, spread);

    const updateVisibility = () => {
      const living = LIVING(category.value);
      livingOnly.hidden = !living;
      shapeField.hidden = living;
      depthField.hidden = living || shape.value !== 'rect';
      spreadLabel.textContent = living ? 'Breedte volgroeid (m)' : 'Breedte (m)';
    };
    category.addEventListener('change', () => { updateVisibility(); syncArt(); });
    shape.addEventListener('change', updateVisibility);
    color.addEventListener('input', syncArt);
    height.addEventListener('change', syncArt);

    const form = h('form', { class: 'lib-form', novalidate: true },
      h('h2', {}, isNew ? 'Nieuw element' : `${original.name} bewerken`),
      field('Naam', name, 'field-wide'),
      h('div', { class: 'form-grid' },
        field('Categorie', category),
        field('Latijnse naam', latin)),
      field('Beschrijving', desc),
      h('div', { class: 'field' }, h('span', {}, "Foto's"), photosWrap, photoCount, fileInput),
      h('div', { class: 'form-grid' },
        field('Hoogte (m)', height),
        spreadField,
        shapeField,
        depthField,
        field('Kleur in het plan', color),
        field('Vorst', frost)),
      livingOnly,
      h('div', { class: 'field' }, h('span', {}, 'Kenmerken'), traits.wrap),
      field('Tips en notities', notes),
      h('details', { class: 'form-section' },
        h('summary', {}, 'Tekening aanpassen'),
        h('div', { class: 'form-grid' },
          field('Lijkt op', artForm),
          field('Kleur blad', artFoliage),
          field('Kleur bloem / vrucht', artFlower))),
      h('div', { class: 'sheet-buttons sticky' },
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', onclick: () => cancel() }, 'Annuleer'),
        h('button', { type: 'submit', class: 'btn btn-primary' }, 'Bewaar')),
    );
    form.addEventListener('input', markDirty);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) { name.focus(); toast('Geef het element een naam.'); return; }
      const m = v => Math.round(parseFloat(String(v).replace(',', '.')) * 100);
      const vals = { height: m(height.value), spread: m(spread.value), depth: m(depth.value) };
      for (const [k, v] of Object.entries(vals)) {
        if (!(v > 0)) {
          if (k === 'depth' && (LIVING(category.value) || shape.value !== 'rect')) { vals.depth = it.depth; continue; }
          toast('Vul een geldige maat in (in meter, bv. 0,5).');
          return;
        }
      }
      const saved = await saveLibraryItem({
        ...it,
        name: n, latinName: latin.value.trim(), category: category.value,
        description: desc.value.trim(), notes: notes.value.trim(),
        color: color.value, ...vals, shape: shape.value,
        bloomMonths: [...months.set], flowerColors, sun: [...sun.set], frost: frost.value, water: water.value,
        traits: [...traits.set],
        art: { ...it.art, form: artForm.value, foliage: artFoliage.value, flower: artFlower.value },
      });
      dirty = false;
      toast(isNew ? `${saved.name} is toegevoegd.` : 'Wijzigingen bewaard.');
      await refresh();
      openDetail(saved);
    });

    async function cancel() {
      if (dirty && !(await confirmDialog('Wijzigingen weggooien?', 'Wat je hier aangepast hebt, wordt niet bewaard.', 'Weggooien', 'danger'))) return;
      dirty = false;
      if (isNew) closeDialog(true); else openDetail(original);
    }
    // Escape of tik naast het venster: niet zomaar wijzigingen kwijtraken.
    dialogGuard = (async) => {
      if (!dirty) return true;
      if (async) return confirmDialog('Wijzigingen weggooien?', 'Wat je hier aangepast hebt, wordt niet bewaard.', 'Weggooien', 'danger');
      cancel();
      return false;
    };

    updateVisibility();
    renderPhotos();
    dlg.replaceChildren(form);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    if (isNew && matchMedia('(pointer: fine)').matches) name.focus();
  }

  return { show, refresh, openDetail };
}
