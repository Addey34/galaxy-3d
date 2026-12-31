/** Les vues de la couche des frontières (lot 36), nommées une seule fois : la carte, les visites et le schéma les lisent ici. */
export const FRONTIER_VIEWS = [
  'earthPoints',
  'jupiterPoints',
  'heliosphere',
  'oort',
] as const;
export type FrontierView = (typeof FRONTIER_VIEWS)[number];
