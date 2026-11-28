// Werkkopie in IndexedDB. Dit is NIET de enige kopie: de gebruikster bewaart
// haar tuin ook als bestand in iCloud Drive (zie fileio.js).
//
// Stores:
//   gardens  { id, garden, fileSavedAt }
//            - fileSavedAt: wanneer deze tuin op DIT toestel laatst als bestand
//              bewaard of uit een bestand geopend is (null = nog nooit)
//   library  bibliotheek-items (zie library-model.js), ook verwijderde (deleted: true)
//   meta     { key, value } — losse instellingen, bv. welke voorbeelden al geladen zijn
//
// Versies van de database:
//   1: gardens
//   2: + library, meta   (bestaande tuinen blijven ongewijzigd)

const DB_NAME = 'tuinplanner';
const DB_VERSION = 2;

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('gardens')) db.createObjectStore('gardens', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('library')) db.createObjectStore('library', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Als Safari de verbinding sluit (bv. na lang in de achtergrond), opnieuw openen.
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
    req.onblocked = () => { /* andere tab houdt oude versie open; wacht */ };
  });
  return dbPromise;
}

async function tx(storeName, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeName, mode);
    const store = t.objectStore(storeName);
    let result;
    const req = fn(store);
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Opslaan afgebroken'));
  });
}

// ---------- Tuinen ----------

export function listRecords() {
  return tx('gardens', 'readonly', s => s.getAll()).then(r => r || []);
}
export function getRecord(id) {
  return tx('gardens', 'readonly', s => s.get(id));
}
export function putRecord(record) {
  return tx('gardens', 'readwrite', s => s.put(record));
}
export function deleteRecord(id) {
  return tx('gardens', 'readwrite', s => s.delete(id));
}

// ---------- Bibliotheek ----------

export function listLibrary() {
  return tx('library', 'readonly', s => s.getAll()).then(r => r || []);
}
export function getLibraryItem(id) {
  return tx('library', 'readonly', s => s.get(id));
}
// Meerdere items in één transactie (alles of niets).
export function putLibraryItems(items) {
  return tx('library', 'readwrite', s => { for (const it of items) s.put(it); });
}

// ---------- Meta ----------

export function getMeta(key) {
  return tx('meta', 'readonly', s => s.get(key)).then(r => (r ? r.value : undefined));
}
export function setMeta(key, value) {
  return tx('meta', 'readwrite', s => s.put({ key, value }));
}

// Vraag de browser om onze opslag niet zomaar te wissen.
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch { /* niet ondersteund */ }
  return false;
}
