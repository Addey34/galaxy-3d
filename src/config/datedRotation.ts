import { Body } from 'astronomy-engine';

/**
 * Les corps dont la PHASE de rotation propre est dérivée de la date (modèle IAU : pôle et angle de
 * méridien W), et non intégrée depuis le chargement.
 *
 * Pourquoi une liste. La phase n'est juste que si la carte du corps suit la convention de l'UAI
 * (longitude 0 au centre de la carte, Est vers la droite, méridien origine = celui du modèle de
 * rotation). Cela se MESURE par corps (`textureOrientation.test.ts` : témoins nommés lus au
 * gazetteer) ; l'activer pour un corps non vérifié le ferait pivoter d'un angle inconnu. La Lune
 * (Mare Crisium, Tycho) et Mars (Syrtis Major) ont leur témoin ; la Terre a sa propre voie, par
 * le temps sidéral (`OrbitalMechanics.syncEarthSurfaceRotation`).
 *
 * Mercure et les corps suivants sont des manques écrits, pas des oublis : même mécanisme, à
 * ouvrir corps par corps dès qu'un témoin de longitude les tient (règle de parité du dépôt).
 * Le critère est la classification (`astroBody`), jamais un nom.
 */
export const DATED_ROTATION_BODIES: ReadonlySet<Body> = new Set([
  Body.Moon,
  Body.Mars,
]);

/** Le modèle de rotation de l'UAI d'un corps que astronomy-engine ne connaît pas, tel que publié. */
export interface PublishedRotation {
  /** Pôle nord, équatorial J2000, en degrés. */
  readonly poleRaDeg: number;
  readonly poleDecDeg: number;
  /** Angle du méridien origine à J2000 (degrés), puis sa vitesse (degrés par jour TDB). */
  readonly pmDeg: number;
  readonly pmRateDegPerDay: number;
}

/**
 * Cérès et Vesta (2026-12-24), les deux mondes que Dawn a cartographiés : axe ET phase dérivés de la date.
 *
 * Sans pôle, un corps penche de la bonne obliquité dans une direction arbitraire : le pôle sud de Vesta
 * était en hiver en juillet 2011, quand Dawn l'a photographié en plein été, et Rheasilvia restait dans le
 * noir pendant tout le séjour. Valeurs du noyau NAIF `pck00011.tpc` (BODY2000001_*, BODY2000004_*),
 * confrontées au relevé et au point subsolaire d'Horizons par `datedSurfaceRotation.test.ts`. Leur carte a son
 * témoin de longitude dans `textureOrientation.test.ts` (Haulani pour Cérès, la forme calée pour Vesta).
 * Clé : le nom du corps au catalogue. Un corps n'entre ici qu'avec ces deux témoins.
 */
export const PUBLISHED_ROTATIONS: ReadonlyMap<string, PublishedRotation> =
  new Map([
    [
      'ceres',
      {
        poleRaDeg: 291.418,
        poleDecDeg: 66.764,
        pmDeg: 170.65,
        pmRateDegPerDay: 952.1532,
      },
    ],
    [
      'vesta',
      {
        poleRaDeg: 309.031,
        poleDecDeg: 42.235,
        pmDeg: 285.39,
        pmRateDegPerDay: 1617.3329428,
      },
    ],
  ]);
