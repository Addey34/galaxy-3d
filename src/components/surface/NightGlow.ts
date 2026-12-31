/**
 * LA LUEUR DES VILLES LA NUIT, au sol (lot 9, 2026-12-30). Le calcul est dans `core/nightGlow` ; ici, l'image et le shader.
 *
 * Une fenêtre de Black Marble (VIIRS, 500 m) est composée sur un canevas autour de la visée, puis lue par les carreaux du sol et les
 * bâtiments : chaque surface renvoie sa propre couleur sous cette lumière. Deux choix d'affichage, dits dans `/methodology` : l'image
 * publiée est un rendu, pas une mesure en unités physiques, et la rue éclaire davantage le bas des murs que les toits.
 * Chargé avec le moteur de surface, jamais au démarrage. Rien n'est demandé de jour, ni sur un monde sans carte de ses nuits.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import {
  SURFACE_VARIANTS,
  type SurfaceTileset,
} from '@/config/surfaceTilesets';
import { geographicToLocalDirection } from '@/core/frames';
import {
  glowPieces,
  glowStrength,
  glowTierAt,
  glowWeight,
  glowWindowAt,
  glowWindowIsStale,
  lampShare,
  shellShare,
  type GlowWindow,
} from '@/core/nightGlow';
import { CIVIL_TWILIGHT_DOT } from '@/core/terminator';
import { tileUrl } from '@/core/tileUrl';
import Logger from '@/utils/Logger';

const CANVAS_PX = 1024;
/** Un service muet n'est redemandé qu'après ce délai. */
const RETRY_MS = 60_000;
/** Force de la lueur sur une surface : choix d'affichage, réglé à l'écran. */
const GAIN = 0.5;

/** Force des lampes vues de haut, accordée à la coque qu'elles relaient. */
const LAMP_GAIN = 1.1;

const PARS_GLSL = /* glsl */ `
// De la caméra au corps, tourné pour que la fenêtre soit centrée sur la longitude 0 : jamais d'antiméridien dans le shader
uniform highp mat4 uGlowMatrix;
uniform sampler2D uGlowMap;
// x : latitude du centre, y et z : largeur et hauteur de la fenêtre (radians), w : part des lampes vues de haut
uniform highp vec4 uGlowWindow;
// Le Soleil dans ce même repère
uniform vec3 uGlowSun;
// xyz : la verticale du lieu dans le repère de la caméra, w : force (0 = pas de lueur)
uniform vec4 uGlow;
vec3 nightGlowAt( highp vec3 viewPosition ) {
  highp vec3 dir = normalize( ( uGlowMatrix * vec4( viewPosition, 1.0 ) ).xyz );
  highp vec2 at = 0.5 + vec2( atan( - dir.z, dir.x ) / uGlowWindow.y, ( asin( clamp( dir.y, - 1.0, 1.0 ) ) - uGlowWindow.x ) / uGlowWindow.z );
  vec2 edge = smoothstep( vec2( 0.0 ), vec2( 0.1 ), at ) * smoothstep( vec2( 0.0 ), vec2( 0.1 ), 1.0 - at );
  vec3 lamp = texture2D( uGlowMap, at ).rgb;
  // Le fond de l'image est un bleu nuit, pas une lumière : même plancher que vu de l'orbite (NightLightsShader).
  lamp *= smoothstep( 0.06, 0.16, dot( lamp, vec3( 0.299, 0.587, 0.114 ) ) );
  // Même rampe que terminatorNight : allumées au coucher, pleines à la fin du crépuscule civil.
  float dusk = 1.0 - clamp( - dot( dir, uGlowSun ) / ${CIVIL_TWILIGHT_DOT.toFixed(6)}, 0.0, 1.0 );
  return lamp * edge.x * edge.y * ( 1.0 - dusk * dusk * dusk ) * uGlow.w;
}
`;

