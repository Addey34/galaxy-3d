/**
 * La forme et la rotation que publie un ARTICLE, pour un corps absent du noyau de NAIF : Hauméa. L'occultation du 21 janvier 2017 a
 * donné son axe et son anneau (Ortiz et al. 2017) ; ses trois demi-axes sont ceux qui rendent l'ombre vue ce soir-là avec la phase
 * que montre sa courbe de lumière (Dunham et al. 2019). Sa lune Hi'iaka a la sienne depuis avril 2021, et Weywot, lune de Quaoar,
 * depuis juin 2023. Quaoar a la sienne depuis octobre 2026, ajustée sur trente-sept étoiles cachées. Même forme d'entrée que `naifRotation.bodies` ; les nombres sont LUS dans
 * le relevé (`articles.*.shapeOf`), jamais recopiés.
 */
import type { IauRotationModel } from '@/core/iauPole';
import snapshot from './factSources.snapshot.json';

export interface ArticleShape {
  readonly body: string;
  /** Demi-axes a, b, c, en km. */
  readonly radiiKm: readonly [number, number, number];
  /** Le méridien origine est sur le grand axe (`scripts/lib/occultation-rotation.mjs`). */
  readonly rotation: IauRotationModel;
  /** L'axe est SUPPOSÉ, celui du corps central, et la face montrée arbitraire (Hi'iaka) : l'article ne les publie pas. */
  readonly assumedPoleOf?: string;
  /** La lune tourne toujours son grand axe vers ce corps (Weywot) : l'article le déduit de son éclat, qui suit l'orbite. */
  readonly lockedTo?: string;
  /**
   * L'incertitude de la période quand elle est trop grande pour dire la face montrée aujourd'hui (Quaoar) : le grand axe n'est juste
   * qu'autour de `occultation.seenAt`.
   */
  readonly periodErrorHours?: number;
  /** L'occultation qui l'a donnée ; instant UTC, à la Terre, ou le jour seul. */
  readonly occultation: { readonly seenAt: string };
}

const ARTICLES = (
  snapshot as unknown as {
    articles: Record<string, { readonly shapeOf?: readonly ArticleShape[] }>;
  }
).articles;

export const ARTICLE_SHAPES: ReadonlyMap<string, ArticleShape> = new Map(
  Object.values(ARTICLES)
    .flatMap(({ shapeOf }) => shapeOf ?? [])
    .map((shape) => [shape.body, shape])
);
