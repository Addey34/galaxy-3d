/**
 * LES TUILES-TÉMOINS D'UNE RÉGION CUITE (GAL-REGIONAL-EXPLORATION-001).
 *
 * Une région ne publie que les tuiles dont TOUS les échantillons sont valides : la tuile qui
 * contient le centre de la région existe rarement au plus petit niveau (elle déborde de l'image
 * source) et peut manquer plus haut si la source a des trous (Apollo 14 : 9 et 10 ne l'ont pas,
 * Apollo 16 : 9 non plus, mesuré). Sonder « la tuile du centre » rendait donc une production saine
 * non saine. Le cuiseur choisit ici, parmi les tuiles RÉELLEMENT écrites, celle dont le centre est le
 * plus proche du centre de la région, au plus petit et au plus grand niveau écrits, et la consigne
 * au manifeste (`region.probes`). `scripts/check-production.mjs` lit cette consigne.
 */
const TILE_PATH_RE = /(?:^|\/)(\d+)\/(\d+)\/(\d+)\.jpg$/;

/** `objects` : `[{ path }]` (chemins `…/<niveau>/<ligne>/<colonne>.jpg`) ; `bbox` : [ouest, sud, est, nord]. */
export function regionProbes(objects, bbox) {
  const [west, south, east, north] = bbox;
  const centreLat = (south + north) / 2;
  const centreLon = (west + east) / 2;
  const byLevel = new Map();
  for (const { path } of objects) {
    const m = TILE_PATH_RE.exec(path);
    if (!m) throw new Error(`chemin de tuile illisible : ${path}`);
    const [level, row, column] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const degrees = 180 / 2 ** level;
    const lat = 90 - (row + 0.5) * degrees;
    const lon = -180 + (column + 0.5) * degrees;
    const distance = (lat - centreLat) ** 2 + (lon - centreLon) ** 2;
    const best = byLevel.get(level);
    if (
      !best ||
      distance < best.distance ||
      (distance === best.distance &&
        (row < best.row || (row === best.row && column < best.column)))
    )
      byLevel.set(level, { level, row, column, distance });
  }
  if (byLevel.size === 0)
    throw new Error('aucune tuile écrite : pas de témoin');
  const levels = [...byLevel.keys()].sort((a, b) => a - b);
  return [levels[0], levels.at(-1)].map((level) => {
    const { row, column } = byLevel.get(level);
    return { level, row, column };
  });
}
