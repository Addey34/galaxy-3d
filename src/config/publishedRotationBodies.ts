/**
 * Les corps placés sans astronomy-engine (`astroBody` absent) et dont l'axe ET la phase de rotation suivent le modèle de l'UAI relevé
 * dans le noyau NAIF (`factSources.snapshot.json`, section `naifRotation`). Clé : le nom du corps au catalogue.
 *
 * Un corps n'entre ici qu'avec DEUX preuves, tenues par des tests : son point subsolaire est celui d'Horizons
 * (`core/datedSurfaceRotation.test.ts`), et sa carte est calée en longitude (`textureOrientation.test.ts`). Une rotation
 * juste sur une carte décalée montrerait le mauvais endroit. Amalthée, Umbriel, Obéron et Protée ont une carte générée,
 * sans repère réel : rien n'y est à caler, mais leur axe, leur forme et leurs lieux nommés suivent le modèle.
 *
 * Fichier à part, sans import : `vite.config.ts` le lit pour ne livrer au navigateur que ces modèles-là.
 */
export const PUBLISHED_ROTATION_BODIES = [
  'ceres',
  'vesta',
  'phobos',
  'deimos',
  'io',
  'europa',
  'ganymede',
  'callisto',
  'amalthea',
  'mimas',
  'enceladus',
  'tethys',
  'dione',
  'rhea',
  'titan',
  'iapetus',
  'ariel',
  'umbriel',
  'titania',
  'oberon',
  'miranda',
  'triton',
  'proteus',
  'pluto',
  'charon',
] as const;
