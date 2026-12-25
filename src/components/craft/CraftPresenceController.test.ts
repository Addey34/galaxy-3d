import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import { craftModelFor } from '@/config/craftModels';
import {
  CRAFT_APPROACH_FLOOR_FACTOR,
  CRAFT_APPROACH_RADII,
  CRAFT_INTENT_MS,
  CRAFT_LOAD_RADII,
  CRAFT_PRESENTATION_RADIUS,
  CRAFT_RELEASE_RADII,
  CRAFT_RETAIN_MS,
  craftApproachRadii,
  presentationRadiusFor,
} from '@/core/craftPresence';
import { craftBudgetFor, type CraftBudget } from '@/core/craftRetention';
import {
  createPresenceController,
  type CraftPresence,
  type PresenceHost,
  type PresenceSubject,
  type PresenceView,
} from './CraftPresenceController';
import { AbortedCraftLoad, type CraftLoad } from './craftLoader';

/**
 * LA PRÉSENCE D'UN ENGIN : SESSION, ANNULATION, COUVERTURE, CADRAGE (GAL-SPACECRAFT-EXPLORATION-001).
 * Sans navigateur : l'hôte, la vue et le lecteur de fichier sont des doublures, le modèle est une boîte.
 */
function makeModel(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshStandardMaterial()
    )
  );
  return g;
}

interface Pending {
  load: CraftLoad;
  resolve(object: THREE.Object3D): void;
  reject(error: unknown): void;
  aborted: boolean;
  url: string;
}

function setup() {
  let budget: CraftBudget = craftBudgetFor({ mobile: false, software: false });
  const group = new THREE.Group();
  group.userData['radius'] = 0.5;
  const original = { educ: 8, explo: 8 };
  const target: CameraTarget = { group, cameraDistance: original };
  let available = true;
  const subject: PresenceSubject = {
    key: 'juno',
    modelTarget: 'juno',
    name: () => 'Juno',
    group,
    target,
    available: () => available,
  };
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  let targetName: string | null = 'juno';
  const frameCallbacks: (() => void)[] = [];
  const setTarget = vi.fn((name: string) => {
    targetName = name;
    // `setTarget` lit la distance d'arrivée : on la relève à CET instant.
    seenDistance.push(target.cameraDistance);
  });
  const seenDistance: CameraTarget['cameraDistance'][] = [];
  const suppressedCalls: (string | null)[] = [];
  const resync = vi.fn();
  let explo = true;
  const requestExplo = vi.fn();
  const setLensShift = vi.fn();
  const setViewDirection = vi.fn();
  let freeWindowRect:
    { left: number; top: number; right: number; bottom: number } | undefined;
  const host: PresenceHost = {
    camera,
    targetName: () => targetName,
    setTarget,
    leave: vi.fn(),
    setMarkerSuppressed: (key) => suppressedCalls.push(key),
    bodies: () => [],
    onFrame: (cb) => frameCallbacks.push(cb),
    viewportHeight: () => 900,
    isExplo: () => explo,
    resync,
    requestExplo,
    setLensShift,
    setViewDirection,
    freeWindow: () => freeWindowRect ?? null,
    budget: () => budget,
  };
  const rendered: Parameters<PresenceView['render']>[0][] = [];
  const announced: string[] = [];
  let toggleModel = (): void => undefined;
  let toggleFill = (): void => undefined;
  let approachGesture = (): void => undefined;
  let exploGesture = (): void => undefined;
  const view: PresenceView = {
    render: (i) => rendered.push(i),
    announce: (s) => announced.push(s),
    clear: vi.fn(),
    onToggleModel: (cb) => (toggleModel = cb),
    onToggleFill: (cb) => (toggleFill = cb),
    onApproach: (cb) => (approachGesture = cb),
    onExplo: (cb) => (exploGesture = cb),
    onLeave: () => undefined,
    dispose: vi.fn(),
  };
  const pendings: Pending[] = [];
  const loader = (url: string): CraftLoad => {
    let resolve!: (o: THREE.Object3D) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<THREE.Object3D>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const p: Pending = {
      load: {
        promise,
        abort: () => {
          p.aborted = true;
          reject(new AbortedCraftLoad());
        },
      },
      resolve,
      reject,
      aborted: false,
      url,
    };
    pendings.push(p);
    return p.load;
  };
  let nowMs = 0;
  const presence: CraftPresence = createPresenceController(
    host,
    view,
    loader,
    () => nowMs
  );
  presence.registerSubject(subject);
  const tick = (): void => frameCallbacks.forEach((cb) => cb());
  const place = (distance: number): void => {
    camera.position.set(distance, 0, 0);
    camera.updateMatrixWorld();
  };
  const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
  return {
    group,
    target,
    original,
    subject,
    presence,
    host,
    view,
    rendered,
    announced,
    pendings,
    suppressedCalls,
    seenDistance,
    resync,
    setAvailable: (v: boolean) => (available = v),
    setTargetName: (n: string | null) => (targetName = n),
    tick,
    place,
    flush,
    toggleModel: () => toggleModel(),
    toggleFill: () => toggleFill(),
    approachGesture: () => approachGesture(),
    exploGesture: () => exploGesture(),
    requestExplo,
    setLensShift,
    setViewDirection,
    setFreeWindow: (r: typeof freeWindowRect) => (freeWindowRect = r),
    advance: (ms: number) => (nowMs += ms),
    setExplo: (v: boolean) => (explo = v),
    setBudget: (b: CraftBudget) => (budget = b),
    /** Un second sujet (autre modèle) pour les changements de cible : même ancre, autre fichier. */
    addSubject: (key: string, modelTarget: string): PresenceSubject => {
      const other: PresenceSubject = {
        key,
        modelTarget,
        name: () => key,
        group: new THREE.Group(),
        target: {
          group: new THREE.Group(),
          cameraDistance: { educ: 8, explo: 8 },
        },
        available: () => available,
      };
      other.group.userData['radius'] = 0.5;
      presence.registerSubject(other);
      return other;
    },
  };
}

