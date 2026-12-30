/**
 * L'ÉTAGÈRE d'un paquet : la famille de mondes dont la liste de chargeurs voyage ensemble. Un chargeur pèse 65 octets et il y en a un par
 * monde : tous dans l'index, ils en prenaient 17 Ko sur 38, payés à chaque adresse directe (2026-12-30). La construction
 * (`build/worldsPlugin.ts`) et le navigateur (`config/lateWorlds.ts`) la calculent avec cette même fonction : l'index n'en dit rien.
 */
export const shelfOf = (parent: string | null, isCraft: boolean): string =>
  parent ?? (isCraft ? 'spacecraft' : 'small-worlds');
