/**
 * LA LUEUR D'UNE VILLE LA NUIT (lot 9, 2026-12-30) : maths pures, sans DOM ni Three.js.
 *
 * De nuit, une ville en 3D était noire : le Soleil est couché, et les lumières de nuit de la Terre vivent sur une coque que l'on
 * a traversée en descendant. La lueur vient de la même mesure, Black Marble (VIIRS, 500 m) : une FENÊTRE de cette image, posée
 * autour de la visée, dit combien chaque quartier est éclairé. Aucune lampe et aucune fenêtre d'immeuble n'est inventée.
 */
import { CIVIL_TWILIGHT_DOT, terminatorNight } from './terminator';
import {
  tileBounds,
  tileIndexAt,
  type TileIndex,
  type TileMatrixShape,
} from './tilePyramid';

/** Les fenêtres, de la plus basse à la plus haute : jusqu'à quelle altitude, sur combien de degrés de latitude, à quel niveau de tuiles. */
export const GLOW_TIERS = [
  { maxAltitudeKm: 40, heightDeg: 1.5, level: 7 },
  { maxAltitudeKm: 250, heightDeg: 6, level: 7 },
  { maxAltitudeKm: Infinity, heightDeg: 24, level: 5 },
] as const;
export type GlowTier = (typeof GLOW_TIERS)[number];

export const glowTierAt = (altitudeKm: number): GlowTier =>
  GLOW_TIERS.find((tier) => altitudeKm < tier.maxAltitudeKm) ?? GLOW_TIERS[2];

/**
 * LE RELAIS entre la lueur au sol et la coque des lumières vues de l'orbite. La coque porte une image de 5 km par pixel à une vingtaine
 * de kilomètres du sol : de près elle est floue, et la caméra la traverse (l'écran devenait blanc). Elle s'efface donc sous 1 000 km.
 */
export const GLOW_RELAY_KM = { low: 400, high: 1000 } as const;
const ramp = (from: number, to: number, v: number): number =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));

/** Poids de la lueur au sol, 1 en bas, 0 au-dessus du relais. */
export const glowWeight = (altitudeKm: number): number =>
  1 - ramp(GLOW_RELAY_KM.low, GLOW_RELAY_KM.high, altitudeKm);

/** Part de la coque : le complément de la lueur si elle est prête ; sinon la coque reste, mais ne se traverse jamais allumée. */
export const shellShare = (altitudeKm: number, glowReady: boolean): number =>
  glowReady ? 1 - glowWeight(altitudeKm) : ramp(30, 150, altitudeKm);

/** De haut on voit les lampes elles-mêmes, de près le sol qu'elles éclairent : part (0 à 1) de la première vue. */
export const lampShare = (altitudeKm: number): number =>
  ramp(10, 80, altitudeKm);
/** La fenêtre se recentre quand la visée s'éloigne de son centre de cette part de sa hauteur. */
const RECENTRE_SHARE = 0.2;

export interface GlowWindow {
  latitudeDeg: number;
  longitudeDeg: number;
  /** Largeur en longitude : la même distance au sol que la hauteur. */
  widthDeg: number;
  heightDeg: number;
  /** Niveau de tuiles qui la compose. */
  level: number;
}

const wrap = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

export function glowWindowAt(
  latitudeDeg: number,
  longitudeDeg: number,
  tier: GlowTier = GLOW_TIERS[0]
): GlowWindow {
  const half = tier.heightDeg / 2;
  // Jamais au-delà des pôles : une fenêtre y serait un anneau, et aucune ville n'y est.
  const lat = Math.max(-85 + half, Math.min(85 - half, latitudeDeg));
  return {
    latitudeDeg: lat,
    longitudeDeg: wrap(longitudeDeg),
    widthDeg: Math.min(180, tier.heightDeg / Math.cos((lat * Math.PI) / 180)),
    heightDeg: tier.heightDeg,
    level: tier.level,
  };
}

/** Faut-il une autre fenêtre pour cette visée ? */
export function glowWindowIsStale(
  window: GlowWindow | null,
  latitudeDeg: number,
  longitudeDeg: number,
  tier: GlowTier = GLOW_TIERS[0]
): boolean {
  if (!window || window.heightDeg !== tier.heightDeg) return true;
  const wanted = glowWindowAt(latitudeDeg, longitudeDeg, tier);
  return (
    Math.abs(wanted.latitudeDeg - window.latitudeDeg) >
      RECENTRE_SHARE * window.heightDeg ||
    Math.abs(wrap(wanted.longitudeDeg - window.longitudeDeg)) >
      RECENTRE_SHARE * window.widthDeg
  );
}

/** Une tuile et le rectangle qu'elle occupe dans l'image de la fenêtre, en parts de celle-ci (y vers le bas). */
export interface GlowPiece {
  index: TileIndex;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Les tuiles qui couvrent la fenêtre, antiméridien compris. */
export function glowPieces(
  window: GlowWindow,
  shape: TileMatrixShape
): GlowPiece[] {
  const { level } = window;
  const north = window.latitudeDeg + window.heightDeg / 2;
  const west = window.longitudeDeg - window.widthDeg / 2;
  const pieces = new Map<string, GlowPiece>();
  const one = tileBounds({ level, row: 0, column: 0 }, shape);
  const stepLat = one.north - one.south;
  const stepLon = one.east - one.west;
  const rows = Math.ceil(window.heightDeg / stepLat) + 1;
  const columns = Math.ceil(window.widthDeg / stepLon) + 1;
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < columns; c += 1) {
      const lat = north - Math.min(r * stepLat, window.heightDeg - 1e-9);
      const lon = west + Math.min(c * stepLon, window.widthDeg - 1e-9);
      const index = tileIndexAt(level, lat, lon, shape);
      const key = `${index.row}/${index.column}`;
      if (pieces.has(key)) continue;
      const bounds = tileBounds(index, shape);
      // La tuile, ramenée du côté du point qui l'a trouvée : à l'antiméridien ses bornes sont à 360° de là.
      const shift = lon - wrap(lon);
      pieces.set(key, {
        index,
        x: (bounds.west + shift - west) / window.widthDeg,
        y: (north - bounds.north) / window.heightDeg,
        width: stepLon / window.widthDeg,
        height: stepLat / window.heightDeg,
      });
    }
  return [...pieces.values()];
}

/** Part allumée (0 à 1) selon le sinus de la hauteur du Soleil : la même rampe que les lumières de nuit vues de l'orbite. */
export const glowStrength = (sunSin: number): number =>
  terminatorNight(sunSin, 0, CIVIL_TWILIGHT_DOT);