const NEAR = CRAFT_PRESENTATION_RADIUS * 4;
const FAR = CRAFT_PRESENTATION_RADIUS * 1e6;

describe('présence : un bouclier reste tourné vers le Soleil', () => {
  /** L'axe publié du modèle, tel que la scène le montre, contre la direction du Soleil (origine de la scène). */
  const alignment = (key: string, group: THREE.Object3D): number => {
    const axis = new THREE.Vector3(...craftModelFor(key)!.sunFacing!.axis);
    const holder = group.children[0]!;
    holder.updateWorldMatrix(true, false);
    const shown = axis.applyQuaternion(
      holder.getWorldQuaternion(new THREE.Quaternion())
    );
    const sunward = group
      .getWorldPosition(new THREE.Vector3())
      .negate()
      .normalize();
    return shown.dot(sunward);
  };

  it('Webb, MESSENGER et Parker : à la pose, dans une ancre tournée, et encore après avoir avancé sur l orbite', async () => {
    for (const key of ['jwst', 'messenger', 'parker-solar-probe']) {
      const s = setup();
      const probe = s.addSubject(key, key);
      probe.group.position.set(3, 1, -2);
      probe.group.rotation.set(0.4, 1.1, -0.7);
      s.setTargetName(key);
      s.host.camera.position.set(3 + NEAR, 1, -2);
      s.tick();
      s.pendings[0]!.resolve(makeModel());
      await s.flush();
      expect(alignment(key, probe.group), key).toBeCloseTo(1, 6);
      probe.group.position.set(-1, 0.5, 4);
      s.host.camera.position.set(-1 + NEAR, 0.5, 4);
      expect(alignment(key, probe.group), key).toBeLessThan(0.9);
      for (let i = 0; i < 60; i += 1) s.tick();
      expect(alignment(key, probe.group), key).toBeCloseTo(1, 6);
    }
  });

  it('un engin sans cette règle garde l orientation de son fichier', async () => {
    const s = setup();
    expect(craftModelFor('juno')!.sunFacing).toBeUndefined();
    s.group.position.set(3, 1, -2);
    s.host.camera.position.set(3 + NEAR, 1, -2);
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.group.children[0]!.quaternion.toArray()).toEqual([0, 0, 0, 1]);
  });
});

describe('présence : chargement à la demande', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('loin, rien ne se charge ni ne se pose, mais le zoom peut descendre jusqu au modèle', () => {
    s.place(FAR);
    s.tick();
    expect(s.pendings).toHaveLength(0);
    expect(s.presence.state('juno')).toBe('pending');
    // Le cadrage de présence est prêté dès la cible : la molette atteint le modèle, qui se chargera sous la borne.
    expect(s.group.userData['radius']).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(s.group.children).toHaveLength(0);
  });

  it('près, le fichier part une seule fois et le modèle se pose en enfant de l ancre', async () => {
    s.place(NEAR);
    s.tick();
    s.tick();
    expect(s.pendings).toHaveLength(1);
    expect(s.presence.state('juno')).toBe('loading');
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.presence.state('juno')).toBe('shown');
    expect(s.group.children).toHaveLength(1);
    // Rayon de présentation constant, jamais déduit du fichier ni de la distance.
    const holder = s.group.children[0]!;
    const sphere = new THREE.Box3()
      .setFromObject(holder)
      .getBoundingSphere(new THREE.Sphere());
    expect(sphere.radius).toBeCloseTo(CRAFT_PRESENTATION_RADIUS, 12);
    expect(s.announced).toEqual(['shown']);
    // La position de l'ancre n'a pas bougé.
    expect(s.group.position.length()).toBe(0);
  });

  it('le cadrage est prêté pendant la session et rendu à la fin, tel qu il était', async () => {
    s.place(NEAR);
    s.tick();
    expect(s.group.userData['radius']).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(s.target.getFrameRadius?.('explo')).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(s.target.getMaxDistance?.('explo')).toBe(30);
    // Un autre corps est ciblé : la session finit.
    s.setTargetName('jupiter');
    s.tick();
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.target.getFrameRadius).toBeUndefined();
    expect(s.target.getMaxDistance).toBeUndefined();
    expect(s.target.cameraDistance).toBe(s.original);
    expect(s.presence.markerSuppressed).toBeNull();
  });
});

