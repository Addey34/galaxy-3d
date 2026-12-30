/**
 * LA SCÈNE DE L'ESPACE PROFOND (GAL-UNIVERSE-EXPANSION-001) : le Soleil à l'origine et les objets du ciel
 * profond dont une distance est publiée, à leurs positions réelles, dans le repère galactique, en
 * KILOPARSECS (`core/deepSpace`). Une `THREE.Scene` à part, rendue par le renderer et la boucle de
 * l'application (`AnimationSystem.setRenderOverride`), exactement comme `NeighbourhoodScene` : aucun
 * second moteur, aucun facteur de la scène solaire.
 *
 * Ce qui est MESURÉ : la direction (l, b) et la distance de chaque objet, avec son incertitude (le
 * segment radial). Ce qui est ILLUSTRATIF, et dit tel dans la vue : les points (taille écran constante,
 * jamais un rayon), les cercles d'échelle, et le cercle d'ÉTENDUE de chaque objet, la longueur que sous-tend
 * son grand axe apparent à sa distance, dessiné de face vu du Soleil. Ce n'est PAS une forme : aucune
 * morphologie tridimensionnelle n'est inventée à partir d'une image.
 *
 * Propriétaire de ses ressources GPU (géométries, matériaux) : `dispose()` les libère toutes.
 */
import * as THREE from 'three';
import {
  LEVELS,
  PC_PER_KPC,
  distanceUncertainty,
  levelCameraKpc,
  visibleAtLevel,
  type Level,
  type LevelId,
  type PlacedObject,
  type Vec3,
} from '@/core/deepSpace';
import { SPIRAL_ARMS, armBand } from '@/core/spiralArms';

export const OBJECT_POINT_PX = 11;
const SUN_POINT_PX = 13;
const CENTRE_POINT_PX = 15;
const SELECTION_PX = 28;
const CIRCLE_SEGMENTS = 96;

const pointVertex = /* glsl */ `
  uniform float pixelRatio;
  uniform float size;
  attribute vec3 color;
  varying vec3 vColor;
  void main() {
    vColor = color;
    gl_PointSize = size * pixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }
`;
const pointFragment = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length( gl_PointCoord - vec2( 0.5 ) ) * 2.0;
    float core = 1.0 - smoothstep( 0.0, 0.55, d );
    float halo = ( 1.0 - smoothstep( 0.3, 1.0, d ) ) * 0.45;
    gl_FragColor = vec4( vColor, clamp( core + halo, 0.0, 1.0 ) );
    #include <colorspace_fragment>
  }
`;
const ringFragment = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length( gl_PointCoord - vec2( 0.5 ) ) * 2.0;
    float ring = smoothstep( 0.62, 0.74, d ) * ( 1.0 - smoothstep( 0.88, 1.0, d ) );
    gl_FragColor = vec4( vColor, ring );
    #include <colorspace_fragment>
  }
`;

/** La teinte d'un type OpenNGC : indicative, elle ne dit rien de la couleur réelle de l'objet. */
const TYPE_COLOUR: Readonly<Record<string, [number, number, number]>> = {
  GCl: [1, 0.78, 0.4],
  OCl: [0.6, 0.78, 1],
  'Cl+N': [0.55, 0.85, 1],
  G: [0.85, 0.7, 1],
};
const DEFAULT_COLOUR: [number, number, number] = [0.9, 0.9, 0.9];

function pointsMaterial(
  size: number,
  fragmentShader: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 }, size: { value: size } },
    vertexShader: pointVertex,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

function circlePoints(radius: number, segments: number): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (let k = 0; k < segments; k++) {
    const a = (k / segments) * Math.PI * 2;
    points.push(
      new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)
    );
  }
  return points;
}

