/**
 * LA COUTURE D'UNE CALOTTE POLAIRE (lot 10). Le sol du globe cesse de se dessiner à l'intérieur d'un cercle autour du pôle, une fois la calotte
 * prête ; la calotte, elle, déborde de ce cercle et s'y efface en quelques kilomètres. Les deux se recouvrent donc sur un anneau : aucun trou,
 * quelle que soit la différence entre leurs deux reliefs, et aucun trait entre leurs deux images.
 *
 * Le cercle se lit au FRAGMENT, dans le repère de la caméra : la position y est petite, donc précise au mètre près du sol.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';

const PARS = /* glsl */ `
uniform vec3 uPoleCentre;
uniform vec3 uPoleAxis;
uniform vec4 uPoleRing;
uniform sampler2D uPoleTone;
uniform vec2 uPoleToneScale;
uniform vec4 uPoleTile;
float polarSine() {
  vec3 d = normalize( - vViewPosition - uPoleCentre );
  return dot( d, uPoleAxis ) > 0.0 ? length( cross( d, uPoleAxis ) ) : 2.0;
}
`;

export class PolarSeam {
  /** `uPoleRing` : sinus de la distance au pôle où le globe s'arrête, puis où la calotte finit ; 1 quand elle est prête ; où l'accord de tons commence. */
  private readonly _uniforms = {
    uPoleCentre: { value: new THREE.Vector3() },
    uPoleAxis: { value: new THREE.Vector3(0, 1, 0) },
    uPoleRing: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPoleTone: { value: null as THREE.DataTexture | null },
    /** Octaves pleine échelle, et le ton du reste de l'image, déjà dans la couleur du matériau. */
    uPoleToneScale: { value: new THREE.Vector2(0, 0) },
  };
  private _anchor: THREE.Object3D | null = null;
  private _south = true;
  private _frame = -1;
  private _camera: THREE.Camera | null = null;

  /** `anchor` tourne avec le corps ; son axe Y est l'axe des pôles. */
  place(
    anchor: THREE.Object3D,
    south: boolean,
    ring: [number, number, number]
  ): void {
    this._anchor = anchor;
    this._south = south;
    this._uniforms.uPoleRing.value.set(
      ring[0],
      ring[1],
      this._uniforms.uPoleRing.value.z,
      ring[2]
    );
  }

  /** L'accord de tons, une fois par calotte ; `gain` est celui que le matériau porte déjà. */
  setTone(
    tone: { size: number; stepsPerOctave: number; gains: Uint8Array },
    gain: number
  ): void {
    const texture = new THREE.DataTexture(
      new Uint8Array(tone.gains),
      tone.size,
      tone.size,
      THREE.RedFormat
    );
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    this._uniforms.uPoleTone.value?.dispose();
    this._uniforms.uPoleTone.value = texture;
    this._uniforms.uPoleToneScale.value.set(
      255 / tone.stepsPerOctave,
      128 / tone.stepsPerOctave + Math.log2(gain)
    );
  }

  dispose(): void {
    this._uniforms.uPoleTone.value?.dispose();
    this._uniforms.uPoleTone.value = null;
  }

  set open(ready: boolean) {
    this._uniforms.uPoleRing.value.z = ready ? 1 : 0;
  }

  get open(): boolean {
    return this._uniforms.uPoleRing.value.z > 0;
  }

  /** `tile` : la place du carreau de calotte dans la carte des tons (origine en bas à gauche, puis côté), pour lire celle-ci par ses UV. */
  install(material: THREE.Material, tile?: THREE.Vector4): void {
    const side = tile ? 'cap' : 'globe';
    const rule =
      side === 'globe'
        ? 'if ( uPoleRing.z > 0.5 && polarSine() < uPoleRing.x ) discard;'
        : `
  float poleSine = polarSine();
  vec2 toneAt = uPoleTile.xy + vMapUv * uPoleTile.zw;
  float octaves = texture2D( uPoleTone, vec2( toneAt.x, 1.0 - toneAt.y ) ).r * uPoleToneScale.x - uPoleToneScale.y;
  diffuseColor.rgb *= exp2( octaves * smoothstep( uPoleRing.w, uPoleRing.x, poleSine ) );
  diffuseColor.a *= 1.0 - smoothstep( uPoleRing.x, uPoleRing.y, poleSine );`;
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(
        shader.uniforms,
        this._uniforms,
        tile ? { uPoleTile: { value: tile } } : {}
      );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>' + PARS)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + rule);
    });
    const previousKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${previousKey()}-polar-${side}`;
    const previousHook = material.onBeforeRender;
    material.onBeforeRender = (...args) => {
      previousHook.apply(material, args);
      this._update(args[0], args[2]);
    };
  }

  /** Au moment du rendu, une fois par passe : la caméra et la rotation du corps sont celles de l'image. */
  private _update(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const { frame } = renderer.info.render;
    if (!this._anchor || (this._frame === frame && this._camera === camera))
      return;
    this._frame = frame;
    this._camera = camera;
    this._uniforms.uPoleCentre.value
      .setFromMatrixPosition(this._anchor.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse);
    this._uniforms.uPoleAxis.value
      .set(0, this._south ? -1 : 1, 0)
      .transformDirection(this._anchor.matrixWorld)
      .transformDirection(camera.matrixWorldInverse);
  }
}