describe('présence : suivi de l ancre', () => {
  it('la camera est recollee a l ancre a chaque image de session, jamais sans session', () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.tick();
    expect(s.resync).toHaveBeenCalledTimes(2);
    s.setTargetName('jupiter');
    s.tick();
    s.tick();
    expect(s.resync).toHaveBeenCalledTimes(2);
  });
});

describe('présence : robustesse', () => {
  it('un changement de cible PENDANT le chargement annule et ne pose jamais le fichier tardif', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    const pending = s.pendings[0]!;
    s.setTargetName('saturn');
    s.tick();
    expect(pending.aborted).toBe(true);
    const late = makeModel();
    const dispose = vi.spyOn(
      (late.children[0] as THREE.Mesh).geometry,
      'dispose'
    );
    pending.resolve(late);
    await s.flush();
    expect(s.group.children).toHaveLength(0);
    expect(dispose).not.toHaveBeenCalled(); // rejet déjà passé : l'annulation a gagné la course
    expect(s.presence.state('juno')).toBe('idle');
  });

  it('un fichier qui arrive après la fin de session est libéré, jamais posé', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    const pending = s.pendings[0]!;
    // Le chargeur ne respecte pas l'annulation : il résout quand même.
    pending.load.abort = () => undefined;
    s.setTargetName('saturn');
    s.tick();
    const late = makeModel();
    const dispose = vi.spyOn(
      (late.children[0] as THREE.Mesh).geometry,
      'dispose'
    );
    pending.resolve(late);
    await s.flush();
    expect(s.group.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('hors couverture le modèle part tout de suite et le cadrage du repère revient', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.group.children).toHaveLength(1);
    s.setAvailable(false);
    s.tick();
    expect(s.group.children).toHaveLength(0);
    expect(s.presence.state('juno')).toBe('unavailable');
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.announced).toContain('unavailable');
    // Il ne recharge pas tant que la position manque.
    s.tick();
    expect(s.pendings).toHaveLength(1);
    // La position revient : le modèle se recharge.
    s.setAvailable(true);
    s.tick();
    expect(s.pendings).toHaveLength(2);
  });

  it('un échec de chargement laisse le repère seul, le dit, et ne boucle pas', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.reject(new Error('404'));
    await s.flush();
    s.tick();
    s.tick();
    expect(s.presence.state('juno')).toBe('failed');
    expect(s.announced).toEqual(['failed']);
    expect(s.pendings).toHaveLength(1);
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.group.children).toHaveLength(0);
  });

  it('masquer le modèle le libère, le montrer le recharge', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    s.toggleModel();
    expect(s.group.children).toHaveLength(0);
    s.tick();
    expect(s.presence.state('juno')).toBe('pending');
    s.toggleModel();
    s.tick();
    expect(s.pendings).toHaveLength(2);
  });

  it('dispose retire tout : modèle, cadrage, repère', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    s.presence.dispose();
    expect(s.group.children).toHaveLength(0);
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.view.dispose).toHaveBeenCalled();
  });
});

describe('présence : commande Approcher', () => {
  it('prête la distance d arrivée le temps de setTarget, puis la rend, et charge sans attendre la proximité', () => {
    const s = setup();
    s.place(FAR);
    s.presence.approach('juno');
    expect(s.seenDistance).toHaveLength(1);
    // La caméra du test est carrée (45 degrés, format 1) : la distance est celle de `craftApproachRadii`.
    const arrival = CRAFT_PRESENTATION_RADIUS * craftApproachRadii(45, 1);
    expect(s.seenDistance[0]).toEqual({ educ: arrival, explo: arrival });
    expect(s.target.cameraDistance).toBe(s.original);
    s.tick();
    expect(s.pendings).toHaveLength(1);
  });

  it('un sujet inconnu ou sans modèle ne fait rien', () => {
    const s = setup();
    s.presence.approach('inconnu');
    expect(s.host.setTarget).not.toHaveBeenCalled();
    expect(s.presence.hasModel('inconnu')).toBe(false);
    expect(s.presence.hasModel('juno')).toBe(true);
  });
});

describe('présence : repère et modèle ne se doublent pas', () => {
  it('le point se retire quand le modèle est assez grand, revient quand il rétrécit, jamais les deux absents', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    // Modèle pas encore posé : le point reste.
    expect(s.suppressedCalls.filter((k) => k !== null)).toHaveLength(0);
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.presence.markerSuppressed).toBe('juno');
    // Très loin (modèle sous le pixel) : le point revient.
    s.place(FAR);
    s.tick();
    expect(s.presence.markerSuppressed).toBeNull();
  });
});

describe('présence : éclairage de lecture', () => {
  it('est désactivé par défaut et se défait exactement', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    const model = makeModel();
    const material = (model.children[0] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    s.pendings[0]!.resolve(model);
    await s.flush();
    s.tick();
    expect(material.emissiveIntensity).toBe(1);
    expect(material.emissive.getHex()).toBe(0x000000);
    s.toggleFill();
    expect(material.emissiveIntensity).toBeLessThan(0.5);
    expect(material.emissive.getHex()).toBe(0xffffff);
    s.toggleFill();
    expect(material.emissiveIntensity).toBe(1);
    expect(material.emissive.getHex()).toBe(0x000000);
  });
});

