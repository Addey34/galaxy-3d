/* global URL */
/**
 * LES NOMS POSÉS SUR LES PHOTOS, PAS SUR DES COORDONNÉES PÉRIMÉES (2026-12-28).
 *
 * L'UAI publie pour Hypérion des coordonnées de 1982, tirées de Voyager : ce corps culbute, et aucun repère commun ne les relie au
 * modèle de forme livré. L'USGS montre en revanche chaque nom sur une photo de Cassini, et l'outil de pose sait où cette photo
 * regarde (`scripts/spice-pose/tumbler.py`). Le nom se pose donc là où la photo le montre ; la position publiée reste dans la fiche
 * du lieu, sous `published`.
 */
import { readFileSync } from 'node:fs';

const POSES = new URL('../tumbler-poses.json', import.meta.url);

/** Les formations d'un corps, déplacées là où ses photos les montrent quand elles ont été relevées ; inchangées sinon. */
export function placedOnPhotos(
  body,
  features,
  targets = JSON.parse(readFileSync(POSES, 'utf8'))
) {
  const places = Object.values(targets).find((t) => t.body === body)?.places;
  if (!places) return features;
  const missing = Object.keys(places).filter(
    (name) => !features.some((f) => f.name === name)
  );
  if (missing.length > 0)
    throw new Error(`${body} : noms relevés mais absents : ${missing}`);
  return features.map((f) =>
    places[f.name]
      ? { ...f, ...places[f.name], published: { lat: f.lat, lon: f.lon } }
      : f
  );
}
