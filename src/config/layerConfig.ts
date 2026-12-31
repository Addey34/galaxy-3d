/**
 * Fabriques de géométries et de matériaux partagées par tous les corps célestes.
 * Centralise les conventions de rendu : facteurs d'échelle des couches (surface, nuages,
 * atmosphère, lumières), finesse des sphères/anneaux et matériaux standard réutilisés.
 */
import {
  MAGNIFICATION_FADE_GLSL,
  MAGNIFICATION_FLOOR_PARS_GLSL,
  magnificationFloorUniform,
  magnificationHoldUniform,
  NO_MAGNIFICATION_HOLD,
  MAGNIFICATION_VERTEX_GLSL,
  MAGNIFICATION_VERTEX_PARS_GLSL,
} from '@/core/dataMagnification';
import {
  OCEAN_MATCH_FRAGMENT_GLSL,
  OCEAN_MATCH_FRAGMENT_PARS_GLSL,
  OCEAN_MATCH_VERTEX_GLSL,
  OCEAN_MATCH_VERTEX_PARS_GLSL,
  oceanLiftLinear,
  oceanTileLinear,
  type OceanMatch,
} from '@/core/oceanMatch';
import { isSoftwareRenderer } from '@/components/systems/rendererKind';
import { srgbByteToLinear } from '@/core/srgb';
import { deformToFigure, isSphere, type Figure } from '@/core/ellipsoid';
import * as THREE from 'three';
import { installReadingLight } from './readingLight';
import {
  TERMINATOR_GLSL,
  TERMINATOR_WRAP_ATMOSPHERE,
  TERMINATOR_WRAP_TWILIGHT_SKY,
  TERMINATOR_WRAP_CLOUDS,
  TERMINATOR_WRAP_STORM,
  TERMINATOR_WRAP_VACUUM,
  TWILIGHT_BAND_PEAK,
} from '@/core/terminator';
import {
  BOOT_QUALITY_PROFILE,
  EARTH_OCEAN_ROUGHNESS_SETTINGS,
  LIGHTING_SETTINGS,
  REALTIME_CLOUDS_SETTINGS,
  SHADER_SETTINGS,
} from './engine';
import {
  MIN_LIGHT_ATTENUATION,
  SHADOW_GAMMA,
  UMBRA_REFRACTED_LIGHT,
  UMBRA_TINT_FIT,
} from '@/core/eclipse';

const SHADOW_AWARE_UNIFORM_KEY = '__lightAttenuationUniform';

/**
 * Ajoute un hook `onBeforeCompile` en **préservant** celui déjà posé sur le
 * matériau (three.js n'accepte qu'un seul `onBeforeCompile` — sans ce chaînage,
 * un second patch shader écraserait silencieusement le premier). Le hook existant
 * s'exécute d'abord, puis le nouveau.
 */
export function chainOnBeforeCompile(
  material: THREE.Material,
  fn: NonNullable<THREE.Material['onBeforeCompile']>
): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.(shader, renderer);
    fn(shader, renderer);
  };
}

const OUTGOING_LIGHT_GLSL =
  'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

/** Retire le reflet d'un matériau standard qui n'est pas `createSurfaceMaterial` : le modèle de forme à couleur cuite. */
export function removeSpecular(material: THREE.MeshStandardMaterial): void {
  chainOnBeforeCompile(material, (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      OUTGOING_LIGHT_GLSL,
      'vec3 outgoingLight = totalDiffuse + totalEmissiveRadiance;'
    );
  });
  const previousKey = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${previousKey()}-diffuse-only`;
}

/**
 * Ramène l'océan d'un carreau à celui de la texture de base (`core/oceanMatch.ts`). Sans masque
 * (la base n'en a pas encore, ou aucun), rien n'est posé : un carreau reste ce que la source a
 * publié.
 */
export function installOceanMatch(
  material: THREE.Material,
  match: OceanMatch,
  /**
   * Le masque d'eau, par RÉFÉRENCE : l'objet `{ value }` est le même que l'uniforme du shader. Celui qui le tient
   * (la sphère) change sa valeur quand la carte `spec` change de palier ; un carreau déjà posé lit alors la
   * nouvelle carte. Passer la texture elle-même la figeait : l'ancien palier, libéré (son image fermée), était
   * re-téléversé vide à chaque image d'un carreau existant (GAL-DEVICE-QUALIFICATION-001).
   */
  mask: { value: THREE.Texture | null }
): void {
  const lift = new THREE.Vector3(...oceanLiftLinear(match));
  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uOceanMask'] = mask;
    shader.uniforms['uOceanLift'] = { value: lift };
    shader.uniforms['uOceanTile'] = {
      value: new THREE.Vector3(...oceanTileLinear(match)),
    };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>' + OCEAN_MATCH_VERTEX_PARS_GLSL
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>' + OCEAN_MATCH_VERTEX_GLSL
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>' + OCEAN_MATCH_FRAGMENT_PARS_GLSL
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>' + OCEAN_MATCH_FRAGMENT_GLSL
      );
  });
  const previousCacheKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () =>
    `${previousCacheKey ? previousCacheKey() : ''}-ocean-match`;
}

const MAGNIFICATION_FADE_KEY = '__magnificationFade';

/** Vrai si ce matériau s'efface quand sa donnée est trop grossie (`core/dataMagnification.ts`). */
export function hasMagnificationFade(material: THREE.Material): boolean {
  return material.userData[MAGNIFICATION_FADE_KEY] === true;
}

/**
 * Multiplie l'alpha FINAL du fragment par le facteur de grossissement de sa donnée. Posé en toute
 * fin de shader (`dithering_fragment`), il vaut pour n'importe quel matériau de la famille des
 * couches d'APPARENCE, quel que soit ce que son propre shader a fait de `diffuseColor.a` : nuages
 * satellite, pluie, et overlays modèle qui portent un terminateur. Les couches d'instrument
 * (température, pression, humidité) n'en ont pas : un champ de données colorié ne prétend pas
 * être une image, et sa grille y est une information.
 *
 * `hold` : la retenue du relais (`core/dataMagnification`). Seuls les nuages satellite en ont un.
 */
function installMagnificationFade(
  material: THREE.Material,
  hold: { readonly value: number } = NO_MAGNIFICATION_HOLD
): void {
  material.userData[MAGNIFICATION_FADE_KEY] = true;
  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uMagFloor'] = magnificationFloorUniform;
    shader.uniforms['uMagHold'] = hold;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>' + MAGNIFICATION_VERTEX_PARS_GLSL
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>' + MAGNIFICATION_VERTEX_GLSL
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>' +
          MAGNIFICATION_VERTEX_PARS_GLSL +
          MAGNIFICATION_FLOOR_PARS_GLSL
      )
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>' + MAGNIFICATION_FADE_GLSL
      );
  });
}

// Chaque couche est légèrement plus grande que la précédente pour éviter le
// z-fighting (deux surfaces coïncidentes causent du scintillement GPU).
// `lights` est à 1.002 et non 1.01 : trop éloigné du mesh surface casse
// le calcul de la direction lumière dans le shader (décalage visible à l'oeil).
export const LAYER_RADIUS_SCALE: Record<string, number> = {
  surface: 1.0,
  clouds: 1.01,
  thermal: 1.013,
  // Couche pluie IMERG : juste au-dessus des nuages, sous l'atmosphère.
  precip: 1.011,
  // Particules de vent : légèrement au-dessus de la pluie.
  wind: 1.012,
  atmosphere: 1.02,
  lights: 1.002,
};

/**
 * Largeur du crépuscule de chaque couche, **par son altitude réelle**.
 *
 * La règle est celle du produit : rendre le plus réaliste possible sous nos contraintes, à
 * l'échelle équivalente. Elle sépare donc les couches en deux familles, et c'est cette
 * séparation — jamais écrite jusqu'ici — qui décide de la présence d'un terminateur :
 *
 *   - **apparence physique** (nuages, précipitations) : ce sont des OBJETS qu'on verrait
 *     depuis l'orbite. Ils sont éclairés par le Soleil, donc ils s'éteignent la nuit, chacun
 *     à la largeur de SON altitude (un sommet d'orage reste au soleil après le coucher au
 *     sol). Une entrée ici.
 *   - **couche d'instrument** (température, pression, humidité, vent) : un champ de données
 *     colorié, pas une apparence. Rien à éteindre — l'assombrir la nuit ne le rendrait pas
 *     plus réaliste, cela rendrait illisible une information qui n'a jamais prétendu être une
 *     image. Même famille que le HUD et les labels (cf. l'invariant Explo). Pas d'entrée.
 *
 * Défaut réellement livré, corrigé par cette carte : les couches MODÈLE (Open-Meteo) passent
 * par `setDataOverlay`, qui remplaçait le matériau de la couche par un `MeshBasicMaterial` nu.
 * Les nuages satellite s'éteignaient donc au terminateur et les nuages modèle — la même chose
 * physique, sur le MÊME mesh — brillaient à plein régime sur la face nuit. Deux
 * représentations d'un même objet ne peuvent pas décider différemment de leur terminateur.
 */
export const LAYER_TERMINATOR_WRAP: Record<string, number | undefined> = {
  clouds: TERMINATOR_WRAP_CLOUDS,
  precip: TERMINATOR_WRAP_STORM,
};

/**
 * Couches dont l'overlay MODÈLE est un CHAMP de données colorié (légende en mm/h) et non une image :
 * il garde son terminateur mais ne s'efface pas au grossissement (2026-11-18, GAL-VISUAL-002).
 *
 * La pluie modèle est une grille de 90 x 46 (4 degrés par texel, ~26 px d'écran par texel dès que
 * le globe fait 750 px) : le fondu du lot 48 (nul au-delà de 6 px par texel) l'effaçait dès que la
 * Terre dépassait ~170 px, donc la couche cochée ne montrait rien à toute distance utile
 * (qualifié avec des bandes à 0/1/5/10/20 mm/h : visibles seulement avec le réglage « garder la
 * pluie », plancher 0,4). Ce fondu vise une IMAGE dont le grain devient une grille ; ici la grille
 * est l'information, lissée par le filtre linéaire, comme les champs température/pression.
 * Les nuages modèle gardent le fondu (ils prétendent être une image).
 */
export const MODEL_OVERLAY_FADES_WITH_MAGNIFICATION: Record<string, boolean> = {
  clouds: true,
  precip: false,
};

/**
 * Overlays modèle dont la texture porte une DONNÉE NUMÉRIQUE et non des couleurs d'affichage. La
 * couverture nuageuse est encodée en gris (`cloudCoverToRGBA`) et la MÊME texture alimente le
 * secours du shader des nuages NASA, qui lit son canal vert comme un facteur : la décoder en
 * sRGB le déformerait (g^2,2). Elle reste `NoColorSpace`. Toute autre couche modèle (température,
 * pression, humidité, pluie) écrit une palette en couleurs d'affichage, déclarée sRGB.
 */
export const MODEL_OVERLAY_IS_COLOR_PALETTE: Record<string, boolean> = {
  clouds: false,
};

// 64 segments pour les planètes : bon compromis silhouette/perf (≈ 8 k triangles).
// 128 pour les anneaux de Saturne : la géométrie RingGeometry est plate, mais ses
// subdivisions radiales déterminent la précision des UVs corrigés (_correctRingUVs).
const GEOMETRY_SEGMENTS = 64;
/**
 * Segments de la sphère d'un corps qui a un MODÈLE DE FORME (GAL-ENGINE-HEADROOM-001) : elle ne tient
 * lieu de corps que de loin (quelques pixels, parfois moins d'un) et jusqu'à l'arrivée du maillage, qui
 * la remplace. 24 segments font ~1 100 triangles contre ~8 000 : sans ce plafond, retirer le maillage
 * léger (~4 000 triangles) du démarrage AJOUTAIT ~220 000 triangles à la vue d'ensemble (mesuré en CI :
 * 1 194 001 contre 973 905, sur un plafond de 1 120 000).
 */
export const SHAPE_PROXY_SEGMENTS = 24;
// Segments haute densité pour le displacement (relief géométrique) : une carte de
// hauteur n'est visible qu'avec assez de vertices. Réservé au corps proche/
// sélectionné (cf. CelestialObject) — trop coûteux pour tous les corps en continu.
export const GEOMETRY_SEGMENTS_HI = BOOT_QUALITY_PROFILE.hiResSegments;
export const RING_SEGMENTS = 128;

export function createSphereGeometry(
  radius: number,
  layerType = 'surface',
  segments: number = GEOMETRY_SEGMENTS,
  // L'ellipsoïde publié du corps (`config/bodyFigure`), ou rien pour une sphère. Chaque sommet est
  // poussé le long de SA direction (cf. `core/ellipsoid`) : les UV, donc la latitude de la
  // texture, restent planétocentriques.
  figure: Figure | null = null
): THREE.SphereGeometry {
  const scale = LAYER_RADIUS_SCALE[layerType] ?? 1.0;
  const geometry = new THREE.SphereGeometry(radius * scale, segments, segments);
  if (figure && !isSphere(figure)) {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    deformToFigure(
      position.array as Float32Array,
      normal.array as Float32Array,
      radius * scale,
      figure
    );
    position.needsUpdate = true;
    normal.needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  }
  return geometry;
}

export function createSurfaceMaterial(
  isSun: boolean,
  fallbackColor?: number,
  // Moonlight is enabled for bodies with a night-lights layer (Earth).
  moonlight = false,
  // Earth ocean specular is bounded to prevent an overexposed white glint.
  limitSpecular = false,
  // Per-fragment eclipse shadow (needs the same world-position varying as moonlight, but is
  // independent of it — the Moon gets it without moonlight's night-lights infrastructure).
  eclipseShadow = moonlight,
  // Atmosphère : c'est elle qui diffuse la lumière au-delà du terminateur géométrique.
  // Un corps qui en a une reçoit le crépuscule large (18°, astronomique) ; les autres
  // gardent le terminateur serré historique. Cf. TERMINATOR_WRAP_ATMOSPHERE.
  hasAtmosphere = false,
  // Couleur de l'air du corps (catalogue `atmosphereColor`) : sert au bandeau crépusculaire,
  // qui est de la lumière de CIEL et doit donc porter la couleur de ce ciel-là.
  atmosphereColor?: number
): THREE.MeshBasicMaterial | THREE.MeshStandardMaterial {
  if (isSun) {
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff2cc,
      toneMapped: false,
    });
    sunMat.color.multiplyScalar(1.6);
    return sunMat;
  }
  const material = createShadowAwareStandardMaterial(
    {
      color: fallbackColor ?? 0xffffff,
      roughness: 0.7,
      metalness: 0.0,
    },
    {
      invertRoughnessMap: true,
      cloudShadow: true,
      moonlight,
      limitSpecular,
      // Un sol de poussière, de roche ou de nuages DIFFUSE la lumière : seul l'océan de la Terre porte un reflet. Le lobe
      // standard (4 % à incidence normale) s'ajoutait en blanc à l'albédo publié (`core/displayAlbedo.ts`), un voile gris
      // d'autant plus fort que le corps est sombre.
      noSpecular: !limitSpecular,
      varyOceanRoughness: limitSpecular,
      eclipseShadow,
      terminatorWrap: hasAtmosphere
        ? TERMINATOR_WRAP_ATMOSPHERE
        : TERMINATOR_WRAP_VACUUM,
      // Bandeau crépusculaire : réservé aux corps qui ont À LA FOIS une atmosphère (sans
      // elle il n'y a pas de ciel à éclairer, et le terminateur y est net par construction)
      // et le socle `moonlight` dont ce terme réutilise les varyings monde. Aujourd'hui la
      // Terre seule ; l'étendre à Vénus ou Mars demande d'y activer ces varyings, pas de
      // toucher au terme lui-même.
      twilightColor:
        hasAtmosphere && moonlight
          ? (atmosphereColor ?? SHADER_SETTINGS.atmosphere.defaultColor)
          : undefined,
    }
  );
  // L'éclairage de lecture (éteint par défaut) : la Terre, qui a ses lumières nocturnes, n'en porte pas.
  if (!moonlight) installReadingLight(material);
  return material;
}

const EARTH_OCEAN_ROUGHNESS_GLSL = `
        uniform float uEarthOceanRoughnessBase;
        uniform float uEarthOceanRoughnessVariation;
        uniform float uEarthOceanRoughnessMin;
        uniform float uEarthOceanRoughnessMax;
        float earthOceanRoughness( vec2 uv ) {
          const float tau = 6.28318530718;
          float waveA = sin( tau * ( uv.x * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.longitudeFrequencyA.toFixed(1)} + uv.y * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.latitudeFrequencyA.toFixed(1)} ) );
          float waveB = sin( tau * ( uv.x * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.longitudeFrequencyB.toFixed(1)} - uv.y * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.latitudeFrequencyB.toFixed(1)} ) );
          float waveC = sin( tau * ( uv.x * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.longitudeFrequencyC.toFixed(1)} + uv.y * ${EARTH_OCEAN_ROUGHNESS_SETTINGS.latitudeFrequencyC.toFixed(1)} ) );
          float pattern = clamp( 0.5 + 0.275 * waveA + 0.15 * waveB + 0.075 * waveC, 0.0, 1.0 );
          return clamp(
            uEarthOceanRoughnessBase
              + ( pattern - 0.5 ) * uEarthOceanRoughnessVariation,
            uEarthOceanRoughnessMin,
            uEarthOceanRoughnessMax
          );
        }`;
const REAL_CLOUDS_UNIFORM_KEY = '__realCloudsUniforms';

/**
 * Atténuation des nuages voulue par une carte du sol (1 = nuages entiers). Partagée entre la couche mondiale
 * et les carreaux régionaux : sans elle, les nuages reprenaient toute leur force à l'approche, par-dessus la
 * carte de température ou de neige (vu le 2026-12-30).
 */
export const cloudDim = { value: 1 };

export interface RealCloudsUniforms {
  enabled: { value: number };
  lumLow: { value: number };
  lumHigh: { value: number };
  satMax: { value: number };
  lumLowLand: { value: number };
  oceanMask: { value: THREE.Texture | null };
  hasOceanMask: { value: number };
  edgeSoftness: { value: number };
  satOceanBoost: { value: number };
  opticalAvailabilityLow: { value: number };
  opticalAvailabilityHigh: { value: number };
  opticalBlendRadiusTexels: { value: number };
  coverageBlendRadiusTexels: { value: number };
  dayMap: { value: THREE.Texture | null };
  hasDayMap: { value: number };
  dayStrength: { value: number };
  dayTexelSize: { value: THREE.Vector2 };
  modelMap: { value: THREE.Texture | null };
  hasModelMap: { value: number };
  modelStrength: { value: number };
  nightMap: { value: THREE.Texture | null };
  hasNightMap: { value: number };
  nightStrength: { value: number };
  nightTexelSize: { value: THREE.Vector2 };
  staticMap: { value: THREE.Texture | null };
  hasStaticMap: { value: number };
  staticStrength: { value: number };
}

export function getRealCloudsUniforms(
  material: THREE.Material
): RealCloudsUniforms | undefined {
  return material.userData[REAL_CLOUDS_UNIFORM_KEY] as
    RealCloudsUniforms | undefined;
}

/**
 * LA PALETTE DES FRACTIONS NUAGEUSES MODIS, EN TABLE (lot 54, 2026-10-18). Chaque couleur est
 * reconnue sur DEUX canaux (`null` : le canal libre), et la fraction en pour cent est
 * `base + (canal libre - offset)`. La PREMIÈRE ligne qui reconnaît une couleur l'emporte, comme
 * dans la cascade de seize `if` qu'elle remplace, valeurs inchangées.
 *
 * Pourquoi une table : sous Direct3D, ANGLE passe par le compilateur HLSL, qui dépliait la cascade
 * dans chacun de ses HUIT appels (quatre texels, jour et nuit). Mesuré sur la source de production,
 * RTX 5070 Ti : 400 ms d'édition de liens pour le programme des nuages, deux fois (faces avant et
 * arrière), payées sur le fil principal à l'approche de la Terre en Explo ; 57 ms la cascade
 * retirée. Table parcourue une fois pour quatre texels (`vec4`), bornée par un UNIFORME pour que
 * le compilateur garde une boucle : ~90 ms en isolé, 114 à 127 ms dans l'application.
 *
 * DEUX FORMES DE CODE, UNE SEULE DONNÉE. En rendu LOGICIEL (SwiftShader, celui de la CI), l'édition
 * de liens ne coûte rien (8 ms dans les deux formes) mais le processeur EXÉCUTE le shader, et la
 * table, qui évalue ses seize lignes, y coûte le double de la cascade, qui s'arrête à la première
 * (112 contre 211 ms pour 4,2 M de pixels décodés huit fois). La cascade est donc GÉNÉRÉE depuis
 * cette même table pour le rendu logiciel (`isSoftwareRenderer`, la règle partagée du lot 54).
 * Équivalence prouvée sur les 16 777 216 couleurs par `src/config/cloudFractionPalette.test.ts`,
 * qui garde la cascade d'origine pour oracle, et sur le GPU (0 écart sur 67 108 864 évaluations,
 * journal du lot 54).
 */
export const CLOUD_FRACTION_PALETTE: readonly {
  readonly key: readonly [number | null, number | null, number | null];
  readonly base: number;
  readonly offset: number;
}[] = [
  { key: [102, null, 119], base: 0, offset: 0 },
  { key: [183, null, 141], base: 6, offset: 15 },
  { key: [0, null, 100], base: 12, offset: 0 },
  { key: [0, null, 170], base: 19, offset: 0 },
  { key: [0, null, 255], base: 25, offset: 0 },
  { key: [null, 136, 238], base: 31, offset: 0 },
  { key: [null, 80, 0], base: 38, offset: 0 },
  { key: [null, 136, 0], base: 44, offset: 0 },
  { key: [null, 220, 0], base: 50, offset: 0 },
  { key: [255, 255, null], base: 57, offset: 0 },
  { key: [240, 190, null], base: 63, offset: 64 },
  { key: [187, 136, null], base: 69, offset: 0 },
  { key: [122, 90, null], base: 76, offset: 3 },
  { key: [110, 0, null], base: 82, offset: 0 },
  { key: [170, 0, null], base: 88, offset: 0 },
  { key: [255, 0, null], base: 95, offset: 0 },
];

/**
 * Le rendu de cette compilation est-il logiciel ? Un renderer sans contexte (celui des tests
 * unitaires, `{}`) compte pour matériel, la forme servie aux visiteurs.
 */
function compilesForSoftware(renderer: THREE.WebGLRenderer): boolean {
  return (
    typeof renderer?.getContext === 'function' && isSoftwareRenderer(renderer)
  );
}

const glslFloat = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
const PALETTE_SIZE = CLOUD_FRACTION_PALETTE.length;

const CLOUD_FRACTION_TABLE_GLSL = `
        // Canal libre : -1 dans la clé (valeur de canal impossible, de 0 à 255).
        const vec3 CLOUD_PALETTE_KEY[${PALETTE_SIZE}] = vec3[${PALETTE_SIZE}](
          ${CLOUD_FRACTION_PALETTE.map((e) => `vec3( ${e.key.map((k) => glslFloat(k ?? -1)).join(', ')} )`).join(',\n          ')}
        );
        const vec2 CLOUD_PALETTE_AFFINE[${PALETTE_SIZE}] = vec2[${PALETTE_SIZE}](
          ${CLOUD_FRACTION_PALETTE.map((e) => `vec2( ${glslFloat(e.base)}, ${glslFloat(e.offset)} )`).join(',\n          ')}
        );
        // La longueur de la table, en UNIFORME : bornée par une constante, la boucle serait
        // dépliée par le compilateur HLSL, ce qu'on cherche justement à éviter.
        uniform int uCloudPaletteSize;
        // Quatre couleurs à la fois (r, g et b de quatre texels). Parcours de la DERNIÈRE ligne
        // à la première : la première qui reconnaît la couleur écrit en dernier, donc l'emporte.
        // mix( a, b, bvec4 ) CHOISIT composante par composante, il n'interpole pas.
        vec4 decodeCloudFraction4( vec4 r, vec4 g, vec4 b ) {
          r = floor( r * 255.0 + 0.5 );
          g = floor( g * 255.0 + 0.5 );
          b = floor( b * 255.0 + 0.5 );
          vec4 fraction = vec4( 0.0 );
          for ( int k = uCloudPaletteSize - 1; k >= 0; k-- ) {
            vec3 key = CLOUD_PALETTE_KEY[k];
            vec3 keyed = step( 0.0, key );
            vec4 distance = max(
              max( abs( r - key.x ) * keyed.x, abs( g - key.y ) * keyed.y ),
              abs( b - key.z ) * keyed.z
            );
            vec4 free = r * ( 1.0 - keyed.x ) + g * ( 1.0 - keyed.y ) + b * ( 1.0 - keyed.z );
            vec2 affine = CLOUD_PALETTE_AFFINE[k];
            fraction = mix(
              fraction,
              ( affine.x + ( free - affine.y ) ) / 100.0,
              lessThan( distance, vec4( 1.5 ) )
            );
          }
          return fraction;
        }
