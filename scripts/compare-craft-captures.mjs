/* global console, process */
/**
 * ÉCART ENTRE DEUX JEUX DE CAPTURES (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : même nom de fichier dans deux dossiers (les sorties
 * de `qualify-craft-lean.mjs` de deux branches). Rend, par image : écart absolu moyen (/255), part des pixels dont un canal
 * diffère de plus de 8 et de plus de 24, et si les deux images sont identiques. La scène animée a un bruit propre : une vue
 * d'inspection (caméra figée) est la mesure de fidélité, la scène donne l'ordre de grandeur du bruit.
 *   node scripts/compare-craft-captures.mjs <dossierA> <dossierB>
 */
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
const [a, b] = process.argv.slice(2);
const rows = [];
for (const f of readdirSync(a)
  .filter((n) => n.endsWith('.png'))
  .sort()) {
  let A, B;
  try {
    A = await sharp(`${a}/${f}`).raw().toBuffer({ resolveWithObject: true });
    B = await sharp(`${b}/${f}`).raw().toBuffer({ resolveWithObject: true });
  } catch {
    continue;
  }
  if (A.data.length !== B.data.length) {
    rows.push({ image: f, note: 'dimensions différentes' });
    continue;
  }
  let sum = 0,
    over8 = 0,
    over24 = 0,
    same = true;
  const px = A.data.length / A.info.channels;
  for (let i = 0; i < px; i++) {
    let m = 0;
    for (let c = 0; c < Math.min(3, A.info.channels); c++) {
      const d = Math.abs(
        A.data[i * A.info.channels + c] - B.data[i * A.info.channels + c]
      );
      sum += d;
      if (d > m) m = d;
    }
    if (m > 0) same = false;
    if (m > 8) over8++;
    if (m > 24) over24++;
  }
  rows.push({
    image: f,
    meanAbs: +(sum / (px * 3)).toFixed(4),
    pctOver8: +((100 * over8) / px).toFixed(4),
    pctOver24: +((100 * over24) / px).toFixed(4),
    identical: same,
  });
}
console.table(rows);
