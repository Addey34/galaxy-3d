/**
 * VIGNETTES DE PARTAGE PAR CORPS — ce qu'affiche un lien vers `/jupiter/` quand on le colle
 * dans une messagerie ou un réseau social.
 *
 * Avant ce module, les cinquante et une pages de corps partageaient la même vignette : une
 * capture générique de la vue d'ensemble. Un lien vers Titan montrait donc le Soleil. Pour un
 * site qui vit du partage, c'est l'endroit où la page se vend — et elle vendait autre chose.
 *
 * La sphère est un VRAI rendu, pas une texture découpée dans un cercle : projection
 * orthographique de la carte équirectangulaire du corps, éclairage lambertien, bord lissé.
 * Calculée en JavaScript pur, sans GPU ni navigateur, donc DÉTERMINISTE — même entrée, même
 * image, en local comme sur le runner de CI. Les vignettes sont générées au build dans `dist/`,
 * jamais committées : elles dérivent des textures déjà versionnées.
 *
 * Module PUR (pixels et chaînes). Le décodage/encodage d'image vit dans le plugin Vite.
 */

/** Image brute non compressée — ce que produit `sharp(...).raw()`. */
import { measuredRing } from '@/config/measuredRing';
import {
  coarsenProfile,
  denseRingIoverF,
  slantOpacity,
  tauAt,
} from '@/core/denseRing';
import {
  figureNormal,
  figureRadius,
  isSphere,
  type Figure,
} from '@/core/ellipsoid';
import type { BodyRingVisual } from './bodyLandingPage';

export interface RawImage {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
}

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const SPHERE_SIZE = 440;
export const SPHERE_CENTER_X = 330;

/**
 * Largeur occupée par un corps À ANNEAUX, bord externe à bord externe.
 *
 * Plus large que `SPHERE_SIZE` parce que les anneaux de Saturne s'étendent à 2,3 rayons : à taille de
 * globe égale ils déborderaient sur le texte. C'est donc le GLOBE qui rétrécit — 115 px de rayon au
 * lieu de 220. Contre-intuitif à écrire, évident à l'écran : un lecteur reconnaît Saturne à ses
 * anneaux, pas à la taille de son disque, et l'ensemble reste plus large que n'importe quelle
 * autre vignette. Borné par le texte, qui commence à x = 620 : 330 + 270 = 600.
 */
export const RINGED_SPAN = 540;

/**
 * Inclinaison de la vue pour un corps à anneaux, en degrés.
 *
 * CHOIX DE COMPOSITION, pas une donnée physique — ne pas le lire comme l'ouverture réelle des
 * anneaux de Saturne à une date donnée (elle varie de 0° à 27° au fil de son année de 29 ans).
 * Sans inclinaison la carte équirectangulaire est projetée sans basculement, donc le plan
 * équatorial est vu par la tranche et l'anneau sort en trait. À 20° il s'ouvre franchement, le
 * pôle nord penche vers l'observateur, et l'arc proche passe devant le bas du globe — l'image
 * que tout le monde a en tête.
 */
export const RING_TILT_DEG = 20;

/**
 * Bord gauche de la colonne de texte. Exporté parce que c'est LA contrainte qui borne la largeur
 * d'un corps à anneaux : écrit deux fois, en dur dans le SVG et dans la tête de qui choisit
 * `RINGED_SPAN`, il finit par diverger sans que rien ne le dise.
 */
export const TEXT_LEFT = 620;

/**
 * Anneau à peindre autour du corps. Les rayons viennent du CATALOGUE (`config.ring`), jamais
 * d'une valeur écrite ici : c'est la même représentation que la scène 3D, pas une deuxième.
 */
export interface RingRender {
  /** Rayon interne, en rayons du corps. */
  innerRadius: number;
  /** Rayon externe, en rayons du corps. */
  outerRadius: number;
  /** Rapport d'affichage du globe, que reçoit l'anneau (`MeasuredRing.displayRatio`). */
  displayRatio: number;
  /** Profondeur optique normale et albédo linéaire à un rayon (en rayons du corps). */
  at(radius: number): {
    tau: number;
    albedo: readonly [number, number, number];
  };
}

/** Un pixel du rendu au double, en rayons du corps : 260 km pour Saturne. */
const RING_PIXEL_RADII = 260 / 60_268;

/** L'anneau mesuré d'un corps (`config/measuredRing`), celui que dessine aussi la scène 3D. */
export function cardRing(ring: BodyRingVisual): RingRender {
  const { profile, albedoAt, displayRatio } = measuredRing(ring.profile);
  // Un anneau au profil plus grossier que le pixel (Hauméa) garde le sien.
  const coarse = coarsenProfile(
    profile,
    Math.max(1, Math.round((RING_PIXEL_RADII * ring.radiusKm) / profile.stepKm))
  );
  return {
    innerRadius: ring.innerRadius,
    outerRadius: ring.outerRadius,
    displayRatio,
    at: (radius) => ({
      tau: tauAt(coarse, radius * ring.radiusKm),
      albedo: albedoAt(radius * ring.radiusKm),
    }),
  };
}

