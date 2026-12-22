// Small DOM helpers. Text always goes in as text, never as HTML.

import { ICONS } from './icons.js';

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Creates an element. Known properties are set as properties, `dataset` and
 * `style` (custom properties) as objects, `on` as listeners, the rest as
 * attributes. Empty children are skipped.
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
    else if (key === 'on') for (const [type, listener] of Object.entries(value)) node.addEventListener(type, listener);
    else if (key in node && !key.startsWith('aria')) node[key] = value;
    else node.setAttribute(key, String(value));
  }
  node.append(...[].concat(children).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function icon(name, size = 16) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attributes] of ICONS[name] || []) {
    const shape = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}

/** The ProcrastiNote mark: two stacked cards with a spark. */
export function brandMark(size = 20) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('class', 'brand-mark');
  svg.setAttribute('aria-hidden', 'true');
  const shapes = [
    ['path', { d: 'M8 6.2V6a2.4 2.4 0 0 1 2.4-2.4h5.9M20.4 8.9v5.3a2.4 2.4 0 0 1-2.1 2.4', class: 'mark-back' }],
    ['rect', { x: 2.2, y: 8.2, width: 14, height: 11.8, rx: 2.8, class: 'mark-front' }],
    ['path', { d: 'M5.6 12.4h7M5.6 15.8h4.2', class: 'mark-lines' }],
    ['circle', { cx: 20.1, cy: 4.4, r: 2.5, class: 'mark-spark' }]
  ];
  for (const [tag, attributes] of shapes) {
    const shape = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}

export function iconButton(name, label, props = {}) {
  return el('button', {
    type: 'button',
    title: label,
    'aria-label': label,
    ...props,
    className: `icon-btn ${props.className || ''}`.trim()
  }, icon(name));
}

/** On/off switch with an accessible name. */
export function toggle(checked, label, onChange, props = {}) {
  return el('input', {
    type: 'checkbox',
    className: 'switch',
    checked,
    'aria-label': label,
    on: { change: (e) => onChange(e.target.checked) },
    ...props,
    role: 'switch'
  });
}

/**
 * Segmented control. `options` is a list of { value, label, icon }.
 * Returns the element; call `element.setValue(value)` to update it.
 */
export function segmented(options, value, onChange, { label, iconsOnly = false } = {}) {
  const buttons = options.map((option) => el('button', {
    type: 'button',
    role: 'radio',
    title: iconsOnly ? option.label : undefined,
    'aria-label': option.label,
    dataset: { value: option.value },
    on: { click: () => select(option.value) }
  }, [option.icon ? icon(option.icon, 15) : null, iconsOnly ? null : el('span', { textContent: option.label })]));
  const group = el('div', { className: 'segmented', role: 'radiogroup', 'aria-label': label }, buttons);

  group.setValue = (next) => {
    for (const button of buttons) {
      const checked = button.dataset.value === next;
      button.setAttribute('aria-checked', String(checked));
      button.tabIndex = checked ? 0 : -1;
    }
  };
  function select(next) {
    group.setValue(next);
    onChange(next);
  }
  group.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const index = buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const next = buttons[(index + step + buttons.length) % buttons.length];
    next.focus();
    select(next.dataset.value);
  });
  group.setValue(value);
  return group;
}
