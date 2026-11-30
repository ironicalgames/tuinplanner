// Opstart en schermen: overzicht van tuinen, het tekenvlak (tuin en plannen) en de bibliotheek.

import { ELEMENT_KINDS, createGarden, newId, elementBounds, elementArea, translateElement, formatMeters, formatArea } from './model.js';
import { listRecords, getRecord, putRecord, deleteRecord, requestPersistence } from './storage.js';
import { saveGardenFile, pickFile, readGardenFile, isTouchDevice } from './fileio.js';
import { Editor } from './editor.js';
import { gardenPreview } from './render.js';
import { getLibrary, getLibraryForFile, mergeLibrary, ensureLibrarySeeded, markLibrarySavedToFile } from './library.js';
import { createPlanUI } from './plan-ui.js';
import { createLibraryView } from './library-view.js';
import { createPlansView } from './plans-view.js';
import { createSceneView } from './scene-view.js';
import { createContentsUI } from './contents-ui.js';
import { showDialog, confirmDialog, alertDialog, gardenFormDialog, toast, toast as showToast, relativeTime, fullDateTime, daysSince } from './ui.js';

const $ = id => document.getElementById(id);

const homeView = $('home-view');
const editorView = $('editor-view');
const libraryView = $('library-view');
const plansView = $('plans-view');

// Bibliotheek in het geheugen, voor het tekenvlak (kleuren, namen, foto's).
const library = { items: [], map: new Map() };
function setLibrary(items) {
  library.items = items;
  library.map = new Map(items.map(i => [i.id, i]));
}
async function loadLibrary() {
  try { setLibrary(await getLibrary()); } catch (err) { console.error(err); }
}

const state = {
  record: null,      // { id, garden, fileSavedAt, ui } van de open tuin
                     // ui = { mode, planId }: wat laatst open stond (alleen op dit toestel)
  saveTimer: null,
  saving: null,      // lopende bewaar-promise
  saveFailed: false,
};

// ======================================================================
// Opslag op het toestel (automatisch)
// ======================================================================

function scheduleSave() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 500);
  updateSaveStatus();
}

async function saveNow() {
  clearTimeout(state.saveTimer);
  state.saveTimer = null;
  if (!state.record) return;
  const rec = state.record;
  const p = putRecord(rec).then(() => {
    if (state.saveFailed) toast('Bewaren op dit toestel lukt weer.');
    state.saveFailed = false;
  }).catch(err => {
    console.error(err);
    if (!state.saveFailed) {
      state.saveFailed = true;
      alertDialog('Bewaren lukt niet',
        'Je tuin kon niet automatisch bewaard worden op dit toestel.\n\n' +
        'Tik op "Bewaar plan" om je werk als bestand te bewaren, zodat er niets verloren gaat.');
    }
  });
  state.saving = p;
  await p;
  if (state.saving === p) state.saving = null;
  updateSaveStatus();
}

async function flushSave() {
  if (state.saveTimer) await saveNow();
  else if (state.saving) await state.saving;
}

// Bij wegklikken / app sluiten: meteen bewaren.
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
window.addEventListener('pagehide', () => { flushSave(); });

// ======================================================================
// Bewaren als bestand / openen van bestand
// ======================================================================

function hasUnsavedFileChanges(rec) {
  return !rec.fileSavedAt || Date.parse(rec.garden.updatedAt) > Date.parse(rec.fileSavedAt);
}

function fileStatusText(rec) {
  if (!rec.fileSavedAt) return 'Nog niet als bestand bewaard';
  if (hasUnsavedFileChanges(rec)) return `Nieuwe wijzigingen · bestand ${relativeTime(rec.fileSavedAt)}`;
  return `Bewaard als bestand ${relativeTime(rec.fileSavedAt)}`;
}

