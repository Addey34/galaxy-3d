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
 * L'instant d'un passage que l'index des survols n'a pas. Šteins seul : la trajectoire de Rosetta que sert Horizons passe à 560 km
 * de lui au lieu de 803, donc rien n'y est détecté ; l'heure est celle de l'ESA, que la visite « du plus petit au plus grand » donne aussi.
 */
const PASS_AT: ReadonlyMap<string, string> = new Map([
  ['steins', '2008-09-05T18:38:20Z'],
]);
export const seenSidePass = (body: string): string | null =>
  PASS_AT.get(body) ?? null;

/** Le jour (`AAAA-MM-JJ`) où la sonde a photographié ce monde, ou `null` si la scène ne peut pas le montrer honnêtement. */
export function seenSideDay(body: string): string | null {
  return ROTATES.has(body) || ARTICLE_SHAPES.has(body)
    ? (SURFACE_SEEN_BY_BODY.get(body)?.flyby ?? null)
    : null;
}