`;

/** La même table en CASCADE (rendu logiciel) : la première ligne qui reconnaît la couleur rend. */
const CLOUD_FRACTION_CASCADE_GLSL = `
        float decodeCloudFraction( vec3 p ) {
          ${CLOUD_FRACTION_PALETTE.map(({ key, base, offset }) => {
            const free = 'rgb'[key.indexOf(null)];
            const test = key
              .map((k, c) =>
                k === null
                  ? null
                  : `abs( p.${'rgb'[c]} - ${glslFloat(k)} ) < 1.5`
              )
              .filter((t) => t !== null)
              .join(' && ');
            return `if ( ${test} ) return ( ${glslFloat(base)} + ( p.${free} - ${glslFloat(offset)} ) ) / 100.0;`;
          }).join('\n          ')}
          return 0.0;
        }
        vec4 decodeCloudFraction4( vec4 r, vec4 g, vec4 b ) {
          r = floor( r * 255.0 + 0.5 );
          g = floor( g * 255.0 + 0.5 );
          b = floor( b * 255.0 + 0.5 );
          return vec4(
            decodeCloudFraction( vec3( r.x, g.x, b.x ) ),
            decodeCloudFraction( vec3( r.y, g.y, b.y ) ),
            decodeCloudFraction( vec3( r.z, g.z, b.z ) ),
            decodeCloudFraction( vec3( r.w, g.w, b.w ) )
          );
        }
