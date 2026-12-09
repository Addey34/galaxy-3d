/**
 * LE PARCOURS GUIDÉ DE L'ESPACE PROFOND (GAL-UNIVERSE-EXPANSION-001) : direction, angle, distance, longueur.
 * Module PUR (ni DOM ni Three.js).
 *
 * Même règle de rigueur que la visite du voisinage (`core/stellarVisit`) : AUCUN nombre n'est écrit dans un
 * texte. Les phrases portent des emplacements (`{distance}`, `{extent}`...) que ce module remplit depuis le
 * registre des distances et le catalogue du ciel profond, et une étape désigne ses objets par leur
 * DÉSIGNATION, jamais par un rang. Une affirmation de comparaison (« paraît plus grand mais est plus proche »)
 * est une CONDITION de l'étape, confrontée aux données par un test : si une régénération la rendait fausse, le
 * test échouerait au lieu de laisser le texte la dire.
 *
 * Quatre natures d'information, que le parcours distingue (et que la vue nomme) :
 *   - CATALOGUÉ : la direction et l'angle apparent (OpenNGC) ;
 *   - MESURÉ : la distance et son incertitude, avec la nature de la mesure (article cité) ;
 *   - CALCULÉ : la longueur que sous-tend l'angle à cette distance (2 d tan(θ/2)) ;
 *   - ILLUSTRATIF : les points, cercles et traits de la scène.
 */
import {
  distanceUncertainty,
  lightYears,
  readableDistance,
  type LevelId,
  type ObjectDistance,
  type PlacedObject,
} from './deepSpace';
import { deepSkyLabel } from './deepsky';

export interface DeepVisitStep {
  id: string;
  level: LevelId;
  /** La désignation de l'objet montré (sélectionné). */
  focus: string;
  /** Un second objet à comparer : ses valeurs remplissent les emplacements `…2`. */
  compare?: string;
  /** Ce que le texte SUPPOSE des données : un test le confronte au registre. */
  requires?: 'apparentLargerButNearer';
}

export const DEEP_VISIT: readonly DeepVisitStep[] = [
  { id: 'direction', level: 'near', focus: 'NGC 1976' },
  { id: 'distance', level: 'near', focus: 'NGC 1976' },
  { id: 'length', level: 'near', focus: 'NGC 1976' },
  { id: 'clusters', level: 'galaxy', focus: 'NGC 5139', compare: 'NGC 6205' },
  {
    id: 'galaxies',
    level: 'group',
    focus: 'NGC 292',
    compare: 'NGC 224',
    requires: 'apparentLargerButNearer',
  },
  { id: 'recap', level: 'group', focus: 'NGC 224' },
];

export const DEEP_VISIT_ID = 'direction-to-length';

export interface Formatter {
  number(value: number, digits: number): string;
  fixed(value: number, digits: number): string;
}

/** Les emplacements que le texte d'une étape peut contenir. */
export const PLACEHOLDERS = [
  'name',
  'arcmin',
  'moons',
  'distance',
  'ly',
  'err',
  'extent',
  'name2',
  'arcmin2',
  'distance2',
  'extent2',
  'nearerBy',
] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

const UNIT_TEXT = { pc: 'pc', kpc: 'kpc', Mpc: 'Mpc' } as const;

/** « 5,43 kpc » : le nombre et son unité, la précision suivant l'incertitude publiée quand elle existe. */
export function distanceText(
  pc: number,
  f: Formatter,
  errorPc: number | null = null
): string {
  const { value, unit } = readableDistance(pc);
  const scale = pc / value;
  // Sans incertitude, trois chiffres significatifs (jamais « 388,000 pc » : des décimales que personne n'a mesurées).
  const digits =
    errorPc === null || errorPc <= 0
      ? Math.max(0, Math.min(4, 2 - Math.floor(Math.log10(value))))
      : Math.max(0, Math.min(4, 1 - Math.floor(Math.log10(errorPc / scale))));
  return `${f.fixed(value, digits)} ${UNIT_TEXT[unit]}`;
}

