// Interessen als Chips (Vorschlaege + eigene), gemeinsam fuer Kennenlernreise und „Mein Profil“.

import { ChoiceChips } from './components';
import { CUSTOM_INTEREST, INTEREST_OPTIONS } from './logic';

const lower = (s: string) => s.trim().toLocaleLowerCase('de');

export function InterestChips({
  interests,
  onToggle,
  onAdd,
  onRemove,
}: {
  interests: readonly string[];
  onToggle: (label: string) => void;
  onAdd: (label: string) => void;
  onRemove: (label: string) => void;
}) {
  const chosen = new Set(interests.map(lower));
  const known = new Set(INTEREST_OPTIONS.map((o) => lower(o.label)));
  return (
    <ChoiceChips
      options={INTEREST_OPTIONS.map((o) => ({ id: o.id, label: o.label, symbol: o.emoji }))}
      selected={INTEREST_OPTIONS.filter((o) => chosen.has(lower(o.label))).map((o) => o.id)}
      onToggle={(id) => onToggle(INTEREST_OPTIONS.find((o) => o.id === id)?.label ?? id)}
      customItems={interests.filter((i) => !known.has(lower(i)))}
      onAddCustom={onAdd}
      onRemoveCustom={onRemove}
      addLabel={CUSTOM_INTEREST.label}
    />
  );
}

