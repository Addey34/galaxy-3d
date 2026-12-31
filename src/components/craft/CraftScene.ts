/**
 * LA SCÈNE D'INSPECTION D'UN ENGIN (GAL-OBJECT-IMMERSION-001) : un modèle 3D, une caméra, une lumière.
 *
 * Elle n'a ni renderer ni boucle à elle : `ui/craftInspector` pose son rendu dans `AnimationSystem`
 * (`setRenderOverride`), comme la vue du voisinage solaire. Elle possède seulement ce qu'elle crée
 * (géométries, matériaux, textures, décodeur) et le libère dans `dispose()`.
 *
 * ÉCHELLE DE PRÉSENTATION : le modèle est recentré et ramené à une sphère englobante de rayon 1,
 * quelle que soit l'unité de son fichier (le Voyager mesure 0,3 unité, l'ISS 45). Cette échelle est
 * PROPRE à l'inspection. La scène astronomique pose aussi le modèle (`ui/craftPresence`), à un autre
 * rayon de présentation, constant et dit à l'écran ; aucune des deux tailles n'est la taille réelle.
 *
 * Le fichier de la NASA est compressé en Draco. Le décodeur est la version JavaScript de three
 * (`public/assets/draco/<empreinte>/draco_decoder.js`), pas la version WebAssembly : la politique de sécurité du
 * site (`script-src 'self'`) ne déclare pas `wasm-unsafe-eval`, et seule la variante JavaScript est
 * DÉMONTRÉE sous cette politique (`e2e/built-craftInspector.spec.ts`, avec témoin sans politique).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  fitDistance,
  fitDistanceToPoints,
  FULL_WINDOW,
  HOME_DIRECTION,
  lensShift,
  type FreeWindow,
} from '@/core/craftFit';
import {
  countCraftGeometry,
  disposeCraftObject,
  craftOmitted,
  loadCraftModel,
  restorePhysicalMaterials,
  type CraftLoad,
  type CraftOmitted,
} from './craftLoader';
import { craftSphere } from './craftFrame';

export const CRAFT_FOV_DEG = 38;
const HIGHLIGHT = new THREE.Color(0x3b82f6);

interface Highlighted {
  mesh: THREE.Mesh;
  original: THREE.Material | THREE.Material[];
  clones: THREE.Material[];
}

/** Les sommets de tous les maillages sous `root`, dans le repère de la scène (matrices monde appliquées), à plat. */
/** Les sommets qui tiennent dans le cadre : le bout d'une antenne de 35 mètres ne règle pas la distance de vue. */
function collectPoints(root: THREE.Object3D, radius: number): Float32Array {
  root.updateMatrixWorld(true);
  const chunks: Float32Array[] = [];
  let total = 0;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    const out = new Float32Array(position.count * 3);
    let n = 0;
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      if (v.length() > radius * 1.001) continue;
      out[n] = v.x;
      out[n + 1] = v.y;
      out[n + 2] = v.z;
      n += 3;
    }
    chunks.push(out.subarray(0, n));
    total += n;
  });
  const all = new Float32Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return all;
}

