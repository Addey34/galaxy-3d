/**
 * Structures d'anneaux PUBLIÉES (GAL-PLANETARY-RINGS-001). Une bande est une ligne d'un tableau publié, recopiée
 * telle quelle (frontière médiane et largeur, ou bornes interne et externe, en km, profondeur optique normale) ;
 * aucune valeur n'est choisie pour l'esthétique. Le moteur d'anneaux de Saturne les dessine (`createRingLayer`,
 * `createRingMaterial`) : seule la SOURCE de la carte d'opacité change (`core/ringProfile`, 1 - exp(-tau)).
 *
 * Source des bandes : tables du Nœud Anneaux du PDS, relues en HTML BRUT le 2026-12-06
 * (pds-rings.seti.org/uranus/uranus_rings_table.html, /neptune/neptune_rings_table.html, /jupiter/jupiter_rings_table.html),
 * qui citent Nicholson et al. 2018 (Uranus), Porco et al. 1995 et de Pater et al. 2018 (Neptune), de Pater et al. 2018
 * et Burns et al. 1999 (Jupiter). Les rayons de référence des planètes sont ceux du catalogue (1 bar).
 *
 * Trois sortes de nombres, jamais mêlées :
 *  - PUBLIÉ : la valeur du tableau ;
 *  - BORNE ou FOURCHETTE : le tableau donne un « < » ou « a à b » ; la valeur dessinée est alors un PARAMÈTRE DE
 *    REPRÉSENTATION, marqué `tauKind` (borne supérieure, milieu de fourchette, borne basse) ;
 *  - `reflectance` : la réflectance de la matière, paramètre de représentation, PAS une mesure reprise ici.
 *
 * Hauméa (2026-12-26) n'est pas dans ces tables : son anneau vient de l'occultation du 21 janvier 2017 (`HAUMEA_OCCULTATION`).
 */
import type { RingBand, RingProfileSpan } from '@/core/ringProfile';

/**
 * Plus petite opacité que la représentation ACTUELLE (carte d'alpha 8 bits) peut porter (1/255). C'est une limite de
 * quantification et de représentation, PAS une limite physique de visibilité : ces anneaux ont été vus par des
 * instruments (longues poses, contre-jour, diffusion vers l'avant), que cette carte ne modélise pas. Une structure dont la bande la plus opaque reste au-dessous
 * n'est PAS instanciée : un maillage qui ne peint aucun pixel coûterait un programme de nuanceur et de la mémoire pour rien
 * (mesuré par la CI : un anneau sur Jupiter faisait passer `jupiter-educ` de 15 à 16 programmes, au-dessus de son plafond).
 * Rien n'est éclairci pour franchir ce seuil : la donnée reste dans la structure, dite dans les légendes.
 */
export const DISPLAY_OPACITY_FLOOR = 1 / 255;

export type TauKind =
  | 'published'
  | 'upper-bound'
  | 'range-midpoint'
  | 'range-low'
  /** Déduite de l'opacité mesurée sous une inclinaison connue. */
  | 'from-slant-opacity';

export interface PublishedRingBand extends RingBand {
  /** Nom de la ligne du tableau. */
  readonly feature: string;
  readonly tauKind: TauKind;
}

export interface RingStructure {
  readonly id: string;
  /** Rayon de référence de la planète, km (le même que la fiche du corps). */
  readonly planetRadiusKm: number;
  /** Disque dessiné. */
  readonly span: RingProfileSpan;
  /** Réflectance constante de la matière (paramètre de représentation, voir `reflectanceNote`). */
  readonly reflectance: number;
  readonly reflectanceNote: string;
  /** Page du tableau et publications citées. */
  readonly sources: readonly { readonly label: string; readonly url: string }[];
  readonly bands: readonly PublishedRingBand[];
  /** Ce que le disque ne dessine PAS, dit tel quel (clés de phrases `ring.*`). */
  readonly notDrawn: readonly string[];
  /**
   * Anneau de POUSSIÈRE rendu par diffusion angulaire (GAL-DUST-RINGS-001) au lieu d'une opacité : la lumière diffusée
   * vient d'une table publiée de la fonction de phase (`core/ringScattering`), `table` est son identifiant. Une telle
   * structure est dessinable même si 1 - exp(-tau) est sous le seuil de 1/255 : ce n'est pas une opacité.
   */
  readonly scattering?: { readonly table: string };
  /**
   * Anneau dense dessiné depuis un profil d'opacité MESURÉ (`components/celestial/denseRing`), pas depuis les bandes du
   * tableau : elles ne disent alors que l'étendue de chaque région.
   */
  readonly measured?: {
    readonly profile: string;
    /** Presque transparent (Quaoar) : une vignette ne le montrerait pas. */
    readonly faint?: boolean;
    /** Plusieurs anneaux étroits et sombres (Chariklo, Chiron) : trop fins pour une vignette, et la fiche en parle au pluriel ; `changing` : ils changent, et leur clarté est supposée (Chiron). */
    readonly several?: true | 'changing';
  };
  /** Composantes publiées que le disque ne dessine pas faute de modèle de diffusion justifié (bande + raison). */
  readonly undrawn?: readonly (PublishedRingBand & {
    readonly reason: string;
  })[];
}

