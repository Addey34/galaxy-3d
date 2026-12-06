/**
 * Profil radial d'un système d'anneaux, GÉNÉRÉ depuis des structures publiées (PROTOTYPE, prep
 * GAL-PLANETARY-RINGS-001). Module pur : aucune E/S, aucun DOM, aucun état.
 *
 * Le moteur d'anneaux de Saturne (`createRingLayer` + `createRingMaterial`) dessine un disque plat
 * dont l'opacité vient d'une carte 1D. Ici cette carte n'est pas une image inventée : elle est
 * calculée depuis des bandes (rayon interne/externe en km, profondeur optique NORMALE publiée).
 *
 * Opacité : un anneau vu de face (incidence normale) transmet exp(-tau). Son opacité est donc
 * 1 - exp(-tau), jamais un nombre choisi. Pour un texel plus large qu'une bande étroite, on
 * intègre la couverture (fraction du texel occupée par la bande), ce qui est la moyenne que verrait
 * un détecteur de cette résolution ; les mipmaps de la texture prolongent cette moyenne au loin.
 */

/** Une bande d'anneau : un fait sourcé de la fiche, jamais un réglage de rendu. */
export interface RingBand {
  /** Rayon interne, km depuis le centre de la planète. */
  readonly innerKm: number;
  /** Rayon externe, km. */
  readonly outerKm: number;
  /** Profondeur optique normale publiée (sans dimension). */
  readonly tau: number;
}

export interface RingProfileSpan {
  /** Rayon interne du disque dessiné, en km. */
  readonly innerKm: number;
  /** Rayon externe du disque dessiné, en km. */
  readonly outerKm: number;
}

/** Opacité en incidence normale d'une couche de profondeur optique `tau`. */
export function opacityOfTau(tau: number): number {
  return tau > 0 ? 1 - Math.exp(-tau) : 0;
}

/**
 * Opacité moyenne par texel, `samples` texels répartis linéairement sur `span`.
 * Les bandes qui se recouvrent se combinent par transmissions multipliées (couches empilées).
 */
export function buildOpacityProfile(
  bands: readonly RingBand[],
  span: RingProfileSpan,
  samples: number
): Float32Array {
  if (samples < 2) throw new Error('ringProfile : au moins 2 échantillons');
  if (!(span.outerKm > span.innerKm)) {
    throw new Error('ringProfile : rayon externe <= rayon interne');
  }
  const texelKm = (span.outerKm - span.innerKm) / samples;
  // Transmission moyenne par texel (1 = vide), accumulée bande par bande.
  const transmission = new Float32Array(samples).fill(1);
  for (const band of bands) {
    if (!(band.outerKm > band.innerKm) || band.tau < 0) {
      throw new Error(
        `ringProfile : bande invalide ${band.innerKm}-${band.outerKm}`
      );
    }
    const alpha = opacityOfTau(band.tau);
    const first = Math.max(
      0,
      Math.floor((band.innerKm - span.innerKm) / texelKm)
    );
    const last = Math.min(
      samples - 1,
      Math.floor((band.outerKm - span.innerKm) / texelKm)
    );
    for (let i = first; i <= last; i++) {
      const lo = Math.max(band.innerKm, span.innerKm + i * texelKm);
      const hi = Math.min(band.outerKm, span.innerKm + (i + 1) * texelKm);
      const coverage = (hi - lo) / texelKm;
      if (coverage > 0) {
        transmission[i] = (transmission[i] ?? 1) * (1 - coverage * alpha);
      }
    }
  }
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) out[i] = 1 - (transmission[i] ?? 1);
  return out;
}

/**
 * Texture RGBA 8 bits portant l'OPACITÉ dans le canal VERT, celui que three.js lit pour
 * `alphaMap`. La couleur (réflectance) n'est pas dans la texture : elle vit sur le matériau,
 * constante par système. Une opacité inférieure à 1/510 s'arrondit à zéro, ce qui est
 * exactement ce que l'oeil ne verrait pas.
 */
export function profileToRgba(opacity: Float32Array): Uint8Array {
  const out = new Uint8Array(opacity.length * 4);
  for (let i = 0; i < opacity.length; i++) {
    out[i * 4] = 255;
    out[i * 4 + 1] = Math.round(255 * (opacity[i] ?? 0));
    out[i * 4 + 2] = 255;
    out[i * 4 + 3] = 255;
  }
  return out;
}
