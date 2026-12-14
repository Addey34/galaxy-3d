/* global console, process */
/**
 * LISIBILITÉ DE L'OMBRAGE D'UN MODÈLE EN INSPECTION (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, agent B).
 * Lit des captures de `capture-craft-inspector.mjs` (zone du modèle seule, à gauche du volet), masque l'objet (luminance
 * au-dessus du fond), et rend par engin : part des pixels d'objet « saturés » (>= 235 : plus aucun dégradé de
 * lumière, la forme d'une face ne se lit plus), part « écrasés » (< 24 : détail perdu dans le noir), et l'ÉTALEMENT
 * des luminances de l'objet (p10 -> p90, plus il est grand, plus les faces se distinguent). Un réglage de lumière est
 * bon s'il réduit la saturation des modèles clairs SANS écraser les sombres.
 *   node scripts/measure-craft-shading.mjs <dossier> [--view home|close] [--csv sortie.csv]
 */
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
const [dir, ...rest] = process.argv.slice(2);
const view = rest.includes('--view')
  ? rest[rest.indexOf('--view') + 1]
  : 'home';
const rows = [];
for (const n of readdirSync(dir)
  .filter((f) => f.endsWith(`-${view}.png`))
  .sort()) {
  const meta = await sharp(`${dir}/${n}`).metadata();
  const wide = meta.width >= 900;
  const { data, info } = await sharp(`${dir}/${n}`)
    .extract({
      left: 0,
      top: wide ? 140 : 150,
      width: wide ? 880 : meta.width,
      height: wide ? 520 : Math.round(meta.height * 0.36),
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const L = [];
  for (let i = 0; i < data.length; i += info.channels)
    L.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
  const obj = L.filter((v) => v > 14);
  obj.sort((a, b) => a - b);
  const q = (p) =>
    obj[Math.min(obj.length - 1, Math.floor(p * obj.length))] ?? 0;
  rows.push({
    craft: n.replace(`-${view}.png`, ''),
    px: obj.length,
    sat: +(
      (100 * obj.filter((v) => v >= 235).length) /
      Math.max(1, obj.length)
    ).toFixed(1),
    dark: +(
      (100 * obj.filter((v) => v < 24).length) /
      Math.max(1, obj.length)
    ).toFixed(1),
    p10: Math.round(q(0.1)),
    p50: Math.round(q(0.5)),
    p90: Math.round(q(0.9)),
    spread: Math.round(q(0.9) - q(0.1)),
  });
}
console.table(rows);