/**
 * Lumière venue d'en haut à gauche, très majoritairement de face : le terminateur tombe sur la
 * droite du disque, du côté du texte, ce qui équilibre la composition.
 *
 * L'angle de phase (21°) est le seul réglage qui compte ici, et il a été MESURÉ plutôt que
 * choisi à l'œil. À 39°, la valeur d'origine, seuls 74 % du disque terrestre passaient
 * au-dessus du plancher de lisibilité et 82 % de celui de Bennu : la géométrie n'en laissait
 * pourtant que 11 % dans l'ombre, mais l'atténuation de Lambert noie une large bande bien avant
 * le terminateur, d'autant plus visible que le corps est sombre. À 21° on monte à 80 % et 92 %.
 *
 * Ne pas aller beaucoup plus bas : le gain s'aplatit (16° ne rend que deux points de plus) et
 * une lumière frontale supprime le modelé — la sphère redevient la pastille que ce rendu existe
 * précisément pour éviter.
 */
const LIGHT: [number, number, number] = (() => {
  const raw: [number, number, number] = [-0.32, 0.17, 0.93];
  const norm = Math.hypot(...raw);
  return [raw[0] / norm, raw[1] / norm, raw[2] / norm];
})();

/**
 * Direction de la lumière, normalisée. Exportée pour les tests : sans elle, une assertion sur
 * l'ombre portée doit coder en dur des coordonnées calculées à la main pour une valeur donnée
 * de `LIGHT` — et tombe dès qu'on règle l'éclairage, en signalant un défaut qui n'existe pas.
 * Un test doit suivre la propriété, pas le chiffre.
 */
export const LIGHT_DIRECTION: readonly [number, number, number] = LIGHT;

/** Lueur minimale de la face nuit : noire pure, la sphère disparaîtrait dans le fond. */
const AMBIENT = 0.035;

const toLinear = (c: number): number => (c / 255) ** 2.2;
const toSrgb = (c: number): number =>
  Math.round(Math.min(Math.max(c, 0), 1) ** (1 / 2.2) * 255);

