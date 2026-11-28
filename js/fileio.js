// Bewaren en openen van tuinen als bestand (.tuinplan.json).
// iPad: via het deelmenu → "Bewaar in Bestanden" → iCloud Drive.
// Mac (en andere): gewone download. Altijd terugval naar download.

import { toFileData, fromFileData, FileFormatError } from './model.js';

export function fileNameFor(garden, date = new Date()) {
  const safe = (garden.name || 'Tuin')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-') || 'Tuin';
  const pad = n => String(n).padStart(2, '0');
  const d = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `Tuin-${safe}_${d}.tuinplan.json`;
}

// iPad (ook als die zich als "Mac" voordoet) en iPhone.
export function isTouchDevice() {
  return navigator.maxTouchPoints > 1 || /iPad|iPhone/.test(navigator.userAgent);
}

/**
 * Bewaart de tuin als bestand.
 * @returns 'shared' | 'downloaded' | 'cancelled'
 */
export async function saveGardenFile(garden, library = []) {
  const data = toFileData(garden, library);
  const json = JSON.stringify(data, null, 2);
  const name = fileNameFor(garden);

  if (isTouchDevice() && navigator.canShare) {
    const file = new File([json], name, { type: 'application/json' });
    let canShareFile = false;
    try { canShareFile = navigator.canShare({ files: [file] }); } catch { /* */ }
    if (canShareFile) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        // Andere fout: val terug op download.
      }
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}

// Laat de gebruikster een bestand kiezen. Geeft File of null (geannuleerd).
export function pickFile() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    // Geen strenge filter: iOS grijst ".tuinplan.json" soms onterecht uit.
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';
    document.body.appendChild(input);
    const done = value => { input.remove(); resolve(value); };
    input.addEventListener('change', () => done(input.files && input.files[0] ? input.files[0] : null));
    input.addEventListener('cancel', () => done(null));
    input.click();
  });
}

// Leest en controleert een bestand. Gooit FileFormatError met Nederlandse uitleg.
export async function readGardenFile(file) {
  let text;
  try {
    text = await file.text();
  } catch {
    throw new FileFormatError('Het bestand kon niet gelezen worden.');
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new FileFormatError('Dit bestand is geen tuinplan (of het is beschadigd).');
  }
  return fromFileData(data);
}
