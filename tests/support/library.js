'use strict';

// A small, made-up library for tests and for the screenshots in the README.

const day = (n) => `2026-11-${String(n).padStart(2, '0')}T09:00:00.000Z`;

function card(id, n, props) {
  const content = typeof props.content === 'string' ? [{ t: props.content }] : props.content;
  return {
    id,
    title: '',
    color: 'none',
    type: 'reminder',
    folderId: null,
    active: true,
    createdAt: day(n),
    updatedAt: day(n),
    ...props,
    stats: { shown: 0, correct: 0, wrong: 0, ...props.stats },
    content,
    text: content.map((run) => run.t).join('')
  };
}

function sampleLibrary(settings = {}) {
  const folders = [
    { id: 'economics', name: 'Economics', parentId: null, active: true, createdAt: day(1) },
    { id: 'eco-1', name: 'Chapter 1', parentId: 'economics', active: true, createdAt: day(1) },
    { id: 'eco-2', name: 'Chapter 2', parentId: 'economics', active: true, createdAt: day(1) },
    { id: 'biology', name: 'Biology', parentId: null, active: true, createdAt: day(2) },
    { id: 'maths', name: 'Mathematics', parentId: null, active: true, createdAt: day(3) },
    { id: 'spanish', name: 'Spanish', parentId: null, active: false, createdAt: day(4) }
  ];
  const notes = [
    card('elasticity', 14, {
      title: 'Price elasticity of demand',
      folderId: 'eco-2',
      color: 'blue',
      content: [
        { t: 'How strongly ' }, { t: 'demand', b: true }, { t: ' reacts to a change in ' }, { t: 'price', b: true },
        { t: '.\n\n' }, { t: 'Ed = % change in quantity / % change in price', hl: 'yellow' },
        { t: '\n\n- Elastic: above 1\n- Inelastic: below 1' }
      ],
      stats: { shown: 24 }
    }),
    card('mitosis', 13, {
      type: 'question',
      title: 'Cell division',
      folderId: 'biology',
      color: 'green',
      content: 'In which phase do the chromosomes line up in the middle of the cell?',
      question: { mode: 'choice', options: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'], correctIndex: 1 },
      stats: { shown: 18, correct: 14, wrong: 4 }
    }),
    card('opportunity', 12, {
      folderId: 'eco-1',
      color: 'blue',
      content: [{ t: 'Opportunity cost', hl: 'green', s: 1 }, { t: '\nThe value of the best alternative you give up when you make a choice.' }],
      stats: { shown: 31 }
    }),
    card('derivative', 11, {
      type: 'question',
      folderId: 'maths',
      color: 'orange',
      content: 'What is the derivative of sin(x)?',
      question: { mode: 'input', answers: ['cos(x)', 'cosx'] },
      stats: { shown: 12, correct: 7, wrong: 5 }
    }),
    card('osmosis', 10, {
      title: 'Osmosis',
      folderId: 'biology',
      color: 'green',
      content: 'Water moves through a semi-permeable membrane towards the side with the higher concentration of dissolved particles.',
      stats: { shown: 9 }
    }),
    card('quadratic', 9, {
      title: 'Quadratic formula',
      folderId: 'maths',
      color: 'orange',
      content: [{ t: 'x = (−b ± √(b² − 4ac)) / 2a', s: 1 }, { t: '\nFor ax² + bx + c = 0, with a ≠ 0.' }],
      stats: { shown: 40 }
    }),
    card('market', 8, {
      title: 'Types of markets',
      folderId: 'eco-2',
      content: '1. Perfect competition\n2. Monopolistic competition\n3. Oligopoly\n4. Monopoly',
      active: false,
      stats: { shown: 6 }
    }),
    card('ser', 7, {
      title: 'Ser or estar?',
      folderId: 'spanish',
      color: 'pink',
      content: [{ t: 'Ser', b: true }, { t: ' for what something is, ' }, { t: 'estar', b: true }, { t: ' for how or where it is.' }],
      stats: { shown: 15 }
    })
  ];
  return {
    version: 2,
    notes,
    folders,
    settings: { minMinutes: 15, maxMinutes: 45, reminderSeconds: 30, paused: false, unfiledActive: true, appearance: 'light', ...settings }
  };
}

module.exports = { sampleLibrary, card };