/** Échantillonnage bilinéaire, longitude périodique, latitude bornée. */
function sampleBilinear(
  texture: RawImage,
  u: number,
  v: number
): [number, number, number] {
  const x = (((u % 1) + 1) % 1) * texture.width - 0.5;
  const y = Math.min(Math.max(v, 0), 1) * texture.height - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.min(Math.max(Math.floor(y), 0), texture.height - 1);
  const y1 = Math.min(y0 + 1, texture.height - 1);
  const fx = x - x0;
  const fy = Math.min(Math.max(y - y0, 0), 1);
  const wrap = (xx: number): number =>
    ((xx % texture.width) + texture.width) % texture.width;
  const at = (xx: number, yy: number, c: number): number =>
    texture.data[(yy * texture.width + wrap(xx)) * texture.channels + c] ?? 0;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const top = at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx;
    const bottom = at(x0, y1, c) * (1 - fx) + at(x0 + 1, y1, c) * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

/**
 * Rend une sphère `size × size` en RGBA.
 *
 * - `texture` : carte équirectangulaire du corps, ou `null` pour une teinte unie (corps sans
 *   texture de surface — une vignette vide serait pire qu'une sphère de la bonne couleur).
 * - `emissive` : une ÉTOILE n'a pas de terminateur, elle émet. On lui applique à la place
 *   l'assombrissement centre-bord réel d'une photosphère (`1 − 0,6·(1 − μ)`, loi linéaire
 *   classique), sans quoi le Soleil ressemblerait à un disque plat.
 */
export function renderSphere(
  texture: RawImage | null,
  fallback: [number, number, number],
  size: number,
  emissive: boolean,
  ring?: RingRender | null,
  // L'ellipsoïde publié (ligne 45.3), rapporté au rayon de rendu. Absent ou rond : la sphère
  // d'avant, au bit près.
  figure?: Figure | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const center = size / 2;
  // Sans anneau, le globe remplit la case. Avec, c'est le SYSTÈME qui la remplit : le globe
  // rétrécit d'autant que l'anneau est large, sinon l'anneau sortirait du cadre.
  const radius = ring ? (size / 2 - 1) / ring.outerRadius : size / 2 - 1;
  // Inclinaison nulle sans anneau — la sphère est alors rendue exactement comme avant, au bit
  // près, ce qui garde les cinquante autres vignettes inchangées.
  const tilt = ring ? (RING_TILT_DEG * Math.PI) / 180 : 0;
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - center;
      const dy = py + 0.5 - center;
      const distance = Math.hypot(dx, dy);
      // Bord lissé sur un pixel : sans lui la silhouette crénelée se voit à l'oeil nu.
      let coverageOverride: number | null = null;
      const sphereCoverage = Math.min(Math.max(radius + 0.5 - distance, 0), 1);

      // --- le globe -------------------------------------------------------------------
      let sphere: [number, number, number] | null = null;
      let sphereZ = 0;
      if (figure && !isSphere(figure)) {
        const hit = ellipsoidHit(
          dx / radius,
          -dy / radius,
          figure,
          cosTilt,
          sinTilt
        );
        coverageOverride = Math.min(Math.max(radius * hit.margin + 0.5, 0), 1);
        if (coverageOverride > 0) {
          const p = hit.point;
          sphereZ = p.viewZ;
          const latitude = Math.asin(
            Math.min(
              Math.max(p.bodyY / Math.hypot(p.x, p.bodyY, p.bodyZ), -1),
              1
            )
          );
          const longitude = Math.atan2(p.x, p.bodyZ);
          const rgb = texture
            ? sampleBilinear(
                texture,
                longitude / (2 * Math.PI) + 0.5,
                0.5 - latitude / Math.PI
              )
            : fallback;
          const n = p.normal;
          const light = emissive
            ? 1 - 0.6 * (1 - n[2])
            : AMBIENT +
              Math.max(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2], 0);
          sphere = [
            toLinear(rgb[0]) * light,
            toLinear(rgb[1]) * light,
            toLinear(rgb[2]) * light,
          ];
        }
      } else if (sphereCoverage > 0) {
        const nx = Math.min(Math.max(dx / radius, -1), 1);
        const ny = Math.min(Math.max(-dy / radius, -1), 1);
        const nz = Math.sqrt(Math.max(1 - nx * nx - ny * ny, 0));
        sphereZ = nz;
        // Retour au repère du CORPS : la vue est inclinée, la carte ne l'est pas. Le même
        // angle sert à l'anneau juste en dessous, sinon les deux ne décriraient pas le même
        // plan équatorial et l'anneau flotterait de travers.
        const bodyY = ny * cosTilt + nz * sinTilt;
        const bodyZ = -ny * sinTilt + nz * cosTilt;

        const latitude = Math.asin(Math.min(Math.max(bodyY, -1), 1));
        const longitude = Math.atan2(nx, bodyZ);
        const rgb = texture
          ? sampleBilinear(
              texture,
              longitude / (2 * Math.PI) + 0.5,
              0.5 - latitude / Math.PI
            )
          : fallback;

        const light = emissive
          ? 1 - 0.6 * (1 - nz)
          : AMBIENT +
            Math.max(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0);
        sphere = [
          toLinear(rgb[0]) * light,
          toLinear(rgb[1]) * light,
          toLinear(rgb[2]) * light,
        ];
      }

      const coverage = coverageOverride ?? sphereCoverage;

      // --- l'anneau -------------------------------------------------------------------
      let ringColor: [number, number, number] | null = null;
      let ringAlpha = 0;
      let ringInFront = false;
      if (ring) {
        const x = dx / radius;
        const y = -dy / radius;
        // Plan équatorial incliné, passant par le centre : normale (0, cos, sin). La caméra
        // est orthographique en +Z, donc le rayon est vertical en (x, y) et on résout en z.
        const z = (-y * cosTilt) / sinTilt;
        const r = Math.hypot(x, y, z);
        if (r >= ring.innerRadius && r <= ring.outerRadius) {
          const { tau, albedo } = ring.at(r);
          // Vue en +Z : la hauteur de l'observateur au-dessus du plan est l'inclinaison elle-même.
          ringAlpha = slantOpacity(tau, sinTilt);
          if (ringAlpha > 0) {
            const mu0 = cosTilt * LIGHT[1] + sinTilt * LIGHT[2];
            // Ombre CYLINDRIQUE du globe sur l'anneau, même critère que le shader de la
            // scène : côté nuit, et à moins d'un rayon de l'axe Soleil.
            const alongSun = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
            const perpDist = Math.hypot(
              x - alongSun * LIGHT[0],
              y - alongSun * LIGHT[1],
              z - alongSun * LIGHT[2]
            );
            const sunlit = alongSun < 0 ? smoothstep(0.99, 1.01, perpDist) : 1;
            // Le mélange multiplie par l'opacité : on écrit la luminance de la matière.
            const scale = (ring.displayRatio * sunlit) / ringAlpha;
            const light = denseRingIoverF(1, tau, {
              phaseDeg: (Math.acos(LIGHT[2]) * 180) / Math.PI,
              mu: sinTilt,
              mu0: Math.abs(mu0),
              lit: mu0 > 0,
            });
            ringColor = [
              albedo[0] * light * scale,
              albedo[1] * light * scale,
              albedo[2] * light * scale,
            ];
            // Caméra en +Z : le z le plus grand est le plus proche. C'est ce test, et lui
            // seul, qui fait passer l'arc proche DEVANT le globe et cache l'arc lointain.
            ringInFront = z > sphereZ || coverage <= 0;
          }
        }
      }

      if (!sphere && !ringColor) continue;

      // Composition arrière vers avant : « source over » classique, en linéaire.
      const back = ringInFront ? sphere : ringColor;
      const backAlpha = ringInFront ? coverage : ringAlpha;
      const front = ringInFront ? ringColor : sphere;
      const frontAlpha = ringInFront ? ringAlpha : coverage;
      const index = (py * size + px) * 4;
      if (!back || backAlpha <= 0) {
        // Un seul calque : on écrit sa couleur telle quelle. Passer quand même par la
        // division du mélange ferait un `x * a / a` qui n'est pas l'identité en virgule
        // flottante — assez pour décaler d'un bit les pixels de bord des cinquante autres
        // vignettes, qui doivent rester identiques à l'octet près.
        for (let c = 0; c < 3; c++) out[index + c] = toSrgb(front?.[c] ?? 0);
        out[index + 3] = Math.round(frontAlpha * 255);
        continue;
      }
      const alpha = frontAlpha + backAlpha * (1 - frontAlpha);
      for (let c = 0; c < 3; c++) {
        const premultiplied =
          (front?.[c] ?? 0) * frontAlpha +
          (back[c] ?? 0) * backAlpha * (1 - frontAlpha);
        out[index + c] = toSrgb(alpha > 0 ? premultiplied / alpha : 0);
      }
      out[index + 3] = Math.round(alpha * 255);
    }
  }
  return out;
}