const AT_LOAD = (k: number): number => CRAFT_PRESENTATION_RADIUS * k;

describe('présence : rétention proportionnée', () => {
  let s: ReturnType<typeof setup>;
  async function shownNear(): Promise<void> {
    s.place(NEAR);
    s.tick();
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.presence.state('juno')).toBe('shown');
  }
  beforeEach(() => {
    s = setup();
  });

  it('reculer cache le modèle sans le libérer, et un retour le montre sans recharger', async () => {
    await shownNear();
    const holder = s.group.children[0]!;
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.5));
    s.tick();
    expect(holder.visible).toBe(false);
    expect(s.presence.state('juno')).toBe('pending');
    expect(s.pendings[0]!.aborted).toBe(false);
    s.place(NEAR);
    s.tick();
    expect(holder.visible).toBe(true);
    expect(s.presence.state('juno')).toBe('shown');
    expect(s.pendings).toHaveLength(1);
  });

  it('hystérésis : autour de la distance de chargement le modèle ne clignote pas', async () => {
    await shownNear();
    const holder = s.group.children[0]!;
    // Dans la marge de 10 % : encore dessiné.
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.05));
    s.tick();
    expect(holder.visible).toBe(true);
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.2));
    s.tick();
    expect(holder.visible).toBe(false);
    // Revenu à 1,05 : toujours caché (il faut repasser sous la distance de chargement).
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.05));
    s.tick();
    expect(holder.visible).toBe(false);
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 0.95));
    s.tick();
    expect(holder.visible).toBe(true);
  });

  it('loin assez longtemps, le fichier est LIBÉRÉ ; le retour le recharge', async () => {
    await shownNear();
    const geometry = (s.group.children[0] as THREE.Group)
      .children[0] as THREE.Group;
    const mesh = geometry.children[0] as THREE.Mesh;
    const disposed = vi.fn();
    mesh.geometry.addEventListener('dispose', disposed);
    s.place(AT_LOAD(CRAFT_RELEASE_RADII * 2));
    s.tick();
    // La commande « Approcher » n'a pas lancé : l'intention n'est pas active ici (aucune commande).
    s.advance(CRAFT_RETAIN_MS - 1);
    s.tick();
    expect(s.group.children).toHaveLength(1);
    s.advance(2);
    s.tick();
    expect(s.group.children).toHaveLength(0);
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(s.presence.state('juno')).toBe('pending');
    // Retour : un nouveau fichier est demandé, une seule fois.
    s.place(NEAR);
    s.tick();
    s.tick();
    expect(s.pendings).toHaveLength(2);
  });

  it('une brève sortie au-delà de la distance de libération ne libère rien', async () => {
    await shownNear();
    s.place(AT_LOAD(CRAFT_RELEASE_RADII * 2));
    s.tick();
    s.advance(CRAFT_RETAIN_MS * 0.9);
    s.tick();
    // Retour dans la zone : le compteur repart de zéro.
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.5));
    s.tick();
    s.place(AT_LOAD(CRAFT_RELEASE_RADII * 2));
    s.tick();
    s.advance(CRAFT_RETAIN_MS * 0.9);
    s.tick();
    expect(s.group.children).toHaveLength(1);
  });

  it('un chargement en route est annulé quand la caméra s éloigne durablement', () => {
    s.place(NEAR);
    s.tick();
    s.tick();
    expect(s.pendings).toHaveLength(1);
    s.place(AT_LOAD(CRAFT_RELEASE_RADII * 2));
    s.tick();
    s.advance(CRAFT_RETAIN_MS + 1);
    s.tick();
    expect(s.pendings[0]!.aborted).toBe(true);
  });

  it('l intention « Approcher » expire : la rétention redevient celle de la distance', async () => {
    s.presence.approach('juno');
    s.place(AT_LOAD(CRAFT_RELEASE_RADII * 2));
    s.tick();
    s.tick();
    // Chargé de loin sur commande, jamais libéré pendant l'intention.
    expect(s.pendings).toHaveLength(1);
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.advance(CRAFT_INTENT_MS - 1);
    s.tick();
    expect(s.group.children).toHaveLength(1);
    s.advance(2);
    s.tick();
    // L'intention est finie, la distance est comptée depuis ce tick : libération après la durée de rétention.
    s.advance(CRAFT_RETAIN_MS + 1);
    s.tick();
    expect(s.group.children).toHaveLength(0);
  });

  it('l annonce « modèle posé » n est faite qu une fois par session', async () => {
    await shownNear();
    s.place(AT_LOAD(CRAFT_LOAD_RADII * 1.5));
    s.tick();
    s.place(NEAR);
    s.tick();
    expect(s.announced.filter((a) => a === 'shown')).toHaveLength(1);
  });
});

