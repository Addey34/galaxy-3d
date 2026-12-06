#!/usr/bin/env node
/* global console, process */
/**
 * GAL-SURFACE-DEPTH-001 (préparation) : prototype visuel. Pour un corps, recompose depuis les TUILES cuites
 * (niveau le plus fin) une fenêtre de 4 x 2 tuiles au niveau demandé et la place à côté de la même fenêtre
 * prise dans la texture globale livrée, étirée à la même taille. Gauche : texture livrée étirée ; droite : tuiles.
 *
 *   node scripts/prep/depth-crops.mjs --body tethys [--col 14 --row 8] [--level 5]
 *
 * Écrit `.cache/surface-depth-001/crops-<corps>.png` (jamais dans le dépôt).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = join(ROOT, '.cache/surface-depth-001');
const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const body = arg('body');
const report = JSON.parse(
  readFileSync(join(WORK, `report-${body}.json`), 'utf8')
);
const level = Number(arg('level', report.pyramid.maxLevel));
const col0 = Number(arg('col', 2 ** level - 2));
const row0 = Number(arg('row', 2 ** (level - 1) - 1));
const dir = report.pyramid.outDir;
const T = 256;
const W = 4 * T;
const H = 2 * T;
const tiles = [];
for (let r = 0; r < 2; r++)
  for (let c = 0; c < 4; c++)
    tiles.push({
      input: join(
        dir,
        `default/galaxy-eq2x1/${level}/${row0 + r}/${col0 + c}.jpg`
      ),
      left: c * T,
      top: r * T,
    });
const tileCrop = await sharp({
  create: { width: W, height: H, channels: 3, background: '#000' },
})
  .composite(tiles)
  .png()
  .toBuffer();

// Même fenêtre dans la texture livrée : fraction du globe couverte par le niveau demandé.
const texPath = join(ROOT, report.compare.sameGridAsTexture.textureFile);
const texMeta = await sharp(texPath).metadata();
const levelWidth = 512 * 2 ** level;
const k = texMeta.width / levelWidth;
const texCrop = await sharp(texPath)
  .extract({
    left: Math.round(col0 * T * k),
    top: Math.round(row0 * T * k),
    width: Math.round(W * k),
    height: Math.round(H * k),
  })
  .resize(W, H, { kernel: 'cubic' })
  .png()
  .toBuffer();
const out = join(WORK, `crops-${body}.png`);
await sharp({
  create: { width: W * 2 + 8, height: H, channels: 3, background: '#f00' },
})
  .composite([
    { input: texCrop, left: 0, top: 0 },
    { input: tileCrop, left: W + 8, top: 0 },
  ])
  .png()
  .toFile(out);
console.log(
  `${out} (niveau ${level}, colonnes ${col0}-${col0 + 3}, lignes ${row0}-${row0 + 1}, texture livrée ${texMeta.width} px étirée x${(1 / k).toFixed(2)}; fichiers ${readdirSync(dir).length > 0})`
);
