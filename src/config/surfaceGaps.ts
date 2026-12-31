/**
 * LE RELIEF QUI MANQUE ET LES RÉGIONS QU'ON N'A PAS CUITES, ET POURQUOI (lot 6), LES TEXTURES PLAFONNÉES (lot 22).
 *
 * Module PUR, lu par l'inventaire (`pnpm inventory:gaps`) et par son test, jamais par l'application. Même règle que
 * `shapeModelGaps.ts` : un manque se comble ou s'écrit avec sa raison, et « personne n'a cherché » ne se confond pas avec « rien n'existe ».
 *
 * Où on a cherché : le registre du PDS (`pds.mcp.nasa.gov/api/search`), les tableaux de produits de l'USGS
 * (`fdp.astrogeology.usgs.gov/fdp/{jupiter,saturn,uranus,neptune}/`), DataCite ; pour les textures, en plus : le STAC de l'USGS, les
 * catalogues Trek de la NASA, le programme OPAL de Hubble (MAST), l'archive DARTS de la JAXA.
 */
/** Le jour de la dernière recherche complète. */
export const SEARCHED_ON = '2026-12-31';

const OPAL =
  'la carte du dernier cycle de Hubble (OPAL) ; le programme n’en publie pas de plus fine';
const VOYAGER =
  'carte faite par Galaxy de toutes les images utiles de Voyager 2, seul passage ; le pixel de la meilleure image fixe le palier';
const LORRI = 'carte faite par Galaxy des images de New Horizons, seul passage';
const LUCY =
  'carte faite par Galaxy des images de Lucy ; aucune carte de l’equipe au registre du PDS';
const STOOKE =
  'photomosaique de Stooke, V3.0 ; la reedition PDS4 de septembre 2025 est a l’archive des petits corps du PDS, qui oppose un controle anti-robot';

/** Pourquoi la texture d'un monde s'arrête sous le palier suivant, une fois une source plus fine cherchée. */
export const TEXTURE_CEILINGS: Readonly<Record<string, string>> = {
  jupiter: OPAL,
  saturn: OPAL,
  uranus: OPAL,
  neptune: OPAL,
  miranda: VOYAGER,
  ariel: VOYAGER,
  umbriel: VOYAGER,
  titania: VOYAGER,
  oberon: VOYAGER,
  proteus: VOYAGER,
  nix: LORRI,
  hydra: LORRI,
  dinkinesh: LUCY,
  donaldjohanson: LUCY,
  deimos: STOOKE,
  ida: STOOKE,
  steins: STOOKE,
  itokawa:
    'photomosaique de Stooke ; aucune carte globale plus fine a l’archive DARTS de la JAXA ni au registre du PDS',
  ceres:
    'les mosaiques plus fines (LAMO et 59 pixels par degre) sont servies de pres en tuiles ; en carte du globe elles noircissent ou brulent les poles, la lumiere du jour des photos n’y est pas corrigee (essaye le 2026-12-31)',
  iapetus:
    'la mosaique de 803 m de l’USGS ; rien de plus fin au STAC ni au registre du PDS',
  mimas:
    'la mosaique DLR de 216 m ; les cartes du modele SPC sont a l’archive des petits corps du PDS, qui oppose un controle anti-robot',
  phoebe:
    'la carte de 233 m de l’equipe des cameras ; les cartes du modele SPC sont a l’archive des petits corps du PDS, qui oppose un controle anti-robot',
  hyperion:
    'carte faite par Galaxy de cinquante-deux images de Cassini ; aucune carte publiee, la lune culbute',
  pallas: 'carte faite par Galaxy d’images du VLT : aucune sonde n’y est allee',
  lutetia:
    'carte faite par Galaxy des images de Rosetta, seul passage ; aucune carte publiee comme donnee',
  arrokoth:
    'carte d’albedo publiee avec le modele de 2024, tiree des images les mieux resolues du seul passage',
  'tempel-1': 'mosaique livree avec le modele de forme par ses auteurs',
  'hartley-2': 'mosaique livree avec le modele de forme par ses auteurs',
  'churyumov-gerasimenko':
    'atlas fait par Galaxy de vingt-deux images de Rosetta ; aucune carte publiee comme donnee',
};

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
  { body: 'iapetus', reason: 'announced-never-released', detail: SCHENK },
  ...['miranda', 'ariel', 'titania', 'triton'].map((body) => ({
    body,
    reason: 'announced-never-released' as const,
    detail: `${SCHENK}, 25 a 45 % de la surface`,
  })),
  ...['ganymede', 'callisto', 'umbriel', 'oberon'].map((body) => ({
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
  {
    body: 'io',
    place: 'tout le globe',
    detail:
      'la mosaique Galileo et Voyager de 1 km est la plus fine PLACEE au catalogue de Trek ; les vues rapprochees de Galileo n’y sont pas (cherche le 2026-12-31)',
  },
  {
    body: 'ganymede',
    place: 'tout le globe',
    detail:
      'une mosaique de 359 m existe au catalogue de Trek, ses droits ne sont pas ecrits comme libres : non reprise',
  },
  {
    body: 'callisto',
    place: 'tout le globe',
    detail:
      'rien de plus fin que la mosaique de 1 km au catalogue de Trek ni au STAC de l’USGS (cherche le 2026-12-31)',
  },
  {
    body: 'enceladus',
    place: 'tout le globe',
    detail:
      'la mosaique de 100 m servie ici est la plus fine de son catalogue Trek (cherche le 2026-12-31)',
  },
  {
    body: 'ceres',
    place: 'tout le globe',
    detail:
      'la mosaique LAMO servie ici est la plus fine de son catalogue Trek (cherche le 2026-12-31)',
  },
  {
    body: 'pluto',
    place: 'lieux de Pluton et de Charon',
    detail:
      'aucun catalogue Trek pour ces deux mondes ; les mosaiques de 300 m de l’USGS sont les plus fines placees (cherche le 2026-12-31)',
  },
  {
    body: 'mercury',
    place: 'relief des dix lieux vus de pres',
    detail:
      'leurs modeles de terrain ne sont servis qu’en images etirees sur 8 bits, sans echelle ; seul « near Dali » a des metres (60 m), jeu isole non repris',
  },
  {
    body: 'titan',
    place: 'le reste du globe au radar',
    detail:
      'la mosaique radar laisse des trous et des bandes de grain tres inegal : cuite sur sept lieux nommes, la carte de la camera ailleurs',
  },
  {
    body: 'moon',
    place: 'puits de la mer de la Tranquillite et des collines de Marius',
    detail:
      'l’ortho-image du LROC existe (2 m et 4 m) mais ne porte aucune donnee DANS le puits : on n’y verrait qu’une tache grise (cuite puis retiree le 2026-12-31)',
  },
  {
    body: 'mars',
    place: 'dunes du cratere Russell',
    detail:
      'les deux ortho-images HiRISE du site s’ecartent de neuf pixels de leur etiquette en longitude : refusees par la garde de placement',
  },
  {
    body: 'mars',
    place: 'coeur du delta d’Eberswalde',
    detail:
      'ortho-image de 2006 (PSP_001336_1560) sans date de prise de vue lisible a ce jour : l’archive ne la sert plus, le STAC y met une date bouche-trou ; livre : le bord est',
  },
];
