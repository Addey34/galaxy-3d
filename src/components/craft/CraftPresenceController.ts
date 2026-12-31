/**
 * LE CONTRÔLEUR DE LA PRÉSENCE D'UN ENGIN DANS LA SCÈNE (GAL-SPACECRAFT-EXPLORATION-001) : sans DOM,
 * sans traduction, sans annonceur. L'interface (`ui/craftPresence`) lui prête une VUE (le bandeau et ses
 * trois gestes) et il ne parle qu'à elle : c'est ce qui le rend testable sans navigateur.
 *
 * UNE capacité générique : un SUJET (une cible de caméra qui a un modèle au registre `craft/`) reçoit son
 * modèle en ENFANT de son ancre. Les sondes (ancres de `ui/navigableAnchors`) et l'ISS (ancre du suivi de
 * `ui/satelliteLayer`) passent par le même chemin ; un engin sans modèle n'en reçoit pas et garde son
 * repère. Rien n'est ajouté à `CELESTIAL_CONFIG`.
 *
 * Ce que la présence NE FAIT PAS : déplacer l'ancre (la position est celle d'Horizons / SGP4, jamais
 * touchée par le cadrage), ajouter une boucle ou un renderer (elle se branche sur la boucle de
 * l'application et le rendu de la scène), ni déduire une dimension réelle du fichier. Le modèle est
 * ramené à un rayon de présentation CONSTANT (`core/craftPresence`), dit « agrandi » à l'écran,
 * orientation illustrative, et se masque en un geste.
 *
 * Le cadrage de la caméra est PRÊTÉ à la cible tant que la session dure (rayon, plancher d'approche,
 * portée du zoom arrière) et RENDU à la fin, tel qu'il était : ce que la caméra lit d'une cible passe par
 * `CameraTarget`, la présence n'ajoute aucun point d'accroche dans `CameraSystem`.
 */
import * as THREE from 'three';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import { craftModelFor, type CraftModel } from '@/config/craftModels';
import {
  CRAFT_APPROACH_FLOOR_FACTOR,
  CRAFT_LOAD_RADII,
  CRAFT_INTENT_MS,
  CRAFT_ZOOM_OUT_DISTANCE,
  apparentDiameterPx,
  craftApproachRadii,
  lensShiftFor,
  markerStaysVisible,
  modelVisible,
  nextFarSince,
  presenceState,
  presentationRadiusFor,
  presentationScale,
  shouldLoadModel,
  shouldReleaseModel,
  type PresenceState,
} from '@/core/craftPresence';
import {
  computeLightAttenuation,
  type SphericalOccluder,
} from '@/core/eclipse';
import { bestViewDirection } from '@/core/craftView';
import {
  CraftRetention,
  craftBudgetFor,
  loadRadiiFor,
  type CraftBudget,
} from '@/core/craftRetention';
import Logger from '@/utils/Logger';
import {
  AbortedCraftLoad,
  disposeCraftObject,
  estimateCraftBytes,
  loadCraftModel,
  type CraftLoad,
} from './craftLoader';

/** Ce qui rend une cible capable de recevoir un modèle : l'ancre, ce que la caméra en lit, sa validité. */
export interface PresenceSubject {
  /** Le nom de la cible de caméra (nom de l'ancre). */
  key: string;
  /** L'engin au registre des modèles : id de sonde, ou `iss`. */
  modelTarget: string;
  /** Nom affiché, dans la langue courante. */
  name(): string;
  group: THREE.Group;
  target: CameraTarget;
  /**
   * Rayon de présentation PROPRE à cette cible, en kilomètres : extension prévue (une dimension documentée avec sa
   * source), absente aujourd'hui pour tous les engins, qui prennent la valeur constante commune.
   */
  presentationRadiusKm?: number;
  /** L'engin a une position valide à la date de la scène. */
  available(): boolean;
}