/** Ligne « frontière médiane + largeur » du PDS. */
const centred = (
  feature: string,
  mid: number,
  width: number,
  tau: number,
  tauKind: TauKind = 'published'
): PublishedRingBand => ({
  feature,
  innerKm: mid - width / 2,
  outerKm: mid + width / 2,
  tau,
  tauKind,
});

/** Ligne « bornes » du PDS. */
const bounded = (
  feature: string,
  innerKm: number,
  outerKm: number,
  tau: number,
  tauKind: TauKind = 'published'
): PublishedRingBand => ({ feature, innerKm, outerKm, tau, tauKind });

export const SATURN_RINGS: RingStructure = {
  id: 'saturn',
  planetRadiusKm: 60268,
  // Le profil de Voyager 2 (`ringProfileSaturn.json`) : du vide sous l'anneau C au vide au-delà de l'anneau F.
  span: { innerKm: 74395, outerKm: 141005 },
  reflectance: 0.5,
  reflectanceNote:
    'inutilisée : la luminosité vient des mesures de Hubble (`ringPhotometry`), pas d’une réflectance',
  sources: [
    {
      label:
        'Voyager 2 PPS, occultation de delta Scorpii (PDS Ring-Moon Systems Node, VG_2801)',
      url: 'https://pds-rings.seti.org/ringocc/',
    },
    {
      label: 'Salo et French 2010 (luminosité par Hubble)',
      url: 'https://doi.org/10.1016/j.icarus.2010.07.002',
    },
    {
      label: 'PDS Ring-Moon Systems Node, Saturn rings (Colwell et al. 2009)',
      url: 'https://pds-rings.seti.org/saturn/saturn_rings_table.html',
    },
  ],
  // Le tableau donne des fourchettes ; le rendu ne lit pas ces profondeurs, il lit le profil mesuré.
  bands: [
    bounded('C Ring', 74491, 91975, 0.2, 'range-midpoint'),
    bounded('B Ring', 91975, 117500, 2.7, 'range-midpoint'),
    bounded('Cassini Division', 117500, 122050, 0.1, 'range-midpoint'),
    bounded('A Ring', 122050, 136770, 0.7, 'range-midpoint'),
    bounded('F Ring', 139826, 140612, 0.105, 'range-midpoint'),
  ],
  measured: { profile: 'saturn' },
  notDrawn: ['ring.dust', 'ring.eccentric'],
};