/**
 * Rayon orthographique (caméra en +Z, vue inclinée de `tilt` autour de X) contre l'ellipsoïde
 * `figure`, ramené à la case : le plus grand demi-axe vaut 1, pour que le corps la remplisse
 * comme la sphère. Rend le point le plus PROCHE, sa normale en repère de VUE, et une marge
 * signée au bord (en rayons) qui lisse la silhouette comme `coverage` lisse le cercle.
 */
function ellipsoidHit(
  x: number,
  y: number,
  figure: Figure,
  cosTilt: number,
  sinTilt: number
): {
  margin: number;
  point: {
    x: number;
    bodyY: number;
    bodyZ: number;
    viewZ: number;
    normal: [number, number, number];
  };
} {
  if (figure.polarExponent) return topHit(x, y, figure, cosTilt, sinTilt);
  const widest = Math.max(figure.a, figure.b, figure.c);
  const a = figure.a / widest;
  const b = figure.b / widest;
  const c = figure.c / widest;
  // Repère du corps : X vers le méridien origine vu de face, Y le pôle, Z vers l'observateur.
  // bodyY = y·cos + z·sin, bodyZ = −y·sin + z·cos ; F = (x/a)² + (bodyZ/b)² + (bodyY/c)².
  const qa = (sinTilt / c) ** 2 + (cosTilt / b) ** 2;
  const qb = 2 * y * cosTilt * sinTilt * (1 / c ** 2 - 1 / b ** 2);
  const qc = (x / a) ** 2 + ((y * cosTilt) / c) ** 2 + ((y * sinTilt) / b) ** 2;
  const minimum = qc - (qb * qb) / (4 * qa);
  const margin = 1 - Math.sqrt(Math.max(minimum, 0));
  const disc = qb * qb - 4 * qa * (qc - 1);
  const z = disc >= 0 ? (-qb + Math.sqrt(disc)) / (2 * qa) : -qb / (2 * qa);
  const bodyY = y * cosTilt + z * sinTilt;
  const bodyZ = -y * sinTilt + z * cosTilt;
  // Gradient en repère du corps, puis retour en repère de vue.
  const gx = x / a ** 2;
  const gy = bodyY / c ** 2;
  const gz = bodyZ / b ** 2;
  const vy = gy * cosTilt - gz * sinTilt;
  const vz = gy * sinTilt + gz * cosTilt;
  const g = Math.hypot(gx, vy, vz) || 1;
  return {
    margin,
    point: { x, bodyY, bodyZ, viewZ: z, normal: [gx / g, vy / g, vz / g] },
  };
}

/**
 * Le même rayon contre une TOUPIE (`Figure.polarExponent`, Dinkinesh), qui n'a pas de solution écrite : le long du rayon, la jauge
 * (distance au centre sur rayon de la figure) est convexe. Son minimum donne la marge au bord, sa traversée de 1 le point visible.
 */
function topHit(
  x: number,
  y: number,
  figure: Figure,
  cosTilt: number,
  sinTilt: number
): ReturnType<typeof ellipsoidHit> {
  const widest = Math.max(figure.a, figure.b, figure.c);
  const unit: Figure = {
    ...figure,
    a: figure.a / widest,
    b: figure.b / widest,
    c: figure.c / widest,
  };
  const body = (z: number): [number, number, number] => [
    x,
    y * cosTilt + z * sinTilt,
    -y * sinTilt + z * cosTilt,
  ];
  const gauge = (z: number): number => {
    const p = body(z);
    return Math.hypot(...p) / figureRadius(unit, ...p);
  };
  let [low, high] = [-1.5, 1.5];
  for (let i = 0; i < 40; i++) {
    const third = (high - low) / 3;
    if (gauge(low + third) < gauge(high - third)) high -= third;
    else low += third;
  }
  const closest = (low + high) / 2;
  const margin = 1 - gauge(closest);
  let z = closest;
  if (margin > 0) {
    let outside = 1.5;
    for (let i = 0; i < 30; i++) {
      const middle = (z + outside) / 2;
      if (gauge(middle) < 1) z = middle;
      else outside = middle;
    }
  }
  const [, bodyY, bodyZ] = body(z);
  const n = figureNormal(unit, x, bodyY, bodyZ);
  return {
    margin,
    point: {
      x,
      bodyY,
      bodyZ,
      viewZ: z,
      normal: [
        n.x,
        n.y * cosTilt - n.z * sinTilt,
        n.y * sinTilt + n.z * cosTilt,
      ],
    },
  };
}

