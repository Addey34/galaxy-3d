/**
 * NATURE DE LA COULEUR affichée par la surface de chaque corps : ce que les pixels représentent
 * (gris, radar, proche infrarouge, fausses couleurs…), dite sur la fiche du corps.
 *
 * Les tables sont DÉRIVÉES des fiches de surface à la construction (`config/worldTraits.ts`) : le client n'importe pas le registre
 * des produits, et depuis le 2026-12-29 plus personne ne recopie ses champs ici.
 */
import type { ColorNature } from '@/registry/schema/product';
import { WORLD_TRAITS, type SeenShare } from './worldTraits';

export const COLOR_NATURE_BY_BODY: ReadonlyMap<string, ColorNature> =
  WORLD_TRAITS.nature;

/**
 * Le JOUR (UTC) où une surface qui est un INSTANTANÉ a été observée : une atmosphère change, la carte vaut à
 * cette date et la fiche le dit (GAL-CATALOG-EXCELLENCE-001), ainsi que les latitudes complétées (`filled`).
 */
export const SURFACE_OBSERVED_BY_BODY: ReadonlyMap<
  string,
  { readonly day: string; readonly filled: boolean }
> = WORLD_TRAITS.observed;

/**
 * Les cartes PARTIELLES : la part de la surface réellement photographiée, par quelle sonde et, si elle n'a fait que passer,
 * quel jour. Le reste est d'une teinte unie, ou complété depuis ses bords (`rest`), et la fiche le dit.
 */
export const SURFACE_SEEN_BY_BODY: ReadonlyMap<string, SeenShare> =
  WORLD_TRAITS.seen;

/**
 * Les mondes sans carte dont la COULEUR est mesurée (B-V et V-R publiés) : leur teinte unie (`fallbackColor`) en dérive
 * (`core/measuredColour.ts`), et leur fiche le dit. Confronté au relevé des sources par `displayAlbedo.test.ts`.
 */
export const MEASURED_TINT_BODIES: ReadonlyMap<string, true> =
  WORLD_TRAITS.tint;

/**
 * Les modèles de forme dont une PART n'est pas mesurée : le fichier publié y met une sphère, très visible à l'écran (une moitié
 * lisse, une moitié en relief). Sans phrase sur la fiche, elle passe pour un défaut d'affichage (2026-12-26). Confronté par
 * `shapeModels.test.ts` à la recette (`placeholderRadiusKm`) et au jour du survol.
 */
export const HALF_SHAPE_BY_BODY: ReadonlyMap<
  string,
  { readonly probe: string; readonly flyby: string }
> = new Map([['mathilde', { probe: 'NEAR Shoemaker', flyby: '1997-06-27' }]]);

/** Nature de la couleur d'une surface, ou `undefined` pour un corps sans surface livrée. */
export function colorNatureOf(bodyName: string): ColorNature | undefined {
  return COLOR_NATURE_BY_BODY.get(bodyName);
}