`;

const CLOUD_FRACTION_BILINEAR_GLSL = `
        // FRACTION NUAGEUSE INTERPOLÉE (2026-10-13). Les cartes MODIS codent la fraction dans une
        // PALETTE : interpoler deux couleurs en fabriquerait une troisième, d'où le filtrage au
        // plus proche de ces textures. Lue telle quelle, chaque texel (~20 km) devenait un carré
        // franc à l'approche. On décode donc les quatre texels voisins, puis on interpole les
        // FRACTIONS, pondérées par leur alpha (hors fauchée = pas de mesure, pas un zéro).
        // Retour : x = fraction, y = alpha interpolé (la couverture locale).
        vec2 bilinearCloudFraction( sampler2D map, vec2 uv, vec2 texel ) {
          vec2 st = uv / max( texel, vec2( 1e-6 ) ) - 0.5;
          vec2 cell = floor( st );
          vec2 f = st - cell;
          vec2 uv00 = ( cell + 0.5 ) * texel;
          float v0 = clamp( uv00.y, 0.0, 1.0 );
          float v1 = clamp( uv00.y + texel.y, 0.0, 1.0 );
          vec4 c00 = texture2D( map, vec2( uv00.x, v0 ) );
          vec4 c10 = texture2D( map, vec2( uv00.x + texel.x, v0 ) );
          vec4 c01 = texture2D( map, vec2( uv00.x, v1 ) );
          vec4 c11 = texture2D( map, vec2( uv00.x + texel.x, v1 ) );
          float w = mix( mix( c00.a, c10.a, f.x ), mix( c01.a, c11.a, f.x ), f.y );
          vec4 fractions = decodeCloudFraction4(
            vec4( c00.r, c10.r, c01.r, c11.r ),
            vec4( c00.g, c10.g, c01.g, c11.g ),
            vec4( c00.b, c10.b, c01.b, c11.b )
          );
          float n = mix(
            mix( fractions.x * c00.a, fractions.y * c10.a, f.x ),
            mix( fractions.z * c01.a, fractions.w * c11.a, f.x ),
            f.y
          );
          return vec2( n / max( w, 0.001 ), w );
        }`;

export const REAL_CLOUDS_PARS_GLSL = `
        // Sous USE_MAP : sans image posée, map n'est pas déclaré et ces fonctions ne
        // compileraient pas (mesuré : l'erreur de shader du matériau nuages au démarrage).
        #ifdef USE_MAP
        // L'ALPHA D'UN TEXEL True Color : blanc lumineux et désaturé = nuage, sol coloré rejeté.
        // Deux seuils bas, sur l'océan (fond sombre) et sur la terre (sable clair ≈ nuage), la
        // distinction venant du canal r de la carte océan (téléversée en R8).
        float extractCloudAlpha( vec2 uv, vec2 gx, vec2 gy ) {
          vec3 rc = textureGrad( map, uv, gx, gy ).rgb;
          float rcMax = max( rc.r, max( rc.g, rc.b ) );
          float rcMin = min( rc.r, min( rc.g, rc.b ) );
          float rcSat = rcMax > 0.0001 ? ( rcMax - rcMin ) / rcMax : 0.0;
          float rcOcean = uHasOceanMask > 0.5
            ? textureGrad( uCloudOceanMask, uv, gx, gy ).r
            : 0.0;
          float rcLumLow = mix( uCloudLumLowLand, uCloudLumLow, rcOcean );
          float rcBright = smoothstep( rcLumLow, uCloudLumHigh, rcMin );
          float rcSatMax = uCloudSatMax + rcOcean * uCloudSatOceanBoost;
          float rcDesat = 1.0 - smoothstep( rcSatMax, rcSatMax + uCloudEdgeSoft, rcSat );
          return rcBright * rcDesat;
        }
        // EXTRAIRE PUIS INTERPOLER (2026-10-13). L'image True Color vaut ~20 km par texel. Le
        // filtrage bilinéaire du GPU interpolait les COULEURS, puis les seuils ci-dessus
        // découpaient ce dégradé : des contours alignés sur la grille des texels, donc des carrés
        // de ~15 px d'écran à 1 000 km d'altitude, mesurés. Un seuil ne commute pas avec une
        // moyenne : on extrait l'alpha aux quatre texels voisins et on interpole l'alpha.
        // Les quatre lectures portent les dérivées de l'UV CONTINU (textureGrad) : celles de la
        // coordonnée de texel, constante par cellule, sautent à chaque frontière, et le GPU y
        // choisissait le niveau de mipmap le plus grossier (des points sombres alignés).
        float bilinearCloudAlpha( vec2 uv ) {
          vec2 texel = 1.0 / vec2( textureSize( map, 0 ) );
          vec2 gx = dFdx( uv );
          vec2 gy = dFdy( uv );
          vec2 st = uv / texel - 0.5;
          vec2 cell = floor( st );
          vec2 f = st - cell;
          vec2 uv00 = ( cell + 0.5 ) * texel;
          float v0 = clamp( uv00.y, 0.0, 1.0 );
          float v1 = clamp( uv00.y + texel.y, 0.0, 1.0 );
          float a00 = extractCloudAlpha( vec2( uv00.x, v0 ), gx, gy );
          float a10 = extractCloudAlpha( vec2( uv00.x + texel.x, v0 ), gx, gy );
          float a01 = extractCloudAlpha( vec2( uv00.x, v1 ), gx, gy );
          float a11 = extractCloudAlpha( vec2( uv00.x + texel.x, v1 ), gx, gy );
          return mix( mix( a00, a10, f.x ), mix( a01, a11, f.x ), f.y );
        }
        // RECONSTRUCTION LISSE (2026-10-19), pour le mode « garder les nuages de près » : une
        // B-spline cubique de l'alpha extrait, sur 4 x 4 texels. Elle ne crée AUCUN détail (c'est
        // la même donnée, lissée), elle transforme les carrés d'un texel en formes arrondies.
        // Les dérivées arrivent en paramètre : cette fonction est appelée dans une branche, où
        // en prendre serait indéfini.
        float cubicCloudAlpha( vec2 uv, vec2 gx, vec2 gy ) {
          vec2 texel = 1.0 / vec2( textureSize( map, 0 ) );
          vec2 st = uv / texel - 0.5;
          vec2 cell = floor( st );
          vec2 f = st - cell;
          vec2 f2 = f * f;
          vec2 f3 = f2 * f;
          vec2 w0 = ( 1.0 - 3.0 * f + 3.0 * f2 - f3 ) / 6.0;
          vec2 w1 = ( 4.0 - 6.0 * f2 + 3.0 * f3 ) / 6.0;
          vec2 w2 = ( 1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3 ) / 6.0;
          vec2 w3 = f3 / 6.0;
          vec4 wx = vec4( w0.x, w1.x, w2.x, w3.x );
          vec4 wy = vec4( w0.y, w1.y, w2.y, w3.y );
          float acc = 0.0;
          // Déroulée à la main : indexer un vec4 par une variable de boucle fait avertir le
          // compilateur de D3D (« variable potentiellement non initialisée »).
          for ( int j = 0; j < 4; j ++ ) {
            float wj = j == 0 ? wy.x : j == 1 ? wy.y : j == 2 ? wy.z : wy.w;
            float v = clamp( ( cell.y + 0.5 + float( j - 1 ) ) * texel.y, 0.0, 1.0 );
            for ( int i = 0; i < 4; i ++ ) {
              float wi = i == 0 ? wx.x : i == 1 ? wx.y : i == 2 ? wx.z : wx.w;
              float u = ( cell.x + 0.5 + float( i - 1 ) ) * texel.x;
              acc += wi * wj * extractCloudAlpha( vec2( u, v ), gx, gy );
            }
          }
          return acc;
        }
        // LA COMPOSITION des nuages réels (extraite du corps du shader le 2026-11-25, sans changer une opération) :
        // l'alpha vraies couleurs, puis les masques MODIS (jour, nuit) là SEULEMENT où l'optique manque (bord de
        // fauchée, nuit), sous une porte de couverture. mapUv lit l'image vraies couleurs, maskUv les masques
        // mondiaux ; la couche mondiale passe deux fois le même UV, la régionale l'UV de sa tuile puis l'UV mondial.
        float composeCloudAlpha( float rcAlpha, vec2 mapUv, vec2 maskUv, vec2 opticalStep ) {
          // Lissage de la frontière True Color/no-data : la décision de bascule vers MODIS
          // est spatiale, tandis que rcMax reste local pour extraire les nuages optiques.
          // opticalStep arrive en paramètre, dans l'UV de la CARTE (la mondiale : le texel du masque × le rayon).
          // Bornage vertical des voisins : sans lui, le voisin +opticalStep.y DÉPASSE v=1 au
          // pôle Sud et, avec wrapT=ClampToEdge, retombe sur la BANDE no-data du bord d'image.
          // opticalNeighbourMax s'effondre alors le long d'un CERCLE de latitude fixe → bascule
          // nette vers le masque MODIS = « déchirure circulaire » au pôle. On clampe donc la
          // coordonnée v des voisins verticaux à [0,1] : au pôle, le voisin = le pixel courant,
          // pas le bord no-data. Aucun effet ailleurs (loin des bords, le clamp est inactif).
          float opticalUp = clamp( mapUv.y - opticalStep.y, 0.0, 1.0 );
          float opticalDown = clamp( mapUv.y + opticalStep.y, 0.0, 1.0 );
          vec3 optN = texture2D( map, mapUv ).rgb;
          vec3 optL = texture2D( map, vec2( mapUv.x - opticalStep.x, mapUv.y ) ).rgb;
          vec3 optR = texture2D( map, vec2( mapUv.x + opticalStep.x, mapUv.y ) ).rgb;
          vec3 optU = texture2D( map, vec2( mapUv.x, opticalUp ) ).rgb;
          vec3 optD = texture2D( map, vec2( mapUv.x, opticalDown ) ).rgb;
          float opticalNeighbourMax = (
              max( optN.r, max( optN.g, optN.b ) )
              + max( optL.r, max( optL.g, optL.b ) )
              + max( optR.r, max( optR.g, optR.b ) )
              + max( optU.r, max( optU.g, optU.b ) )
              + max( optD.r, max( optD.g, optD.b ) )
            ) / 5.0;
          float opticalAvailability = smoothstep(
            uCloudOpticalAvailabilityLow,
            uCloudOpticalAvailabilityHigh,
            opticalNeighbourMax
          );
          // Voisins verticaux clampés en v (même raison qu'opticalNeighbourMax : pas de
          // rabattement sur la bande de bord au pôle → pas d'anneau).
          // FRACTION locale : décodée aux quatre texels voisins PUIS interpolée (cf.
          // bilinearCloudFraction) ; lue au plus proche, elle peignait des carrés de ~20 km.
          float dY = uCloudDayTexelSize.y;
          vec2 dayBilinear = bilinearCloudFraction( uCloudDayMap, maskUv, uCloudDayTexelSize );
          float dayFraction = dayBilinear.x;
          // COUVERTURE (frontière douce) : l'alpha MODIS est binaire (1 sur la fauchée, 0 hors) →
          // une frontière NETTE = déchirure. On l'étale sur une LARGE bande verticale (rayon
          // uCloudOpticalBlendRadiusTexels) : la moyenne des alphas sur ~16 texels donne une rampe
          // 0→1 progressive au lieu d'une marche, donc une jonction fondue avec la True Color.
          float dCov = dY * uCloudCoverageBlendRadiusTexels;
          float dayCoverRaw = (
              texture2D( uCloudDayMap, vec2( maskUv.x, clamp( maskUv.y - dCov * 2.0, 0.0, 1.0 ) ) ).a
              + texture2D( uCloudDayMap, vec2( maskUv.x, clamp( maskUv.y - dCov, 0.0, 1.0 ) ) ).a
              + dayBilinear.y
              + texture2D( uCloudDayMap, vec2( maskUv.x, clamp( maskUv.y + dCov, 0.0, 1.0 ) ) ).a
              + texture2D( uCloudDayMap, vec2( maskUv.x, clamp( maskUv.y + dCov * 2.0, 0.0, 1.0 ) ) ).a
            ) / 5.0;
          float dayCoverage = dayCoverRaw * uHasCloudDayMap;
          float dayAlpha = pow( clamp( dayFraction, 0.0, 1.0 ), 0.72 )
            * dayCoverage * uCloudDayStrength;
          // Fraction nuit : même décodage puis interpolation que le jour.
          float nY = uCloudNightTexelSize.y;
          vec2 nightBilinear = bilinearCloudFraction( uCloudNightMap, maskUv, uCloudNightTexelSize );
          float nightFraction = nightBilinear.x;
          // Couverture nuit : même frontière douce large que le jour (alpha binaire → rampe).
          float nCov = nY * uCloudCoverageBlendRadiusTexels;
          float nightCoverRaw = (
              texture2D( uCloudNightMap, vec2( maskUv.x, clamp( maskUv.y - nCov * 2.0, 0.0, 1.0 ) ) ).a
              + texture2D( uCloudNightMap, vec2( maskUv.x, clamp( maskUv.y - nCov, 0.0, 1.0 ) ) ).a
              + nightBilinear.y
              + texture2D( uCloudNightMap, vec2( maskUv.x, clamp( maskUv.y + nCov, 0.0, 1.0 ) ) ).a
              + texture2D( uCloudNightMap, vec2( maskUv.x, clamp( maskUv.y + nCov * 2.0, 0.0, 1.0 ) ) ).a
            ) / 5.0;
          float nightCoverage = nightCoverRaw * uHasCloudNightMap;
          float nightAlpha = pow( clamp( nightFraction, 0.0, 1.0 ), 0.72 )
            * nightCoverage * uCloudNightStrength * uHasCloudNightMap;
          // Les produits NASA changent de source là où True Color n'a plus d'observation
          // (nuit polaire / couverture orbitale). On prépare un alpha de secours puis on
          // effectue UN FONDU selon la disponibilité optique ; max seul produisait une
          // couture nette au bord de la bande sans donnée.
          float nightFallbackAlpha = nightAlpha;
          // La carte jour ne complète que les pixels sans carte nuit : on évite une couture
          // créée par la superposition de deux produits MODIS différents.
          float dayGapAlpha = dayAlpha * ( 1.0 - nightCoverage );
          float supplementalAlpha = max( nightFallbackAlpha, dayGapAlpha );
          float staticCoverage = texture2D( uCloudStaticMap, maskUv ).g;
          float staticAlpha = smoothstep( 0.08, 0.28, staticCoverage )
            * uHasCloudStaticMap;
          float staticPolarAlpha = ( 1.0 - nightCoverage ) * ( 1.0 - dayCoverage )
            * staticAlpha * uCloudStaticStrength;
          supplementalAlpha = max( supplementalAlpha, staticPolarAlpha );
          // PORTE DE COUVERTURE : les masques MODIS ont des TROUS de fauchée orbitale (bandes
          // entre passages satellite). Là où la couverture locale est partielle (bord de bande,
          // trou), on n'affiche RIEN plutôt que d'étaler des blocs géométriques disgracieux :
          // une donnée absente reste absente (invariant produit). Seules les zones BIEN couvertes
          // (couverture ≥ seuil) contribuent ; la rampe smoothstep garde une lisière douce.
          float coverGate = smoothstep( 0.35, 0.75, max( dayCoverage, nightCoverage ) );
          supplementalAlpha *= coverGate;
          // JONCTION True Color ↔ masques MODIS : c'est ici que se crée la « déchirure »
          // circulaire (couture nette entre les nuages du Sud, issus des masques MODIS, et le
          // reste de la Terre en True Color). L'ancien smoothstep(0,1, opticalAvailability)
          // RAIDISSAIT la transition (opticalAvailability est déjà un smoothstep serré) → bascule
          // sur une bande très mince = ligne visible. On veut au contraire une jonction LARGE :
          // au lieu d'un choix binaire entre les deux sources, on prend le MAX de leurs alphas
          // dans la zone de recouvrement, pondéré par une rampe douce. Résultat : là où les deux
          // sources coexistent, les nuages se fondent en continuité au lieu de se couper net.
          // Fondu de SUBSTITUTION (pas d'addition) : le masque MODIS ne comble QUE là où la
          // True Color manque. Là où l'optique est pleinement disponible (opticalBlend→1), la
          // contribution du masque s'efface TOTALEMENT — sinon les nuages MODIS s'ajoutent aux
          // nuages True Color = « deux fois plus de nuages » (visible selon l'ordre de chargement
          // des deux couches). interp élargit la bande de recouvrement pour une jonction douce
          // (transition graduelle, pas une ligne), tout en garantissant 0 masque en plein jour.
          // La True Color reste TOUJOURS pleinement visible là où elle existe (rcAlpha intact) :
          // on ne la mélange plus (mix pouvait l'atténuer si opticalBlend était bas → nuages
          // disparus). Le masque MODIS ne fait qu'AJOUTER de la couverture là où la True Color
          // est absente/faible, atténué par la disponibilité optique pour éviter le doublon en
          // plein jour. max = jamais moins de nuages que la True Color, jonction douce au Sud.
          float supplementalFill = supplementalAlpha * ( 1.0 - opticalAvailability );
          rcAlpha = max( rcAlpha, supplementalFill );
          float satelliteCoverage = max( dayCoverage, max( nightCoverage, opticalAvailability ) );
          float modelAlpha = texture2D( uCloudModelMap, maskUv ).g
            * uHasCloudModelMap * uCloudModelStrength;
          rcAlpha = max( rcAlpha, modelAlpha * ( 1.0 - satelliteCoverage ) );
          return rcAlpha;
        }
        #endif`;