/** Interpolation lissée entre deux bornes — même courbe que `smoothstep` en GLSL. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Générateur pseudo-aléatoire déterministe (mulberry32) : même ciel à chaque build. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fond : dégradé sombre, champ d'étoiles fixe, halo derrière la sphère. */
export function cardBackgroundSvg(emissive: boolean): string {
  const random = seeded(20260910);
  const stars: string[] = [];
  for (let i = 0; i < 160; i++) {
    const x = (random() * CARD_WIDTH).toFixed(1);
    const y = (random() * CARD_HEIGHT).toFixed(1);
    const r = (0.4 + random() * 1.1).toFixed(2);
    const o = (0.25 + random() * 0.6).toFixed(2);
    stars.push(
      `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${o}"/>`
    );
  }
  const glow = emissive ? '#ffb347' : '#3d6fb8';
  const glowOpacity = emissive ? 0.55 : 0.22;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}">` +
    '<defs>' +
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#070b16"/><stop offset="1" stop-color="#02040a"/>' +
    '</linearGradient>' +
    `<radialGradient id="glow"><stop offset="0" stop-color="${glow}" stop-opacity="${glowOpacity}"/>` +
    `<stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>` +
    '</defs>' +
    `<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#bg)"/>` +
    stars.join('') +
    `<circle cx="${SPHERE_CENTER_X}" cy="${CARD_HEIGHT / 2}" r="${SPHERE_SIZE * 0.78}" fill="url(#glow)"/>` +
    '</svg>'
  );
}

/** Marge droite que le titre ne doit jamais franchir. */
export const TEXT_RIGHT_MARGIN = 40;
/** Largeur moyenne d'un caractère gras, en fraction de la taille : estimation PRUDENTE. */
const BOLD_CHAR_WIDTH = 0.62;

/**
 * LE TITRE DE LA VIGNETTE TIENT DANS SA COLONNE (2026-10-03).
 *
 * Il était écrit à 84 px quel que soit le nom : assez pour « Encelade », le plus long des corps
 * (9 caractères), mais « 1I/ʻOumuamua » DÉBORDAIT du bord droit, vu en regardant la vignette
 * rendue, et « James Webb Space Telescope » (26 caractères) l'aurait fait de moitié. La taille
 * reste 84 tant que le nom tient, ce qui garde les vignettes des corps au bit près ; elle
 * diminue ensuite, puis le nom passe sur deux lignes sous un plancher. L'estimation est prudente,
 * et c'est un RENDU qui la juge : `socialCard.test.ts` rasterise chaque titre et exige qu'aucun
 * pixel ne franchisse la marge.
 */
function titleSvg(displayName: string, clean: (v: string) => string): string {
  const width = CARD_WIDTH - TEXT_LEFT - TEXT_RIGHT_MARGIN;
  // Un sigle est plus large que des minuscules : une capitale qui en suit une autre compte pour 1,2 (OMOTENASHI, 2026-12-31), un M qui en suit
  // une autre pour 1,6 (XMM-Newton).
  const chars = (text: string): number =>
    [...text].length +
    0.2 * (text.match(/(?<=\p{Lu})\p{Lu}/gu)?.length ?? 0) +
    0.4 * (text.match(/(?<=\p{Lu})M/gu)?.length ?? 0);
  const fits = (text: string, size: number): boolean =>
    chars(text) * size * BOLD_CHAR_WIDTH <= width;
  const line = (text: string, y: number, size: number): string =>
    `<text x="${TEXT_LEFT}" y="${y}" font-size="${size}" font-weight="700" fill="#ffffff">${clean(text)}</text>`;
  if (fits(displayName, 84)) return line(displayName, 298, 84);
  const shrunk = Math.floor(width / (chars(displayName) * BOLD_CHAR_WIDTH));
  if (shrunk >= 56) return line(displayName, 298, shrunk);
  // Deux lignes, coupées à l'espace le plus proche du milieu, à la taille qui fait tenir la plus
  // longue des deux. Un tiret est aussi une coupure (gardé en fin de première ligne) : sans lui,
  // « Churyumov–Gerasimenko », un seul mot, ne trouvait aucune coupure et sortait en
  // `font-size="0"`, un titre invisible que la garde de la marge ne pouvait pas voir (2026-10-06).
  const letters = [...displayName];
  const cuts: [string, string][] = [];
  letters.forEach((c, i) => {
    if (c === ' ')
      cuts.push([letters.slice(0, i).join(''), letters.slice(i + 1).join('')]);
    else if ((c === '–' || c === '-') && i > 0 && i < letters.length - 1)
      cuts.push([
        letters.slice(0, i + 1).join(''),
        letters.slice(i + 1).join(''),
      ]);
  });
  let best: [string, string] = [displayName, ''];
  let bestLonger = Infinity;
  for (const [a, b] of cuts) {
    const longer = Math.max([...a].length, [...b].length);
    if (longer < bestLonger) {
      bestLonger = longer;
      best = [a, b];
    }
  }
  // 56 au plus : entre la ligne « GALAXY » (ligne de base 205) et le sous-titre (352), deux
  // lignes plus grandes toucheraient l'une ou l'autre par leurs capitales ou leurs jambages.
  const size = Math.min(56, Math.floor(width / (bestLonger * BOLD_CHAR_WIDTH)));
  return line(best[0], 258, size) + line(best[1], 258 + size, size);
}