/** Ce que la présence demande à l'application. */
export interface PresenceHost {
  camera: THREE.PerspectiveCamera;
  /** Le nom de la cible de caméra courante. */
  targetName(): string | null;
  /** Cible la caméra (la distance d'arrivée est lue au moment de l'appel). */
  setTarget(name: string): void;
  /** Retour à la vue générale. */
  leave(): void;
  /** Le point du repère de cet engin n'est plus peint (le modèle le remplace), ou l'est de nouveau. */
  setMarkerSuppressed(key: string | null): void;
  /** Les corps de la scène : leurs ombres éteignent le modèle (éclipse). */
  bodies(): Iterable<[string, { group: THREE.Group }]>;
  /** À chaque image : la présence s'y branche. */
  onFrame(callback: () => void): void;
  /**
   * Le mode Explo est établi (échelle vraie atteinte). En Éducatif (distances comprimées, plancher de zoom 0,05 unité,
   * soit 200 000 rayons de présentation), un modèle d'un kilomètre ne peut jamais être approché : la présence est
   * SUSPENDUE, jamais déguisée.
   */
  isExplo(): boolean;
  /** Hauteur de la fenêtre en pixels (le diamètre apparent du modèle en dépend). */
  viewportHeight(): number;
  /** Recolle la caméra à l'ancre suivie, posée après le suivi de l'image : sans lui le modèle tremble. */
  resync(): void;
  /**
   * Passe à l'échelle vraie (Explo) À LA DEMANDE du visiteur (le bouton du bandeau en Éducatif) : le mode n'est jamais
   * changé en silence, seulement sur ce geste. Absent, le bandeau ne propose pas le bouton.
   */
  requestExplo?(): void;
  /**
   * La zone libre de la fenêtre (rien ne la recouvre), en pixels. Le cadrage y CENTRE l'engin par un objectif décentré
   * (`setLensShift`) et en tire la distance d'arrivée. Absent : la fenêtre entière, aucun décalage.
   */
  freeWindow?(): {
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null;
  /** Décale l'objectif de la caméra (pixels) : l'engin visé apparaît au centre de la zone libre. `(0, 0)` : l'objectif centré. */
  setLensShift?(x: number, y: number): void;
  /**
   * Tourne la caméra autour de l'engin pour le regarder depuis `direction` (de l'engin vers la caméra), à la même
   * distance, une fois le vol fini. Un choix de LISIBILITÉ (`core/craftView`) : la caméra reste libre ensuite.
   */
  setViewDirection?(direction: { x: number; y: number; z: number }): void;
  /**
   * Le budget du profil matériel (`core/craftRetention.craftBudgetFor`), lu à chaque image : seuil de chargement par
   * taille apparente et rétention des modèles quittés. Absent, le profil standard (un grand écran, un vrai GPU).
   */
  budget?(): CraftBudget;
}

/** Ce que le contrôleur dit au visiteur, et ce que celui-ci lui demande, sans savoir comment c'est dessiné. */
export interface PresenceView {
  render(info: {
    state: PresenceState;
    name: string;
    hiddenByVisitor: boolean;
    readingFill: boolean;
    /** L'hôte sait passer en Explo (le bouton du bandeau n'est proposé que si c'est vrai). */
    canRequestExplo: boolean;
  }): void;
  /** Un état qui mérite d'être DIT (annonceur) : modèle posé, échec, hors couverture. */
  announce(state: 'shown' | 'failed' | 'unavailable', name: string): void;
  /** Le bandeau est retiré (fin de session). */
  clear(): void;
  onToggleModel(callback: () => void): void;
  onToggleFill(callback: () => void): void;
  /** « Approcher » (ou « Réessayer » après un échec) : le geste de la voie rapide, proposé dans le bandeau. */
  onApproach(callback: () => void): void;
  /** « Passer en Exploration » : le visiteur demande l'échelle vraie, sans quoi le modèle ne se voit pas. */
  onExplo(callback: () => void): void;
  onLeave(callback: () => void): void;
  dispose(): void;
}

export interface CraftPresence {
  registerSubject(subject: PresenceSubject): void;
  unregisterSubject(key: string): void;
  /** Le sujet a-t-il un modèle ? */
  hasModel(key: string): boolean;
  /** Commande « Approcher » : vole jusqu'à quelques rayons de présentation et charge le modèle. */
  approach(key: string): void;
  /** L'état de la session de ce sujet, `idle` s'il n'est pas la cible. */
  state(key: string): PresenceState;
  /** Le nom du sujet dont le point de repère est retiré, sinon `null`. */
  readonly markerSuppressed: string | null;
  /** Un instantané de la session pour les mesures (`?debug-perf`), `null` sans session. */
  debug(): PresenceDebug | null;
  dispose(): void;
}

/** Ce que les bancs de mesure lisent de la session (jamais utilisé par l'interface). */
export interface PresenceDebug {
  key: string;
  /** La cible dont le MODÈLE est chargé pour cette session : jamais celle d'un autre sujet (identité du modèle). */
  modelTarget: string;
  state: PresenceState;
  /** Distance caméra-engin en unités de scène, et en rayons de présentation. */
  distance: number;
  radii: number;
  loaded: boolean;
  loading: boolean;
  /** Les modèles QUITTÉS que la rétention garde pour un retour rapide, et leur estimation d'octets. */
  retained: { ids: string[]; estimatedBytes: number };
  /** La distance de chargement courante, en rayons de présentation (taille apparente, fenêtre, champ, profil). */
  loadRadii: number;
  modelShown: boolean;
  markerSuppressed: boolean;
  intentActive: boolean;
  farForMs: number | null;
  /** Où l'engin est tombé à l'écran à la dernière image dessinée (pixels) : sa gigue dit si la caméra le suit exactement. */
  screen: { x: number; y: number };
  /**
   * La TAILLE PROJETÉE du modèle posé (boîte englobante de ce qui est dessiné, en pixels CSS) et sa part de la fenêtre :
   * la mesure qui dit si l'engin se LIT, au lieu d'une assertion sur le DOM. `null` sans modèle posé.
   */
  projected: {
    widthPx: number;
    heightPx: number;
    fractionOfHeight: number;
    fractionOfWidth: number;
    /** Tout ce qui est dessiné tient dans la fenêtre. */
    inView: boolean;
  } | null;
}

const LIGHT_EVERY_N_FRAMES = 6;
/** Éclairage de lecture : une fraction de la couleur de base en émission. Non physique, nommé tel quel. */
const READING_FILL = 0.14;

interface Session {
  subject: PresenceSubject;
  /** `null` : l'engin n'a pas de modèle fiable, la session existe pour le DIRE (repère seul). */
  model: CraftModel | null;
  load: CraftLoad | null;
  object: THREE.Object3D | null;
  holder: THREE.Group | null;
  failed: boolean;
  /** Jusqu'à quand une commande « Approcher » charge le fichier à n'importe quelle distance (ms, horloge du contrôleur). */
  intentUntil: number;
  /** Depuis quand la caméra est au-delà de la distance de libération (`null` : elle n'y est pas). */
  farSince: number | null;
  /** Le modèle chargé est dessiné (caché quand la caméra est loin, avec hystérésis). */
  modelShown: boolean;
  /** L'annonce « modèle posé » n'est faite qu'une fois par session : un va-et-vient ne la répète pas. */
  announcedShown: boolean;
  hiddenByVisitor: boolean;
  markerVisible: boolean;
  state: PresenceState;
  /** Ce que la cible déclarait avant la session, rendu à la fin. */
  saved: {
    radius: unknown;
    cameraDistance: CameraTarget['cameraDistance'];
    getArrivalDistance: CameraTarget['getArrivalDistance'];
    getFrameRadius: CameraTarget['getFrameRadius'];
    getClearanceRadius: CameraTarget['getClearanceRadius'];
    getApproachFloorFactor: CameraTarget['getApproachFloorFactor'];
    getMaxDistance: CameraTarget['getMaxDistance'];
  };
  framed: boolean;
  /** Le visiteur a demandé l'échelle vraie depuis le bandeau : l'approche part dès qu'elle est établie. */
  approachOnExplo: boolean;
  /** La zone libre a été remesurée avec le bandeau visible (une fois par session). */
  lensSettled: boolean;
}

interface MaterialBase {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  emissiveMap: THREE.Texture | null;
}

function assign<K extends keyof CameraTarget>(
  target: CameraTarget,
  key: K,
  value: CameraTarget[K]
): void {
  if (value === undefined) delete target[key];
  else target[key] = value;
}

/**
 * La boîte, en pixels, de ce que le modèle dessine (mesure, jamais utilisée par l'interface) : chaque sommet est
 * projeté par la caméra, un sur `stride` pour borner le coût d'un modèle de plusieurs dizaines de milliers de
 * triangles. Les sommets derrière la caméra sont ignorés.
 */
function projectedBounds(
  holder: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): PresenceDebug['projected'] {
  holder.updateWorldMatrix(true, true);
  camera.updateMatrixWorld();
  const point = new THREE.Vector3();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  holder.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !o.visible) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    const stride = Math.max(1, Math.floor(position.count / 6000));
    for (let i = 0; i < position.count; i += stride) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      point.project(camera);
      if (!(point.z > -1 && point.z < 1)) continue;
      const x = ((point.x + 1) / 2) * width;
      const y = ((1 - point.y) / 2) * height;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  });
  if (!(maxX >= minX)) return null;
  return {
    widthPx: maxX - minX,
    heightPx: maxY - minY,
    fractionOfHeight: (maxY - minY) / height,
    fractionOfWidth: (maxX - minX) / width,
    inView: minX >= 0 && minY >= 0 && maxX <= width && maxY <= height,
  };
}

