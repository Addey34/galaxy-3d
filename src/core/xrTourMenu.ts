/**
 * Menu des visites en immersion (GAL-XR-TOUR-ENTRY-001) : maths pures, sans DOM ni Three.js.
 *
 * Le menu des destinations (`ui/webxrMenu`) est une liste de lignes pointées au rayon. Les visites sont plus
 * nombreuses que ce qu'un panneau lisible à 1,1 m contient : elles s'affichent par PAGES. Chaque ligne porte un
 * nom, dont le préfixe dit ce que le geste produit (démarrer une visite, tourner la page, revenir).
 * La compatibilité (`xrLimits`) est LUE dans la fiche par le catalogue (`registry/tours/catalogue`) : une visite
 * qui demande ce qu'un casque ne reproduit pas est PROPOSÉE avec un marqueur, et la session dit ensuite, étape par
 * étape, ce qui n'est pas montré (comportement du pont, inchangé). Aucune liste n'est écrite ici.
 */

/** Lignes d'action du menu (jamais un nom de corps : ceux-ci sont en kebab-case, sans deux-points). */
export const TOURS_ROW = 'xr:tours';
export const BACK_ROW = 'xr:back';
export const PREV_ROW = 'xr:prev';
export const NEXT_ROW = 'xr:next';
/** Page « Le temps », et les gestes qu'une main sans manette n'a pas. */
export const TIME_ROW = 'xr:time';
export const FASTER_ROW = 'xr:faster';
export const SLOWER_ROW = 'xr:slower';
export const TOGGLE_ROW = 'xr:toggle';
export const REALTIME_ROW = 'xr:realtime';
export const RETURN_ROW = 'xr:return';
export const CLOSE_TOUR_ROW = 'xr:close-tour';
const TOUR_PREFIX = 'tour:';

export const TOURS_PER_PAGE = 6;
/** Largeur utile d'une ligne à 32 px sur 640 : au-delà le titre est coupé par une ellipse. */
export const MAX_LABEL_CHARS = 30;

export interface TourMenuSource {
  readonly id: string;
  /** Titre déjà localisé. */
  readonly title: string;
  /** Ce que la visite demande et qu'un casque ne reproduit pas (fiche). */
  readonly xrLimits: readonly string[];
}

export interface TourMenuLabels {
  next: string;
  prev: string;
  back: string;
  /** Marqueur ajouté aux visites partielles dans un casque. */
  partial: string;
}

export interface TourMenuRow {
  name: string;
  label: string;
}

export function tourRowName(id: string): string {
  return `${TOUR_PREFIX}${id}`;
}

/** L'identifiant de visite d'une ligne, ou `null` si la ligne n'en est pas une. */
export function tourIdOfRow(name: string): string | null {
  return name.startsWith(TOUR_PREFIX) ? name.slice(TOUR_PREFIX.length) : null;
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / TOURS_PER_PAGE));
}

export function clampPage(page: number, total: number): number {
  return Math.min(Math.max(0, Math.trunc(page)), pageCount(total) - 1);
}

function fit(text: string, room: number): string {
  const chars = [...text];
  return chars.length <= room
    ? text
    : `${chars
        .slice(0, Math.max(1, room - 1))
        .join('')
        .trimEnd()}…`;
}

/** Les lignes d'une page de visites, suivies des lignes « page précédente / suivante » puis « retour ». */
export function tourMenuRows(
  tours: readonly TourMenuSource[],
  page: number,
  labels: TourMenuLabels
): TourMenuRow[] {
  const p = clampPage(page, tours.length);
  const rows: TourMenuRow[] = tours
    .slice(p * TOURS_PER_PAGE, (p + 1) * TOURS_PER_PAGE)
    .map((tour) => {
      const mark = tour.xrLimits.length > 0 ? ` ${labels.partial}` : '';
      return {
        name: tourRowName(tour.id),
        label: fit(tour.title, MAX_LABEL_CHARS - [...mark].length) + mark,
      };
    });
  if (p > 0) rows.push({ name: PREV_ROW, label: labels.prev });
  if (p < pageCount(tours.length) - 1)
    rows.push({ name: NEXT_ROW, label: labels.next });
  rows.push({ name: BACK_ROW, label: labels.back });
  return rows;
}
