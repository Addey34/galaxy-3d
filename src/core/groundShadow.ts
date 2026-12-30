/**
 * LES OMBRES PORTÉES SUR LE SOL (lot 7, 2026-12-30) : où regarder depuis le Soleil, et ce qui reste de lumière dans l'ombre. Module pur.
 *
 * Une seule carte de profondeur, vue du Soleil en projection parallèle, couvre un carré de sol autour de la visée. Tout est compté dans le
 * repère qui TOURNE avec le corps : le sol y est immobile, donc la carte reste juste d'une image à l'autre et ne se redessine que lorsque
 * la visée sort de sa marge ou que le Soleil a tourné.
 */
import { DEG_TO_RAD } from './MathConstants';

export type Vec3 = readonly [number, number, number];

/**
 * La lumière que le ciel envoie dans une ombre, par rapport au Soleil direct : facteur C du modèle de ciel clair de l'ASHRAE (Handbook of
 * Fundamentals 2005, chap. 31), diffus horizontal = C x direct normal. Moyenne des douze valeurs mensuelles de la table reprise par
 * EnergyPlus (Engineering Reference, « Climate Calculations », lue le 2026-12-30) : de 0,103 en janvier à 0,138 en juillet. Ciel sans nuage.
 */
export const CLEAR_SKY_DIFFUSE_FACTORS = [
  0.103, 0.104, 0.109, 0.12, 0.13, 0.137, 0.138, 0.134, 0.121, 0.111, 0.106,
  0.103,
] as const;
export const CLEAR_SKY_DIFFUSE =
  CLEAR_SKY_DIFFUSE_FACTORS.reduce((sum, c) => sum + c, 0) /
  CLEAR_SKY_DIFFUSE_FACTORS.length;

/**
 * Mars, ciel clair (profondeur optique 0,5) : le même rapport, tiré du flux net normalisé f de Pollack et al. tabulé par Appelbaum et Flood
 * (NASA TM-103623, 1990, table I(a), albédo 0,1 ; lue le 2026-12-30), global = cos z · f / 0,9 et direct = cos z · exp(-τ / cos z). La poussière
 * diffuse : il vaut une demie, à 2 % près entre le zénith et 40 degrés.
 */
export const MARS_CLEAR_OPTICAL_DEPTH = 0.5;
export const MARS_NET_FLUX = [
  { zenithDeg: 0, f: 0.813 },
  { zenithDeg: 40, f: 0.778 },
] as const;
export const MARS_SKY_DIFFUSE =
  MARS_NET_FLUX.reduce((sum, { zenithDeg, f }) => {
    const cos = Math.cos(zenithDeg * DEG_TO_RAD);
    return (
      sum + cos * ((f / 0.9) * Math.exp(MARS_CLEAR_OPTICAL_DEPTH / cos) - 1)
    );
  }, 0) / MARS_NET_FLUX.length;

/** Lumière du ciel, monde par monde ; absent de la table : pas d'air, donc des ombres noires. */
const SKY_DIFFUSE: Readonly<Record<string, number | null>> = {
  earth: CLEAR_SKY_DIFFUSE,
  mars: MARS_SKY_DIFFUSE,
  // Sous les nuages de Vénus et la brume de Titan, le Soleil n'a pas de direction : aucune ombre portée.
  venus: null,
  titan: null,
};
export function skyDiffuseOf(body: string): number | null {
  return body in SKY_DIFFUSE ? SKY_DIFFUSE[body]! : 0;
}

/** Part de la lumière que le sol alentour renvoie vers un mur : la valeur sans neige de l'exemple d'EnergyPlus (`Site:GroundReflectance`, mai à octobre). */
export const GROUND_REFLECTANCE = 0.2;

/**
 * L'ADAPTATION près du sol, comme l'œil ou l'appareil d'un photographe : sous un Soleil bas, un sol plat n'est plus rendu à sin h mais à la
 * racine de sin h. Un choix de RENDU, pas une mesure : à 14 degrés, deux fois plus clair ; plein midi ne change pas. Bornée, donc la nuit reste
 * la nuit.
 */
export const MAX_ADAPTATION = 4;

/** Sous cette hauteur du Soleil (degrés), les ombres s'effacent : à l'horizon tout est ombre, et la nuit se couche déjà d'elle-même. */
export const SHADOW_FULL_SUN_DEG = 2;

