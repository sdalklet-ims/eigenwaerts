import type { ReactNode } from 'react';
import '../../../styles/onboarding.css';

export const AVATAR_IDS = ['fuchs', 'katze', 'eule', 'baer', 'hase', 'pinguin', 'igel', 'delfin'] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

export const AVATAR_LABELS: Record<AvatarId, string> = {
  fuchs: 'Fuchs',
  katze: 'Katze',
  eule: 'Eule',
  baer: 'Bär',
  hase: 'Hase',
  pinguin: 'Pinguin',
  igel: 'Igel',
  delfin: 'Delfin',
};

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && (AVATAR_IDS as readonly string[]).includes(value);
}

// Feste Farben für die Illustrationen (Tusche und Pastell aus tokens.css).
const INK = '#343D38';
const PAPER = '#F8F6F0';
const SAGE = '#D5E2CA';
const SKY = '#CFDFEE';
const BUTTER = '#F2E3B6';
const BLOSSOM = '#EAD1D7';
const LILAC = '#DED5EB';
const APRICOT = '#EED5C0';

function Dot({ x, y, r = 2.8, fill = INK }: { x: number; y: number; r?: number; fill?: string }) {
  return <circle cx={x} cy={y} r={r} fill={fill} stroke="none" />;
}

/** Igel-Stacheln: kurze Striche vom Rücken nach außen. */
function hedgehogSpikes(): string {
  const parts: string[] = [];
  for (let deg = 200; deg <= 340; deg += 20) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const x1 = 48 + 28 * cos;
    const y1 = 66 + 28 * sin;
    const x2 = 48 + 38 * cos;
    const y2 = 66 + 38 * sin;
    parts.push(`M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`);
  }
  return parts.join(' ');
}

const HEDGEHOG_SPIKES = hedgehogSpikes();

interface ArtDef {
  bg: string;
  body: ReactNode;
}

