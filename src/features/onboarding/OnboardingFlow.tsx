// Kennenlernreise beim ersten Start (Produktkonzept §8): Begruessung → fuenf Schritte → Fertig.
// Jeder Schritt ist ueberspringbar, „Alles überspringen“ geht immer (auch ohne Namen).
// Der Entwurf wird laufend gespeichert; Neuladen setzt am selben Schritt fort.
// Die Antworten steuern nichts – sie werden nur gespeichert und sind unter „Ich“ aenderbar.

import { useEffect, useRef, useState } from 'react';
import '../../styles/onboarding.css';
import '../../styles/profile.css';
import type { OnboardingDraft, OnboardingStepId } from '../../types';
import { BACKUP_HINT_SHORT, greeting, nameOrNull, ratingToSmiley } from '../profile/logic';
import { applyAccentColor } from '../profile/state/accent';
import { BackupSheet } from '../profile/ui/BackupSheet';
import { usePhotoPicker } from '../profile/ui/usePhotoPicker';
import {
  AddSubjectField,
  AvatarPicker,
  ChoiceChips,
  ColorSwatches,
  DoneCard,
  NameField,
  NumberChoice,
  PASTEL_COLOR_OPTIONS,
  SmileyScale,
  StepShell,
  SubjectRatingRow,
  WelcomeCard,
  isAvatarId,
  type SmileyValue,
} from './components';
import {
  AGE_OPTIONS,
  CUSTOM_SUBJECT,
  DESIGN_TEXTS,
  FINISH_TEXTS,
  GRADE_OPTIONS,
  INTRO_FIELDS,
  LEARNING_STEP_QUESTIONS,
  ONBOARDING_STEPS,
  SUBJECT_RATING,
  SUBJECT_SUGGESTIONS,
  stepProgress,
  type OnboardingAction,
} from './logic';
import { InterestChips } from './InterestChips';
import { useOnboarding } from './useOnboarding';

type Dispatch = (action: OnboardingAction) => void;


/** Gespeichertes Rating (1–5) → Smiley-Wert der Auswahl (1/3/5). */
export function smileyValue(rating: unknown): SmileyValue | null {
  return (ratingToSmiley(rating)?.value as SmileyValue | undefined) ?? null;
}

const SUBJECT_LABELS = SUBJECT_RATING.options.map((o) => o.label) as [string, string, string];

function Notice({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="onb-notice" role="status" data-notice="">
      <span aria-hidden="true">💬</span> {text}
    </p>
  );
}

function OptionalHint({ shown, text, onClear }: { shown: boolean; text: string; onClear: () => void }) {
  return (
    <div className="onb-optional">
      <p className="onb-hint">{text}</p>
      {shown && (
        <button type="button" className="onb-btn onb-btn--text" onClick={onClear}>
          Doch nicht sagen
        </button>
      )}
    </div>
  );
}

function IntroStep({ d, dispatch }: { d: OnboardingDraft; dispatch: Dispatch }) {
  const ageMin = AGE_OPTIONS[0] ?? 6;
  const ageMax = AGE_OPTIONS[AGE_OPTIONS.length - 1] ?? 11;
  const gradeMin = GRADE_OPTIONS[0] ?? 1;
  const gradeMax = GRADE_OPTIONS[GRADE_OPTIONS.length - 1] ?? 4;
  return (
    <>
      <NameField
        value={d.firstName}
        onChange={(value) => dispatch({ type: 'vorname', value })}
        label={INTRO_FIELDS.firstName.label}
        hint={INTRO_FIELDS.firstName.hint}
      />
      <div className="onb-group">
        <NumberChoice min={ageMin} max={ageMax} value={d.age} label={INTRO_FIELDS.age.label} suffix="Jahre" onChange={(value) => dispatch({ type: 'alter', value })} />
        <OptionalHint shown={d.age !== null} text={INTRO_FIELDS.age.hint} onClear={() => dispatch({ type: 'alter', value: null })} />
      </div>
      <div className="onb-group">
        <NumberChoice
          min={gradeMin}
          max={gradeMax}
          value={d.grade}
          label={INTRO_FIELDS.grade.label}
          suffix="Klasse"
          onChange={(value) => dispatch({ type: 'klasse', value })}
        />
        <OptionalHint shown={d.grade !== null} text={INTRO_FIELDS.grade.hint} onClear={() => dispatch({ type: 'klasse', value: null })} />
      </div>
    </>
  );
}

