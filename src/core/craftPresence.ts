/**
 * LA PRÉSENCE D'UN ENGIN DANS LA SCÈNE ASTRONOMIQUE : maths pures (GAL-SPACECRAFT-EXPLORATION-001).
 *
 * Un engin n'a PAS de mesh dans la scène (invariant Explo : à vraie échelle il est sous-pixel). Quand
 * le visiteur s'en approche, son modèle 3D (celui de l'inspection, `registry/craft/`) se pose en
 * ENFANT de l'ancre de l'engin, à la POSITION RÉELLE (Horizons, SGP4), et la caméra le suit comme
 * n'importe quelle cible. Ce module ne contient que les nombres : aucun DOM, aucun Three.js.
 *
 * TROIS GRANDEURS À NE JAMAIS CONFONDRE.
 *  1. La POSITION astronomique : celle de l'ancre, jamais modifiée par le cadrage.
 *  2. Les DIMENSIONS PHYSIQUES de l'engin : documentées ou non (`extent` du registre, avec sa source).
 *     Aucune n'est publiée aujourd'hui : on ne les déduit JAMAIS de la boîte englobante d'un fichier
 *     glTF (une boîte englobante dit la taille du fichier, pas celle de l'engin).
 *  3. L'ÉCHELLE DE PRÉSENTATION : le modèle est ramené à une sphère englobante d'un RAYON CONSTANT,
 *     `CRAFT_PRESENTATION_RADIUS_KM`, identique pour tous les engins, indépendant de la distance de la
 *     caméra et du mode. C'est un agrandissement, dit comme tel à l'écran, qui ne décrit aucune
 *     taille réelle. Il se défait : masquer le modèle rend le repère seul.
 *
 * L'ORIENTATION du modèle est ILLUSTRATIVE (axes de l'écliptique de la scène) : ce n'est pas de la
 * télémétrie d'attitude, et rien dans l'interface ne la présente comme telle.
 */
import { SQRT_K } from './ScaleService';

/**
 * L'unité astronomique en kilomètres (UAI 2012). Recopiée ici et non importée de `core/satellites`, qui
 * tire SGP4 : un test confronte les deux valeurs.
 */
export const AU_KM = 149_597_870.7;

/**
 * Rayon de la sphère englobante du modèle à l'écran, en kilomètres de la scène vraie échelle.
 * Un kilomètre : le Voyager (quelques mètres) et l'ISS (une centaine) deviennent lisibles à quelques
 * rayons de distance, la caméra reste à des dizaines de kilomètres de ce qui l'entoure (la Terre à
 * 400 km de l'ISS), et les nombres restent dans ce que la scène a déjà démontré tenir (Bennu,
 * 245 m, `exploMinFloor` 1e-9). Même valeur dans les deux modes.
 */
export const CRAFT_PRESENTATION_RADIUS_KM = 1;

/** Le rayon de présentation en unités de scène : kilomètres → UA → unités (`SQRT_K` par UA). */
export const CRAFT_PRESENTATION_RADIUS =
  (CRAFT_PRESENTATION_RADIUS_KM / AU_KM) * SQRT_K;

/** Distance d'arrivée de la commande « Approcher », en rayons de présentation. */
export const CRAFT_APPROACH_RADII = 4;

/**
 * En deçà de cette distance (en rayons de présentation) le fichier se charge. Au-delà, le modèle
 * mesurerait un pixel de diamètre ou moins (2 170 rayons pour 1 pixel sur 900 px de haut et 45 degrés
 * de champ) : le télécharger ne servirait à rien. 2 000 rayons, soit 2 000 km à l'échelle vraie.
 */
export const CRAFT_LOAD_RADII = 2000;

/**
 * RÉTENTION. Le fichier se charge sous `CRAFT_LOAD_RADII` ; au-delà il est caché (`modelVisible`, avec une
 * hystérésis de 10 % pour ne pas osciller), et il n'est LIBÉRÉ qu'après `CRAFT_RETAIN_MS` passés
 * continuellement au-delà de `CRAFT_RELEASE_RADII` (le double de la distance de chargement) : un zoom qui
 * hésite ne recharge rien, un visiteur qui s'éloigne rend la mémoire. Jamais de rétention illimitée.
 */
