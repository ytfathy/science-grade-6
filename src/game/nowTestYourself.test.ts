/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  QUARTER2_NOW_TEST_QUESTIONS,
  QUARTER2_LESSON_FILTERS,
  getNowTestQuestions,
  getNowTestLessonFilters,
} from '../data/nowTestYourselfData.ts';
import { Q2_BOOK_QUESTIONS } from '../data/q2BookQuestions.ts';

test('Quarter 2 Now Test Yourself: 84 / 74 / 61 / 50 questions in Lessons 1–4', () => {
  const q2Questions = getNowTestQuestions(2);
  const expected = { lesson1: 84, lesson2: 74, lesson3: 61, lesson4: 50 } as const;
  assert.equal(q2Questions.length, 269);
  assert.equal(new Set(q2Questions.map((q) => q.id)).size, 269, 'question ids must be unique');
  for (const [key, count] of Object.entries(expected)) {
    const lesson = q2Questions.filter((q) => q.lessonKey === key);
    assert.equal(lesson.length, count, key);
    assert.deepEqual(lesson.map((q) => q.qNum), Array.from({ length: count }, (_, i) => i + 1), `${key} numbering`);
  }
  assert.ok(q2Questions.filter((q) => q.lessonKey === 'lesson2').every((q) => q.lessonTitle === 'Unit 4 · Lesson 2: Chemical Equations & Conservation of Mass'));

  const filters = getNowTestLessonFilters(2);
  assert.equal(filters, QUARTER2_LESSON_FILTERS);
  assert.equal(filters.find((f) => f.key === 'all')?.count, 269);
  for (const [key, count] of Object.entries(expected)) assert.equal(filters.find((f) => f.key === key)?.count, count, key);
  assert.equal(filters.find((f) => f.key === 'lesson4')?.title, 'Lesson 4: Unit 4 Review');
});

test('Book question bank: 50 per lesson, no duplicate options, every question explained', () => {
  for (const lesson of [1, 2, 3, 4] as const) {
    const list = Q2_BOOK_QUESTIONS[lesson];
    assert.equal(list.length, 50, `lesson ${lesson}`);
    assert.equal(new Set(list.map((q) => q.questionText)).size, 50, `lesson ${lesson} has a repeated question`);
    for (const q of list) {
      assert.equal(new Set(q.options).size, q.options.length, `duplicate option: ${q.questionText}`);
      assert.ok(q.explanation.length > 10, `missing explanation: ${q.questionText}`);
    }
  }
  // Correct answers must not all sit on the same letter.
  const letters = new Set(QUARTER2_NOW_TEST_QUESTIONS.slice(29).map((q) => q.correctIndices[0]));
  assert.ok(letters.size >= 3);
});

test('Book questions keep the right answer after option rotation (spot checks)', () => {
  const answer = (start: string) => {
    const q = QUARTER2_NOW_TEST_QUESTIONS.find((x) => x.questionText.startsWith(start))!;
    return q.correctIndices.map((i) => q.options[i]).sort();
  };
  assert.deepEqual(answer('How do you calculate density?'), ['mass ÷ volume']);
  assert.deepEqual(answer('Which gas fills an airbag?'), ['nitrogen gas']);
  assert.deepEqual(answer('Which equation models the electrolysis of water?'), ['2H₂O → 2H₂ + O₂']);
  assert.deepEqual(answer('How many oxygen atoms are involved in 2Fe(OH)₃'), ['6']);
  assert.deepEqual(answer('6 units of hydrogen (286 kJ/unit)'), ['1,716 kJ/s']);
  assert.deepEqual(answer('Which factors affect how quickly burning fuel'), ['the amount of reactant combusted per second', 'which reactant is combusted']);
  assert.deepEqual(answer('In C₃H₈ + 5O₂ → 3CO₂ + 4H₂O, how many oxygen atoms'), ['10']);
  assert.deepEqual(answer('At a campsite, which two changes are chemical'), ['burning firewood', 'leaves changing color in the fall']);
});

test('Lesson 2 (D4U4L2) answers follow conservation of mass', () => {
  const answer = (start: string) => {
    const q = QUARTER2_NOW_TEST_QUESTIONS.find((x) => x.lessonKey === 'lesson2' && x.questionText.startsWith(start))!;
    return q.options[q.correctIndices[0]];
  };
  assert.equal(answer('The Law of Conservation of Matter'), 'reactants mass is equal to products mass');
  assert.equal(answer('In the following reaction Water'), 'a product');
  assert.equal(answer('In the following chemical reaction, how many grams'), '94.28 g');
  assert.equal(answer('How many grams of S'), '32 g'); // 88 g FeS − 56 g Fe
  assert.equal(answer('If 20g of sugar'), '120');
});

test('Schoology quiz answers: reactants come before the reaction, products after', () => {
  const byText = (start: string) => QUARTER2_NOW_TEST_QUESTIONS.find((q) => q.questionText.startsWith(start))!;
  const before = byText('The substances before the chemical reaction');
  const after = byText('The substances after the chemical reaction');
  assert.equal(before.options[before.correctIndices[0]], 'reactants');
  assert.equal(after.options[after.correctIndices[0]], 'product');
  assert.deepEqual(byText('Exit Ticket: The bucket in the picture').correctIndices, [0, 1, 3, 4]);
});

test('Every Quarter 2 question has valid option letters, indices, and existing image assets', () => {
  for (const q of QUARTER2_NOW_TEST_QUESTIONS) {
    assert.equal(q.options.length, q.optionLetters.length, `Option letter mismatch on ${q.id}`);
    assert.ok(q.correctIndices.length >= 1, `Missing correct answer on ${q.id}`);
    assert.equal(
      q.isMultiSelect,
      q.correctIndices.length > 1,
      `Multi-select flag mismatch on ${q.id}`
    );
    for (const idx of q.correctIndices) {
      assert.ok(idx >= 0 && idx < q.options.length, `Out-of-bounds answer index on ${q.id}`);
    }
    if (q.imageSrc) {
      const filePath = path.join(process.cwd(), 'public', q.imageSrc.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `Missing image asset for ${q.id}: ${filePath}`);
    }
  }
});

test('Quarter 1 keeps all 67 Unit 3 questions and Quarters 3-4 remain empty', () => {
  assert.equal(getNowTestQuestions(1).length, 67);
  assert.equal(getNowTestQuestions(3).length, 0);
  assert.equal(getNowTestQuestions(4).length, 0);
});
