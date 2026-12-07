#!/usr/bin/env node
/* global console, process */
/**
 * Compare la netteté de deux images de même grille (GAL-SURFACE-DEPTH-001, AC1), sans confondre détail et grain.
 *
 *   node scripts/measure-sharpness.mjs <livrée.jpg> <source.tif> [--width 8192]
 *
 * La SOURCE est rééchantillonnée à la largeur de la livrée par Lanczos3 (le noyau de l'importeur et du cuiseur).
 * Sortie : rapports d'énergie du laplacien à la grille entière et à la demi-grille, écart quadratique et
 * autocorrélation du résidu, et le verdict de grain. Règle de lecture dans `scripts/lib/sharpness.mjs`.
 */
import { createRequire } from 'node:module';
import { sharpnessReport } from './lib/sharpness.mjs';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const [delivered, source] = process.argv.slice(2);
if (!delivered || !source) {
  console.error('usage : measure-sharpness.mjs <livrée> <source> [--width N]');
  process.exit(2);
}
const gray = async (pipe) => {
  const { data, info } = await pipe
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const A = await gray(sharp(delivered, { limitInputPixels: false }));
const B = await gray(
  sharp(source, { limitInputPixels: false }).resize(A.width, A.height, {
    fit: 'fill',
    kernel: 'lanczos3',
  })
);
const r = sharpnessReport(A.data, B.data, A.width, A.height);
console.log(
  JSON.stringify(
    { delivered, source, grid: `${A.width}x${A.height}`, ...r },
    null,
    2
  )
);
