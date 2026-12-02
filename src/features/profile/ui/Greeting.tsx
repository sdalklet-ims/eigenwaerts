// Kleine Begruessung mit Avatar fuer die Kopfzeilen („Hallo, Mia! Das ist deine Woche.“).
// Ohne Namen freundlich ohne Platzhalter („Hallo! …“).

import '../../../styles/profile.css';
import { AvatarView } from '../../onboarding/components';
import { greeting, nameOrNull, type GreetingContext } from '../logic';
import { useProfile } from '../useProfile';

export function Greeting({ kontext, size = 36 }: { kontext: GreetingContext; size?: number }) {
  const { state } = useProfile();
  const p = state.profile;
  const name = nameOrNull(p?.firstName);
  return (
    <p className="greeting" data-greeting="">
      <AvatarView avatarId={p?.avatar ?? null} imageSrc={p?.avatarImage ?? null} size={size} name={name ?? undefined} initial={name ?? undefined} />
      <span className="greeting__text">{greeting(name, kontext)}</span>
    </p>
  );
}
