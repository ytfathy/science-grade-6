/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { getNowTestQuestions } from '../data/nowTestYourselfData.ts';
import { ExamAttempt, gradeExam, isCorrect, pickQuestions, loadExams, saveExam, deleteExam } from './exams.ts';

const bank = getNowTestQuestions(2);
const seeded = () => {
  let s = 42;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

test('pickQuestions only uses the chosen lessons, without repeats, capped at the pool size', () => {
  const ids = pickQuestions(bank, ['lesson2', 'lesson3'], 20, seeded());
  assert.equal(ids.length, 20);
  assert.equal(new Set(ids).size, 20);
  const byId = new Map(bank.map((q) => [q.id, q]));
  assert.ok(ids.every((id) => ['lesson2', 'lesson3'].includes(byId.get(id)!.lessonKey)));
  assert.equal(pickQuestions(bank, ['lesson3'], 999).length, bank.filter((q) => q.lessonKey === 'lesson3').length);
});

test('multi-select answers must match exactly', () => {
  const multi = bank.find((q) => q.isMultiSelect)!;
  assert.ok(isCorrect(multi, [...multi.correctIndices].reverse()));
  assert.ok(!isCorrect(multi, multi.correctIndices.slice(1)));
  assert.ok(!isCorrect(multi, undefined));
});

test('gradeExam scores, splits by lesson and lists wrong and unanswered questions', () => {
  const [a, b, c] = bank.filter((q) => q.lessonKey === 'lesson1').slice(0, 3);
  const d = bank.find((q) => q.lessonKey === 'lesson4')!;
  const wrong = (q: typeof a) => [q.options.findIndex((_, i) => !q.correctIndices.includes(i))];
  const attempt: ExamAttempt = {
    id: 't', quarterId: 2, title: 't', lessonKeys: ['lesson1', 'lesson4'], createdAt: 0,
    questionIds: [a.id, b.id, c.id, d.id, 'removed_question'],
    answers: { [a.id]: a.correctIndices, [b.id]: wrong(b), [d.id]: d.correctIndices },
  };
  const r = gradeExam(attempt, bank);
  assert.equal(r.total, 4);
  assert.equal(r.correct, 2);
  assert.equal(r.percent, 50);
  assert.deepEqual(r.wrongIds, [b.id, c.id]);
  assert.deepEqual(r.unansweredIds, [c.id]);
  assert.deepEqual(r.byLesson.map((l) => [l.lessonKey, l.correct, l.total]), [['lesson1', 1, 3], ['lesson4', 1, 1]]);
});

test('saved exams survive a reload, newest first; blocked storage does not throw', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
  const base = { quarterId: 2 as const, title: 'x', lessonKeys: [], questionIds: [], answers: {}, createdAt: 0 };
  saveExam({ ...base, id: 'one' });
  saveExam({ ...base, id: 'two' });
  saveExam({ ...base, id: 'one', submittedAt: 5 });
  assert.deepEqual(loadExams().map((e) => e.id), ['one', 'two']);
  assert.equal(loadExams()[0].submittedAt, 5);
  assert.deepEqual(deleteExam('one').map((e) => e.id), ['two']);

  (globalThis as any).localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(loadExams(), []);
  assert.doesNotThrow(() => saveExam({ ...base, id: 'three' }));
  delete (globalThis as any).localStorage;
});
