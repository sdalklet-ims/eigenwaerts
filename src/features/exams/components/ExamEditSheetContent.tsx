import { useId } from 'react';
import '../../../styles/exams.css';
import '../../../styles/onboarding.css';
import { TextAddForm } from '../../onboarding/components/TextAddForm';
import { OnbCheck } from '../../onboarding/components/OnbCheck';
import type { ExamEditValues } from './types';

export interface ExamEditSheetContentProps {
  values: ExamEditValues;
  onChange: (next: ExamEditValues) => void;
  /**
   * Importierte Arbeit aus dem Wochenplan: Das Kind ergänzt nur. Datum, Titel und Fach bleiben
   * gesperrt, Themen aus dem Plan bleiben, eigene Themen lassen sich ergänzen und wieder
   * entfernen (siehe planTopics), Uhrzeit ist frei ergänzbar.
   */
  imported?: boolean;
  /**
   * Phase 8: Themen aus dem Wochenplan (nur bei importierten Arbeiten). Diese bleiben fest;
   * selbst ergänzte Themen lassen sich wieder entfernen.
   */
  planTopics?: readonly string[];
}

/**
 * Formularinhalt zum Ergänzen oder Ändern einer Klassenarbeit (ohne Dialog-Hülle).
 * Der Dialog liefert der Aufrufer; Speichern und Abbrechen auch.
 */
export function ExamEditSheetContent({ values, onChange, imported = false, planTopics = [] }: ExamEditSheetContentProps) {
  const planKeys = new Set(planTopics.map((t) => t.trim().toLocaleLowerCase('de')));
  const removable = (topic: string) => !imported || !planKeys.has(topic.trim().toLocaleLowerCase('de'));
  const dateId = useId();
  const timeId = useId();
  const unknownId = useId();
  const titleId = useId();
  const subjectId = useId();
  const topicsId = useId();

  const timeUnknown = values.time === null;
  const timeValue = values.time ?? '';

  function addTopic(text: string) {
    if (values.topics.includes(text)) return;
    onChange({ ...values, topics: [...values.topics, text] });
  }

  function removeTopic(text: string) {
    onChange({ ...values, topics: values.topics.filter((topic) => topic !== text) });
  }

  return (
    <div className="exam-edit">
      {imported ? (
        <p className="exam-edit__note">
          <span aria-hidden="true">📘 </span>
          Du ergänzt nur. Die Angaben aus dem Wochenplan bleiben unverändert.
        </p>
      ) : null}

      <div className="exam-field">
        <label htmlFor={dateId} className="exam-field__label">Datum</label>
        <input
          id={dateId}
          className="onb-input"
          type="date"
          value={values.date}
          disabled={imported}
          onChange={(event) => onChange({ ...values, date: event.target.value })}
        />
      </div>

      <div className="exam-field">
        <label htmlFor={timeId} className="exam-field__label">Uhrzeit</label>
        <input
          id={timeId}
          className="onb-input"
          type="time"
          value={timeValue}
          disabled={timeUnknown}
          onChange={(event) => onChange({ ...values, time: event.target.value })}
        />
        <label htmlFor={unknownId} className="exam-edit__check">
          <input
            id={unknownId}
            type="checkbox"
            className="exam-edit__checkbox"
            checked={timeUnknown}
            onChange={(event) => onChange({ ...values, time: event.target.checked ? null : '' })}
          />
          <span>Uhrzeit noch nicht bekannt</span>
        </label>
      </div>

      <div className="exam-field">
        <label htmlFor={titleId} className="exam-field__label">Titel</label>
        <input
          id={titleId}
          className="onb-input"
          type="text"
          value={values.title}
          maxLength={40}
          disabled={imported}
          autoComplete="off"
          onChange={(event) => onChange({ ...values, title: event.target.value })}
        />
      </div>

      <div className="exam-field">
        <label htmlFor={subjectId} className="exam-field__label">Fach</label>
        <input
          id={subjectId}
          className="onb-input"
          type="text"
          value={values.subject}
          maxLength={40}
          disabled={imported}
          autoComplete="off"
          onChange={(event) => onChange({ ...values, subject: event.target.value })}
        />
      </div>

      <div className="exam-field" role="group" aria-labelledby={topicsId}>
        <span id={topicsId} className="exam-field__label">Themen</span>
        {values.topics.length > 0 ? (
          <ul className="exam-edit__topics">
            {values.topics.map((topic) => (
              <li key={topic} className="onb-chip onb-chip--custom exam-edit__topic">
                <OnbCheck size={22} />
                <span className="onb-chip__text">{topic}</span>
                {!removable(topic) ? null : (
                  <button
                    type="button"
                    className="onb-chip__remove"
                    aria-label={`„${topic}“ entfernen`}
                    onClick={() => removeTopic(topic)}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="exam-field__hint">Noch keine Themen eingetragen.</p>
        )}
        <TextAddForm label="Thema hinzufügen" buttonLabel="Hinzufügen" onAdd={addTopic} />
      </div>
    </div>
  );
}
