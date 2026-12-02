import '../../../styles/homework.css';
import { EmptyState } from '../../homework/components/StatusNotices';
import { EXAMS_EMPTY_TEXT } from './labels';

/** Leerer Zustand für „Arbeiten“ ohne Druck. */
export function ExamsEmptyState() {
  return <EmptyState text={EXAMS_EMPTY_TEXT} />;
}