export const URANUS_RINGS: RingStructure = {
  id: 'uranus',
  planetRadiusKm: 25559,
  span: { innerKm: 26800, outerKm: 52400 },
  reflectance: 0.05,
  reflectanceNote:
    'matière très sombre ; valeur de représentation, non reprise d’une mesure',
  sources: [
    {
      label: 'PDS Ring-Moon Systems Node, Uranus rings (Nicholson et al. 2018)',
      url: 'https://pds-rings.seti.org/uranus/uranus_rings_table.html',
    },
    {
      label: 'Showalter et Lissauer 2006, Science 311, 973',
      url: 'https://doi.org/10.1126/science.1122882',
    },
  ],
  bands: [
    centred('Zeta CC', 30863, 8050, 0.0001),
    centred('Zeta C', 36639, 2960, 0.0005),
    centred('dust sheet', 38440, 23200, 0.005),
    centred('Zeta', 39600, 3500, 0.0045),
    centred('Six', 41838, 1.53, 0.3),
    centred('Five', 42234, 2.28, 0.5),
    centred('Four', 42571, 2.33, 0.3),
    centred('Alpha-4', 43027, 3353, 0.002),
    centred('Alpha', 44718, 8.46, 0.4),
    centred('Beta-Alpha', 44879, 312, 0.002),
    centred('Beta', 45661, 9.49, 0.3),
    centred('Eta C', 47201, 40, 0.02),
    centred('Eta', 47176, 1.6, 0.4),
    centred('Gamma', 47627, 2.15, 0.3),
    centred('Delta C', 48289, 15, 0.03),
    centred('Delta', 48300, 4.6, 0.5),
    centred('Lambda C', 49936, 3.1, 0.15),
    centred('Lambda', 50024, 2.3, 0.1),
    // Epsilon : le tableau donne « 0.5 to 2.3 » (l'anneau est excentrique, la profondeur varie le long de son tour).
    centred('Epsilon', 51149, 58.1, 1.4, 'range-midpoint'),
  ],
  notDrawn: ['ring.nu-mu', 'ring.eccentric', 'ring.uranus-dust'],
};

/**
 * L'éclat des anneaux de Neptune : largeur équivalente normale (I/F normal intégré sur le rayon, en mètres) mesurée par le télescope
 * Webb le 12 juillet 2022 à 1,4 micromètre, le filtre le plus proche de ce que voit un œil (Hedman et al. 2025, tableau 3). Le
 * Verrier, Lassell et Arago n'y sont pas séparés : un seul nombre pour les trois.
 */
export const NEPTUNE_BRIGHTNESS = {
  adamsM: 13.16,
  leVerrierToAragoM: 29.99,
  phaseDeg: 1.8,
} as const;

/**
 * Les deux arcs de l'anneau d'Adams vus à chaque observation depuis 1984. Longitude de Fraternité relevée par Voyager 2 et mouvement
 * moyen : Souami et al. 2022, qui l'ont retrouvée en 2016 ; `ringArcs.test.ts` rejoue leur mesure. Éclat : la même étude, à 2,2
 * micromètres. Égalité est double, et l'écart publié (tableau du PDS) est celui de sa partie arrière ; sa longueur est celle d'un
 * site de résonance avec Galatée, qu'elle ne dépasse guère. Liberté et Courage avaient disparu en 2009 : elles ne sont pas ici.
 */
export const NEPTUNE_ARCS = {
  motion: {
    longitudeDeg: 251.88,
    epoch: Date.UTC(1989, 7, 18, 12),
    degPerDay: 820.11178,
  },
  /** Première détection : l'étoile cachée du 22 juillet 1984. */
  since: Date.UTC(1984, 6, 22),
  /** Les arcs sont dans l'anneau d'Adams, seul au-delà de ce rayon. */
  innerKm: 60_000,
  tau: 0.1,
  widthM: 15_000,
  arcs: [
    { name: 'Fraternité', aheadDeg: 0, lengthDeg: 9.6, brightnessM: 84 },
    { name: 'Égalité', aheadDeg: 10.7, lengthDeg: 4.186, brightnessM: 76 },
  ],
} as const;

export const NEPTUNE_RINGS: RingStructure = {
  id: 'neptune',
  planetRadiusKm: 24764,
  // L'anneau d'Adams tient en deux pas de 7,5 km, et le profil sous la largeur de texture d'un téléphone (4096). Du vide au-delà : le
  // bord du disque est un polygone, dont les côtés passent 19 km à l'intérieur du cercle, plus que la largeur de l'anneau.
  span: { innerKm: 40988, outerKm: 63098 },
  reflectance: 0.05,
  reflectanceNote:
    'inutilisée : la luminosité vient des mesures du télescope Webb (`config/measuredRing`), pas d’une réflectance',
  sources: [
    {
      label:
        'PDS Ring-Moon Systems Node, Neptune rings (Porco et al. 1995 ; de Pater et al. 2018)',
      url: 'https://pds-rings.seti.org/neptune/neptune_rings_table.html',
    },
    {
      label: 'de Pater et al. 2018, The rings of Neptune',
      url: 'https://doi.org/10.1017/9781316286791.005',
    },
    {
      label: 'Hedman et al. 2025 (éclat, télescope Webb)',
      url: 'https://arxiv.org/abs/2506.18650',
    },
    {
      label: 'Souami et al. 2022 (arcs)',
      url: 'https://arxiv.org/abs/2110.12669',
    },
  ],
  bands: [
    centred('Galle', 42000, 2000, 1e-4),
    // « <100 » : la largeur est une BORNE SUPÉRIEURE.
    centred('Le Verrier', 53200, 100, 0.003, 'upper-bound'),
    centred('Lassell', 55200, 4000, 1e-4),
    // « 0.003 to 0.1 » : la borne basse est la valeur HORS arcs ; les arcs (~0.1) sont dans `NEPTUNE_ARCS`.
    centred('Adams', 62933, 15, 0.003, 'range-low'),
  ],
  measured: { profile: 'neptune', faint: true },
  notDrawn: ['ring.neptune-unnamed', 'ring.dust-forward'],
};

