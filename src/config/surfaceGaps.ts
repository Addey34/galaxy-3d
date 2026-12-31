/**
 * LE RELIEF QUI MANQUE ET LES RÉGIONS QU'ON N'A PAS CUITES, ET POURQUOI (lot 6, recherche du 2026-12-30).
 *
 * Module PUR, lu par l'inventaire (`pnpm inventory:gaps`) et par son test, jamais par l'application. Même règle que
 * `shapeModelGaps.ts` : un manque se comble ou s'écrit avec sa raison, et « personne n'a cherché » ne se confond pas avec « rien n'existe ».
 *
 * Où on a cherché : le registre du PDS (`pds.mcp.nasa.gov/api/search`), les tableaux de produits de l'USGS
 * (`fdp.astrogeology.usgs.gov/fdp/{jupiter,saturn,uranus,neptune}/`), DataCite.
 */
export type ReliefGapReason =
  | 'no-solid-surface'
  | 'published-behind-manual-download'
  | 'announced-never-released'
  | 'no-published-relief';

export interface ReliefGap {
  readonly body: string;
  readonly reason: ReliefGapReason;
  readonly detail: string;
}

const SPC = (name: string, extra = ''): string =>
  `${name} SPC Shape Model${extra} and Assessment Products V1.0, archive des petits corps du PDS (sbnarchive.psi.edu), qui oppose un controle anti-robot : a telecharger a la main`;
const SCHENK =
  'topographie stereo de Schenk, marquee « Unreleased » au tableau de l’USGS';

export const RELIEF_GAPS: readonly ReliefGap[] = [
  ...['jupiter', 'saturn', 'uranus', 'neptune'].map((body) => ({
    body,
    reason: 'no-solid-surface' as const,
    detail: 'planete gazeuse ou de glaces, aucun sol',
  })),
  {
    body: 'tethys',
    reason: 'published-behind-manual-download',
    detail: SPC('Tethys', 's'),
  },
  {
    body: 'dione',
    reason: 'published-behind-manual-download',
    detail: SPC('Dione', 's'),
  },
  {
    body: 'rhea',
    reason: 'published-behind-manual-download',
    detail: SPC('Rhea'),
  },
  {
    body: 'phoebe',
    reason: 'published-behind-manual-download',
    detail: SPC('Phoebe'),
  },
  {
    body: 'titan',
    reason: 'published-behind-manual-download',
    detail:
      'Corlies et al. 2017, 4 pixels par degre, CC0, doi 10.7298/m4dv-gv95 : le depot de Cornell oppose un controle anti-robot ; interpole depuis 9 % de sol mesure',
  },
  {
    body: 'io',
    reason: 'no-published-relief',
    detail:
      'White et al. 2014 (stereo, 75 % de la surface) est cite par l’USGS sans adresse de fichier ; le jeu de Dryad 10.5061/dryad.b8gtht7k6 ne porte que les grandes longueurs d’onde',
  },
  { body: 'iapetus', reason: 'announced-never-released', detail: SCHENK },
  ...['miranda', 'ariel', 'titania', 'triton'].map((body) => ({
    body,
    reason: 'announced-never-released' as const,
    detail: `${SCHENK}, 25 a 45 % de la surface`,
  })),
  ...['europa', 'ganymede', 'callisto', 'umbriel', 'oberon'].map((body) => ({
    body,
    reason: 'no-published-relief' as const,
    detail:
      'aucun modele global, ni au registre du PDS ni au tableau de l’USGS',
  })),
];

export interface RegionGap {
  readonly body: string;
  readonly place: string;
  readonly detail: string;
}

/** Les lieux demandés par la file dont aucune image régionale n'a été cuite. */
export const REGION_GAPS: readonly RegionGap[] = [
  {
    body: 'moon',
    place: 'Surveyor 6 (Sinus Medii)',
    detail:
      'aucune mosaique NAC controlee ni ortho-image de ce site a l’archive du LROC',
  },
  {
    body: 'moon',
    place: 'GRAIL A et B (points d’impact)',
    detail:
      'l’ortho-image existe (NAC_DTM_GRAIL, 6 m par pixel) mais aucune trace ne s’y voit au point publie (regarde le 2026-12-31)',
  },
  {
    body: 'moon',
    place: 'les autres points d’impact',
    detail:
      'aucune ortho-image a l’adresse attendue des produits NAC_DTM du LROC ; livrees : Ranger 9 et les etages d’Apollo 13, 15 et 17',
  },
  {
    body: 'mars',
    place: 'poles',
    detail:
      'la calotte redonne la mosaique Viking du globe sans ses stries ; des images plus fines manquent : la glace change avec la saison, il les faut datees',
  },
  {
    body: 'venus',
    place: 'poles',
    detail:
      'le Soleil n’y monte jamais a plus de 3 degres : le sol est noir a l’ecran, une calotte n’y montrerait rien (essaye le 2026-12-30)',
  },
  {
    body: 'pluto',
    place: 'poles Sud de Pluton et de Charon',
    detail:
      'dans la nuit au passage de New Horizons : aucune image, une calotte n’y montrerait qu’un aplat',
  },
  {
    body: 'mars',
    place: 'Valles Marineris hors de Melas',
    detail:
      'la mosaique CTX de 5 m du Murray Lab y est, en feuilles de 1,8 Go chacune ; la carte CTX de l’USGS s’arrete a 20 m. Gros telechargement : attend un accord',
  },
  {
    body: 'mars',
    place: 'point d’atterrissage d’Opportunity',
    detail:
      'juste hors du bord de l’ortho-image HiRISE du cratere Victoria, seule publiee dans le secteur',
  },
];
