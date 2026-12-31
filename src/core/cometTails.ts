/**
 * LES DEUX QUEUES D'UNE COMÈTE, CALCULÉES À LA DATE DE LA SCÈNE (lot 30, 2026-12-31) : maths pures, repère de la scène, en UA et jours.
 *
 * LA QUEUE DE POUSSIÈRE. Un grain quitté par le noyau il y a `age` jours suit sa propre orbite, sous une gravité réduite de 1 - β : β est
 * le rapport de la pression de la lumière à la gravité, d'autant plus grand que le grain est petit (Finson et Probstein 1968 ; Agarwal et
 * al., « Dust Emission and Dynamics », Comets III, arXiv 2309.12759). Aucune comète n'a montré de queue au-delà de β = 1 (Fulle 2004, cité
 * par Fulle et al. 2007, ApJ 661, L93).
 *
 * LA QUEUE DE GAZ. Des ions emportés par le vent solaire, qui soufflent à l'opposé du Soleil ; la comète avance pendant ce temps, et la
 * queue traîne de quelques degrés : direction = vent radial - vitesse de la comète (Biermann 1951 ; Brandt et Rothe). Le vent est pris à
 * 400 km/s, valeur moyenne : le vrai change d'un jour à l'autre.
 *
 * LA LONGUEUR. La loi empirique d'Andreas Kammerer (publiée par Project Pluto), tirée de l'éclat de la comète. Là où une longueur datée a été relevée
 * dans le ciel, l'éclat est remplacé par celui qui la retrouve (`config/cometTails.json`).
 *
 * LES TÉMOINS (`cometTails.test.ts`) : les angles des deux queues publiés par les circulaires de l'UAI pour Hyakutake et Hale-Bopp.
 */
import * as THREE from 'three';
import { equatorialToScene } from './frames';
import { MU_SUN_AU3_PER_DAY2, propagateTwoBody } from './twoBodyPropagation';

const AU_KM = 149_597_870.7;
const DAY_S = 86_400;
const KM_S_TO_AU_DAY = DAY_S / AU_KM;
const DAY_MS = DAY_S * 1000;

/** Vitesse du vent solaire, km/s : une moyenne. */
export const SOLAR_WIND_KM_S = 400;
/** En deçà, l'eau du noyau s'évapore et mène l'activité (Agarwal et al., Comets III, « Inside 3 au »). Au-delà, Galaxy ne dessine rien. */
export const WATER_LIMIT_AU = 3;
/** Les grains les plus légers retenus : β = 1, la lumière annule la gravité. Un rien au-dessous, pour que leur orbite existe. */
export const MAX_BETA = 0.9999;
/** Au-delà, un grain est trop vieux pour compter dans la queue dessinée. */
const MAX_AGE_DAYS = 150;

/** Position et vitesse héliocentriques, repère de la scène : UA et UA/jour. */
export interface CometState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
}

/** L'état à une date, par différence de deux positions lues à une demi-heure près. `null` hors couverture. */
export function cometStateAt(
  positionAt: (date: Date) => THREE.Vector3 | null,
  ms: number
): CometState | null {
  const step = DAY_MS / 48;
  const position = positionAt(new Date(ms))?.clone();
  const after = positionAt(new Date(ms + step))?.clone();
  const before = positionAt(new Date(ms - step))?.clone();
  if (!position || !after || !before) return null;
  return {
    position,
    velocity: after.sub(before).divideScalar((2 * step) / DAY_MS),
  };
}

/** Direction de la queue de gaz, unitaire. */
export function gasTailDirection(
  { position, velocity }: CometState,
  windKmS = SOLAR_WIND_KM_S
): THREE.Vector3 {
  return position
    .clone()
    .normalize()
    .multiplyScalar(windKmS * KM_S_TO_AU_DAY)
    .sub(velocity)
    .normalize();
}

/** L'état de la comète `days` jours plus tôt (plus tard s'il est négatif), sur l'orbite qu'elle suit maintenant. */
export function stateBefore(
  { position, velocity }: CometState,
  days: number
): CometState | null {
  const h = 0.01;
  const at = (delta: number): THREE.Vector3 | null =>
    propagateTwoBody(position, velocity, delta, MU_SUN_AU3_PER_DAY2);
  const past = at(-days);
  const after = at(h - days);
  const before = at(-h - days);
  if (!past || !after || !before) return null;
  return { position: past, velocity: after.sub(before).divideScalar(2 * h) };
}

/** Où se trouve, par rapport au noyau, un grain de ce β quitté il y a `ageDays` jours. UA. */
export function dustGrainOffset(
  state: CometState,
  beta: number,
  ageDays: number
): THREE.Vector3 | null {
  const start = stateBefore(state, ageDays);
  return (
    (start &&
      propagateTwoBody(
        start.position,
        start.velocity,
        ageDays,
        MU_SUN_AU3_PER_DAY2 * (1 - Math.min(beta, MAX_BETA))
      )?.sub(state.position)) ??
    null
  );
}