/**
 * Jupiter : seul l'anneau PRINCIPAL est dessiné, par diffusion de la poussière (Brooks et al. 2004). Le halo, les anneaux
 * gossamer et l'extension de Thébé sont publiés dans le même tableau mais ne sont PAS dessinés : aucune distribution de
 * tailles ni fonction de phase n'a été ajustée pour eux dans les sources lues (Brooks 2004 : « main ring » seulement ;
 * Throop et al. 2004 : halo et gossamer non détectés au-dessus de la lumière parasite de la planète par Cassini ISS), et
 * leur transposer celle de l'anneau principal serait une hypothèse non justifiée (tailles et épaisseurs différentes).
 */
export const JUPITER_RINGS: RingStructure = {
  id: 'jupiter',
  planetRadiusKm: 71492,
  span: { innerKm: 122400, outerKm: 129100 },
  reflectance: 0.05,
  reflectanceNote:
    'inutilisée : l’anneau est rendu par diffusion (table de Mie de Brooks et al. 2004), pas par une réflectance',
  sources: [
    {
      label:
        'PDS Ring-Moon Systems Node, Jupiter rings (de Pater et al. 2018 ; Burns et al. 1999)',
      url: 'https://pds-rings.seti.org/jupiter/jupiter_rings_table.html',
    },
    {
      label:
        'Brooks, Esposito, Showalter et Throop 2004, Icarus 170, 35 (fonction de phase)',
      url: 'https://doi.org/10.1016/j.icarus.2004.03.003',
    },
    {
      label: 'Burns et al. 1999, Science 284, 1146',
      url: 'https://doi.org/10.1126/science.284.5417.1146',
    },
  ],
  // « < 8 x 10^-6 » : borne supérieure ; le rendu utilise tau = 7,2e-6 de l'ajustement de Brooks et al. (compatible).
  bands: [bounded('Main Ring', 122400, 129100, 8e-6, 'upper-bound')],
  scattering: { table: 'jupiterMain' },
  undrawn: [
    {
      ...bounded('Halo', 100000, 122400, 1e-6),
      reason: 'no-size-distribution',
    },
    {
      ...bounded('Amalthea Gossamer Ring', 122400, 181350, 5e-7),
      reason: 'no-size-distribution',
    },
    {
      ...bounded('Thebe Gossamer Ring', 122400, 221900, 1e-7),
      reason: 'no-size-distribution',
    },
    {
      ...bounded('Thebe Extension', 221900, 270000, 1e-9),
      reason: 'no-size-distribution',
    },
  ],
  notDrawn: ['ring.thickness', 'ring.radial-structure', 'ring.halo-gossamer'],
};

/**
 * L'anneau d'Hauméa tel que l'occultation l'a mesuré (Ortiz et al. 2017 ; confronté au relevé par `ringStructures.test.ts`) : une
 * étoile y perdait la moitié de sa lumière, vue sous 13,8 degrés d'inclinaison. `ioverF` est l'ajustement des auteurs sur la
 * luminosité du système, « à prendre avec prudence » selon eux.
 */
export const HAUMEA_OCCULTATION = {
  radiusKm: 2287,
  widthKm: 70,
  apparentOpacity: 0.5,
  openingDeg: 13.8,
  ioverF: 0.09,
} as const;