export const CRAFT_RELEASE_RADII = 2 * CRAFT_LOAD_RADII;
export const CRAFT_RETAIN_MS = 30_000;
/** Une commande « Approcher » charge le fichier à n'importe quelle distance, pendant ce temps seulement. */
export const CRAFT_INTENT_MS = 60_000;
/** Le modèle est caché au-delà de cette marge au-dessus de la distance de chargement, montré de nouveau en deçà. */
export const CRAFT_HIDE_MARGIN = 1.1;

/**
 * Le zoom arrière : la distance maximale de la caméra autour d'un engin, conservée à celle que le
 * repère avait avant la présence (0,5 unité x 60). Le modèle n'enlève rien à ce que le visiteur peut
 * voir de l'environnement.
 */
export const CRAFT_ZOOM_OUT_DISTANCE = 30;

/** Plancher d'approche : on ne passe pas à l'intérieur du modèle (1,15 rayon, comme les corps). */
export const CRAFT_APPROACH_FLOOR_FACTOR = 1.15;

/** Diamètre apparent, en pixels, d'une sphère de rayon `radius` vue de `distance`. */
export function apparentDiameterPx(
  radius: number,
  distance: number,
  fovDeg: number,
  viewportHeightPx: number
): number {
  if (!(distance > 0) || !(radius > 0)) return 0;
  const half = Math.tan((fovDeg * Math.PI) / 360);
  return (2 * radius * viewportHeightPx) / (distance * 2 * half);
}

/** Au-dessus de ce diamètre (px) le modèle remplace le point du repère ; en dessous, le point revient. */
export const MARKER_HANDOVER_PX = { hide: 10, show: 6 } as const;

/**
 * Le point du repère est-il encore peint ? Hystérésis : il disparaît quand le modèle atteint
 * `hide` pixels et ne revient que sous `show`, de sorte qu'un zoom qui hésite autour du seuil ne
 * fait pas clignoter. Sans modèle affiché, le point est toujours peint (jamais « ni l'un ni l'autre »).
 */
export function markerStaysVisible(
  wasVisible: boolean,
  modelShown: boolean,
  modelDiameterPx: number
): boolean {
  if (!modelShown) return true;
  if (wasVisible) return modelDiameterPx < MARKER_HANDOVER_PX.hide;
  return modelDiameterPx < MARKER_HANDOVER_PX.show;
}

/** Le fichier doit-il se charger : intention explicite, ou caméra assez près pour qu'il se voie. */
export function shouldLoadModel(
  distance: number,
  intent: boolean,
  radius = CRAFT_PRESENTATION_RADIUS,
  loadRadii = CRAFT_LOAD_RADII
): boolean {
  if (intent) return true;
  return distance <= radius * loadRadii;
}

/** Le modèle (chargé) est-il dessiné ? Hystérésis : caché au-delà de 110 % de la distance de chargement. */
export function modelVisible(
  wasVisible: boolean,
  distance: number,
  radius = CRAFT_PRESENTATION_RADIUS,
  loadRadii = CRAFT_LOAD_RADII
): boolean {
  const limit = radius * loadRadii;
  return wasVisible ? distance <= limit * CRAFT_HIDE_MARGIN : distance <= limit;
}

/** Depuis quand la caméra est-elle au-delà de la distance de libération ? `null` : elle n'y est pas. */
export function nextFarSince(
  previous: number | null,
  distance: number,
  now: number,
  radius = CRAFT_PRESENTATION_RADIUS,
  loadRadii = CRAFT_LOAD_RADII
): number | null {
  // La distance de libération est le DOUBLE de celle de chargement, quelle que soit celle-ci (profil, fenêtre).
  return distance >
    radius * loadRadii * (CRAFT_RELEASE_RADII / CRAFT_LOAD_RADII)
    ? (previous ?? now)
    : null;
}

/** Le fichier doit-il être libéré : loin depuis assez longtemps, et aucune commande « Approcher » récente. */
export function shouldReleaseModel(
  farSince: number | null,
  now: number,
  intentActive: boolean
): boolean {
  return (
    !intentActive && farSince !== null && now - farSince >= CRAFT_RETAIN_MS
  );
}

