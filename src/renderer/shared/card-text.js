// The heading and body of a card, as shown in the library and in pop-ups.

import * as richTextModule from '../../shared/richtext.js';

/** Available as a CommonJS export in Node (tests) and as a global in windows. */
export const RichText = richTextModule.default ?? globalThis.RichText;

const MAX_HEADING = 64;
const LIST_ITEM = /^\s*([*\-•–]|\d{1,3}[.)])\s/;

/** "VPM =" and "Blue ocean:" read better as a heading without the last sign. */
function withoutTrailingSign(runs) {
  const text = RichText.runsToText(runs);
  const cut = text.replace(/\s*[:=]\s*$/, '').length;
  return cut > 0 && cut < text.length ? RichText.replaceRange(runs, cut, text.length, '') : runs;
}

/**
 * Splits a card into a heading and a body.
 *
 * A card with a topic uses the topic. Without one, a short first line that is
 * followed by more text becomes the heading, with its highlights kept. Other
 * cards have no heading. This only affects display, never the stored text.
 */
export function splitCard({ title, content }) {
  const runs = content || [];
  if (title && title.trim()) return { heading: [{ t: title.trim() }], body: runs, derived: false };

  const text = RichText.runsToText(runs);
  const end = text.indexOf('\n');
  const first = end < 0 ? '' : text.slice(0, end).trim();
  const rest = end < 0 ? '' : text.slice(end + 1);
  if (!first || first.length > MAX_HEADING || !rest.trim() || LIST_ITEM.test(first)) {
    return { heading: null, body: runs, derived: false };
  }
  const heading = withoutTrailingSign(RichText.trimRuns(RichText.replaceRange(runs, end, text.length, '')))
    .map(({ s, ...run }) => run); // the heading has its own size
  return { heading, body: RichText.trimRuns(RichText.replaceRange(runs, 0, end, '')), derived: true };
}

/** One-line plain title, for lists, search and accessible names. */
export function plainTitle(card) {
  const { heading, body } = splitCard(card);
  const text = RichText.runsToText(heading || body).replace(/\s+/g, ' ').trim();
  return heading || text.length <= 90 ? text : `${text.slice(0, 89).trimEnd()}…`;
}

/** Plain text that follows the title, for one-line previews. */
export function plainSnippet(card) {
  const { heading, body } = splitCard(card);
  return heading ? RichText.runsToText(body).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
}

/** Renders the heading as inline content. */
export function renderHeading(heading, target) {
  RichText.render(heading, target);
  return target;
}

/** Renders the body; `limit` keeps previews of long cards light. */
export function renderBody(body, target, limit = Infinity) {
  RichText.render(limit === Infinity ? body : RichText.sanitizeRuns(body, limit), target);
  return target;
}
