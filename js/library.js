// Bibliotheek: lezen, bewaren, verwijderen, samenvoegen, voorbeelden laden.

import { listLibrary, putLibraryItems, getLibraryItem, getMeta, setMeta } from './storage.js';
import { planLibraryMerge, sanitizeLibraryItem } from './library-model.js';
import { EXAMPLE_ITEMS, SEED_VERSION } from './library-data.js';

// Zichtbare items, op naam gesorteerd.
export async function getLibrary() {
  const all = await listLibrary();
  return all.filter(i => !i.deleted).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
}

// Alles, ook verwijderde items: gaat mee in het tuinbestand.
export function getLibraryForFile() {
  return listLibrary();
}

export async function saveLibraryItem(item) {
  const clean = sanitizeLibraryItem({ ...item, updatedAt: new Date().toISOString() });
  await putLibraryItems([clean]);
  await markLibraryChanged();
  return clean;
}

// Verwijderen = een "grafsteen" achterlaten, zodat het andere toestel het
// item ook verwijdert bij het openen van een bestand (i.p.v. het terug te zetten).
export async function deleteLibraryItem(id) {
  await putLibraryItems([{ id, deleted: true, updatedAt: new Date().toISOString() }]);
  await markLibraryChanged();
}

export async function restoreLibraryItem(item) {
  return saveLibraryItem(item);
}

export async function getLibraryItemById(id) {
  const it = await getLibraryItem(id);
  return it && !it.deleted ? it : null;
}

/** Items uit een geopend bestand samenvoegen. */
export async function mergeLibrary(incoming) {
  if (!incoming || !incoming.length) return { added: 0, updated: 0 };
  const plan = planLibraryMerge(await listLibrary(), incoming);
  if (plan.toWrite.length) await putLibraryItems(plan.toWrite);
  return { added: plan.added, updated: plan.updated };
}

/** De meegeleverde voorbeelden laden (één keer per SEED_VERSION). */
export async function ensureLibrarySeeded() {
  const done = (await getMeta('librarySeedVersion')) || 0;
  if (done >= SEED_VERSION) return;
  const existing = new Set((await listLibrary()).map(i => i.id));
  // Bestaande (ook aangepaste of verwijderde) voorbeelden niet overschrijven.
  const fresh = EXAMPLE_ITEMS.filter(i => !existing.has(i.id)).map(sanitizeLibraryItem);
  if (fresh.length) await putLibraryItems(fresh);
  await setMeta('librarySeedVersion', SEED_VERSION);
}

// ---------- Is de bibliotheek al mee bewaard in een bestand? ----------

async function markLibraryChanged() {
  await setMeta('libraryChangedAt', new Date().toISOString());
}

export async function markLibrarySavedToFile() {
  await setMeta('librarySavedAt', new Date().toISOString());
}

export async function libraryFileStatus() {
  const [changed, saved] = await Promise.all([getMeta('libraryChangedAt'), getMeta('librarySavedAt')]);
  return {
    changedAt: changed || null,
    savedAt: saved || null,
    unsaved: !!changed && (!saved || Date.parse(changed) > Date.parse(saved)),
  };
}
