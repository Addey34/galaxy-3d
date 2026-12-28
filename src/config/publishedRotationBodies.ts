/**
 * Les corps placés sans astronomy-engine (`astroBody` absent) et dont l'axe ET la phase de rotation suivent le modèle de l'UAI relevé
 * dans le noyau NAIF (`factSources.snapshot.json`, section `naifRotation`). Clé : le nom du corps au catalogue.
 *
 * Un corps n'entre ici qu'avec DEUX preuves, tenues par des tests : son point subsolaire est celui d'Horizons
 * (`core/datedSurfaceRotation.test.ts`), et sa carte est calée en longitude (`textureOrientation.test.ts`). Une rotation
 * juste sur une carte décalée montrerait le mauvais endroit. Amalthée, Umbriel, Obéron et Protée ont une carte générée,
 * sans repère réel : rien n'y est à caler, mais leur axe, leur forme et leurs lieux nommés suivent le modèle.
 *
 * Éros (2026-12-24) a pour témoin NEAR Shoemaker, posée trois jours au même endroit : la surface du modèle est à 80 m
 * de la sonde. Gaspra, Ida et Lutetia (2026-12-25) ont leur carte pour témoin : sa partie nette tombe là où la sonde voyait
 * un sol éclairé au plus près (`asteroidMapFrame.test.ts`).
 * Bennu, Ryugu, Itokawa, Šteins, Didymos et Dimorphos (2026-12-27) suivent le noyau de leur mission, qui est celui de leur modèle de
 * forme. Témoins : la sonde touche Bennu dans le cratère Hokioi et Dimorphos entre deux rochers nommés, et le Soleil est au-dessus des
 * points où Hayabusa et Hayabusa2 se sont posées. Celui de Didymos se perd en quelques années (période à 0,0001 h près) et celui de
 * Dimorphos vaut jusqu'à l'impact de DART : la face montrée après est arbitraire, comme avant ce jour.
 * 67P (2026-12-28) n'a pas de rotation uniforme : son dégazage l'a ralentie, puis accélérée de 21 minutes par tour. Elle suit
 * l'orientation que l'ESOC a mesurée (`scripts/measured-spin.json`) ; témoin : Rosetta s'y pose sur le sol du modèle et y reste. Après la
 * mission, plus rien n'est mesuré. Tempel 1 (survol de Stardust, 2011) et Arrokoth (New Horizons, 2019) suivent le noyau de leur modèle
 * de forme, juste autour de leur survol ; témoin : la sonde y voyait le sol qu'elle a photographié.
 * Nix et Hydre (2026-12-28) suivent le noyau de New Horizons, repère de leurs modèles de forme ; témoin : la sonde y voyait le sol qu'elle a
 * photographié. Ce noyau ne vaut qu'autour du survol, il le dit lui-même : la face d'aujourd'hui est arbitraire.
 * Pallas, Hygie et Psyché (2026-12-28) suivent la rotation que DAMIT publie avec leur modèle de forme. Témoin : cinq nuits de photos de
 * Psyché au VLT, dont le modèle rend le contour à l'heure écrite (`psychePhotos.test.ts`). Leur période est assez fine pour que la face
 * d'aujourd'hui soit la bonne : à deux degrés près pour Psyché, une dizaine pour Hygie.
 * Donaldjohanson (2026-12-26) suit le noyau de la mission Lucy, qui donne aussi le repère de son modèle ; il titube (Marchi et al.
 * 2026), donc ce mouvement uniforme n'est exact qu'autour du 20 avril 2025.
 *
 * Fichier à part, sans import : `vite.config.ts` le lit pour ne livrer au navigateur que ces modèles-là.
 */
export const PUBLISHED_ROTATION_BODIES = [
  'ceres',
  'vesta',
  'eros',
  'gaspra',
  'ida',
  'lutetia',
  'donaldjohanson',
  'bennu',
  'ryugu',
  'itokawa',
  'steins',
  'didymos',
  'dimorphos',
  'churyumov-gerasimenko',
  'tempel-1',
  'arrokoth',
  'pallas',
  'hygiea',
  'psyche',
  'phobos',
  'deimos',
  'io',
  'europa',
  'ganymede',
  'callisto',
  'amalthea',
  'mimas',
  'enceladus',
  'tethys',
  'dione',
  'rhea',
  'titan',
  'iapetus',
  'ariel',
  'umbriel',
  'titania',
  'oberon',
  'miranda',
  'triton',
  'proteus',
  'pluto',
  'charon',
  'nix',
  'hydra',
] as const;

/**
 * Le repère de la CARTE et du modèle de forme livrés, quand il n'est pas celui du modèle de l'UAI. Appliqué une fois, à la
 * lecture (`datedRotation.ts`), pour que l'axe et la phase posent la carte telle qu'elle est.
 *
 *  - `northFlipped` : la carte met le nord au pôle OPPOSÉ. Ida tourne en sens rétrograde ; Thomas et al. (1996) placent son
 *    nord en RA 348,76°, Dec +87,10°, alors que l'UAI suit depuis le moment cinétique, à l'opposé. Le méridien origine est le même.
 *  - `meridianShiftDeg` : le méridien origine de la carte est à cette longitude Est du modèle. Lutetia : 164,7°, l'angle que le
 *    noyau de l'ESA `ROS_LUTETIA_RSOC_V03.TF` donne entre `LUTETIA_FIXED` et `ROS_LUTETIA`, le repère du modèle de forme livré.
 */
export const MAP_FRAMES: Readonly<
  Record<
    string,
    { readonly northFlipped?: true; readonly meridianShiftDeg?: number }
  >
> = {
  ida: { northFlipped: true },
  lutetia: { meridianShiftDeg: -164.7 },
};
