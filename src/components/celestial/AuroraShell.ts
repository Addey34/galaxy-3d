/**
 * LES AURORES AUTOUR DE LA TERRE (lot 7, 2026-12-30) : quatre coques minces qui rayonnent, dessinées en
 * un seul appel, à leur altitude réelle.
 *
 * CE QUE LA DONNÉE DIT : où et à quel point (la grille d'un degré de la NOAA, `core/aurora`).
 * CE QUE GALAXY DESSINE : la couleur et la hauteur, tirées de ce que le même service enseigne. Le vert de
 * l'oxygène naît « de 120 à 400 km », le rouge « au-dessus de 300 km » (SWPC, « Aurora Tutorial », lu le
 * 2026-12-30). Aucun rideau, aucun rayon, aucun mouvement : la grille n'en contient pas.
 *
 * Une coque mince qui rayonne paraît d'autant plus vive qu'on la regarde de biais, parce que le regard en
 * traverse davantage : c'est ce qui fait briller l'arc au bord de la Terre, vu de l'orbite.
 */
import * as THREE from 'three';
import { AURORA_HEIGHT, AURORA_WIDTH } from '@/core/aurora';
import { figureRadius, type Figure } from '@/core/ellipsoid';

/** Éclat d'une maille à 100 vue de face : réglé à l'œil sur la face nuit, dit comme un choix de dessin. */
const AURORA_GAIN = 0.42;

/** Après les étoiles (−1), avant l'air et les nuages (0 et plus). */
const BEHIND_CLOUDS = -0.5;

/** Altitude (km), couleur linéaire et part de lumière de chaque coque. */
const SHELLS: readonly {
  km: number;
  rgb: readonly [number, number, number];
  weight: number;
}[] = [
  { km: 120, rgb: [0.2, 1, 0.38], weight: 1 },
  { km: 170, rgb: [0.2, 1, 0.38], weight: 0.6 },
  { km: 240, rgb: [0.24, 1, 0.36], weight: 0.3 },
  { km: 330, rgb: [1, 0.12, 0.16], weight: 0.22 },
];

/**
 * L'aurore reste au-dessus de cette latitude, même pendant les plus fortes tempêtes de la grille : la
 * géométrie ne couvre que les deux calottes, et la carte graphique ne calcule rien pour les tropiques.
 */
const CAP_COLATITUDE_DEG = 60;
const LON_SEGMENTS = 96;
const LAT_SEGMENTS = 18;