/**
 * Texte de la vignette. Tout ce qui vient du catalogue est échappé : un nom contenant `<` ou
 * `&` casserait sinon le SVG entier — et donc le build au mieux, une vignette vide au pire.
 */
export function cardTextSvg(
  displayName: string,
  facts: string[],
  domain: string,
  /**
   * La ligne sous le nom. Le défaut est celui des corps, inchangé (l'empreinte des vignettes le
   * tient octet pour octet) ; une sonde ou un interstellaire n'a pas une « orbite » à montrer
   * mais une trajectoire, d'où le second texte.
   */
  tagline = 'Live position and orbit, in 3D'
): string {
  const font = 'Segoe UI, Helvetica, Arial, DejaVu Sans, sans-serif';
  // Espaces fines insécables → espaces simples : toutes les polices système n'ont pas le
  // glyphe U+202F, et un carré vide dans une vignette de partage se voit tout de suite.
  const clean = (value: string): string =>
    escapeXml(value.replace(/\u202f/g, ' '));
  const lines = facts
    .slice(0, 2)
    .map(
      (fact, index) =>
        `<text x="${TEXT_LEFT}" y="${418 + index * 40}" font-size="25" fill="#9aabc2">${clean(fact)}</text>`
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" font-family="${font}">` +
    `<text x="${TEXT_LEFT}" y="205" font-size="22" letter-spacing="5" fill="#7fa7d9">GALAXY · 3D SOLAR SYSTEM</text>` +
    titleSvg(displayName, clean) +
    `<text x="${TEXT_LEFT}" y="352" font-size="30" fill="#c6d2e3">${clean(tagline)}</text>` +
    lines +
    `<text x="${TEXT_LEFT}" y="568" font-size="22" fill="#6fb3ff">${clean(domain)}</text>` +
    '</svg>'
  );
}

/**
 * Maillage de forme, tel que le greffon de build le lit depuis un fichier glTF binaire.
 * Coordonnées dans l'unité du fichier — `renderShape` les recentre et les met à l'échelle
 * lui-même, parce qu'un modèle publié n'a aucune raison d'arriver normalisé.
 */
/**
 * La texture d'un corps vue par l'application : chaque composante, en LINÉAIRE, multipliée par
 * son gain de luminosité (`config/displayAlbedo.ts`), puis ramenée en sRGB. La vignette n'a pas
 * la compression des hautes lumières de la scène : au-delà de 1 elle écrête (Encelade, 4 % des
 * valeurs au gain 3,5, mesuré le 2026-10-07). Un gain de 1 rend l'image intacte, au bit près.
 */
export function withDisplayGain(image: RawImage, gain: number): RawImage {
  if (gain === 1) return image;
  const lut = new Uint8Array(256);
  for (let c = 0; c < 256; c++) lut[c] = toSrgb(toLinear(c) * gain);
  const data = new Uint8Array(image.data.length);
  for (let i = 0; i < data.length; i++) data[i] = lut[image.data[i]!]!;
  return { ...image, data };
}

export interface ShapeMesh {
  /** Positions XYZ mises bout à bout, trois nombres par sommet. */
  positions: Float32Array;
  /** Indices de sommets, trois par triangle. */
  indices: Uint32Array;
  /**
   * Couleur LINÉAIRE du matériau du fichier (`baseColorFactor`), celle que l'application affiche
   * sur un modèle sans texture : la couleur cuite à l'albédo publié par
   * `scripts/bake-shape-colour.mjs`. Absente, la vignette retombe sur la teinte de repli de la
   * fiche, qui suit une autre convention (la réflectance brute en sRGB) et sortait ~2,6 fois
   * plus sombre que l'application (Lutetia, 2026-10-06).
   */
  baseColor?: [number, number, number];
  /**
   * Coordonnées d'ATLAS, deux par sommet, quand le modèle en porte (`unwrap-shape-model.mjs`,
   * 67P) : la carte se lit alors à ces coordonnées interpolées, comme l'application la lit, et non
   * par la direction du point (deux surfaces de même direction y recevraient le même pixel).
   */
  uv?: Float32Array;
}

