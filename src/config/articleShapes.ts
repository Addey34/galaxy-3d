/**
 * La forme et la rotation que publie un ARTICLE, pour un corps absent du noyau de NAIF : Hauméa, dont l'occultation du 21 janvier
 * 2017 a donné les trois demi-axes, l'axe et l'anneau (Ortiz et al. 2017). Même forme d'entrée que `naifRotation.bodies` ; les
 * nombres sont LUS dans le relevé (`articles.*.shapeOf` et `ringOf`), jamais recopiés.
 */
import type { IauRotationModel } from '@/core/iauPole';
import snapshot from './factSources.snapshot.json';

export interface ArticleShape {
  readonly body: string;
  /** Demi-axes a, b, c, en km. */
  readonly radiiKm: readonly [number, number, number];
  /** Le méridien origine est sur le grand axe (`scripts/lib/occultation-rotation.mjs`). */
  readonly rotation: IauRotationModel;
  /** L'occultation qui l'a donnée ; instant UTC, à la Terre. */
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