const REAL_CLOUDS_GLSL = `
        #ifdef USE_MAP
        if ( uRealClouds > 0.5 ) {
          // Extraite AUX TEXELS puis interpolée (cf. bilinearCloudAlpha), jamais l'inverse.
          float rcAlpha = bilinearCloudAlpha( vMapUv );
          // Gardée de près, ou retenue le temps que son relais arrive : reconstruction lisse dès que le
          // texel passe quelques pixels. Mesure et dérivées HORS de la branche, qui n'est pas uniforme.
          vec2 rcGx = dFdx( vMapUv );
          vec2 rcGy = dFdy( vMapUv );
          float rcKept = max( step( 1e-4, uMagFloor ), uMagHold );
          float rcSmooth = rcKept > 0.0
            ? rcKept * smoothstep( 1.5, 3.5, magnificationPxPerTexel( vec2( textureSize( map, 0 ) ) ) )
            : 0.0;
          if ( rcSmooth > 0.0 ) {
            rcAlpha = mix( rcAlpha, cubicCloudAlpha( vMapUv, rcGx, rcGy ), rcSmooth );
          }
          // La composition vraies couleurs + masques MODIS, partagée avec les nuages régionaux
          // (GAL-EARTH-CLOUD-REGIONAL-001) : même code, l'UV de la carte et celui des masques coïncident ici.
          rcAlpha = composeCloudAlpha(
            rcAlpha,
            vMapUv,
            vMapUv,
            uCloudDayTexelSize * uCloudOpticalBlendRadiusTexels
          );
          // PAS DE SEUIL SUR L'ALPHA (2026-10-13). Un smoothstep( 0.5 - fwidth, 0.5 + fwidth )
          // vivait ici pour adoucir les lisières « en escalier » : il les rendait au contraire
          // FRANCHES. À l'approche, fwidth tend vers 0 et l'alpha devenait binaire (0 ou 1, à
          // 0,5), d'où des taches blanches opaques à bords nets, mesurées à 4 200 km
          // d'altitude. L'alpha extrait est déjà continu (rampes de luminance et de saturation,
          // filtrage bilinéaire de l'image) : on le garde tel quel.
          // Fondu jour/nuit : les nuages sont éclairés par le Soleil comme la surface → côté
          // NUIT profonde ils doivent DISPARAÎTRE (comme la pluie), pas rester une couche grise
          // opaque. On atténue l'alpha selon l'orientation de la normale monde vs Soleil (même
          // signal que la coupe de relief et le clair de Lune). Transition douce au terminateur.
          float cloudSunFacing = dot( normalize( vMoonWorldNormal ), fragmentSunDir() );
          rcAlpha *= terminatorDay( cloudSunFacing, uTerminatorWrap );
          diffuseColor.a *= rcAlpha;
          diffuseColor.rgb = vec3( 1.0, 0.995, 0.985 );
        }
        #endif`;

/** Les déclarations des uniformes des nuages réels, partagées par la coque mondiale et les nuages régionaux. */
export const REAL_CLOUDS_UNIFORMS_GLSL =
  '\nuniform float uRealClouds;\nuniform float uCloudLumLow;\nuniform float uCloudLumHigh;\nuniform float uCloudSatMax;\nuniform float uCloudLumLowLand;\nuniform sampler2D uCloudOceanMask;\nuniform float uHasOceanMask;\nuniform float uCloudEdgeSoft;\nuniform float uCloudSatOceanBoost;\nuniform float uCloudOpticalAvailabilityLow;\nuniform float uCloudOpticalAvailabilityHigh;\nuniform float uCloudOpticalBlendRadiusTexels;\nuniform float uCloudCoverageBlendRadiusTexels;\nuniform sampler2D uCloudDayMap;\nuniform float uHasCloudDayMap;\nuniform float uCloudDayStrength;\nuniform vec2 uCloudDayTexelSize;\nuniform sampler2D uCloudModelMap;\nuniform float uHasCloudModelMap;\nuniform float uCloudModelStrength;\nuniform sampler2D uCloudNightMap;\nuniform float uHasCloudNightMap;\nuniform float uCloudNightStrength;\nuniform vec2 uCloudNightTexelSize;\nuniform sampler2D uCloudStaticMap;\nuniform float uHasCloudStaticMap;\nuniform float uCloudStaticStrength;';

/** Déclarations, décodage de la palette MODIS et fraction interpolée : le bloc `common` des nuages réels. */
export function realCloudsCommonGlsl(renderer: THREE.WebGLRenderer): string {
  return (
    REAL_CLOUDS_UNIFORMS_GLSL +
    (compilesForSoftware(renderer)
      ? CLOUD_FRACTION_CASCADE_GLSL
      : CLOUD_FRACTION_TABLE_GLSL) +
    CLOUD_FRACTION_BILINEAR_GLSL
  );
}

/** Lie les uniformes d'un programme aux objets PARTAGÉS des nuages réels : une carte posée sert partout. */
export function bindRealCloudsUniforms(
  shader: THREE.WebGLProgramParametersWithUniforms,
  realClouds: RealCloudsUniforms
): void {
  shader.uniforms['uRealClouds'] = realClouds.enabled;
  shader.uniforms['uCloudLumLow'] = realClouds.lumLow;
  shader.uniforms['uCloudLumHigh'] = realClouds.lumHigh;
  shader.uniforms['uCloudSatMax'] = realClouds.satMax;
  shader.uniforms['uCloudLumLowLand'] = realClouds.lumLowLand;
  shader.uniforms['uCloudOceanMask'] = realClouds.oceanMask;
  shader.uniforms['uHasOceanMask'] = realClouds.hasOceanMask;
  shader.uniforms['uCloudEdgeSoft'] = realClouds.edgeSoftness;
  shader.uniforms['uCloudSatOceanBoost'] = realClouds.satOceanBoost;
  shader.uniforms['uCloudOpticalAvailabilityLow'] =
    realClouds.opticalAvailabilityLow;
  shader.uniforms['uCloudOpticalAvailabilityHigh'] =
    realClouds.opticalAvailabilityHigh;
  shader.uniforms['uCloudOpticalBlendRadiusTexels'] =
    realClouds.opticalBlendRadiusTexels;
  shader.uniforms['uCloudPaletteSize'] = { value: PALETTE_SIZE };
  shader.uniforms['uCloudCoverageBlendRadiusTexels'] =
    realClouds.coverageBlendRadiusTexels;
  shader.uniforms['uCloudDayMap'] = realClouds.dayMap;
  shader.uniforms['uHasCloudDayMap'] = realClouds.hasDayMap;
  shader.uniforms['uCloudDayStrength'] = realClouds.dayStrength;
  shader.uniforms['uCloudDayTexelSize'] = realClouds.dayTexelSize;
  shader.uniforms['uCloudModelMap'] = realClouds.modelMap;
  shader.uniforms['uHasCloudModelMap'] = realClouds.hasModelMap;
  shader.uniforms['uCloudModelStrength'] = realClouds.modelStrength;
  shader.uniforms['uCloudNightMap'] = realClouds.nightMap;
  shader.uniforms['uHasCloudNightMap'] = realClouds.hasNightMap;
  shader.uniforms['uCloudNightStrength'] = realClouds.nightStrength;
  shader.uniforms['uCloudNightTexelSize'] = realClouds.nightTexelSize;
  shader.uniforms['uCloudStaticMap'] = realClouds.staticMap;
  shader.uniforms['uHasCloudStaticMap'] = realClouds.hasStaticMap;
  shader.uniforms['uCloudStaticStrength'] = realClouds.staticStrength;
}

export function createCloudsMaterial(): THREE.MeshStandardMaterial {
  const material = createShadowAwareStandardMaterial(
    {
      transparent: true,
      opacity: REALTIME_CLOUDS_SETTINGS.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    },
    // noSpecular : nuages = milieu diffusant, pas de reflet spéculaire (sinon lueur dans l'ombre).
    // moonlight : NON pour le glow lunaire, mais pour câbler uMoonSunPos + vMoonWorldNormal —
    // le même signal jour/nuit que la surface — afin de faire DISPARAÎTRE les nuages côté nuit
    // (fondu d'alpha, cf. CLOUD_NIGHT_FADE_GLSL), au lieu de les laisser en couche grise opaque.
    // terminatorWrap atmosphérique : une couche nuageuse n'existe QUE sur un corps qui a
    // une atmosphère, et elle doit s'éteindre au même terminateur que la surface en dessous
    // — sinon les nuages restent éclairés dans une bande où le sol est déjà noir.
    // eclipseShadow : l'ombre de la Lune assombrit les nuages comme le sol (lot 57). Sans elle,
    // une éclipse vue de l'espace ne montrait rien : la zone d'ombre de celle du 2027-02-06 est
    // couverte de nuages, restés en plein jour. La source vient de la surface
    // (`CelestialObject._syncLayerEclipse`).
    {
      noSpecular: true,
      moonlight: true,
      eclipseShadow: true,
      terminatorWrap: LAYER_TERMINATOR_WRAP['clouds'],
    }
  );
  const realClouds: RealCloudsUniforms = {
    enabled: { value: 0 },
    lumLow: { value: REALTIME_CLOUDS_SETTINGS.cloudLuminanceLow },
    lumHigh: { value: REALTIME_CLOUDS_SETTINGS.cloudLuminanceHigh },
    satMax: { value: REALTIME_CLOUDS_SETTINGS.cloudSaturationMax },
    lumLowLand: { value: REALTIME_CLOUDS_SETTINGS.cloudLuminanceLowLand },
    oceanMask: { value: null },
    hasOceanMask: { value: 0 },
    edgeSoftness: { value: REALTIME_CLOUDS_SETTINGS.edgeSoftness },
    satOceanBoost: { value: REALTIME_CLOUDS_SETTINGS.cloudSatOceanBoost },
    opticalAvailabilityLow: {
      value: srgbByteToLinear(
        REALTIME_CLOUDS_SETTINGS.cloudOpticalAvailabilityLowSrgb
      ),
    },
    opticalAvailabilityHigh: {
      value: srgbByteToLinear(
        REALTIME_CLOUDS_SETTINGS.cloudOpticalAvailabilityHighSrgb
      ),
    },
    opticalBlendRadiusTexels: {
      value: REALTIME_CLOUDS_SETTINGS.cloudOpticalBlendRadiusTexels,
    },
    coverageBlendRadiusTexels: {
      value: REALTIME_CLOUDS_SETTINGS.cloudCoverageBlendRadiusTexels,
    },
    dayMap: { value: null },
    hasDayMap: { value: 0 },
    dayStrength: { value: REALTIME_CLOUDS_SETTINGS.cloudDayStrength },
    dayTexelSize: { value: new THREE.Vector2(0, 0) },
    modelMap: { value: null },
    hasModelMap: { value: 0 },
    modelStrength: { value: 0.72 },
    nightMap: { value: null },
    hasNightMap: { value: 0 },
    nightStrength: {
      value: REALTIME_CLOUDS_SETTINGS.cloudNightFallbackStrength,
    },
    nightTexelSize: { value: new THREE.Vector2(0, 0) },
    staticMap: { value: null },
    hasStaticMap: { value: 0 },
    staticStrength: {
      value: REALTIME_CLOUDS_SETTINGS.cloudStaticPolarFallbackStrength,
    },
  };
  material.userData[REAL_CLOUDS_UNIFORM_KEY] = realClouds;
  installMagnificationFade(material, magnificationHoldUniform);
  chainOnBeforeCompile(material, (shader, renderer) => {
    bindRealCloudsUniforms(shader, realClouds);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>' + realCloudsCommonGlsl(renderer)
      )
      .replace(
        '#include <map_pars_fragment>',
        '#include <map_pars_fragment>' + REAL_CLOUDS_PARS_GLSL
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>' + REAL_CLOUDS_GLSL
      );
  });
  const previousCacheKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () =>
    `${previousCacheKey ? previousCacheKey() : ''}-realclouds-extract-then-interpolate-cubic`;
  return material;
}
const THERMAL_UNIFORM_KEY = '__thermalUniforms';

export interface ThermalUniforms {
  enabled: { value: number };
  opacity: { value: number };
}

export function getThermalUniforms(
  material: THREE.Material
): ThermalUniforms | undefined {
  return material.userData[THERMAL_UNIFORM_KEY] as ThermalUniforms | undefined;
}

/** Opacité de rendu de la couche thermique une fois qu'elle porte une vraie donnée. */
export const THERMAL_DEFAULT_OPACITY = 0.72;

/**
 * Matériau de la couche température (GIBS/MERRA-2, texture déjà colorée).
 *
 * `opacity: 0` au départ, et ce n'est pas cosmétique : un MeshBasicMaterial SANS map rend
 * sa couleur de base — blanc, opaque, non éclairé — sur une sphère posée devant la Terre.
 * La texture arrive à l'exécution, et `observedTextureLayer` rend le mesh visible AU CLIC,
 * avant que la tuile ne soit décodée : sans ce garde-fou, activer la couche produisait un
 * voile blanc sur toute la planète pendant la requête. Même classe de bug que la couche
 * pluie qui chargeait la Terre en soleil blanc éblouissant (cf. createPrecipMaterial) ;
 * là-bas le `mesh.visible = false` initial masquait le problème, il ne le corrigeait pas.
 *
 * `setThermalTexture` remonte l'opacité au moment où il assigne la map — donc « pas de
 * donnée ⇒ rien à l'écran » est structurel, pas une question d'ordre d'appels.
 */
