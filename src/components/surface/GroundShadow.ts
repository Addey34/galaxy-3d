/**
 * LA CARTE D'OMBRES DU SOL (lot 7, 2026-12-30) : la géométrie déjà posée (carreaux à relief, bâtiments) vue du Soleil, en profondeur.
 *
 * Elle se dessine dans une scène À PART, dans le repère qui tourne avec le corps : des doublures partagent la géométrie des maillages
 * affichés, sans toucher à la scène principale. Three.js a ses propres ombres, mais la lampe du Soleil est ponctuelle et à l'origine :
 * ses ombres demanderaient six vues par image, à une finesse sans rapport avec celle d'une rue.
 *
 * Le calcul (cadrage, part du ciel, péremption) est dans `core/groundShadow`. Chargé avec le moteur de surface, jamais au démarrage.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import {
  altitudeWeight,
  frameIsStale,
  GROUND_SHADOW_GLSL,
  GROUND_SHADOW_PARS_GLSL,
  halfExtentKm,
  shadowCentre,
  shadowStrength,
  skyDiffuseOf,
  type ShadowFrame,
  type Vec3,
} from '@/core/groundShadow';

/** Les plus hauts reliefs (km) qui peuvent projeter une ombre dans la carte depuis l'extérieur de son carré. */
const TALLEST_KM = 9;
/** Sans mouvement ni nouvelle géométrie, la carte se redessine quand même à cette cadence : un carreau peut avoir reçu son relief. */
const REFRESH_MS = 2000;
/** Entre deux dessins au plus vite : une descente change les carreaux à chaque image. */
const MIN_INTERVAL_MS = 120;

const BIAS = new THREE.Matrix4().set(
  0.5, 0, 0, 0.5,
  0, 0.5, 0, 0.5,
  0, 0, 0.5, 0.5,
  0, 0, 0, 1
); // prettier-ignore

export interface GroundShadowInput {
  camera: THREE.PerspectiveCamera;
  /** Position du Soleil dans le monde. */
  sunWorld: THREE.Vector3;
  /** Rayon LOCAL des couches du corps (`layerRadius`) et rayon de référence en km : leur rapport est l'échelle. */
  layerRadius: number;
  radiusKm: number;
  /** Rayon du sol mesuré sous la visée, en km. */
  groundRadiusKm: number;
  /** Le monde : il dit la lumière du ciel (`core/groundShadow.skyDiffuseOf`). */
  body: string;
  /** Ce qui porte une ombre, en repère local du corps ou sous un groupe qui s'y ramène. */
  casters: Iterable<THREE.Mesh>;
  /** Un sol de remplacement est posé (calotte polaire) : sinus de sa distance au pôle, positif au nord. Les autres porteurs s'y arrêtent. */
  cut?: number | null;
  /** Change quand la géométrie change (carreaux posés, bâtiments). */
  version: string;
}

export class GroundShadow {
  private readonly _anchor = new THREE.Object3D();
  private readonly _scene = new THREE.Scene();
  private readonly _light = new THREE.OrthographicCamera();
  private readonly _depth = new THREE.MeshBasicMaterial({
    colorWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 4,
  });
  /** Sinus de la distance au pôle du trou, dans le repère du corps ; signe : le pôle ; 0 : aucun trou. */
  private readonly _cut = { value: 0 };
  private readonly _depthCut = cutMaterial(this._depth, this._cut);
  private _target: THREE.WebGLRenderTarget | null = null;
  private readonly _uniforms = {
    uGroundShadowMatrix: { value: new THREE.Matrix4() },
    uGroundShadowMap: { value: null as THREE.Texture | null },
    uGroundShadow: { value: new THREE.Vector4(0, 0, 1, 0) },
    uGroundCentre: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGroundSun: { value: new THREE.Vector3(0, 0, 1) },
  };
  private _drawn: (ShadowFrame & { version: string; atMs: number }) | null =
    null;
  /** Du repère local du corps à la carte, `[0, 1]` en x, y et profondeur. */
  private readonly _localToMap = new THREE.Matrix4();
  private readonly _toLocal = new THREE.Matrix4();
  private readonly _proxies: THREE.Mesh[] = [];
  /** Direction du Soleil dans le repère du corps. */
  private readonly _sun = new THREE.Vector3(0, 0, 1);
  private readonly _point = new THREE.Vector3();
  private _placedFrame = -1;
  private _placedCamera: THREE.Camera | null = null;

  constructor(private readonly _size: number) {
    this._anchor.name = 'ground-shadow-anchor';
    this._scene.matrixWorldAutoUpdate = false;
  }

