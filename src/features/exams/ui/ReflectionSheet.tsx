// Rueckblick auf eine Klassenarbeit (Produktkonzept §14): ab dem Tag der Arbeit, unabhaengig
// vom Stand der Lernpakete. Fragen in EXAM_REFLECTION_ORDER, jede ueberspringbar (EIN
// Ueberspringen-Knopf je Schritt: der der ReflectionShell). Jede Antwort wird sofort
// gespeichert (Zwischenstaende), Abbrechen verliert nichts. Keine Noten, kein Ergebnisfeld.
// Ein abgeschlossener Rueckblick laesst sich spaeter ansehen (nur die eigenen Antworten).

import { useRef, useState } from 'react';
import '../../../styles/planner.css';
import '../../../styles/exams.css';
import type { Exam, ExamHelpedOption, ExamNextTimeOption, ExamReflection, Rating, ThreeStepAnswer } from '../../../types';
import { Sheet } from '../../calendar/ui/Sheet';
import { ratingToSmiley } from '../../profile/logic/rating';
import type { SmileyValue } from '../../onboarding/components/SmileyScale';
import { MultiChoiceQuestion, SingleChoiceQuestion, SmileyQuestion, ThreeLevelQuestion } from '../components/ReflectionQuestions';
import { ReflectionShell } from '../components/ReflectionShell';
import {
  EXAM_REFLECTION_DONE,
  EXAM_REFLECTION_INTRO,
  EXAM_REFLECTION_NOTE,
  EXAM_REFLECTION_ORDER,
  EXAM_REFLECTION_QUESTIONS,
  hasAnyAnswer,
  type ExamReflectionPatch,
  type ExamReflectionQuestionId,
} from '../logic';
import type { ExamActions } from '../state/actions';

/** Antworten, wie sie die Fragen-Bausteine brauchen. */
export interface ReflectionAnswers {
  feltPrepared: SmileyValue | null;
  practicedCameUp: ThreeStepAnswer | null;
  planHelped: ThreeStepAnswer | null;
  feltDuring: SmileyValue | null;
  helpedOptions: ExamHelpedOption[];
  helpedOtherText: string;
  nextTimeChoice: ExamNextTimeOption | null;
}

const smiley = (v: Rating | null | undefined): SmileyValue | null => (ratingToSmiley(v)?.value as SmileyValue | undefined) ?? null;

export function answersOf(r: ExamReflection | undefined): ReflectionAnswers {
  return {
    feltPrepared: smiley(r?.feltPrepared),
    practicedCameUp: r?.practicedCameUp ?? null,
    planHelped: r?.planHelped ?? null,
    feltDuring: smiley(r?.feltDuring),
    helpedOptions: [...(r?.helpedOptions ?? [])],
    helpedOtherText: r?.helpedOtherText ?? '',
    nextTimeChoice: r?.nextTimeChoice ?? null,
  };
}

/** ThreeLevelQuestion zeigt drei Stufen von niedrig nach hoch. */
const LEVEL_ORDER: readonly ThreeStepAnswer[] = ['nein', 'teilweise', 'ja'];

const Q = EXAM_REFLECTION_QUESTIONS;

function smileyLabels(id: 'feltPrepared' | 'feltDuring'): [string, string, string] {
  const o = Q[id].options;
  return [o[0]?.label ?? '', o[1]?.label ?? '', o[2]?.label ?? ''];
}

function levelLabels(id: 'practicedCameUp' | 'planHelped'): [string, string, string] {
  const label = (a: ThreeStepAnswer) => Q[id].options.find((o) => o.id === a)?.label ?? a;
  return [label('nein'), label('teilweise'), label('ja')];
}

/** Text einer gespeicherten Antwort fuer die Ansicht (null = nicht beantwortet). */
export function answerText(id: ExamReflectionQuestionId, a: ReflectionAnswers): string | null {
  switch (id) {
    case 'feltPrepared':
    case 'feltDuring': {
      const v = a[id];
      const opt = Q[id].options.find((o) => o.value === v);
      return opt ? `${opt.emoji} ${opt.label}` : null;
    }
    case 'practicedCameUp':
    case 'planHelped': {
      const v = a[id];
      return v ? (Q[id].options.find((o) => o.id === v)?.label ?? null) : null;
    }
    case 'helpedOptions': {
      if (a.helpedOptions.length === 0) return null;
      return a.helpedOptions
        .map((h) => {
          const label = Q.helpedOptions.options.find((o) => o.id === h)?.label ?? h;
          return h === 'anderes' && a.helpedOtherText.trim() ? `${label}: „${a.helpedOtherText.trim()}“` : label;
        })
        .join(', ');
    }
    case 'nextTimeChoice':
      return a.nextTimeChoice ? (Q.nextTimeChoice.options.find((o) => o.id === a.nextTimeChoice)?.label ?? null) : null;
  }
}

export interface ReflectionSheetProps {
  exam: Exam;
  reflection: ExamReflection | undefined;
  actions: ExamActions;
  /** 'view': nur ansehen (wenn schon ein Rueckblick existiert). */
  startIn: 'ask' | 'view';
  onDone: (message: string | null) => void;
  onClose: () => void;
}