async function saveRecordToFile(rec) {
  if (rec === state.record) await flushSave();
  let result;
  try {
    // De hele bibliotheek gaat mee, zodat ze ook op het andere toestel terechtkomt.
    const library = await getLibraryForFile();
    result = await saveGardenFile(rec.garden, library);
  } catch (err) {
    console.error(err);
    await alertDialog('Bewaren mislukt', 'Het bestand kon niet bewaard worden. Probeer het nog eens.');
    return false;
  }
  if (result === 'cancelled') return false;
  rec.fileSavedAt = new Date().toISOString();
  await putRecord(rec);
  await markLibrarySavedToFile();
  if (result === 'downloaded') {
    toast(isTouchDevice()
      ? 'Het plan staat in Bestanden › Downloads. Verplaats het gerust naar iCloud Drive.'
      : 'Het plan staat in je Downloads-map. Zet het in iCloud Drive, dan heb je het ook op de iPad.', 7000);
  } else {
    toast('Plan bewaard.');
  }
  return true;
}

async function openFromFile() {
  const file = await pickFile();
  if (!file) return;
  let imported;
  try {
    imported = await readGardenFile(file);
  } catch (err) {
    await alertDialog('Kan dit bestand niet openen', err.message || 'Onbekende fout.');
    return;
  }
  const g = imported.garden;
  const now = new Date().toISOString();

  // Bibliotheek samenvoegen: per element wint de nieuwste versie. Veilig, los van de tuin.
  let libNote = '';
  try {
    const m = await mergeLibrary(imported.library);
    if (m.added || m.updated) {
      libNote = ` Bibliotheek: ${m.added} nieuw, ${m.updated} bijgewerkt.`;
    }
  } catch (err) {
    console.error(err);
    libNote = ' (De bibliotheek uit het bestand kon niet ingelezen worden.)';
  }
  const toast = (text, ms) => showToast(text + libNote, libNote ? 6000 : ms);

  const existing = await getRecord(g.id);

  if (!existing) {
    await putRecord({ id: g.id, garden: g, fileSavedAt: now });
    toast(`"${g.name}" is geopend.`);
    return openEditor(g.id);
  }

  const local = existing.garden;
  const tLocal = Date.parse(local.updatedAt), tFile = Date.parse(g.updatedAt);

  if (tLocal === tFile) {
    existing.fileSavedAt = now;
    await putRecord(existing);
    toast('Deze versie stond al op dit toestel.');
    return openEditor(g.id);
  }

  if (tFile > tLocal && !hasUnsavedFileChanges(existing)) {
    // Bestand is nieuwer en hier staan geen onbewaarde wijzigingen: veilig vervangen.
    await putRecord({ id: g.id, garden: g, fileSavedAt: now });
    toast('Tuin bijgewerkt met de nieuwere versie uit het bestand.');
    return openEditor(g.id);
  }

  // De versies verschillen en we zouden iets kunnen verliezen: vragen.
  const body = document.createElement('div');
  const intro = document.createElement('p');
  intro.textContent = tFile < tLocal
    ? `"${local.name}" staat al op dit toestel, en die versie is nieuwer dan het bestand.`
    : `"${local.name}" staat al op dit toestel, met wijzigingen die nog niet in een bestand bewaard zijn.`;
  const list = document.createElement('dl');
  list.className = 'compare';
  const row = (label, garden, newer) => {
    const dt = document.createElement('dt');
    dt.textContent = label + (newer ? ' (nieuwste)' : '');
    const dd = document.createElement('dd');
    dd.textContent = `gewijzigd ${fullDateTime(garden.updatedAt)} · ${garden.elements.length} vormen`;
    list.append(dt, dd);
  };
  row('Op dit toestel', local, tLocal > tFile);
  row('In het bestand', g, tFile > tLocal);
  const q = document.createElement('p');
  q.textContent = 'Welke versie wil je houden? Bij "Houd allebei" komt het bestand erbij als aparte tuin.';
  body.append(intro, list, q);

  const choice = await showDialog({
    title: 'Welke versie wil je houden?',
    message: body,
    buttons: [
      { label: 'Houd allebei', value: 'both' },
      { label: 'Versie op dit toestel', value: 'local' },
      { label: 'Versie uit het bestand', value: 'file', variant: 'primary' },
    ],
  });
  if (choice === 'local') return openEditor(g.id);
  if (choice === 'file') {
    await putRecord({ id: g.id, garden: g, fileSavedAt: now });
    return openEditor(g.id);
  }
  if (choice === 'both') {
    const copy = { ...g, id: newId(), name: `${g.name} (uit bestand)`, updatedAt: now };
    await putRecord({ id: copy.id, garden: copy, fileSavedAt: null });
    return openEditor(copy.id);
  }
}