/** L'éclat (à 1 UA de la Terre) d'une comète à `r` UA du Soleil. */
export const heliocentricMagnitude = (
  h: number,
  k: number,
  r: number
): number => h + k * Math.log10(r);

/** Longueur de la queue selon la loi de Kammerer, UA. */
export function tailLengthAu(h: number, k: number, r: number): number {
  const m = heliocentricMagnitude(h, k, r);
  const millionKm =
    10 ** (-0.0075 * m * m - 0.19 * m + 2.1) *
    (1 - 10 ** (-4 * r)) *
    (1 - 10 ** (-2 * r));
  return (millionKm * 1e6) / AU_KM;
}

/** Diamètre de la chevelure selon la loi de Kammerer, UA. */
export function comaDiameterAu(h: number, k: number, r: number): number {
  const m = heliocentricMagnitude(h, k, r);
  const thousandKm =
    10 ** (-0.0033 * m * m - 0.07 * m + 3.25) *
    (1 - 10 ** (-2 * r)) *
    (1 - 10 ** -r);
  return (thousandKm * 1000) / AU_KM;
}

/**
 * La vitesse des grains les plus légers, km/s. Elle croît comme la racine du débit de gaz (Agarwal et al., équation 26), ici lu dans
 * l'éclat, sans dépasser celle du gaz, 1 km/s, atteinte pour l'éclat de Halley en 1986.
 */
export const dustSpeedKmS = (h: number, k: number, r: number): number =>
  Math.min(1, 10 ** (-0.2 * (heliocentricMagnitude(h, k, r) - 3)));

/** La queue sort-elle de la chevelure ? Plus courte qu'elle, elle ne se voit pas : Galaxy ne la dessine pas. */
export const tailEmerges = (h: number, k: number, r: number): boolean =>
  tailLengthAu(h, k, r) > comaDiameterAu(h, k, r) / 2;

/** L'éclat à 1 UA du Soleil qui donne cette longueur à `r` UA : la loi, lue à l'envers. */
export function magnitudeForLength(
  lengthAu: number,
  k: number,
  r: number
): number {
  // La loi décroît avec l'éclat au-dessus de m = -12,7, bien au-delà de toute comète.
  let low = -12 - k * Math.log10(r);
  let high = 30;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (tailLengthAu(middle, k, r) > lengthAu) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

const CELESTIAL_NORTH = equatorialToScene(0, 0, 1).normalize();

/** L'angle de position (depuis le nord, vers l'est, degrés) de `offset` vu depuis `observer`. */
export function positionAngleDeg(
  observer: THREE.Vector3,
  comet: THREE.Vector3,
  offset: THREE.Vector3
): number {
  const sight = comet.clone().sub(observer).normalize();
  const east = CELESTIAL_NORTH.clone().cross(sight).normalize();
  const north = sight.clone().cross(east);
  const angle = Math.atan2(offset.dot(east), offset.dot(north));
  return (THREE.MathUtils.radToDeg(angle) + 360) % 360;
}

/** L'angle dans le ciel de `observer` entre le noyau et le bout de `offset`, degrés. */
export const seenLengthDeg = (
  observer: THREE.Vector3,
  comet: THREE.Vector3,
  offset: THREE.Vector3
): number =>
  THREE.MathUtils.radToDeg(
    comet.clone().sub(observer).angleTo(comet.clone().add(offset).sub(observer))
  );

/** La longueur, le long de la queue de gaz, que montre un angle relevé depuis `observer`. UA, `null` si aucune ne convient. */
export function lengthFromSky(
  state: CometState,
  observer: THREE.Vector3,
  seenDeg: number
): number | null {
  const direction = gasTailDirection(state);
  for (let length = 0.0005; length < 2; length *= 1.005)
    if (
      seenLengthDeg(
        observer,
        state.position,
        direction.clone().multiplyScalar(length)
      ) >= seenDeg
    )
      return length;
  return null;
}

/** Un point lumineux d'une queue : sa place par rapport au noyau (UA), sa largeur (UA) et son poids. */
export interface TailPoints {
  offsets: Float32Array;
  sizes: Float32Array;
  weights: Float32Array;
  count: number;
}

/** Suite de Halton : des tirages réguliers et toujours les mêmes. */
function halton(index: number, base: number): number {
  let result = 0;
  let fraction = 1;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    fraction /= base;
    result += fraction * (i % base);
  }
  return result;
}

/** L'éclat s'éteint peu à peu vers le bout : une queue n'a pas de fin nette. */
const fade = (share: number): number => Math.max(0, 1 - share) ** 1.3;

/** Une direction de l'espace pour ce tirage. */
function direction(index: number, out: THREE.Vector3): THREE.Vector3 {
  const z = 2 * halton(index, 5) - 1;
  const phi = 2 * Math.PI * halton(index, 7);
  const s = Math.sqrt(1 - z * z);
  return out.set(s * Math.cos(phi), s * Math.sin(phi), z);
}