/**
 * Le rayon de présentation d'une cible, en unités de scène. `radiusKm` est la POINTE d'extension d'une future
 * dimension PROPRE à la cible (documentée, avec sa source) : sans elle, la valeur constante commune. Une valeur
 * absente, nulle ou non finie retombe sur la constante, jamais sur un rayon dégénéré.
 */
export function presentationRadiusFor(radiusKm?: number | null): number {
  return radiusKm !== null &&
    radiusKm !== undefined &&
    radiusKm > 0 &&
    Number.isFinite(radiusKm)
    ? (radiusKm / AU_KM) * SQRT_K
    : CRAFT_PRESENTATION_RADIUS;
}

/** Échelle à appliquer à un modèle dont la sphère englobante mesure `boundingRadius` (unités du fichier). */
export function presentationScale(
  boundingRadius: number,
  presentationRadius = CRAFT_PRESENTATION_RADIUS
): number {
  return presentationRadius / Math.max(boundingRadius, 1e-9);
}

/** Dimensions physiques DOCUMENTÉES d'un engin (rayon de sa sphère englobante), avec leur source. */
export interface CraftExtent {
  radiusM: number;
  source: string;
}

/**
 * Ce que l'interface peut dire de l'échelle du modèle :
 *  - sans dimension documentée, un agrandissement INCONNU : « plus petit en réalité », sans nombre ;
 *  - avec une dimension documentée, le facteur calculé depuis elle (jamais depuis le fichier).
 */
export type ScaleStatement =
  | { kind: 'undocumented' }
  | { kind: 'documented'; factor: number; source: string };

export function scaleStatement(
  extent: CraftExtent | null | undefined,
  presentationRadiusKm = CRAFT_PRESENTATION_RADIUS_KM
): ScaleStatement {
  if (!extent || !(extent.radiusM > 0)) return { kind: 'undocumented' };
  return {
    kind: 'documented',
    factor: (presentationRadiusKm * 1000) / extent.radiusM,
    source: extent.source,
  };
}

/**
 * États d'une session de présence. `idle` : aucun engin à modèle ciblé. `pending` : engin ciblé,
 * modèle pas encore demandé (caméra loin, pas d'intention). `loading` : fichier en route. `shown` :
 * modèle posé. `failed` : fichier illisible ou refusé (le repère seul reste). `unavailable` : l'engin
 * n'a pas de position à cette date (hors couverture) : AUCUN modèle, jamais une position périmée.
 */
export type PresenceState =
  'idle' | 'pending' | 'loading' | 'shown' | 'failed' | 'unavailable';

export interface PresenceInputs {
  targeted: boolean;
  available: boolean;
  wantLoad: boolean;
  loaded: boolean;
  failed: boolean;
  /** Le visiteur a choisi de ne pas voir le modèle (réversible). */
  hiddenByVisitor: boolean;
}

/** L'état voulu pour ces entrées : une fonction pure, comparée à l'état courant par l'appelant. */
export function presenceState(input: PresenceInputs): PresenceState {
  if (!input.targeted) return 'idle';
  if (!input.available) return 'unavailable';
  if (input.failed) return 'failed';
  if (input.loaded && !input.hiddenByVisitor) return 'shown';
  if (input.hiddenByVisitor) return 'pending';
  return input.wantLoad ? 'loading' : 'pending';
}

/** Les cadrages que la caméra lit pour une cible : bornes de zoom et distance d'arrivée. */
export interface CraftFraming {
  frameRadius: number;
  clearanceRadius: number;
  approachFloorFactor: number;
  maxDistance: number;
}

export const CRAFT_FRAMING: CraftFraming = {
  frameRadius: CRAFT_PRESENTATION_RADIUS,
  clearanceRadius: CRAFT_PRESENTATION_RADIUS,
  approachFloorFactor: CRAFT_APPROACH_FLOOR_FACTOR,
  maxDistance: CRAFT_ZOOM_OUT_DISTANCE,
};
