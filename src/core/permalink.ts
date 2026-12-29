import { eclipseFromPathname } from './eclipsePages';
import { splitLocalePath, withLocalePrefix } from './localePath';
import {
  decodeFieldChanges,
  decodeLayerChanges,
  decodeSceneChanges,
  encodeFieldChanges,
  encodeLayerChanges,
  encodeSceneChanges,
  type LayerChange,
  type SceneChange,
} from './viewState';

/** Etat partageable de l'application, encode dans la query string. */
type PermalinkMode = 'educ' | 'explo';

export interface PermalinkViewAngles {
  /** Rotation horizontale autour de la cible, en degrés (périodique, toute valeur réelle). */
  azimuthDeg: number;
  /** Rotation verticale autour de la cible, en degrés (bornée par OrbitControls à l'application). */
  polarDeg: number;
  /** Distance caméra → cible, en unités scène (bornée par OrbitControls à l'application). */
  distance: number;
}

export interface PermalinkState {
  mode?: PermalinkMode;
  body?: string;
  date?: Date;
  /**
   * Cadrage caméra exact (azimut/polaire/distance) — optionnel : n'existe que si l'utilisateur
   * a explicitement partagé une vue précise (bouton Partager). Sans lui, l'ouverture d'un
   * permalien retombe sur le cadrage par défaut du corps sélectionné.
   */
  view?: PermalinkViewAngles;
  /**
   * Une formation NOMMÉE du corps (lot 55) : la caméra se tourne vers elle une fois le corps
   * atteint. Lue à l'ouverture seulement, jamais réécrite : c'est l'adresse qu'ouvrent les pages
   * des grands lieux.
   */
  place?: string;
  /**
   * Une visite guidée à LANCER à l'ouverture (lot 58) : c'est l'adresse qu'imprime une fiche
   * d'activité, pour qu'une classe ouvre la scène d'un lien. Même statut que `place` : lue une
   * fois, jamais réécrite. Seule la FORME est validée ici (kebab-case, comme les identifiants du
   * registre) ; une visite inconnue ne lance rien (`TourPlayer.start`).
   */
  tour?: string;
  /**
   * Un préréglage d'affichage à APPLIQUER à l'ouverture (lot 59). Même statut que `tour` : lu une
   * fois, jamais réécrit, puisque le tableau des Réglages ne persiste rien. Seule la forme est
   * validée ; un préréglage inconnu ne change rien (`ui/orbitOptions.ts`).
   */
  preset?: string;
  /**
   * Ce que le tableau « Dans la scène » montre de DIFFÉRENT de la règle de départ (lot 60). Écrit
   * par le seul bouton Partager, comme la caméra ; lu à l'ouverture, jamais réécrit ensuite.
   */
  scene?: SceneChange[];
  /** L'état de chaque couche météo au moment du partage, absolu (lot 60). Même statut que `scene`. */
  layers?: LayerChange[];
  /** Les catégories du champ de petits corps ÉTEINTES (lot 61) ; le champ démarre entier. */
  field?: LayerChange[];
}

// `place` y figure pour être EFFACÉ à la réécriture : c'est une ouverture (lot 55), et l'adresse qui
// suit ne doit plus la porter, sans quoi elle survivrait à un changement de corps.
const PERMALINK_KEYS = [
  'mode',
  'body',
  'date',
  'az',
  'pol',
  'dist',
  'place',
  'tour',
  'preset',
  'scene',
  'layers',
  'field',
] as const;

/**
 * Longueur maximale d'un nom de formation lu dans l'adresse. Le plus long des noms livrés en a 51
 * (« Mers intérieures de la côte occidentale de l'Écosse », un nom de la Terre, mesuré le
 * 2026-10-17) ; au-delà de 100, l'adresse est ignorée plutôt que crue.
 */
const MAX_PLACE_LENGTH = 100;

function parseDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return undefined;
  return new Date(timestamp);
}

function parseFiniteNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function parsePlace(value: string | null): string | undefined {
  const place = value?.trim();
  return place && place.length <= MAX_PLACE_LENGTH ? place : undefined;
}

function parseTour(value: string | null): string | undefined {
  const tour = value?.trim();
  return tour && tour.length <= 64 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(tour)
    ? tour
    : undefined;
}

function nonEmpty<T>(list: T[]): T[] | undefined {
  return list.length > 0 ? list : undefined;
}

function parseView(params: URLSearchParams): PermalinkViewAngles | undefined {
  const azimuthDeg = parseFiniteNumber(params.get('az'));
  const polarDeg = parseFiniteNumber(params.get('pol'));
  const distance = parseFiniteNumber(params.get('dist'));
  // Les trois valeurs doivent être présentes ensemble : un sous-ensemble partiel ne
  // permettrait pas de reconstruire un cadrage cohérent.
  if (
    azimuthDeg === undefined ||
    polarDeg === undefined ||
    distance === undefined
  )
    return undefined;
  if (distance <= 0) return undefined;
  return { azimuthDeg, polarDeg, distance };
}

/**
 * Corps nommé par le CHEMIN, s'il en nomme un — `/jupiter` → `jupiter`.
 *
 * Les pages d'atterrissage par corps sont de vrais fichiers statiques (`dist/jupiter/index.html`),
 * pas des routes : Firebase les sert avant la réécriture SPA. Elles ne peuvent donc pas porter
 * `?body=` dans leur URL, et un script en ligne pour le faire est exclu — la CSP du projet est
 * `script-src 'self'` sans `unsafe-inline`. Le chemin devient donc une source d'état à part
 * entière, lue ici plutôt que dans un cas particulier côté interface.
 *
 * Un seul segment, insensible à la casse, et validé contre le catalogue : tout le reste
 * (`/privacy.html`, `/`, une faute de frappe) ne nomme aucun corps et ne change rien. Un segment
 * de langue en tête ne compte pas : `/fr/moon/` est la page française de la Lune
 * (`core/localePath.ts`).
 */
export function bodyFromPathname(
  pathname: string,
  validBodies: ReadonlySet<string>
): string | undefined {
  const { segments } = splitLocalePath(pathname);
  if (segments.length !== 1) return undefined;
  const candidate = segments[0]?.trim().toLowerCase();
  return candidate !== undefined && validBodies.has(candidate)
    ? candidate
    : undefined;
}

/**
 * CHEMIN que l'URL doit porter pour un corps sélectionné — le pendant en écriture de
 * `bodyFromPathname`.
 *
 * Jusqu'ici le chemin n'était que LU : ouvrir `/jupiter/` ciblait Jupiter, mais naviguer
 * ensuite vers Titan écrivait `?body=titan` sur ce même chemin, et l'adresse finissait par
 * décrire un corps qu'on ne regardait plus. En l'écrivant, chaque corps a l'adresse indexable
 * qui lui appartient déjà, sans rechargement : `?body=` devient alors redondant et
 * `serializePermalink` l'omet de lui-même.
 *
 * Deux choix qui méritent d'être dits :
 *
 *   - **Le slash final n'est pas décoratif.** Les pages sont servies en `/jupiter/` (c'est la
 *     forme du sitemap) et `/jupiter` répond 301 vers elle — mesuré en production. Écrire la
 *     forme sans slash ferait payer une redirection à chaque rechargement et à chaque partage.
 *   - **La vue d'ensemble est `/`, pas `/all`.** `/` EST déjà la vue globale : c'est l'URL
 *     canonique de `index.html` et la seule que le sitemap annonce. `/all` répondrait bien
 *     (la réécriture SPA sert `index.html` pour tout chemin d'un segment) mais créerait une
 *     seconde adresse pour un contenu identique — exactement ce que le canonique existe pour
 *     éviter, et une URL qu'aucun sitemap ne mentionne.
 */