describe('présence : rayon de présentation propre à une cible (extension)', () => {
  it('sans rayon propre, la valeur constante ; avec un rayon propre, ce rayon, jamais un rayon dégénéré', () => {
    expect(presentationRadiusFor()).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(presentationRadiusFor(0)).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(presentationRadiusFor(-3)).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(presentationRadiusFor(Number.NaN)).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(presentationRadiusFor(2)).toBeCloseTo(
      2 * CRAFT_PRESENTATION_RADIUS,
      12
    );
  });

  it('le cadrage prêté et le modèle suivent le rayon propre du sujet', async () => {
    const s = setup();
    s.subject.presentationRadiusKm = 0.25;
    const own = presentationRadiusFor(0.25);
    s.place(own * 4);
    s.tick();
    s.tick();
    expect(s.group.userData['radius']).toBe(own);
    expect(s.target.getFrameRadius?.('explo')).toBe(own);
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    // La boîte de 2 de côté (rayon englobant √3) est ramenée au rayon propre.
    const holder = s.group.children[0]!;
    const radius = Math.sqrt(3) * holder.scale.x;
    expect(radius).toBeCloseTo(own, 12);
  });
});

describe('présence : identité du sujet (satellite suivi partagé)', () => {
  it("désinscrire le sujet rend le cadrage et le repère d'origine, même au milieu d'un chargement", async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.tick();
    expect(s.pendings).toHaveLength(1);
    s.presence.unregisterSubject('juno');
    expect(s.pendings[0]!.aborted).toBe(true);
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.target.cameraDistance).toBe(s.original);
    expect(s.target.getFrameRadius).toBeUndefined();
    expect(s.suppressedCalls.at(-1) ?? null).toBeNull();
    // Un fichier arrivé après coup est libéré, jamais posé sur l'autre satellite.
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.group.children).toHaveLength(0);
  });
});

describe('présence : Éducatif (échelle comprimée)', () => {
  it('« Approcher » ne fait rien en Éducatif, et le passage en Éducatif suspend la présence sans la déguiser', async () => {
    const s = setup();
    s.setExplo(false);
    s.presence.approach('juno');
    expect(s.pendings).toHaveLength(0);
    expect(s.host.setTarget).not.toHaveBeenCalled();
    s.setExplo(true);
    s.presence.approach('juno');
    s.place(NEAR);
    s.tick();
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(s.presence.state('juno')).toBe('shown');
    // Éducatif : le modèle est caché (jamais « posé » à une échelle où il serait invisible), le repère revient,
    // le cadrage d'origine est rendu, le bandeau se tait.
    s.setExplo(false);
    s.tick();
    expect(s.presence.state('juno')).toBe('suspended');
    expect(s.group.children[0]!.visible).toBe(false);
    expect(s.target.getFrameRadius).toBeUndefined();
    expect(s.suppressedCalls.at(-1) ?? null).toBeNull();
    // Retour en Explo : le modèle retenu revient sans recharger.
    s.setExplo(true);
    s.tick();
    expect(s.presence.state('juno')).toBe('shown');
    expect(s.pendings).toHaveLength(1);
  });
});

