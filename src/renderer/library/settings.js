// Settings page. Every change is applied right away.

import { el, segmented, toggle } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';

const LIMITS = {
  minMinutes: [1, 1440],
  maxMinutes: [1, 1440],
  reminderSeconds: [5, 600]
};

const SHORTCUTS = [
  ['⌘ N', 'newCard'], ['⌘ F', 'search'], ['⌘ 1', 'viewCards'], ['⌘ 2', 'viewList'], ['⌘ I', 'toggleDetail'],
  ['↩', 'editCard'], ['⌘ ⌫', 'deleteCard'], ['⌘ ,', 'settings'], ['1 – 6', 'shortcutAnswer']
];

export function createSettings(app, root) {
  const { api, t } = app;
  let current = null;

  async function save(changes) {
    current = await api.saveSettings(changes);
    update();
  }

  // ---------- Building blocks ----------

  function row(label, description, control) {
    const id = `setting-${label}`;
    if (control.matches('input')) control.id = control.id || id;
    return el('div', { className: 'setting' }, [
      el('div', { className: 'setting-text' }, [
        el(control.matches('input') ? 'label' : 'span', { className: 'setting-label', textContent: t(label), htmlFor: control.matches('input') ? control.id : undefined }),
        description ? el('p', { textContent: t(description) }) : null
      ]),
      control
    ]);
  }

  const group = (title, rows) => el('section', { className: 'setting-group' }, [
    el('h2', { textContent: t(title) }),
    el('div', { className: 'setting-card' }, rows)
  ]);

  function numberField(key, unit) {
    const [min, max] = LIMITS[key];
    const input = el('input', { type: 'number', className: 'input', id: `set-${key}`, min, max, step: 1, 'aria-label': `${t(key)} (${t(unit)})` });
    input.addEventListener('change', () => apply(key, input));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') apply(key, input);
      if (e.key === 'Escape') { update(); input.blur(); }
      if (e.key === 'Enter' || e.key === 'Escape') e.stopPropagation();
    });
    return { input, field: el('div', { className: 'number-field' }, [input, el('span', { textContent: t(unit) })]) };
  }

  const errors = { timing: el('p', { className: 'setting-error', role: 'alert' }), popups: el('p', { className: 'setting-error', role: 'alert' }) };

  /** Validates before saving; an invalid value stays visible with a reason. */
  async function apply(key, input) {
    const [least, most] = LIMITS[key];
    const value = Math.round(Number(input.value));
    const error = key === 'reminderSeconds' ? errors.popups : errors.timing;
    const fail = (message) => {
      input.setAttribute('aria-invalid', 'true');
      error.textContent = message;
    };
    if (!input.value || !(value >= least && value <= most)) return fail(t('errRange', { min: least, max: most }));
    const pair = { minMinutes: min.input, maxMinutes: max.input };
    const changes = { [key]: value };
    if (pair[key]) {
      const low = Math.round(Number(pair.minMinutes.value));
      const high = Math.round(Number(pair.maxMinutes.value));
      if (low > high) return fail(t('errInterval'));
      Object.assign(changes, { minMinutes: low, maxMinutes: high });
    }
    const changed = Object.keys(changes).some((name) => Math.round(current[name]) !== changes[name]);
    if (!changed) return update();
    await save(changes);
    toast(t('toastSettings'));
    return undefined;
  }

  // ---------- Controls ----------

  const login = toggle(false, t('settingsLogin'), (openAtLogin) => save({ openAtLogin }), { id: 'set-login' });
  const appearance = segmented([
    { value: 'system', label: t('themeSystem'), icon: 'system' },
    { value: 'light', label: t('themeLight'), icon: 'sun' },
    { value: 'dark', label: t('themeDark'), icon: 'moon' }
  ], 'system', (value) => save({ appearance: value }), { label: t('appearance') });
  appearance.id = 'set-appearance';
  const view = segmented([
    { value: 'cards', label: t('viewCards'), icon: 'grid' },
    { value: 'list', label: t('viewList'), icon: 'list' }
  ], 'cards', (value) => app.setView(value), { label: t('defaultView') });
  const popups = toggle(true, t('popupsEnabled'), (enabled) => save({ paused: !enabled }), { id: 'set-popups' });
  const reminder = numberField('reminderSeconds', 'seconds');
  const min = numberField('minMinutes', 'minutes');
  const max = numberField('maxMinutes', 'minutes');
  const dataPath = el('code', { id: 'data-path' });
  const reveal = el('button', { type: 'button', className: 'btn', textContent: t('showInFinder'), on: { click: () => api.revealData() } });

  root.append(el('div', { className: 'settings-page' }, [
    group('groupGeneral', [
      row('settingsLogin', 'settingsLoginText', login)
    ]),
    group('groupAppearance', [
      row('appearance', 'appearanceText', appearance),
      row('defaultView', null, view)
    ]),
    group('popups', [
      row('popupsEnabled', 'popupsEnabledText', popups),
      row('reminderSeconds', 'reminderSecondsText', reminder.field),
      errors.popups
    ]),
    group('groupTiming', [
      row('minMinutes', 'timingText', min.field),
      row('maxMinutes', null, max.field),
      errors.timing
    ]),
    group('groupData', [
      el('div', { className: 'setting' }, [
        el('div', { className: 'setting-text' }, [
          el('span', { className: 'setting-label', textContent: t('dataTitle') }),
          el('p', { textContent: t('dataText') }),
          dataPath
        ]),
        reveal
      ])
    ]),
    group('groupShortcuts', [
      el('dl', { className: 'shortcuts' }, SHORTCUTS.map(([keys, label]) => el('div', {}, [
        el('dt', { textContent: t(label) }), el('dd', {}, el('kbd', { textContent: keys }))
      ])))
    ])
  ]));

  function update() {
    if (!current) return;
    login.checked = current.openAtLogin;
    appearance.setValue(current.appearance);
    view.setValue(app.preferences.view);
    popups.checked = !current.paused;
    for (const [field, key, least] of [[reminder, 'reminderSeconds', 5], [min, 'minMinutes', 1], [max, 'maxMinutes', 1]]) {
      field.input.value = Math.max(least, Math.round(current[key]));
      field.input.removeAttribute('aria-invalid');
    }
    errors.timing.textContent = '';
    errors.popups.textContent = '';
    dataPath.textContent = current.dataPath;
  }

  async function refresh() {
    current = await api.getSettings();
    // Do not overwrite a field while someone is typing in it.
    if (!root.contains(document.activeElement) || !document.activeElement.matches('input[type="number"]')) update();
  }

  return {
    refresh,
    async open() {
      root.scrollTop = 0;
      current = await api.getSettings();
      update();
    }
  };
}