export function pathnameForBody(
  body: string | null | undefined,
  validBodies: ReadonlySet<string>,
  /**
   * Le chemin courant, dont la LANGUE se garde : depuis `/fr/moon/`, choisir Titan écrit
   * `/fr/titan/`, qui existe. La vue d'ensemble reste `/` : aucune page `/fr/` n'est générée.
   */
  currentPathname = ''
): string {
  if (!body) return '/';
  const candidate = body.trim().toLowerCase();
  return validBodies.has(candidate)
    ? withLocalePrefix(
        splitLocalePath(currentPathname).prefix,
        `/${candidate}/`
      )
    : '/';
}

export function parsePermalink(
  search: string,
  validBodies: ReadonlySet<string>,
  pathname = ''
): PermalinkState {
  const params = new URLSearchParams(search);
  const modeValue = params.get('mode');
  const bodyValue = params.get('body')?.trim().toLowerCase();
  // La QUERY primait déjà et continue de primer : depuis `/jupiter`, naviguer vers Titan écrit
  // `?body=titan` et c'est bien Titan qu'un lien partagé doit rouvrir. Le chemin n'est qu'un
  // défaut, pour la page d'atterrissage elle-même.
  const pathBody = bodyFromPathname(pathname, validBodies);

  return {
    mode: modeValue === 'educ' || modeValue === 'explo' ? modeValue : undefined,
    body:
      bodyValue === 'overview' ||
      (bodyValue !== undefined && validBodies.has(bodyValue))
        ? bodyValue
        : pathBody,
    date: parseDate(params.get('date')),
    view: parseView(params),
    place: parsePlace(params.get('place')),
    tour: parseTour(params.get('tour')),
    preset: parseTour(params.get('preset')),
    scene: nonEmpty(decodeSceneChanges(params.get('scene'))),
    layers: nonEmpty(decodeLayerChanges(params.get('layers'))),
    field: nonEmpty(decodeFieldChanges(params.get('field'))),
  };
}

/**
 * LA DATE QUE L'ADRESSE DEMANDE, AVANT MÊME QUE LA SCÈNE N'EXISTE.
 *
 * Depuis le lot 17C, le service ne charge que la fenêtre d'éphéméride dont la scène a besoin :
 * démarrer à aujourd'hui puis sauter à la date du lien ferait donc charger DEUX fenêtres, et
 * la seconde arrive pendant que la première image se rend, c'est-à-dire au pire moment.
 * Mesuré sur le build avant correction, page d'éclipse `/eclipse/2026-08-12/` : **8,4 secondes**
 * après la disparition du loader avant que la date demandée ne s'applique, les requêtes
 * partant par vagues de six entre deux images chargées. En démarrant à la bonne date, il n'y a
 * plus de saut du tout.
 *
 * Pure : elle lit deux chaînes, jamais `window`. La couche de composition la lui passe.
 */
export function requestedSceneDate(
  pathname: string,
  search: string
): Date | null {
  const fromQuery = parseDate(new URLSearchParams(search).get('date'));
  if (fromQuery) return fromQuery;
  // Une page d'éclipse porte sa date dans le CHEMIN (la CSP interdit de la transmettre par un
  // script en ligne), et c'est le lien le plus partagé du site.
  return eclipseFromPathname(pathname)?.date ?? null;
}

/**
 * LES MONDES QUE L'ADRESSE NOMME ET QUE LE CATALOGUE DU DÉMARRAGE IGNORE : la page d'un corps, `?body=`, ou le tableau de scène d'un
 * lien partagé. Ce sont des mondes tardifs, ou des fautes de frappe ; l'index des mondes tardifs tranche (`config/worldsOnDemand.ts`).
 * Une page d'un autre genre (`/eclipse/…/`, `/missions/…/`) a plusieurs segments ou n'est pas l'application : elle ne nomme personne.
 */