/**
 * RENDU D'UN CORPS À PARTIR DE SA FORME RÉELLE, et non d'une sphère.
 *
 * Pourquoi ce second chemin existe. Un petit corps n'a pas de mosaïque équirectangulaire
 * publiée — il n'y en a pas pour Bennu — donc `renderSphere` n'avait que la teinte de repli à
 * étaler : sa vignette était une bille grise, qui ne disait rien de lui. Or ce qui identifie
 * Bennu, ce n'est pas sa couleur, c'est sa SILHOUETTE : la toupie à bourrelet équatorial. Le
 * modèle de forme est déjà dans le dépôt, vérifié conforme aux statistiques publiées
 * (cf. `scripts/decimate-shape-model.mjs`) ; il ne manquait qu'un rendu capable de le lire.
 *
 * Projection ORTHOGRAPHIQUE et tampon de profondeur, comme `renderSphere` : les deux vignettes
 * décrivent ainsi la même vue. Éclairage plat par triangle, avec la MÊME direction de lumière
 * et le même ambiant que la sphère — une vignette qui s'éclairerait autrement se verrait
 * immédiatement dans une galerie de partages.
 *
 * Le maillage est recentré sur son centre de gravité géométrique et mis à l'échelle sur son
 * rayon maximal. Pas sur la boîte englobante : le piège déjà payé une fois sur ce modèle
 * (`THREE.Box3.getBoundingSphere` circonscrit la BOÎTE, donc rend √3 de trop pour un corps
 * rond — le modèle était sorti 42 % trop petit).
 */
export function renderShape(
  mesh: ShapeMesh,
  fallback: [number, number, number],
  size: number,
  /**
   * Carte équirectangulaire du corps quand il en a une (Phobos, Vesta) : chaque PIXEL prend la
   * couleur de la carte à la longitude et latitude de son point de surface, interpolé entre les
   * trois sommets dans le repère du FICHIER, exactement comme l'application drape sa texture
   * (`core/modelUv.ts`, lue par fragment). Sans carte, l'aplat de repli, comme avant.
   *
   * Une couleur par TRIANGLE, lue en son centre, était un échantillonnage ponctuel : sur la
   * mosaïque de Mimas (2026-10-04), chaque facette prenait un pixel de cratère au hasard, et la
   * vignette sortait en mosaïque de facettes bruitées que la scène ne montre jamais.
   */
  texture: RawImage | null = null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const { positions, indices } = mesh;
  const vertexCount = positions.length / 3;
  if (vertexCount === 0 || indices.length < 3) return out;

  // --- recentrage et échelle ---------------------------------------------------------
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < vertexCount; i++) {
    cx += positions[i * 3]!;
    cy += positions[i * 3 + 1]!;
    cz += positions[i * 3 + 2]!;
  }
  cx /= vertexCount;
  cy /= vertexCount;
  cz /= vertexCount;

  let maxRadius = 0;
  for (let i = 0; i < vertexCount; i++) {
    const dx = positions[i * 3]! - cx;
    const dy = positions[i * 3 + 1]! - cy;
    const dz = positions[i * 3 + 2]! - cz;
    const r = Math.hypot(dx, dy, dz);
    if (r > maxRadius) maxRadius = r;
  }
  if (maxRadius <= 0) return out;

  const center = size / 2;
  const scale = (size / 2 - 1) / maxRadius;
  // Sommets projetés une seule fois : les triangles partagent leurs sommets, les reprojeter
  // par triangle referait le même calcul six fois en moyenne.
  const sx = new Float32Array(vertexCount);
  const sy = new Float32Array(vertexCount);
  const sz = new Float32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    sx[i] = center + (positions[i * 3]! - cx) * scale;
    // Y écran vers le bas, Y modèle vers le haut.
    sy[i] = center - (positions[i * 3 + 1]! - cy) * scale;
    sz[i] = (positions[i * 3 + 2]! - cz) * scale;
  }

  // --- rastérisation avec tampon de profondeur ---------------------------------------
  const depth = new Float32Array(size * size).fill(-Infinity);
  const shade = new Float32Array(size * size);
  const covered = new Uint8Array(size * size);
  const colour = texture ? new Float32Array(size * size * 3) : null;
  const linear: [number, number, number] = mesh.baseColor ?? [
    toLinear(fallback[0]),
    toLinear(fallback[1]),
    toLinear(fallback[2]),
  ];

  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t]!;
    const b = indices[t + 1]!;
    const c = indices[t + 2]!;
    const ax = sx[a]!;
    const ay = sy[a]!;
    const bx = sx[b]!;
    const by = sy[b]!;
    const cxs = sx[c]!;
    const cys = sy[c]!;

    const area = (bx - ax) * (cys - ay) - (by - ay) * (cxs - ax);
    if (area === 0) continue;

    // Normale de la face, dans le repère du modèle recentré (l'échelle est uniforme, donc
    // elle ne change pas les directions).
    const ux = positions[b * 3]! - positions[a * 3]!;
    const uy = positions[b * 3 + 1]! - positions[a * 3 + 1]!;
    const uz = positions[b * 3 + 2]! - positions[a * 3 + 2]!;
    const vx = positions[c * 3]! - positions[a * 3]!;
    const vy = positions[c * 3 + 1]! - positions[a * 3 + 1]!;
    const vz = positions[c * 3 + 2]! - positions[a * 3 + 2]!;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nLength = Math.hypot(nx, ny, nz);
    if (nLength === 0) continue;
    nx /= nLength;
    ny /= nLength;
    nz /= nLength;
    // Faces arrière écartées sur la NORMALE DU MODÈLE, pas sur le sens de parcours à l'écran.
    // La projection retourne l'axe Y (Y écran vers le bas), ce qui inverse le signe de l'aire :
    // trier sur ce signe gardait exactement les faces qui tournent le dos, dont la normale
    // pointe à l'opposé de la lumière — toute la forme sortait à l'ambiant seul, un aplat
    // presque noir. La caméra regarde selon −Z, donc une face visible a `nz > 0`, et cet
    // énoncé-là ne dépend d'aucune convention d'orientation d'écran.
    if (nz <= 0) continue;
    const light =
      AMBIENT + Math.max(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0);

    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cxs)));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cxs)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cys)));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by, cys)));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const qx = px + 0.5;
        const qy = py + 0.5;
        // Coordonnées barycentriques par aires signées — le test d'appartenance et
        // l'interpolation de profondeur en un seul calcul.
        // Normalisées par le signe de l'aire : le sens de parcours à l'écran dépend de
        // l'orientation du maillage source, dont ce rendu n'a pas à connaître la convention.
        const w0 = ((bx - ax) * (qy - ay) - (by - ay) * (qx - ax)) / area;
        const w1 = ((cxs - bx) * (qy - by) - (cys - by) * (qx - bx)) / area;
        const w2 = ((ax - cxs) * (qy - cys) - (ay - cys) * (qx - cxs)) / area;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w1 * sz[a]! + w2 * sz[b]! + w0 * sz[c]!;
        const index = py * size + px;
        if (z <= depth[index]!) continue;
        depth[index] = z;
        shade[index] = light;
        covered[index] = 1;
        if (colour && texture) {
          // Point de surface dans le repère du fichier (non recentré) : c'est là que la carte a
          // été projetée. Mêmes poids que la profondeur, mêmes conventions que
          // `drapeEquirectangular`.
          const fx =
            w1 * positions[a * 3]! +
            w2 * positions[b * 3]! +
            w0 * positions[c * 3]!;
          const fy =
            w1 * positions[a * 3 + 1]! +
            w2 * positions[b * 3 + 1]! +
            w0 * positions[c * 3 + 1]!;
          const fz =
            w1 * positions[a * 3 + 2]! +
            w2 * positions[b * 3 + 2]! +
            w0 * positions[c * 3 + 2]!;
          const r = Math.hypot(fx, fy, fz);
          const uv = mesh.uv;
          const rgb = uv
            ? sampleBilinear(
                texture,
                w1 * uv[a * 2]! + w2 * uv[b * 2]! + w0 * uv[c * 2]!,
                // v = 1 en haut de l'image, ligne 0 du tampon.
                1 -
                  (w1 * uv[a * 2 + 1]! +
                    w2 * uv[b * 2 + 1]! +
                    w0 * uv[c * 2 + 1]!)
              )
            : r > 0
              ? sampleBilinear(
                  texture,
                  0.5 + Math.atan2(-fz, fx) / (2 * Math.PI),
                  0.5 - Math.asin(Math.min(Math.max(fy / r, -1), 1)) / Math.PI
                )
              : null;
          colour.set(
            rgb
              ? [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])]
              : linear,
            index * 3
          );
        }
      }
    }
  }

  // --- report en pixels ---------------------------------------------------------------
  for (let i = 0; i < size * size; i++) {
    if (!covered[i]) continue;
    const light = shade[i]!;
    const offset = i * 4;
    const r = colour ? colour[i * 3]! : linear[0];
    const g = colour ? colour[i * 3 + 1]! : linear[1];
    const b = colour ? colour[i * 3 + 2]! : linear[2];
    out[offset] = toSrgb(r * light);
    out[offset + 1] = toSrgb(g * light);
    out[offset + 2] = toSrgb(b * light);
    out[offset + 3] = 255;
  }
  return out;
}