/** Force des ombres selon la hauteur du Soleil : 0 à l'horizon et dessous, 1 à partir de `SHADOW_FULL_SUN_DEG`. */
export function shadowStrength(sunSin: number): number {
  const t = Math.min(
    1,
    Math.max(0, sunSin / Math.sin(SHADOW_FULL_SUN_DEG * DEG_TO_RAD))
  );
  return t * t * (3 - 2 * t);
}

/** Demi-côté couvert, en km : trois fois l'altitude, par paliers de racine de deux pour que la carte ne change pas à chaque image. */
export const MIN_HALF_EXTENT_KM = 1.5;
export const MAX_HALF_EXTENT_KM = 96;
export function halfExtentKm(altitudeKm: number): number {
  const wanted = Math.min(
    MAX_HALF_EXTENT_KM,
    Math.max(MIN_HALF_EXTENT_KM, 3 * Math.max(0, altitudeKm))
  );
  const steps = Math.ceil(2 * Math.log2(wanted / MIN_HALF_EXTENT_KM) - 1e-9);
  return MIN_HALF_EXTENT_KM * 2 ** (steps / 2);
}

/** Au-dessus de cette altitude (km), une ombre de montagne ne fait plus que quelques pixels : la carte n'est plus dessinée. */
export const MAX_SHADOW_ALTITUDE_KM = 60;