export class DeepSpaceScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly objects: readonly PlacedObject[];
  /** Position (kpc) du centre galactique dans la scène, ou null. */
  readonly centre: Vec3 | null;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly positions: Float32Array;
  private readonly objectGeometry = new THREE.BufferGeometry();
  private readonly objectPoints: THREE.Points;
  private readonly selectionGeometry = new THREE.BufferGeometry();
  private readonly selection: THREE.Points;
  private readonly distanceLine: THREE.Line;
  private readonly dropLine: THREE.Line;
  private readonly rings = new Map<LevelId, THREE.LineLoop[]>();
  private readonly bars: THREE.LineSegments[] = [];
  private readonly extents: Array<THREE.LineLoop | null> = [];
  /** Les bras spiraux mesurés : une bande et sa ligne par bras, au seul niveau de la Voie lactée. */
  private readonly arms = new THREE.Group();
  private readonly axis: THREE.Line | null;
  private readonly centrePoint: THREE.Points | null;
  private level: Level = LEVELS[0]!;
  private shown: boolean[] = [];
  private selected = -1;
  private framing = { width: 1, height: 1, dx: 0, dy: 0 };

  constructor(
    objects: readonly PlacedObject[],
    centre: Vec3 | null,
    aspect = 1
  ) {
    this.objects = objects;
    this.centre = centre;
    this.camera = new THREE.PerspectiveCamera(50, aspect, 1e-4, 1e5);

    // ---- les objets : un point par objet, couleur par type.
    const n = objects.length;
    this.positions = new Float32Array(n * 3);
    const colours = new Float32Array(n * 3);
    objects.forEach((o, i) => {
      this.positions.set(o.scene, i * 3);
      colours.set(TYPE_COLOUR[o.sky[3]] ?? DEFAULT_COLOUR, i * 3);
    });
    this.objectGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    );
    this.objectGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(colours, 3)
    );
    this.geometries.push(this.objectGeometry);
    this.objectPoints = new THREE.Points(
      this.objectGeometry,
      this.track(pointsMaterial(OBJECT_POINT_PX, pointFragment))
    );
    this.objectPoints.name = 'deepObjects';
    this.objectPoints.frustumCulled = false;
    this.scene.add(this.objectPoints);

    // ---- le Soleil (origine) et le centre galactique (une distance publiée, un repère).
    this.scene.add(
      this.single([0, 0, 0], [1, 0.86, 0.35], SUN_POINT_PX, 'sun')
    );
    this.centrePoint = centre
      ? this.single(centre, [1, 0.55, 0.3], CENTRE_POINT_PX, 'galacticCentre')
      : null;
    if (this.centrePoint) this.scene.add(this.centrePoint);
    this.axis = centre ? this.line([[0, 0, 0], centre], 0xc9884f, 0.55) : null;
    if (this.axis) this.scene.add(this.axis);

    // ---- les cercles d'échelle, dans le plan galactique : un jeu par niveau.
    const ringMaterial = this.track(
      new THREE.LineBasicMaterial({
        color: 0x6f90c8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    for (const level of LEVELS) {
      const loops = level.ringsPc.map((pc) => {
        const geo = new THREE.BufferGeometry().setFromPoints(
          circlePoints(pc / PC_PER_KPC, 192)
        );
        this.geometries.push(geo);
        const loop = new THREE.LineLoop(geo, ringMaterial);
        loop.frustumCulled = false;
        this.scene.add(loop);
        return loop;
      });
      this.rings.set(level.id, loops);
    }

    this.buildArms();

    // ---- par objet : l'incertitude radiale, l'étendue convertie, le trait vers le plan galactique.
    const barMaterial = this.track(
      new THREE.LineBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    const extentMaterial = this.track(
      new THREE.LineBasicMaterial({
        color: 0x9fb8e8,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    for (const o of objects) {
      const { plusPc, minusPc } = distanceUncertainty(o.distance);
      const d = o.distance.pc;
      const near = o.scene.map((c) => (c * (d - minusPc)) / d) as Vec3;
      const far = o.scene.map((c) => (c * (d + plusPc)) / d) as Vec3;
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...near),
        new THREE.Vector3(...far),
      ]);
      this.geometries.push(geo);
      const bar = new THREE.LineSegments(geo, barMaterial);
      bar.frustumCulled = false;
      bar.visible = false;
      this.scene.add(bar);
      this.bars.push(bar);

      if (o.extentPc !== null) {
        const eg = new THREE.BufferGeometry().setFromPoints(
          circlePoints(o.extentPc / 2 / PC_PER_KPC, CIRCLE_SEGMENTS).map(
            // Le cercle est posé dans le plan XY local (normale +Z) pour que `lookAt(origine)` le tourne de face vers le Soleil.
            (p) => new THREE.Vector3(p.x, p.z, 0)
          )
        );
        this.geometries.push(eg);
        const loop = new THREE.LineLoop(eg, extentMaterial);
        loop.position.set(...o.scene);
        loop.lookAt(0, 0, 0);
        loop.frustumCulled = false;
        loop.visible = false;
        this.scene.add(loop);
        this.extents.push(loop);
      } else this.extents.push(null);
    }

    // ---- la sélection : un anneau, le trait Soleil-objet, la chute vers le plan.
    this.selectionGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(3), 3)
    );
    this.selectionGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 3)
    );
    this.geometries.push(this.selectionGeometry);
    this.selection = new THREE.Points(
      this.selectionGeometry,
      this.track(pointsMaterial(SELECTION_PX, ringFragment))
    );
    this.selection.frustumCulled = false;
    this.selection.visible = false;
    this.scene.add(this.selection);
    this.distanceLine = this.line(
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      0xffffff,
      0.6
    );
    this.distanceLine.visible = false;
    this.scene.add(this.distanceLine);
    this.dropLine = this.line(
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      0x8fb0e8,
      0.55
    );
    this.dropLine.visible = false;
    this.scene.add(this.dropLine);

    for (const object of this.scene.children) {
      if (object instanceof THREE.Points)
        object.onBeforeRender = (renderer) => {
          (object.material as THREE.ShaderMaterial).uniforms[
            'pixelRatio'
          ]!.value = renderer.getPixelRatio();
        };
    }
    this.setLevel(LEVELS[0]!);
  }

  private buildArms(): void {
    this.arms.name = 'spiralArms';
    const band = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x6fa8ff,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const middle = this.track(
      new THREE.LineBasicMaterial({
        color: 0xa9ccff,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    for (const arm of SPIRAL_ARMS) {
      const { line, inner, outer } = armBand(arm);
      const ribbon = new THREE.BufferGeometry();
      ribbon.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          inner.flatMap((p, i) => [...p, ...outer[i]!]),
          3
        )
      );
      ribbon.setIndex(
        inner
          .slice(1)
          .flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 2 + k))
      );
      const path = new THREE.BufferGeometry().setFromPoints(
        line.map((p) => new THREE.Vector3(...p))
      );
      this.geometries.push(ribbon, path);
      this.arms.add(new THREE.Mesh(ribbon, band), new THREE.Line(path, middle));
    }
    for (const child of this.arms.children) child.frustumCulled = false;
    this.scene.add(this.arms);
  }

  private track<T extends THREE.Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private single(
    position: Vec3,
    colour: [number, number, number],
    size: number,
    name: string
  ): THREE.Points {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(position), 3)
    );
    geo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(colour), 3)
    );
    this.geometries.push(geo);
    const points = new THREE.Points(
      geo,
      this.track(pointsMaterial(size, pointFragment))
    );
    points.name = name;
    points.frustumCulled = false;
    return points;
  }

  private line(
    ends: readonly [Vec3, Vec3],
    color: number,
    opacity: number
  ): THREE.Line {
    const geo = new THREE.BufferGeometry().setFromPoints(
      ends.map((e) => new THREE.Vector3(...e))
    );
    this.geometries.push(geo);
    const line = new THREE.Line(
      geo,
      this.track(
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      )
    );
    line.frustumCulled = false;
    return line;
  }

  get currentLevel(): Level {
    return this.level;
  }

  /** Les objets, le centre galactique et les cercles que montre ce niveau ; rien d'autre n'est dessiné. */
  setLevel(level: Level): void {
    this.level = level;
    const attribute = this.objectGeometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    // Les couleurs suivent les positions : on compacte les deux attributs sur les objets montrés.
    const colours = this.objectGeometry.getAttribute(
      'color'
    ) as THREE.BufferAttribute;
    const full = this.fullColours();
    let count = 0;
    this.shown = this.objects.map((o) => visibleAtLevel(level, o.distance.pc));
    this.objects.forEach((_, i) => {
      if (!this.shown[i]) return;
      array.set(this.positions.subarray(i * 3, i * 3 + 3), count * 3);
      (colours.array as Float32Array).set(
        full.subarray(i * 3, i * 3 + 3),
        count * 3
      );
      count++;
    });
    attribute.needsUpdate = true;
    colours.needsUpdate = true;
    this.objectGeometry.setDrawRange(0, count);
    for (const [id, loops] of this.rings)
      for (const loop of loops) loop.visible = id === level.id;
    this.bars.forEach((bar, i) => (bar.visible = this.shown[i] ?? false));
    this.extents.forEach((loop, i) => {
      if (loop) loop.visible = this.shown[i] ?? false;
    });
    const centreShown =
      this.centre !== null &&
      visibleAtLevel(level, Math.hypot(...this.centre) * PC_PER_KPC);
    if (this.centrePoint) this.centrePoint.visible = centreShown;
    if (this.axis) this.axis.visible = centreShown;
    this.arms.visible = level.id === 'galaxy';
    if (this.selected >= 0 && !this.shown[this.selected]) this.setSelected(-1);
  }

  private colourCache: Float32Array | null = null;
  private fullColours(): Float32Array {
    if (this.colourCache) return this.colourCache;
    const out = new Float32Array(this.objects.length * 3);
    this.objects.forEach((o, i) =>
      out.set(TYPE_COLOUR[o.sky[3]] ?? DEFAULT_COLOUR, i * 3)
    );
    this.colourCache = out;
    return out;
  }

  isShown(index: number): boolean {
    return this.shown[index] ?? false;
  }

  positionOf(index: number): Vec3 {
    return [
      this.positions[index * 3]!,
      this.positions[index * 3 + 1]!,
      this.positions[index * 3 + 2]!,
    ];
  }

  /** Choisit un objet (rang), ou aucun (-1) : l'anneau, le trait vers le Soleil et la chute vers le plan. */
  setSelected(index: number): void {
    this.selected = index;
    const on = index >= 0 && (this.shown[index] ?? false);
    this.selection.visible = on;
    this.distanceLine.visible = on;
    this.dropLine.visible = on;
    if (!on) return;
    const p = this.positionOf(index);
    (
      this.selectionGeometry.getAttribute('position') as THREE.BufferAttribute
    ).set(p, 0);
    (
      this.selectionGeometry.getAttribute('position') as THREE.BufferAttribute
    ).needsUpdate = true;
    const set = (line: THREE.Line, a: Vec3, b: Vec3): void => {
      const attr = line.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      attr.set([...a, ...b], 0);
      attr.needsUpdate = true;
    };
    set(this.distanceLine, [0, 0, 0], p);
    set(this.dropLine, p, [p[0], 0, p[2]]);
  }

  get selectedIndex(): number {
    return this.selected;
  }

  /** Le recul (kpc) que ce niveau demande à la caméra. */
  cameraDistanceKpc(level: Level = this.level): number {
    return levelCameraKpc(level);
  }

  /** Les plans de découpe suivent le recul : le rapport proche/distance reste constant. */
  fitClipping(distanceKpc: number): void {
    const near = Math.max(1e-6, distanceKpc * 0.002);
    const far = distanceKpc * 120;
    if (near === this.camera.near && far === this.camera.far) return;
    this.camera.near = near;
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  /** Cadrage dans la zone libre de l'écran, par un décalage de la fenêtre de projection (comme le voisinage). */
  setFraming(width: number, height: number, dx: number, dy: number): void {
    this.framing = { width, height, dx, dy };
    this.camera.aspect = width / Math.max(1, height);
    if (dx === 0 && dy === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(width, height, -dx, -dy, width, height);
    this.camera.updateProjectionMatrix();
  }

  /** Où un point de la scène tombe à l'écran (pixels), ou null derrière la caméra ou hors du volume de vue. */
  projectVector(
    point: Vec3,
    width: number,
    height: number
  ): { x: number; y: number } | null {
    const v = new THREE.Vector3(...point).project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  }

  resize(width: number, height: number): void {
    this.setFraming(width, height, this.framing.dx, this.framing.dy);
  }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  /** Libère TOUTES les ressources GPU de la scène : géométries et matériaux. */
  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.rings.clear();
    this.bars.length = 0;
    this.extents.length = 0;
    this.scene.clear();
  }
}