/** Le lecteur de fichier est injectable : les tests lui donnent une promesse qu'ils tiennent. */
export type CraftModelLoader = (url: string) => CraftLoad;

export function createPresenceController(
  host: PresenceHost,
  view: PresenceView,
  load: CraftModelLoader = loadCraftModel,
  clock: () => number = () => performance.now()
): CraftPresence {
  const subjects = new Map<string, PresenceSubject>();
  let session: Session | null = null;
  let readingFill = false;
  let suppressed: string | null = null;
  let frames = 0;
  const bases = new WeakMap<THREE.Material, MaterialBase>();
  const sunPos = new THREE.Vector3();
  const craftPos = new THREE.Vector3();
  const cameraPos = new THREE.Vector3();
  let lastDistance = 0;
  let lastLoadRadii = CRAFT_LOAD_RADII;
  const standardBudget = craftBudgetFor({ mobile: false, software: false });
  const budgetNow = (): CraftBudget => host.budget?.() ?? standardBudget;
  // Les modèles QUITTÉS (changement de cible) restent un temps borné : un retour rapide ne retélécharge ni ne
  // redécode. Ils ne sont JAMAIS dans la scène (le holder en est retiré) : aucun modèle résiduel visible.
  const retention = new CraftRetention<THREE.Object3D>(standardBudget);
  const freeAll = (objects: THREE.Object3D[]): void => {
    for (const object of objects) disposeCraftObject(object);
  };
  const occluders: SphericalOccluder[] = [];
  const slots: SphericalOccluder[] = [];

  const eachMaterial = (fn: (m: THREE.MeshStandardMaterial) => void): void => {
    session?.object?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of list)
        if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial)
          fn(m as THREE.MeshStandardMaterial);
    });
  };
  const baseOf = (m: THREE.MeshStandardMaterial): MaterialBase => {
    let base = bases.get(m);
    if (!base) {
      base = {
        color: m.color.clone(),
        emissive: m.emissive.clone(),
        emissiveIntensity: m.emissiveIntensity,
        emissiveMap: m.emissiveMap,
      };
      bases.set(m, base);
    }
    return base;
  };
  /** Éclairage de lecture : émission d'une fraction de la couleur de base. Désactivé, la lumière du Soleil seule. */
  const applyReadingFill = (): void => {
    eachMaterial((m) => {
      const base = baseOf(m);
      const emissiveMap = readingFill ? m.map : base.emissiveMap;
      const changed = m.emissiveMap !== emissiveMap;
      if (readingFill) {
        // Avec une texture, l'émission est cette texture (blanc x carte) ; SANS texture (feuilles d'or, aplats), la
        // couleur de base : un blanc uniforme grisait l'or de New Horizons et d'ExoMars (mesuré par l'agent B).
        if (m.map) m.emissive.set(0xffffff);
        else m.emissive.copy(base.color);
        m.emissiveIntensity = READING_FILL;
      } else {
        m.emissive.copy(base.emissive);
        m.emissiveIntensity = base.emissiveIntensity;
      }
      m.emissiveMap = emissiveMap;
      if (changed) m.needsUpdate = true;
    });
  };
  /** La direction du Soleil vue de l'engin (`craftPos` à jour) : sa position réelle, sinon l'origine de la scène. */
  const towardSun = (): THREE.Vector3 => {
    const toward = new THREE.Vector3().copy(craftPos).negate();
    for (const [name, body] of host.bodies())
      if (name === 'sun') {
        body.group.getWorldPosition(sunPos);
        toward.subVectors(sunPos, craftPos);
      }
    return toward.normalize();
  };

  /** Tourne vers le Soleil la face que l'engin lui présente toujours (`CraftModel.sunFacing`) ; les autres restent posés. */
  const faceSun = (s: Session): void => {
    const axis = s.model?.sunFacing?.axis;
    if (!s.holder || !axis) return;
    s.subject.group.getWorldPosition(craftPos);
    const toward = towardSun();
    if (!(toward.lengthSq() > 0)) return;
    toward.applyQuaternion(
      s.subject.group.getWorldQuaternion(new THREE.Quaternion()).invert()
    );
    s.holder.quaternion.setFromUnitVectors(
      new THREE.Vector3(...axis).normalize(),
      toward
    );
  };

  /** Ombre des corps sur l'engin : la même fonction que celle des planètes, un scalaire sur sa couleur. */
  const applyEclipse = (s: Session): void => {
    if (!s.holder) return;
    s.subject.group.getWorldPosition(craftPos);
    let sunRadius = 0;
    occluders.length = 0;
    let i = 0;
    for (const [name, body] of host.bodies()) {
      const radius = (body.group.userData['radius'] as number | undefined) ?? 0;
      if (name === 'sun') {
        sunRadius = radius;
        body.group.getWorldPosition(sunPos);
        continue;
      }
      if (!(radius > 0) || !body.group.visible) continue;
      let slot = slots[i];
      if (!slot) {
        slot = { position: new THREE.Vector3(), radius: 0 };
        slots[i] = slot;
      }
      body.group.getWorldPosition(slot.position);
      slot.radius = radius;
      occluders.push(slot);
      i++;
    }
    if (!(sunRadius > 0)) return;
    const attenuation = computeLightAttenuation(
      craftPos,
      sunPos,
      sunRadius,
      occluders
    );
    eachMaterial((m) => {
      m.color.copy(baseOf(m).color).multiplyScalar(attenuation);
    });
  };

  const radiusOf = (subject: PresenceSubject): number =>
    presentationRadiusFor(subject.presentationRadiusKm);

  /**
   * Choisit, d'après la géométrie posée, l'angle qui montre la silhouette la plus large du côté éclairé
   * (`core/craftView`) et demande à la caméra de s'y placer. Orientation illustrative, jamais une attitude.
   */
  const chooseView = (s: Session): void => {
    const holder = s.holder;
    if (!holder || !host.setViewDirection) return;
    holder.updateWorldMatrix(true, true);
    s.subject.group.getWorldPosition(craftPos);
    const points: number[] = [];
    const p = new THREE.Vector3();
    holder.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position');
      if (!position) return;
      const stride = Math.max(1, Math.floor(position.count / 1500));
      for (let i = 0; i < position.count; i += stride) {
        p.fromBufferAttribute(position, i)
          .applyMatrix4(mesh.matrixWorld)
          .sub(craftPos);
        points.push(p.x, p.y, p.z);
      }
    });
    // La face éclairée regarde vers le Soleil.
    const toward = towardSun();
    host.camera.getWorldPosition(cameraPos);
    const arrival = new THREE.Vector3()
      .subVectors(cameraPos, craftPos)
      .normalize();
    const best = bestViewDirection(
      points,
      [toward.x, toward.y, toward.z],
      [arrival.x, arrival.y, arrival.z]
    );
    host.setViewDirection({ x: best[0], y: best[1], z: best[2] });
  };

  const attach = (s: Session, object: THREE.Object3D): void => {
    if (!s.model) return;
    const box = new THREE.Box3().setFromObject(object);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const holder = new THREE.Group();
    holder.name = `craft-presence:${s.model.id}`;
    // Recentré sur sa boîte, ramené au rayon de présentation (CONSTANT : jamais fonction de la distance).
    object.position.sub(sphere.center);
    holder.add(object);
    holder.scale.setScalar(
      presentationScale(sphere.radius, radiusOf(s.subject))
    );
    s.subject.group.add(holder);
    s.object = object;
    s.holder = holder;
    faceSun(s);
    if (readingFill) applyReadingFill();
    // L'angle d'observation LISIBLE : seulement quand le visiteur vient d'aller voir l'engin (commande d'approche).
    if (host.setViewDirection && s.intentUntil > clock()) chooseView(s);
    // Un modèle repris de la rétention porte l'atténuation de son ancien emplacement : on la refait sans attendre.
    applyEclipse(s);
  };

  /**
   * Retire le modèle de la scène. `keep` : la session se termine sur un changement de cible, le modèle est RANGÉ
   * (rétention bornée) au lieu d'être libéré. Sinon (masqué par le visiteur, hors couverture, trop loin depuis
   * trop longtemps) il est libéré tout de suite : ce sont des décisions de ne plus le montrer, pas un va-et-vient.
   */
  const detach = (s: Session, keep = false): void => {
    if (s.holder) {
      s.subject.group.remove(s.holder);
      // L'objet sort de son porteur avant d'être rangé : un modèle retenu n'a plus de parent.
      if (keep && s.object) s.holder.remove(s.object);
      s.holder = null;
    }
    if (s.object) {
      if (keep && !s.failed && s.model) {
        const object = s.object;
        // Recentrage défait : le prochain attach le refait (il mesure la boîte de l'objet tel qu'il est rangé).
        object.position.set(0, 0, 0);
        freeAll(
          retention.park(
            s.model.id,
            object,
            estimateCraftBytes(object),
            clock()
          )
        );
      } else disposeCraftObject(s.object);
      s.object = null;
    }
  };

  // ---- le cadrage prêté à la cible
  const frameTarget = (s: Session, on: boolean): void => {
    if (s.framed === on) return;
    const target = s.subject.target;
    const radius = radiusOf(s.subject);
    if (on) {
      s.subject.group.userData['radius'] = radius;
      target.getFrameRadius = () => radius;
      target.getClearanceRadius = () => radius;
      target.getApproachFloorFactor = () => CRAFT_APPROACH_FLOOR_FACTOR;
      target.getMaxDistance = () => CRAFT_ZOOM_OUT_DISTANCE;
    } else {
      s.subject.group.userData['radius'] = s.saved.radius;
      assign(target, 'getFrameRadius', s.saved.getFrameRadius);
      assign(target, 'getClearanceRadius', s.saved.getClearanceRadius);
      assign(target, 'getApproachFloorFactor', s.saved.getApproachFloorFactor);
      assign(target, 'getMaxDistance', s.saved.getMaxDistance);
    }
    s.framed = on;
  };

  // ---- l'objectif décentré : l'engin au centre de la zone que rien ne recouvre
  let lensActive = false;
  const clearLens = (): void => {
    if (!lensActive) return;
    lensActive = false;
    host.setLensShift?.(0, 0);
  };
  const applyLens = (s: Session): void => {
    const free = host.freeWindow?.();
    if (!free || !host.setLensShift || !s.model) return;
    const height = host.viewportHeight();
    const shift = lensShiftFor(free, height * host.camera.aspect, height);
    host.setLensShift(shift.x, shift.y);
    lensActive = true;
  };

  const setSuppressed = (key: string | null): void => {
    if (suppressed === key) return;
    suppressed = key;
    host.setMarkerSuppressed(key);
  };

  // ---- la session
  const begin = (subject: PresenceSubject): void => {
    // Sans modèle la session existe quand même : le bandeau dit que seul le repère est dessiné.
    const model = craftModelFor(subject.modelTarget);
    const target = subject.target;
    session = {
      subject,
      model,
      load: null,
      object: null,
      holder: null,
      failed: false,
      intentUntil: Number.NEGATIVE_INFINITY,
      farSince: null,
      modelShown: false,
      announcedShown: false,
      hiddenByVisitor: false,
      markerVisible: true,
      state: 'idle',
      saved: {
        radius: subject.group.userData['radius'],
        cameraDistance: target.cameraDistance,
        getArrivalDistance: target.getArrivalDistance,
        getFrameRadius: target.getFrameRadius,
        getClearanceRadius: target.getClearanceRadius,
        getApproachFloorFactor: target.getApproachFloorFactor,
        getMaxDistance: target.getMaxDistance,
      },
      framed: false,
      approachOnExplo: false,
      lensSettled: false,
    };
  };

  const end = (): void => {
    const s = session;
    if (!s) return;
    session = null;
    s.load?.abort();
    s.load = null;
    // Fin de session = changement de cible : le modèle est rangé pour un retour rapide, pas libéré.
    detach(s, true);
    // Le cadrage d'avant, tel quel.
    clearLens();
    frameTarget(s, false);
    s.subject.target.cameraDistance = s.saved.cameraDistance;
    setSuppressed(null);
    view.clear();
  };

  const startLoad = (s: Session): void => {
    const model = s.model;
    if (!model) return;
    // Un modèle déjà décodé (rétention) se repose sans réseau ni décodage : la meilleure représentation disponible.
    const kept = retention.take(model.id);
    if (kept) {
      attach(s, kept);
      return;
    }
    const current = load(model.url);
    s.load = current;
    void current.promise.then(
      (object) => {
        if (session !== s || s.load !== current) {
          // Une autre cible, ou une annulation : le fichier arrivé trop tard est libéré, jamais posé.
          disposeCraftObject(object);
          return;
        }
        s.load = null;
        attach(s, object);
      },
      (error: unknown) => {
        if (error instanceof AbortedCraftLoad) return;
        if (session !== s || s.load !== current) return;
        s.load = null;
        s.failed = true;
        Logger.warn(`[craftPresence] modèle ${model.id} indisponible`, error);
      }
    );
  };

  const renderView = (s: Session): void =>
    view.render({
      state: s.state,
      name: s.subject.name(),
      hiddenByVisitor: s.hiddenByVisitor,
      readingFill,
      canRequestExplo: host.requestExplo !== undefined,
    });

  /**
   * La commande d'approche, UNE seule : la fiche, les visites, le bandeau et la sélection directe passent par elle.
   * Un échec précédent est oublié (c'est ce qui rend « Réessayer » possible : il fallait changer de cible avant).
   */
  const runApproach = (subject: PresenceSubject): void => {
    if (!craftModelFor(subject.modelTarget)) return;
    // Éducatif : rien à approcher à cette échelle (le bandeau le dit), la commande ne fait rien.
    if (!host.isExplo()) return;
    if (!session || session.subject !== subject) {
      if (session) end();
      begin(subject);
    }
    const s = session!;
    s.intentUntil = clock() + CRAFT_INTENT_MS;
    s.hiddenByVisitor = false;
    s.failed = false;
    s.approachOnExplo = false;
    s.lensSettled = false;
    frameTarget(s, true);
    // La distance d'arrivée cadre la sphère du modèle dans le champ le plus étroit (champ de vision et format de
    // la fenêtre) : un cadrage de présentation, jamais une taille réelle. Prêtée le temps de l'appel, puis rendue.
    const free = host.freeWindow?.();
    const height = host.viewportHeight();
    const arrival =
      radiusOf(subject) *
      craftApproachRadii(
        host.camera.fov,
        free ? (free.right - free.left) / height : host.camera.aspect,
        free ? (free.bottom - free.top) / height : 1
      );
    applyLens(s);
    s.subject.target.cameraDistance = { educ: arrival, explo: arrival };
    // Un engin en orbite a sa propre distance d'arrivée, d'où l'on voit sa planète : l'approche passe avant elle.
    assign(s.subject.target, 'getArrivalDistance', undefined);
    host.setTarget(subject.key);
    s.subject.target.cameraDistance = s.saved.cameraDistance;
    assign(s.subject.target, 'getArrivalDistance', s.saved.getArrivalDistance);
  };

  const tick = (): void => {
    const targeted = host.targetName();
    const wanted = targeted ? subjects.get(targeted) : undefined;
    // Le modèle que la cible annoncée reprendra de la rétention est protégé AVANT qu'on range celui qu'on quitte.
    retention.protect(
      wanted ? (craftModelFor(wanted.modelTarget)?.id ?? null) : null
    );
    if (session && session.subject !== wanted) end();
    if (!session && wanted) begin(wanted);
    const s = session;
    if (!s) {
      setSuppressed(null);
      // Sans session, les modèles rangés expirent quand même : rien ne reste au-delà de la durée de rétention.
      if (retention.size > 0) freeAll(retention.sweep(clock()));
      return;
    }
    frames++;
    // L'ancre vient d'être posée pour cette image : la caméra la rejoint avant toute mesure et tout dessin.
    host.resync();
    s.subject.group.getWorldPosition(craftPos);
    host.camera.getWorldPosition(cameraPos);
    const distance = cameraPos.distanceTo(craftPos);
    lastDistance = distance;
    const available = s.subject.available();
    const now = clock();
    const radius = radiusOf(s.subject);
    const explo = host.isExplo();
    // Le visiteur a demandé l'échelle vraie depuis le bandeau : la caméra part vers l'engin dès qu'elle est établie.
    if (s.approachOnExplo && explo) {
      runApproach(s.subject);
      return;
    }
    const hasModel = s.model !== null;
    const intentActive = explo && s.intentUntil > now;
    // La distance de chargement suit la TAILLE APPARENTE : fenêtre, champ de vision et profil matériel.
    const budget = budgetNow();
    freeAll(retention.setBudget(budget, now));
    const loadRadii = loadRadiiFor(
      budget.minLoadPx,
      host.camera.fov,
      host.viewportHeight(),
      CRAFT_LOAD_RADII
    );
    lastLoadRadii = loadRadii;
    const wantLoad =
      hasModel &&
      explo &&
      shouldLoadModel(distance, intentActive, radius, loadRadii);
    s.farSince = nextFarSince(s.farSince, distance, now, radius, loadRadii);

    // Une position périmée n'est jamais montrée : hors couverture le modèle part, tout de suite.
    if (!available) {
      s.load?.abort();
      s.load = null;
      detach(s);
    } else if (shouldReleaseModel(s.farSince, now, intentActive)) {
      // Loin depuis assez longtemps : le fichier (et un chargement en route) sont rendus, il se rechargera au retour.
      s.load?.abort();
      s.load = null;
      detach(s);
      s.modelShown = false;
    } else if (
      wantLoad &&
      !s.failed &&
      !s.hiddenByVisitor &&
      !s.object &&
      !s.load
    ) {
      startLoad(s);
    }

    // Chargé mais loin : caché (moins d'un pixel), et le bandeau se tait. Hystérésis dans `modelVisible`.
    s.modelShown =
      explo &&
      s.holder !== null &&
      modelVisible(s.modelShown, distance, radius, loadRadii);
    if (s.holder) s.holder.visible = s.modelShown;
    const next = presenceState({
      targeted: true,
      available,
      wantLoad,
      loaded: s.object !== null && (s.modelShown || intentActive),
      failed: s.failed,
      hiddenByVisitor: s.hiddenByVisitor,
      hasModel,
      explo,
    });
    if (next !== s.state) {
      s.state = next;
      renderView(s);
      if (next === 'shown' && !s.announcedShown) {
        s.announcedShown = true;
        view.announce(next, s.subject.name());
      } else if (next === 'failed' || next === 'unavailable')
        view.announce(next, s.subject.name());
    }
    // Le cadrage de présence tient tant que le modèle peut se montrer ; sinon le repère reprend le sien.
    const framed =
      hasModel && explo && next !== 'failed' && next !== 'unavailable';
    frameTarget(s, framed);
    if (!framed) clearLens();
    // Le bandeau est maintenant visible : la zone libre est remesurée une fois, l'engin se recentre dans ce qui reste.
    else if (next === 'shown' && !s.lensSettled) {
      s.lensSettled = true;
      applyLens(s);
    }
    if (s.holder && frames % LIGHT_EVERY_N_FRAMES === 0) {
      faceSun(s);
      applyEclipse(s);
    }

    // Repère ↔ modèle : le point se retire quand le modèle le remplace (hystérésis), jamais les deux, jamais aucun.
    s.markerVisible = markerStaysVisible(
      s.markerVisible,
      s.holder !== null && s.modelShown,
      apparentDiameterPx(
        radius,
        distance,
        host.camera.fov,
        host.viewportHeight()
      )
    );
    setSuppressed(s.markerVisible ? null : s.subject.key);
  };

  view.onToggleModel(() => {
    const s = session;
    if (!s) return;
    s.hiddenByVisitor = !s.hiddenByVisitor;
    if (s.hiddenByVisitor) detach(s);
    // L'état suit au prochain tick ; la vue montre tout de suite le bouton qui défait le geste.
    renderView(s);
  });
  view.onToggleFill(() => {
    readingFill = !readingFill;
    applyReadingFill();
    if (session) renderView(session);
  });
  view.onApproach(() => {
    if (session) runApproach(session.subject);
  });
  view.onExplo(() => {
    const s = session;
    if (!s || !host.requestExplo) return;
    // Le geste du visiteur : l'approche partira d'elle-même quand l'échelle vraie sera établie.
    s.approachOnExplo = true;
    host.requestExplo();
  });
  view.onLeave(() => host.leave());

  host.onFrame(tick);

  return {
    registerSubject(subject) {
      subjects.set(subject.key, subject);
    },
    unregisterSubject(key) {
      if (session?.subject.key === key) end();
      subjects.delete(key);
    },
    hasModel: (key) => {
      const subject = subjects.get(key);
      return !!subject && craftModelFor(subject.modelTarget) !== null;
    },
    approach(key) {
      const subject = subjects.get(key);
      if (!subject) return;
      runApproach(subject);
    },
    state: (key) => (session?.subject.key === key ? session.state : 'idle'),
    get markerSuppressed() {
      return suppressed;
    },
    debug() {
      const s = session;
      if (!s) return null;
      const radius = radiusOf(s.subject);
      const now = clock();
      const ndc = craftPos.clone().project(host.camera);
      const height = host.viewportHeight();
      const width = height * host.camera.aspect;
      return {
        projected: s.holder
          ? projectedBounds(s.holder, host.camera, width, height)
          : null,
        screen: {
          x: ((ndc.x + 1) / 2) * height * host.camera.aspect,
          y: ((1 - ndc.y) / 2) * height,
        },
        key: s.subject.key,
        modelTarget: s.subject.modelTarget,
        state: s.state,
        distance: lastDistance,
        radii: lastDistance / radius,
        loaded: s.object !== null,
        loading: s.load !== null,
        retained: {
          ids: retention.ids(),
          estimatedBytes: retention.bytes,
        },
        loadRadii: lastLoadRadii,
        budget: budgetNow(),
        modelShown: s.modelShown,
        markerSuppressed: suppressed !== null,
        intentActive: s.intentUntil > now,
        farForMs: s.farSince === null ? null : now - s.farSince,
      };
    },
    dispose() {
      end();
      freeAll(retention.clear());
      subjects.clear();
      view.dispose();
    },
  };
}
