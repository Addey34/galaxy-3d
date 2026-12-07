/**
 * NETTETÉ SANS ILLUSION (GAL-SURFACE-DEPTH-001, AC1) : l'énergie du laplacien seule confond détail et grain. Une texture
 * à grain blanc ajouté (aucune structure) paraît « plus nette » qu'un rééchantillonnage fidèle de la même mosaïque ;
 * mesuré sur Téthys 8k : 279 contre 172 (rapport 0,62), alors qu'à la demi-grille les deux énergies sont égales à 4 %.
 * Trois grandeurs, JAMAIS une seule : l'énergie du laplacien, l'énergie à la DEMI-grille (le détail réel y est encore),
 * et le RÉSIDU entre les deux images (écart quadratique moyen et autocorrélation au pas 1 : un résidu blanc, proche de 0,
 * est du grain, pas de la structure).
 */

/** Énergie du laplacien à 4 voisins, bande de 25 à 75 % des lignes (hors pôles étirés). */
export function laplacianEnergy(gray, width, height) {
  let sum = 0;
  let n = 0;
  for (let y = Math.floor(height * 0.25); y < Math.floor(height * 0.75); y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const l =
        4 * gray[i] -
        gray[i - 1] -
        gray[i + 1] -
        gray[i - width] -
        gray[i + width];
      sum += l * l;
      n++;
    }
  return sum / n;
}

/** Réduction par 2 (moyenne de blocs 2 x 2) : la demi-grille, sans noyau à discuter. */
export function halve(gray, width, height) {
  const w = width >> 1;
  const h = height >> 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 2 * y * width + 2 * x;
      out[y * w + x] =
        (gray[i] + gray[i + 1] + gray[i + width] + gray[i + width + 1] + 2) >>
        2;
    }
  return { gray: out, width: w, height: h };
}

/**
 * Écart quadratique moyen et autocorrélation au pas 1 de A - B, bande de 25 à 75 % des lignes. Les paires dont l'écart
 * dépasse `clip` niveaux sont écartées (remplissages de lacunes, repères, défauts localisés) : elles sont de la STRUCTURE
 * d'erreur, pas du grain, et fausseraient la blancheur du résidu. `clipped` en dit la part.
 */
export function residualStats(a, b, width, height, clip = 24) {
  let q = 0;
  let c = 0;
  let n = 0;
  let dropped = 0;
  for (let y = Math.floor(height * 0.25); y < Math.floor(height * 0.75); y++)
    for (let x = 0; x < width - 1; x++) {
      const i = y * width + x;
      const d0 = a[i] - b[i];
      const d1 = a[i + 1] - b[i + 1];
      if (Math.abs(d0) > clip || Math.abs(d1) > clip) {
        dropped++;
        continue;
      }
      q += d0 * d0;
      c += d0 * d1;
      n++;
    }
  return {
    rms: Math.sqrt(q / n),
    autocorrelation: q === 0 ? 0 : c / q,
    clipped: dropped / (dropped + n),
  };
}

/** Rapport d'énergie du laplacien de `a` sur `b` à la grille entière et à la demi-grille. */
export function sharpnessReport(a, b, width, height) {
  const ha = halve(a, width, height);
  const hb = halve(b, width, height);
  const full =
    laplacianEnergy(a, width, height) / laplacianEnergy(b, width, height);
  const half =
    laplacianEnergy(ha.gray, ha.width, ha.height) /
    laplacianEnergy(hb.gray, hb.width, hb.height);
  const residual = residualStats(a, b, width, height);
  return {
    fullGridRatio: full,
    halfGridRatio: half,
    ...residual,
    // Du grain : plus d'énergie à la grille entière qu'à la demi-grille ET un résidu blanc.
    grainSuspected:
      full > 1.15 &&
      Math.abs(full - half) > 0.1 &&
      Math.abs(residual.autocorrelation) < 0.25,
  };
}
