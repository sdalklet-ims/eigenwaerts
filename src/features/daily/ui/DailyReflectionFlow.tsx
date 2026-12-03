// Kurze Tagesreflexion (Produktkonzept §17) im Tab „Heute“: eine Frage nach der anderen im
// DailyReflectionShell. Jede Antwort wird sofort gespeichert (Abbrechen verliert nichts),
// „Überspringen“ speichert nichts. Antworten steuern nichts – kein Plan aendert sich.
// Arbeitszeit: Zahl oder „Weiß ich nicht“ (dann wird keine Zahl gespeichert).

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';
import '../../../styles/daily.css';
import type {
  DailyDifficulty,
  DailyHelpNeeded,
  DailyHelpedOption,
  DailyLocation,
  DailyPlanWorked,
  DailyReflection,
  DailyTomorrowOption,
  Rating,
} from '../../../types';
import { MultiChoiceQuestion, SingleChoiceQuestion, SmileyQuestion } from '../../exams/components/ReflectionQuestions';
import type { SmileyValue } from '../../onboarding/components/SmileyScale';
import { ratingToSmiley } from '../../profile/logic/rating';
import { DailyReflectionShell, WorkMinutesInput, type WorkMinutesValue } from '../components';
import {
  DAILY_REFLECTION_QUESTIONS,
  DAILY_REFLECTION_TEXTS,
  MAX_WORKED_MINUTES,
  OTHER_TEXT_MAX,
  effectiveSatisfaction,
  normalizeDailyReflection,
  type DailyQuestionId,
  type DailyReflectionPatch,
} from '../logic';

const Q = DAILY_REFLECTION_QUESTIONS;

interface Answers {
  satisfaction: SmileyValue | null;
  difficulty: DailyDifficulty | null;
  planWorked: DailyPlanWorked | null;
  helpNeeded: DailyHelpNeeded | null;
  helpedOptions: DailyHelpedOption[];
  helpedOtherText: string;
  location: DailyLocation | null;
  workedMinutes: WorkMinutesValue;
  tomorrowDifferent: DailyTomorrowOption | null;
  tomorrowOtherText: string;
}

function answersOf(raw: DailyReflection | null): Answers {
  const r = raw ? normalizeDailyReflection(raw) : null;
  return {
    satisfaction: (ratingToSmiley(r ? effectiveSatisfaction(r) : null)?.value as SmileyValue | undefined) ?? null,
    difficulty: r?.difficulty ?? null,
    planWorked: r?.planWorked ?? null,
    helpNeeded: r?.helpNeeded ?? null,
    helpedOptions: [...(r?.helpedOptions ?? [])],
    helpedOtherText: r?.helpedOtherText ?? '',
    location: r?.location ?? null,
    workedMinutes: r?.workedMinutes ?? null,
    tomorrowDifferent: r?.tomorrowDifferent ?? null,
    tomorrowOtherText: r?.tomorrowOtherText ?? '',
  };
}

export type SaveResult = { ok: true; reflection: DailyReflection | null } | { ok: false; message: string };

export interface DailyReflectionFlowProps {
  /** Fragen dieses Tages in Reihenfolge (Lernort nur gelegentlich). */
  questions: readonly DailyQuestionId[];
  reflection: DailyReflection | null;
  /** Mit welcher Frage beginnen (Bearbeiten: 0). */
  startAt?: number;
  onSave: (patch: DailyReflectionPatch) => Promise<SaveResult>;
  /** Fertig oder „Später weitermachen“. savedAny: mindestens eine Antwort liegt gespeichert vor. */
  onClose: (result: { finished: boolean; savedAny: boolean }) => void;
}

const single = <T extends string>(options: readonly { id: T; label: string }[]) => options.map((o) => ({ id: o.id, label: o.label }));

