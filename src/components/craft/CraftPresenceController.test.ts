import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import {
  CRAFT_APPROACH_RADII,
  CRAFT_INTENT_MS,
  CRAFT_LOAD_RADII,
  CRAFT_PRESENTATION_RADIUS,
  CRAFT_RELEASE_RADII,
  CRAFT_RETAIN_MS,
  presentationRadiusFor,
} from '@/core/craftPresence';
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
  };
  const rendered: Parameters<PresenceView['render']>[0][] = [];
  const announced: string[] = [];
  let toggleModel = (): void => undefined;
  let toggleFill = (): void => undefined;
  const view: PresenceView = {
    render: (i) => rendered.push(i),
    announce: (s) => announced.push(s),
    clear: vi.fn(),
    onToggleModel: (cb) => (toggleModel = cb),
    onToggleFill: (cb) => (toggleFill = cb),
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
    advance: (ms: number) => (nowMs += ms),
    setExplo: (v: boolean) => (explo = v),
  };
}

const NEAR = CRAFT_PRESENTATION_RADIUS * 4;
const FAR = CRAFT_PRESENTATION_RADIUS * 1e6;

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
    expect(s.seenDistance[0]).toEqual({
      educ: CRAFT_PRESENTATION_RADIUS * CRAFT_APPROACH_RADII,
      explo: CRAFT_PRESENTATION_RADIUS * CRAFT_APPROACH_RADII,
    });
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
    expect(s.presence.state('juno')).toBe('pending');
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
