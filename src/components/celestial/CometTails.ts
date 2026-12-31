/**
 * LES QUEUES ET LA CHEVELURE D'UNE COMÈTE (lot 30, 2026-12-31), dessinées en points à leur taille vraie autour du noyau.
 *
 * CE QUI EST CALCULÉ : la place de chaque point (`core/cometTails.ts`), donc la forme, la courbure et la direction des deux queues.
 * CE QUI EST ESTIMÉ : leur longueur et le diamètre de la chevelure.
 * CE QUI EST UN CHOIX DE DESSIN : l'éclat, les teintes (poussière ivoire, gaz bleu, chevelure verdâtre) et les rayons de la queue de gaz.
 *
 * AUCUNE TAILLE PLANCHER : un point plus petit qu'un pixel pâlit d'autant. De près il s'efface, parce qu'une queue est si ténue qu'on la
 * traverse sans la voir.
 */
import * as THREE from 'three';
import { scaleToScene } from '@/core/overlayScale';
import {
  comaDiameterAu,
  dustSpeedKmS,
  dustTailPoints,
  gasTailPoints,
  tailEmerges,
  tailLengthAu,
  type CometState,
  type TailPoints,
} from '@/core/cometTails';

const DUST_POINTS = 6500;
const GAS_POINTS = 1400;

const VERTEX = `
  attribute float size;
  attribute float weight;
  uniform float pixels;
  uniform float haze;
  varying float vAlpha;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    float away = -view.z;
    float px = size * pixels * projectionMatrix[1][1] / max(away, 1e-12);
    float drawn = clamp(px, 1.0, 256.0);
    float small = min(px, 1.0);
    vAlpha = weight * small * small * smoothstep(0.6, 3.0, length(view.xyz) / size);
    vAlpha *= smoothstep(0.1, 1.0, length(modelViewMatrix[3].xyz) / haze);
    gl_PointSize = drawn;
    gl_Position = vAlpha > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const FRAGMENT = `
  uniform vec3 color;
  uniform float gain;
  uniform float sharp;
  uniform float linear;
  varying float vAlpha;
  void main() {
    float r = 2.0 * length(gl_PointCoord - 0.5);
    if (r > 1.0) discard;
    float soft = (1.0 - r * r) * (1.0 - r * r);
    float core = min(0.06 / max(r, 0.004), 6.0) * (1.0 - r);
    vec3 tint = mix(color, pow(color, vec3(2.2)) * 0.6, linear);
    gl_FragColor = vec4(tint * gain * vAlpha * mix(soft, core, sharp), 1.0);
  }