// ======================================================================
// Overzicht: mijn tuinen
// ======================================================================

async function showHome() {
  if (state.record) await flushSave();
  state.record = null;
  editor.setActive(false);
  editorView.hidden = true;
  libraryView.hidden = true;
  plansView.hidden = true;
  homeView.hidden = false;
  document.title = 'Tuinplanner';
  await renderHome();
}

async function renderHome() {
  let records;
  try {
    records = await listRecords();
  } catch (err) {
    console.error(err);
    records = [];
    toast('De opgeslagen tuinen konden niet gelezen worden.', 6000);
  }
  records.sort((a, b) => Date.parse(b.garden.updatedAt) - Date.parse(a.garden.updatedAt));
  const list = $('garden-list');
  list.replaceChildren();
  $('empty-state').hidden = records.length > 0;

  for (const rec of records) {
    const g = rec.garden;
    const card = document.createElement('article');
    card.className = 'garden-card';

    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'card-main';
    main.setAttribute('aria-label', `Open ${g.name}`);
    const prev = document.createElement('div');
    prev.className = 'card-preview';
    prev.appendChild(gardenPreview(g));
    const info = document.createElement('div');
    info.className = 'card-info';
    const h = document.createElement('h3');
    h.textContent = g.name;
    const dims = document.createElement('p');
    const nPlans = g.plans.length;
    dims.textContent = `${formatMeters(g.width)} × ${formatMeters(g.depth)} m · ` +
      (nPlans ? `${nPlans} ${nPlans === 1 ? 'plan' : 'plannen'}` : 'nog geen plan');
    const changed = document.createElement('p');
    changed.className = 'muted';
    changed.textContent = `Gewijzigd ${relativeTime(g.updatedAt)}`;
    const backup = document.createElement('p');
    backup.className = 'backup-status' + (hasUnsavedFileChanges(rec) ? ' warn' : ' ok');
    backup.textContent = fileStatusText(rec);
    info.append(h, dims, changed, backup);
    main.append(prev, info);
    main.addEventListener('click', () => openEditor(rec.id));

    const actions = document.createElement('div');
    actions.className = 'card-actions';
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn btn-small';
    save.textContent = 'Bewaar als bestand';
    save.addEventListener('click', async () => { if (await saveRecordToFile(rec)) renderHome(); });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-small btn-ghost-danger';
    del.textContent = 'Verwijder';
    del.addEventListener('click', () => removeGarden(rec));
    actions.append(save, del);

    card.append(main, actions);
    list.appendChild(card);
  }
}

async function leaveEditor() {
  if (state.record) await flushSave();
  state.record = null;
  editor.setActive(false);
}

async function showPlans() {
  await leaveEditor();
  await loadLibrary();
  homeView.hidden = true;
  editorView.hidden = true;
  libraryView.hidden = true;
  plansView.hidden = false;
  document.title = 'Plannen – Tuinplanner';
  window.scrollTo(0, 0);
  await plansUI.show();
}

async function showLibrary() {
  await leaveEditor();
  homeView.hidden = true;
  editorView.hidden = true;
  plansView.hidden = true;
  libraryView.hidden = false;
  document.title = 'Bibliotheek – Tuinplanner';
  window.scrollTo(0, 0);
  await libraryUI.show();
}