function SubjectsStep({ d, dispatch }: { d: OnboardingDraft; dispatch: Dispatch }) {
  const keys = new Set(d.subjects.map((c) => c.key));
  return (
    <>
      <ChoiceChips
        options={SUBJECT_SUGGESTIONS.map((s) => ({ id: s.key, label: s.name, symbol: s.emoji }))}
        selected={SUBJECT_SUGGESTIONS.filter((s) => keys.has(s.key)).map((s) => s.key)}
        onToggle={(key) => dispatch({ type: 'fach-umschalten', key })}
      />
      <AddSubjectField label={CUSTOM_SUBJECT.label} onAdd={(name) => dispatch({ type: 'fach-hinzufuegen', name })} />
      {d.subjects.length > 0 && (
        <div className="onb-subject-list">
          <h3 className="onb-subhead">{SUBJECT_RATING.question}</h3>
          {d.subjects.map((c) => (
            <SubjectRatingRow
              key={c.key}
              name={c.name}
              rating={smileyValue(c.rating)}
              onRating={(value) => dispatch({ type: 'fach-bewerten', key: c.key, value })}
              colorToken={c.color}
              onColor={(color) => dispatch({ type: 'fach-farbe', key: c.key, color })}
              labels={SUBJECT_LABELS}
              {...(c.custom ? { onRemove: () => dispatch({ type: 'fach-entfernen', key: c.key }) } : {})}
            />
          ))}
        </div>
      )}
    </>
  );
}

function LearningStep({ d, dispatch }: { d: OnboardingDraft; dispatch: Dispatch }) {
  return (
    <div className="onb-questions">
      {LEARNING_STEP_QUESTIONS.map((q) => (
        <section key={q.dimension} className="onb-question" data-question={q.dimension}>
          <h3 className="onb-subhead">{q.question}</h3>
          <SmileyScale
            name={`lernen-${q.dimension}`}
            value={smileyValue(d.learning.find((a) => a.dimension === q.dimension)?.value)}
            onChange={(value) => dispatch({ type: 'lernfrage', dimension: q.dimension, value })}
            labels={q.options.map((o) => o.label) as [string, string, string]}
            groupLabel={q.question}
          />
        </section>
      ))}
    </div>
  );
}