export function ReflectionSheet({ exam, reflection, actions, startIn, onDone, onClose }: ReflectionSheetProps) {
  const [mode, setMode] = useState<'ask' | 'view' | 'done'>(startIn);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<ReflectionAnswers>(() => answersOf(reflection));
  const [message, setMessage] = useState<string | null>(null);
  const savedAny = useRef(reflection ? hasAnyAnswer(reflection) : false);
  const otherDirty = useRef(false);
  const total = EXAM_REFLECTION_ORDER.length;
  const id = EXAM_REFLECTION_ORDER[step] ?? 'feltPrepared';

  const save = async (patch: ExamReflectionPatch) => {
    const r = await actions.saveReflection(exam.id, patch);
    if (!r.ok) setMessage(r.message);
    else if (r.reflection && hasAnyAnswer(r.reflection)) savedAny.current = true;
  };

  const flushOther = async () => {
    if (!otherDirty.current) return;
    otherDirty.current = false;
    await save({ helpedOptions: answers.helpedOptions, helpedOtherText: answers.helpedOtherText });
  };

  const answer = <K extends keyof ReflectionAnswers>(key: K, value: ReflectionAnswers[K], patch: ExamReflectionPatch) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    void save(patch);
  };

  const next = async () => {
    await flushOther();
    if (step >= total - 1) setMode('done');
    else setStep(step + 1);
  };

  const close = async () => {
    await flushOther();
    onDone(mode === 'ask' && savedAny.current ? 'Deine Antworten sind gespeichert.' : null);
    onClose();
  };

  const question = () => {
    switch (id) {
      case 'feltPrepared':
      case 'feltDuring':
        return (
          <SmileyQuestion
            question={Q[id].text}
            labels={smileyLabels(id)}
            value={answers[id]}
            onChange={(v) => answer(id, v, { [id]: v as Rating })}
          />
        );
      case 'practicedCameUp':
      case 'planHelped': {
        const current = answers[id];
        const index = current ? (LEVEL_ORDER.indexOf(current) as 0 | 1 | 2) : null;
        return (
          <ThreeLevelQuestion
            question={Q[id].text}
            levels={levelLabels(id)}
            value={index}
            onChange={(level) => {
              const v = LEVEL_ORDER[level] ?? 'teilweise';
              answer(id, v, { [id]: v });
            }}
          />
        );
      }
      case 'helpedOptions': {
        const base = Q.helpedOptions.options.filter((o) => o.id !== 'anderes');
        const toggle = (opt: ExamHelpedOption) => {
          const list = answers.helpedOptions.includes(opt) ? answers.helpedOptions.filter((x) => x !== opt) : [...answers.helpedOptions, opt];
          answer('helpedOptions', list, { helpedOptions: list, ...(list.includes('anderes') ? { helpedOtherText: answers.helpedOtherText } : {}) });
        };
        return (
          <MultiChoiceQuestion
            question={Q.helpedOptions.text}
            options={base.map((o) => ({ id: o.id, label: o.label }))}
            selected={answers.helpedOptions}
            onToggle={(x) => toggle(x as ExamHelpedOption)}
            other={{
              label: Q.helpedOptions.options.find((o) => o.id === 'anderes')?.label ?? 'Etwas anderes',
              selected: answers.helpedOptions.includes('anderes'),
              text: answers.helpedOtherText,
              onToggle: () => toggle('anderes'),
              onTextChange: (text) => {
                otherDirty.current = true;
                setAnswers((a) => ({ ...a, helpedOtherText: text }));
              },
            }}
          />
        );
      }
      case 'nextTimeChoice':
        return (
          <SingleChoiceQuestion
            question={Q.nextTimeChoice.text}
            options={Q.nextTimeChoice.options.map((o) => ({ id: o.id, label: o.label }))}
            value={answers.nextTimeChoice}
            onChange={(v) => answer('nextTimeChoice', v as ExamNextTimeOption, { nextTimeChoice: v as ExamNextTimeOption })}
          />
        );
    }
  };

  return (
    <Sheet name="exam-reflection" onClose={() => void close()} title="📖 Zurückschauen">
      {mode === 'ask' && (
        <>
          {step === 0 && (
            <p className="sheet__intro" data-reflection-intro="">
              {EXAM_REFLECTION_INTRO} {EXAM_REFLECTION_NOTE}
            </p>
          )}
          <div data-reflection-step={id}>
            <ReflectionShell
              examTitle={exam.title}
              step={step + 1}
              total={total}
              onSkip={() => void next()}
              onBack={() => {
                void flushOther();
                setStep(Math.max(0, step - 1));
              }}
              onNext={() => void next()}
              isLast={step === total - 1}
            >
              {question()}
            </ReflectionShell>
          </div>
        </>
      )}

      {mode === 'done' && (
        <div className="exam-reflect-done" data-reflection-done="">
          <p className="exam-reflect-done__text">
            {savedAny.current ? EXAM_REFLECTION_DONE : 'Du hast diesmal alles übersprungen. Das ist in Ordnung.'}
          </p>
          <p className="exam-reflect__note">Hier gibt es keine Noten.</p>
        </div>
      )}

      {mode === 'view' && (
        <div className="exam-reflect-view" data-reflection-view="">
          <p className="sheet__intro">Deine Antworten zu „{exam.title}“. Hier gibt es keine Noten.</p>
          <dl className="exam-answers">
            {EXAM_REFLECTION_ORDER.map((q) => {
              const text = answerText(q, answers);
              return (
                <div key={q} className="exam-answers__row" data-answer={q}>
                  <dt>{Q[q].text}</dt>
                  <dd className={text ? undefined : 'exam-answers__none'}>{text ?? 'Nicht beantwortet'}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}

      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>

      <div className="sheet__actions">
        {mode === 'view' && (
          <button
            type="button"
            className="btn"
            data-action="edit-reflection"
            onClick={() => {
              setStep(0);
              setMode('ask');
            }}
          >
            ✏️ Antworten ändern
          </button>
        )}
        <button type="button" className={mode === 'ask' ? 'btn' : 'btn btn--primary'} data-action="close-reflection" onClick={() => void close()}>
          {mode === 'ask' ? 'Später weitermachen' : '✓ Fertig'}
        </button>
      </div>
    </Sheet>
  );
}
