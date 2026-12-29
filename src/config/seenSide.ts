/**
 * LES MONDES DONT ON PEUT MONTRER « LE CÔTÉ PHOTOGRAPHIÉ » : une carte partielle prise lors d'un passage daté, ET une rotation
 * qui suit un modèle publié, par NAIF ou par un article (Dinkinesh). Sans la seconde, la face éclairée à l'instant du passage n'est pas celle que la sonde a vue :
 * Gaspra et Lutetia montraient un autre côté que leurs images, jusqu'à ce que leur rotation soit calée (2026-12-25).
 *
 * Lu par `ui/observationBlock.ts` ; `textureOrientation.test.ts` mesure sur chaque carte que la promesse est tenue.
 */
import { ARTICLE_SHAPES } from './articleShapes';
import { SURFACE_SEEN_BY_BODY } from './colorNature';
import { PUBLISHED_ROTATION_BODIES } from './publishedRotationBodies';

const ROTATES: ReadonlySet<string> = new Set(PUBLISHED_ROTATION_BODIES);

/**
 * L'instant d'un passage que la carte ou l'index des survols n'a pas. Šteins : la trajectoire de Rosetta que sert Horizons passe à
 * 560 km de lui au lieu de 803, donc rien n'y est détecté ; l'heure est celle de l'ESA, que la visite « du plus petit au plus grand »
 * donne aussi. Tempel 1 : sa carte réunit Deep Impact (2005) et Stardust (2011), et n'a donc pas de jour ; le second passage est celui
 * que la rotation suit, et le seul dont Galaxy a la trajectoire.
 */
const PASS_AT: ReadonlyMap<string, string> = new Map([
  ['tempel-1', '2011-02-15T04:39:02Z'],
  ['steins', '2008-09-05T18:38:20Z'],
]);
export const seenSidePass = (body: string): string | null =>
  PASS_AT.get(body) ?? null;

/** Le jour (`AAAA-MM-JJ`) où la sonde a photographié ce monde, ou `null` si la scène ne peut pas le montrer honnêtement. */
export function seenSideDay(body: string): string | null {
  return ROTATES.has(body) || ARTICLE_SHAPES.has(body)
    ? (SURFACE_SEEN_BY_BODY.get(body)?.flyby ??
        seenSidePass(body)?.slice(0, 10) ??
        null)
    : null;
}

/**
 * Un corps qui CULBUTE n'a pas de « côté photographié » : chaque passage en a vu un autre. La scène sait le tourner comme il l'était
 * (`config/hyperionTumble.json`), et la caméra se place où était la sonde. Un instant par passage, celui d'une photo de près ;
 * `hyperionTumble.test.ts` exige que chacun soit une photo du relevé.
 */
export const SEEN_FROM_PROBE: ReadonlyMap<
  string,
  { readonly probe: string; readonly at: readonly string[] }
> = new Map([
  [
    'hyperion',
    {
      probe: 'cassini',
      at: [
        '2005-06-11T03:11:56Z',
        '2005-09-25T21:21:16Z',
        '2006-06-28T11:19:27Z',
        '2010-11-28T02:41:56Z',
        '2011-08-25T19:57:35Z',
      ],
    },
  ],
]);