export function requestedAbsentBodies(
  pathname: string,
  search: string,
  known: ReadonlySet<string>
): string[] {
  const params = new URLSearchParams(search);
  const { segments } = splitLocalePath(pathname);
  const names = [
    params.get('body')?.trim().toLowerCase(),
    segments.length === 1 ? segments[0] : undefined,
    ...(decodeSceneChanges(params.get('scene')) ?? []).map(({ name }) => name),
  ];
  return [...new Set(names)].filter(
    (name): name is string =>
      name !== undefined &&
      name !== 'overview' &&
      /^[a-z0-9-]+$/.test(name) &&
      !known.has(name)
  );
}

export function formatPermalinkDate(date: Date): string {
  return new Date(Math.floor(date.getTime() / 1000) * 1000)
    .toISOString()
    .replace('.000Z', 'Z');
}

/** Arrondit à une précision compacte pour l'URL sans perte perceptible sur le cadrage. */
function roundForUrl(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Arrondit à N CHIFFRES SIGNIFICATIFS plutôt qu'à N décimales fixes : la distance caméra en
 * explo peut être minuscule (quelques dix-millièmes d'unité scène, cf. `exploMinDistance`) —
 * un arrondi à décimales fixes l'aurait tronquée à ~0 et fait retomber le cadrage restauré sur
 * la borne minimale (constaté visuellement : la caméra rouvrait bien plus proche que partagée).
 */
function roundSignificant(value: number, digits: number): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  return Number(value.toPrecision(digits));
}

export function serializePermalink(
  state: PermalinkState,
  currentSearch = '',
  pathname = ''
): string {
  const params = new URLSearchParams(currentSearch);
  for (const key of PERMALINK_KEYS) params.delete(key);

  if (state.mode) params.set('mode', state.mode);
  // `?body=` est REDONDANT quand le chemin nomme déjà ce corps : sans cette omission, ouvrir
  // `/jupiter` réécrivait aussitôt l'URL en `/jupiter?body=jupiter` — deux URL pour un même
  // contenu (ce que le canonique est censé éviter) et une adresse qui a l'air cassée.
  // `?body=overview` est redondant de la même façon dès que le chemin ne nomme aucun corps :
  // la racine EST la vue d'ensemble. Sans cette omission, revenir au global depuis `/jupiter/`
  // écrivait `/?body=overview`, soit une adresse qui affirme deux fois la même chose et qui
  // n'est pas celle du sitemap.
  const pathNamesABody =
    state.body !== undefined &&
    bodyFromPathname(pathname, new Set([state.body])) === state.body;
  // Testé sur la RACINE elle-même, et non via `bodyFromPathname` : cette fonction demande la
  // liste des corps valides, que la sérialisation n'a pas. Interrogée avec le seul `overview`,
  // elle répond « aucun corps » pour `/jupiter/` aussi — ce qui aurait supprimé un `body=`
  // parfaitement utile depuis une page de corps.
  const isRootPath = pathname.trim() === '' || pathname.trim() === '/';
  const overviewOnRoot = state.body === 'overview' && isRootPath;
  if (state.body && !pathNamesABody && !overviewOnRoot)
    params.set('body', state.body);
  if (state.date) params.set('date', formatPermalinkDate(state.date));
  if (state.view) {
    params.set('az', String(roundForUrl(state.view.azimuthDeg, 1)));
    params.set('pol', String(roundForUrl(state.view.polarDeg, 1)));
    params.set('dist', String(roundSignificant(state.view.distance, 6)));
  }

  if (state.scene && state.scene.length > 0)
    params.set('scene', encodeSceneChanges(state.scene));
  if (state.layers && state.layers.length > 0)
    params.set('layers', encodeLayerChanges(state.layers));
  if (state.field && state.field.length > 0)
    params.set('field', encodeFieldChanges(state.field));

  const query = params.toString();
  return query ? `?${query}` : '';
}
