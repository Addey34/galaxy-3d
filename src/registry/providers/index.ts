/**
 * REGISTRE DES FOURNISSEURS : qui publie ce que Galaxy affiche, et qui place les corps.
 *
 * Une fiche par fournisseur, en JSON (`src/registry/providers/*.json`), validée par le schéma
 * Zod de `../schema/provider.ts` — en `devDependency`, jamais livrée : ce module n'en prend que
 * le TYPE, par `import type`, qui s'efface à la compilation.
 *
 * **Ce module ne porte que les sources de POSITION**, que la scène lit dès l'ouverture. Les sources des FAITS (qui publie un rayon,
 * une masse) vivent dans `./facts.ts` depuis le 2026-12-29 : seule la fiche les lit, et elles pesaient 18 kio du démarrage.
 *
 * Il absorbe une table qui vivait ailleurs :
 *   - `SUMMARY_PROVIDER` de `core/positionProvenance.ts`, devenue le champ
 *     `validationProviderId` de la fiche de chaque source de position.
 *
 * **Les fiches d'ÉVÉNEMENTS TERRESTRES vivent à part**, dans `./events.ts`, et ce module ne les
 * réexporte pas : l'application importe celui-ci, et tout ce qu'il importe part dans le bundle
 * de chaque visiteur. Rien à l'exécution ne lit ces deux fiches — une couche ne connaît que
 * l'identifiant de son fournisseur — et leur prose bilingue s'y retrouvait mot pour mot.
 */
import type { PositionSourceProvider } from '../schema/provider';

import horizonsBinary from './horizons-binary.json';
import spkKernel from './spk.json';
import astronomyEngine from './astronomy-engine.json';
import keplerElements from './kepler.json';

const asPositionSource = <
  T extends Omit<PositionSourceProvider, 'kind' | 'role' | 'positionSource'> & {
    kind: string;
    role: string;
    positionSource: string;
  },
>(
  record: T
): T & Pick<PositionSourceProvider, 'kind' | 'role' | 'positionSource'> =>
  record as T &
    Pick<PositionSourceProvider, 'kind' | 'role' | 'positionSource'>;

/**
 * Sources qui PLACENT un corps à une date, indexées par la clé que renvoie
 * `BodyPositionResolver.resolveSource` (`PositionSource`). `providers.test.ts` refuse une clé qui
 * ne serait pas le `positionSource` de la fiche.
 */
export const POSITION_PROVIDERS = {
  horizons: asPositionSource(horizonsBinary),
  spk: asPositionSource(spkKernel),
  'astronomy-engine': asPositionSource(astronomyEngine),
  kepler: asPositionSource(keplerElements),
};

/**
 * « Cette source répond-elle à n'importe quelle date ? » lue dans la fiche plutôt qu'écrite en
 * dur : au sens STAC, des bornes nulles des deux côtés veulent dire « pas de borne », et c'est
 * exactement la propriété dont `core/positionProvenance.ts` a besoin pour décider qu'une position
 * hors fenêtre mesurée est extrapolée.
 *
 * Une fiche SANS `extent` n'est pas illimitée : elle ne déclare rien à ce niveau (un noyau SPK
 * porte la couverture de chaque segment dans ses propres données).
 */
export function answersAnyDate(provider: {
  // `id` n'est pas décoratif : sans une propriété requise, TypeScript traiterait le paramètre
  // comme un « type faible » et refuserait la fiche du SPK, qui ne porte justement pas d'extent.
  id: string;
  extent?: PositionSourceProvider['extent'];
}): boolean {
  const interval = provider.extent?.temporal.interval;
  if (!interval) return false;
  return interval.some(([from, to]) => from === null && to === null);
}