async function newGarden() {
  const v = await gardenFormDialog({ title: 'Nieuwe tuin', okLabel: 'Maak tuin', widthM: 10, depthM: 15 });
  if (!v || !(v.widthCm > 0) || !(v.depthCm > 0)) return;
  const g = createGarden(v);
  await putRecord({ id: g.id, garden: g, fileSavedAt: null });
  openEditor(g.id);
}

async function removeGarden(rec) {
  const unsaved = hasUnsavedFileChanges(rec);
  const msg = unsaved
    ? `"${rec.garden.name}" heeft wijzigingen die nog niet als bestand bewaard zijn. Als je de tuin verwijdert, ben je die kwijt.\n\nTip: bewaar hem eerst als bestand.`
    : `"${rec.garden.name}" wordt van dit toestel verwijderd. Je kan hem later terug openen vanuit je bewaarde bestand.`;
  const choice = await showDialog({
    title: 'Tuin verwijderen?',
    message: msg,
    buttons: [
      { label: 'Annuleer', value: 'cancel' },
      ...(unsaved ? [{ label: 'Eerst bewaren', value: 'save', variant: 'primary' }] : []),
      { label: 'Verwijder', value: 'delete', variant: 'danger' },
    ],
  });
  if (choice === 'save') {
    await saveRecordToFile(rec);
    return renderHome();
  }
  if (choice !== 'delete') return;
  await deleteRecord(rec.id);
  toast(`"${rec.garden.name}" is verwijderd.`);
  renderHome();
}

// ======================================================================
// Tekenvlak
// ======================================================================

const inspector = {
  box: $('inspector'),
  title: $('insp-title'),
  name: $('insp-name'),
  kind: $('insp-kind'),
  w: $('insp-w'), h: $('insp-h'), x: $('insp-x'), y: $('insp-y'),
  wLabel: $('insp-w-label'), hLabel: $('insp-h-label'),
  sizeRow: $('insp-size-row'),
  area: $('insp-area'),
};

const libraryUI = createLibraryView({
  onBack: () => showHome(),
  // Bibliotheek aangepast (ook vanuit het tekenvlak): kleuren en namen in het plan bijwerken.
  onChange: items => {
    setLibrary(items);
    if (state.record) { editor.render(); planUI.update(); }
  },
});

const editor = new Editor({
  svg: $('canvas'),
  wrap: $('canvas-wrap'),
  hint: { box: $('hint'), text: $('hint-text'), actions: $('hint-actions') },
  onChange: () => { scheduleSave(); updateEditorChrome(); planUI.update(); },
  onSelect: () => { updateInspector(); updateKindChips(); updateEditorChrome(); },
  onTool: () => updateToolButtons(),
  getItem: id => library.map.get(id) || null,
  onHover: (pl, x, y) => planUI.hover(pl, x, y),
  onHeightFilterCleared: item => toast(`"${item.name}" valt buiten de gekozen hoogte. Alle planten worden weer getoond.`, 5000),
});

const planUI = createPlanUI({
  editor,
  getGarden: () => (state.record ? state.record.garden : null),
  getLibraryItems: () => library.items,
  getItem: id => library.map.get(id) || null,
  openLibraryDetail: item => libraryUI.openDetail(item),
  onGardenChanged: () => { scheduleSave(); updateEditorChrome(); },
  onUiState: ui => { if (state.record) { state.record.ui = ui; scheduleSave(); } },
  onUpdate: () => contentsUI.update(),
});

// Bekijk: de tuin als illustratie, per maand (alleen kijken).
const sceneUI = createSceneView({
  getItem: id => library.map.get(id) || null,
  onClose: () => { if (state.record) { editor.setActive(true); editor.render(); } },
});

function openScene() {
  if (!state.record) return;
  const plan = editor.mode === 'plan' ? editor.plan : planUI.latestPlan();
  editor.setActive(false);
  sceneUI.show(state.record.garden, plan);
}

