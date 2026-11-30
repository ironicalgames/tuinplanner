// Het tekenvlak: tuin op schaal, vormen tekenen/verplaatsen/aanpassen,
// pannen en zoomen met muis, trackpad, vinger en Apple Pencil (Pointer Events).
//
// Twee modi:
//   'garden' — de vaste elementen van de tuin (bedden, paden, hagen…) aanpassen
//   'plan'   — elementen uit de bibliotheek in een plan zetten; de tuin is dan
//              achtergrond en kan niet per ongeluk verschuiven.
//
// Wereldcoördinaten in centimeters. Schermcoördinaten in px (t.o.v. de SVG).
// scherm = wereld * view.s + (view.tx, view.ty)

import {
  DEFAULT_KIND, newId, elementBounds, elementArea, translateElement,
  formatMeters, formatArea, newPlacement,
} from './model.js';
import { safeColor, shadeColor } from './util.js';
import { History } from './history.js';
import { svgEl, elementNode, buildPatterns, kindInfo } from './render.js';

const SNAP = 10;        // cm: alles klikt vast op 10 cm
const MIN_SIZE = 10;    // cm
const TAP_SLOP = 8;     // px: minder bewegen telt als tik
const HANDLE_HIT = 22;  // px: straal van het aanraakgebied (44 pt)
const MIN_S = 0.01, MAX_S = 6; // px per cm

const snap = v => Math.round(v / SNAP) * SNAP;
const clone = o => JSON.parse(JSON.stringify(o));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Valt een hoogte (cm) binnen de hoogtefilter? */
export function inHeightRange(hgt, f) {
  return (f.above ? hgt > f.min : hgt >= f.min) && hgt <= f.max;
}

export class Editor {
  /**
   * @param {object} o
   * @param {SVGSVGElement} o.svg
   * @param {HTMLElement} o.wrap
   * @param {{box:HTMLElement,text:HTMLElement,actions:HTMLElement}} o.hint
   * @param {()=>void} o.onChange     tuin is gewijzigd (→ automatisch opslaan)
   * @param {()=>void} o.onSelect     selectie of soort is veranderd
   * @param {()=>void} o.onTool       gereedschap is veranderd
   * @param {(id:string)=>object|null} o.getItem   bibliotheek-item opzoeken
   * @param {(pl:object|null, x:number, y:number)=>void} o.onHover  muis boven een element in het plan
   * @param {(item:object)=>void} o.onHeightFilterCleared  hoogtefilter uitgezet omdat een nieuwe plant erbuiten viel
   */
  constructor({ svg, wrap, hint, onChange, onSelect, onTool, getItem, onHover, onHeightFilterCleared }) {
    this.svg = svg;
    this.wrap = wrap;
    this.hint = hint;
    this.onChange = onChange;
    this.onSelect = onSelect;
    this.onTool = onTool;
    this.getItem = getItem || (() => null);
    this.onHover = onHover || (() => {});
    this.onHeightFilterCleared = onHeightFilterCleared || (() => {});
    this.heightFilter = null;  // { min, max } in cm: alleen planten in die hoogte tonen (plan)

    this.garden = null;
    this.mode = 'garden';
    this.plan = null;
    this.placeItem = null;   // bibliotheek-item dat geplaatst wordt (gereedschap 'place')
    this.highlight = null;   // { id } of { itemId }: oplichten vanuit het inhoud-paneel
    this.histories = new Map();
    this.history = new History();
    this.view = { s: 1, tx: 0, ty: 0 };
    this.tool = 'select';
    this.kind = DEFAULT_KIND;
    this.selectedId = null;
    this.pointers = new Map();
    this.action = null;
    this.poly = null;      // punten van een vrije vorm in opbouw
    this.hover = null;     // muispositie (wereld) voor voorbeeldlijn
    this.fitted = false;
    this.active = false;
    this.rafId = 0;

    this.buildSvg();
    this.bindEvents();
  }

  // ---------- Opbouw ----------

  buildSvg() {
    const svg = this.svg;
    svg.replaceChildren();
    const defs = svgEl('defs', {}, svg);
    buildPatterns(defs);
    this.gWorld = svgEl('g', { class: 'world' }, svg);
    this.gGround = svgEl('g', { class: 'ground' }, this.gWorld);
    this.gEls = svgEl('g', { class: 'elements' }, this.gWorld);
    this.gFrame = svgEl('g', { class: 'frame' }, this.gWorld);
    this.gPlan = svgEl('g', { class: 'placements' }, this.gWorld);
    this.gOverlay = svgEl('g', { class: 'overlay' }, svg);
    this.dimsKey = '';
  }