/** Les trois formes d'un modèle quitté : rangé, repris, libéré. `retained` se lit sur `debug()`. */
describe('présence : rétention des modèles quittés (GAL-ENGINE-ADAPTIVE-001, AC2)', () => {
  /** Charge le modèle courant jusqu'à ce qu'il soit posé, rend la boîte posée. */
  async function loadCurrent(
    s: ReturnType<typeof setup>
  ): Promise<THREE.Object3D> {
    s.place(NEAR);
    s.tick();
    const pending = s.pendings.at(-1)!;
    const model = makeModel();
    pending.resolve(model);
    await s.flush();
    s.tick();
    return model;
  }

  it('A, B, A : le retour reprend le modèle déjà décodé, SANS nouvelle requête, et rien ne reste dans la scène entre-temps', async () => {
    const s = setup();
    const b = s.addSubject('voyager1', 'voyager1');
    const modelA = await loadCurrent(s);
    expect(s.pendings).toHaveLength(1);
    expect(s.group.children).toHaveLength(1);

    // Cible B : A est RANGÉ (hors de la scène), B se charge.
    s.setTargetName('voyager1');
    s.tick();
    expect(s.group.children, 'aucun modèle résiduel sur A').toHaveLength(0);
    expect(modelA.parent, 'A rangé n a plus de parent').toBeNull();
    expect(s.presence.debug()!.retained.ids).toEqual(['juno-b']);
    expect(s.pendings).toHaveLength(2);
    const modelB = makeModel();
    s.pendings[1]!.resolve(modelB);
    await s.flush();
    s.tick();
    expect(b.group.children).toHaveLength(1);

    // Retour sur A : AUCUNE requête de plus, le même objet est reposé, B part en rétention.
    s.setTargetName('juno');
    s.tick();
    expect(s.pendings, 'pas de nouvelle requête pour A').toHaveLength(2);
    expect(s.group.children).toHaveLength(1);
    expect(s.group.children[0]!.children[0]).toBe(modelA);
    expect(b.group.children, 'aucun modèle résiduel sur B').toHaveLength(0);
    expect(s.presence.debug()!.retained.ids).toEqual(['voyager-a']);
  });

  it('profil étroit, une seule place : A, B, A reprend A (celui vers lequel on va est protégé), B est libéré', async () => {
    const s = setup();
    s.setBudget(craftBudgetFor({ mobile: false, software: true }));
    s.addSubject('voyager1', 'voyager1');
    const modelA = await loadCurrent(s);
    s.setTargetName('voyager1');
    s.tick();
    const modelB = makeModel();
    const disposedB = vi.fn();
    (modelB.children[0] as THREE.Mesh).geometry.addEventListener(
      'dispose',
      disposedB
    );
    s.pendings.at(-1)!.resolve(modelB);
    await s.flush();
    s.tick();
    expect(s.pendings).toHaveLength(2);
    s.setTargetName('juno');
    s.tick();
    // Aucune requête de plus : A est repris malgré l'unique place, et B, qui ne sert plus, est libéré.
    expect(s.pendings).toHaveLength(2);
    expect(s.group.children[0]!.children[0]).toBe(modelA);
    expect(disposedB).toHaveBeenCalledTimes(1);
    expect(s.presence.debug()!.retained.ids).toEqual([]);
  });

  it('un changement de cible rapide, répété, ne laisse jamais plus d un modèle posé et ne dépasse pas le budget', async () => {
    const s = setup();
    const groups = [
      s.group,
      s.addSubject('voyager1', 'voyager1').group,
      s.addSubject('jwst', 'jwst').group,
    ];
    await loadCurrent(s);
    for (const name of ['voyager1', 'jwst', 'juno', 'voyager1', 'jwst']) {
      s.setTargetName(name);
      s.tick();
      s.pendings.at(-1)?.resolve(makeModel());
      await s.flush();
      s.tick();
      const placed = groups.reduce((n, g) => n + g.children.length, 0);
      expect(placed, `modèles posés après ${name}`).toBeLessThanOrEqual(1);
      expect(s.presence.debug()!.retained.ids.length).toBeLessThanOrEqual(2);
    }
  });

  it('au-delà de la durée de rétention le modèle rangé est LIBÉRÉ (géométrie et matériau), même sans session', async () => {
    const s = setup();
    s.addSubject('voyager1', 'voyager1');
    const modelA = await loadCurrent(s);
    const geometry = (modelA.children[0] as THREE.Mesh).geometry;
    const disposed = vi.fn();
    geometry.addEventListener('dispose', disposed);
    s.setTargetName('voyager1');
    s.tick();
    expect(disposed).not.toHaveBeenCalled();
    // La caméra quitte tout sujet : plus de session, la rétention expire quand même.
    s.setTargetName(null);
    s.advance(craftBudgetFor({ mobile: false, software: false }).ttlMs - 1);
    s.tick();
    expect(disposed).not.toHaveBeenCalled();
    s.advance(2);
    s.tick();
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(s.presence.debug()).toBeNull();
  });

  it('un profil étroit (mobile, rendu logiciel) ne garde qu un modèle : le plus ancien est libéré à l arrivée du suivant', async () => {
    const s = setup();
    s.setBudget(craftBudgetFor({ mobile: false, software: true }));
    s.addSubject('voyager1', 'voyager1');
    s.addSubject('jwst', 'jwst');
    const modelA = await loadCurrent(s);
    const disposedA = vi.fn();
    (modelA.children[0] as THREE.Mesh).geometry.addEventListener(
      'dispose',
      disposedA
    );
    s.setTargetName('voyager1');
    s.tick();
    s.pendings.at(-1)!.resolve(makeModel());
    await s.flush();
    s.tick();
    expect(disposedA).not.toHaveBeenCalled();
    s.setTargetName('jwst');
    s.tick();
    // Voyager est rangé, ce qui dépasse l'unique place : Juno (le plus ancien) part.
    expect(disposedA).toHaveBeenCalledTimes(1);
    expect(s.presence.debug()!.retained.ids).toEqual(['voyager-a']);
  });

  it('dispose libère tout ce qui est retenu', async () => {
    const s = setup();
    s.addSubject('voyager1', 'voyager1');
    const modelA = await loadCurrent(s);
    const disposedA = vi.fn();
    (modelA.children[0] as THREE.Mesh).geometry.addEventListener(
      'dispose',
      disposedA
    );
    s.setTargetName('voyager1');
    s.tick();
    expect(disposedA).not.toHaveBeenCalled();
    s.presence.dispose();
    expect(disposedA).toHaveBeenCalledTimes(1);
  });

  it('masquer le modèle (geste du visiteur) le libère tout de suite : ce n est pas un changement de cible', async () => {
    const s = setup();
    const modelA = await loadCurrent(s);
    const disposedA = vi.fn();
    (modelA.children[0] as THREE.Mesh).geometry.addEventListener(
      'dispose',
      disposedA
    );
    s.toggleModel();
    expect(disposedA).toHaveBeenCalledTimes(1);
    expect(s.presence.debug()!.retained.ids).toEqual([]);
  });
});