`;

type Cloud = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

function cloud(
  name: string,
  count: number,
  color: THREE.Color,
  gain: number,
  sharp = 0
): Cloud {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  );
  for (const attribute of ['size', 'weight'])
    geometry.setAttribute(
      attribute,
      new THREE.BufferAttribute(new Float32Array(count), 1)
    );
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      color: { value: color },
      gain: { value: gain },
      sharp: { value: sharp },
      pixels: { value: 1 },
      haze: { value: 1 },
      linear: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = name;
  points.frustumCulled = false;
  points.renderOrder = 5;
  // Une queue ne se choisit pas du doigt : elle prendrait le clic de tout ce qu'elle couvre.
  points.raycast = () => {};
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    material.uniforms['pixels']!.value =
      renderer.getDrawingBufferSize(size).y / 2;
    // Un ordinateur additionne dans un tampon linéaire, un téléphone droit à l'écran : la teinte et l'éclat suivent, pour une même image.
    material.uniforms['linear']!.value = renderer.getRenderTarget() ? 1 : 0;
    material.uniformsNeedUpdate = true;
  };
  return points;
}

export class CometTails {
  readonly group = new THREE.Group();
  /** Ce que la caméra doit embrasser, en unités de la scène : la queue, ou la chevelure si rien n'en sort. */
  reach = 0;
  /** Du noyau vers le bout de la queue, dans la scène. */
  readonly axis = new THREE.Vector3();
  /** Perpendiculaire au plan de l'orbite : d'où les deux queues s'écartent le plus. */
  readonly pole = new THREE.Vector3();
  private readonly _dust = cloud(
    'comet_dust_tail',
    DUST_POINTS,
    new THREE.Color(1, 0.91, 0.76),
    0.011
  );
  private readonly _gas = cloud(
    'comet_gas_tail',
    GAS_POINTS,
    new THREE.Color(0.3, 0.58, 1),
    0.08
  );
  private readonly _coma = cloud(
    'comet_coma',
    1,
    new THREE.Color(0.62, 1, 0.78),
    0.9,
    1
  );
  private readonly _nucleus = new THREE.Vector3();
  private readonly _point = new THREE.Vector3();

  constructor() {
    this.group.name = 'comet_tails';
    this.group.add(this._dust, this._gas, this._coma);
  }

  /** Redessine pour cet état. `morph` : 0 en Éducatif, 1 en Exploration. */
  update(
    state: CometState,
    { h, k, gas: hasGas = true }: { h: number; k: number; gas?: boolean },
    morph: number
  ): void {
    const r = state.position.length();
    const length = tailLengthAu(h, k, r);
    const coma = comaDiameterAu(h, k, r);
    const emerges = tailEmerges(h, k, r);
    this._dust.visible = emerges;
    this._gas.visible = emerges && hasGas;
    const { x, y, z } = state.position;
    scaleToScene(this._nucleus, x, y, z, morph);
    const local = this._nucleus.length() / r;
    this._write(
      this._dust,
      dustTailPoints(state, length, DUST_POINTS, dustSpeedKmS(h, k, r)),
      state.position,
      local,
      morph
    );
    const gas = gasTailPoints(state, length, coma, GAS_POINTS);
    this._write(this._gas, gas, state.position, local, morph);
    this._write(
      this._coma,
      {
        offsets: new Float32Array(3),
        sizes: new Float32Array([coma]),
        weights: new Float32Array([1]),
        count: 1,
      },
      state.position,
      local,
      morph
    );
    // Dans la chevelure, la brume s'efface : elle est bien trop ténue pour cacher le noyau ou les étoiles.
    for (const { material } of [this._dust, this._gas, this._coma])
      material.uniforms['haze']!.value = coma * local;
    this.pole.crossVectors(state.position, state.velocity).normalize();
    this.axis.copy(state.position).normalize();
    this._point
      .copy(this.axis)
      .multiplyScalar(emerges ? length : coma)
      .add(state.position);
    scaleToScene(
      this._point,
      this._point.x,
      this._point.y,
      this._point.z,
      morph
    );
    this.reach = this._point.sub(this._nucleus).length();
  }

  private _write(
    target: Cloud,
    points: TailPoints,
    comet: THREE.Vector3,
    local: number,
    morph: number
  ): void {
    const { position, size, weight } = target.geometry.attributes as Record<
      'position' | 'size' | 'weight',
      THREE.BufferAttribute
    >;
    // Le poids moyen vaut un : l'éclat ne dépend ni du nombre de points ni de la longueur.
    let total = 0;
    for (let i = 0; i < points.count; i++) total += points.weights[i]!;
    const share = total > 0 ? points.count / total : 0;
    for (let i = 0; i < points.count; i++) {
      const o = i * 3;
      scaleToScene(
        this._point,
        comet.x + points.offsets[o]!,
        comet.y + points.offsets[o + 1]!,
        comet.z + points.offsets[o + 2]!,
        morph
      ).sub(this._nucleus);
      this._point.toArray(position.array, o);
      size.array[i] = points.sizes[i]! * local;
      weight.array[i] = points.weights[i]! * share;
    }
    target.geometry.setDrawRange(0, points.count);
    position.needsUpdate = size.needsUpdate = weight.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const points of [this._dust, this._gas, this._coma]) {
      points.geometry.dispose();
      points.material.dispose();
    }
  }
}
