import { Body } from 'astronomy-engine';
import type { IauRotationModel, NutationAngles } from '@/core/iauPole';
import {
  ARTICLE_SHAPES,
  articleShapesOf,
  type ArticleSource,
} from './articleShapes';
import snapshot from './factSources.snapshot.json';
import {
  PUBLISHED_ROTATION_BODIES,
  mapFrameOf,
} from './publishedRotationBodies';
import type { MapFrame } from './worldTraits';

/**
 * Les corps dont la PHASE de rotation propre est dérivée de la date (modèle IAU : pôle et angle de
 * méridien W), et non intégrée depuis le chargement.
 *
 * Pourquoi une liste. La phase n'est juste que si la carte du corps suit la convention de l'UAI
 * (longitude 0 au centre de la carte, Est vers la droite, méridien origine = celui du modèle de
 * rotation). Cela se MESURE par corps (`textureOrientation.test.ts` : témoins nommés lus au
 * gazetteer) ; l'activer pour un corps non vérifié le ferait pivoter d'un angle inconnu. La Lune
 * (Mare Crisium, Tycho) et Mars (Syrtis Major) ont leur témoin ; la Terre a sa propre voie, par
 * le temps sidéral (`OrbitalMechanics.syncEarthSurfaceRotation`). Mercure (ses cratères nommés se calent à 0°)
 * et Vénus (Maxwell, Hecate Chasma) sont entrées le 2026-12-24. Le Soleil le 2026-12-31 : son image n'a pas de repère, ses taches si,
 * et leurs longitudes relevées depuis 1874 retombent sur ce modèle (`sunSpots.test.ts`).
 *
 * Les manques sont écrits, pas oubliés : les nuages des quatre géantes dérivent, leurs cartes n'ont donc pas de méridien à dater.
 * Le critère est la classification (`astroBody`), jamais un nom.
 */
export const DATED_ROTATION_BODIES: ReadonlySet<Body> = new Set([
  Body.Sun,
  Body.Moon,
  Body.Mars,
  Body.Mercury,
  Body.Venus,
]);

/** Le modèle de rotation publié d'un corps que astronomy-engine ne connaît pas, et les arguments de son système. */
export interface PublishedRotation {
  readonly model: IauRotationModel;
  readonly angles: NutationAngles;
}

type Published = {
  /** Absent du relevé allégé que reçoit le navigateur (`build/clientFactSnapshot.ts`) quand le corps n'a pas de système. */
  readonly system?: number | null;
  readonly rotation: {
    readonly poleRaDeg: readonly number[];
    readonly poleDecDeg: readonly number[];
    readonly nutPrecRa?: readonly number[] | null;
    readonly nutPrecDec?: readonly number[] | null;
    readonly nutPrecPm?: readonly number[] | null;
    readonly pmDeg: number;
    readonly pmRateDegPerDay: number;
    readonly pmQuadDegPerDay2?: number;
    readonly pmDrift?: readonly (readonly number[])[];
  };
};

interface NaifRotation {
  readonly systems: Record<string, NutationAngles>;
  readonly bodies: Record<string, Published>;
}

const NAIF = (snapshot as unknown as { naifRotation: NaifRotation })
  .naifRotation;

/**
 * Le même mouvement, écrit dans le repère de la carte livrée (`mapFrameOf`). Pôle opposé : l'axe et le nœud d'où se compte W
 * changent de sens et le méridien origine ne bouge pas, donc W devient 180° − W et tourne à l'envers.
 */
export function inMapFrame(
  model: IauRotationModel,
  frame: MapFrame | undefined
): IauRotationModel {
  if (!frame) return model;
  const shifted = {
    ...model,
    pmDeg: (model.pmDeg ?? 0) + (frame.meridianShiftDeg ?? 0),
  };
  if (!frame.northFlipped) return shifted;
  if (model.pmDrift)
    throw new Error('dérive mesurée dans une carte au nord opposé : à écrire');
  return {
    ...shifted,
    poleRaDeg: shifted.poleRaDeg.map((c, k) => (k === 0 ? c + 180 : c)),
    poleDecDeg: shifted.poleDecDeg.map((c) => -c),
    pmDeg: 180 - shifted.pmDeg,
    pmRateDegPerDay: -shifted.pmRateDegPerDay,
    pmQuadDegPerDay2: -(shifted.pmQuadDegPerDay2 ?? 0),
  };
}

/** Le modèle qu'on applique à un corps du noyau NAIF, dans le repère de sa carte. */
function naifRotationOf(name: string): PublishedRotation {
  const { system, rotation } = NAIF.bodies[name]!;
  return {
    model: inMapFrame(
      {
        ...rotation,
        nutPrecRa: rotation.nutPrecRa ?? undefined,
        nutPrecDec: rotation.nutPrecDec ?? undefined,
        nutPrecPm: rotation.nutPrecPm ?? undefined,
      },
      mapFrameOf(name)
    ),
    angles: NAIF.systems[String(system)] ?? [],
  };
}

/**
 * Les corps de `publishedRotationBodies.ts`, leur modèle LU dans le relevé du noyau NAIF `pck00011.tpc`, jamais recopié. Hauméa n'y
 * est pas : son modèle vient de l'occultation de 2017 (`articleShapes.ts`).
 *
 * Sans pôle, un corps penche de la bonne obliquité dans une direction arbitraire : le pôle sud de Vesta
 * était en hiver en juillet 2011, quand Dawn l'a photographié en plein été, et Rheasilvia restait dans le
 * noir pendant tout le séjour (2026-12-24). Les lunes, elles, empruntaient le pôle de leur planète : celles d'Uranus
 * étaient dessinées tête en bas, le nord de leur carte au pôle sud, et leur phase était arbitraire.
 */
export const PUBLISHED_ROTATIONS: ReadonlyMap<string, PublishedRotation> =
  new Map([
    ...PUBLISHED_ROTATION_BODIES.map((name): [string, PublishedRotation] => [
      name,
      naifRotationOf(name),
    ]),
    ...[...ARTICLE_SHAPES].map(
      ([name, { rotation }]): [string, PublishedRotation] => [
        name,
        { model: rotation, angles: [] },
      ]
    ),
  ]);

/**
 * Les rayons, les formes et les rotations d'une famille tardive rejoignent ceux du démarrage (`config/lateWorlds.ts`). Ses
 * particularités (`adoptTraits`) doivent y être déjà : le repère de sa carte en fait partie. Les rayons se lisent dans l'objet du
 * relevé (`config/bodyFigure.ts`), partagé par les trois modules qui l'importent.
 */
export function adoptFigures(
  more: ArticleSource & { readonly naifRotation: NaifRotation }
): void {
  Object.assign(NAIF.systems, more.naifRotation.systems);
  Object.assign(NAIF.bodies, more.naifRotation.bodies);
  const rotations = PUBLISHED_ROTATIONS as Map<string, PublishedRotation>;
  for (const [name, { rotation }] of Object.entries(more.naifRotation.bodies))
    if (rotation) rotations.set(name, naifRotationOf(name));
  for (const shape of articleShapesOf(more)) {
    (ARTICLE_SHAPES as Map<string, typeof shape>).set(shape.body, shape);
    rotations.set(shape.body, { model: shape.rotation, angles: [] });
  }
}