/** L'incertitude, dans l'unité de la distance, écrite « ± 0,05 kpc » ou « +15 / −16 pc ». */
export function errorText(distance: ObjectDistance, f: Formatter): string {
  const { plusPc, minusPc } = distanceUncertainty(distance);
  const { value, unit } = readableDistance(distance.pc);
  const scale = distance.pc / value;
  const digits = Math.max(
    0,
    Math.min(4, 1 - Math.floor(Math.log10(Math.min(plusPc, minusPc) / scale)))
  );
  if (Math.abs(plusPc - minusPc) < 1e-9)
    return `± ${f.fixed(plusPc / scale, digits)} ${UNIT_TEXT[unit]}`;
  return `+${f.fixed(plusPc / scale, digits)} / −${f.fixed(minusPc / scale, digits)} ${UNIT_TEXT[unit]}`;
}

export const displayName = (o: PlacedObject): string =>
  deepSkyLabel(o.sky) ?? o.designation;

const arcminText = (o: PlacedObject, f: Formatter): string =>
  o.sky[8] === null ? '' : f.number(o.sky[8], 3);

const extentText = (o: PlacedObject, f: Formatter): string =>
  o.extentPc === null ? '' : distanceText(o.extentPc, f);

/** Les valeurs d'une étape : chaque emplacement est rempli, ou la fonction lève (une étape ne se dit pas à moitié). */
export function stepValues(
  step: DeepVisitStep,
  placed: readonly PlacedObject[],
  f: Formatter
): Record<Placeholder, string> {
  const find = (designation: string): PlacedObject => {
    const found = placed.find((p) => p.designation === designation);
    if (!found) throw new Error(`objet absent du registre : ${designation}`);
    return found;
  };
  const a = find(step.focus);
  const b = step.compare ? find(step.compare) : a;
  const { plusPc, minusPc } = distanceUncertainty(a.distance);
  return {
    name: displayName(a),
    arcmin: arcminText(a, f),
    moons: a.moons === null ? '' : f.fixed(a.moons, 1),
    distance: distanceText(a.distance.pc, f, Math.min(plusPc, minusPc)),
    ly: f.number(lightYears(a.distance.pc), 3),
    err: errorText(a.distance, f),
    extent: extentText(a, f),
    name2: displayName(b),
    arcmin2: arcminText(b, f),
    distance2: distanceText(b.distance.pc, f),
    extent2: extentText(b, f),
    nearerBy: f.fixed(
      Math.max(a.distance.pc, b.distance.pc) /
        Math.min(a.distance.pc, b.distance.pc),
      1
    ),
  };
}

/** Remplit `{emplacement}` ; un emplacement inconnu ou un texte laissé vide lève (jamais « {x} » à l'écran). */
export function fillText(
  text: string,
  values: Readonly<Record<string, string>>
): string {
  return text.replace(/\{([a-zA-Z0-9]+)\}/g, (_, key: string) => {
    const value = values[key];
    if (value === undefined || value === '')
      throw new Error(`emplacement sans valeur : ${key}`);
    return value;
  });
}

/** Les emplacements qu'un texte emploie. */
export function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{([a-zA-Z0-9]+)\}/g)].map((m) => m[1]!);
}

/** Vrai quand l'affirmation d'une étape tient dans les données. */
export function requirementHolds(
  step: DeepVisitStep,
  placed: readonly PlacedObject[]
): boolean {
  if (!step.requires) return true;
  const a = placed.find((p) => p.designation === step.focus);
  const b = placed.find((p) => p.designation === step.compare);
  if (!a || !b) return false;
  if (step.requires === 'apparentLargerButNearer')
    return (
      a.sky[8] !== null &&
      b.sky[8] !== null &&
      a.sky[8] > b.sky[8] &&
      a.distance.pc < b.distance.pc &&
      a.extentPc !== null &&
      b.extentPc !== null &&
      a.extentPc < b.extentPc
    );
  return false;
}

/** Le rang d'une étape demandée par une adresse : borné, ou 0. */
export function clampStep(raw: number | undefined): number {
  if (raw === undefined || !Number.isInteger(raw)) return 0;
  return Math.max(0, Math.min(DEEP_VISIT.length - 1, raw));
}