describe('présence : distance de chargement selon la taille apparente et le profil', () => {
  it('le profil standard garde la distance historique ; le rendu logiciel charge plus tard, en rayons', () => {
    const standard = setup();
    standard.place(CRAFT_PRESENTATION_RADIUS * 1500);
    standard.tick();
    expect(standard.pendings, 'standard : 1 500 rayons charge').toHaveLength(1);
    expect(standard.presence.debug()!.loadRadii).toBe(CRAFT_LOAD_RADII);

    const software = setup();
    software.setBudget(craftBudgetFor({ mobile: false, software: true }));
    software.place(CRAFT_PRESENTATION_RADIUS * 1500);
    software.tick();
    expect(
      software.pendings,
      'logiciel : 1 500 rayons, trop petit'
    ).toHaveLength(0);
    // 3 pixels à 900 px de haut et 45 degrés : 900 / (tan(22,5) x 3), soit environ 724 rayons.
    expect(software.presence.debug()!.loadRadii).toBeCloseTo(724.2, 0);
    software.place(CRAFT_PRESENTATION_RADIUS * 700);
    software.tick();
    expect(software.pendings, 'logiciel : 700 rayons charge').toHaveLength(1);
  });

  it('une fenêtre plus petite rapproche le chargement (le modèle y mesure moins de pixels)', () => {
    const s = setup();
    s.host.viewportHeight = () => 300;
    s.place(CRAFT_PRESENTATION_RADIUS * 1500);
    s.tick();
    // 0,5 px à 300 px de haut : 300 / (0,4142 x 0,5) = 1 448 rayons, sous 1 500.
    expect(s.pendings).toHaveLength(0);
    expect(s.presence.debug()!.loadRadii).toBeCloseTo(1448.7, 0);
  });
});

describe('présence : la cible dit toujours ce qu elle est (GAL-SPACECRAFT-TARGET-EXCELLENCE-001)', () => {
  it('modèle disponible mais loin : le bandeau le dit (pending) et le geste « Approcher » y mène', () => {
    const s = setup();
    s.place(FAR);
    s.tick();
    expect(s.presence.state('juno')).toBe('pending');
    expect(s.rendered.at(-1)).toMatchObject({
      state: 'pending',
      hiddenByVisitor: false,
    });
    s.approachGesture();
    expect(s.seenDistance).toHaveLength(1);
    s.tick();
    expect(s.pendings).toHaveLength(1);
  });

  it('Éducatif : la présence est suspendue, dit pourquoi, et le visiteur peut demander l échelle vraie', () => {
    const s = setup();
    s.setExplo(false);
    s.place(NEAR);
    s.tick();
    expect(s.presence.state('juno')).toBe('suspended');
    expect(s.rendered.at(-1)).toMatchObject({
      state: 'suspended',
      canRequestExplo: true,
    });
    // Rien ne se charge, aucun cadrage n'est prêté, et le mode n'a PAS été changé en silence.
    expect(s.pendings).toHaveLength(0);
    expect(s.group.userData['radius']).toBe(0.5);
    expect(s.requestExplo).not.toHaveBeenCalled();
    // Le geste du visiteur demande l'échelle vraie ; l'approche part quand elle est établie.
    s.exploGesture();
    expect(s.requestExplo).toHaveBeenCalledTimes(1);
    expect(s.host.setTarget).not.toHaveBeenCalled();
    s.tick();
    expect(s.host.setTarget).not.toHaveBeenCalled();
    s.setExplo(true);
    s.tick();
    expect(s.host.setTarget).toHaveBeenCalledTimes(1);
    s.tick();
    expect(s.pendings).toHaveLength(1);
  });

  it('sans modèle fiable : état no-model, repère seul, aucun cadrage prêté, aucun fichier', () => {
    const s = setup();
    expect(craftModelFor('bepicolombo')).toBeNull();
    const probe = s.addSubject('bepicolombo', 'bepicolombo');
    s.setTargetName('bepicolombo');
    s.place(NEAR);
    s.tick();
    expect(s.presence.hasModel('bepicolombo')).toBe(false);
    expect(s.presence.state('bepicolombo')).toBe('no-model');
    expect(s.rendered.at(-1)).toMatchObject({ state: 'no-model' });
    expect(s.pendings).toHaveLength(0);
    // Le cadrage de la présence n'est PAS prêté : le repère garde le sien.
    expect(probe.group.userData['radius']).toBe(0.5);
    // La commande d'approche ne fait rien.
    s.presence.approach('bepicolombo');
    expect(s.host.setTarget).not.toHaveBeenCalled();
  });

  it('un échec n est plus définitif : « Réessayer » repart avec un nouveau chargement', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.reject(new Error('réseau'));
    await s.flush();
    s.tick();
    expect(s.presence.state('juno')).toBe('failed');
    s.approachGesture();
    s.tick();
    expect(s.pendings).toHaveLength(2);
    expect(s.presence.state('juno')).toBe('loading');
  });
});