function DesignStep({ d, dispatch }: { d: OnboardingDraft; dispatch: Dispatch }) {
  const photo = usePhotoPicker((dataUrl) => dispatch({ type: 'profilbild', dataUrl }));
  return (
    <>
      <section className="onb-group">
        <h3 className="onb-subhead">{DESIGN_TEXTS.color}</h3>
        <ColorSwatches
          options={PASTEL_COLOR_OPTIONS}
          value={d.accentColor}
          onChange={(color) => dispatch({ type: 'lieblingsfarbe', color })}
          groupLabel={DESIGN_TEXTS.color}
        />
      </section>
      <section className="onb-group" data-avatar-picker="">
        <h3 className="onb-subhead">{DESIGN_TEXTS.avatar}</h3>
        <AvatarPicker
          avatarId={isAvatarId(d.avatar) ? d.avatar : null}
          imageSrc={d.avatarImage}
          name={d.firstName}
          onSelect={(avatar) => {
            dispatch({ type: 'avatar', avatar });
            if (d.avatarImage) dispatch({ type: 'profilbild', dataUrl: null });
          }}
          onPickPhoto={photo.open}
          onRemovePhoto={() => dispatch({ type: 'profilbild', dataUrl: null })}
        />
        {photo.input}
        {photo.busy && <p className="onb-hint" role="status">Einen Moment, das Bild wird kleiner gemacht …</p>}
        <Notice text={photo.error} />
      </section>
      {d.subjects.length > 0 && (
        <section className="onb-group">
          <h3 className="onb-subhead">{DESIGN_TEXTS.subjectColors}</h3>
          <ul className="onb-color-rows">
            {d.subjects.map((c) => (
              <li key={c.key} className="onb-color-row">
                <span className="onb-color-row__name">{c.name}</span>
                <ColorSwatches
                  compact
                  options={PASTEL_COLOR_OPTIONS}
                  value={c.color}
                  onChange={(color) => dispatch({ type: 'fach-farbe', key: c.key, color })}
                  groupLabel={`Farbe für ${c.name}`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function StepContent({ stepId, d, dispatch }: { stepId: OnboardingStepId; d: OnboardingDraft; dispatch: Dispatch }) {
  switch (stepId) {
    case 'kennenlernen':
      return <IntroStep d={d} dispatch={dispatch} />;
    case 'interessen':
      return (
        <InterestChips
          interests={d.interests}
          onToggle={(label) => dispatch({ type: 'interesse-umschalten', label })}
          onAdd={(label) => dispatch({ type: 'interesse-hinzufuegen', label })}
          onRemove={(label) => dispatch({ type: 'interesse-entfernen', label })}
        />
      );
    case 'faecher':
      return <SubjectsStep d={d} dispatch={dispatch} />;
    case 'lernen':
      return <LearningStep d={d} dispatch={dispatch} />;
    case 'gestaltung':
      return <DesignStep d={d} dispatch={dispatch} />;
  }
}

export function OnboardingFlow({ onDone }: { onDone: () => void }) {
  const { state, session } = useOnboarding();
  const rootRef = useRef<HTMLDivElement>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const d = state.onb.draft;
  const dispatch: Dispatch = (action) => session.dispatch(action);
  const phase = state.showWelcome ? 'welcome' : d.readyToComplete ? 'done' : d.stepId;

  // Lieblingsfarbe sofort als Akzent zeigen (Vorschau, gespeichert wird mit dem Entwurf).
  useEffect(() => {
    if (state.status !== 'loading') applyAccentColor(d.accentColor);
  }, [d.accentColor, state.status]);

  // Neuer Schritt: nach oben scrollen.
  useEffect(() => {
    rootRef.current?.closest('.app__main')?.scrollTo({ top: 0 });
  }, [phase]);

  if (state.status === 'loading') {
    return (
      <p className="app__note" role="status">
        Einen Moment …
      </p>
    );
  }

  const step = ONBOARDING_STEPS.find((s) => s.id === d.stepId) ?? ONBOARDING_STEPS[0]!;
  const progress = stepProgress(d);
  const isLast = progress.current === progress.total;
  const name = nameOrNull(d.firstName);

  const finish = async () => {
    if (await session.complete()) onDone();
  };

  return (
    <div className="onb-flow" ref={rootRef} data-onboarding="" data-phase={phase} data-save-state={state.saveState}>
      <header className="onb-flow__bar">
        <span className="onb-flow__brand">eigenwärts.</span>
        {phase === 'welcome' && (
          <button type="button" className="onb-btn onb-btn--text" data-action="restore-backup" onClick={() => setRestoreOpen(true)}>
            <span aria-hidden="true">📂</span> Ich habe eine Sicherung
          </button>
        )}
        {phase !== 'done' && (
          <button type="button" className="onb-btn onb-btn--text" data-action="skip-all" onClick={() => session.skipAll()}>
            {FINISH_TEXTS.skipAll}
          </button>
        )}
      </header>
      {state.message && (
        <p className="onb-notice onb-notice--warn" role="alert">
          {state.message}
        </p>
      )}

      {phase === 'welcome' ? (
        <WelcomeCard onStart={() => session.begin()} />
      ) : phase === 'done' ? (
        <div className="onb-flow__done">
          <DoneCard name={name} text={FINISH_TEXTS.body} buttonLabel={FINISH_TEXTS.button} onFinish={() => void finish()} />
          <p className="onb-backup-hint">
            <span aria-hidden="true">💾</span> {BACKUP_HINT_SHORT}
          </p>
          <button type="button" className="onb-btn onb-btn--quiet" data-action="back" onClick={() => dispatch({ type: 'zurueck' })}>
            Zurück
          </button>
        </div>
      ) : (
        <>
          {state.resumed && (
            <p className="onb-resumed" role="status">
              {greeting(name, 'zurueck')} Hier geht es weiter.
            </p>
          )}
          <StepShell
            title={step.title}
            subtitle={step.intro}
            step={progress.current}
            total={progress.total}
            {...(progress.current > 1 ? { onBack: () => dispatch({ type: 'zurueck' }) } : {})}
            onNext={() => dispatch({ type: 'weiter' })}
            onSkip={() => dispatch({ type: 'ueberspringen' })}
            skipLabel={step.skipLabel}
            nextLabel={isLast ? 'Fertig' : 'Weiter'}
          >
            <StepContent stepId={d.stepId} d={d} dispatch={dispatch} />
            <Notice text={state.onb.notice} />
          </StepShell>
        </>
      )}
      {restoreOpen && <BackupSheet restoreOnly onClose={() => setRestoreOpen(false)} />}
    </div>
  );
}
