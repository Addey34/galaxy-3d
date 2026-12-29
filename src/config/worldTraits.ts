/**
 * CE QU'UN MONDE A DE PARTICULIER, HORS DE SA CONFIGURATION : l'axe publié qu'on lui applique, la nature des couleurs de sa carte, la
 * part qu'une sonde en a vue, sa teinte mesurée. C'étaient six listes écrites à la main dans des fichiers `.ts`, recopiées des fiches
 * et confrontées à elles par des tests ; depuis le 2026-12-29 elles sont DÉRIVÉES des fiches à la construction
 * (`src/build/worldTraits.ts`, module `virtual:world-traits`). Ajouter un monde ne touche donc plus aucun de ces fichiers.
 *
 * Au démarrage, la table ne porte que les mondes du démarrage. Un monde tardif apporte les siens avec sa famille
 * (`config/lateWorlds.ts`), par `adoptTraits`.
 */
import traits from 'virtual:world-traits';
import type { ColorNature } from '@/registry/schema/product';

/** Le décalage entre le repère publié d'un corps et celui de la carte que Galaxy lui pose. */
export interface MapFrame {
  readonly northFlipped?: true;
  readonly meridianShiftDeg?: number;
}

/** La part réellement photographiée d'une carte partielle, et par quelle sonde. */
export interface SeenShare {
  readonly share: number;
  readonly probe: string;
  /** Une seconde sonde : la carte réunit deux passages, et n'a donc pas de jour. */
  readonly alsoProbe?: string;
  readonly flyby?: string;
  readonly rest?: 'edges';
  /** Aucune sonde : un télescope au sol, dont `probe` est le nom. */
  readonly fromEarth?: true;
}

/**
 * Pourquoi une surface montrée d'office n'est pas une carte : `drawn` (relief dessiné d'après des images), `imaged` (photographiée
 * de près, sans carte que Galaxy puisse poser). La fiche du corps dit laquelle. Un sol qu'aucune sonde n'a distingué (`unresolved`
 * au registre) n'est pas ici : il est d'une teinte unie, et son relief imaginé se demande (`imaginedRelief`, 2026-12-28).
 */
export type IllustrativeBasis = 'drawn' | 'imaged';

/** Telles que la construction les écrit : chaque table a le nom du corps pour clé. */
export interface WorldTraits {
  /** `publishedRotation` de la fiche : le repère de la carte, vide quand il est celui de la source. */
  readonly rotation: Record<string, MapFrame>;
  /** `measuredTint` de la fiche. */
  readonly tint: Record<string, true>;
  /** `colorNature` du produit de surface livré. */
  readonly nature: Record<string, ColorNature>;
  /** `observed` et `filled` du même produit : une atmosphère vaut à un jour. */
  readonly observed: Record<
    string,
    { readonly day: string; readonly filled: boolean }
  >;
  /** `seen` du même produit. */
  readonly seen: Record<string, SeenShare>;
  /** `illustrativeBasis` du même produit, sauf `unresolved`. */
  readonly illustrative: Record<string, IllustrativeBasis>;
}

type TraitMaps = {
  readonly [K in keyof WorldTraits]: Map<string, WorldTraits[K][string]>;
};

/** Les mêmes tables, celles que l'application lit : un monde tardif s'y ajoute. */
export const WORLD_TRAITS = Object.fromEntries(
  Object.entries(traits).map(([table, bodies]) => [
    table,
    new Map(Object.entries(bodies)),
  ])
) as unknown as TraitMaps;

/** Les particularités d'une famille tardive rejoignent celles du démarrage. */
export function adoptTraits(more: WorldTraits): void {
  for (const [table, bodies] of Object.entries(more))
    for (const [body, value] of Object.entries(bodies))
      (WORLD_TRAITS[table as keyof WorldTraits] as Map<string, unknown>).set(
        body,
        value
      );
}