/** Pas de la grille en β et en âge : entre deux nœuds, la place d'un grain s'interpole. */
const BETA_STEPS = 14;
const AGE_STEPS = 28;

/**
 * Les grains de la queue de poussière. β est tiré selon la surface qu'offrent les grains (nombre en a^-3,5, l'exposant courant, donc
 * β^-0,5), l'âge régulièrement, jusqu'à celui où le grain sort de la queue. Chacun quitte le noyau à une vitesse en √β, au plus
 * `speedKmS` : c'est elle qui donne son épaisseur à la queue.
 */
export function dustTailPoints(
  state: CometState,
  lengthAu: number,
  count: number,
  speedKmS = 1
): TailPoints {
  const offsets = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const weights = new Float32Array(count);
  // Les états passés ne dépendent que de l'âge : une seule fois pour tous les β. L'âge avance en carré, serré près du noyau.
  const ages = Array.from(
    { length: AGE_STEPS + 1 },
    (_, i) => MAX_AGE_DAYS * (i / AGE_STEPS) ** 2
  );
  const past = ages.map((age) => stateBefore(state, age));
  if (past.some((p) => !p)) return { offsets, sizes, weights, count: 0 };
  const grid: THREE.Vector3[][] = [];
  const reach: number[] = [];
  for (let b = 0; b <= BETA_STEPS; b++) {
    const beta = Math.min((b / BETA_STEPS) ** 2, MAX_BETA);
    const row = past.map(
      (start, i) =>
        propagateTwoBody(
          start!.position,
          start!.velocity,
          ages[i]!,
          MU_SUN_AU3_PER_DAY2 * (1 - beta)
        )?.sub(state.position) ?? new THREE.Vector3()
    );
    const out = row.findIndex((p) => p.length() > lengthAu);
    if (out > 0) {
      const inside = row[out - 1]!.length();
      const share = (lengthAu - inside) / (row[out]!.length() - inside);
      reach.push((out - 1 + share) / AGE_STEPS);
    } else reach.push(1);
    grid.push(row);
  }
  const ray = new THREE.Vector3();
  const place = new THREE.Vector3();
  const other = new THREE.Vector3();
  const topSpeed = speedKmS * KM_S_TO_AU_DAY;
  for (let n = 0; n < count; n++) {
    const root = halton(n + 1, 2);
    const column = root * BETA_STEPS;
    const b = Math.min(Math.floor(column), BETA_STEPS - 1);
    const f = column - b;
    const limit = reach[b]! * (1 - f) + reach[b + 1]! * f;
    const along = Math.sqrt(halton(n + 1, 3)) * limit;
    const line = along * AGE_STEPS;
    const i = Math.min(Math.floor(line), AGE_STEPS - 1);
    const g = line - i;
    place.lerpVectors(grid[b]![i]!, grid[b]![i + 1]!, g);
    other.lerpVectors(grid[b + 1]![i]!, grid[b + 1]![i + 1]!, g);
    place.lerp(other, f);
    const spread = topSpeed * root * MAX_AGE_DAYS * along * along;
    place.addScaledVector(direction(n + 1, ray), spread);
    place.toArray(offsets, n * 3);
    // Plus loin du noyau les grains s'espacent : des taches plus larges gardent la nappe continue.
    sizes[n] = spread + lengthAu * 0.018 + place.length() * 0.2;
    // Les âges sont tirés régulièrement sur la durée propre à ce β : le poids rend à chaque jour la même part.
    weights[n] = limit * limit * fade(place.length() / lengthAu);
  }
  return { offsets, sizes, weights, count };
}

/** Les rayons de la queue de gaz : leur écart à l'axe, en degrés. Un choix de dessin, les vrais changent d'heure en heure. */
const GAS_RAYS = [0, -0.8, 0.9, -1.9, 2.1, -3.2, 3.4] as const;

/** Les points de la queue de gaz : quelques rayons fins, serrés autour de la direction calculée. */
export function gasTailPoints(
  state: CometState,
  lengthAu: number,
  comaAu: number,
  count: number
): TailPoints {
  const offsets = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const weights = new Float32Array(count);
  const axis = gasTailDirection(state);
  const side = state.velocity.clone().cross(axis).cross(axis).normalize();
  const normal = axis.clone().cross(side);
  const place = new THREE.Vector3();
  for (let n = 0; n < count; n++) {
    const ray = n % GAS_RAYS.length;
    const share = halton(Math.floor(n / GAS_RAYS.length) + 1, 2);
    const slope = Math.tan(THREE.MathUtils.degToRad(GAS_RAYS[ray]!));
    const reach = lengthAu * share * (1 - 0.09 * ray);
    place
      .copy(axis)
      .addScaledVector(side, slope)
      .addScaledVector(normal, slope * (ray % 2 ? 0.5 : -0.5))
      .multiplyScalar(reach);
    place.toArray(offsets, n * 3);
    sizes[n] = comaAu * 0.35 + reach / 40;
    weights[n] = fade(share) / (1 + 0.5 * ray);
  }
  return { offsets, sizes, weights, count };
}