const ART: Record<AvatarId, ArtDef> = {
  fuchs: {
    bg: SAGE,
    body: (
      <>
        <path d="M22 44 L18 18 L42 36 Z" fill={APRICOT} />
        <path d="M74 44 L78 18 L54 36 Z" fill={APRICOT} />
        <path d="M26 38 L24 26 L35 34 Z" fill={PAPER} strokeWidth={1.6} />
        <path d="M70 38 L72 26 L61 34 Z" fill={PAPER} strokeWidth={1.6} />
        <path d="M24 40 Q48 34 72 40 Q80 60 66 74 Q56 82 48 82 Q40 82 30 74 Q16 60 24 40 Z" fill={APRICOT} />
        <path d="M36 66 Q48 56 60 66 Q56 80 48 81 Q40 80 36 66 Z" fill={PAPER} />
        <Dot x={39} y={55} />
        <Dot x={57} y={55} />
        <ellipse cx={48} cy={68} rx={3.4} ry={2.6} fill={INK} stroke="none" />
      </>
    ),
  },
  katze: {
    bg: BUTTER,
    body: (
      <>
        <path d="M24 46 L26 20 L44 34 Z" fill={PAPER} />
        <path d="M72 46 L70 20 L52 34 Z" fill={PAPER} />
        <ellipse cx={48} cy={56} rx={28} ry={24} fill={PAPER} />
        <Dot x={38} y={54} />
        <Dot x={58} y={54} />
        <Dot x={32} y={66} r={3.5} fill={BLOSSOM} />
        <Dot x={64} y={66} r={3.5} fill={BLOSSOM} />
        <path d="M45 62 L51 62 L48 65 Z" fill={BLOSSOM} strokeWidth={1.6} />
        <path d="M48 65 Q46 70 42 69 M48 65 Q50 70 54 69" strokeWidth={1.8} />
        <path d="M28 62 L12 59 M28 67 L12 69 M68 62 L84 59 M68 67 L84 69" strokeWidth={1.5} />
      </>
    ),
  },
  eule: {
    bg: LILAC,
    body: (
      <>
        <path
          d="M26 40 Q24 26 36 26 L48 32 L60 26 Q72 26 70 40 Q78 58 70 72 Q62 84 48 84 Q34 84 26 72 Q18 58 26 40 Z"
          fill={BUTTER}
        />
        <circle cx={38} cy={50} r={10} fill={PAPER} />
        <circle cx={58} cy={50} r={10} fill={PAPER} />
        <Dot x={38} y={51} r={4.5} />
        <Dot x={58} y={51} r={4.5} />
        <Dot x={40} y={49} r={1.4} fill={PAPER} />
        <Dot x={60} y={49} r={1.4} fill={PAPER} />
        <path d="M44 60 L52 60 L48 68 Z" fill={APRICOT} strokeWidth={1.8} />
        <path d="M36 76 Q42 72 48 76 Q54 72 60 76" strokeWidth={1.8} />
        <path d="M26 56 Q22 66 28 74 M70 56 Q74 66 68 74" strokeWidth={1.8} />
      </>
    ),
  },
  baer: {
    bg: PAPER,
    body: (
      <>
        <circle cx={26} cy={30} r={10} fill={APRICOT} />
        <circle cx={70} cy={30} r={10} fill={APRICOT} />
        <circle cx={26} cy={31} r={4} fill={BLOSSOM} stroke="none" />
        <circle cx={70} cy={31} r={4} fill={BLOSSOM} stroke="none" />
        <circle cx={48} cy={54} r={28} fill={APRICOT} />
        <ellipse cx={48} cy={66} rx={12} ry={9} fill={PAPER} />
        <Dot x={38} y={50} />
        <Dot x={58} y={50} />
        <ellipse cx={48} cy={62} rx={4} ry={3} fill={INK} stroke="none" />
        <path d="M48 65 V69 M44 70 Q48 73 52 70" strokeWidth={1.8} />
      </>
    ),
  },
  hase: {
    bg: BLOSSOM,
    body: (
      <>
        <ellipse cx={38} cy={24} rx={8} ry={19} fill={PAPER} transform="rotate(-8 38 24)" />
        <ellipse cx={58} cy={24} rx={8} ry={19} fill={PAPER} transform="rotate(8 58 24)" />
        <ellipse cx={38} cy={25} rx={3.5} ry={12} fill={APRICOT} stroke="none" />
        <ellipse cx={58} cy={25} rx={3.5} ry={12} fill={APRICOT} stroke="none" />
        <ellipse cx={48} cy={62} rx={24} ry={20} fill={PAPER} />
        <Dot x={39} y={58} />
        <Dot x={57} y={58} />
        <Dot x={32} y={66} r={3.5} fill={APRICOT} />
        <Dot x={64} y={66} r={3.5} fill={APRICOT} />
        <path d="M45 66 L51 66 L48 69 Z" fill={APRICOT} strokeWidth={1.6} />
        <path d="M48 69 Q45 73 42 71 M48 69 Q51 73 54 71" strokeWidth={1.8} />
      </>
    ),
  },
  pinguin: {
    bg: APRICOT,
    body: (
      <>
        <ellipse cx={48} cy={54} rx={26} ry={30} fill={INK} />
        <ellipse cx={48} cy={62} rx={16} ry={20} fill={PAPER} stroke="none" />
        <circle cx={40} cy={44} r={4.5} fill={PAPER} stroke="none" />
        <circle cx={56} cy={44} r={4.5} fill={PAPER} stroke="none" />
        <Dot x={41} y={45} r={2.2} />
        <Dot x={57} y={45} r={2.2} />
        <Dot x={34} y={56} r={3} fill={BLOSSOM} />
        <Dot x={62} y={56} r={3} fill={BLOSSOM} />
        <path d="M44 52 L52 52 L48 60 Z" fill={BUTTER} strokeWidth={1.8} />
        <path d="M22 50 Q14 62 24 76 Q28 66 26 50 Z M74 50 Q82 62 72 76 Q68 66 70 50 Z" fill={INK} />
        <ellipse cx={40} cy={86} rx={6} ry={3} fill={BUTTER} />
        <ellipse cx={56} cy={86} rx={6} ry={3} fill={BUTTER} />
      </>
    ),
  },
  igel: {
    bg: SAGE,
    body: (
      <>
        <path d="M16 66 Q16 36 48 36 Q80 36 80 66 Z" fill={BUTTER} />
        <path d={HEDGEHOG_SPIKES} strokeWidth={2} />
        <ellipse cx={30} cy={66} rx={14} ry={11} fill={PAPER} />
        <Dot x={34} y={62} r={2.6} />
        <Dot x={19} y={66} r={3.4} />
      </>
    ),
  },
  delfin: {
    bg: SKY,
    body: (
      <>
        <path d="M40 42 Q44 28 54 30 Q50 38 52 44 Z" fill={PAPER} />
        <path d="M20 60 L6 50 L10 60 L6 70 Z" fill={PAPER} />
        <path d="M16 60 Q32 34 60 36 Q72 37 76 44 L88 48 Q80 54 66 58 Q48 72 30 68 Q20 66 16 60 Z" fill={PAPER} />
        <Dot x={64} y={46} r={2.6} />
        <path d="M76 52 Q70 56 62 56" strokeWidth={1.8} />
        <path d="M16 80 Q24 76 32 80 T48 80 T64 80 T80 80" strokeWidth={2} />
      </>
    ),
  },
};

export interface AvatarArtProps {
  id: AvatarId;
  className?: string;
}

/** Handgezeichneter Avatar als SVG (viewBox 0 0 96 96). Rein dekorativ; der Name steht im Umfeld. */
export function AvatarArt({ id, className }: AvatarArtProps) {
  const def = ART[id];
  return (
    <svg className={className} viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <circle cx={48} cy={48} r={47} fill={def.bg} stroke="none" />
      <g fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {def.body}
      </g>
    </svg>
  );
}
