/**
 * Les particularités des mondes, DÉRIVÉES des fiches (`src/config/worldTraits.ts` dit pourquoi). Pur : il reçoit les fiches, le
 * greffon `src/build/worldsPlugin.ts` les lit.
 */
import type {
  IllustrativeBasis,
  MapFrame,
  SeenShare,
  WorldTraits,
} from '../config/worldTraits';
import type { ColorNature } from '../registry/schema/product';

/** Ce que ce module lit d'une fiche d'entité. */
export interface TraitRecord {
  readonly id: string;
  readonly publishedRotation?: true | MapFrame;
  readonly measuredTint?: true;
}

/** Ce que ce module lit d'une fiche de texture. */
export interface TraitProduct {
  readonly body: string;
  readonly layer: string;
  readonly shipped: boolean;
  readonly onRequest?: boolean;
  readonly colorNature?: string;
  readonly observed?: { readonly from: string };
  readonly filled?: boolean;
  readonly seen?: SeenShare;
  readonly illustrativeBasis?: string;
}

export function buildWorldTraits(
  records: readonly TraitRecord[],
  products: readonly TraitProduct[],
  keep: (body: string) => boolean = () => true
): WorldTraits {
  const traits: WorldTraits = {
    rotation: {},
    tint: {},
    nature: {},
    observed: {},
    seen: {},
    illustrative: {},
  };
  for (const { id, publishedRotation, measuredTint } of records) {
    if (!keep(id)) continue;
    if (publishedRotation)
      traits.rotation[id] = publishedRotation === true ? {} : publishedRotation;
    if (measuredTint) traits.tint[id] = true;
  }
  for (const p of products) {
    if (!p.shipped || p.layer !== 'surface' || p.onRequest || !keep(p.body))
      continue;
    if (p.colorNature) traits.nature[p.body] = p.colorNature as ColorNature;
    if (p.observed)
      traits.observed[p.body] = {
        day: p.observed.from.slice(0, 10),
        filled: p.filled === true,
      };
    if (p.seen) traits.seen[p.body] = p.seen;
    if (p.illustrativeBasis && p.illustrativeBasis !== 'unresolved')
      traits.illustrative[p.body] = p.illustrativeBasis as IllustrativeBasis;
  }
  return traits;
}
