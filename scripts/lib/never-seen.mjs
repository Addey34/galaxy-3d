/**
 * LA RÉGION QU'AUCUNE SONDE N'A VUE (2026-12-25). Pur : des octets entrent, des octets sortent.
 *
 * Une mosaïque de survol écrit en NOIR ce que la sonde n'a pas pu photographier : le Nord de Triton, le Sud de Pluton et
 * celui de Charon étaient dans la nuit polaire. Peint tel quel, ce noir ment deux fois. Il fait croire à un sol noir, ou à
 * un globe entamé ; et il assombrit la moyenne de la carte, sur laquelle la luminosité affichée est réglée
 * (`src/core/displayAlbedo.ts`), donc il éclaircit d'autant la partie réellement vue.
 *
 * La règle : la région prend UNE teinte unie, la moyenne mesurée de tout ce qui a été vu. Rien n'y est dessiné, et la
 * moyenne de la carte ne change pas : c'est celle du sol observé.
 *
 * Ce qui compte comme « jamais vu » : une zone CONNEXE de pixels sans donnée, d'au moins {@link NEVER_SEEN_MIN_SHARE} de
 * la surface. L'ombre d'un cratère, un trou entre deux images n'en sont pas (`fillHoles` s'en charge).
 */

/** Plus petite part de la SURFACE (0 à 1) d'une zone tenue pour jamais vue. */
export const NEVER_SEEN_MIN_SHARE = 0.01;

/** Plus grand canal (0 à 255) d'un pixel sans donnée, après réduction de la mosaïque. */
export const NO_DATA_MAX = 2;

const toLinear = Array.from({ length: 256 }, (_, byte) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toByte = (linear) =>
  Math.round(
    255 *
      (linear <= 0.0031308
        ? linear * 12.92
        : 1.055 * linear ** (1 / 2.4) - 0.055)
  );

/**
 * Repère les régions jamais vues d'une carte équirectangulaire. La longitude est cyclique : le bord gauche touche le droit.
 *
 * `noDataMax` : à relever pour une mosaïque dont le vide n'est pas noir (Hartley 2 : gris 28), lu sur son histogramme.
 *
 * @returns {{ mask: Uint8Array, share: number, regions: number }} `mask` vaut 1 dans la région, marge comprise ; `share`
 *   est sa part de la surface, pondérée par le cosinus de la latitude, MARGE NON COMPRISE.
 */
export function neverSeenMask(
  raw,
  width,
  height,
  channels,
  marginPx = 0,
  noDataMax = NO_DATA_MAX
) {
  const count = width * height;
  const empty = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    let max = 0;
    for (let k = 0; k < channels; k++)
      max = Math.max(max, raw[i * channels + k]);
    if (max <= noDataMax) empty[i] = 1;
  }
  const rowWeight = Float64Array.from({ length: height }, (_, y) =>
    Math.cos(((y + 0.5) / height - 0.5) * Math.PI)
  );
  const surface = rowWeight.reduce((sum, w) => sum + w, 0) * width;

  const mask = new Uint8Array(count);
  const seen = new Uint8Array(count);
  const stack = new Int32Array(count);
  let share = 0;
  let regions = 0;
  for (let start = 0; start < count; start++) {
    if (!empty[start] || seen[start]) continue;
    // La pile garde tout le parcours : ce qui est derrière `read` est la zone déjà visitée.
    let write = 0;
    stack[write++] = start;
    seen[start] = 1;
    let weight = 0;
    for (let read = 0; read < write; read++) {
      const i = stack[read];
      const y = Math.floor(i / width);
      const x = i - y * width;
      weight += rowWeight[y];
      for (const j of [
        y * width + ((x + 1) % width),
        y * width + ((x + width - 1) % width),
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ])
        if (j >= 0 && empty[j] && !seen[j]) {
          seen[j] = 1;
          stack[write++] = j;
        }
    }
    if (weight / surface < NEVER_SEEN_MIN_SHARE) continue;
    share += weight / surface;
    regions += 1;
    for (let k = 0; k < write; k++) mask[stack[k]] = 1;
  }
  // Le bord d'une image s'éteint sur quelques pixels avant le vide : la marge les prend aussi.
  let front = [];
  for (let i = 0; i < count; i++) if (mask[i]) front.push(i);
  for (let step = 0; step < marginPx && front.length; step++) {
    const next = [];
    for (const i of front) {
      const y = Math.floor(i / width);
      const x = i - y * width;
      for (const j of [
        y * width + ((x + 1) % width),
        y * width + ((x + width - 1) % width),
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ])
        if (j >= 0 && !mask[j]) {
          mask[j] = 1;
          next.push(j);
        }
    }
    front = next;
  }
  return { mask, share, regions };
}

/**
 * Teinte moyenne du sol VU (hors masque), en lumière linéaire et pondérée par le cosinus de la latitude, rendue en octets.
 */
export function meanSeenTone(raw, mask, width, height, channels) {
  const sum = new Float64Array(channels);
  let weight = 0;
  for (let y = 0; y < height; y++) {
    const w = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i]) continue;
      weight += w;
      for (let k = 0; k < channels; k++)
        sum[k] += w * toLinear[raw[i * channels + k]];
    }
  }
  if (weight === 0) throw new Error('aucun pixel vu : rien à moyenner');
  return Array.from(sum, (s) => toByte(s / weight));
}

/** Peint la région jamais vue de la teinte moyenne du sol vu. Modifie `raw` et rend ce qui a été fait. */
export function fillNeverSeen(raw, width, height, channels, marginPx = 0) {
  const { mask, share, regions } = neverSeenMask(
    raw,
    width,
    height,
    channels,
    marginPx
  );
  if (regions === 0) return { share, regions, tone: null };
  const tone = meanSeenTone(raw, mask, width, height, channels);
  paintMask(raw, width, height, channels, { mask, width, height }, tone);
  return { share, regions, tone };
}

/**
 * Peint `tone` partout où `region` (un masque, éventuellement plus petit que l'image) vaut 1. La mosaïque entière de Pluton
 * fait 310 millions de pixels : sa région se repère sur une réduction, puis se reporte ici sur l'original.
 */
export function paintMask(raw, width, height, channels, region, tone) {
  for (let y = 0; y < height; y++) {
    const line = Math.floor((y * region.height) / height) * region.width;
    for (let x = 0; x < width; x++) {
      if (!region.mask[line + Math.floor((x * region.width) / width)]) continue;
      const o = (y * width + x) * channels;
      for (let k = 0; k < channels; k++) raw[o + k] = tone[k];
    }
  }
}