export function createThermalMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    opacity: 0,
  });
  material.userData[THERMAL_UNIFORM_KEY] = {
    enabled: { value: 0 },
    opacity: { value: THERMAL_DEFAULT_OPACITY },
  } satisfies ThermalUniforms;
  return material;
}

const TWILIGHT_WRAP_KEY = '__twilightWrap';

/**
 * Largeur du crépuscule RÉELLEMENT appliquée par ce matériau, ou `undefined` s'il n'en a pas.
 *
 * Exposée parce que c'est précisément ce qui était invisible : deux matériaux posés tour à tour
 * sur le MÊME mesh (satellite / modèle) pouvaient diverger sans que rien ne le montre. Le
 * panneau `?debug-meteo` l'affiche désormais par couche, ce qui rend la divergence observable
 * à l'exécution — donc vérifiable par un test e2e dans un vrai contexte WebGL.
 */
export function getLayerTwilightWrap(
  material: THREE.Material
): number | undefined {
  return material.userData[TWILIGHT_WRAP_KEY] as number | undefined;
}

const OVERLAY_SUN_UNIFORM_KEY = '__overlaySunUniform';

/** Position monde du Soleil d'un overlay de donnée, s'il a un terminateur. */
export function getOverlaySunUniform(
  material: THREE.Material
): { value: THREE.Vector3 } | undefined {
  return material.userData[OVERLAY_SUN_UNIFORM_KEY] as
    { value: THREE.Vector3 } | undefined;
}

/**
 * Matériau pour les textures météo déjà colorées et porteuses de leur propre alpha.
 *
 * `terminatorWrap` absent = couche d'INSTRUMENT, rendue telle quelle (cf.
 * `LAYER_TERMINATOR_WRAP` pour la règle). Fourni, la couche représente une apparence
 * physique : on lui applique le MÊME `terminatorDay` que sa jumelle satellite, à la même
 * largeur, pour que basculer de l'une à l'autre ne change pas la nuit.
 */
export function createColoredOverlayMaterial(
  opacity = 0.85,
  terminatorWrap?: number,
  fadesWithMagnification = true
): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    opacity,
    toneMapped: false,
  });
  if (terminatorWrap === undefined) return material;
  material.userData[TWILIGHT_WRAP_KEY] = terminatorWrap;

  const sunPosition = { value: new THREE.Vector3() };
  material.userData[OVERLAY_SUN_UNIFORM_KEY] = sunPosition;
  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uOverlaySunPos'] = sunPosition;
    shader.uniforms['uOverlayWrap'] = { value: terminatorWrap };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vOverlayWorldPos;\nvarying vec3 vOverlayWorldNormal;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n\tvOverlayWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n\tvOverlayWorldNormal = normalize( mat3( modelMatrix ) * normal );'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uOverlaySunPos;\nuniform float uOverlayWrap;\nvarying vec3 vOverlayWorldPos;\nvarying vec3 vOverlayWorldNormal;' +
          TERMINATOR_GLSL
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Même fonction, même largeur que la jumelle satellite de cette couche : une
          // apparence physique s'éteint la nuit, quelle que soit la SOURCE de la donnée.
          //
          // DEUX facteurs, et non un seul, parce que ce materiau-ci n'est pas eclaire. La
          // jumelle satellite est un MeshStandardMaterial : sa couleur est deja assombrie par
          // l'eclairage direct (dont le dotNL passe par terminatorLight) et son alpha s'efface
          // en plus. Un MeshBasicMaterial ne recoit aucun eclairage — sans le facteur sur la
          // couleur, il garderait sa pleine teinte en s'effacant, donc il traverserait le
          // terminateur autrement que sa jumelle. Le plancher evite de couper net, comme la
          // couche pluie qui a exactement le meme probleme.
          vec3 oN = normalize( vOverlayWorldNormal );
          vec3 oToSun = normalize( uOverlaySunPos - vOverlayWorldPos );
          float oDay = terminatorDay( dot( oN, oToSun ), uOverlayWrap );
          diffuseColor.rgb *= mix( 0.04, 1.0, oDay );
          diffuseColor.a *= oDay;
        }`
      );
  });
  if (fadesWithMagnification) installMagnificationFade(material);
  material.customProgramCacheKey = () =>
    fadesWithMagnification
      ? 'overlay-terminator-v4-magnification'
      : 'overlay-terminator-v4-field';
  return material;
}
const PRECIP_UNIFORM_KEY = '__precipUniforms';

export interface PrecipUniforms {
  /** 0 = couche pluie inerte ; 1 = active (une frame IMERG assignée). */
  enabled: { value: number };
  /** Opacité globale de la couche pluie. */
  opacity: { value: number };
  /** Position monde du Soleil : éclaire la couche côté jour, l'assombrit côté nuit. */
  sunPosition: { value: THREE.Vector3 };
  /** Seconde frame IMERG (cible du fondu enchaîné). */
  mapB: { value: THREE.Texture | null };
  /** Fondu 0→1 entre la frame courante (`map`) et `mapB` : transition douce sans clignotement. */
  mix: { value: number };
}

/** Récupère les uniforms de la couche pluie d'un matériau, s'il en a. */
export function getPrecipUniforms(
  material: THREE.Material
): PrecipUniforms | undefined {
  return material.userData[PRECIP_UNIFORM_KEY] as PrecipUniforms | undefined;
}

// Remap de la carte de pluie IMERG (fausses couleurs) vers une teinte RÉALISTE intégrée.
// Rendu PHOTO-RÉALISTE « vu de l'espace » : depuis l'orbite on ne voit pas la pluie
// elle-même mais les NUAGES de pluie (systèmes convectifs) — masses denses gris-sombre,
// dont les cœurs d'orage (cumulonimbus) crèvent en blanc éclatant. On mappe donc
// l'intensité IMERG (vert léger → rouge intense) sur un dégradé gris sombre → blanc :
//   - pluie faible : gris moyen, peu opaque (voile de nuage épais) ;
//   - pluie forte : gris sombre dense (base de l'orage) ;
//   - cœur intense : sommet blanc brillant (tour convective) ;
//   - neige (cyan IMERG) : blanc froid diffus.
// L'alpha (masque IMERG) module l'opacité. Injecté après <map_fragment>.
const PRECIP_REMAP_GLSL = `
        #ifdef USE_MAP
        if ( uPrecipEnabled > 0.5 ) {
          // Fondu enchaîné entre la frame courante (map, déjà dans diffuseColor) et la
          // frame suivante (uPrecipMapB) → transition douce au changement de demi-heure
          // IMERG, sans clignotement (plus de disparition/réapparition brutale).
          vec4 pB = texture2D( uPrecipMapB, vMapUv );
          vec4 pBlend = mix( diffuseColor, pB, uPrecipMix );
          vec3 pc = pBlend.rgb;
          float pMask = pBlend.a; // alpha IMERG = présence de précip
          float denom = max( pc.r + pc.g, 0.0001 );
          float pRain = clamp( pc.r / denom, 0.0, 1.0 ); // 0 vert (léger) → 1 rouge (intense)
          float pSnow = clamp( ( pc.b - max( pc.r, pc.g ) ) * 2.0, 0.0, 1.0 );
          // Nuage de pluie : gris moyen (léger) → gris sombre (base d'orage) → blanc
          // éclatant (cœur convectif qui crève). Deux mélanges successifs.
          vec3 cloudMid = vec3( 0.62, 0.64, 0.68 );  // stratus pluvieux
          vec3 cloudDark = vec3( 0.32, 0.34, 0.40 ); // base sombre d'orage
          vec3 stormTop = vec3( 1.0, 1.0, 1.0 );     // sommet convectif brillant
          vec3 col = mix( cloudMid, cloudDark, smoothstep( 0.20, 0.55, pRain ) );
          col = mix( col, stormTop, smoothstep( 0.7, 0.95, pRain ) );
          col = mix( col, vec3( 0.85, 0.89, 0.95 ), pSnow ); // neige
          // Densité : voile fin pour la pluie faible (ne noie pas la Terre), opaque pour
          // les gros systèmes.
          float dens = mix( 0.4, 1.0, smoothstep( 0.1, 0.6, pRain ) );
          // Éclairage jour/nuit : les nuages d'orage sont éclairés par le Soleil comme
          // le reste de la Terre. Côté nuit → sombres (cohérent avec la surface/nuages),
          // avec un léger plancher pour ne pas être totalement noirs au terminateur.
          vec3 pN = normalize( vPrecipWorldNormal );
          vec3 pToSun = normalize( uPrecipSunPos - vPrecipWorldPos );
          // UNE seule fraction de jour, partagée par la couleur ET l'alpha. Avant, deux rampes
          // indépendantes se contredisaient : la couleur suivait clamp( dot*1.1 + 0.1 ) — noire
          // dès dot = -0.091 — et l'alpha un smoothstep par-dessus, éteint vers dot = -0.09.
          // La pluie disparaissait donc ~3.4× plus tôt que le sol sous elle (-0.31), alors
          // qu'un sommet d'orage est physiquement éclairé PLUS LONGTEMPS que le sol.
          float pDay = terminatorDay( dot( pN, pToSun ), uPrecipWrap );
          float pLight = mix( 0.04, 1.0, pDay );
          diffuseColor.rgb = col * pLight;
          // La pluie/les nuages d'orage sont éclairés par le Soleil comme la surface : côté
          // NUIT ils doivent DISPARAÎTRE (comme la surface qui s'assombrit), pas rester une
          // couche grise opaque. On applique donc le facteur jour/nuit AUSSI à l'alpha (fondu
          // doux au terminateur via nightVisibility), pas seulement à la couleur. Résultat :
          // pluie pleinement visible le jour, invisible dans la nuit profonde.
          diffuseColor.a = pMask * dens * uPrecipOpacity * pDay;
        } else {
          // Map présente mais couche pas encore armée : rien à dessiner. Sans ce else,
          // c'est la couleur de base du matériau (blanc opaque) qui subsistait.
          diffuseColor.a = 0.0;
        }
        #endif`;

export function createPrecipMaterial(): THREE.MeshBasicMaterial {
  // MeshBasicMaterial : le remap produit lui-même la couleur ; on ajoute un éclairage
  // jour/nuit manuel (uPrecipSunPos + normale monde) pour que les nuages d'orage
  // s'assombrissent côté nuit, comme la surface et les nuages.
  // opacity: 0 = état AU REPOS, et c'est un correctif, pas un détail.
  // La texture IMERG arrive à l'exécution (ui/precipLayer), pas depuis config.textures :
  // entre le boot et son arrivée, ce matériau n'a AUCUNE map, donc `USE_MAP` n'est pas
  // défini et tout PRECIP_REMAP_GLSL — qui vit dans ce #ifdef — est absent du programme
  // compilé. Il ne restait alors que la valeur par défaut d'un MeshBasicMaterial :
  // blanc, opaque, NON éclairé. Soit une sphère blanche pleine, insensible au Soleil,
  // posée sur la Terre : elle s'affichait exactement comme un second soleil éblouissant
  // pendant tout le chargement (et indéfiniment si IMERG échoue ou est hors ligne).
  // La couche thermique, elle, y échappait par `mesh.visible = false` ; la pluie démarre
  // visible (initial = !IS_MOBILE) et n'avait donc aucun garde-fou.
  // À 0, l'état sans données ne dessine rien. Aucun effet sur l'état actif : le remap
  // écrase `diffuseColor.a` intégralement, et l'opacité réelle passe par l'uniform
  // uPrecipOpacity — `material.opacity` n'est jamais relu (cf. setPrecipTexture).
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    opacity: 0,
  });
  const precip: PrecipUniforms = {
    enabled: { value: 0 },
    opacity: { value: 0.85 },
    sunPosition: { value: new THREE.Vector3(1, 0, 0) },
    mapB: { value: null },
    mix: { value: 0 },
  };
  material.userData[PRECIP_UNIFORM_KEY] = precip;
  material.userData[TWILIGHT_WRAP_KEY] = LAYER_TERMINATOR_WRAP['precip'];

  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uPrecipEnabled'] = precip.enabled;
    shader.uniforms['uPrecipOpacity'] = precip.opacity;
    shader.uniforms['uPrecipSunPos'] = precip.sunPosition;
    shader.uniforms['uPrecipMapB'] = precip.mapB;
    shader.uniforms['uPrecipMix'] = precip.mix;
    // Sommets d'orage (~12 km) : leur horizon est abaissé, ils restent au soleil après le
    // coucher au sol. Dérivé de l'altitude réelle, pas réglé à l'œil (core/terminator.ts).
    shader.uniforms['uPrecipWrap'] = {
      value: LAYER_TERMINATOR_WRAP['precip'],
    };
    // Position + normale monde du fragment (pour le facteur jour/nuit).
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vPrecipWorldPos;\nvarying vec3 vPrecipWorldNormal;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n\tvPrecipWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n\tvPrecipWorldNormal = normalize( mat3( modelMatrix ) * normal );'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uPrecipEnabled;\nuniform float uPrecipOpacity;\nuniform vec3 uPrecipSunPos;\nuniform sampler2D uPrecipMapB;\nuniform float uPrecipMix;\nvarying vec3 vPrecipWorldPos;\nvarying vec3 vPrecipWorldNormal;\nuniform float uPrecipWrap;' +
          TERMINATOR_GLSL
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>' + PRECIP_REMAP_GLSL
      );
  });
  installMagnificationFade(material);
  material.customProgramCacheKey = () => 'precip-remap-v8-magnification';

  return material;
}

const RING_SHADOW_UNIFORM_KEY = '__ringShadowUniforms';

export interface RingShadowUniforms {
  sunDirection: { value: THREE.Vector3 };
  planetCenter: { value: THREE.Vector3 };
  planetRadius: { value: number };
}

