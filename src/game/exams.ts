/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/* Custom exams built from chosen lessons: building, grading and saving attempts in the browser (localStorage). */

import type { NowTestQuestion } from '../data/nowTestYourselfData.ts';
import type { QuarterId } from './types.ts';

export interface ExamAttempt {
  id: string;
  quarterId: QuarterId;
  title: string;
  lessonKeys: string[];
  questionIds: string[];
  /** Chosen option indices per question id. */
  answers: Record<string, number[]>;
  createdAt: number;
  submittedAt?: number;
  /** Id of the exam whose wrong answers this exam retries. */
  retryOf?: string;
}

export interface LessonResult { lessonKey: string; lessonTitle: string; correct: number; total: number }
export interface ExamReport {
  correct: number;
  total: number;
  percent: number;
  byLesson: LessonResult[];
  wrongIds: string[];
  unansweredIds: string[];
}

export const STORAGE_KEY = 'iee_sci6_exams_v1';
const MAX_SAVED = 60;

/** Fisher–Yates shuffle with an injectable random source (for tests). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Picks `count` random questions (or all when count >= available) from the chosen lessons. */
export function pickQuestions(bank: NowTestQuestion[], lessonKeys: string[], count: number, random: () => number = Math.random): string[] {
  const pool = bank.filter((q) => lessonKeys.includes(q.lessonKey));
  return shuffle(pool, random).slice(0, Math.max(1, count)).map((q) => q.id);
}

export function isCorrect(q: NowTestQuestion, chosen: number[] | undefined): boolean {
  if (!chosen || chosen.length !== q.correctIndices.length) return false;
  return q.correctIndices.every((i) => chosen.includes(i));
}

export function gradeExam(attempt: ExamAttempt, bank: NowTestQuestion[]): ExamReport {
  const byId = new Map(bank.map((q) => [q.id, q]));
  const lessons = new Map<string, LessonResult>();
  const wrongIds: string[] = [];
  const unansweredIds: string[] = [];
  let correct = 0;
  let total = 0;
  for (const id of attempt.questionIds) {
    const q = byId.get(id);
    if (!q) continue; // question removed from the bank since the exam was taken
    total++;
    const lesson = lessons.get(q.lessonKey) ?? { lessonKey: q.lessonKey, lessonTitle: q.lessonTitle, correct: 0, total: 0 };
    lesson.total++;
    const chosen = attempt.answers[id];
    if (isCorrect(q, chosen)) {
      correct++;
      lesson.correct++;
    } else {
      wrongIds.push(id);
      if (!chosen?.length) unansweredIds.push(id);
    }
    lessons.set(q.lessonKey, lesson);
  }
  return {
    correct,
    total,
    percent: total ? Math.round((correct / total) * 100) : 0,
    byLesson: [...lessons.values()].sort((a, b) => a.lessonKey.localeCompare(b.lessonKey)),
    wrongIds,
    unansweredIds,
  };
}

/* ---------- browser storage (missing or blocked storage never breaks the exam) ---------- */

export function loadExams(): ExamAttempt[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Inserts or replaces the attempt (newest first) and returns the saved list. */
export function saveExam(attempt: ExamAttempt): ExamAttempt[] {
  const list = [attempt, ...loadExams().filter((e) => e.id !== attempt.id)].slice(0, MAX_SAVED);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the exam still works for this visit */
  }
  return list;
}

export function deleteExam(id: string): ExamAttempt[] {
  const list = loadExams().filter((e) => e.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function newExamId(): string {
  return `exam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
