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
  'published' | 'upper-bound' | 'range-midpoint' | 'range-low';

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

export const NEPTUNE_RINGS: RingStructure = {
  id: 'neptune',
  planetRadiusKm: 24764,
  span: { innerKm: 39600, outerKm: 64400 },
  reflectance: 0.05,
  reflectanceNote:
    'matière très sombre (de Pater et al. 2018) ; valeur de représentation, non reprise d’une mesure',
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
  ],
  bands: [
    centred('Galle', 42000, 2000, 1e-4),
    // « <100 » : la largeur est une BORNE SUPÉRIEURE.
    centred('Le Verrier', 53200, 100, 0.003, 'upper-bound'),
    centred('Lassell', 55200, 4000, 1e-4),
    // « 0.003 to 0.1 » : la borne basse est la valeur HORS arcs ; les arcs (~0.1) ne sont pas dessinés.
    centred('Adams', 62933, 15, 0.003, 'range-low'),
  ],
  notDrawn: ['ring.arcs', 'ring.neptune-unnamed', 'ring.dust-forward'],
};

export const JUPITER_RINGS: RingStructure = {
  id: 'jupiter',
  planetRadiusKm: 71492,
  span: { innerKm: 100000, outerKm: 270000 },
  reflectance: 0.05,
  reflectanceNote:
    'poussière rougeâtre (de Pater et al. 2018) ; valeur de représentation, non reprise d’une mesure',
  sources: [
    {
      label:
        'PDS Ring-Moon Systems Node, Jupiter rings (de Pater et al. 2018 ; Burns et al. 1999)',
      url: 'https://pds-rings.seti.org/jupiter/jupiter_rings_table.html',
    },
    {
      label: 'Burns et al. 1999, Science 284, 1146',
      url: 'https://doi.org/10.1126/science.284.5417.1146',
    },
  ],
  bands: [
    bounded('Halo', 100000, 122400, 1e-6),
    // « < 8 x 10^-6 » : borne supérieure.
    bounded('Main Ring', 122400, 129100, 8e-6, 'upper-bound'),
    bounded('Amalthea Gossamer Ring', 122400, 181350, 5e-7),
    bounded('Thebe Gossamer Ring', 122400, 221900, 1e-7),
    bounded('Thebe Extension', 221900, 270000, 1e-9),
  ],
  notDrawn: ['ring.thickness', 'ring.dust-forward'],
};

/** Opacité de la bande la plus opaque, en incidence normale (1 - exp(-tau)). */
export function peakOpacity(structure: RingStructure): number {
  return Math.max(...structure.bands.map((b) => 1 - Math.exp(-b.tau)));
}

/** La structure est-elle assez opaque pour qu'un écran la montre ? Sinon la fiche du corps ne déclare pas d'anneau. */
export function isDrawable(structure: RingStructure): boolean {
  return peakOpacity(structure) >= DISPLAY_OPACITY_FLOOR;
}

export const RING_STRUCTURES: Readonly<Record<string, RingStructure>> = {
  uranus: URANUS_RINGS,
  neptune: NEPTUNE_RINGS,
  jupiter: JUPITER_RINGS,
};
