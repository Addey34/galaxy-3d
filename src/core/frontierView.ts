/** Les vues de la couche des frontières (lots 36 et 40), nommées une seule fois : la carte, les visites et le schéma les lisent ici. */
export const FRONTIER_VIEWS = [
  'earthPoints',
  'jupiterPoints',
  'heliosphere',
  'oort',
  'mercuryShield',
  'earthShield',
  'jupiterShield',
  'saturnShield',
  'uranusShield',
  'neptuneShield',
] as const;
export type FrontierView = (typeof FRONTIER_VIEWS)[number];

/** Les planètes qui ont un bouclier magnétique à elles : ni Vénus ni Mars. */
type Shielded<V> = V extends `${infer P}Shield` ? P : never;
export type ShieldPlanet = Shielded<FrontierView>;

/** La planète dont une vue montre le bouclier. */
export const shieldPlanet = (view: FrontierView | null): ShieldPlanet | null =>
  view?.endsWith('Shield') ? (view.slice(0, -6) as ShieldPlanet) : null;

/** La vue du bouclier d'un monde, s'il en a un. */
export const shieldView = (body: string): FrontierView | undefined =>
  FRONTIER_VIEWS.find((view) => view === `${body}Shield`);
