/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  History,
  Play,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { QuarterId } from '../../game/types.ts';
import { getNowTestLessonFilters, getNowTestQuestions } from '../../data/nowTestYourselfData.ts';
import {
  ExamAttempt,
  deleteExam,
  gradeExam,
  isCorrect,
  loadExams,
  newExamId,
  pickQuestions,
  saveExam,
  shuffle,
} from '../../game/exams.ts';
import { sound } from '../../game/audio.ts';

/* Exam Builder: pick lessons → take a custom exam → report. Every attempt is saved in this browser. */

type View = { name: 'home' } | { name: 'take' | 'report'; examId: string };

const COUNTS = [10, 20, 30, 50];
const fmtDate = (t: number) =>
  new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shortLesson = (title: string) => title.replace(/^Unit \d+ · /, '').replace(/:.*$/, '');

const btn = 'min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-cyan-600 hover:bg-cyan-500 text-white`;
const btnSecondary = `${btn} bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100`;

interface ExamBuilderModalProps {
  quarterId: QuarterId;
  onClose: () => void;
}

export const ExamBuilderModal: React.FC<ExamBuilderModalProps> = ({ quarterId, onClose }) => {
  const bank = useMemo(() => getNowTestQuestions(quarterId), [quarterId]);
  const byId = useMemo(() => new Map(bank.map((q) => [q.id, q])), [bank]);
  const lessons = useMemo(
    () => getNowTestLessonFilters(quarterId).filter((f) => f.key !== 'all' && f.count > 0),
    [quarterId]
  );
  const [exams, setExams] = useState<ExamAttempt[]>(() => loadExams());
  const [view, setView] = useState<View>({ name: 'home' });
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    closeRef.current?.focus();
    // Capture phase so Escape closes this window instead of reaching the app's pause shortcut.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const quarterExams = exams.filter((e) => e.quarterId === quarterId);
  const exam = view.name === 'home' ? undefined : exams.find((e) => e.id === view.examId);

  const persist = (attempt: ExamAttempt) => setExams(saveExam(attempt));

  const startExam = (title: string, lessonKeys: string[], questionIds: string[], retryOf?: string) => {
    const attempt: ExamAttempt = { id: newExamId(), quarterId, title, lessonKeys, questionIds, answers: {}, createdAt: Date.now(), retryOf };
    persist(attempt);
    setView({ name: 'take', examId: attempt.id });
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/90 backdrop-blur-sm overflow-y-auto p-2 sm:p-6 flex items-start justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Exam builder"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col text-slate-100"
      >
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardList className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-cyan-300">Quarter {quarterId} · Exam Builder</p>
              <h2 className="text-lg font-extrabold text-white truncate">
                {view.name === 'home' ? 'Create an exam from chosen lessons' : exam?.title ?? 'Exam'}
              </h2>
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className={`${btnSecondary} min-w-[44px] px-2`} aria-label="Close exam builder">
            <X className="w-5 h-5" />
          </button>
        </header>

        {view.name === 'home' && (
          <ExamHome
            lessons={lessons}
            exams={quarterExams}
            bank={bank}
            onStart={(lessonKeys, count) => {
              const titles = lessons.filter((l) => lessonKeys.includes(l.key)).map((l) => shortLesson(l.title));
              startExam(`Exam · ${titles.join(', ')}`, lessonKeys, pickQuestions(bank, lessonKeys, count));
            }}
            onOpen={(e) => setView({ name: e.submittedAt ? 'report' : 'take', examId: e.id })}
            onDelete={(id) => setExams(deleteExam(id))}
          />
        )}

        {view.name === 'take' && exam && (
          <ExamTake
            exam={exam}
            byId={byId}
            onChange={persist}
            onSubmit={(answers) => {
              persist({ ...exam, answers, submittedAt: Date.now() });
              sound.playBadgeUnlock();
              setView({ name: 'report', examId: exam.id });
            }}
            onExit={() => setView({ name: 'home' })}
          />
        )}

        {view.name === 'report' && exam && (
          <ExamReportView
            exam={exam}
            bank={bank}
            byId={byId}
            onRetryWrong={(wrongIds) =>
              startExam(`Retry wrong · ${exam.title.replace(/^(Retry wrong · )+/, '')}`, exam.lessonKeys, shuffle(wrongIds), exam.id)
            }
            onHome={() => setView({ name: 'home' })}
          />
        )}

        {view.name !== 'home' && !exam && (
          <div className="p-6 text-center">
            <p className="text-rose-200 font-bold">This exam could not be found in this browser.</p>
            <button type="button" className={`${btnSecondary} mx-auto mt-4`} onClick={() => setView({ name: 'home' })}>
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Home: create + saved exams ---------------- */

const ExamHome: React.FC<{
  lessons: { key: string; title: string; count: number }[];
  exams: ExamAttempt[];
  bank: ReturnType<typeof getNowTestQuestions>;
  onStart: (lessonKeys: string[], count: number) => void;
  onOpen: (e: ExamAttempt) => void;
  onDelete: (id: string) => void;
}> = ({ lessons, exams, bank, onStart, onOpen, onDelete }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [count, setCount] = useState(20);
  const pool = lessons.filter((l) => selected.includes(l.key)).reduce((n, l) => n + l.count, 0);
  const finalCount = Math.min(count, pool);

  return (
    <div className="p-4 sm:p-5 flex flex-col gap-6">
      {lessons.length === 0 ? (
        <p className="text-slate-300">No questions are available for this quarter yet.</p>
      ) : (
        <section className="flex flex-col gap-4">
          <div>
            <h3 className="text-base font-extrabold text-white mb-2">1. Choose lessons</h3>
            <div className="grid sm:grid-cols-2 gap-2">
              {lessons.map((l) => {
                const on = selected.includes(l.key);
                return (
                  <label
                    key={l.key}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      on ? 'bg-cyan-950/70 border-cyan-400' : 'bg-slate-950/70 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="w-5 h-5 accent-cyan-500"
                      checked={on}
                      onChange={() => setSelected(on ? selected.filter((k) => k !== l.key) : [...selected, l.key])}
                    />
                    <span className="flex-1 text-sm font-bold">{l.title}</span>
                    <span className="text-xs font-mono text-slate-400">{l.count} Q</span>
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              className="mt-2 text-sm font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
              onClick={() => setSelected(selected.length === lessons.length ? [] : lessons.map((l) => l.key))}
            >
              {selected.length === lessons.length ? 'Clear all' : 'Select all lessons'}
            </button>
          </div>

          <div>
            <h3 className="text-base font-extrabold text-white mb-2">2. Number of questions</h3>
            <div className="flex flex-wrap gap-2">
              {[...COUNTS, Infinity].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCount(c)}
                  className={`${btn} min-w-[64px] border ${
                    count === c ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                  }`}
                  aria-pressed={count === c}
                >
                  {c === Infinity ? 'All' : c}
                </button>
              ))}
            </div>
            {selected.length > 0 && (
              <p className="text-sm text-slate-300 mt-2">
                The exam will have <b className="text-white">{finalCount}</b> random question{finalCount === 1 ? '' : 's'} from {pool} available.
              </p>
            )}
          </div>

          <button type="button" className={`${btnPrimary} self-start`} disabled={!selected.length} onClick={() => onStart(selected, count)}>
            <Play className="w-4 h-4 fill-current" /> Start exam
          </button>
        </section>
      )}

      <section className="border-t border-slate-800 pt-4">
        <h3 className="text-base font-extrabold text-white mb-2 flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-300" /> Saved exams on this browser
        </h3>
        {exams.length === 0 ? (
          <p className="text-sm text-slate-400">No exams yet. Your exams and reports will be saved here.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {exams.map((e) => {
              const r = e.submittedAt ? gradeExam(e, bank) : null;
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-700">
                  <div className="flex-1 min-w-[180px]">
                    <p className="text-sm font-bold text-white">{e.title}</p>
                    <p className="text-xs text-slate-400">
                      {fmtDate(e.submittedAt ?? e.createdAt)} · {e.questionIds.length} questions
                    </p>
                  </div>
                  {r ? (
                    <span className={`text-sm font-extrabold ${r.percent >= 50 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {r.correct}/{r.total} · {r.percent}%
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-amber-300">
                      In progress ({Object.keys(e.answers).length}/{e.questionIds.length})
                    </span>
                  )}
                  <button type="button" className={btnSecondary} onClick={() => onOpen(e)}>
                    {r ? 'View report' : 'Continue'}
                  </button>
                  <button
                    type="button"
                    className={`${btnSecondary} px-2`}
                    aria-label={`Delete ${e.title}`}
                    onClick={() => {
                      if (window.confirm('Delete this exam and its report from this browser?')) onDelete(e.id);
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-rose-300" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

/* ---------------- Take the exam ---------------- */

const ExamTake: React.FC<{
  exam: ExamAttempt;
  byId: Map<string, ReturnType<typeof getNowTestQuestions>[number]>;
  onChange: (e: ExamAttempt) => void;
  onSubmit: (answers: Record<string, number[]>) => void;
  onExit: () => void;
}> = ({ exam, byId, onChange, onSubmit, onExit }) => {
  const ids = exam.questionIds.filter((id) => byId.has(id));
  const firstOpen = ids.findIndex((id) => !exam.answers[id]?.length);
  const [index, setIndex] = useState(firstOpen < 0 ? 0 : firstOpen);
  const [confirming, setConfirming] = useState(false);
  const q = byId.get(ids[index])!;
  const chosen = exam.answers[q.id] ?? [];
  const answered = ids.filter((id) => exam.answers[id]?.length).length;

  const choose = (i: number) => {
    sound.playClick();
    const next = q.isMultiSelect ? (chosen.includes(i) ? chosen.filter((c) => c !== i) : [...chosen, i].sort()) : [i];
    onChange({ ...exam, answers: { ...exam.answers, [q.id]: next } }); // saved on every answer, so the exam can be resumed
    setConfirming(false);
  };

  return (
    <div className="p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-bold text-cyan-300">
          Question {index + 1} of {ids.length}
        </span>
        <span className="text-slate-300">
          Answered {answered}/{ids.length}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full bg-cyan-500 transition-all" style={{ width: `${(answered / ids.length) * 100}%` }} />
      </div>

      <section className="p-4 rounded-2xl bg-slate-950/80 border border-slate-700">
        <p className="text-xs font-bold text-emerald-300 mb-1">{q.lessonTitle}</p>
        <h3 className="text-base sm:text-lg font-extrabold text-white whitespace-pre-line">{q.questionText}</h3>
        {q.isMultiSelect && <p className="text-xs font-bold text-amber-300 mt-1">Select all that apply.</p>}
        {q.imageSrc && (
          <img src={q.imageSrc} alt={q.imageAlt ?? ''} className="mt-3 max-h-56 rounded-xl border border-slate-700 bg-white object-contain" />
        )}
        <div className="flex flex-col gap-2 mt-4" role={q.isMultiSelect ? 'group' : 'radiogroup'}>
          {q.options.map((opt, i) => {
            const on = chosen.includes(i);
            return (
              <button
                key={i}
                type="button"
                role={q.isMultiSelect ? 'checkbox' : 'radio'}
                aria-checked={on}
                onClick={() => choose(i)}
                className={`min-h-[48px] px-3 py-2 rounded-xl border-2 text-left text-sm sm:text-base flex items-center gap-3 cursor-pointer transition-colors ${
                  on ? 'bg-cyan-950 border-cyan-400 text-white' : 'bg-slate-900 border-slate-700 hover:border-slate-500 text-slate-100'
                }`}
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${on ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800'}`}>
                  {q.optionLetters[i]}
                </span>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-1.5" aria-label="Jump to question">
        {ids.map((id, i) => (
          <button
            key={id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Question ${i + 1}${exam.answers[id]?.length ? ', answered' : ''}`}
            className={`w-9 h-9 rounded-lg text-xs font-bold cursor-pointer border ${
              i === index
                ? 'border-amber-400 bg-amber-500 text-slate-950'
                : exam.answers[id]?.length
                ? 'border-cyan-600 bg-cyan-900/70 text-cyan-100'
                : 'border-slate-700 bg-slate-800 text-slate-300'
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
        <button type="button" className={btnSecondary} disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <ArrowLeft className="w-4 h-4" /> Previous
        </button>
        <button type="button" className={btnSecondary} disabled={index === ids.length - 1} onClick={() => setIndex(index + 1)}>
          Next <ArrowRight className="w-4 h-4" />
        </button>
        <span className="flex-1" />
        <button type="button" className={btnSecondary} onClick={onExit}>
          Save &amp; exit
        </button>
        <button
          type="button"
          className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}
          onClick={() => (answered < ids.length && !confirming ? setConfirming(true) : onSubmit(exam.answers))}
        >
          <CheckCircle2 className="w-4 h-4" /> {confirming ? 'Submit anyway' : 'Submit exam'}
        </button>
      </div>
      {confirming && (
        <p className="text-sm font-bold text-amber-300" role="alert">
          {ids.length - answered} question{ids.length - answered === 1 ? ' is' : 's are'} not answered and will count as wrong. Press “Submit anyway” to finish.
        </p>
      )}
    </div>
  );
};

/* ---------------- Report ---------------- */

const ExamReportView: React.FC<{
  exam: ExamAttempt;
  bank: ReturnType<typeof getNowTestQuestions>;
  byId: Map<string, ReturnType<typeof getNowTestQuestions>[number]>;
  onRetryWrong: (wrongIds: string[]) => void;
  onHome: () => void;
}> = ({ exam, bank, byId, onRetryWrong, onHome }) => {
  const r = gradeExam(exam, bank);
  const [onlyWrong, setOnlyWrong] = useState(r.wrongIds.length > 0);
  const shown = exam.questionIds.filter((id) => byId.has(id) && (!onlyWrong || r.wrongIds.includes(id)));
  const answerText = (q: (typeof bank)[number], idx: number[] | undefined) =>
    idx?.length ? idx.map((i) => `${q.optionLetters[i]}. ${q.options[i]}`).join(' · ') : 'Not answered';

  return (
    <div className="p-4 sm:p-5 flex flex-col gap-5">
      <section className="grid sm:grid-cols-[auto_1fr] gap-4 items-center p-4 rounded-2xl bg-slate-950/80 border border-slate-700">
        <div className={`w-28 h-28 rounded-full border-8 flex flex-col items-center justify-center mx-auto ${r.percent >= 50 ? 'border-emerald-500' : 'border-rose-500'}`}>
          <span className="text-3xl font-extrabold text-white">{r.percent}%</span>
          <span className="text-xs text-slate-300">
            {r.correct}/{r.total}
          </span>
        </div>
        <div>
          <p className="text-sm text-slate-300">
            Submitted {exam.submittedAt ? fmtDate(exam.submittedAt) : '—'}
            {exam.retryOf ? ' · retry of wrong answers' : ''}
          </p>
          <p className="text-base text-white mt-1">
            <b className="text-emerald-300">{r.correct} correct</b> · <b className="text-rose-300">{r.wrongIds.length - r.unansweredIds.length} wrong</b>
            {r.unansweredIds.length > 0 && <> · <b className="text-amber-300">{r.unansweredIds.length} not answered</b></>}
          </p>
          <table className="w-full mt-3 text-sm">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="font-bold py-1">Lesson</th>
                <th className="font-bold py-1 w-20">Score</th>
                <th className="py-1 w-1/3" aria-label="Bar" />
              </tr>
            </thead>
            <tbody>
              {r.byLesson.map((l) => {
                const p = Math.round((l.correct / l.total) * 100);
                return (
                  <tr key={l.lessonKey} className="border-t border-slate-800">
                    <td className="py-1.5 pr-2">{l.lessonTitle.replace(/^Unit \d+ · /, '')}</td>
                    <td className="py-1.5 font-mono">
                      {l.correct}/{l.total}
                    </td>
                    <td className="py-1.5">
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full ${p >= 50 ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${p}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${btn} bg-amber-500 hover:bg-amber-400 text-slate-950`} disabled={!r.wrongIds.length} onClick={() => onRetryWrong(r.wrongIds)}>
          <RotateCcw className="w-4 h-4" /> Retry wrong questions ({r.wrongIds.length})
        </button>
        <button type="button" className={btnSecondary} onClick={onHome}>
          New exam / saved exams
        </button>
        <label className="ml-auto flex items-center gap-2 text-sm font-bold text-slate-200 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={onlyWrong} onChange={() => setOnlyWrong(!onlyWrong)} />
          Show only wrong answers
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="text-emerald-300 font-bold">All answers are correct. Excellent work!</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {shown.map((id) => {
            const q = byId.get(id)!;
            const ok = isCorrect(q, exam.answers[id]);
            return (
              <li key={id} className={`p-4 rounded-2xl border ${ok ? 'bg-emerald-950/30 border-emerald-700/60' : 'bg-rose-950/30 border-rose-700/60'}`}>
                <div className="flex items-start gap-2">
                  {ok ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-400">
                      Q{exam.questionIds.indexOf(id) + 1} · {q.lessonTitle.replace(/^Unit \d+ · /, '')}
                    </p>
                    <p className="font-bold text-white whitespace-pre-line">{q.questionText}</p>
                    {q.imageSrc && <img src={q.imageSrc} alt={q.imageAlt ?? ''} className="mt-2 max-h-40 rounded-lg border border-slate-700 bg-white" />}
                    <p className="text-sm mt-2">
                      <span className="text-slate-400">Your answer: </span>
                      <span className={ok ? 'text-emerald-300' : 'text-rose-300'}>{answerText(q, exam.answers[id])}</span>
                    </p>
                    {!ok && (
                      <p className="text-sm">
                        <span className="text-slate-400">Correct answer: </span>
                        <span className="text-emerald-300">{answerText(q, q.correctIndices)}</span>
                      </p>
                    )}
                    <p className="text-sm text-slate-300 mt-1">{q.explanation}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