  /** Attaché au groupe qui tourne avec le corps : c'est son repère que la carte partage. */
  get anchor(): THREE.Object3D {
    return this._anchor;
  }

  /** Force courante des ombres : 0 quand il n'y en a pas. */
  get strength(): number {
    return this._uniforms.uGroundShadow.value.x;
  }

  /** Coupe le Soleil direct de ce matériau là où la carte dit l'ombre. Une seule variante de programme : sans carte, la force est nulle. */
  install(material: THREE.Material): void {
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, this._uniforms);
      // Les carreaux ont le terminateur adouci de leur corps (`terminatorLight`), les bâtiments non.
      const sun = shader.fragmentShader.includes('uTerminatorWrap')
        ? '\n#define GROUND_SUN( c ) terminatorLight( c, uTerminatorWrap )\n'
        : '';
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>' + sun + GROUND_SHADOW_PARS_GLSL
        )
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>' + GROUND_SHADOW_GLSL
        );
    });
    const previousKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${previousKey()}-ground-shadow`;
    const previousHook = material.onBeforeRender;
    // Au moment du RENDU, quand la caméra et la rotation du corps sont celles de l'image : plus tôt, l'ombre glisserait d'une image.
    material.onBeforeRender = (...args) => {
      previousHook.apply(material, args);
      this._place(args[0], args[2]);
    };
  }

  /** Une fois par image, avant le rendu : redessine la carte si elle ne vaut plus. */
  update(renderer: THREE.WebGLRenderer, input: GroundShadowInput): void {
    const skyDiffuse = skyDiffuseOf(input.body);
    if (skyDiffuse === null) {
      this.suspend();
      return;
    }
    const params = this._uniforms.uGroundShadow.value;
    const perKm = input.layerRadius / input.radiusKm;
    this._anchor.updateWorldMatrix(true, false);
    this._toLocal.copy(this._anchor.matrixWorld).invert();
    const eye = input.camera
      .getWorldPosition(new THREE.Vector3())
      .applyMatrix4(this._toLocal);
    const ground = input.groundRadiusKm * perKm;
    const altitudeKm = (eye.length() - ground) / perKm;
    const sun = input.sunWorld.clone().applyMatrix4(this._toLocal).normalize();
    const forward = input.camera
      .getWorldDirection(new THREE.Vector3())
      .transformDirection(this._toLocal);
    const half = halfExtentKm(altitudeKm) * perKm;
    const centre = shadowCentre(
      eye.toArray() as Vec3,
      forward.toArray() as Vec3,
      ground,
      half * 0.6
    );
    const sunSin = sun.dot(new THREE.Vector3(...centre).normalize());
    const weight = altitudeWeight(altitudeKm);
    // La lumière du ciel, elle, vaut aussi en réalité virtuelle : elle ne demande aucune carte.
    this._uniforms.uGroundCentre.value.w = weight;
    params.y = skyDiffuse;
    this._sun.copy(sun);
    const strength = renderer.xr.isPresenting
      ? 0
      : weight * shadowStrength(sunSin);
    if (strength <= 0) {
      params.x = 0;
      return;
    }
    const frame: ShadowFrame = {
      centre,
      sun: sun.toArray() as Vec3,
      halfExtent: half,
    };
    this._cut.value = input.cut ?? 0;
    const now = performance.now();
    const age = this._drawn ? now - this._drawn.atMs : Infinity;
    if (
      frameIsStale(this._drawn, frame) ||
      (this._drawn!.version !== input.version && age > MIN_INTERVAL_MS) ||
      age > REFRESH_MS
    ) {
      this._draw(renderer, frame, perKm, input.casters);
      this._drawn = { ...frame, version: input.version, atMs: now };
    }
    params.x = strength;
  }

  private _draw(
    renderer: THREE.WebGLRenderer,
    frame: ShadowFrame,
    perKm: number,
    casters: Iterable<THREE.Mesh>
  ): void {
    this._target ??= this._createTarget();
    let count = 0;
    for (const source of casters) {
      if (!source.visible) continue;
      const proxy = (this._proxies[count] ??= this._createProxy());
      proxy.geometry = source.geometry;
      proxy.material =
        this._cut.value !== 0 && !source.userData['polarCap']
          ? this._depthCut
          : this._depth;
      // Du maillage au repère du corps : la chaîne des parents jusqu'au groupe qui porte l'ancre.
      source.updateMatrix();
      proxy.matrixWorld.copy(source.matrix);
      for (
        let parent = source.parent;
        parent && parent !== this._anchor.parent;
        parent = parent.parent
      )
        proxy.matrixWorld.premultiply(parent.matrix);
      proxy.visible = true;
      count += 1;
    }
    for (let i = count; i < this._proxies.length; i += 1) {
      this._proxies[i]!.visible = false;
      this._proxies[i]!.geometry = EMPTY;
    }

    const light = this._light;
    const centre = new THREE.Vector3(...frame.centre);
    const sun = new THREE.Vector3(...frame.sun);
    // Assez loin pour prendre une montagne hors du carré dont l'ombre y entre, le Soleil étant au plus bas utile.
    const reach =
      2 * frame.halfExtent +
      Math.min(TALLEST_KM * 30 * perKm, frame.halfExtent * 40);
    light.up.copy(Math.abs(sun.y) > 0.95 ? AXIS_X : AXIS_Y);
    light.position.copy(centre).addScaledVector(sun, reach);
    light.lookAt(centre);
    light.left = light.bottom = -frame.halfExtent;
    light.right = light.top = frame.halfExtent;
    light.near = 0;
    light.far = reach + 3 * frame.halfExtent;
    light.updateProjectionMatrix();
    light.updateMatrixWorld(true);
    this._localToMap
      .copy(BIAS)
      .multiply(light.projectionMatrix)
      .multiply(light.matrixWorldInverse);
    const params = this._uniforms.uGroundShadow.value;
    params.z = this._size;
    params.w = (2 * frame.halfExtent) / this._size / (light.far - light.near);

    const before = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(this._target);
    renderer.render(this._scene, light);
    renderer.setRenderTarget(before);
    renderer.autoClear = autoClear;
    this._uniforms.uGroundShadowMap.value = this._target.depthTexture;
  }

  /** Du repère de la caméra (`vViewPosition`) à la carte : tout le produit en double précision, le shader ne voit que de petits nombres. */
  private _place(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    // Une fois par passe et par caméra : des centaines de carreaux partagent ces uniformes.
    const { frame } = renderer.info.render;
    if (this._placedFrame === frame && this._placedCamera === camera) return;
    this._placedFrame = frame;
    this._placedCamera = camera;
    const { uGroundShadow, uGroundCentre, uGroundSun, uGroundShadowMatrix } =
      this._uniforms;
    if (uGroundCentre.value.w <= 0) return;
    const centre = this._point
      .setFromMatrixPosition(this._anchor.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse);
    uGroundCentre.value.set(
      centre.x,
      centre.y,
      centre.z,
      uGroundCentre.value.w
    );
    uGroundSun.value
      .copy(this._sun)
      .transformDirection(this._anchor.matrixWorld)
      .transformDirection(camera.matrixWorldInverse);
    if (uGroundShadow.value.x <= 0) return;
    uGroundShadowMatrix.value
      .copy(this._anchor.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld)
      .premultiply(this._localToMap);
  }

  private _createProxy(): THREE.Mesh {
    const mesh = new THREE.Mesh(EMPTY, this._depth);
    mesh.matrixAutoUpdate = false;
    this._scene.add(mesh);
    return mesh;
  }

  private _createTarget(): THREE.WebGLRenderTarget {
    const target = new THREE.WebGLRenderTarget(this._size, this._size, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });
    target.depthTexture = new THREE.DepthTexture(
      this._size,
      this._size,
      THREE.UnsignedIntType
    );
    return target;
  }

  /** La caméra est remontée : plus d'ombre, mais la carte reste pour la prochaine descente. */
  suspend(): void {
    this._uniforms.uGroundShadow.value.x = 0;
    this._uniforms.uGroundCentre.value.w = 0;
    this._drawn = null;
  }

  dispose(): void {
    this.suspend();
    this._anchor.removeFromParent();
    this._target?.depthTexture?.dispose();
    this._target?.dispose();
    this._target = null;
    this._depth.dispose();
    this._depthCut.dispose();
  }
}

/** Le même dessin en profondeur, sans ce qui tombe dans le trou : les carreaux du globe, sous une calotte, y porteraient une ombre qui n'existe pas. */
function cutMaterial(
  source: THREE.MeshBasicMaterial,
  cut: { value: number }
): THREE.MeshBasicMaterial {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uCut'] = cut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBody = ( modelMatrix * vec4( position, 1.0 ) ).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBody;\nuniform float uCut;'
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif ( vBody.y * uCut > 0.0 && length( normalize( vBody ).xz ) < abs( uCut ) ) discard;'
      );
  };
  material.customProgramCacheKey = () => 'ground-shadow-cut';
  return material;
}

const EMPTY = new THREE.BufferGeometry();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
