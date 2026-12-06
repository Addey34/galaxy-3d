/**
 * Structures d'anneaux publiées (PROTOTYPE, prep GAL-PLANETARY-RINGS-001). Une bande = un fait
 * lu à sa source ; aucune valeur n'est choisie pour l'esthétique. Destination finale : un bloc
 * `ringSystem` de la fiche du corps (`src/registry/entities/{corps}.json`), avec `source` par fait.
 *
 * Source des bandes : tables du Nœud Anneaux du PDS (pds-rings.seti.org/{uranus,neptune,jupiter}/
 * *_rings_table.html, lues le 2026-12-06), qui citent Nicholson et al. 2018, de Pater et al. 2018
 * et Porco et al. 1995. Rayons planétaires de référence : ceux du catalogue (1 bar).
 */
import type { RingBand, RingProfileSpan } from '@/core/ringProfile';

export interface RingStructure {
  readonly id: string;
  /** Rayon de référence de la planète, km (le même que la fiche du corps). */
  readonly planetRadiusKm: number;
  /** Disque dessiné : borné aux bandes qui ont une profondeur optique visible. */
  readonly span: RingProfileSpan;
  /** Réflectance constante de la matière des anneaux (voir `reflectanceNote`). */
  readonly reflectance: number;
  readonly reflectanceNote: string;
  readonly bands: readonly RingBand[];
  /** Ce que le disque ne dessine PAS, dit tel quel dans la fiche. */
  readonly notDrawn: readonly string[];
}

/** Bande centrée : le PDS publie « frontière médiane » et largeur. */
const centred = (mid: number, width: number, tau: number): RingBand => ({
  innerKm: mid - width / 2,
  outerKm: mid + width / 2,
  tau,
});

export const URANUS_RINGS: RingStructure = {
  id: 'uranus',
  planetRadiusKm: 25559,
  span: { innerKm: 35800, outerKm: 52400 },
  // Particules très sombres : valeur d'albédo NON relue à la source primaire dans cette
  // préparation (voir RINGS_001_PREP.md) ; le prototype prend 0,05 comme ordre de grandeur.
  reflectance: 0.05,
  reflectanceNote: 'ordre de grandeur, à confronter à Karkoschka 2001',
  bands: [
    centred(39600, 3500, 0.0045), // zeta, large et diffus
    centred(41838, 1.53, 0.3), // 6
    centred(42234, 2.28, 0.5), // 5
    centred(42571, 2.33, 0.3), // 4
    centred(44718, 8.46, 0.4), // alpha
    centred(45661, 9.49, 0.3), // beta
    centred(47176, 1.6, 0.4), // eta
    centred(47627, 2.15, 0.3), // gamma
    centred(48300, 4.6, 0.5), // delta
    centred(50024, 2.3, 0.1), // lambda
    // epsilon : tau publié 0,5 à 2,3 (varie avec l'anneau excentrique) : milieu de fourchette.
    centred(51149, 58.1, 1.4),
  ],
  notDrawn: [
    'anneaux nu et mu (profondeur optique de l’ordre de 1e-5, rayons 67 300 et 97 700 km)',
    'excentricité de l’anneau epsilon (0,00794) : anneau dessiné circulaire',
    'anneaux poussiéreux étroits récemment détectés',
  ],
};

export const NEPTUNE_RINGS: RingStructure = {
  id: 'neptune',
  planetRadiusKm: 24764,
  span: { innerKm: 39600, outerKm: 64400 },
  reflectance: 0.05,
  reflectanceNote:
    'très sombre (de Pater et al. 2018), valeur numérique non relue',
  bands: [
    centred(42000, 2000, 1e-4), // Galle
    centred(53200, 100, 0.003), // Le Verrier
    centred(55200, 4000, 1e-4), // Lassell
    centred(62933, 15, 0.003), // Adams, hors arcs
  ],
  notDrawn: [
    'les arcs de l’anneau Adams (tau 0,1 sur environ 40 degrés de longitude) : demande une carte angulaire datée',
    'l’anneau sans nom sur l’orbite de Galatea',
  ],
};

export const JUPITER_RINGS: RingStructure = {
  id: 'jupiter',
  planetRadiusKm: 71492,
  span: { innerKm: 100000, outerKm: 221900 },
  reflectance: 0.05,
  reflectanceNote: 'rouge, poussière ; valeur non relue',
  bands: [
    { innerKm: 100000, outerKm: 122400, tau: 1e-6 }, // halo (épaisseur ~10 000 km)
    { innerKm: 122400, outerKm: 129100, tau: 8e-6 }, // anneau principal (borne supérieure)
    { innerKm: 122400, outerKm: 181350, tau: 5e-7 }, // gossamer d'Amalthée
    { innerKm: 122400, outerKm: 221900, tau: 1e-7 }, // gossamer de Thébé
  ],
  notDrawn: [
    'l’épaisseur verticale (halo environ 10 000 km, gossamer 2 600 à 8 800 km) : disque plat',
    'la diffusion vers l’avant, qui rend ces anneaux visibles en contre-jour',
  ],
};

export const RING_STRUCTURES: Readonly<Record<string, RingStructure>> = {
  uranus: URANUS_RINGS,
  neptune: NEPTUNE_RINGS,
  jupiter: JUPITER_RINGS,
};
