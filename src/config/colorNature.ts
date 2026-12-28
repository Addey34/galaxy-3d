/**
 * NATURE DE LA COULEUR affichée par la surface de chaque corps : ce que les pixels représentent
 * (gris, radar, proche infrarouge, fausses couleurs…), dite sur la fiche du corps.
 *
 * Côté app, comme `ILLUSTRATIVE_SURFACES` : le client n'importe pas le registre (zod), cette table
 * en est la copie lue à l'exécution. Elle doit rester alignée avec le champ `colorNature` des
 * fiches `src/registry/products/textures/*-surface.json`, que `colorNature.test.ts` confronte.
 */
import type { ColorNature } from '@/registry/schema/product';

export const COLOR_NATURE_BY_BODY: ReadonlyMap<string, ColorNature> = new Map<
  string,
  ColorNature
>([
  ['amalthea', 'illustrative'],
  ['ariel', 'monochrome'],
  ['arrokoth', 'colorized'],
  ['bennu', 'monochrome'],
  ['callisto', 'monochrome'],
  ['ceres', 'monochrome'],
  ['charon', 'monochrome'],
  ['churyumov-gerasimenko', 'monochrome'],
  ['deimos', 'monochrome'],
  ['dione', 'monochrome'],
  ['earth', 'natural'],
  ['enceladus', 'monochrome'],
  ['eros', 'false-color'],
  ['europa', 'monochrome'],
  ['ganymede', 'monochrome'],
  ['gaspra', 'colorized'],
  ['halley', 'illustrative'],
  ['hartley-2', 'monochrome'],
  ['hydra', 'monochrome'],
  ['hyperion', 'colorized'],
  ['iapetus', 'monochrome'],
  ['ida', 'monochrome'],
  ['io', 'colorized'],
  ['itokawa', 'monochrome'],
  ['jupiter', 'natural'],
  ['lutetia', 'monochrome'],
  ['mars', 'colorized'],
  ['mercury', 'monochrome'],
  ['mimas', 'monochrome'],
  ['miranda', 'monochrome'],
  ['moon', 'monochrome'],
  ['neptune', 'natural'],
  ['nix', 'monochrome'],
  ['oberon', 'monochrome'],
  ['pallas', 'monochrome'],
  ['phobos', 'monochrome'],
  ['pluto', 'monochrome'],
  ['proteus', 'monochrome'],
  ['rhea', 'monochrome'],
  ['ryugu', 'colorized'],
  ['saturn', 'natural'],
  ['stars', 'illustrative'],
  ['steins', 'monochrome'],
  ['dinkinesh', 'monochrome'],
  ['donaldjohanson', 'monochrome'],
  ['sun', 'illustrative'],
  ['tempel-1', 'monochrome'],
  ['tethys', 'monochrome'],
  ['titan', 'infrared'],
  ['titania', 'monochrome'],
  ['triton', 'false-color'],
  ['umbriel', 'monochrome'],
  ['uranus', 'natural'],
  ['venus', 'radar'],
  ['vesta', 'monochrome'],
]);

/**
 * Le JOUR (UTC) où une surface qui est un INSTANTANÉ a été observée : une atmosphère change, la carte vaut à
 * cette date et la fiche le dit (GAL-CATALOG-EXCELLENCE-001), ainsi que les latitudes complétées (`filled`).
 * Copie des champs `observed.from` et `filled` des fiches
 * `src/registry/products/textures/*-surface.json`, confrontée par `colorNature.test.ts`.
 */
export const SURFACE_OBSERVED_BY_BODY: ReadonlyMap<
  string,
  { readonly day: string; readonly filled: boolean }
> = new Map([
  ['jupiter', { day: '2025-12-11', filled: true }],
  ['saturn', { day: '2025-08-29', filled: true }],
  ['uranus', { day: '2026-10-19', filled: true }],
  ['neptune', { day: '2026-08-31', filled: true }],
]);

/**
 * Les cartes PARTIELLES : la part de la surface réellement photographiée, par quelle sonde et, si elle n'a fait que passer,
 * quel jour. Le reste est d'une teinte unie, ou complété depuis ses bords (`rest`), et la fiche le dit. Copie du champ
 * `seen` des mêmes fiches, confrontée par `colorNature.test.ts`.
 */
export const SURFACE_SEEN_BY_BODY: ReadonlyMap<
  string,
  {
    readonly share: number;
    readonly probe: string;
    /** Une seconde sonde : la carte réunit deux passages, et n'a donc pas de jour. */
    readonly alsoProbe?: string;
    readonly flyby?: string;
    readonly rest?: 'edges';
    /** Aucune sonde : un télescope au sol, dont `probe` est le nom. */
    readonly fromEarth?: true;
  }
> = new Map([
  ['ariel', { share: 0.2, probe: 'Voyager 2', flyby: '1986-01-24' }],
  ['arrokoth', { share: 0.42, probe: 'New Horizons', flyby: '2019-01-01' }],
  ['charon', { share: 0.74, probe: 'New Horizons', flyby: '2015-07-14' }],
  ['churyumov-gerasimenko', { share: 0.64, probe: 'Rosetta' }],
  ['gaspra', { share: 0.7, probe: 'Galileo', flyby: '1991-10-29' }],
  ['hartley-2', { share: 0.44, probe: 'Deep Impact', flyby: '2010-11-04' }],
  ['hydra', { share: 0.3, probe: 'New Horizons', flyby: '2015-07-14' }],
  ['lutetia', { share: 0.35, probe: 'Rosetta', flyby: '2010-07-10' }],
  ['miranda', { share: 0.3, probe: 'Voyager 2', flyby: '1986-01-24' }],
  ['nix', { share: 0.39, probe: 'New Horizons', flyby: '2015-07-14' }],
  ['oberon', { share: 0.25, probe: 'Voyager 2', flyby: '1986-01-24' }],
  ['pallas', { share: 0.92, probe: 'VLT', fromEarth: true }],
  ['pluto', { share: 0.77, probe: 'New Horizons', flyby: '2015-07-14' }],
  ['proteus', { share: 0.5, probe: 'Voyager 2', flyby: '1989-08-25' }],
  ['ryugu', { share: 0.87, probe: 'Hayabusa2', rest: 'edges' }],
  ['steins', { share: 0.43, probe: 'Rosetta', flyby: '2008-09-05' }],
  ['dinkinesh', { share: 0.34, probe: 'Lucy', flyby: '2023-11-01' }],
  ['donaldjohanson', { share: 0.31, probe: 'Lucy', flyby: '2025-04-20' }],
  ['tempel-1', { share: 0.72, probe: 'Deep Impact', alsoProbe: 'Stardust' }],
  ['titania', { share: 0.22, probe: 'Voyager 2', flyby: '1986-01-24' }],
  ['triton', { share: 0.67, probe: 'Voyager 2', flyby: '1989-08-25' }],
  ['umbriel', { share: 0.25, probe: 'Voyager 2', flyby: '1986-01-24' }],
]);

/**
 * Les mondes sans carte dont la COULEUR est mesurée (B-V et V-R publiés) : leur teinte unie (`fallbackColor`) en dérive
 * (`core/measuredColour.ts`), et leur fiche le dit. Confronté au relevé des sources par `displayAlbedo.test.ts`.
 */
export const MEASURED_TINT_BODIES: ReadonlySet<string> = new Set([
  'eris',
  'gonggong',
  'haumea',
  'makemake',
  'nereid',
  'orcus',
  'quaoar',
  'sedna',
]);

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
