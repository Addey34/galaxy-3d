/**
 * OÙ LES ENGINS SE SONT POSÉS OU ÉCRASÉS : la Lune et Mars (lots 6, 9 et 16), Vénus, Titan, Mercure et les petits mondes (lot 17) : `config/landingSites.json` (`pnpm landings:generate`) rendu sous la forme d'un
 * lieu nommé, pour passer par les mêmes chemins que les noms de l'UAI (recherche, `?place=`, noms au sol, visites). Aucun système parallèle :
 * les deux lecteurs du gazetteer (`config/placeObservations`, `ui/gazetteerOverlay`) appellent `withLandingSites`.
 *
 * Ce ne sont PAS des noms de l'UAI : `iauId` vaut 0, comme les noms de la Terre, et le bloc « formations observées » les écarte (le relevé
 * de l'ODE est fait par identifiant UAI).
 */
import type { NamedFeature } from '@/core/gazetteer';
import data from './landingSites.json';

export interface LandingSite {
  readonly name: string;
  readonly lat: number;
  /** Longitude EST, 0 à 360, comme le gazetteer. */
  readonly lon: number;
  /** Jour de l'atterrissage, ou de l'impact, tel que publié : UTC, sauf Zhurong (heure de Pékin, le 14 mai en UTC). */
  readonly date: string;
  readonly source: { readonly label: string; readonly url: string };
  /** Finesse, en mètres par pixel, de l'image régionale qui montre le point ; `null` : la carte de la planète seule. */
  readonly imageM: number | null;
  /** Position lue sur l'image livrée, où l'engin se voit : l'écart au point que publie la table, en mètres. Absent ailleurs. */
  readonly movedM?: number;
  /** Vénus : rayon, en km, du cercle où la source situe l'engin ; `null` : elle ne donne aucune marge. Absent ailleurs. */
  readonly withinKm?: number | null;
  /** Largeur de terrain à cadrer, km, quand `LANDING_FRAME_KM` ne va pas : un petit monde, un cercle de 150 km. */
  readonly frameKm?: number;
}

/** Le code de type d'un site ; l'UAI n'en a pas de tel. */
export const LANDING_SITE_CODE = 'LANDING';

/** Ce qui a frappé sans se poser : un autre type, la même façon d'y plonger. */
export const IMPACT_POINT_CODE = 'IMPACT';

/** Largeur de terrain cadrée autour d'un engin posé, km : lui-même ne mesure que quelques mètres. */
export const LANDING_FRAME_KM = 2;
/** La même, quand une image plus fine que 2 m montre l'engin lui-même (lots 44 et 48), km. La vue montre quatre fois plus large. */
export const LANDER_FRAME_KM = 0.1;
/** Largeur cadrée autour d'un impact sous une image fine, km : un étage de Saturn V a creusé une trentaine de mètres. Sans image fine, celle d'un site. */
export const IMPACT_FRAME_KM = 0.25;

type SitesByBody = Readonly<Record<string, readonly LandingSite[]>>;
const BODIES = data.bodies as SitesByBody;
const IMPACTS = data.impacts as SitesByBody;

export const landingSitesOf = (body: string): readonly LandingSite[] =>
  BODIES[body] ?? [];

/** Où des engins se sont écrasés, exprès ou non. */
export const impactPointsOf = (body: string): readonly LandingSite[] =>
  IMPACTS[body] ?? [];

/** Les noms de l'UAI, les sites et les points d'impact, dans l'ordre que les lecteurs attendent : du plus grand au plus petit. */
export function withLandingSites(
  body: string,
  features: readonly NamedFeature[]
): NamedFeature[] {
  const named = (
    site: LandingSite,
    code: string,
    type: string,
    diameterKm: number
  ): NamedFeature => ({
    name: site.name,
    code,
    type,
    lat: site.lat,
    lon: site.lon,
    diameterKm,
    approved: '',
    origin: '',
    iauId: 0,
  });
  const sites = [
    ...landingSitesOf(body).map((site) =>
      named(
        site,
        LANDING_SITE_CODE,
        'Landing site',
        site.frameKm ??
          (site.imageM === null || site.imageM >= 2
            ? LANDING_FRAME_KM
            : LANDER_FRAME_KM)
      )
    ),
    ...impactPointsOf(body).map((site) =>
      named(
        site,
        IMPACT_POINT_CODE,
        'Impact point',
        site.frameKm ??
          (site.imageM === null ? LANDING_FRAME_KM : IMPACT_FRAME_KM)
      )
    ),
  ];
  if (sites.length === 0) return [...features];
  return [...features, ...sites].sort((a, b) => b.diameterKm - a.diameterKm);
}
