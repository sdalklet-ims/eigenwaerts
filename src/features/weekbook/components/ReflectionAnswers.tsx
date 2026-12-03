import '../../../styles/weekbook.css';
import type { ReflectionAnswerView } from './types';

export interface ReflectionAnswersProps {
  answers: ReflectionAnswerView[];
  /** Text für unbeantwortete Fragen. Neutral, ohne Wertung. */
  unansweredText?: string;
}

/** Fragen und Antworten des Wochenrückblicks als Liste. Leere Liste wird nicht gezeigt. */
export function ReflectionAnswers({ answers, unansweredText = 'Nicht beantwortet' }: ReflectionAnswersProps) {
  if (answers.length === 0) return null;
  return (
    <dl className="wbk-answers">
      {answers.map((item) => (
        <div key={item.id} className="wbk-answers__pair">
          <dt className="wbk-answers__question">{item.question}</dt>
          <dd className={item.answer === null ? 'wbk-answers__answer wbk-answers__answer--open' : 'wbk-answers__answer'}>
            {item.answer ?? unansweredText}
          </dd>
        </div>
      ))}
    </dl>
  );
}