  bindEvents() {
    const svg = this.svg;
    svg.addEventListener('pointerdown', e => this.onPointerDown(e));
    svg.addEventListener('pointermove', e => this.onPointerMove(e));
    svg.addEventListener('pointerup', e => this.onPointerUp(e));
    svg.addEventListener('pointercancel', e => this.onPointerCancel(e));
    svg.addEventListener('lostpointercapture', e => { if (this.pointers.has(e.pointerId)) this.onPointerCancel(e); });
    svg.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'mouse') return;
      this.onHover(null);
      if (this.hover) { this.hover = null; this.scheduleRender(); }
    });
    svg.addEventListener('contextmenu', e => e.preventDefault());
    svg.addEventListener('wheel', e => this.onWheel(e), { passive: false });

    // Safari: knijpen op het trackpad (Mac) en voorkomen dat Safari zelf zoomt (iPad).
    let gestureStart = null;
    this.wrap.addEventListener('gesturestart', e => {
      e.preventDefault();
      gestureStart = this.view.s;
    });
    this.wrap.addEventListener('gesturechange', e => {
      e.preventDefault();
      if (this.pointers.size > 0 || gestureStart == null) return; // aanraking: via pointers
      const p = this.localPoint(e.clientX, e.clientY);
      this.zoomAt(p, gestureStart * e.scale);
    });
    this.wrap.addEventListener('gestureend', e => { e.preventDefault(); gestureStart = null; });

    // Als een paneel opengaat of het toestel draait: het midden van het beeld blijft hetzelfde.
    let last = null;
    new ResizeObserver(() => {
      const r = this.wrap.getBoundingClientRect();
      const prev = last;
      last = { w: r.width, h: r.height };
      if (!this.garden) return;
      if (!this.fitted) { this.fit(); return; }
      if (prev && prev.w > 0 && prev.h > 0) {
        this.view = { ...this.view, tx: this.view.tx + (r.width - prev.w) / 2, ty: this.view.ty + (r.height - prev.h) / 2 };
        this.applyView();
      } else {
        this.renderOverlay();
      }
    }).observe(this.wrap);

    window.addEventListener('keydown', e => this.onKey(e));
  }

  // ---------- Publieke API ----------

  load(garden, { mode = 'garden', planId = null } = {}) {
    this.garden = garden;
    this.histories = new Map();
    this.heightFilter = null;
    this.dimsKey = '';
    this.fitted = false;
    this.setMode(mode, planId);
    this.fit();
  }

  /** Wissel tussen de tuin zelf en een plan. */
  setMode(mode, planId = null) {
    const plan = mode === 'plan' ? this.garden.plans.find(p => p.id === planId) || null : null;
    this.mode = plan ? 'plan' : 'garden';
    this.plan = plan;
    const key = plan ? plan.id : 'garden';
    if (!this.histories.has(key)) this.histories.set(key, new History());
    this.history = this.histories.get(key);
    this.selectedId = null;
    this.placeItem = null;
    this.highlight = null;
    this.hover = null;
    this.poly = null;
    this.action = null;
    this.pointers.clear();
    this.tool = 'select';
    this.onHover(null);
    this.render();
    this.updateHint();
    this.onTool();
    this.onSelect();
  }

  forgetHistory(planId) { this.histories.delete(planId); }

  /** Laat elementen oplichten: { id } (één element) of { itemId } (alle exemplaren). */
  setHighlight(h) {
    this.highlight = h;
    this.renderOverlay();
  }

  /** Breng een element in beeld als het (grotendeels) buiten het scherm valt. */
  reveal(id) {
    // Twee frames wachten: als er net een paneel opengaat, moet het tekenvlak eerst
    // zijn nieuwe maat hebben (en de ResizeObserver het beeld verschoven).
    requestAnimationFrame(() => requestAnimationFrame(() => this.revealNow(id)));
  }

  revealNow(id) {
    const el = this.findEl(id);
    if (!el) return;
    const b = elementBounds(el);
    const r = this.svg.getBoundingClientRect();
    const c = this.toScreen(b.x + b.w / 2, b.y + b.h / 2);
    const m = 40;
    if (c.x < m || c.y < m || c.x > r.width - m || c.y > r.height - m) {
      this.view = { ...this.view, tx: this.view.tx + r.width / 2 - c.x, ty: this.view.ty + r.height / 2 - c.y };
      this.applyView();
    }
  }

  // De lijst die je in deze modus aanpast.
  get items() { return this.mode === 'plan' ? this.plan.placements : this.garden.elements; }
  set items(list) {
    if (this.mode === 'plan') this.plan.placements = list;
    else this.garden.elements = list;
  }

  /** Start met plaatsen van een bibliotheek-item (tikken in de tuin). */
  startPlacing(item) {
    if (this.mode !== 'plan' || !item) return;
    this.setTool('place');
    this.placeItem = item;
    this.updateHint();
    this.onTool();
  }

  /** Plaats een item met het midden op een schermpunt (clientX/Y), bv. na slepen. */
  placeAtClient(item, clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
    return this.placeAt(item, this.toWorld(this.localPoint(clientX, clientY)), true);
  }

  placeAt(item, w, select = false) {
    if (this.mode !== 'plan' || !item) return null;
    const pl = newPlacement(item, snap(w.x), snap(w.y));
    const before = this.snapshot();
    this.plan.placements.push(pl);
    if (select) this.selectedId = pl.id;
    // Valt de nieuwe plant buiten de hoogtefilter, dan zou ze meteen onzichtbaar zijn:
    // zet de filter dan uit, zodat ze ziet wat ze net plaatste.
    if (!this.isPlacementVisible(pl)) {
      this.heightFilter = null;
      this.onHeightFilterCleared(item);
    }
    this.changed(before);
    return pl;
  }

  // ---------- Hoogtefilter (alleen in een plan) ----------
  // { min, max, above? } in cm (max mag Infinity zijn), of null = alles tonen.
  // above: true = strikt boven min (zodat vaste keuzes als 40–60 en 60–150 niet overlappen).
  // Alleen planten worden gefilterd; materialen (potten, banken…) blijven altijd zichtbaar.

  placementHeight(pl) {
    const item = this.getItem(pl.itemId);
    if (!item || item.category === 'materiaal' || !(item.height > 0)) return null;
    return item.height;
  }

  isPlacementVisible(pl) {
    const f = this.heightFilter;
    if (!f) return true;
    const hgt = this.placementHeight(pl);
    return hgt == null || inHeightRange(hgt, f);
  }

  setHeightFilter(f) {
    this.heightFilter = f;
    const sel = this.mode === 'plan' ? this.getSelected() : null;
    if (sel && !this.isPlacementVisible(sel)) this.selectedId = null;
    this.render();
    this.onSelect();
  }

  setActive(active) { this.active = active; }

  getSelected() {
    return this.selectedId ? this.findEl(this.selectedId) : null;
  }

  setTool(tool) {
    if (this.tool === 'polygon' && tool !== 'polygon' && this.poly) {
      if (this.poly.length >= 3) { this.finishPolygon(); return this.setTool(tool); }
      this.poly = null;
    }
    if (this.mode === 'plan' && !['select', 'place'].includes(tool)) tool = 'select';
    if (tool !== 'place') this.placeItem = null;
    this.hover = null;
    this.tool = tool;
    if (tool !== 'select') this.select(null);
    this.updateHint();
    this.render();
    this.onTool();
  }

  // Soort kiezen: geldt voor de geselecteerde vorm én voor nieuwe vormen.
  setKind(kind) {
    if (this.mode !== 'garden') return;
    this.kind = kind;
    const el = this.getSelected();
    if (el && el.kind !== kind) {
      this.updateElement(el.id, e => { e.kind = kind; });
    } else {
      this.onSelect();
    }
  }

  // Wijzig een element met geschiedenis (ongedaan maken).
  updateElement(id, fn) {
    const el = this.findEl(id);
    if (!el) return;
    const before = this.snapshot();
    fn(el);
    this.changed(before);
  }

  // Voor tekstvelden: live aanpassen zonder geschiedenis, daarna endEdit(before).
  beginEdit() { return this.snapshot(); }
  liveUpdate(id, fn) {
    const el = this.findEl(id);
    if (!el) return;
    fn(el);
    this.touch();
    this.render();
    this.onChange();
  }
  endEdit(before) {
    if (before !== this.snapshot()) this.changed(before);
  }

  /**
   * Naam en afmetingen van de tuin aanpassen. Komt er ruimte bij (of gaat er af) aan de
   * linker- of bovenkant (dx/dy), dan schuift alles mee — ook de planten in álle plannen —
   * zodat alles op dezelfde plek in de echte tuin blijft staan.
   * Ongedaan maken herstelt de hele tuin in één stap, in welke modus ze ook bezig is.
   */
  updateGardenProps({ name, width, depth, dx = 0, dy = 0 }) {
    const g = this.garden;
    const sizeChanged = width !== g.width || depth !== g.depth || dx || dy;
    if (!sizeChanged) {
      if (name === g.name) return;
      const before = this.snapshot();
      g.name = name;
      this.changed(before);
      return;
    }
    const before = this.fullSnapshot();
    g.name = name;
    g.width = width;
    g.depth = depth;
    if (dx || dy) {
      for (const el of g.elements) translateElement(el, dx, dy);
      for (const p of g.plans) for (const pl of p.placements) translateElement(pl, dx, dy);
    }
    // Oudere stappen in de andere geschiedenissen kennen de oude maat en posities niet;
    // die zouden bij ongedaan maken alles door elkaar halen. Daarom: alleen deze ene stap bewaren.
    this.histories = new Map([[this.mode === 'plan' ? this.plan.id : 'garden', this.history]]);
    this.history.record(before);
    this.touch();
    this.render();
    this.onChange();
    this.onSelect();
    this.fit();
  }

  /** Elementen en plantjes die (deels) buiten een tuin van deze maat zouden vallen. */
  countOutside(width, depth, dx = 0, dy = 0) {
    const out = list => list.filter(el => {
      const b = elementBounds(el);
      return b.x + dx < 0 || b.y + dy < 0 || b.x + dx + b.w > width || b.y + dy + b.h > depth;
    }).length;
    return {
      elements: out(this.garden.elements),
      placements: this.garden.plans.reduce((n, p) => n + out(p.placements), 0),
    };
  }

  deleteSelected() {
    const el = this.getSelected();
    if (!el) return;
    const before = this.snapshot();
    this.items = this.items.filter(e => e.id !== el.id);
    this.selectedId = null;
    this.changed(before);
    this.onSelect();
  }

  duplicateSelected() {
    const el = this.getSelected();
    if (!el) return;
    const before = this.snapshot();
    const copy = clone(el);
    copy.id = newId();
    if (this.mode === 'plan') translateElement(copy, Math.max(SNAP, snap(copy.w * 0.6)), 0);
    else translateElement(copy, 50, 50);
    this.items.push(copy);
    this.selectedId = copy.id;
    this.changed(before);
    this.onSelect();
  }

  // dir: +1 = naar voren, -1 = naar achteren
  reorderSelected(dir) {
    const els = this.items;
    const i = els.findIndex(e => e.id === this.selectedId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= els.length) return;
    const before = this.snapshot();
    [els[i], els[j]] = [els[j], els[i]];
    this.changed(before);
  }

  canUndo() { return this.history.canUndo(); }
  canRedo() { return this.history.canRedo(); }

  undo() {
    if (this.poly) { this.undoPolyPoint(); return; }
    // Gaat de stap over de afmetingen, bewaar dan ook de hele tuin voor "opnieuw".
    const next = this.history.past[this.history.past.length - 1];
    const s = this.history.undo(this.isFullSnapshot(next) ? this.fullSnapshot() : this.snapshot());
    if (s != null) this.applyHistory(s);
  }

  redo() {
    const next = this.history.future[this.history.future.length - 1];
    const s = this.history.redo(this.isFullSnapshot(next) ? this.fullSnapshot() : this.snapshot());
    if (s != null) this.applyHistory(s);
  }

  zoomBy(factor) {
    const r = this.svg.getBoundingClientRect();
    this.zoomAt({ x: r.width / 2, y: r.height / 2 }, this.view.s * factor);
  }

  fit() {
    const r = this.svg.getBoundingClientRect();
    if (!this.garden || r.width < 10 || r.height < 10) return;
    const pad = Math.min(56, r.width * 0.08);
    const s = clamp(Math.min((r.width - 2 * pad) / this.garden.width, (r.height - 2 * pad) / this.garden.depth), MIN_S, MAX_S);
    this.view = {
      s,
      tx: (r.width - this.garden.width * s) / 2,
      ty: (r.height - this.garden.depth * s) / 2,
    };
    this.fitted = true;
    this.applyView();
  }

  // ---------- Geschiedenis ----------

  snapshot() {
    if (this.mode === 'plan') return JSON.stringify({ placements: this.plan.placements });
    const g = this.garden;
    return JSON.stringify({ name: g.name, width: g.width, depth: g.depth, elements: g.elements });
  }

  // Momentopname van de hele tuin (alle plannen), voor het aanpassen van de afmetingen.
  fullSnapshot() {
    const g = this.garden;
    return JSON.stringify({
      full: true, name: g.name, width: g.width, depth: g.depth, elements: g.elements,
      plans: g.plans.map(p => ({ id: p.id, placements: p.placements })),
    });
  }

  isFullSnapshot(s) { return typeof s === 'string' && s.startsWith('{"full":true'); }

  restoreSnapshot(s) {
    const data = JSON.parse(s);
    if (data.full) {
      const g = this.garden;
      g.name = data.name; g.width = data.width; g.depth = data.depth; g.elements = data.elements;
      for (const ps of data.plans) {
        const p = g.plans.find(x => x.id === ps.id);
        if (p) p.placements = ps.placements;
      }
      // Na het terugzetten wijst this.plan nog naar hetzelfde object: goed.
      this.fit();
      return;
    }
    Object.assign(this.mode === 'plan' ? this.plan : this.garden, data);
  }

  applyHistory(s) {
    this.restoreSnapshot(s);
    if (this.selectedId && !this.findEl(this.selectedId)) this.selectedId = null;
    this.touch();
    this.render();
    this.onChange();
    this.onSelect();
  }

  touch() {
    const now = new Date().toISOString();
    this.garden.updatedAt = now;
    if (this.mode === 'plan') this.plan.updatedAt = now;
  }

  changed(before) {
    this.history.record(before);
    this.touch();
    this.render();
    this.onChange();
    this.onSelect();
  }

  // ---------- Hulp ----------

  findEl(id) { return this.items.find(e => e.id === id) || null; }

  select(id) {
    if (this.selectedId === id) return;
    // Een verborgen plant kiezen (bv. vanuit de inhoudslijst): filter uit, anders is de selectie onzichtbaar.
    if (id && this.mode === 'plan' && this.heightFilter) {
      const pl = this.findEl(id);
      if (pl && !this.isPlacementVisible(pl)) {
        this.heightFilter = null;
        this.render();
        this.onHeightFilterCleared(this.getItem(pl.itemId) || { name: pl.ref.name });
      }
    }
    this.selectedId = id;
    if (id && this.mode === 'garden') {
      const el = this.findEl(id);
      if (el) this.kind = el.kind;
    }
    this.renderOverlay();
    this.onSelect();
  }

  localPoint(clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }
  toWorld(p) {
    return { x: (p.x - this.view.tx) / this.view.s, y: (p.y - this.view.ty) / this.view.s };
  }
  toScreen(x, y) {
    return { x: x * this.view.s + this.view.tx, y: y * this.view.s + this.view.ty };
  }

  zoomAt(p, newS) {
    newS = clamp(newS, MIN_S, MAX_S);
    const w = this.toWorld(p);
    this.view = { s: newS, tx: p.x - w.x * newS, ty: p.y - w.y * newS };
    this.applyView();
  }

  // ---------- Invoer: aanwijzers ----------

  onPointerDown(e) {
    if (!this.garden) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    try { this.svg.setPointerCapture(e.pointerId); } catch { /* */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 2) {
      this.cancelAction();
      this.startPinch();
      return;
    }
    if (this.pointers.size > 2) return;

    const p = this.localPoint(e.clientX, e.clientY);
    const start = { screen: p, world: this.toWorld(p), moved: false };
    const panAction = extra => ({ type: 'pan', ...start, view: { ...this.view }, ...extra });

    if (e.button === 1) { this.action = panAction(); return; }

    if (this.tool === 'select') {
      const handle = e.target.closest && e.target.closest('[data-handle]');
      const sel = this.getSelected();
      if (handle && sel) {
        const h = handle.dataset.handle;
        const base = { ...start, id: sel.id, orig: clone(sel), before: this.snapshot() };
        if (h.startsWith('v:')) this.action = { type: 'vertex', index: Number(h.slice(2)), ...base };
        else if (h.startsWith('m:')) this.action = { type: 'vertex', index: null, insertAt: Number(h.slice(2)) + 1, ...base };
        else this.action = { type: 'resize', handle: h, ...base };
        return;
      }
      const node = e.target.closest && e.target.closest('[data-id]');
      if (node) {
        const el = this.findEl(node.dataset.id);
        this.select(el.id);
        this.action = { type: 'move', id: el.id, orig: clone(el), before: this.snapshot(), ...start };
        return;
      }
      this.select(null);
      this.action = panAction();
      return;
    }

    if (this.tool === 'rect' || this.tool === 'ellipse') {
      this.action = { type: 'create', shape: this.tool, current: null, ...start };
      return;
    }

    if (this.tool === 'polygon') {
      this.action = panAction({ tapAddsPoint: true });
    }

    if (this.tool === 'place') {
      this.action = panAction({ tapPlaces: true });
    }
  }

  onPointerMove(e) {
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType !== 'mouse') return;
      // Muis zonder knop: voorbeeldlijn bij vrije vorm, of voorbeeld bij plaatsen.
      if ((this.tool === 'polygon' && this.poly) || this.tool === 'place') {
        this.hover = this.toWorld(this.localPoint(e.clientX, e.clientY));
        this.scheduleRender();
      }
      if (this.mode === 'plan' && this.tool === 'select') {
        const node = e.target.closest && e.target.closest('[data-id]');
        this.onHover(node ? this.findEl(node.dataset.id) : null, e.clientX, e.clientY);
      }
      return;
    }
    if (this.mode === 'plan') this.onHover(null);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = this.action;
    if (!a) return;
    if (a.type === 'pinch') { this.updatePinch(); return; }
    if (a.type === 'none') return;

    const p = this.localPoint(e.clientX, e.clientY);
    if (!a.moved && dist(p, a.screen) > TAP_SLOP) a.moved = true;
    if (!a.moved) return;
    const w = this.toWorld(p);

    switch (a.type) {
      case 'pan':
        this.view = { s: a.view.s, tx: a.view.tx + p.x - a.screen.x, ty: a.view.ty + p.y - a.screen.y };
        this.applyView();
        break;
      case 'move': {
        const el = this.findEl(a.id);
        if (!el) break;
        Object.assign(el, clone(a.orig));
        translateElement(el, snap(w.x - a.world.x), snap(w.y - a.world.y));
        this.scheduleRender();
        break;
      }
      case 'resize': {
        const el = this.findEl(a.id);
        if (el) this.applyResize(el, a, w);
        this.scheduleRender();
        break;
      }
      case 'vertex': {
        const el = this.findEl(a.id);
        if (!el) break;
        if (a.index == null) {
          el.points.splice(a.insertAt, 0, [0, 0]);
          a.index = a.insertAt;
        }
        el.points[a.index] = [snap(w.x), snap(w.y)];
        this.scheduleRender();
        break;
      }
      case 'create':
        a.current = w;
        this.scheduleRender();
        break;
    }
  }

  onPointerUp(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    const a = this.action;
    if (!a) return;
    if (a.type === 'pinch' || a.type === 'none') {
      // Na knijpen: wacht tot alle vingers los zijn, doe dan niets.
      this.action = this.pointers.size ? { type: 'none' } : null;
      return;
    }
    this.action = null;
    switch (a.type) {
      case 'move':
      case 'resize':
      case 'vertex':
        if (a.moved) this.changed(a.before);
        else this.render();
        break;
      case 'create':
        this.finishCreate(a);
        break;
      case 'pan':
        if (!a.moved && a.tapAddsPoint) this.addPolyPoint(a.world, a.screen);
        if (!a.moved && a.tapPlaces && this.placeItem) this.placeAt(this.placeItem, a.world);
        break;
    }
  }

  onPointerCancel(e) {
    this.pointers.delete(e.pointerId);
    this.cancelAction();
    if (this.pointers.size) this.action = { type: 'none' };
  }

  // Lopende actie terugdraaien (bv. als een tweede vinger erbij komt).
  cancelAction() {
    const a = this.action;
    this.action = null;
    if (!a) return;
    if ((a.type === 'move' || a.type === 'resize' || a.type === 'vertex') && a.moved) {
      this.restoreSnapshot(a.before);
    }
    this.render();
  }

  startPinch() {
    const [p1, p2] = [...this.pointers.values()].map(p => this.localPoint(p.x, p.y));
    this.action = {
      type: 'pinch',
      dist: Math.max(1, dist(p1, p2)),
      mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
      view: { ...this.view },
    };
  }

  updatePinch() {
    const a = this.action;
    const [p1, p2] = [...this.pointers.values()].map(p => this.localPoint(p.x, p.y));
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const s = clamp(a.view.s * dist(p1, p2) / a.dist, MIN_S, MAX_S);
    const wx = (a.mid.x - a.view.tx) / a.view.s;
    const wy = (a.mid.y - a.view.ty) / a.view.s;
    this.view = { s, tx: mid.x - wx * s, ty: mid.y - wy * s };
    this.applyView();
  }

  onWheel(e) {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) {
      // Knijpen op trackpad (Chrome/Edge) of Ctrl/Cmd + scrollwiel.
      const p = this.localPoint(e.clientX, e.clientY);
      this.zoomAt(p, this.view.s * Math.exp(-dy * 0.01));
    } else {
      this.view = { ...this.view, tx: this.view.tx - dx, ty: this.view.ty - dy };
      this.applyView();
    }
  }

  onKey(e) {
    if (!this.active || !this.garden) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    const mod = e.metaKey || e.ctrlKey;

    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo(); else this.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicateSelected(); return; }

    switch (e.key) {
      case 'Escape':
        if (this.poly) { this.poly = null; this.updateHint(); this.render(); }
        else if (this.tool === 'place') this.setTool('select');
        else if (this.tool !== 'select') this.setTool('select');
        else this.select(null);
        break;
      case 'Enter':
        if (this.poly && this.poly.length >= 3) this.finishPolygon();
        break;
      case 'Delete':
      case 'Backspace':
        if (this.selectedId) { e.preventDefault(); this.deleteSelected(); }
        break;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (!this.selectedId) return;
        e.preventDefault();
        const step = e.shiftKey ? 100 : SNAP;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        this.updateElement(this.selectedId, el => translateElement(el, dx, dy));
        break;
      }
      case '+': case '=': this.zoomBy(1.25); break;
      case '-': this.zoomBy(0.8); break;
      case '0': this.fit(); break;
    }
  }

  // ---------- Vormen maken en aanpassen ----------

  applyResize(el, a, w) {
    const o = a.orig;
    let left = o.x, top = o.y, right = o.x + o.w, bottom = o.y + o.h;
    const h = a.handle;
    if (h.includes('w')) left = snap(w.x);
    if (h.includes('e')) right = snap(w.x);
    if (h.includes('n')) top = snap(w.y);
    if (h.includes('s')) bottom = snap(w.y);

    // Bij een cirkel/ovaal: hoekhandvat behoudt de verhouding (cirkel blijft cirkel).
    if (el.shape === 'ellipse' && h.length === 2) {
      const ax = h.includes('w') ? o.x + o.w : o.x;   // vast hoekpunt
      const ay = h.includes('n') ? o.y + o.h : o.y;
      const k = Math.max(Math.abs((h.includes('w') ? left : right) - ax) / o.w,
                         Math.abs((h.includes('n') ? top : bottom) - ay) / o.h);
      const nw = Math.max(MIN_SIZE, snap(o.w * k)), nh = Math.max(MIN_SIZE, snap(o.h * k));
      el.x = h.includes('w') ? ax - nw : ax;
      el.y = h.includes('n') ? ay - nh : ay;
      el.w = nw; el.h = nh;
      return;
    }

    if (right - left < MIN_SIZE) {
      if (h.includes('w')) left = right - MIN_SIZE; else right = left + MIN_SIZE;
    }
    if (bottom - top < MIN_SIZE) {
      if (h.includes('n')) top = bottom - MIN_SIZE; else bottom = top + MIN_SIZE;
    }
    el.x = left; el.y = top; el.w = right - left; el.h = bottom - top;
  }

  draftBox(a) {
    if (!a.current) return null;
    let x1 = snap(Math.min(a.world.x, a.current.x)), y1 = snap(Math.min(a.world.y, a.current.y));
    let x2 = snap(Math.max(a.world.x, a.current.x)), y2 = snap(Math.max(a.world.y, a.current.y));
    if (a.shape === 'ellipse' && !a.stretch) {
      // Vanuit het midden: een cirkel met straal = sleepafstand.
      const r = Math.max(MIN_SIZE / 2, snap(Math.hypot(a.current.x - a.world.x, a.current.y - a.world.y)));
      const cx = snap(a.world.x), cy = snap(a.world.y);
      return { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r };
    }
    return { x: x1, y: y1, w: Math.max(MIN_SIZE, x2 - x1), h: Math.max(MIN_SIZE, y2 - y1) };
  }

  finishCreate(a) {
    let box;
    if (a.moved && a.current) {
      box = this.draftBox(a);
    } else {
      // Tik: een standaardvorm op die plaats.
      const [w, h] = a.shape === 'ellipse' ? [150, 150] : [200, 100];
      box = { x: snap(a.world.x - w / 2), y: snap(a.world.y - h / 2), w, h };
    }
    const el = { id: newId(), shape: a.shape, kind: this.kind, name: '', ...box };
    this.addElement(el);
  }

  addElement(el) {
    const before = this.snapshot();
    this.garden.elements.push(el);
    this.selectedId = el.id;
    this.tool = 'select';
    this.updateHint();
    this.changed(before);
    this.onTool();
  }

  addPolyPoint(w, screen) {
    if (!this.poly) this.poly = [];
    if (this.poly.length >= 3) {
      const f = this.toScreen(...this.poly[0]);
      if (dist(f, screen) < HANDLE_HIT) { this.finishPolygon(); return; }
    }
    const pt = [snap(w.x), snap(w.y)];
    const last = this.poly[this.poly.length - 1];
    if (last && last[0] === pt[0] && last[1] === pt[1]) return;
    this.poly.push(pt);
    this.updateHint();
    this.render();
  }

  undoPolyPoint() {
    if (!this.poly) return;
    this.poly.pop();
    if (!this.poly.length) this.poly = null;
    this.updateHint();
    this.render();
  }

  finishPolygon() {
    if (!this.poly || this.poly.length < 3) return;
    const points = this.poly;
    this.poly = null;
    this.hover = null;
    this.addElement({ id: newId(), shape: 'polygon', kind: this.kind, name: '', points });
  }

  // ---------- Hint-balk ----------

  updateHint() {
    const { box, text, actions } = this.hint;
    actions.replaceChildren();
    const btn = (label, fn, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + cls;
      b.textContent = label;
      b.addEventListener('click', fn);
      actions.appendChild(b);
      return b;
    };
    const stop = () => this.setTool('select');
    const kindLabel = kindInfo(this.kind).label.toLowerCase();

    if (this.tool === 'rect') {
      text.textContent = `Sleep om een rechthoek (${kindLabel}) te tekenen, of tik om er een te plaatsen.`;
      btn('Stop', stop);
    } else if (this.tool === 'ellipse') {
      text.textContent = `Tik op het midden en sleep naar buiten voor een cirkel (${kindLabel}), of tik om er een te plaatsen.`;
      btn('Stop', stop);
    } else if (this.tool === 'polygon') {
      const n = this.poly ? this.poly.length : 0;
      if (n === 0) {
        text.textContent = `Tik op elke hoek van de vorm (${kindLabel}).`;
        btn('Stop', stop);
      } else if (n < 3) {
        text.textContent = 'Tik op de volgende hoek.';
        btn('Laatste punt weg', () => this.undoPolyPoint());
        btn('Annuleer', () => { this.poly = null; this.updateHint(); this.render(); });
      } else {
        text.textContent = 'Tik op het eerste punt of op Klaar om af te sluiten.';
        btn('Laatste punt weg', () => this.undoPolyPoint());
        btn('Annuleer', () => { this.poly = null; this.updateHint(); this.render(); });
        btn('Klaar', () => this.finishPolygon(), 'btn-primary');
      }
    } else if (this.tool === 'place' && this.placeItem) {
      text.textContent = `Tik in de tuin om ${this.placeItem.name} te plaatsen. Je kan meerdere keren tikken.`;
      btn('Klaar', stop, 'btn-primary');
    } else {
      box.hidden = true;
      return;
    }
    box.hidden = false;
  }

  // ---------- Tekenen ----------

  scheduleRender() {
    if (this.rafId) return;
    this.rafId = requestAnimationFrame(() => { this.rafId = 0; this.render(); });
  }

  render() {
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; }
    if (!this.garden) return;
    this.renderGround();
    this.renderElements();
    this.renderPlacements();
    this.renderOverlay();
  }

  applyView() {
    const { s, tx, ty } = this.view;
    this.gWorld.setAttribute('transform', `translate(${tx} ${ty}) scale(${s})`);
    this.gGround.classList.toggle('dense', s * 50 < 10);
    this.renderOverlay();
  }

  renderGround() {
    const g = this.garden;
    const key = g.width + 'x' + g.depth;
    if (key === this.dimsKey) return;
    this.dimsKey = key;
    this.gGround.replaceChildren();
    this.gFrame.replaceChildren();
    svgEl('rect', { x: 0, y: 0, width: g.width, height: g.depth, class: 'ground-fill' }, this.gGround);
    let minor = '', major = '';
    for (let x = 50; x < g.width; x += 50) (x % 100 ? (minor += `M${x} 0V${g.depth}`) : (major += `M${x} 0V${g.depth}`));
    for (let y = 50; y < g.depth; y += 50) (y % 100 ? (minor += `M0 ${y}H${g.width}`) : (major += `M0 ${y}H${g.width}`));
    svgEl('path', { d: minor, class: 'grid-minor', 'vector-effect': 'non-scaling-stroke' }, this.gGround);
    svgEl('path', { d: major, class: 'grid-major', 'vector-effect': 'non-scaling-stroke' }, this.gGround);
    svgEl('rect', { x: 0, y: 0, width: g.width, height: g.depth, class: 'ground-border', 'vector-effect': 'non-scaling-stroke' }, this.gFrame);
    this.applyView();
  }

  renderElements() {
    this.gEls.replaceChildren();
    const editable = this.mode === 'garden';
    this.gEls.classList.toggle('as-background', !editable);
    for (const el of this.garden.elements) {
      const n = elementNode(el);
      n.classList.add(editable ? 'el' : 'el-bg');
      if (editable) n.dataset.id = el.id;
      this.gEls.appendChild(n);
    }
  }

  // Weergave van een geplaatst element: gegevens uit de bibliotheek, of de kopie in het plan.
  placementInfo(pl) {
    const item = this.getItem(pl.itemId);
    return {
      item,
      name: item ? item.name : pl.ref.name,
      color: safeColor(item ? item.color : pl.ref.color, '#8aa36f'),
      category: item ? item.category : pl.ref.category,
    };
  }

  renderPlacements() {
    this.gPlan.replaceChildren();
    if (this.mode !== 'plan') return;
    // Grote eerst, kleine erbovenop: zo blijft alles aantikbaar.
    const list = this.plan.placements.filter(pl => this.isPlacementVisible(pl)).sort((a, b) => b.w * b.h - a.w * a.h);
    for (const pl of list) {
      const info = this.placementInfo(pl);
      const g = svgEl('g', { class: 'pl pl-' + info.category, 'data-id': pl.id }, this.gPlan);
      const stroke = shadeColor(info.color, -0.35);
      const common = { stroke, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' };
      if (pl.shape === 'rect') {
        svgEl('rect', { x: pl.x, y: pl.y, width: pl.w, height: pl.h, rx: Math.min(pl.w, pl.h) * 0.08,
          fill: info.color, 'fill-opacity': 0.85, ...common }, g);
      } else {
        const tree = info.category === 'boom';
        const cx = pl.x + pl.w / 2, cy = pl.y + pl.h / 2;
        svgEl('ellipse', { cx, cy, rx: pl.w / 2, ry: pl.h / 2, fill: info.color, 'fill-opacity': tree ? 0.35 : 0.6,
          ...common, ...(tree ? { 'stroke-dasharray': '6 4' } : {}) }, g);
        svgEl('ellipse', { cx, cy, rx: pl.w * 0.22, ry: pl.h * 0.22, fill: shadeColor(info.color, -0.15), 'fill-opacity': 0.55 }, g);
      }
    }
  }

  renderOverlay() {
    const o = this.gOverlay;
    o.replaceChildren();
    if (!this.garden) return;
    this.renderRulers(o);
    this.renderHighlight(o);
    this.renderLabels(o);
    this.renderSelection(o);
    this.renderDraft(o);
  }

  renderRulers(o) {
    const { s } = this.view;
    const g = this.garden;
    const steps = [1, 2, 5, 10, 20, 50, 100];
    const stepM = steps.find(st => st * 100 * s >= 44) || 100;
    const r = this.svg.getBoundingClientRect();
    const origin = this.toScreen(0, 0);
    const topY = clamp(origin.y - 10, 16, r.height - 6);
    const leftX = clamp(origin.x - 8, 28, r.width - 6);
    for (let m = 0; m * 100 <= g.width + 0.1; m += stepM) {
      const x = origin.x + m * 100 * s;
      if (x < leftX + 6 || x > r.width) continue;
      svgEl('text', { x, y: topY, class: 'ruler', 'text-anchor': 'middle' }, o).textContent = m + ' m';
    }
    for (let m = stepM; m * 100 <= g.depth + 0.1; m += stepM) {
      const y = origin.y + m * 100 * s;
      if (y < topY + 10 || y > r.height) continue;
      svgEl('text', { x: leftX, y: y + 4, class: 'ruler', 'text-anchor': 'end' }, o).textContent = m + ' m';
    }
  }

  renderLabels(o) {
    if (this.mode === 'plan') return this.renderPlacementLabels(o);
    for (const el of this.garden.elements) {
      const b = elementBounds(el);
      const p1 = this.toScreen(b.x, b.y), p2 = this.toScreen(b.x + b.w, b.y + b.h);
      const w = p2.x - p1.x, h = p2.y - p1.y;
      const text = el.name || kindInfo(el.kind).label;
      if (w < Math.min(160, text.length * 7 + 8) || h < 20) continue;
      let cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
      if (el.shape === 'polygon') {
        const c = polygonCentroid(el.points);
        ({ x: cx, y: cy } = this.toScreen(c[0], c[1]));
      }
      svgEl('text', { x: cx, y: cy + 4, class: 'el-label', 'text-anchor': 'middle' }, o).textContent = text;
    }
  }

  renderHighlight(o) {
    const hl = this.highlight;
    if (!hl) return;
    const list = hl.itemId ? (this.mode === 'plan' ? this.plan.placements.filter(p => p.itemId === hl.itemId && this.isPlacementVisible(p)) : [])
      : this.items.filter(e => e.id === hl.id);
    for (const el of list) {
      const b = elementBounds(el);
      const p1 = this.toScreen(b.x, b.y), p2 = this.toScreen(b.x + b.w, b.y + b.h);
      const pad = 4;
      if (el.shape === 'ellipse') {
        svgEl('ellipse', { cx: (p1.x + p2.x) / 2, cy: (p1.y + p2.y) / 2, rx: (p2.x - p1.x) / 2 + pad, ry: (p2.y - p1.y) / 2 + pad, class: 'hl-outline' }, o);
      } else if (el.shape === 'polygon') {
        svgEl('polygon', { points: el.points.map(q => { const s = this.toScreen(q[0], q[1]); return `${s.x},${s.y}`; }).join(' '), class: 'hl-outline' }, o);
      } else {
        svgEl('rect', { x: p1.x - pad, y: p1.y - pad, width: p2.x - p1.x + 2 * pad, height: p2.y - p1.y + 2 * pad, rx: 4, class: 'hl-outline' }, o);
      }
    }
  }

  renderPlacementLabels(o) {
    for (const pl of this.plan.placements) {
      if (!this.isPlacementVisible(pl)) continue;
      const p1 = this.toScreen(pl.x, pl.y), p2 = this.toScreen(pl.x + pl.w, pl.y + pl.h);
      const w = p2.x - p1.x, h = p2.y - p1.y;
      const text = this.placementInfo(pl).name;
      if (w < Math.min(150, text.length * 6.5 + 6) || h < 18) continue;
      svgEl('text', { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 + 4, class: 'el-label pl-label', 'text-anchor': 'middle' }, o).textContent = text;
    }
  }

  renderSelection(o) {
    const el = this.getSelected();
    if (!el) return;
    const b = elementBounds(el);
    const p1 = this.toScreen(b.x, b.y), p2 = this.toScreen(b.x + b.w, b.y + b.h);

    if (el.shape === 'polygon') {
      const pts = el.points.map(p => this.toScreen(p[0], p[1]));
      svgEl('polygon', { points: pts.map(p => `${p.x},${p.y}`).join(' '), class: 'sel-outline' }, o);
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        if (dist(p, q) > 70) this.drawHandle(o, (p.x + q.x) / 2, (p.y + q.y) / 2, 'm:' + i, true);
      });
      pts.forEach((p, i) => this.drawHandle(o, p.x, p.y, 'v:' + i));
    } else {
      svgEl('rect', { x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y, class: 'sel-outline' }, o);
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      // Planten blijven rond: dan enkel hoekhandvatten (die behouden de verhouding).
      const roundPlant = this.mode === 'plan' && el.shape === 'ellipse';
      const wide = !roundPlant && p2.x - p1.x > 70, tall = !roundPlant && p2.y - p1.y > 70;
      const hs = { nw: [p1.x, p1.y], ne: [p2.x, p1.y], se: [p2.x, p2.y], sw: [p1.x, p2.y] };
      if (wide) { hs.n = [mx, p1.y]; hs.s = [mx, p2.y]; }
      if (tall) { hs.e = [p2.x, my]; hs.w = [p1.x, my]; }
      for (const [name, [x, y]] of Object.entries(hs)) this.drawHandle(o, x, y, name);
    }

    // Maten onder de selectie.
    let label;
    if (el.shape === 'rect') label = `${formatMeters(el.w)} × ${formatMeters(el.h)} m`;
    else if (el.shape === 'ellipse') label = el.w === el.h ? `⌀ ${formatMeters(el.w)} m` : `${formatMeters(el.w)} × ${formatMeters(el.h)} m`;
    else label = formatArea(elementArea(el));
    const r = this.svg.getBoundingClientRect();
    const ly = p2.y + 34 < r.height ? p2.y + 34 : p1.y - 24;
    svgEl('text', { x: (p1.x + p2.x) / 2, y: ly, class: 'size-label', 'text-anchor': 'middle' }, o).textContent = label;
  }

  drawHandle(o, x, y, name, small = false) {
    const g = svgEl('g', { class: 'handle' + (small ? ' handle-small' : ''), 'data-handle': name }, o);
    svgEl('circle', { cx: x, cy: y, r: small ? HANDLE_HIT - 4 : HANDLE_HIT, class: 'handle-hit' }, g);
    svgEl('circle', { cx: x, cy: y, r: small ? 5 : 8, class: 'handle-dot' }, g);
  }

  renderDraft(o) {
    if (this.tool === 'place' && this.placeItem && this.hover) {
      const it = this.placeItem;
      const w = it.spread * this.view.s, h = (it.shape === 'rect' ? it.depth : it.spread) * this.view.s;
      const c = this.toScreen(snap(this.hover.x), snap(this.hover.y));
      const col = safeColor(it.color, '#8aa36f');
      const attrs = { class: 'draft', fill: col, stroke: shadeColor(col, -0.35) };
      if (it.shape === 'rect') svgEl('rect', { x: c.x - w / 2, y: c.y - h / 2, width: w, height: h, ...attrs }, o);
      else svgEl('ellipse', { cx: c.x, cy: c.y, rx: w / 2, ry: h / 2, ...attrs }, o);
    }
    const a = this.action;
    const k = kindInfo(this.kind);
    if (a && a.type === 'create' && a.moved && a.current) {
      const b = this.draftBox(a);
      const p1 = this.toScreen(b.x, b.y), p2 = this.toScreen(b.x + b.w, b.y + b.h);
      const attrs = { class: 'draft', fill: k.fill, stroke: k.stroke };
      if (a.shape === 'ellipse') {
        svgEl('ellipse', { cx: (p1.x + p2.x) / 2, cy: (p1.y + p2.y) / 2, rx: (p2.x - p1.x) / 2, ry: (p2.y - p1.y) / 2, ...attrs }, o);
      } else {
        svgEl('rect', { x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y, ...attrs }, o);
      }
      const label = a.shape === 'ellipse' ? `⌀ ${formatMeters(b.w)} m` : `${formatMeters(b.w)} × ${formatMeters(b.h)} m`;
      svgEl('text', { x: (p1.x + p2.x) / 2, y: p2.y + 28, class: 'size-label', 'text-anchor': 'middle' }, o).textContent = label;
    }

    if (this.poly) {
      const pts = this.poly.map(p => this.toScreen(p[0], p[1]));
      const line = pts.map(p => `${p.x},${p.y}`);
      if (this.hover) {
        const h = this.toScreen(snap(this.hover.x), snap(this.hover.y));
        line.push(`${h.x},${h.y}`);
      }
      if (pts.length >= 3) {
        svgEl('polygon', { points: pts.map(p => `${p.x},${p.y}`).join(' '), class: 'draft', fill: k.fill, stroke: 'none' }, o);
      }
      svgEl('polyline', { points: line.join(' '), class: 'draft-line', stroke: k.stroke }, o);
      pts.forEach((p, i) => {
        svgEl('circle', { cx: p.x, cy: p.y, r: i === 0 && pts.length >= 3 ? 12 : 6, class: 'draft-point' + (i === 0 ? ' first' : '') }, o);
      });
    }
  }
}

function polygonCentroid(points) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-6) {
    const n = points.length;
    return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}
