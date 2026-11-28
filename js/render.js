// Gedeelde SVG-hulpmiddelen: elementen en patronen (grind, gras, tegels…).

import { ELEMENT_KINDS, DEFAULT_KIND } from './model.js';

export const SVGNS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

export function kindInfo(kind) {
  return ELEMENT_KINDS[kind] || ELEMENT_KINDS[DEFAULT_KIND];
}

/**
 * Maakt de SVG-knoop voor een element (in wereldcoördinaten, cm).
 * @param {object} el
 * @param {{flat?:boolean}} [opts] flat = effen kleur i.p.v. patroon (voor voorbeeldjes)
 */
export function elementNode(el, opts = {}) {
  const k = kindInfo(el.kind);
  let n;
  if (el.shape === 'ellipse') {
    n = svgEl('ellipse', { cx: el.x + el.w / 2, cy: el.y + el.h / 2, rx: el.w / 2, ry: el.h / 2 });
  } else if (el.shape === 'polygon') {
    n = svgEl('polygon', { points: el.points.map(p => p.join(',')).join(' ') });
  } else {
    const r = el.kind === 'hedge' ? Math.min(el.w, el.h) * 0.25 : 0;
    n = svgEl('rect', { x: el.x, y: el.y, width: el.w, height: el.h, rx: r });
  }
  n.setAttribute('fill', opts.flat ? k.fill : `url(#pat-${el.kind in ELEMENT_KINDS ? el.kind : DEFAULT_KIND})`);
  n.setAttribute('stroke', k.stroke);
  n.setAttribute('stroke-width', opts.flat ? '0' : '1.5');
  n.setAttribute('vector-effect', 'non-scaling-stroke');
  n.setAttribute('stroke-linejoin', 'round');
  return n;
}

// Patronen in centimeters, zodat ze mee schalen met de tuin.
export function buildPatterns(defs) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const K = ELEMENT_KINDS;

  const mk = (id, w, h, draw) => {
    const p = svgEl('pattern', { id: 'pat-' + id, width: w, height: h, patternUnits: 'userSpaceOnUse' }, defs);
    svgEl('rect', { width: w, height: h, fill: K[id].fill }, p);
    draw(p, w, h);
  };

  mk('bed', 40, 40, p => {
    for (let i = 0; i < 12; i++) {
      svgEl('circle', { cx: rnd() * 40, cy: rnd() * 40, r: 1 + rnd() * 1.8, fill: '#9c7a52', opacity: 0.55 }, p);
    }
  });
  mk('lawn', 30, 30, p => {
    for (let i = 0; i < 9; i++) {
      const x = rnd() * 30, y = rnd() * 30;
      svgEl('path', { d: `M${x} ${y}l${-1 + rnd() * 2} -5`, stroke: '#7fae64', 'stroke-width': 1.2, 'stroke-linecap': 'round', fill: 'none' }, p);
    }
  });
  mk('gravel', 24, 24, p => {
    const cols = ['#cdc3af', '#bcb19b', '#f4efe6', '#d9d0bf'];
    for (let i = 0; i < 16; i++) {
      svgEl('circle', { cx: rnd() * 24, cy: rnd() * 24, r: 1.2 + rnd() * 2, fill: cols[i % cols.length] }, p);
    }
  });
  mk('paving', 50, 50, p => {
    svgEl('path', { d: 'M0 0.5H50M0.5 0V50', stroke: '#a59d93', 'stroke-width': 1.5, fill: 'none' }, p);
  });
  mk('terrace', 100, 15, p => {
    svgEl('path', { d: 'M0 0.5H100M0.5 0V15', stroke: '#b09474', 'stroke-width': 1, fill: 'none' }, p);
  });
  mk('hedge', 40, 40, p => {
    for (const [x, y] of [[10, 10], [30, 12], [20, 28], [0, 30], [40, 30], [5, 45], [35, -5]]) {
      svgEl('circle', { cx: x, cy: y, r: 11, fill: '#6c9d59', stroke: '#4d7a3f', 'stroke-width': 1 }, p);
    }
  });
  mk('water', 60, 30, p => {
    svgEl('path', { d: 'M0 10q7.5 -5 15 0t15 0t15 0t15 0M-15 25q7.5 -5 15 0t15 0t15 0t15 0t15 0', stroke: '#c8e4ef', 'stroke-width': 2, fill: 'none' }, p);
  });
  mk('building', 30, 30, p => {
    svgEl('path', { d: 'M0 30L30 0M-15 15L15 -15M15 45L45 15', stroke: '#a3917f', 'stroke-width': 2, fill: 'none' }, p);
  });
}

// Klein voorbeeldje van een tuin (voor de overzichtskaartjes).
/** Kleine voorbeeldtekening van een plan: de tuin met de geplaatste elementen als vlakjes. */
export function planPreview(garden, plan, getItem) {
  const svg = gardenPreview(garden);
  svg.classList.add('plan-preview');
  for (const el of svg.children) if (el.tagName !== 'rect' || el !== svg.firstChild) el.setAttribute('opacity', '0.45');
  const sorted = [...plan.placements].sort((a, b) => b.w * b.h - a.w * a.h);
  for (const pl of sorted) {
    const item = getItem ? getItem(pl.itemId) : null;
    const fill = (item && item.color) || pl.ref.color || '#7a9a5a';
    const attrs = { fill, 'fill-opacity': 0.8, stroke: '#3d3a30', 'stroke-opacity': 0.35, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' };
    if (pl.shape === 'rect') svgEl('rect', { x: pl.x, y: pl.y, width: pl.w, height: pl.h, ...attrs }, svg);
    else svgEl('ellipse', { cx: pl.x + pl.w / 2, cy: pl.y + pl.h / 2, rx: pl.w / 2, ry: pl.h / 2, ...attrs }, svg);
  }
  return svg;
}

export function gardenPreview(garden) {
  const svg = svgEl('svg', {
    viewBox: `-20 -20 ${garden.width + 40} ${garden.depth + 40}`,
    preserveAspectRatio: 'xMidYMid meet',
    class: 'preview-svg',
    'aria-hidden': 'true',
  });
  svgEl('rect', { x: 0, y: 0, width: garden.width, height: garden.depth, fill: '#f3efe2', stroke: '#b5a98f', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }, svg);
  for (const el of garden.elements) svg.appendChild(elementNode(el, { flat: true }));
  return svg;
}
