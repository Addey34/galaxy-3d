/**
 * L'ÉCHELLE DES VUES : les barreaux qui vont du Système solaire au Groupe local, et leur lecture
 * (GAL-UNIVERSE-CONTINUITY-001). Pur, sans DOM ni Three.js.
 *
 * Un barreau n'est PAS une scène interpolée : chaque vue garde sa propre scène, et passer de l'une à
 * l'autre est une bascule, jamais un voyage. Ce module ne fait que les nombres : le rayon que le
 * barreau montre autour du Soleil (celui des données de la vue, jamais une constante d'affichage), le
 * temps que la lumière met à le traverser (un temps de PROPAGATION, qui en années est égal au rayon en
 * années-lumière) et le rapport au barreau précédent. Le barreau précédent du voisinage est le Système
 * solaire, mesuré par l'orbite de sa planète la plus lointaine (lue dans le catalogue, jamais écrite ici).
 *
 * L'exploration d'un système exoplanétaire est une BRANCHE, pas un barreau : elle n'est pas ici.
 */
import { LEVELS, levelById, type LevelId } from './deepSpace';
import { LIGHT_YEARS_PER_PARSEC } from './exoplanets';
import { auToParsecs } from './scaleTransition';

/**
 * Le rayon du voisinage solaire livré, en parsecs : celui de `public/assets/sky/neighbours.json`
 * (`source.neighbours.maxDistancePc`), confronté par un test. Une constante parce que la vue de
 * l'espace profond affiche l'échelle sans charger ce fichier.
 */
export const NEIGHBOURHOOD_RADIUS_PC = 5;

export type RungId = 'neighbourhood' | LevelId;

/** Dans l'ordre des échelles croissantes. */
export const RUNG_IDS: readonly RungId[] = [
  'neighbourhood',
  ...LEVELS.map((l) => l.id),
];

export const rungRadiusPc = (id: RungId): number =>
  id === 'neighbourhood' ? NEIGHBOURHOOD_RADIUS_PC : levelById(id).radiusPc;

export interface RungReading {
  /** Rayon montré autour du Soleil, en parsecs. */
  radiusPc: number;
  /** Années que la lumière met à traverser ce rayon (égal au rayon en années-lumière). */
  crossingYears: number;
  /** Combien de fois le rayon du barreau précédent (pour le voisinage : l'orbite de la planète la plus lointaine). */
  ratio: number;
}

/** `outermostPlanetAU` : le demi-grand axe de la planète la plus lointaine du catalogue. */
export function rungReading(
  id: RungId,
  outermostPlanetAU: number
): RungReading {
  const radiusPc = rungRadiusPc(id);
  const rank = RUNG_IDS.indexOf(id);
  const previousPc =
    rank === 0
      ? auToParsecs(outermostPlanetAU)
      : rungRadiusPc(RUNG_IDS[rank - 1]!);
  return {
    radiusPc,
    crossingYears: radiusPc * LIGHT_YEARS_PER_PARSEC,
    ratio: radiusPc / previousPc,
  };
}
