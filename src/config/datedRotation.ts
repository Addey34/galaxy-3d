import { Body } from 'astronomy-engine';
import type { IauRotationModel, NutationAngles } from '@/core/iauPole';
import snapshot from './factSources.snapshot.json';
import { PUBLISHED_ROTATION_BODIES } from './publishedRotationBodies';

/**
 * Les corps dont la PHASE de rotation propre est dérivée de la date (modèle IAU : pôle et angle de
 * méridien W), et non intégrée depuis le chargement.
 *
 * Pourquoi une liste. La phase n'est juste que si la carte du corps suit la convention de l'UAI
 * (longitude 0 au centre de la carte, Est vers la droite, méridien origine = celui du modèle de
 * rotation). Cela se MESURE par corps (`textureOrientation.test.ts` : témoins nommés lus au
 * gazetteer) ; l'activer pour un corps non vérifié le ferait pivoter d'un angle inconnu. La Lune
 * (Mare Crisium, Tycho) et Mars (Syrtis Major) ont leur témoin ; la Terre a sa propre voie, par
 * le temps sidéral (`OrbitalMechanics.syncEarthSurfaceRotation`). Mercure est entrée le
 * 2026-12-24 (ses cratères nommés se calent à 0°).
 *
 * Les manques sont écrits, pas oubliés : la carte de Vénus est stockée sud en haut (`SOUTH_UP_MAPS`), et
 * les nuages des quatre géantes dérivent, leurs cartes n'ont donc pas de méridien à dater.
 * Le critère est la classification (`astroBody`), jamais un nom.
 */
export const DATED_ROTATION_BODIES: ReadonlySet<Body> = new Set([
  Body.Moon,
  Body.Mars,
  Body.Mercury,
]);

/**
 * Les corps dont la carte livrée a le SUD en haut : Vénus seule (mesuré le 2026-12-24 : les monts Maxwell, à 65° Nord,
 * y sont à 65° Sud). Le haut de leur carte se pose donc sur l'opposé du pôle nord de l'UAI. Pour tous les autres il se pose
 * sur ce pôle, y compris Uranus, qui tourne en main gauche autour de lui.
 */
export const SOUTH_UP_MAPS: ReadonlySet<Body> = new Set([Body.Venus]);

/** Le modèle de rotation publié d'un corps que astronomy-engine ne connaît pas, et les arguments de son système. */
export interface PublishedRotation {
  readonly model: IauRotationModel;
  readonly angles: NutationAngles;
}

type Published = {
  readonly system: number | null;
  readonly rotation: {
    readonly poleRaDeg: readonly number[];
    readonly poleDecDeg: readonly number[];
    readonly nutPrecRa?: readonly number[] | null;
    readonly nutPrecDec?: readonly number[] | null;
    readonly nutPrecPm?: readonly number[] | null;
    readonly pmDeg: number;
    readonly pmRateDegPerDay: number;
    readonly pmQuadDegPerDay2: number;
  };
};

const NAIF = (
  snapshot as unknown as {
    naifRotation: {
      systems: Record<string, NutationAngles>;
      bodies: Record<string, Published>;
    };
  }
).naifRotation;

/**
 * Les corps de `publishedRotationBodies.ts`, leur modèle LU dans le relevé du noyau NAIF `pck00011.tpc`, jamais recopié.
 *
 * Sans pôle, un corps penche de la bonne obliquité dans une direction arbitraire : le pôle sud de Vesta
 * était en hiver en juillet 2011, quand Dawn l'a photographié en plein été, et Rheasilvia restait dans le
 * noir pendant tout le séjour (2026-12-24). Les lunes, elles, empruntaient le pôle de leur planète : celles d'Uranus
 * étaient dessinées tête en bas, le nord de leur carte au pôle sud, et leur phase était arbitraire.
 */
export const PUBLISHED_ROTATIONS: ReadonlyMap<string, PublishedRotation> =
  new Map(
    PUBLISHED_ROTATION_BODIES.map((name) => {
      const { system, rotation } = NAIF.bodies[name]!;
      return [
        name,
        {
          model: {
            ...rotation,
            nutPrecRa: rotation.nutPrecRa ?? undefined,
            nutPrecDec: rotation.nutPrecDec ?? undefined,
            nutPrecPm: rotation.nutPrecPm ?? undefined,
          },
          angles: NAIF.systems[String(system)] ?? [],
        },
      ];
    })
  );
