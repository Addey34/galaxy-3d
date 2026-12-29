/**
 * La forme et la rotation que publie un ARTICLE, pour un corps absent du noyau de NAIF : Hauméa. L'occultation du 21 janvier 2017 a
 * donné son axe et son anneau (Ortiz et al. 2017) ; ses trois demi-axes sont ceux qui rendent l'ombre vue ce soir-là avec la phase
 * que montre sa courbe de lumière (Dunham et al. 2019). Sa lune Hi'iaka a la sienne depuis avril 2021, et Weywot, lune de Quaoar,
 * depuis juin 2023. Quaoar a la sienne depuis octobre 2026, ajustée sur trente-sept étoiles cachées. Les quatre petites lunes de Pluton
 * ont la leur depuis les photos de New Horizons, Dinkinesh et sa lune Selam la leur depuis celles de Lucy. Patrocle et Menoetius
 * ont la leur depuis l'étoile qu'ils ont cachée tous les deux en 2013. Même forme d'entrée que `naifRotation.bodies` ; les nombres sont LUS dans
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
  /**
   * La lune tourne toujours son grand axe vers ce corps (Weywot) : l'article le déduit de son éclat, qui suit l'orbite. Patrocle et
   * Menoetius se désignent l'un l'autre : ils se font face.
   */
  readonly lockedTo?: string;
  /** Photographiée de près par une sonde (Dactyle) : trois dimensions publiées, et le grand axe supposé tourné vers son corps central. */
  readonly closeUp?: true;
  /**
   * L'incertitude de la période quand elle est trop grande pour dire la face montrée aujourd'hui (Quaoar) : le grand axe n'est juste
   * qu'autour de `occultation.seenAt`.
   */
  readonly periodErrorHours?: number;
  /** Photographiée de loin par New Horizons (les petites lunes de Pluton) : axe à 10 degrés près, face montrée arbitraire. */
  readonly imaged?: true;
  /** Jamais visitée : son éclat qui varie et les étoiles qu'elle a cachées donnent ses dimensions, son axe et sa phase (cibles de Lucy). */
  readonly lightCurve?: true;
  /** Des anneaux donnent son axe (Chariklo, Chiron) ; ni le sens de sa rotation ni la face montrée ne sont publiés. */
  readonly ringed?: true;
  /** Les images montrent deux lobes, que l'ellipsoïde ne dessine pas (Kerbéros). */
  readonly twoLobes?: true;
  /**
   * Les deux lobes, chacun par ses demi-axes en km, le premier du côté du corps central (Selam) : ceux-là SONT dessinés, et `radiiKm` est
   * l'ellipsoïde qui les enveloppe.
   */
  readonly lobesKm?: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
  ];
  /**
   * L'exposant du terme polaire (Dinkinesh, `core/ellipsoid`) : l'article donne une toupie, pas un œuf. L'axe est l'opposé de celui de
   * l'orbite, dont l'article le dit à 1,3 degré ; l'origine des longitudes, qu'il ne fixe pas, est calée sur un lieu nommé par l'UAI
   * (`dinkineshMap.test.ts`). Elle ne sert plus qu'au côté jamais vu : l'autre a son relief mesuré (`dinkineshRelief.test.ts`).
   */
  readonly polarExponent?: number;
  /** L'occultation qui l'a donnée ; instant UTC, à la Terre, ou le jour seul. Pour une lune photographiée, le jour du survol. */
  readonly occultation: { readonly seenAt: string };
}

/** La section `articles` du relevé, entière ou réduite à une famille tardive. */
export interface ArticleSource {
  readonly articles: Record<
    string,
    { readonly shapeOf?: readonly ArticleShape[] }
  >;
}

export const articleShapesOf = ({ articles }: ArticleSource): ArticleShape[] =>
  Object.values(articles).flatMap(({ shapeOf }) => shapeOf ?? []);

export const ARTICLE_SHAPES: ReadonlyMap<string, ArticleShape> = new Map(
  articleShapesOf(snapshot as unknown as ArticleSource).map((shape) => [
    shape.body,
    shape,
  ])
);