/**
 * LE MARQUEUR D'UN OBJET D'INSTRUMENT, là où un corps a sa sphère (2026-10-03).
 *
 * Une sonde ou un interstellaire n'a ni texture ni taille apparente : l'application le montre par
 * un POINT dans sa couche d'instrument, jamais par une sphère (l'invariant Explo). La vignette dit
 * la même chose que l'application, et rien de plus : un point lumineux de la couleur du marqueur,
 * avec son halo, à l'endroit où un corps aurait sa sphère. Peindre une boule serait inventer une
 * forme que rien ne publie.
 */
export function cardMarkerSvg(color: string): string {
  const safe = /^#[0-9a-f]{6}$/i.test(color) ? color : '#ffffff';
  const cx = SPHERE_CENTER_X;
  const cy = CARD_HEIGHT / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}">` +
    '<defs>' +
    `<radialGradient id="halo"><stop offset="0" stop-color="${safe}" stop-opacity="0.55"/>` +
    `<stop offset="1" stop-color="${safe}" stop-opacity="0"/></radialGradient>` +
    '</defs>' +
    `<circle cx="${cx}" cy="${cy}" r="90" fill="url(#halo)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="34" fill="none" stroke="${safe}" stroke-width="3" opacity="0.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="12" fill="${safe}"/>` +
    '</svg>'
  );
}