/** Le point de sol que la carte doit entourer : la visée, ramenée à `reach` au plus du pied de la caméra. */
export function shadowCentre(
  camera: Vec3,
  forward: Vec3,
  groundRadius: number,
  reach: number
): Vec3 {
  const height = Math.hypot(...camera);
  const up = camera.map((v) => v / height) as unknown as Vec3;
  const down = -dot(forward, up);
  const altitude = Math.max(0, height - groundRadius);
  const flat = forward.map((v, i) => v + down * up[i]!) as unknown as Vec3;
  const flatLength = Math.hypot(...flat);
  // Sol plan : à ces distances (quelques altitudes), la courbure se perd dans la marge de la carte.
  const ahead =
    flatLength < 1e-9
      ? 0
      : Math.min(reach, down > 1e-6 ? (altitude * flatLength) / down : reach);
  const point = up.map(
    (v, i) =>
      v * groundRadius +
      (flatLength < 1e-9 ? 0 : (flat[i]! / flatLength) * ahead)
  ) as unknown as Vec3;
  const length = Math.hypot(...point);
  return point.map((v) => (v / length) * groundRadius) as unknown as Vec3;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export interface ShadowFrame {
  readonly centre: Vec3;
  readonly sun: Vec3;
  readonly halfExtent: number;
}

/** Le Soleil peut tourner de tant (radians, 0,1 degré) avant qu'on redessine : une ombre de 100 m bouge alors de moins de 20 cm. */
export const SUN_TOLERANCE_RAD = 0.1 * DEG_TO_RAD;
/** La visée peut s'écarter du centre de cette part du demi-côté avant qu'on recentre. */
export const CENTRE_TOLERANCE = 0.2;

/** Faut-il redessiner la carte ? */
export function frameIsStale(
  drawn: ShadowFrame | null,
  wanted: ShadowFrame
): boolean {
  if (!drawn || drawn.halfExtent !== wanted.halfExtent) return true;
  const moved = Math.hypot(
    ...drawn.centre.map((v, i) => v - wanted.centre[i]!)
  );
  if (moved > CENTRE_TOLERANCE * drawn.halfExtent) return true;
  const cross = Math.hypot(
    drawn.sun[1] * wanted.sun[2] - drawn.sun[2] * wanted.sun[1],
    drawn.sun[2] * wanted.sun[0] - drawn.sun[0] * wanted.sun[2],
    drawn.sun[0] * wanted.sun[1] - drawn.sun[1] * wanted.sun[0]
  );
  return cross > SUN_TOLERANCE_RAD || dot(drawn.sun, wanted.sun) <= 0;
}

/** Au-dessus de `MAX_SHADOW_ALTITUDE_KM` rien ; plein effet sous les deux tiers : l'entrée ne se voit pas. */
export function altitudeWeight(altitudeKm: number): number {
  const t =
    (MAX_SHADOW_ALTITUDE_KM - altitudeKm) / (MAX_SHADOW_ALTITUDE_KM / 3);
  return Math.min(1, Math.max(0, t));
}

const NORMAL_LIFT = 0.003;

export const GROUND_SHADOW_PARS_GLSL = /* glsl */ `
uniform mat4 uGroundShadowMatrix;
uniform highp sampler2D uGroundShadowMap;
// x : force des ombres (0 = aucune carte), y : lumière du ciel (facteur C), z : côté de la carte en texels, w : un texel en profondeur de carte
uniform vec4 uGroundShadow;
// xyz : centre du corps dans le repère de la caméra, w : poids de la lumière du ciel (0 loin du sol)
uniform vec4 uGroundCentre;
// Le Soleil dans le repère de la caméra
uniform vec3 uGroundSun;
// La lumière d'un sol PLAT : celle du matériau (un crépuscule large sous une atmosphère), sinon le cosinus nu
#ifndef GROUND_SUN
#define GROUND_SUN( c ) max( 0.0, c )
#endif
float groundShadowAt( vec3 viewPosition, vec3 viewNormal ) {
  if ( uGroundShadow.x <= 0.0 ) return 1.0;
  float facing = clamp( dot( viewNormal, uGroundSun ), 0.12, 1.0 );
  float slant = sqrt( 1.0 - facing * facing );
  // Un sol en facettes sous un Soleil rasant se fait de l'ombre à lui-même, en dents de scie : la mesure se prend un peu au-dessus de lui,
  // d'une fraction de facette (elle vaut environ un centième de la distance, les carreaux étant choisis par leur taille à l'écran).
  vec3 lifted = viewPosition + viewNormal * ( ${NORMAL_LIFT} * slant * length( viewPosition ) );
  vec3 at = ( uGroundShadowMatrix * vec4( lifted, 1.0 ) ).xyz;
  float edge = 2.0 * max( abs( at.x - 0.5 ), abs( at.y - 0.5 ) );
  if ( edge >= 1.0 || at.z >= 1.0 ) return 1.0;
  float bias = uGroundShadow.w * ( 0.6 + 1.2 * slant / facing );
  vec2 cell = at.xy * uGroundShadow.z - 0.5;
  vec2 base = floor( cell );
  vec2 f = cell - base;
  vec3 wx = vec3( 1.0 - f.x, 1.0, f.x );
  vec3 wy = vec3( 1.0 - f.y, 1.0, f.y );
  float lit = 0.0;
  for ( int j = 0; j < 3; j ++ )
    for ( int i = 0; i < 3; i ++ ) {
      vec2 uv = ( base + vec2( float( i ), float( j ) ) ) / uGroundShadow.z;
      lit += wx[ i ] * wy[ j ] * step( at.z - bias, textureLod( uGroundShadowMap, uv, 0.0 ).r );
    }
  return mix( 1.0, lit * 0.25, uGroundShadow.x * ( 1.0 - smoothstep( 0.8, 1.0, edge ) ) );
}
`;

/**
 * Posé juste après la somme des lumières : l'ombre coupe le Soleil direct, le ciel et le sol alentour éclairent ce qui les voit.
 * En unités du Soleil direct, un sol plat reçoit sin h + C. L'application le rend à sin h, ciel compris : tout est donc ramené par
 * k = sin h / (sin h + C). Un sol plat sans ombre garde ainsi son éclairement ; seuls changent les pentes, les murs et les ombres.
 * `directLight` est la dernière lampe parcourue par Three.js, et la seule de la scène : le Soleil.
 */
export const GROUND_SHADOW_GLSL = /* glsl */ `
#if NUM_POINT_LIGHTS > 0
if ( uGroundCentre.w > 0.0 ) {
  float groundLit = groundShadowAt( - vViewPosition, nonPerturbedNormal );
  float skyDiffuse = uGroundShadow.y;
  float directShare = 1.0;
  vec3 groundUp = normalize( - vViewPosition - uGroundCentre.xyz );
  float sunSin = GROUND_SUN( dot( groundUp, uGroundSun ) );
  float gain = mix( 1.0, min( ${MAX_ADAPTATION.toFixed(1)}, inversesqrt( max( sunSin, 0.001 ) ) ), uGroundCentre.w );
  if ( skyDiffuse > 0.0 ) {
    directShare = sunSin / ( sunSin + skyDiffuse );
    float skyView = 0.5 + 0.5 * dot( groundUp, normal );
    float around = skyDiffuse * skyView + ${GROUND_REFLECTANCE.toFixed(2)} * ( sunSin + skyDiffuse ) * ( 1.0 - skyView );
    reflectedLight.indirectDiffuse += gain * uGroundCentre.w * directShare * around
      * directLight.color * BRDF_Lambert( material.diffuseColor );
  }
  reflectedLight.directDiffuse *= gain * groundLit * mix( 1.0, directShare, uGroundCentre.w );
  reflectedLight.directSpecular *= gain * groundLit;
}
#endif
`;
