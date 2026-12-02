import '../../../styles/onboarding.css';
import { TextAddForm } from './TextAddForm';

export interface AddSubjectFieldProps {
  onAdd: (name: string) => void;
  label?: string;
}

/** Eingabe für ein eigenes Fach. Leere Namen werden nicht übergeben. */
export function AddSubjectField({ onAdd, label = 'Fach ergänzen' }: AddSubjectFieldProps) {
  return <TextAddForm label={label} buttonLabel="Hinzufügen" onAdd={onAdd} maxLength={30} />;
}
