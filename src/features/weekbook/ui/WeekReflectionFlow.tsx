// Freiwillige Wochenreflexion (Produktkonzept §18): drei Smiley-Fragen und „Was möchtest du
// nächste Woche anders machen?“. Eine Frage nach der anderen im WeekReflectionShell.
// Jede Antwort wird sofort gespeichert, die eigene Idee beim Weiterblättern. „Überspringen“
// speichert nichts (auch keinen halb getippten Text). Nichts wird erzwungen, nichts geplant.

import { useRef, useState } from 'react';
import type { WeekId, WeeklyNextWeekOption, WeeklyReflection } from '../../../types';
import { useDatabase } from '../../../hooks/DatabaseProvider';
import { MultiChoiceList, SmileyChoice, WeekReflectionShell, type MultiChoiceValue, type SmileyValue } from '../components';
import {
  NEXT_WEEK_OPTION_LABELS,
  REVIEW_UI_TEXTS,
  WEEKLY_REFLECTION_ORDER,
  WEEKLY_REFLECTION_QUESTIONS,
  WEEKLY_REFLECTION_TEXTS,
  effectiveWeeklySatisfaction,
  normalizeWeeklyReflection,
  type WeeklyQuestionId,
  type WeeklyReflectionPatch,
} from '../logic';
import { saveWeeklyReflection } from '../services';
import {
  applyNextWeekChange,
  nextWeekChoiceOptions,
  nextWeekChoiceValue,
  ratingToSmileyValue,
  smileyChoiceOptions,
  smileyValueToRating,
} from '../state/view';

const Q = WEEKLY_REFLECTION_QUESTIONS;

interface Answers {
  satisfaction: SmileyValue | null;
  freeTime: SmileyValue | null;
  splitting: SmileyValue | null;
  options: WeeklyNextWeekOption[];
  own: string | null;
  ownOpen: boolean;
}

function answersOf(raw: WeeklyReflection | null): Answers {
  const r = raw ? normalizeWeeklyReflection(raw) : null;
  const own = r ? (r.nextWeekOwn ?? null) : null;
  return {
    satisfaction: r ? ratingToSmileyValue(effectiveWeeklySatisfaction(r)) : null,
    freeTime: ratingToSmileyValue(r?.freeTime),
    splitting: ratingToSmileyValue(r?.splitting),
    options: [...(r?.nextWeekOptions ?? [])],
    own,
    ownOpen: own !== null,
  };
}

export interface WeekReflectionFlowProps {
  weekId: WeekId;
  reflection: WeeklyReflection | null;
  /** Mit welcher Frage beginnen. */
  startAt?: number;
  /** Nach jeder gespeicherten Antwort. */
  onSaved: (reflection: WeeklyReflection) => void;
  /** Fertig (alle Fragen durch) oder „Später weitermachen“. */
  onClose: (result: { finished: boolean }) => void;
}