describe('présence : la distance d arrivée cadre le modèle selon le champ et le format', () => {
  it('un écran en portrait arrive plus loin qu un écran large (la largeur borne), jamais sous le plancher', () => {
    const wide = craftApproachRadii(45, 16 / 9);
    const square = craftApproachRadii(45, 1);
    const portrait = craftApproachRadii(45, 9 / 19.5);
    expect(portrait).toBeGreaterThan(square);
    expect(square).toBeGreaterThanOrEqual(wide);
    // La sphère tient dans le champ le plus étroit : sa silhouette occupe 90 % du demi-champ.
    expect(square).toBeCloseTo(1 / Math.sin(0.9 * ((22.5 * Math.PI) / 180)), 6);
    for (const radii of [wide, square, portrait])
      expect(radii).toBeGreaterThan(CRAFT_APPROACH_FLOOR_FACTOR);
    // Une zone libre plus BASSE (feuille de la fiche sur un téléphone) garde le champ vertical de la fenêtre entière :
    // la moitié de la hauteur libre éloigne la caméra, jamais l'inverse (bug mesuré : modèle à 141 % de la largeur).
    expect(craftApproachRadii(45, 1, 0.5)).toBeGreaterThan(square);
    expect(craftApproachRadii(45, 1, 0.5)).toBeCloseTo(
      1 / Math.sin(0.9 * Math.atan(Math.tan((22.5 * Math.PI) / 180) * 0.5)),
      6
    );
    // Un champ étroit (zoom optique) éloigne la caméra pour garder le même cadrage.
    expect(craftApproachRadii(10, 16 / 9)).toBeGreaterThan(wide);
    // Une fenêtre inconnue retombe sur la valeur historique, jamais sur une distance dégénérée.
    expect(craftApproachRadii(45, 0)).toBe(CRAFT_APPROACH_RADII);
    expect(craftApproachRadii(Number.NaN, 1)).toBe(CRAFT_APPROACH_RADII);
  });
});

describe('présence : l éclairage de lecture garde la couleur d un matériau sans texture', () => {
  it('un aplat dore reste dore (emission = couleur de base), un materiau texture emet sa carte', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    const model = makeModel();
    const material = (model.children[0] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    material.color.set(0xc6aa56);
    s.pendings[0]!.resolve(model);
    await s.flush();
    s.tick();
    s.toggleFill();
    expect(material.emissive.getHex()).toBe(0xc6aa56);
    s.toggleFill();
    expect(material.emissive.getHex()).toBe(0x000000);
  });
});

describe('présence : l objectif décentré pose l engin au centre de la zone libre', () => {
  it('décale l objectif au départ, le recale quand le modèle est posé, le rend à la fin et en Éducatif', async () => {
    const s = setup();
    // Fenêtre 900 de haut, caméra carrée : 900 x 900 ; la fiche prend la droite, la zone libre va de 0 à 600.
    s.setFreeWindow({ left: 0, top: 0, right: 600, bottom: 900 });
    s.place(FAR);
    s.presence.approach('juno');
    expect(s.setLensShift).toHaveBeenLastCalledWith(-150, 0);
    // La distance d'arrivée est calculée sur la zone libre (600 x 900), pas sur la fenêtre : plus loin qu'en carré.
    const arrival = s.seenDistance[0] as { explo: number };
    expect(arrival.explo).toBeGreaterThan(
      CRAFT_PRESENTATION_RADIUS * craftApproachRadii(45, 1)
    );
    s.tick();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(makeModel());
    await s.flush();
    // Le bandeau est affiché : la zone libre est remesurée une fois.
    s.setFreeWindow({ left: 0, top: 0, right: 600, bottom: 700 });
    s.tick();
    expect(s.setLensShift).toHaveBeenLastCalledWith(-150, -100);
    // Éducatif : le cadrage est rendu, l'objectif aussi.
    s.setExplo(false);
    s.tick();
    expect(s.setLensShift).toHaveBeenLastCalledWith(0, 0);
  });

  it('rend l objectif centré quand la cible change', () => {
    const s = setup();
    s.setFreeWindow({ left: 0, top: 0, right: 600, bottom: 900 });
    s.place(FAR);
    s.presence.approach('juno');
    s.tick();
    s.setTargetName('earth');
    s.tick();
    expect(s.setLensShift).toHaveBeenLastCalledWith(0, 0);
  });

  it('sans zone libre déclarée (hôte minimal) aucun décalage n est demandé', () => {
    const s = setup();
    s.place(FAR);
    s.presence.approach('juno');
    expect(s.setLensShift).not.toHaveBeenCalled();
  });
});

describe('présence : l angle d observation initial', () => {
  /** Un mât le long de Y : vu du haut ce n'est qu'un point, la vue doit pivoter vers le côté. */
  function mast(): THREE.Group {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 4, 0.05),
        new THREE.MeshStandardMaterial()
      )
    );
    return g;
  }

  it('après une approche, une silhouette de profil est tournée vers sa face large (une fois, à la pose)', async () => {
    const s = setup();
    s.place(FAR);
    // La caméra arrive du dessus : le mât n'est qu'un point.
    s.presence.approach('juno');
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(mast());
    await s.flush();
    s.tick();
    expect(s.setViewDirection).toHaveBeenCalledTimes(1);
    const d = s.setViewDirection.mock.calls[0]![0] as { y: number };
    expect(Math.abs(d.y)).toBeLessThan(0.9);
  });

  it('sans commande d approche (modèle chargé par la seule proximité) la caméra n est pas tournée', async () => {
    const s = setup();
    s.place(NEAR);
    s.tick();
    s.pendings[0]!.resolve(mast());
    await s.flush();
    s.tick();
    expect(s.setViewDirection).not.toHaveBeenCalled();
  });
});
