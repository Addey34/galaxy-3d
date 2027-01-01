/**
 * LES MORCEAUX RAPPORTÉS SUR TERRE (lot 49) : les phrases d'un monde d'après `config/returnedSampleIndex.json`. Écrites une seule fois,
 * parce que la fiche (`ui/samplesBlock`) et la page publiée (`seo/bodyLandingPage`) doivent dire la même chose.
 */
export interface ReturnedSample {
  readonly id: string;
  readonly mission: string;
  readonly world: string;
  /** Le nom du lieu dans `config/landingSites.json`, quand il y est. */
  readonly site?: string;
  /** Jour du retour sur Terre (UTC). */
  readonly returned: string;
  readonly amount: {
    /** `grams` : pesé ; `under` : moins de tant de grammes ; `grains`, `pieces` : plus de tant. */
    readonly kind: 'grams' | 'under' | 'grains' | 'pieces';
    readonly value: number;
  };
  readonly how: string;
  readonly kept: string;
  readonly sources: readonly string[];
}

type Text = (key: string, vars?: Record<string, string>) => string;
type Format = (value: number, digits: number) => string;

export const samplesOf = (
  samples: readonly ReturnedSample[],
  world: string
): ReturnedSample[] => samples.filter((sample) => sample.world === world);

export function sampleAmount(
  { amount: { kind, value } }: ReturnedSample,
  text: Text,
  format: Format
): string {
  if (kind === 'grams')
    return value >= 1000
      ? `${format(value / 1000, 3)} kg`
      : `${format(value, 1)} g`;
  return text(`samples.${kind}`, { count: format(value, 0) });
}

const grams = (samples: readonly ReturnedSample[]): number =>
  samples.reduce(
    (sum, { amount }) => sum + (amount.kind === 'grams' ? amount.value : 0),
    0
  );

/** « Six équipages ont rapporté 382 kg, cinq robots 4 kg » : un monde où des humains ET des robots sont allés. */
export function sampleTotals(
  samples: readonly ReturnedSample[],
  text: Text,
  format: Format
): string | null {
  const crewed = samples.filter(({ how }) => how === 'astronauts');
  const robots = samples.filter(({ how }) => how !== 'astronauts');
  if (crewed.length === 0 || robots.length === 0) return null;
  return text('samples.totals', {
    crews: String(crewed.length),
    crewKg: format(grams(crewed) / 1000, 0),
    robots: String(robots.length),
    robotKg: format(grams(robots) / 1000, 0),
  });
}

/** La part de la plus grosse récolte du monde, de 0 à 1 : à l'échelle, sans minimum. `null` s'il n'y a rien à comparer. */
export function sampleShare(
  sample: ReturnedSample,
  samples: readonly ReturnedSample[]
): number | null {
  if (samples.length < 2 || sample.amount.kind !== 'grams') return null;
  return (
    sample.amount.value / Math.max(...samples.map((s) => grams([s])), 1e-9)
  );
}

/** Où ils sont gardés : une phrase par endroit, avec les missions qu'elle concerne quand il y en a plusieurs. */
export function sampleHomes(
  samples: readonly ReturnedSample[],
  text: Text
): string[] {
  const homes = [...new Set(samples.map(({ kept }) => kept))];
  return homes.map((kept) => {
    const sentence = text(`samples.kept.${kept}`);
    if (homes.length === 1) return sentence;
    const missions = samples.filter((s) => s.kept === kept);
    return `${missions.map((s) => s.mission).join(', ')}. ${sentence}`;
  });
}
