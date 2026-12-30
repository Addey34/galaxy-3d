/**
 * LE JOUR ET LA NUIT EN UN POINT DU SOL (maths pures) : la hauteur du Soleil, et l'attente jusqu'au prochain matin.
 *
 * Un lieu choisi peut être dans la nuit à la date de la scène (une nuit lunaire dure deux semaines) : l'écran reste noir, et c'est exact.
 * La fiche le dit et propose d'avancer jusqu'au matin (`ui/notablePlacesBlock`). Longitudes EST, en degrés, dans une seule convention.
 */
const RAD = Math.PI / 180;

/** Au-dessous, on ne distingue plus le relief : les ombres couvrent presque tout le sol. */
export const DAYLIGHT_MIN_DEG = 3;

/** Angle entre le point subsolaire et le lieu, au matin visé : le Soleil à mi-hauteur, des ombres qui montrent le relief. */
export const MORNING_ANGLE_DEG = 45;

export interface GroundPoint {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
}

export function sunAltitudeDeg(place: GroundPoint, sun: GroundPoint): number {
  const a = place.latitudeDeg * RAD;
  const b = sun.latitudeDeg * RAD;
  const h = (sun.longitudeDeg - place.longitudeDeg) * RAD;
  const s = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(h);
  return Math.asin(Math.min(1, Math.max(-1, s))) / RAD;
}

/**
 * Durée d'un jour SOLAIRE, en jours, de la rotation sidérale (signée : négative si rétrograde) et de l'année. Le signe dit dans quel sens
 * le point subsolaire se déplace : vers l'ouest pour un jour positif.
 */
export function solarDayDays(rotationDays: number, yearDays: number): number {
  return 1 / (1 / rotationDays - 1 / yearDays);
}

/**
 * Jours à attendre jusqu'au prochain matin, ou `null` si le Soleil n'y monte pas assez (une nuit polaire) : on ne promet pas un jour qui
 * ne vient pas.
 */
export function daysUntilMorning(
  place: GroundPoint,
  sun: GroundPoint,
  solarDay: number
): number | null {
  const direction = Math.sign(solarDay);
  const target = place.longitudeDeg + direction * MORNING_ANGLE_DEG;
  const morning = { latitudeDeg: sun.latitudeDeg, longitudeDeg: target };
  if (!(sunAltitudeDeg(place, morning) >= DAYLIGHT_MIN_DEG)) return null;
  const turn = (direction * (sun.longitudeDeg - target)) % 360;
  return (((turn + 360) % 360) / 360) * Math.abs(solarDay);
}
