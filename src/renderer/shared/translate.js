// Interface texts for the renderers.

/**
 * Returns t(key, values). When `values.n` is 1 and a "<key>_one" text exists,
 * the singular text is used.
 */
export function createTranslator(strings) {
  return (key, values = {}) => {
    const singular = values.n === 1 ? strings[`${key}_one`] : undefined;
    const template = singular ?? strings[key] ?? key;
    return String(template).replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
  };
}
