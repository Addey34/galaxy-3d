/**
 * LES SITES D'ATTERRISSAGE DE LA LUNE ET DE MARS (lot 6) : `config/landingSites.json` (`pnpm landings:generate`) rendu sous la forme d'un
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
  /** Jour de l'atterrissage tel que publié : UTC, sauf Zhurong (heure de Pékin, le 14 mai en UTC). */
  readonly date: string;
  readonly source: { readonly label: string; readonly url: string };
  /** Finesse, en mètres par pixel, de l'image régionale qui montre le point ; `null` : la carte de la planète seule. */
  readonly imageM: number | null;
}

/** Le code de type d'un site ; l'UAI n'en a pas de tel. */
export const LANDING_SITE_CODE = 'LANDING';

/** Ce qui a frappé sans se poser : un autre type, la même façon d'y plonger. */
export const IMPACT_POINT_CODE = 'IMPACT';

/** Largeur de terrain cadrée autour d'un engin posé, km : lui-même ne mesure que quelques mètres. */
export const LANDING_FRAME_KM = 2;

const BODIES: Readonly<Record<string, readonly LandingSite[]>> = data.bodies;

const IMPACTS: Readonly<Record<string, readonly LandingSite[]>> = data.impacts;

export const landingSitesOf = (body: string): readonly LandingSite[] =>
  BODIES[body] ?? [];

/** Les engins et les étages de fusée tombés sur ce monde, retrouvés sur des photos. */
export const impactPointsOf = (body: string): readonly LandingSite[] =>
  IMPACTS[body] ?? [];

/** Les noms de l'UAI et les sites, dans l'ordre que les lecteurs attendent : du plus grand au plus petit. */
export function withLandingSites(
  body: string,
  features: readonly NamedFeature[]
): NamedFeature[] {
  const named = (code: string, type: string) => (site: LandingSite) => ({
    name: site.name,
    code,
    type,
    lat: site.lat,
    lon: site.lon,
    diameterKm: LANDING_FRAME_KM,
    approved: '',
    origin: '',
    iauId: 0,
  });
  const sites = [
    ...landingSitesOf(body).map(named(LANDING_SITE_CODE, 'Landing site')),
    ...impactPointsOf(body).map(named(IMPACT_POINT_CODE, 'Impact point')),
  ];
  if (sites.length === 0) return [...features];
  const at = features.findIndex((f) => f.diameterKm < LANDING_FRAME_KM);
  const cut = at < 0 ? features.length : at;
  return [...features.slice(0, cut), ...sites, ...features.slice(cut)];
}
