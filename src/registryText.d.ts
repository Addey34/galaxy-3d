/**
 * Les modules VIRTUELS du texte de registre, déclarés pour TypeScript.
 *
 * Ils n'existent pas sur le disque : le greffon `deriveRegistryText` de `vite.config.ts` les
 * construit depuis les fiches au moment où on les demande (une carte « anglais -> traduction »
 * par langue). Sans cette déclaration, `import('virtual:registry-text/es')` ne compile pas, et
 * l'écrire en `any` ferait perdre le seul type qui compte ici : c'est bien un dictionnaire de
 * chaînes, pas un objet quelconque.
 */
declare module 'virtual:registry-text/catalogue-fr' {
  const map: Record<string, string>;
  export default map;
}
declare module 'virtual:registry-text/catalogue-es' {
  const map: Record<string, string>;
  export default map;
}
declare module 'virtual:registry-text/catalogue-pt-BR' {
  const map: Record<string, string>;
  export default map;
}
// Le texte LONG des fiches, dans les quatre langues : chargé à la première ouverture d'une fiche
// (`config/cardText.ts`).
declare module 'virtual:registry-text/card-en' {
  const map: Record<string, string>;
  export default map;
}
declare module 'virtual:registry-text/card-fr' {
  const map: Record<string, string>;
  export default map;
}
declare module 'virtual:registry-text/card-es' {
  const map: Record<string, string>;
  export default map;
}
declare module 'virtual:registry-text/card-pt-BR' {
  const map: Record<string, string>;
  export default map;
}
// La PROVENANCE des faits, par corps puis par champ (lot 52) : chargée avec le texte de fiche
// (`config/cardFacts.ts`). La forme est celle d'un fait de fiche privé de sa valeur.
declare module 'virtual:registry-text/card-facts' {
  const provenance: Record<
    string,
    Partial<
      Record<import('@/types').FactField, import('@/registry/load').FactEntry>
    >
  >;
  export default provenance;
}

// Le catalogue léger des visites (GAL-TOUR-SCALE-001) : identifiant et titre, dans l'ordre de
// `order.json`, dérivé des fiches par le greffon ; lu par le lecteur de visites seulement.
declare module 'virtual:tour-catalogue' {
  import type { TourCatalogueEntry } from '@/registry/tours/catalogue';
  const catalogue: readonly TourCatalogueEntry[];
  export default catalogue;
}

// Un `import()` par visite, dans l'ordre de `order.json` (`src/build/tourPacks.ts`).
declare module 'virtual:tour-loaders' {
  import type { TourRecord } from '@/registry/schema/tour';
  const loaders: readonly (() => Promise<{ default: TourRecord }>)[];
  export default loaders;
}

// Les visites réunies par groupe du sélecteur, pour la réserve hors ligne (`src/build/tourPacks.ts`).
declare module 'virtual:tour-packs' {
  import type { TourRecord } from '@/registry/schema/tour';
  export const PACKS: readonly (readonly [
    ids: readonly string[],
    load: () => Promise<{ default: readonly TourRecord[] }>,
  ])[];
}

// Les événements de mission, dérivés des relevés par le greffon (GAL-MISSION-EXPLORATION-002) : lus par le
// lecteur de visites à la première étape `jumpToMissionEvent`.
declare module 'virtual:mission-events' {
  import type {
    MissionEventIndex,
    UndatedMissionEvent,
  } from '@/core/missionEvents';
  const index: MissionEventIndex;
  export default index;
  export const undated: readonly UndatedMissionEvent[];
}

// Les observations reliées à un instrument (GAL-INSTRUMENTAL-EXPLORATION-001), dérivées des fiches produits et
// des profils par le greffon ; lues par le journal de mission.
declare module 'virtual:observation-records' {
  import type { ObservationRecord } from '@/core/observationRecords';
  const records: readonly ObservationRecord[];
  export default records;
}

// Les éditions datées des surfaces (GAL-ATMOSPHERES-001), dérivées des fiches par le greffon ; lues par
// le bloc des observations de la fiche, chargé à la demande.
declare module 'virtual:surface-edition-catalogue' {
  import type { BodySurfaceEditions } from '@/core/surfaceEditions';
  const editions: Readonly<Record<string, BodySurfaceEditions>>;
  export default editions;
}

// Les mondes (`src/build/worldsPlugin.ts`) : les fiches et leurs particularités, celles du démarrage au navigateur, toutes ailleurs.
declare module 'virtual:entity-records' {
  import type { EntityRecord } from '@/registry/load';
  const records: readonly EntityRecord[];
  export default records;
}
declare module 'virtual:spacecraft-records' {
  import type { SpacecraftRecord } from '@/registry/schema/spacecraft';
  const records: readonly SpacecraftRecord[];
  export default records;
}
declare module 'virtual:world-traits' {
  import type { WorldTraits } from '@/config/worldTraits';
  const traits: WorldTraits;
  export default traits;
}
// Les mondes tardifs : l'index et un chargeur par étagère de paquets, demandés au premier besoin (`config/lateWorlds.ts`).
declare module 'virtual:late-worlds' {
  import type { LateIndexGroup, LateShelf } from '@/config/lateWorlds';
  const groups: readonly LateIndexGroup[];
  export default groups;
  export const shelves: Readonly<
    Record<string, () => Promise<{ default: LateShelf }>>
  >;
}
