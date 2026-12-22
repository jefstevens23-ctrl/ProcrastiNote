'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../../src/renderer/shared/card-text.js');

test('a topic is the heading, and the text stays complete', async () => {
  const { splitCard, plainTitle, plainSnippet } = await load();
  const card = { title: 'Ohm', content: [{ t: 'Wet\nU = R · I' }] };
  assert.deepEqual(splitCard(card), { heading: [{ t: 'Ohm' }], body: card.content, derived: false });
  assert.equal(plainTitle(card), 'Ohm');
  assert.equal(plainSnippet(card), 'Wet U = R · I');
});

test('without a topic, a short first line becomes the heading and keeps its highlight', async () => {
  const { splitCard } = await load();
  const result = splitCard({ title: '', content: [{ t: 'VPM', hl: 'pink', s: 2 }, { t: ' =\nsystematisch ' }, { t: 'ontwerpen', b: true }] });
  assert.deepEqual(result.heading, [{ t: 'VPM', hl: 'pink' }]);
  assert.deepEqual(result.body, [{ t: 'systematisch ' }, { t: 'ontwerpen', b: true }]);
  assert.equal(result.derived, true);
});

test('single lines, long first lines and lists have no derived heading', async () => {
  const { splitCard } = await load();
  for (const text of ['Mitose: celdeling', `${'lang '.repeat(20)}\nrest`, '* een\n* twee', '1. een\n2. twee', 'Titel\n  \n']) {
    const { heading, body } = splitCard({ title: '', content: [{ t: text }] });
    assert.equal(heading, null, text);
    assert.deepEqual(body, [{ t: text }]);
  }
});

test('headings work with emoji and never become empty', async () => {
  const { splitCard, RichText } = await load();
  const emoji = splitCard({ content: [{ t: '🧠 Geheugen:\nkort en lang' }] });
  assert.equal(RichText.runsToText(emoji.heading), '🧠 Geheugen');
  assert.equal(RichText.runsToText(emoji.body), 'kort en lang');
  assert.equal(RichText.runsToText(splitCard({ content: [{ t: '=\nrest' }] }).heading), '=');
});

test('plain titles are one line and shortened', async () => {
  const { plainTitle } = await load();
  assert.equal(plainTitle({ content: [{ t: 'Een zin\u00a0zonder kop' }] }), 'Een zin zonder kop');
  const long = plainTitle({ content: [{ t: 'woord '.repeat(60) }] });
  assert.ok(long.length <= 90 && long.endsWith('…'));
});