export function DailyReflectionFlow({ questions, reflection, startAt = 0, onSave, onClose }: DailyReflectionFlowProps) {
  const [step, setStep] = useState(Math.min(Math.max(0, startAt), Math.max(0, questions.length - 1)));
  const [answers, setAnswers] = useState<Answers>(() => answersOf(reflection));
  const [message, setMessage] = useState<string | null>(null);
  const savedAny = useRef(reflection !== null);
  const dirtyText = useRef<Set<'helpedOtherText' | 'tomorrowOtherText'>>(new Set());
  const total = questions.length;
  const id = questions[step] ?? 'satisfaction';
  const rootRef = useRef<HTMLDivElement>(null);

  // Beim Öffnen (z. B. „Rückblick ergänzen“ weiter unten) die Reflexion in den Blick holen.
  useEffect(() => {
    rootRef.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  const save = async (patch: DailyReflectionPatch) => {
    const r = await onSave(patch);
    if (!r.ok) setMessage(r.message);
    else {
      setMessage(null);
      if (r.reflection) savedAny.current = true;
    }
  };

  const answer = <K extends keyof Answers>(key: K, value: Answers[K], patch: DailyReflectionPatch) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    void save(patch);
  };

  /** Freitexte werden beim Weiterblättern gespeichert (nicht bei jedem Buchstaben). */
  const flushText = async () => {
    const dirty = [...dirtyText.current];
    dirtyText.current.clear();
    if (dirty.length === 0) return;
    const patch: DailyReflectionPatch = {};
    if (dirty.includes('helpedOtherText')) patch.helpedOtherText = answers.helpedOtherText;
    if (dirty.includes('tomorrowOtherText')) patch.tomorrowOtherText = answers.tomorrowOtherText;
    await save(patch);
  };

  const next = async () => {
    await flushText();
    if (step >= total - 1) onClose({ finished: true, savedAny: savedAny.current });
    else setStep(step + 1);
  };

  /** Überspringen: weiter, ohne etwas zu speichern (auch keinen halb getippten Text). */
  const skip = () => {
    dirtyText.current.clear();
    if (step >= total - 1) onClose({ finished: true, savedAny: savedAny.current });
    else setStep(step + 1);
  };

  const later = async () => {
    await flushText();
    onClose({ finished: false, savedAny: savedAny.current });
  };

  const otherField = (key: 'tomorrowOtherText', placeholder: string) => (
    <div className="exam-field">
      <label className="exam-field__label" htmlFor={`daily-${key}`}>
        {placeholder}
      </label>
      <input
        id={`daily-${key}`}
        className="onb-input"
        type="text"
        value={answers[key]}
        maxLength={OTHER_TEXT_MAX}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          dirtyText.current.add(key);
          const text = e.target.value;
          setAnswers((a) => ({ ...a, [key]: text }));
        }}
      />
    </div>
  );

  const question = () => {
    switch (id) {
      case 'satisfaction': {
        const o = Q.satisfaction.options;
        return (
          <SmileyQuestion
            question={Q.satisfaction.text}
            labels={[o[0]?.label ?? '', o[1]?.label ?? '', o[2]?.label ?? '']}
            value={answers.satisfaction}
            onChange={(v) => answer('satisfaction', v, { satisfaction: v as Rating })}
          />
        );
      }
      case 'difficulty':
        return (
          <SingleChoiceQuestion
            question={Q.difficulty.text}
            options={single(Q.difficulty.options)}
            value={answers.difficulty}
            onChange={(v) => answer('difficulty', v as DailyDifficulty, { difficulty: v as DailyDifficulty })}
          />
        );
      case 'planWorked':
        return (
          <SingleChoiceQuestion
            question={Q.planWorked.text}
            options={single(Q.planWorked.options)}
            value={answers.planWorked}
            onChange={(v) => answer('planWorked', v as DailyPlanWorked, { planWorked: v as DailyPlanWorked })}
          />
        );
      case 'helpNeeded':
        return (
          <>
            <SingleChoiceQuestion
              question={Q.helpNeeded.text}
              options={single(Q.helpNeeded.options)}
              value={answers.helpNeeded}
              onChange={(v) => answer('helpNeeded', v as DailyHelpNeeded, { helpNeeded: v as DailyHelpNeeded })}
            />
            <p className="exam-q__hint">{Q.helpNeeded.hint}</p>
          </>
        );
      case 'helpedOptions': {
        const base = Q.helpedOptions.options.filter((o) => o.id !== 'etwas-anderes');
        const toggle = (opt: DailyHelpedOption) => {
          const list = answers.helpedOptions.includes(opt) ? answers.helpedOptions.filter((x) => x !== opt) : [...answers.helpedOptions, opt];
          dirtyText.current.delete('helpedOtherText');
          answer('helpedOptions', list, {
            helpedOptions: list,
            ...(list.includes('etwas-anderes') ? { helpedOtherText: answers.helpedOtherText } : {}),
          });
        };
        return (
          <MultiChoiceQuestion
            question={Q.helpedOptions.text}
            options={single(base)}
            selected={answers.helpedOptions}
            onToggle={(x) => toggle(x as DailyHelpedOption)}
            other={{
              label: Q.helpedOptions.options.find((o) => o.id === 'etwas-anderes')?.label ?? 'Etwas anderes',
              selected: answers.helpedOptions.includes('etwas-anderes'),
              text: answers.helpedOtherText,
              onToggle: () => toggle('etwas-anderes'),
              onTextChange: (text) => {
                dirtyText.current.add('helpedOtherText');
                setAnswers((a) => ({ ...a, helpedOtherText: text }));
              },
            }}
          />
        );
      }
      case 'location':
        return (
          <SingleChoiceQuestion
            question={Q.location.text}
            options={single(Q.location.options)}
            value={answers.location}
            onChange={(v) => answer('location', v as DailyLocation, { location: v as DailyLocation })}
          />
        );
      case 'workedMinutes':
        return (
          <WorkMinutesInput
            question={Q.workedMinutes.text}
            hint={Q.workedMinutes.hint}
            value={answers.workedMinutes}
            onChange={(v) => {
              // „Weiß ich nicht“ und ein leeres Feld speichern keine Zahl (eine fruehere Zahl wird entfernt).
              const minutes = typeof v === 'number' ? Math.min(MAX_WORKED_MINUTES, v) : null;
              answer('workedMinutes', typeof v === 'number' ? minutes : v, { workedMinutes: minutes });
            }}
          />
        );
      case 'tomorrowDifferent':
        return (
          <>
            <SingleChoiceQuestion
              question={Q.tomorrowDifferent.text}
              options={single(Q.tomorrowDifferent.options)}
              value={answers.tomorrowDifferent}
              onChange={(v) => {
                dirtyText.current.delete('tomorrowOtherText');
                answer('tomorrowDifferent', v as DailyTomorrowOption, {
                  tomorrowDifferent: v as DailyTomorrowOption,
                  ...(v === 'etwas-anderes' ? { tomorrowOtherText: answers.tomorrowOtherText } : {}),
                });
              }}
            />
            {answers.tomorrowDifferent === 'etwas-anderes' ? otherField('tomorrowOtherText', Q.tomorrowDifferent.otherPlaceholder) : null}
          </>
        );
    }
  };

  return (
    <div ref={rootRef} className="daily-reflect-flow" data-daily-reflection="" data-reflection-step={id}>
      {step === 0 ? <p className="daily-reflect-flow__intro">{DAILY_REFLECTION_TEXTS.intro}</p> : null}
      <DailyReflectionShell
        step={step + 1}
        total={total}
        onSkip={skip}
        onBack={() => {
          void flushText();
          setStep(Math.max(0, step - 1));
        }}
        onNext={() => void next()}
        isLast={step === total - 1}
      >
        {question()}
      </DailyReflectionShell>
      <p className={`sheet__message${message ? ' sheet__message--shown' : ''}`} role="status" aria-live="polite">
        {message ? <>💬 {message}</> : null}
      </p>
      <div className="daily-reflect-flow__later">
        <button type="button" className="onb-btn onb-btn--quiet" data-action="reflection-later" onClick={() => void later()}>
          {DAILY_REFLECTION_TEXTS.later}
        </button>
      </div>
    </div>
  );
}
