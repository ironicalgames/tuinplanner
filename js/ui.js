// Kleine hulpmiddelen voor de interface: dialoogvensters, meldingen, tijden.

const dialog = document.getElementById('dialog');
const dialogTitle = document.getElementById('dialog-title');
const dialogBody = document.getElementById('dialog-body');
const dialogButtons = document.getElementById('dialog-buttons');

let dialogQueue = Promise.resolve();

/**
 * Toont een dialoogvenster en wacht op een knop.
 * @param {object} o
 * @param {string} o.title
 * @param {string|Node} [o.message]  tekst of DOM-knoop
 * @param {{label:string, value:string, variant?:string, validate?:boolean}[]} o.buttons
 * @param {string} [o.cancelValue]  waarde bij Escape
 * @param {(form:HTMLFormElement)=>void} [o.onOpen]
 * @returns {Promise<string>}
 */
export function showDialog(o) {
  // Nooit twee dialogen tegelijk: in een wachtrij.
  const p = dialogQueue.then(() => openDialog(o));
  dialogQueue = p.catch(() => {});
  return p;
}

function openDialog({ title, message, buttons, cancelValue = 'cancel', onOpen }) {
  return new Promise(resolve => {
    dialogTitle.textContent = title;
    dialogBody.replaceChildren();
    if (typeof message === 'string') {
      for (const para of message.split('\n\n')) {
        const p = document.createElement('p');
        p.textContent = para;
        dialogBody.appendChild(p);
      }
    } else if (message) {
      dialogBody.appendChild(message);
    }
    dialogButtons.replaceChildren();
    // Enter kiest de eerste "submit"-knop. Daarom is alleen de hoofdknop (primary)
    // een submit-knop; de andere sluiten het venster gewoon met hun waarde.
    const mainBtn = buttons.find(b => b.variant === 'primary' || b.variant === 'danger') || buttons[buttons.length - 1];
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.value = b.value;
      btn.textContent = b.label;
      btn.className = 'btn' + (b.variant ? ' btn-' + b.variant : '');
      if (b === mainBtn) {
        btn.type = 'submit';
        if (!b.validate) btn.formNoValidate = true;
      } else {
        btn.type = 'button';
        btn.addEventListener('click', () => dialog.close(b.value));
      }
      dialogButtons.appendChild(btn);
    }
    dialog.returnValue = '';
    const onClose = () => {
      dialog.removeEventListener('close', onClose);
      resolve(dialog.returnValue || cancelValue);
    };
    dialog.addEventListener('close', onClose);
    dialog.showModal();
    if (onOpen) onOpen(dialog.querySelector('form'));
  });
}

export function confirmDialog(title, message, okLabel = 'OK', variant = 'primary') {
  return showDialog({
    title, message,
    buttons: [
      { label: 'Annuleer', value: 'cancel' },
      { label: okLabel, value: 'ok', variant },
    ],
  }).then(v => v === 'ok');
}

export function alertDialog(title, message) {
  return showDialog({ title, message, buttons: [{ label: 'OK', value: 'ok', variant: 'primary' }] });
}

// Formulier voor naam + afmetingen van een tuin.
export async function gardenFormDialog({ title, okLabel, name = '', widthM = '', depthM = '' }) {
  const wrap = document.createElement('div');
  wrap.className = 'form-grid';
  wrap.innerHTML = `
    <label class="field field-wide">
      <span>Naam van de tuin</span>
      <input type="text" name="name" required maxlength="60" autocomplete="off" placeholder="bv. Onze tuin, Tuin van Pieter">
    </label>
    <label class="field">
      <span>Breedte (m)</span>
      <input type="number" name="width" required min="1" max="500" step="0.1" inputmode="decimal">
    </label>
    <label class="field">
      <span>Diepte (m)</span>
      <input type="number" name="depth" required min="1" max="500" step="0.1" inputmode="decimal">
    </label>
    <p class="field-help field-wide">De breedte is van links naar rechts, de diepte van boven naar onder op het scherm. Je kan dit later nog aanpassen.</p>
  `;
  wrap.querySelector('[name=name]').value = name;
  wrap.querySelector('[name=width]').value = widthM;
  wrap.querySelector('[name=depth]').value = depthM;

  const result = await showDialog({
    title,
    message: wrap,
    buttons: [
      { label: 'Annuleer', value: 'cancel' },
      { label: okLabel, value: 'ok', variant: 'primary', validate: true },
    ],
    onOpen: () => {
      const first = wrap.querySelector('[name=name]');
      // Op iPad springt het toetsenbord meteen op; alleen focussen op toestellen met muis.
      if (matchMedia('(pointer: fine)').matches) first.focus();
    },
  });
  if (result !== 'ok') return null;
  return {
    name: wrap.querySelector('[name=name]').value.trim(),
    widthCm: Math.round(parseFloat(wrap.querySelector('[name=width]').value.replace(',', '.')) * 100),
    depthCm: Math.round(parseFloat(wrap.querySelector('[name=depth]').value.replace(',', '.')) * 100),
  };
}

// ---------- Melding onderaan ----------

const toastEl = document.getElementById('toast');
let toastTimer = null;

export function toast(text, ms = 3500) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
    setTimeout(() => { toastEl.hidden = true; }, 300);
  }, ms);
}

// ---------- Tijden ----------

const timeFmt = new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

export function relativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const mins = Math.round((now - d) / 60000);
  if (mins < 1) return 'zonet';
  if (mins < 60) return `${mins} ${mins === 1 ? 'minuut' : 'minuten'} geleden`;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (days === 0) return `vandaag om ${timeFmt.format(d)}`;
  if (days === 1) return `gisteren om ${timeFmt.format(d)}`;
  if (days < 7) return `${days} dagen geleden`;
  return `op ${dateFmt.format(d)}`;
}

export function fullDateTime(iso) {
  return iso ? dateTimeFmt.format(new Date(iso)) : 'onbekend';
}

export function daysSince(iso) {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / 86400000;
}