export interface NightGlowInput {
  camera: THREE.PerspectiveCamera;
  sunWorld: THREE.Vector3;
  body: string;
  layerRadius: number;
  radiusKm: number;
  groundRadiusKm: number;
  aim: { latitudeDeg: number; longitudeDeg: number };
  /** Le fond affiché EST déjà la carte des nuits : elle ne s'éclaire pas elle-même. */
  alreadyNight: boolean;
}

export class NightGlow {
  private readonly _anchor = new THREE.Object3D();
  private readonly _uniforms = {
    uGlowMatrix: { value: new THREE.Matrix4() },
    uGlowMap: { value: null as THREE.Texture | null },
    uGlowWindow: { value: new THREE.Vector4(0, 1, 1, 0) },
    uGlowSun: { value: new THREE.Vector3(1, 0, 0) },
    uGlow: { value: new THREE.Vector4(0, 1, 0, 0) },
  };
  private readonly _turn = new THREE.Matrix4();
  private _shellShare = 1;
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private _window: GlowWindow | null = null;
  private _source: SurfaceTileset | null = null;
  private _loading: AbortController | null = null;
  private _retryAt = 0;
  private _placedFrame = -1;
  private _placedCamera: THREE.Camera | null = null;

  constructor() {
    this._anchor.name = 'night-glow-anchor';
  }

  get anchor(): THREE.Object3D {
    return this._anchor;
  }

  /** Force à l'écran : 0 quand rien n'est éclairé. */
  get strength(): number {
    return this._uniforms.uGlow.value.w;
  }

  /** Part que garde la coque des lumières vues de l'orbite (`shellShare`). */
  get shellShare(): number {
    return this._shellShare;
  }

  /** Le crédit de l'image, tant qu'elle éclaire quelque chose. */
  get credit(): string | null {
    return this.strength > 0 && this._source
      ? `${this._source.title} : ${this._source.credit}`
      : null;
  }