export function WeekReflectionFlow({ weekId, reflection, startAt = 0, onSaved, onClose }: WeekReflectionFlowProps) {
  const db = useDatabase();
  const order: readonly WeeklyQuestionId[] = WEEKLY_REFLECTION_ORDER;
  const total = order.length;
  const [step, setStep] = useState(Math.min(Math.max(0, startAt), total - 1));
  const [answers, setAnswers] = useState<Answers>(() => answersOf(reflection));
  const [message, setMessage] = useState<string | null>(null);
  /** Zuletzt gespeicherte eigene Idee (Überspringen stellt sie wieder her). */
  const savedOwn = useRef<string | null>(answersOf(reflection).own);
  const ownDirty = useRef(false);
  const id = order[step] ?? 'satisfaction';

  const save = async (patch: WeeklyReflectionPatch) => {
    const r = await saveWeeklyReflection(db, weekId, patch);
    if (!r.ok) {
      setMessage(r.message);
      return;
    }
    setMessage(null);
    if (r.reflection) onSaved(r.reflection);
  };

  const flushOwn = async () => {
    if (!ownDirty.current) return;
    ownDirty.current = false;
    const own = answers.ownOpen ? answers.own : null;
    savedOwn.current = (own ?? '').trim() === '' ? null : own;
    await save({ nextWeekOwn: own });
  };

  const go = (to: number) => {
    if (to >= total) onClose({ finished: true });
    else setStep(Math.max(0, to));
  };

  const next = async () => {
    await flushOwn();
    go(step + 1);
  };

  const back = async () => {
    await flushOwn();
    go(step - 1);
  };

  const skip = () => {
    if (ownDirty.current) {
      ownDirty.current = false;
      const own = savedOwn.current;
      setAnswers((a) => ({ ...a, own, ownOpen: own !== null }));
    }
    go(step + 1);
  };

  const later = async () => {
    await flushOwn();
    onClose({ finished: false });
  };

  const smiley = (field: 'satisfaction' | 'freeTime' | 'splitting') => {
    const q = Q[field];
    return (
      <SmileyChoice
        question={q.text}
        options={smileyChoiceOptions(q.options)}
        value={answers[field]}
        onChange={(v) => {
          setAnswers((a) => ({ ...a, [field]: v }));
          void save({ [field]: smileyValueToRating(v) });
        }}
      />
    );
  };

  const onChoice = (value: MultiChoiceValue) => {
    const change = applyNextWeekChange(answers.options, savedOwn.current, value);
    setAnswers((a) => ({ ...a, options: change.options, own: change.own, ownOpen: change.ownOpen }));
    const patch: WeeklyReflectionPatch = {};
    if (change.optionsChanged) patch.nextWeekOptions = change.options;
    const ownClosed = !change.ownOpen && answers.ownOpen;
    if (ownClosed) {
      // Abgewählt bzw. „Das weiß ich noch nicht“: eine gespeicherte eigene Idee wird entfernt.
      ownDirty.current = false;
      if (savedOwn.current !== null) patch.nextWeekOwn = null;
      savedOwn.current = null;
    } else if (change.ownOpen && change.own !== answers.own) {
      ownDirty.current = true;
    }
    if (Object.keys(patch).length > 0) void save(patch);
  };

  const question = () => {
    switch (id) {
      case 'satisfaction':
      case 'freeTime':
      case 'splitting':
        return smiley(id);
      case 'nextWeek':
        return (
          <MultiChoiceList
            question={Q.nextWeek.text}
            hint={Q.nextWeek.hint}
            options={nextWeekChoiceOptions()}
            value={nextWeekChoiceValue(answers.options, answers.own, answers.ownOpen)}
            onChange={onChoice}
            otherLabel={REVIEW_UI_TEXTS.otherLabel}
            otherPlaceholder={Q.nextWeek.otherPlaceholder}
            unknownLabel={NEXT_WEEK_OPTION_LABELS['weiss-nicht']}
          />
        );
    }
  };

  return (
    <div className="wbk-flow" data-weekly-reflection={weekId} data-reflection-step={id}>
      <WeekReflectionShell
        step={step + 1}
        total={total}
        title={WEEKLY_REFLECTION_TEXTS.manual}
        note={REVIEW_UI_TEXTS.note}
        isLast={step === total - 1}
        onSkip={skip}
        onBack={() => void back()}
        onNext={() => void next()}
        labels={{ back: REVIEW_UI_TEXTS.back, skip: WEEKLY_REFLECTION_TEXTS.skip, next: WEEKLY_REFLECTION_TEXTS.next, finish: REVIEW_UI_TEXTS.finish }}
      >
        {question()}
      </WeekReflectionShell>
      {message && (
        <p className="wbk-flow__message" role="status">
          {message}
        </p>
      )}
      <button type="button" className="wbk-btn wbk-btn--quiet wbk-flow__later" data-action="reflect-later" onClick={() => void later()}>
        {WEEKLY_REFLECTION_TEXTS.later}
      </button>
    </div>
  );
}