const contentsUI = createContentsUI({ editor, getItem: id => library.map.get(id) || null });

const plansUI = createPlansView({
  onBack: () => showHome(),
  openPlan: (gardenId, planId) => openEditor(gardenId, { planId }),
  newPlanIn: async gardenId => {
    await openEditor(gardenId);
    if (state.record && state.record.id === gardenId) planUI.newPlanDialog();
  },
  getItem: id => library.map.get(id) || null,
});

async function openEditor(id, { planId: wantPlan } = {}) {
  const rec = await getRecord(id);
  if (!rec) { toast('Deze tuin werd niet gevonden.'); return showHome(); }
  if (wantPlan && rec.garden.plans.some(p => p.id === wantPlan)) rec.ui = { mode: 'plan', planId: wantPlan };
  state.record = rec;
  homeView.hidden = true;
  libraryView.hidden = true;
  plansView.hidden = true;
  editorView.hidden = false;
  editor.setActive(true);
  await loadLibrary();
  planUI.resetForGarden();
  // Verder waar ze gebleven was; anders het nieuwste plan, of de tuin als er nog geen plan is.
  const ui = rec.ui || {};
  let planId = ui.mode === 'plan' && rec.garden.plans.some(p => p.id === ui.planId) ? ui.planId : null;
  if (!planId && ui.mode !== 'garden') planId = planUI.latestPlan() ? planUI.latestPlan().id : null;
  editor.load(rec.garden, { mode: planId ? 'plan' : 'garden', planId });
  updateEditorChrome();
}

function updateEditorChrome() {
  const rec = state.record;
  if (!rec) return;
  $('garden-title').textContent = rec.garden.name;
  document.title = `${rec.garden.name} – Tuinplanner`;
  $('btn-undo').disabled = !editor.canUndo() && !editor.poly;
  $('btn-redo').disabled = !editor.canRedo();
  updateSaveStatus();
}

function updateSaveStatus() {
  const rec = state.record;
  if (!rec) return;
  const el = $('save-status');
  const dirty = hasUnsavedFileChanges(rec);
  $('btn-save-file').classList.toggle('dirty', dirty);
  if (state.saveFailed) {
    el.textContent = '⚠︎ Niet bewaard op dit toestel — bewaar als bestand';
    el.className = 'save-status warn';
    return;
  }
  el.textContent = fileStatusText(rec);
  const stale = dirty && rec.garden.elements.length > 0 && daysSince(rec.fileSavedAt) > 3;
  el.className = 'save-status' + (stale ? ' warn' : '');
}

// Status-tekst af en toe verversen ("3 minuten geleden").
setInterval(() => { if (state.record) updateSaveStatus(); }, 60_000);

function updateToolButtons() {
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.setAttribute('aria-pressed', String(b.dataset.tool === editor.tool));
  }
  updateEditorChrome();
  planUI.update();
}

// Soort (bed, gazon, pad…): één knop in de werkbalk die een keuzemenu met tegels opent.
// Zo past de werkbalk op de iPad zonder dat ze opzij moet scrollen.
const kindMenu = $('kind-menu');
const kindBtn = $('btn-kind');