  /** `building` : la hauteur du sommet au-dessus de la rue est son axe Y, en mètres (`core/buildingMesh`). */
  install(material: THREE.Material, building = false): void {
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, this._uniforms);
      if (building)
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying float vAboveStreet;'
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvAboveStreet = max( 0.0, position.y );'
          );
      const share = building
        ? 'mix( 0.15 + 0.85 * exp( - vAboveStreet / 18.0 ), 0.08, smoothstep( 0.5, 0.9, dot( normal, uGlow.xyz ) ) )'
        : '1.0';
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${building ? 'varying float vAboveStreet;\n' : ''}${PARS_GLSL}`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
if ( uGlow.w > 0.0 )
  totalEmissiveRadiance += nightGlowAt( - vViewPosition ) * mix( diffuseColor.rgb * ${GAIN.toFixed(2)}, vec3( ${LAMP_GAIN.toFixed(2)} ), uGlowWindow.w ) * ${share};`
        );
    });
    const previousKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () =>
      `${previousKey()}-night-glow${building ? '-walls' : ''}`;
    const previousHook = material.onBeforeRender;
    material.onBeforeRender = (...args) => {
      previousHook.apply(material, args);
      this._place(args[0], args[2]);
    };
  }

  update(input: NightGlowInput): void {
    this._source = nightTilesetOf(input.body);
    if (!this._source || input.alreadyNight) return this.suspend();
    this._anchor.updateWorldMatrix(true, false);
    const toLocal = this._anchor.matrixWorld.clone().invert();
    const eye = input.camera
      .getWorldPosition(new THREE.Vector3())
      .applyMatrix4(toLocal);
    const perKm = input.layerRadius / input.radiusKm;
    const altitudeKm = eye.length() / perKm - input.groundRadiusKm;
    const tier = glowTierAt(altitudeKm);
    const sun = input.sunWorld.clone().applyMatrix4(toLocal).normalize();
    const { latitudeDeg, longitudeDeg } = input.aim;
    const up = geographicToLocalDirection(latitudeDeg, longitudeDeg);
    // Au point de la fenêtre le plus loin du Soleil, fait-il assez sombre pour qu'une lampe se voie ?
    const reach = THREE.MathUtils.degToRad(tier.heightDeg / 2);
    const lit =
      glowWeight(altitudeKm) *
      glowStrength(Math.sin(Math.asin(sun.dot(up)) - reach));
    if (
      lit > 0 &&
      glowWindowIsStale(this._window, latitudeDeg, longitudeDeg, tier)
    )
      this._load(this._source, glowWindowAt(latitudeDeg, longitudeDeg, tier));
    const window = this._window;
    const ready = lit > 0 && window !== null;
    this._shellShare = shellShare(altitudeKm, ready);
    this._uniforms.uGlow.value.w = ready ? glowWeight(altitudeKm) : 0;
    if (!ready || !window) return;
    this._up.copy(up);
    const { degToRad } = THREE.MathUtils;
    this._turn.makeRotationY(-degToRad(window.longitudeDeg));
    this._uniforms.uGlowSun.value.copy(sun).applyMatrix4(this._turn);
    this._uniforms.uGlowWindow.value.set(
      degToRad(window.latitudeDeg),
      degToRad(window.widthDeg),
      degToRad(window.heightDeg),
      lampShare(altitudeKm)
    );
  }

  private _load(source: SurfaceTileset, window: GlowWindow): void {
    if (this._loading || performance.now() < this._retryAt) return;
    const controller = new AbortController();
    this._loading = controller;
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_PX;
    canvas.height = CANVAS_PX;
    const context = canvas.getContext('2d');
    const shape = source.matrix;
    if (!context) return;
    void Promise.all(
      glowPieces(window, shape).map(async (piece) => {
        const response = await fetch(tileUrl(source.service, piece.index), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const image = await createImageBitmap(await response.blob());
        context.drawImage(
          image,
          piece.x * CANVAS_PX,
          piece.y * CANVAS_PX,
          piece.width * CANVAS_PX,
          piece.height * CANVAS_PX
        );
        image.close();
      })
    )
      .then(() => {
        if (controller.signal.aborted) return;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        this._uniforms.uGlowMap.value?.dispose();
        this._uniforms.uGlowMap.value = texture;
        this._window = window;
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        controller.abort();
        this._retryAt = performance.now() + RETRY_MS;
        Logger.warn(`[Nuit] lueur indisponible : ${String(error)}`);
      })
      .finally(() => {
        if (this._loading === controller) this._loading = null;
      });
  }

  /** Au rendu, avec la caméra et la rotation de l'image : le produit est en double précision. */
  private _place(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const { frame } = renderer.info.render;
    if (this._placedFrame === frame && this._placedCamera === camera) return;
    this._placedFrame = frame;
    this._placedCamera = camera;
    const glow = this._uniforms.uGlow.value;
    if (glow.w <= 0) return;
    const up = this._up
      .clone()
      .transformDirection(this._anchor.matrixWorld)
      .transformDirection(camera.matrixWorldInverse);
    glow.set(up.x, up.y, up.z, glow.w);
    this._uniforms.uGlowMatrix.value
      .copy(this._anchor.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld)
      .premultiply(this._turn);
  }

  suspend(): void {
    this._shellShare = 1;
    this._uniforms.uGlow.value.w = 0;
  }

  dispose(): void {
    this.suspend();
    this._loading?.abort();
    this._anchor.removeFromParent();
    this._uniforms.uGlowMap.value?.dispose();
    this._uniforms.uGlowMap.value = null;
    this._window = null;
  }
}

/** La carte des nuits d'un corps, ou `null` : aucun nom de corps ici, c'est la fiche qui le dit. */
export const nightTilesetOf = (body: string): SurfaceTileset | null =>
  SURFACE_VARIANTS.get(body)?.get('night-lights')?.[0] ?? null;