/** Profondeur optique normale qui cache `apparentOpacity` sous cette inclinaison : une couche plane, comme `core/denseRing`. */
const HAUMEA_TAU =
  -Math.log(1 - HAUMEA_OCCULTATION.apparentOpacity) *
  Math.sin((HAUMEA_OCCULTATION.openingDeg * Math.PI) / 180);

export const HAUMEA_RING: RingStructure = {
  id: 'haumea',
  planetRadiusKm: 779,
  span: { innerKm: 2252, outerKm: 2322 },
  reflectance: 0.09,
  reflectanceNote:
    'inutilisée : la luminosité vient de l’I/F publié (`config/measuredRing`), pas d’une réflectance',
  sources: [
    {
      label: 'Ortiz et al. 2017, Nature 550, 219 (occultation du 2017-01-21)',
      url: 'https://arxiv.org/abs/2006.03113',
    },
  ],
  bands: [
    centred(
      'Haumea ring',
      HAUMEA_OCCULTATION.radiusKm,
      HAUMEA_OCCULTATION.widthKm,
      HAUMEA_TAU,
      'from-slant-opacity'
    ),
  ],
  measured: { profile: 'haumea' },
  notDrawn: ['ring.radial-structure'],
};

/**
 * Les deux anneaux de Quaoar vus le 9 août 2022 (Pereira et al. 2023 ; confrontés au relevé par `articleShapes.test.ts`) : si
 * transparents qu'ils n'ôtent que trois ou quatre millièmes de la lumière. Largeur publiée : une valeur, ou un intervalle. La clarté
 * de la matière n'est pas mesurée : elle est supposée celle du sol de Quaoar (`albedo`).
 */
export const QUAOAR_OCCULTATION = {
  albedo: 0.111,
  rings: [
    { name: 'Q2R', radiusKm: 2520, widthKm: [10], tau: 0.004 },
    { name: 'Q1R', radiusKm: 4057, widthKm: [80, 100], tau: 0.003 },
  ],
} as const;

export const QUAOAR_RINGS: RingStructure = {
  id: 'quaoar',
  planetRadiusKm: 557.85,
  span: { innerKm: 2515, outerKm: 4102 },
  reflectance: QUAOAR_OCCULTATION.albedo,
  reflectanceNote:
    'inutilisée : la luminosité vient de l’albédo supposé (`config/measuredRing`), pas d’une réflectance',
  sources: [
    {
      label: 'Pereira et al. 2023, A&A 673, L4 (occultation du 2022-08-09)',
      url: 'https://arxiv.org/abs/2304.09237',
    },
  ],
  bands: QUAOAR_OCCULTATION.rings.map(({ name, radiusKm, widthKm, tau }) =>
    centred(
      name,
      radiusKm,
      widthKm.reduce((sum: number, w) => sum + w, 0) / widthKm.length,
      tau,
      'published'
    )
  ),
  measured: { profile: 'quaoar', faint: true },
  notDrawn: ['ring.arcs', 'ring.radial-structure'],
};

const mean = (values: readonly number[]): number =>
  values.reduce((sum, x) => sum + x, 0) / values.length;

/**
 * Les deux anneaux de Chariklo (Morgado et al. 2021 ; confrontés au relevé par `articleShapes.test.ts`). L'opacité vue de face est celle
 * d'une des coupes où l'anneau intérieur est résolu. L'anneau extérieur ne l'a jamais été : seul son produit largeur par opacité est
 * publié, et `drawnWidthKm` est la finesse de l'instrument qui ne l'a pas résolu. `ioverF` : le modèle de Leiva et al. 2017.
 */
export const CHARIKLO_OCCULTATION = {
  ioverF: 0.049,
  /** L'inclinaison des anneaux vus de la Terre à l'occultation du 2017-07-23. */
  openingDeg: 45,
  drawnWidthKm: 1,
  rings: [
    { name: 'C1R', radiusKm: 385.9, widthKm: [6.5], opacity: 0.3 },
    { name: 'C2R', radiusKm: 399.8, equivalentWidthKm: 0.117 },
  ],
} as const;

const [CHARIKLO_C1R, CHARIKLO_C2R] = CHARIKLO_OCCULTATION.rings;