export class CraftScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** Rayon de la sphère englobante APRÈS normalisation : toujours 1 une fois chargé. */
  readonly radius = 1;
  private model: THREE.Object3D | null = null;
  private environment: THREE.WebGLRenderTarget | null = null;
  private highlighted: Highlighted[] = [];
  private pending: CraftLoad | null = null;
  /** Sommets du modèle dans le repère normalisé (x, y, z à plat), pour le cadrage serré ; `null` avant le modèle. */
  private points: Float32Array | null = null;
  private fitCache: { aspect: number; distance: number } | null = null;
  /** La part de l'écran que rien ne recouvre : l'engin y est centré et cadré (le volet d'informations en couvre une). */
  private free: FreeWindow = FULL_WINDOW;
  private disposed = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(
      CRAFT_FOV_DEG,
      Math.max(aspect, 0.05),
      0.01,
      100
    );
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 4, 5);
    this.scene.add(sun, new THREE.AmbientLight(0x8899bb, 0.35));
  }

  /**
   * Distance de cadrage pour l'allure courante de la caméra : la plus petite à laquelle TOUS les sommets tiennent dans le
   * champ depuis la vue de départ (`fitDistanceToPoints`), ou, avant le modèle, la sphère englobante. Mise en cache par allure.
   */
  homeDistance(): number {
    const aspect = this.camera.aspect;
    if (!this.points) return fitDistance(this.radius, CRAFT_FOV_DEG, aspect);
    if (this.fitCache?.aspect !== aspect)
      this.fitCache = {
        aspect,
        distance: fitDistanceToPoints(
          this.points,
          HOME_DIRECTION,
          CRAFT_FOV_DEG,
          aspect,
          this.radius,
          this.free
        ),
      };
    return this.fitCache.distance;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = Math.max(aspect, 0.05);
    this.applyLens();
  }

  /** Pose la fenêtre libre (`core/craftFit.freeWindow`) : l'engin y est centré et `homeDistance` la prend pour champ. */
  setFreeWindow(free: FreeWindow): void {
    this.free = free;
    this.fitCache = null;
    this.applyLens();
  }

  /** Décale le centre de l'image vers celui de la fenêtre libre (objectif décentré), sans toucher au champ ni à la cible. */
  private applyLens(): void {
    const shift = lensShift(this.free);
    if (shift.x === 0 && shift.y === 0) this.camera.clearViewOffset();
    else {
      // Seuls les rapports comptent : une image virtuelle de 1000 de large, de la hauteur de l'allure courante.
      const width = 1000;
      const height = width / this.camera.aspect;
      this.camera.setViewOffset(
        width,
        height,
        -shift.x * width,
        -shift.y * height,
        width,
        height
      );
    }
    this.camera.updateProjectionMatrix();
  }

  /** Charge le modèle ; rejette si le fichier est illisible ou vide (l'appelant le dit, rien n'est inventé). */
  async load(url: string, renderer: THREE.WebGLRenderer): Promise<void> {
    // Le chargement lui-même (décodeur Draco JavaScript, textures `blob:`) est le service partagé avec la
    // présence dans la scène astronomique (`craftLoader`).
    const load = loadCraftModel(url);
    this.pending = load;
    let object: THREE.Object3D;
    try {
      object = await load.promise;
    } finally {
      if (this.pending === load) this.pending = null;
    }
    if (this.disposed) {
      disposeCraftObject(object);
      return;
    }
    // Le chargeur a plafonné la `metalness` pour la lumière du Soleil seule : ici il y a un environnement, le fichier fait foi.
    restorePhysicalMaterials(object);
    this.useModel(object);
    // Les matériaux PBR de la NASA sont presque noirs sans environnement : une pièce de studio neutre.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this.environment = target;
    this.scene.environment = target.texture;
  }

  /** Adopte un modèle chargé : recentré sur son cadre (`craftFrame`), ramené à une sphère de rayon 1. Rejette un modèle sans maillage. */
  useModel(object: THREE.Object3D): void {
    let meshes = 0;
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    if (meshes === 0) throw new Error('glTF sans maillage');
    const sphere = craftSphere(object);
    const holder = new THREE.Group();
    object.position.sub(sphere.center);
    holder.add(object);
    holder.scale.setScalar(this.radius / Math.max(sphere.radius, 1e-9));
    this.scene.add(holder);
    this.model = holder;
    this.points = collectPoints(holder, this.radius);
    this.fitCache = null;
  }

  /** Nombre de triangles réellement présents dans la scène (garde contre un fichier substitué). */
  triangleCount(): number {
    return this.model ? countCraftGeometry(this.model).triangles : 0;
  }

  /** Ce que le chargement a écarté du fichier (`CraftPresentation`), ou `null` : la scène ne montre que le reste. */
  omitted(): CraftOmitted | null {
    const root = this.model?.children[0];
    return root ? craftOmitted(root) : null;
  }

  /** Les noms de noeuds présents dans le fichier (pour vérifier que les pièces déclarées existent). */
  nodeNames(): Set<string> {
    const names = new Set<string>();
    this.model?.traverse((o) => {
      if (o.name) names.add(o.name);
    });
    return names;
  }

  /** Éclaire une pièce (ses noeuds et leurs descendants) ; `null` éteint tout. */
  highlight(nodes: readonly string[] | null): void {
    this.clearHighlight();
    if (!nodes || !this.model) return;
    for (const name of nodes) {
      const node = this.model.getObjectByName(name);
      node?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const original = mesh.material;
        const clones = (Array.isArray(original) ? original : [original]).map(
          (m) => {
            const clone = m.clone() as THREE.MeshStandardMaterial;
            if ('emissive' in clone) {
              clone.emissive = HIGHLIGHT.clone();
              clone.emissiveIntensity = 0.9;
            }
            return clone;
          }
        );
        mesh.material = Array.isArray(original) ? clones : clones[0]!;
        this.highlighted.push({ mesh, original, clones });
      });
    }
  }

  private clearHighlight(): void {
    for (const { mesh, original, clones } of this.highlighted) {
      mesh.material = original;
      for (const c of clones) c.dispose();
    }
    this.highlighted = [];
  }

  /** Libère tout ce que la scène a créé (GPU compris) ; sûre à appeler deux fois. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearHighlight();
    if (this.model) {
      this.scene.remove(this.model);
      disposeCraftObject(this.model);
      this.model = null;
    }
    this.points = null;
    this.fitCache = null;
    this.environment?.dispose();
    this.environment = null;
    this.scene.environment = null;
    this.pending?.abort();
    this.pending = null;
  }
}