/** Mêmes axes et même longitude que `THREE.SphereGeometry` : la coque tourne avec le sol sans se décaler. */
export function buildAuroraGeometry(
  layerRadius: number,
  radiusKm: number,
  figure: Figure | null
): THREE.BufferGeometry {
  const position: number[] = [];
  const direction: number[] = [];
  const uv: number[] = [];
  const glow: number[] = [];
  const index: number[] = [];
  for (const shell of SHELLS)
    for (const north of [true, false]) {
      const first = position.length / 3;
      for (let j = 0; j <= LAT_SEGMENTS; j++) {
        const colatitude =
          (((j / LAT_SEGMENTS) * CAP_COLATITUDE_DEG) / 180) * Math.PI;
        const theta = north ? colatitude : Math.PI - colatitude;
        for (let i = 0; i <= LON_SEGMENTS; i++) {
          const u = i / LON_SEGMENTS;
          const phi = u * 2 * Math.PI;
          const x = -Math.cos(phi) * Math.sin(theta);
          const y = Math.cos(theta);
          const z = Math.sin(phi) * Math.sin(theta);
          const ground = figure ? figureRadius(figure, x, y, z) : 1;
          const r = layerRadius * (ground + shell.km / radiusKm);
          position.push(x * r, y * r, z * r);
          direction.push(x, y, z);
          uv.push(u, 1 - theta / Math.PI);
          glow.push(...shell.rgb.map((c) => c * shell.weight));
        }
      }
      const row = LON_SEGMENTS + 1;
      for (let j = 0; j < LAT_SEGMENTS; j++)
        for (let i = 0; i < LON_SEGMENTS; i++) {
          const a = first + j * row + i;
          index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(position, 3)
  );
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(direction, 3)
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 3));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
attribute vec3 glow;
varying vec2 vGrid;
varying vec3 vGlow;
varying vec3 vToEye;
varying vec3 vUp;
varying float vNight;
uniform vec3 uSun;
void main() {
  vec4 world = modelMatrix * vec4( position, 1.0 );
  vUp = normalize( mat3( modelMatrix ) * normal );
  vToEye = cameraPosition - world.xyz;
  // Longitude 0 à l'est de Greenwich dans la grille, au milieu de la carte dans la scène.
  vGrid = vec2( uv.x + 0.5, uv.y );
  vGlow = glow;
  // De la fin du crépuscule civil (Soleil à 6 degrés sous l'horizon) à celle du nautique (12 degrés).
  vNight = smoothstep( 0.1045, 0.2079, - dot( vUp, normalize( uSun - world.xyz ) ) );
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uGrid;
uniform float uGain;
varying vec2 vGrid;
varying vec3 vGlow;
varying vec3 vToEye;
varying vec3 vUp;
varying float vNight;
const vec2 SIZE = vec2( ${AURORA_WIDTH}.0, ${AURORA_HEIGHT}.0 );
// Quatre lectures bilinéaires = une B-spline cubique : la grille d'un degré ne se voit plus en losanges.
float smoothGrid( vec2 lonLat ) {
  // Les mailles sont CENTRÉES sur les degrés entiers, pôles compris.
  vec2 st = vec2( lonLat.x * SIZE.x, lonLat.y * ( SIZE.y - 1.0 ) );
  vec2 base = floor( st );
  vec2 f = st - base;
  vec2 w0 = ( 1.0 - f ) * ( 1.0 - f ) * ( 1.0 - f ) / 6.0;
  vec2 w1 = ( 4.0 - 6.0 * f * f + 3.0 * f * f * f ) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 p0 = ( base - 0.5 + w1 / g0 ) / SIZE;
  vec2 p1 = ( base + 1.5 + w3 / g1 ) / SIZE;
  return g0.y * ( g0.x * texture2D( uGrid, p0 ).r + g1.x * texture2D( uGrid, vec2( p1.x, p0.y ) ).r )
       + g1.y * ( g0.x * texture2D( uGrid, vec2( p0.x, p1.y ) ).r + g1.x * texture2D( uGrid, p1 ).r );
}
void main() {
  if ( vNight <= 0.0 ) discard;
  float value = smoothGrid( vGrid );
  if ( value <= 0.004 ) discard;
  // La grille est en nombres entiers : ses toutes premières marches (1, 2, 3) découpaient le bord en écailles.
  value *= smoothstep( 0.0, 0.05, value );
  float across = abs( dot( normalize( vToEye ), normalize( vUp ) ) );
  float path = 1.0 / max( across, 0.22 );
  gl_FragColor = vec4( vGlow * value * uGain * path * vNight, 1.0 );
}`;

export class AuroraShell {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly _sun = new THREE.Vector3();

  constructor(options: {
    layerRadius: number;
    radiusKm: number;
    figure: Figure | null;
    renderOrder: number;
    /** Position monde du Soleil, relue à chaque image. */
    sun: () => THREE.Vector3;
  }) {
    const material = new THREE.ShaderMaterial({
      name: 'aurora',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uGrid: { value: null },
        uGain: { value: AURORA_GAIN },
        uSun: { value: this._sun },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      // Vue aussi d'en dessous, depuis le sol. Une seule passe : l'addition ne dépend pas de l'ordre.
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(
      buildAuroraGeometry(
        options.layerRadius,
        options.radiusKm,
        options.figure
      ),
      material
    );
    this.mesh.name = 'earth_aurora';
    this.mesh.renderOrder = options.renderOrder;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    const lowest = options.layerRadius * (1 + SHELLS[0]!.km / options.radiusKm);
    const eye = new THREE.Vector3();
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this._sun.copy(options.sun());
      // Vue d'en haut, l'aurore est DEVANT les nuages ; vue du sol, elle est derrière eux. Le rang de
      // dessin suit donc l'œil (il vaut pour l'image suivante, Three a déjà trié celle-ci).
      this.mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      this.mesh.renderOrder =
        eye.length() < lowest ? BEHIND_CLOUDS : options.renderOrder;
    };
  }

  /** Pose une grille : 0 à 100 devient 0 à 1. */
  setValues(values: Uint8Array): void {
    const bytes = Uint8Array.from(values, (v) => Math.round(v * 2.55));
    const texture = new THREE.DataTexture(
      bytes,
      AURORA_WIDTH,
      AURORA_HEIGHT,
      THREE.RedFormat
    );
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    const uniform = this.mesh.material.uniforms['uGrid']!;
    (uniform.value as THREE.Texture | null)?.dispose();
    uniform.value = texture;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (
      this.mesh.material.uniforms['uGrid']!.value as THREE.Texture | null
    )?.dispose();
    this.mesh.material.dispose();
  }
}