function buildKindChips() {
  for (const [key, k] of Object.entries(ELEMENT_KINDS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kind-option';
    b.setAttribute('role', 'menuitemradio');
    b.dataset.kind = key;
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = k.fill;
    sw.style.borderColor = k.stroke;
    const label = document.createElement('span');
    label.textContent = k.label;
    b.append(sw, label);
    b.addEventListener('click', () => { editor.setKind(key); closeKindMenu(); });
    kindMenu.appendChild(b);

    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = k.label;
    inspector.kind.appendChild(opt);
  }
  kindBtn.addEventListener('click', () => (kindMenu.hidden ? openKindMenu() : closeKindMenu()));
  document.addEventListener('pointerdown', e => {
    if (!kindMenu.hidden && !kindMenu.contains(e.target) && !kindBtn.contains(e.target)) closeKindMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeKindMenu(); });
}

function openKindMenu() {
  const r = kindBtn.getBoundingClientRect();
  kindMenu.hidden = false;
  const w = kindMenu.offsetWidth;
  kindMenu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  kindMenu.style.top = (r.bottom + 6) + 'px';
  kindBtn.setAttribute('aria-expanded', 'true');
}

function closeKindMenu() {
  kindMenu.hidden = true;
  kindBtn.setAttribute('aria-expanded', 'false');
}

function updateKindChips() {
  const sel = editor.getSelected();
  const current = sel ? sel.kind : editor.kind;
  const k = ELEMENT_KINDS[current] || ELEMENT_KINDS.bed;
  const sw = $('kind-swatch');
  sw.style.background = k.fill;
  sw.style.borderColor = k.stroke;
  $('kind-label').textContent = k.label;
  for (const b of kindMenu.querySelectorAll('.kind-option')) {
    b.setAttribute('aria-checked', String(b.dataset.kind === current));
  }
  if (editor.tool !== 'select') editor.updateHint();
}

// ---------- Eigenschappen-paneel ----------

const toM = cm => String(Math.round(cm) / 100);
const fromM = v => Math.round(parseFloat(String(v).replace(',', '.')) * 100);

function updateInspector() {
  const el = editor.mode === 'garden' ? editor.getSelected() : null;
  inspector.box.hidden = !el;
  planUI.update();
  if (!el) return;
  const k = ELEMENT_KINDS[el.kind];
  inspector.title.textContent = el.name || k.label;
  const setIfIdle = (input, value) => { if (document.activeElement !== input) input.value = value; };
  setIfIdle(inspector.name, el.name);
  setIfIdle(inspector.kind, el.kind);
  const b = elementBounds(el);
  inspector.sizeRow.hidden = el.shape === 'polygon';
  if (el.shape !== 'polygon') {
    setIfIdle(inspector.w, toM(el.w));
    setIfIdle(inspector.h, toM(el.h));
  }
  setIfIdle(inspector.x, toM(b.x));
  setIfIdle(inspector.y, toM(b.y));
  inspector.area.textContent = `Oppervlakte: ${formatArea(elementArea(el))}`;
}

function bindInspector() {
  let nameBefore = null;
  inspector.name.addEventListener('focus', () => { nameBefore = editor.beginEdit(); });
  inspector.name.addEventListener('input', () => {
    const el = editor.getSelected();
    if (!el) return;
    if (nameBefore == null) nameBefore = editor.beginEdit();
    editor.liveUpdate(el.id, e => { e.name = inspector.name.value; });
    inspector.title.textContent = inspector.name.value || ELEMENT_KINDS[el.kind].label;
  });
  inspector.name.addEventListener('change', () => {
    if (nameBefore != null) editor.endEdit(nameBefore);
    nameBefore = null;
  });
  inspector.name.addEventListener('keydown', e => { if (e.key === 'Enter') inspector.name.blur(); });

  inspector.kind.addEventListener('change', () => editor.setKind(inspector.kind.value));

  const numberField = (input, apply) => {
    input.addEventListener('change', () => {
      const el = editor.getSelected();
      const v = fromM(input.value);
      if (!el || !Number.isFinite(v)) { updateInspector(); return; }
      editor.updateElement(el.id, e => apply(e, v));
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  };
  numberField(inspector.w, (e, v) => { e.w = Math.max(10, v); });
  numberField(inspector.h, (e, v) => { e.h = Math.max(10, v); });
  numberField(inspector.x, (e, v) => { translateElement(e, v - elementBounds(e).x, 0); });
  numberField(inspector.y, (e, v) => { translateElement(e, 0, v - elementBounds(e).y); });

  $('insp-delete').addEventListener('click', () => editor.deleteSelected());
  $('insp-duplicate').addEventListener('click', () => editor.duplicateSelected());
  $('insp-front').addEventListener('click', () => editor.reorderSelected(1));
  $('insp-back').addEventListener('click', () => editor.reorderSelected(-1));
  $('insp-close').addEventListener('click', () => editor.select(null));
}

async function editGardenSettings() {
  const g = state.record.garden;
  const v = await gardenFormDialog({
    title: 'Naam en afmetingen', okLabel: 'Bewaar', editing: true,
    name: g.name, widthM: toM(g.width), depthM: toM(g.depth),
  });
  if (!v || !(v.widthCm > 0) || !(v.depthCm > 0)) return;
  // Komt er ruimte bij (of gaat er af) links of bovenaan, dan schuift alles mee.
  const dx = v.widthSide === 'start' ? v.widthCm - g.width : 0;
  const dy = v.depthSide === 'start' ? v.depthCm - g.depth : 0;

  const out = editor.countOutside(v.widthCm, v.depthCm, dx, dy);
  const before = editor.countOutside(g.width, g.depth);
  const newOut = {
    elements: Math.max(0, out.elements - before.elements),
    placements: Math.max(0, out.placements - before.placements),
  };
  if (newOut.elements || newOut.placements) {
    const parts = [];
    if (newOut.elements) parts.push(newOut.elements === 1 ? '1 vorm' : `${newOut.elements} vormen`);
    if (newOut.placements) parts.push(newOut.placements === 1 ? '1 plant' : `${newOut.placements} planten`);
    const ok = await confirmDialog(
      'Kleiner maken?',
      `Daardoor vallen ${parts.join(' en ')} (deels) buiten de tuin. Er gaat niets verloren: ` +
      'ze blijven staan en je kan ze terugschuiven, of "Ongedaan maken" gebruiken.',
      'Toch aanpassen',
    );
    if (!ok) return;
  }
  editor.updateGardenProps({ name: v.name || g.name, width: v.widthCm, depth: v.depthCm, dx, dy });
}

// ======================================================================
// Opstart
// ======================================================================

function bindButtons() {
  $('btn-new-garden').addEventListener('click', newGarden);
  $('btn-new-garden-empty').addEventListener('click', newGarden);
  $('btn-open-file').addEventListener('click', openFromFile);
  $('btn-library').addEventListener('click', showLibrary);
  $('btn-plans').addEventListener('click', showPlans);
  $('btn-back').addEventListener('click', showHome);
  $('btn-garden-settings').addEventListener('click', editGardenSettings);
  $('btn-garden-size').addEventListener('click', editGardenSettings);
  $('btn-scene').addEventListener('click', openScene);
  $('btn-undo').addEventListener('click', () => editor.undo());
  $('btn-redo').addEventListener('click', () => editor.redo());
  $('btn-save-file').addEventListener('click', async () => {
    if (state.record && await saveRecordToFile(state.record)) updateSaveStatus();
  });
  $('btn-zoom-in').addEventListener('click', () => editor.zoomBy(1.4));
  $('btn-zoom-out').addEventListener('click', () => editor.zoomBy(1 / 1.4));
  $('btn-zoom-fit').addEventListener('click', () => editor.fit());
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.addEventListener('click', () => editor.setTool(b.dataset.tool));
  }
}

function registerServiceWorker() {
  // Niet lokaal: anders zie je tijdens het ontwikkelen oude, gecachte bestanden.
  const local = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  if ('serviceWorker' in navigator && !local) {
    navigator.serviceWorker.register('service-worker.js').catch(err => console.warn('Service worker:', err));
  }
}

async function start() {
  buildKindChips();
  bindInspector();
  bindButtons();
  registerServiceWorker();
  requestPersistence();
  try {
    await ensureLibrarySeeded();
  } catch (err) {
    console.error('Voorbeelden laden mislukt', err);
  }
  await showHome();
}

start();