export function createRingMaterial(): THREE.MeshStandardMaterial {
  const material = createShadowAwareStandardMaterial({
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });

  const ringShadow: RingShadowUniforms = {
    sunDirection: { value: new THREE.Vector3(1, 0, 0) },
    planetCenter: { value: new THREE.Vector3() },
    planetRadius: { value: 0 },
  };
  material.userData[RING_SHADOW_UNIFORM_KEY] = ringShadow;

  // On chaîne un second onBeforeCompile : le premier (shadow-aware) est déjà posé
  // par createShadowAwareStandardMaterial ; on le préserve et on ajoute l'ombre
  // portée de la planète sur l'anneau.
  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uRingSunDir'] = ringShadow.sunDirection;
    shader.uniforms['uRingPlanetCenter'] = ringShadow.planetCenter;
    shader.uniforms['uRingPlanetRadius'] = ringShadow.planetRadius;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRingWorldPos;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n\tvRingWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRingSunDir;
        uniform vec3 uRingPlanetCenter;
        uniform float uRingPlanetRadius;
        varying vec3 vRingWorldPos;`
      )
      // Ombre cylindrique de la planète sur l'anneau : un point d'anneau est dans
      // l'ombre s'il est du côté opposé au Soleil ET si sa distance perpendiculaire
      // à l'axe Soleil (passant par le centre planète) est < rayon planète.
      .replace(
        'vec3 outgoingLight = (totalDiffuse + totalSpecular) * uLightAttenuation + totalEmissiveRadiance;',
        `vec3 toPoint = vRingWorldPos - uRingPlanetCenter;
        float alongSun = dot( toPoint, uRingSunDir );
        vec3 perp = toPoint - alongSun * uRingSunDir;
        float perpDist = length( perp );
        // alongSun < 0 = côté nuit ; transition douce sur le bord de l'ombre.
        float shadow = ( alongSun < 0.0 )
          ? ( 1.0 - smoothstep( uRingPlanetRadius * 0.85, uRingPlanetRadius * 1.05, perpDist ) )
          : 0.0;
        float ringShadowFactor = mix( 1.0, 0.08, shadow );
        // L'émissif (ré-illumination des particules de glace) est aussi assombri
        // par l'ombre portée de la planète : sinon l'arc occulté continuerait de
        // « briller » dans l'ombre. On laisse un léger résidu (0.15) car l'anneau
        // reçoit encore un peu de lumière diffusée hors ombre géométrique pure.
        vec3 outgoingLight = ( totalDiffuse + totalSpecular ) * uLightAttenuation * ringShadowFactor
          + totalEmissiveRadiance * mix( 1.0, 0.15, shadow );`
      );
  });
  // Clé de cache distincte : ce matériau a un shader différent des surfaces.
  material.customProgramCacheKey = () => 'shadow-aware-ring-v1';

  return material;
}

/** Récupère les uniforms d'ombre d'anneau d'un matériau, s'il en a. */
export function getRingShadowUniforms(
  material: THREE.Material
): RingShadowUniforms | undefined {
  return material.userData[RING_SHADOW_UNIFORM_KEY] as
    RingShadowUniforms | undefined;
}

// Le terminateur (largeurs + courbes) vit dans core/terminator.ts, source unique partagée
// par TOUTES les couches — surface, nuages, pluie, clair de Lune, coupe de relief, lumières
// de ville et halo atmosphérique. Voir ce module pour le raisonnement physique ; ici on ne
// fait que câbler les uniforms et appeler les fonctions.
/**
 * Direction fragment → Soleil, recalculée PAR FRAGMENT depuis la position monde du point,
 * et non fournie toute faite depuis le CENTRE du corps.
 *
 * Une direction unique pour toute la sphère est fausse d'au plus asin(R / D), le demi-angle
 * sous lequel le corps voit le Soleil. En Explo c'est négligeable (~0,002° pour la Terre),
 * mais en Éducatif les distances sont compressées (√UA × 35) alors que les rayons ne le sont
 * pas : la Terre y fait 1 unité de rayon pour 35 de distance, soit asin(1/35) ≈ 1,64°.
 *
 * 1,64°, c'est l'ordre de grandeur des largeurs de crépuscule elles-mêmes (3° dans le vide,
 * 6° civil). Or l'éclairage direct de three.js, les lumières de ville, le halo atmosphérique
 * et la pluie calculent TOUS leur direction par fragment. Les trois masques de ce matériau —
 * clair de Lune, fondu jour/nuit des nuages, coupe de relief — s'en écartaient donc d'un
 * biais systématique du même ordre que la bande qu'ils sont censés suivre : le clair de Lune
 * n'était plus le complément EXACT du jour qu'il prétend être, la coupe de relief ne
 * finissait plus avant l'ombre sur tout le limbe, et les nuages s'éteignaient sur une ligne
 * décalée de celle du sol. Un défaut de centrage de même nature que celui des lumières de
 * ville, mais visible en Éducatif seulement puisqu'il est proportionnel à R/D.
 *
 * Coût : une soustraction et une normalisation par fragment. La cohérence entre couches n'est
 * atteignable d'aucune autre façon — c'est la formule employée en face qui fixe la référence,
 * pas un réglage qu'on pourrait accorder à l'oeil.
 *
 * Le GLSL reste volontairement en ASCII pur : le raisonnement vit ici, pas dans la source du
 * shader, qui traverse des compilateurs de pilote dont on ne maîtrise pas le jeu de caractères.
 */
const FRAGMENT_SUN_DIR_GLSL = `
// Direction fragment -> Soleil, PAR FRAGMENT (jamais depuis le centre du corps).
vec3 fragmentSunDir() {
  return normalize( uMoonSunPos - vMoonWorldPos );
}
`;

/**
 * Albédo de Bond de la Terre (NASA Earth fact sheet). Sert d'unique référence d'amplitude au
 * bandeau crépusculaire ci-dessous : ce n'est pas un curseur de rendu.
 */
const TWILIGHT_REFERENCE_ALBEDO = 0.306;

/**
 * Teinte du bandeau, NORMALISÉE EN LUMINANCE (Rec. 709).
 *
 * La couleur du catalogue décide de la teinte, `TWILIGHT_STRENGTH` de la luminosité — sans
 * cette séparation les deux se mélangent : le bleu ciel de la Terre (0x4a90e0) a une luminance
 * de 0,26 en linéaire, il diviserait donc par presque 4 l'amplitude que l'ancrage de
 * continuité vient de fixer, et changer la teinte du catalogue changerait silencieusement la
 * largeur apparente du bandeau. Les composantes peuvent dépasser 1 : on est en linéaire HDR,
 * avant tone mapping.
 */
function twilightTint(color: number, neutralShare = 0): THREE.Color {
  const tint = new THREE.Color(color);
  const luminance = 0.2126 * tint.r + 0.7152 * tint.g + 0.0722 * tint.b;
  tint.multiplyScalar(1 / Math.max(luminance, 1e-4));
  // Le blanc a par définition une luminance de 1 : mélanger vers lui désature SANS toucher
  // à la luminosité, donc la séparation teinte/amplitude ci-dessus tient toujours.
  const k = 1 - neutralShare;
  tint.setRGB(1 + k * (tint.r - 1), 1 + k * (tint.g - 1), 1 + k * (tint.b - 1));
  return tint;
}

/**
 * Part NEUTRE ajoutée à la teinte froide du bandeau.
 *
 * La teinte froide n'est pas choisie pour cet usage : c'est `atmosphereColor` du catalogue,
 * écrite pour le HALO AU LIMBE. Là-bas le regard traverse des centaines de kilomètres d'air
 * en rasant, donc une couleur très saturée est juste. Ici on regarde le ciel au ZÉNITH d'un
 * point du disque, où la lueur arrive après des diffusions multiples qui ramènent toutes les
 * longueurs d'onde : le ciel crépusculaire y est gris-bleu, pas bleu pur. Même couleur, deux
 * géométries, deux saturations.
 *
 * Sans cette correction la normalisation en luminance aggrave encore le problème — diviser un
 * bleu sombre par sa faible luminance fait exploser son canal bleu. Mesuré à l'écran avec la
 * teinte brute : rapport rouge/bleu de 0,06 à 2,9° sous l'horizon, c'est-à-dire un bleu de
 * synthèse sans aucun rouge, et un voile bleu qui remontait jusque sur le sol encore éclairé.
 */
const TWILIGHT_SKY_NEUTRAL_SHARE = 0.8;

/**
 * Teinte CHAUDE du cœur du bandeau, au terminateur.
 *
 * C'est une couleur CHOISIE, pas dérivée d'un transfert radiatif — autant le dire. Ce qui est
 * physique, c'est l'ENDROIT où elle s'applique (`terminatorTwilightWarmth`), pas sa valeur.
 *
 * La première valeur, `0xff9a52`, était trop SATURÉE d'un facteur 3 et c'est ce qui a fait
 * rendre un bandeau brun-rouge. Un modèle de diffusion simple sature toujours : il ignore les
 * trajets multiples, plus courts, qui ramènent du bleu. Le chiffre qui le dit : une fois
 * convertie en linéaire, elle portait un rapport rouge/bleu de 11,6, quand un ciel de soleil
 * rasant photographié depuis l'orbite se situe vers 3 à 4. Rendue, la bande mesurait 11,2 —
 * le rapport de la teinte, transmis tel quel.
 *
 * `0xffc890` porte un rapport de 3,6, dans cette fourchette. La valeur reste choisie ; ce qui
 * est vérifié, c'est le rapport qu'elle produit À L'ÉCRAN, mesuré canal par canal par la sonde
 * de terminateur — la luminance seule ne pouvait pas voir ce défaut.
 *
 * Normalisée en luminance comme la froide : la teinte décide de la couleur, `TWILIGHT_STRENGTH`
 * de la luminosité, et l'une ne peut pas déborder sur l'autre.
 */
const TWILIGHT_WARM_TINT = 0xffd9b4;

/**
 * Amplitude du bandeau crépusculaire, POSÉE PAR CONTINUITÉ et non réglée à l'œil.
 *
 * Au HAUT de la bande (`raw = +wrap`) le terme s'annule par construction, et le sol y émet
 * `dotNL · I · albédo / π` avec `dotNL = wrap`. On donne au maximum de la lueur exactement
 * cette valeur : la courbe rendue continue donc la rampe du jour au lieu de tomber d'une
 * falaise, et l'amplitude se déduit de trois grandeurs déjà fixées ailleurs (largeur du
 * crépuscule, intensité solaire, albédo publié) plutôt que d'un nombre choisi.
 *
 * Divisé par le maximum du profil (`TWILIGHT_BAND_PEAK`, balayé dans `core/terminator.ts`)
 * pour que l'uniforme porte bien une RADIANCE de crête et non une valeur dépendant de la
 * forme exacte de la courbe.
 */
const TWILIGHT_PEAK_RADIANCE =
  (TERMINATOR_WRAP_ATMOSPHERE *
    LIGHTING_SETTINGS.sun.intensity *
    TWILIGHT_REFERENCE_ALBEDO) /
  Math.PI;
const TWILIGHT_STRENGTH = TWILIGHT_PEAK_RADIANCE / TWILIGHT_BAND_PEAK;

/**
 * Bandeau crépusculaire : lumière du CIEL au-dessus d'un sol déjà éteint, ajoutée après
 * `outgoingLight` comme le clair de Lune.
 *
 * Additif et INDÉPENDANT DE L'ALBÉDO — c'est la différence de fond avec `terminatorLight` :
 * la diffusion atmosphérique ne renvoie pas la couleur du sol, elle éclaire l'océan comme le
 * continent. C'est ce qui la rend capable de combler le bandeau noir mesuré entre l'extinction
 * du sol et les premières lumières de ville, là où un éclairement de sol, lui, reste noir
 * partout où l'albédo est faible.
 *
 * Le profil (`terminatorTwilight`, cf. `core/terminator.ts`) vaut 0 exactement en `+wrap` :
 * le côté éclairé garde donc le rendu qu'il avait, à l'identique. Il s'éteint de lui-même en
 * nuit profonde, donc les lumières de ville gardent tout leur contraste.
 *
 * La direction du Soleil est reprise PAR FRAGMENT (`fragmentSunDir`) et la normale monde non
 * perturbée (`vMoonWorldNormal`) : mêmes entrées que les autres masques de ce matériau, ce qui
 * est la seule façon que les couches concentriques tombent d'accord sur un même terminateur.
 */
const twilightGlsl = (sunReach: string): string => `
        {
          float twilightGraze = dot( normalize( vMoonWorldNormal ), fragmentSunDir() );
          // La LARGEUR vient de la coque atmosphérique (uTwilightWrap), pas du sol : cette
          // lueur est émise par l'air, et la caler sur le sol laissait un creux sombre entre
          // l'extinction du sol et son démarrage. Cf. TERMINATOR_WRAP_TWILIGHT_SKY.
          float twilightBand = terminatorTwilight( twilightGraze, uTwilightWrap );
          // La TEINTE a son propre pilote, distinct de celui de la LUMINOSITÉ — cf.
          // terminatorTwilightWarmth. Les avoir confondus est ce qui a produit le bandeau
          // brun-rouge mesuré (rapport rouge/bleu 11,2 au terminateur, encore 3,5 à +2,9°
          // au-dessus de l'horizon) : la teinte chaude couvrait toute la partie visible de la
          // bande et le bleu n'apparaissait que dans sa queue éteinte. Les deux teintes étant
          // normalisées en luminance, le mélange ne peut changer que la couleur de la bande,
          // jamais sa luminosité.
          // La chaudeur est encore bornée par la GÉOMÉTRIE DU REGARD : l'or n'existe qu'en vue
          // rasante, quand la ligne de visée traverse l'atmosphère par la tranche. Mesuré sur
          // photographies — cf. twilightWarmthViewFactor. Sans ce facteur, l'or était peint en
          // travers du disque, là où une vraie image n'en montre aucun.
          vec3 twilightViewDir = normalize( cameraPosition - vMoonWorldPos );
          float twilightWarmth =
            terminatorTwilightWarmth( twilightGraze, uTerminatorWrap ) *
            twilightWarmthViewFactor(
              dot( normalize( vMoonWorldNormal ), twilightViewDir )
            );
          vec3 twilightTint = mix(
            uTwilightColor,
            uTwilightWarmColor,
            twilightWarmth
          );
          outgoingLight += twilightTint * ( twilightBand * uTwilightStrength${sunReach} );
        }`;

// Clair de Lune (réflecteur nocturne) injecté après le calcul d'outgoingLight.
// N'agit que côté nuit (masque via dot normale/dirSoleil) et proportionnellement
// a l'orientation du point vers la Lune. uMoonStrength encode la phase. Lueur
// diffuse douce ajoutee a l'albedo : pas de mesh proxy, pas d'orbe, juste un
// terme lambertien depuis la vraie position de la Lune.
const MOONLIGHT_GLSL = `
        if ( uMoonStrength > 0.0 ) {
          vec3 nrm = normalize( vMoonWorldNormal );
          vec3 toMoon = normalize( uMoonPosition - vMoonWorldPos );
          float moonFacing = max( dot( nrm, toMoon ), 0.0 );
          // MÊME fonction que les lumières de ville : terminatorNight est la courbe des
          // couches qui APPARAISSENT la nuit, et core/terminator.ts nomme d'ailleurs le clair
          // de Lune parmi ses consommateurs. Cette ligne roulait pourtant sa propre formule,
          // 1 - terminatorDay, dont la bande s'étend de +wrap à -wrap au lieu de 0 à -wrap :
          // le clair de Lune débordait donc jusqu'à 6° AU-DESSUS de l'horizon, à 49,8 % de son
          // masque au terminateur même, là où les villes sont à 0 strict. Une couche nocturne
          // visible sur le côté éclairé — la règle produit que les villes respectent.
          // Invisible en pratique (≤ 1,2 % d'albédo à 3°, cf. MOONLIGHT_MAX_STRENGTH), mais
          // c'est une divergence de RÈGLE, et une formule de moins à maintenir à part.
          // L'alignement ne coûte rien : la garantie anti-creux est identique (minimum 1,0000
          // dans les deux cas), seule la fuite côté jour disparaît.
          float nightMask = terminatorNight( dot( nrm, fragmentSunDir() ), 0.0, uTerminatorWrap );
          vec3 moonGlow = uMoonColor * ( moonFacing * nightMask * uMoonStrength );
          outgoingLight += moonGlow * diffuseColor.rgb;
        }`;

const ECLIPSE_SHADOW_UNIFORM_KEY = '__eclipseShadowUniforms';

export interface EclipseShadowUniforms {
  sunPosition: { value: THREE.Vector3 };
  /** Rayon du Soleil en unités scène (même échelle que les positions monde). */
  sunRadius: { value: number };
  occluderPosition: { value: THREE.Vector3 };
  /** 0 = pas d'occulteur connu cette frame (ex. Lune hors catalogue) : désactive
   *  proprement le calcul (eclipseShadowAt renvoie 1.0 sans occulteur valide). */
  occluderRadius: { value: number };
  /** 1 = l'occulteur a une atmosphère, donc son ombre est cuivrée (la Terre sur la Lune) ;
   *  0 = occulteur sans air, ombre neutre (la Lune sur la Terre). Cf. UMBRA_REFRACTED_LIGHT. */
  occluderRefracts: { value: number };
  /** Teinte de l'ombre calculée CÔTÉ CPU (mode Éducatif, où les positions comprimées
   *  interdisent le calcul par fragment) ; blanc = rien à teinter. Cf. computeUmbralShadow. */
  umbraTint: { value: THREE.Color };
}

/**
 * Traduction GLSL de `occultationFraction` (core/eclipse.ts) : aire de recouvrement de deux
 * disques angulaires (Soleil, occulteur). Même formule des deux côtés — CPU (proxy pleine-
 * sphère utilisé par tous les corps) et GPU (bande d'ombre réelle, Terre uniquement) restent
 * cohérents par construction plutôt que par deux implémentations à maintenir en parallèle.
 */
export const ECLIPSE_OCCLUSION_GLSL = `
        float eclipseOcclusionFraction( float sunAngRad, float occAngRad, float separation ) {
          if ( sunAngRad <= 0.0 || occAngRad <= 0.0 || separation >= sunAngRad + occAngRad ) return 0.0;
          if ( separation <= abs( sunAngRad - occAngRad ) ) {
            return occAngRad >= sunAngRad ? 1.0 : ( occAngRad * occAngRad ) / ( sunAngRad * sunAngRad );
          }
          float sunTerm = acos( clamp(
            ( separation * separation + sunAngRad * sunAngRad - occAngRad * occAngRad )
              / ( 2.0 * separation * sunAngRad ), -1.0, 1.0 ) );
          float occTerm = acos( clamp(
            ( separation * separation + occAngRad * occAngRad - sunAngRad * sunAngRad )
              / ( 2.0 * separation * occAngRad ), -1.0, 1.0 ) );
          float lens = sqrt( max( 0.0,
            ( -separation + sunAngRad + occAngRad ) * ( separation + sunAngRad - occAngRad )
              * ( separation - sunAngRad + occAngRad ) * ( separation + sunAngRad + occAngRad ) ) );
          float overlapArea = sunAngRad * sunAngRad * sunTerm + occAngRad * occAngRad * occTerm - lens * 0.5;
          return clamp( overlapArea / ( 3.14159265359 * sunAngRad * sunAngRad ), 0.0, 1.0 );
        }
        // Teinte de l'ombre réfractée — traduction fidèle de umbralTint (core/eclipse.ts),
        // ajustée sur une photographie de totalité, en linéaire et normalisée en luminance.
        vec3 umbralTint( float depth ) {
          float d = clamp( depth, 0.0, 1.0 );
          float rest = 1.0 - d;
          vec3 tint = vec3(
            ${UMBRA_TINT_FIT.redBase} + ${UMBRA_TINT_FIT.redSlope} * d,
            ${UMBRA_TINT_FIT.greenBase} - ${UMBRA_TINT_FIT.greenSlope} * d,
            ${UMBRA_TINT_FIT.blueBase} + ${UMBRA_TINT_FIT.blueEdge} * rest * rest * rest
          );
          return tint / dot( tint, vec3( 0.2126, 0.7152, 0.0722 ) );
        }
        // vec3 et non float : dans l'ombre d'un corps qui a une atmosphère, ce qui reste n'est
        // pas de la lumière solaire affaiblie mais de la lumière RÉFRACTÉE, donc colorée.
        vec3 eclipseShadowAt( vec3 fragWorldPos, vec3 sunPos, float sunRad, vec3 occPos, float occRad, float occRefracts ) {
          vec3 toSun = sunPos - fragWorldPos;
          float sunDist = length( toSun );
          if ( sunDist < 0.0001 || sunRad <= 0.0 ) return vec3( 1.0 );
          vec3 toOcc = occPos - fragWorldPos;
          float occDist = length( toOcc );
          if ( occDist < 0.0001 || occDist >= sunDist ) return vec3( 1.0 );
          float sunAngRad = asin( clamp( sunRad / sunDist, 0.0, 1.0 ) );
          float occAngRad = asin( clamp( occRad / occDist, 0.0, 1.0 ) );
          float separation = acos( clamp( dot( toSun, toOcc ) / ( sunDist * occDist ), -1.0, 1.0 ) );
          float occlusion = eclipseOcclusionFraction( sunAngRad, occAngRad, separation );
          float shaped = pow( occlusion, ${SHADOW_GAMMA.toFixed(2)} );
          float umbra = max( occAngRad - sunAngRad, 0.0 );
          float depth = umbra > 0.0 ? clamp( 1.0 - separation / umbra, 0.0, 1.0 ) : 0.0;
          vec3 shadow = mix(
            vec3( ${MIN_LIGHT_ATTENUATION.toFixed(3)} ),
            ${UMBRA_REFRACTED_LIGHT.toFixed(3)} * umbralTint( depth ),
            occRefracts
          );
          return mix( vec3( 1.0 ), shadow, shaped );
        }`;

/** Récupère les uniforms d'ombrage d'éclipse par fragment d'un matériau, s'il en a. */
export function getEclipseShadowUniforms(
  material: THREE.Material
): EclipseShadowUniforms | undefined {
  return material.userData[ECLIPSE_SHADOW_UNIFORM_KEY] as
    EclipseShadowUniforms | undefined;
}

const CLOUD_SHADOW_UNIFORM_KEY = '__cloudShadowUniforms';

export interface CloudShadowUniforms {
  map: { value: THREE.Texture | null };
  offset: { value: number };
  strength: { value: number };
}

const MOONLIGHT_UNIFORM_KEY = '__moonlightUniforms';

export interface MoonlightUniforms {
  /** Position monde de la Lune (réflecteur nocturne). */
  position: { value: THREE.Vector3 };
  /**
   * Position monde du Soleil — PAS une direction. La direction est recalculée PAR FRAGMENT
   * (`fragmentSunDir()` en GLSL), au même titre que l'atmosphère, les lumières de ville, la
   * pluie et l'éclairage direct de three.js. Voir `fragmentSunDir` pour le pourquoi.
   */
  sunPosition: { value: THREE.Vector3 };
  /** Intensité globale, modulée par la phase (fraction éclairée de la Lune). */
  strength: { value: number };
  /** Teinte du clair de Lune (blanc légèrement froid). */
  color: { value: THREE.Color };
}

export function createShadowAwareStandardMaterial(
  params: THREE.MeshStandardMaterialParameters,
  options: {
    invertRoughnessMap?: boolean;
    cloudShadow?: boolean;
    moonlight?: boolean;
    limitSpecular?: boolean;
    noSpecular?: boolean;
    varyOceanRoughness?: boolean;
    /**
     * Ombre d'éclipse PAR FRAGMENT (bande d'ombre réelle Soleil/occulteur) au lieu du
     * proxy pleine-sphère de `uLightAttenuation`. Nécessite `moonlight: true` (réutilise
     * son varying `vMoonWorldPos`) — sans lui l'option est silencieusement ignorée.
     * Alimenté chaque frame par `CelestialObject.setEclipseShadowSource`.
     */
    eclipseShadow?: boolean;
    /**
     * Largeur du crépuscule en dot(N,L). Par défaut `TERMINATOR_WRAP_VACUUM` (rendu
     * historique de tous les corps) ; passer `TERMINATOR_WRAP_ATMOSPHERE` pour un corps
     * qui a une atmosphère — c'est elle qui diffuse la lumière au-delà du terminateur
     * géométrique, donc la largeur est une PROPRIÉTÉ DU CORPS, pas un réglage global.
     */
    terminatorWrap?: number;
    /**
     * Couleur du BANDEAU CRÉPUSCULAIRE (lueur du ciel au-dessus d'un sol déjà éteint) —
     * typiquement l'`atmosphereColor` du catalogue. Absente = pas de bandeau, rendu inchangé.
     * Nécessite `moonlight: true` : le terme réutilise ses varyings de normale/position monde
     * et `fragmentSunDir()`, sans quoi il déciderait du terminateur sur d'autres entrées que
     * les masques voisins — exactement ce que ce module existe pour empêcher.
     */
    twilightColor?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(params);
  const attenuationUniform = { value: 1 };
  const invertRoughness = options.invertRoughnessMap === true;
  const cloudShadow = options.cloudShadow === true;
  const moonlight = options.moonlight === true;
  const limitSpecular = options.limitSpecular === true;
  const noSpecular = options.noSpecular === true;
  const varyOceanRoughness = options.varyOceanRoughness === true;
  const eclipseShadow = options.eclipseShadow === true;
  const terminatorWrap = options.terminatorWrap ?? TERMINATOR_WRAP_VACUUM;
  const twilight = options.twilightColor !== undefined && moonlight;
  // Les deux options partagent le même varying de position/normale monde du fragment.
  const needsWorldPosVarying = moonlight || eclipseShadow;
  const oceanRoughnessUniforms = {
    base: { value: EARTH_OCEAN_ROUGHNESS_SETTINGS.oceanBase },
    variation: { value: EARTH_OCEAN_ROUGHNESS_SETTINGS.oceanVariation },
    min: { value: EARTH_OCEAN_ROUGHNESS_SETTINGS.oceanMin },
    max: { value: EARTH_OCEAN_ROUGHNESS_SETTINGS.oceanMax },
  };
  const cloudShadowUniforms: CloudShadowUniforms = {
    map: { value: null },
    offset: { value: 0 },
    // 0 tant qu'aucune cloud map n'est assignée : la branche shader ne
    // s'active (n'échantillonne le sampler) qu'une fois la map fournie.
    strength: { value: 0 },
  };
  const moonlightUniforms: MoonlightUniforms = {
    position: { value: new THREE.Vector3() },
    // Le Soleil est à l'origine de la scène : (0,0,0) est donc la valeur JUSTE tant que
    // CelestialObject n'a pas encore écrit, et non un placeholder faux à corriger.
    sunPosition: { value: new THREE.Vector3() },
    // 0 tant que la position lunaire n'est pas fournie chaque frame : branche inerte.
    strength: { value: 0 },
    color: { value: new THREE.Color(0xbcd2ff) },
  };

  const eclipseShadowUniforms: EclipseShadowUniforms = {
    sunPosition: { value: new THREE.Vector3() },
    sunRadius: { value: 0 },
    occluderPosition: { value: new THREE.Vector3() },
    // 0 = pas d'occulteur cette frame → eclipseShadowAt renvoie 1.0 (inerte).
    occluderRadius: { value: 0 },
    occluderRefracts: { value: 0 },
    umbraTint: { value: new THREE.Color(1, 1, 1) },
  };

  material.userData[SHADOW_AWARE_UNIFORM_KEY] = attenuationUniform;
  material.userData[TWILIGHT_WRAP_KEY] = terminatorWrap;
  if (cloudShadow)
    material.userData[CLOUD_SHADOW_UNIFORM_KEY] = cloudShadowUniforms;
  if (moonlight) material.userData[MOONLIGHT_UNIFORM_KEY] = moonlightUniforms;
  if (eclipseShadow)
    material.userData[ECLIPSE_SHADOW_UNIFORM_KEY] = eclipseShadowUniforms;
  chainOnBeforeCompile(material, (shader) => {
    shader.uniforms['uLightAttenuation'] = attenuationUniform;
    if (varyOceanRoughness) {
      shader.uniforms['uEarthOceanRoughnessBase'] = oceanRoughnessUniforms.base;
      shader.uniforms['uEarthOceanRoughnessVariation'] =
        oceanRoughnessUniforms.variation;
      shader.uniforms['uEarthOceanRoughnessMin'] = oceanRoughnessUniforms.min;
      shader.uniforms['uEarthOceanRoughnessMax'] = oceanRoughnessUniforms.max;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\n' + EARTH_OCEAN_ROUGHNESS_GLSL
      );
    }
    shader.uniforms['uTerminatorWrap'] = { value: terminatorWrap };
    if (twilight) {
      shader.uniforms['uTwilightColor'] = {
        value: twilightTint(
          options.twilightColor as number,
          TWILIGHT_SKY_NEUTRAL_SHARE
        ),
      };
      shader.uniforms['uTwilightWarmColor'] = {
        value: twilightTint(TWILIGHT_WARM_TINT),
      };
      shader.uniforms['uTwilightStrength'] = { value: TWILIGHT_STRENGTH };
      shader.uniforms['uTwilightWrap'] = {
        value: TERMINATOR_WRAP_TWILIGHT_SKY,
      };
    }
    if (cloudShadow) {
      shader.uniforms['uCloudShadowMap'] = cloudShadowUniforms.map;
      shader.uniforms['uCloudShadowOffset'] = cloudShadowUniforms.offset;
      shader.uniforms['uCloudShadowStrength'] = cloudShadowUniforms.strength;
    }
    if (moonlight) {
      shader.uniforms['uMoonPosition'] = moonlightUniforms.position;
      shader.uniforms['uMoonStrength'] = moonlightUniforms.strength;
      shader.uniforms['uMoonColor'] = moonlightUniforms.color;
    }
    // Position du Soleil, partagée par les TROIS masques décidés sur dot(N, Soleil) de ce
    // matériau : clair de Lune, fondu jour/nuit des nuages et coupe de relief.
    if (moonlight) {
      shader.uniforms['uMoonSunPos'] = moonlightUniforms.sunPosition;
    }
    if (eclipseShadow) {
      shader.uniforms['uEclipseSunPos'] = eclipseShadowUniforms.sunPosition;
      shader.uniforms['uEclipseSunRadius'] = eclipseShadowUniforms.sunRadius;
      shader.uniforms['uEclipseOccPos'] =
        eclipseShadowUniforms.occluderPosition;
      shader.uniforms['uEclipseOccRadius'] =
        eclipseShadowUniforms.occluderRadius;
      shader.uniforms['uEclipseOccRefracts'] =
        eclipseShadowUniforms.occluderRefracts;
      shader.uniforms['uEclipseUmbraTint'] = eclipseShadowUniforms.umbraTint;
    }

    // Position et VERTICALE monde du fragment (depuis le centre du corps, pas la pente du terrain) : clair de Lune
    // ET/OU ombre d'éclipse. Le crépuscule et la nuit dépendent de l'heure du lieu : avec la normale d'un carreau à
    // relief, chaque versant à contre-jour se dessinait son propre horizon, un liseré pâle (Alpes, vu le 2026-12-30).
    if (needsWorldPosVarying) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vMoonWorldPos;\nvarying vec3 vMoonWorldNormal;'
        )
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\n\tvMoonWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n\tvMoonWorldNormal = normalize( mat3( modelMatrix ) * transformed );'
        );
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uLightAttenuation;\nuniform float uTerminatorWrap;' +
          TERMINATOR_GLSL +
          (cloudShadow
            ? '\nuniform sampler2D uCloudShadowMap;\nuniform float uCloudShadowOffset;\nuniform float uCloudShadowStrength;'
            : '') +
          (moonlight
            ? '\nuniform vec3 uMoonPosition;\nuniform float uMoonStrength;\nuniform vec3 uMoonColor;'
            : '') +
          (moonlight ? '\nuniform vec3 uMoonSunPos;' : '') +
          (twilight
            ? '\nuniform vec3 uTwilightColor;\nuniform vec3 uTwilightWarmColor;\nuniform float uTwilightStrength;\nuniform float uTwilightWrap;'
            : '') +
          (needsWorldPosVarying
            ? '\nvarying vec3 vMoonWorldPos;\nvarying vec3 vMoonWorldNormal;'
            : '') +
          (moonlight ? FRAGMENT_SUN_DIR_GLSL : '') +
          (eclipseShadow
            ? '\nuniform vec3 uEclipseSunPos;\nuniform float uEclipseSunRadius;\nuniform vec3 uEclipseOccPos;\nuniform float uEclipseOccRadius;\nuniform float uEclipseOccRefracts;\nuniform vec3 uEclipseUmbraTint;\n' +
              ECLIPSE_OCCLUSION_GLSL
            : '')
      )
      // Crépuscule : on remplace le calcul de dotNL de three.js par terminatorLight
      // (core/terminator.ts, partagé avec toutes les autres couches). Une seule
      // occurrence dans le shader Standard (pars physical) — remplacement unique correct.
      .replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        'float dotNL = terminatorLight( dot( geometryNormal, directLight.direction ), uTerminatorWrap );'
      )
      .replace(
        OUTGOING_LIGHT_GLSL,
        // Le spéculaire standard de Three.js reste actif pour la Terre. La carte
        // La carte oceanique convertie en rugosite controle le reflet, avec un plafond speculaire Terre pour eviter une saturation blanche.
        // noSpecular : les nuages sont un MILIEU DIFFUSANT (gouttelettes/cristaux), pas une
        // surface réfléchissante. Un lobe spéculaire GGX sur leur albédo blanc débordait au-delà
        // du terminateur → « reflets » lumineux sur la face nuit (dans l'ombre). On le supprime :
        // les nuages ne sont éclairés que par le diffus, qui suit le terminateur × uLightAttenuation
        // → face nuit correctement sombre.
        (noSpecular
          ? 'vec3 outgoingLight = totalDiffuse * uLightAttenuation'
          : limitSpecular
            ? // Compression DOUCE, pas un min() : le clamp dur laissait un LISERE gris uniforme
              // au limbe. En incidence rasante le Fresnel de Schlick tend vers 1, donc le
              // speculaire depasse le plafond sur toute cette bande et TOUS ces pixels
              // ressortaient a la meme valeur — un plateau plat, achromatique, a bord franc
              // (mesure : 0.20 lineaire -> ~121/255 en sRGB, exactement la couleur relevee).
              // Aplatir une plage entiere sur une constante, c'est fabriquer une bande.
              //
              // x / (1 + x/limit) : identique a x quand x << limit (le reflet ocean garde sa
              // dynamique), tend vers limit sans jamais l'atteindre quand x explose. Le
              // plafond joue toujours son role — empecher la saturation blanche — mais il
              // n'existe plus aucun intervalle ou la sortie est constante.
              // Occultation du speculaire en incidence RASANTE — c'est ce qui supprime le
              // lisere, la compression ci-dessus ne faisant que le rendre moins clair.
              // Mesure : avec le seul plafond, toute la bande sortait a 120/255 ; avec la
              // compression douce seule, a 83/255 — toujours un PLATEAU, car le speculaire y
              // depasse le plafond d'un ordre de grandeur et tout y retombe sur la meme
              // valeur. Le probleme n'est donc pas la courbe de compression, c'est l'amplitude.
              //
              // Physiquement : le Fresnel de Schlick tend vers 1 quand N.V -> 0, alors que sur
              // une surface rugueuse le masquage geometrique des micro-facettes eteint au
              // contraire le reflet a cet angle. On applique donc cette extinction (specular
              // horizon occlusion), avec le vocabulaire partage du module terminateur.
              'float specGraze = dot( geometryNormal, geometryViewDir );' +
              'vec3 boundedSpecular = totalSpecular / ( 1.0 + totalSpecular / vec3( 0.20 ) );' +
              'boundedSpecular *= terminatorDay( specGraze - 0.125, 0.125 );' +
              'vec3 outgoingLight = (totalDiffuse + boundedSpecular) * uLightAttenuation'
            : 'vec3 outgoingLight = (totalDiffuse + totalSpecular) * uLightAttenuation') +
          (cloudShadow ? ' * cloudDirectFactor' : '') +
          (eclipseShadow ? ' * eclipseShadowFactor * uEclipseUmbraTint' : '') +
          ' + totalEmissiveRadiance;' +
          (moonlight ? MOONLIGHT_GLSL : '') +
          // La lueur suit la MÊME atténuation solaire que l'éclairage direct : c'est sur lui
          // que son amplitude est calée, les deux doivent donc s'éteindre ensemble (distance,
          // et bande d'ombre d'éclipse là où elle est calculée par fragment).
          (twilight
            ? twilightGlsl(
                ' * uLightAttenuation' +
                  (eclipseShadow
                    ? ' * eclipseShadowFactor * uEclipseUmbraTint'
                    : '')
              )
            : '')
      );

    if (moonlight) {
      // Coupe la normal map à l'approche du terminateur. À lumière rasante, la normale
      // PERTURBÉE incline chaque ride du relief vers/hors du Soleil → micro-facettes en fort
      // contraste = contours durs « bleu-gris » sur la face nuit. On fond donc la normale
      // perturbée vers la normale GÉOMÉTRIQUE (lisse) : relief plein en plein jour,
      // TOTALEMENT effacé dès `RELIEF_FADE_END`.
      //
      // Ces bornes vivent dans `core/terminator.ts` et non ici, parce qu'elles engagent les
      // AUTRES couches : elles définissent la zone où la seule normale valide est la
      // géométrique, donc celle que tout masque décidé sur dot(N, Soleil) doit employer.
      // NightLightsShader s'y conforme (il n'échantillonne plus aucune normal map) ; quand il
      // ne le faisait pas, le bord des lumières suivait les pentes du terrain au lieu de
      // suivre l'ombre. `layerConfig.test.ts` verrouille les deux bouts de ce contrat.
      //
      // sunGraze sur la vraie normale monde (vMoonWorldNormal, non perturbée) : pas de
      // référence circulaire (on ne module pas la normal map par elle-même).
      // Gated moonlight → Terre uniquement (là où ces varyings existent).
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float sunGraze = dot( normalize( vMoonWorldNormal ), fragmentSunDir() );
          // La coupe du relief doit être TERMINÉE avant que l'éclairage direct ne s'éteigne,
          // sinon la normal map reste active dans la bande déjà sombre juste avant le terminateur
          // → relief visible dans l'ombre. L'éclairage direct tombe à 0 en dot(N,L) = -uTerminatorWrap
          // (cf. TERMINATOR_WRAP_ATMOSPHERE) ; la rampe est donc DÉCALÉE côté jour, terminée dès
          // sunGraze ≤ RELIEF_FADE_END = 0, bien AVANT l'ombre. La marge n'a fait que grandir
          // avec l'élargissement du crépuscule — l'invariant tient a fortiori.
          normal = normalize( mix( nonPerturbedNormal, normal, reliefFade( sunGraze ) ) );
        }`
      );
    }

    if (invertRoughness) {
      // La carte Terre suit la convention « blanc = océan lisse ». Three.js attend
      // l'inverse pour roughnessMap : terre rugueuse (~0.92), eau peu rugueuse (~0.08).
      // Le canal ROUGE, et non le vert de Three.js : la carte est téléversée sur un seul canal
      // (R8, `core/textureColorSpace.ts`), et R = V = B dans le fichier livré.
      shader.fragmentShader = shader.fragmentShader.replace(
        'roughnessFactor *= texelRoughness.g;',
        varyOceanRoughness
          ? `roughnessFactor = mix( ${EARTH_OCEAN_ROUGHNESS_SETTINGS.land.toFixed(2)}, earthOceanRoughness( vMapUv ), texelRoughness.r );`
          : `roughnessFactor = mix( ${EARTH_OCEAN_ROUGHNESS_SETTINGS.land.toFixed(2)}, ${EARTH_OCEAN_ROUGHNESS_SETTINGS.oceanBase.toFixed(2)}, texelRoughness.r );`
      );
    }

    if (cloudShadow) {
      // Ombre douce des nuages projetée sur la surface. Les nuages tournent un
      // peu plus vite que le sol → on décale l'UV horizontal (longitude) par
      // uCloudShadowOffset pour suivre leur position, puis on assombrit l'albédo
      // proportionnellement à la densité nuageuse (canal rouge de la cloud map).
      // Gardé par #ifdef USE_MAP : `vMapUv` n'est déclaré (uv_pars_fragment) que
      // lorsqu'une base map est présente. Sans ce garde, le PREMIER compile (avant
      // que la texture surface async ne soit assignée → USE_MAP absent) référence
      // un `vMapUv` inexistant → shader non compilé, surface cassée en dur. L'ombre
      // n'a de sens qu'avec une surface texturée de toute façon.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float cloudDirectFactor = 1.0;
        #ifdef USE_MAP
        if ( uCloudShadowStrength > 0.0 ) {
          vec2 cloudUv = vec2( vMapUv.x - uCloudShadowOffset, vMapUv.y );
          float cloudDensity = texture2D( uCloudShadowMap, cloudUv ).r;
          cloudDirectFactor = 1.0 - cloudDensity * uCloudShadowStrength;
          diffuseColor.rgb *= cloudDirectFactor;
        }
        #endif`
      );
    }

    if (eclipseShadow) {
      // Bande d'ombre réelle (Soleil occulté par la Lune), évaluée au point MONDE de ce
      // fragment — cf. ECLIPSE_OCCLUSION_GLSL, traduction fidèle de eclipse.ts. Remplace
      // le proxy pleine-sphère de uLightAttenuation UNIQUEMENT sur ce corps (Terre) :
      // AnimationSystem lui envoie une irradiance sans la composante éclipse (cf.
      // AnimationSystem._updateLighting), pour ne pas cumuler les deux effets.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 eclipseShadowFactor = eclipseShadowAt(
          vMoonWorldPos, uEclipseSunPos, uEclipseSunRadius, uEclipseOccPos, uEclipseOccRadius,
          uEclipseOccRefracts
        );`
      );
    }
  });
  material.customProgramCacheKey = () =>
    `shadow-aware-standard-v3${invertRoughness ? '-invrough-v2' : ''}${
      cloudShadow ? '-cloudshadow' : ''
    }${moonlight ? '-moonlight' : ''}${twilight ? '-twilight-v6' : ''}${
      varyOceanRoughness ? '-oceanrough-v1' : ''
    }${limitSpecular ? '-limitspec-v3-grazeocclusion' : ''}${noSpecular ? '-nospec' : ''}${
      eclipseShadow ? '-eclipseshadow-v2-umbra' : ''
    }`;

  return material;
}

/** Récupère les uniforms d'ombre nuageuse d'un matériau, s'il en a. */
export function getCloudShadowUniforms(
  material: THREE.Material
): CloudShadowUniforms | undefined {
  return material.userData[CLOUD_SHADOW_UNIFORM_KEY] as
    CloudShadowUniforms | undefined;
}

/** Récupère les uniforms de clair de Lune d'un matériau, s'il en a. */
export function getMoonlightUniforms(
  material: THREE.Material
): MoonlightUniforms | undefined {
  return material.userData[MOONLIGHT_UNIFORM_KEY] as
    MoonlightUniforms | undefined;
}

/** Configure les ombres et le rendu de la maille. */
export function configureShadows(
  mesh: THREE.Mesh,
  castShadow: boolean,
  receiveShadow: boolean
): void {
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
}

export function setMaterialLightAttenuation(
  material: THREE.Material,
  attenuation: number
): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  const uniform = material.userData[SHADOW_AWARE_UNIFORM_KEY] as
    { value: number } | undefined;
  if (uniform) uniform.value = attenuation;
}
