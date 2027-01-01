/**
 * LES ORBITES DES PIERRES FILMÉES (lot 53) : lire le relevé livré (`public/assets/meteorites/orbits.json`) et placer un point sur le chemin
 * qu'une pierre suivait autour du Soleil avant de tomber. Pur : ni DOM, ni réseau.
 */
import { eclipticToScene } from './frames';

/** Une valeur publiée et sa marge. */
type Measured = readonly [value: number, margin: number];

export interface StoneOrbit {
  id: string;
  /** Le nom officiel de la météorite : celui du lieu, sans traduction. */
  name: string;
  /** Code ISO du pays. */
  country: string;
  /** L'instant de la chute, UTC. */
  fell: string;
  /** Demi-grand axe (UA), excentricité, puis trois angles en degrés (écliptique J2000). */
  a: number;
  e: number;
  i: number;
  node: number;
  peri: number;
  /** Anomalie vraie à l'instant de la chute (degrés) : là où l'orbite touche la Terre. */
  at: number;
  /** Le point le plus proche et le point le plus loin du Soleil, UA. */
  nearest: Measured;
  farthest: Measured;
}

export interface StoneOrbitFile {
  source: { publisher: string; title: string; url: string; licence: string };
  retrieved: string;
  /** La ceinture d'astéroïdes selon le JPL, en demi-grands axes. */
  belt: { fromAU: number; toAU: number; url: string };
  /** Combien de chutes ainsi mesurées la seconde liste recense. */
  known: number;
  stones: readonly StoneOrbit[];
}

const DEG = Math.PI / 180;

/** Un point du chemin, repère de la scène, UA. `trueAnomalyDeg` : 0 au plus près du Soleil, 180 au plus loin. */
export function stonePoint(
  { a, e, i, node, peri }: StoneOrbit,
  trueAnomalyDeg: number
): { x: number; y: number; z: number } {
  const r = (a * (1 - e * e)) / (1 + e * Math.cos(trueAnomalyDeg * DEG));
  const u = (peri + trueAnomalyDeg) * DEG;
  const [cosN, sinN] = [Math.cos(node * DEG), Math.sin(node * DEG)];
  const flat = Math.sin(u) * Math.cos(i * DEG);
  return eclipticToScene(
    r * (Math.cos(u) * cosN - flat * sinN),
    r * (Math.cos(u) * sinN + flat * cosN),
    r * Math.sin(u) * Math.sin(i * DEG)
  );
}

/** Durée d'un tour, en années. */
export const stoneYears = ({ a }: StoneOrbit): number => a ** 1.5;

/** Son chemin allait-il jusqu'à la ceinture d'astéroïdes ? */
export const reachesBelt = (
  { farthest }: StoneOrbit,
  belt: StoneOrbitFile['belt']
): boolean => farthest[0] >= belt.fromAU;
