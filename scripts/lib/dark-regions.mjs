/**
 * RÉGIONS SOMBRES D'UNE MOSAÏQUE : LACUNE OU OMBRE ? (GAL-SURFACE-DEPTH-001, AC2)
 *
 * Une mosaïque 8 bits n'a pas de valeur « sans donnée » déclarée (l'étiquette PDS3 de Téthys n'en porte aucune) :
 * le zéro désigne à la fois ce qui n'a pas été imagé et ce qui est noir de réalité (fond d'un cratère à l'ombre).
 * Le remplissage historique de l'importeur (`fillBlackHoles`, luminance <= 8) traitait tout zéro comme une lacune
 * et le COMBLAIT par un flou : mesuré sur Téthys, 1 175 composantes de pixels nuls, dont 10 seulement ont un voisinage
 * clair ; les autres sont entourées de pixels très sombres (anneau moyen 7 à 13 sur 255, dixième centile 1 à 2) : ce
 * sont des OMBRES, et le flou y inventait du gris.
 *
 * Règle, mesurée et non devinée : une composante connexe de pixels <= `threshold` est une LACUNE si la moyenne des
 * pixels de son anneau (voisinage de `ringWidth` pixels, hors de la composante) dépasse `ringMax` ; sinon c'est une
 * OMBRE et elle est conservée telle quelle (aucun détail inventé, aucune luminosité fabriquée). Une composante dont
 * l'anneau est vide (la mosaïque entière) est une lacune.
 *
 * Pur, sans E/S : testé dans `src/config/darkRegions.test.ts`.
 */

/**
 * Seuils par défaut (mesurés sur Téthys, 8k après rééchantillonnage) : `threshold` 3 ne retient que les NOYAUX nuls
 * (une valeur de 4 à 8 est de la DONNÉE sombre, pas une lacune, et 1 à 3 n'est comblée que dans une composante à voisinage clair : l'ancien seuil de 8 en comblait 44 696 px, le nouveau
 * en comble 6 143 et en laisse 19 541 aux ombres) ; `ringMax` 40 sépare un voisinage d'ombre (anneau médian 7 à 13)
 * d'un voisinage de terrain éclairé. C'est une HEURISTIQUE : aucune valeur « sans donnée » n'est déclarée par la source,
 * et un test falsifié la garde.
 *
 * @param {Uint8Array|Buffer} lum luminance 8 bits, rangée par lignes
 * @param {number} width
 * @param {number} height
 * @param {{threshold?: number, ringMax?: number, ringWidth?: number}} [options]
 * @returns {{ gap: Uint8Array, components: number, gapComponents: number, shadowComponents: number, gapPixels: number, shadowPixels: number }}
 *   `gap[i] = 1` pour un pixel de lacune (à combler), 0 sinon (ombre ou donnée).
 */
export function classifyDarkRegions(lum, width, height, options = {}) {
  const threshold = options.threshold ?? 3;
  const ringMax = options.ringMax ?? 40;
  const ringWidth = options.ringWidth ?? 2;
  const n = width * height;
  const label = new Int32Array(n); // 0 = non visité
  const gap = new Uint8Array(n);
  const stack = new Int32Array(n);
  const members = [];
  let components = 0;
  let gapComponents = 0;
  let shadowComponents = 0;
  let gapPixels = 0;
  let shadowPixels = 0;
  for (let seed = 0; seed < n; seed++) {
    if (lum[seed] > threshold || label[seed] !== 0) continue;
    components++;
    members.length = 0;
    let top = 0;
    stack[top++] = seed;
    label[seed] = components;
    while (top > 0) {
      const p = stack[--top];
      members.push(p);
      const x = p % width;
      const y = (p - x) / width;
      if (x > 0 && lum[p - 1] <= threshold && label[p - 1] === 0) {
        label[p - 1] = components;
        stack[top++] = p - 1;
      }
      if (x < width - 1 && lum[p + 1] <= threshold && label[p + 1] === 0) {
        label[p + 1] = components;
        stack[top++] = p + 1;
      }
      if (y > 0 && lum[p - width] <= threshold && label[p - width] === 0) {
        label[p - width] = components;
        stack[top++] = p - width;
      }
      if (
        y < height - 1 &&
        lum[p + width] <= threshold &&
        label[p + width] === 0
      ) {
        label[p + width] = components;
        stack[top++] = p + width;
      }
    }
    // Anneau : pixels à moins de `ringWidth` (distance de Chebyshev) d'un membre, hors de la composante.
    let sum = 0;
    let count = 0;
    const seen = new Set();
    for (const p of members) {
      const x = p % width;
      const y = (p - x) / width;
      for (let dy = -ringWidth; dy <= ringWidth; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -ringWidth; dx <= ringWidth; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const q = yy * width + xx;
          if (label[q] === components || seen.has(q)) continue;
          seen.add(q);
          sum += lum[q];
          count++;
        }
      }
    }
    const isGap = count === 0 || sum / count > ringMax;
    if (isGap) {
      gapComponents++;
      gapPixels += members.length;
      for (const p of members) gap[p] = 1;
    } else {
      shadowComponents++;
      shadowPixels += members.length;
    }
  }
  return {
    gap,
    components,
    gapComponents,
    shadowComponents,
    gapPixels,
    shadowPixels,
  };
}
