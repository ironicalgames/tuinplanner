// Overzicht van alle plannen, over alle tuinen heen (zoals "Mijn tuinen").

import { listRecords, putRecord } from './storage.js';
import { planPreview } from './render.js';
import { h } from './library-view.js';
import { showDialog, confirmDialog, alertDialog, toast, relativeTime } from './ui.js';

const $ = id => document.getElementById(id);

/**
 * @param {{ onBack: () => void, openPlan: (gardenId: string, planId: string) => void,
 *           newPlanIn: (gardenId: string) => void, getItem: (id: string) => any }} o
 */
export function createPlansView({ onBack, openPlan, newPlanIn, getItem }) {
  const state = { records: [], garden: 'all' };

  $('plans-back').addEventListener('click', onBack);
  $('plans-new').addEventListener('click', newPlan);
  $('plans-new-empty').addEventListener('click', newPlan);

  async function show() {
    try {
      state.records = await listRecords();
    } catch (err) {
      console.error(err);
      state.records = [];
      toast('De opgeslagen tuinen konden niet gelezen worden.', 6000);
    }
    state.records.sort((a, b) => a.garden.name.localeCompare(b.garden.name, 'nl'));
    if (state.garden !== 'all' && !state.records.some(r => r.id === state.garden)) state.garden = 'all';
    render();
  }

  function render() {
    // Tabs per tuin, alleen als er meer dan één tuin is.
    const tabs = $('plans-tabs');
    tabs.replaceChildren();
    tabs.parentElement.hidden = state.records.length < 2;
    if (state.records.length > 1) {
      for (const [key, label] of [['all', 'Alle tuinen'], ...state.records.map(r => [r.id, r.garden.name])]) {
        tabs.append(h('button', {
          type: 'button', class: 'tab', 'aria-pressed': String(state.garden === key),
          onclick: () => { state.garden = key; render(); },
        }, label));
      }
    }

    const all = [];
    for (const rec of state.records) {
      if (state.garden !== 'all' && rec.id !== state.garden) continue;
      for (const plan of rec.garden.plans) all.push({ rec, plan });
    }
    all.sort((a, b) => Date.parse(b.plan.updatedAt) - Date.parse(a.plan.updatedAt));

    const list = $('plans-list');
    list.replaceChildren(...all.map(card));
    $('plans-empty').hidden = all.length > 0;
    $('plans-empty-text').textContent = state.records.length
      ? 'Maak een plan om planten en materialen in je tuin te zetten.'
      : 'Maak eerst een tuin. Daarna kan je er plannen voor maken.';
    $('plans-new-empty').textContent = state.records.length ? 'Maak een plan' : 'Naar mijn tuinen';
  }

  function card({ rec, plan }) {
    const n = plan.placements.length;
    const kinds = new Set(plan.placements.map(p => p.itemId)).size;
    const many = state.records.length > 1;
    return h('article', { class: 'garden-card' },
      h('button', { type: 'button', class: 'card-main', 'aria-label': `Open ${plan.name}`, onclick: () => openPlan(rec.id, plan.id) },
        h('div', { class: 'card-preview' }, planPreview(rec.garden, plan, getItem)),
        h('div', { class: 'card-info' },
          h('h3', {}, plan.name),
          many ? h('p', { class: 'card-garden' }, rec.garden.name) : null,
          h('p', {}, n ? `${n} ${n === 1 ? 'element' : 'elementen'} · ${kinds} ${kinds === 1 ? 'soort' : 'soorten'}` : 'Nog leeg'),
          h('p', { class: 'muted' }, `Gewijzigd ${relativeTime(plan.updatedAt)}`))),
      h('div', { class: 'card-actions' },
        h('button', { type: 'button', class: 'btn btn-small', onclick: () => openPlan(rec.id, plan.id) }, 'Open'),
        h('button', { type: 'button', class: 'btn btn-small btn-ghost-danger', onclick: () => remove(rec, plan) }, 'Verwijder')));
  }

  async function remove(rec, plan) {
    const n = plan.placements.length;
    const ok = await confirmDialog(`"${plan.name}" verwijderen?`,
      `Het plan${n ? ` met ${n} ${n === 1 ? 'element' : 'elementen'}` : ''} wordt verwijderd uit "${rec.garden.name}". De tuin zelf blijft bestaan.` +
      '\n\nAls je het plan eerder als bestand bewaard hebt, zit het daar nog in.',
      'Verwijder', 'danger');
    if (!ok) return;
    rec.garden.plans = rec.garden.plans.filter(p => p.id !== plan.id);
    rec.garden.updatedAt = new Date().toISOString();
    if (rec.ui && rec.ui.planId === plan.id) rec.ui = null;
    try {
      await putRecord(rec);
    } catch (err) {
      console.error(err);
      await alertDialog('Verwijderen mislukt', 'Het plan kon niet verwijderd worden. Probeer het nog eens.');
    }
    toast(`"${plan.name}" is verwijderd.`);
    show();
  }

  async function newPlan() {
    const recs = state.records;
    if (!recs.length) return onBack();
    if (state.garden !== 'all') return newPlanIn(state.garden);
    if (recs.length === 1) return newPlanIn(recs[0].id);
    const select = h('select', {}, recs.map(r => h('option', { value: r.id }, r.garden.name)));
    const res = await showDialog({
      title: 'Nieuw plan',
      message: h('label', { class: 'field' }, h('span', {}, 'Voor welke tuin?'), select),
      buttons: [{ label: 'Annuleer', value: 'cancel' }, { label: 'Verder', value: 'ok', variant: 'primary' }],
    });
    if (res === 'ok') newPlanIn(select.value);
  }

  return { show };
}