export const CHARIKLO_RINGS: RingStructure = {
  id: 'chariklo',
  planetRadiusKm: 124.8,
  span: { innerKm: 380, outerKm: 403 },
  reflectance: CHARIKLO_OCCULTATION.ioverF,
  reflectanceNote:
    'inutilisée : la luminosité vient de l’I/F publié (`config/measuredRing`), pas d’une réflectance',
  sources: [
    {
      label: 'Morgado et al. 2021, A&A 652, A141 (occultations de 2013 à 2020)',
      url: 'https://arxiv.org/abs/2107.07904',
    },
  ],
  bands: [
    centred(
      CHARIKLO_C1R.name,
      CHARIKLO_C1R.radiusKm,
      CHARIKLO_C1R.widthKm[0],
      -Math.log(1 - CHARIKLO_C1R.opacity)
    ),
    centred(
      CHARIKLO_C2R.name,
      CHARIKLO_C2R.radiusKm,
      CHARIKLO_OCCULTATION.drawnWidthKm,
      -Math.log(
        1 - CHARIKLO_C2R.equivalentWidthKm / CHARIKLO_OCCULTATION.drawnWidthKm
      )
    ),
  ],
  measured: { profile: 'chariklo', several: true },
  notDrawn: ['ring.radial-structure'],
};

/**
 * Les trois anneaux de Chiron et le disque léger qui les baigne, le 10 septembre 2023 (Pereira et al. 2025 ; confrontés au relevé par
 * `articleShapes.test.ts`). Ils CHANGENT d'une occultation à l'autre : l'article donne des fourchettes, le milieu est dessiné. Leur clarté
 * n'est pas mesurée : elle est supposée celle du sol de Chiron.
 */
export const CHIRON_OCCULTATION = {
  albedo: 0.076,
  rings: [
    {
      name: 'Chi1R',
      radiusKm: 273,
      equivalentWidthKm: [0.2, 0.8],
      tau: [0.045, 0.12],
    },
    {
      name: 'Chi2R',
      radiusKm: 325,
      equivalentWidthKm: [0.6, 0.9],
      tau: [0.1, 0.35],
    },
    { name: 'Chi3R', radiusKm: 438, widthKm: [7, 5], tau: [0.03, 0.3] },
    { name: 'disc', boundsKm: [200, 800], tau: [0.016] },
  ],
} as const;

export const CHIRON_RINGS: RingStructure = {
  id: 'chiron',
  planetRadiusKm: 98,
  span: { innerKm: 195, outerKm: 805 },
  reflectance: CHIRON_OCCULTATION.albedo,
  reflectanceNote:
    'inutilisée : la luminosité vient de l’albédo supposé (`config/measuredRing`), pas d’une réflectance',
  sources: [
    {
      label: 'Pereira et al. 2025, ApJL 992, L19 (occultation du 2023-09-10)',
      url: 'https://arxiv.org/abs/2510.12388',
    },
  ],
  bands: CHIRON_OCCULTATION.rings.map((ring) => {
    const tau = mean(ring.tau);
    if ('boundsKm' in ring)
      return bounded(ring.name, ring.boundsKm[0], ring.boundsKm[1], tau);
    const width =
      'widthKm' in ring
        ? mean(ring.widthKm)
        : mean(ring.equivalentWidthKm) / tau;
    return centred(ring.name, ring.radiusKm, width, tau, 'range-midpoint');
  }),
  measured: { profile: 'chiron', several: 'changing' },
  notDrawn: ['ring.radial-structure'],
};

/** Opacité de la bande la plus opaque, en incidence normale (1 - exp(-tau)). */
export function peakOpacity(structure: RingStructure): number {
  return Math.max(...structure.bands.map((b) => 1 - Math.exp(-b.tau)));
}

/** La structure est-elle assez opaque pour qu'un écran la montre ? Sinon la fiche du corps ne déclare pas d'anneau. */
export function isDrawable(structure: RingStructure): boolean {
  return (
    structure.scattering !== undefined ||
    structure.measured !== undefined ||
    peakOpacity(structure) >= DISPLAY_OPACITY_FLOOR
  );
}

export const RING_STRUCTURES: Readonly<Record<string, RingStructure>> = {
  saturn: SATURN_RINGS,
  uranus: URANUS_RINGS,
  neptune: NEPTUNE_RINGS,
  jupiter: JUPITER_RINGS,
  haumea: HAUMEA_RING,
  quaoar: QUAOAR_RINGS,
  chariklo: CHARIKLO_RINGS,
  chiron: CHIRON_RINGS,
};
