#!/usr/bin/env node
/* global console */
/**
 * GAL-SURFACE-DEPTH-001 (préparation) : tableau synthétique des rapports `report-<corps>.json` produits par
 * `depth-pipeline.mjs`, une ligne par corps, pour le rapport privé. Lecture seule.
 *
 *   node scripts/prep/depth-summary.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORK = join(
  resolve(dirname(fileURLToPath(import.meta.url)), '../..'),
  '.cache/surface-depth-001'
);
const mib = (n) => (n / 1048576).toFixed(2);
for (const body of ['io', 'rhea', 'iapetus', 'tethys']) {
  const r = JSON.parse(readFileSync(join(WORK, `report-${body}.json`), 'utf8'));
  const c = r.compare.sameGridAsTexture;
  const f = r.compare.finestLevelNewInformation;
  console.log(
    JSON.stringify({
      body,
      source: `${r.source.width}x${r.source.height}x${r.source.channels} ${r.source.metersPerPixel} m/px noData ${(r.source.noDataShare * 100).toFixed(2)}%`,
      orientation: r.orientation.chosen,
      texture: c && {
        file: c.textureFile.split('/').pop(),
        corr: Number(c.correlation.toFixed(4)),
        lumRatio: Number(c.luminanceRatioTilesOverTexture.toFixed(3)),
        sharpRatio: Number(c.sharpnessRatioTilesOverTexture.toFixed(3)),
      },
      finest: {
        level: f.level,
        srcOverLevel: Number(f.sourceWidthOverLevelWidth.toFixed(3)),
        residualRms: Number(f.residualRmsGrayLevels.toFixed(2)),
        lapTop: Number(f.laplacianEnergyTop.toFixed(1)),
        lapStretched: Number(f.laplacianEnergyBelowStretched.toFixed(1)),
      },
      MiB: mib(r.pyramid.totalBytes),
      objects: r.pyramid.tileCount,
      descentKiB: Math.round(r.budget.transferDescentToGroundBytes / 1024),
      perLevelMeanKiB: r.pyramid.levels.map((l) =>
        Number((l.meanTileBytes / 1024).toFixed(1))
      ),
      schemaValid: r.ficheSchemaValid,
    })
  );
}
