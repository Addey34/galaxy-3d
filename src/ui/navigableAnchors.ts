/**
 * ANCRES DES OBJETS D'INSTRUMENT — ce qui rend une sonde et un objet interstellaire CIBLABLES.
 *
 * Une sonde n'a pas de mesh, et n'en aura pas : à vraie échelle elle est sous-pixel, et
 * l'invariant Explo interdit toute taille apparente plancher. La caméra, elle, a besoin d'un
 * `Object3D` à suivre. Une ancre EST cet objet et rien d'autre : un `THREE.Group` vide, sans
 * géométrie ni matériau, qui ne dessine aucun pixel. Ce n'est pas une sphère mandataire
 * déguisée — rien ne la rend visible, et le marqueur affiché reste celui que la couche 2D
 * peint (`spacecraftOverlay`, `interstellarOverlay`).
 *
 * UNE SEULE EXCEPTION, PRÉCISE ET DITE (GAL-SPACECRAFT-EXPLORATION-001) : quand la caméra s'approche d'un
 * engin qui a un modèle 3D au registre `craft/`, `ui/craftPresence` pose ce modèle en ENFANT de l'ancre, à
 * un rayon de présentation CONSTANT (un kilomètre, jamais fonction de la distance), avec un bandeau qui dit
 * « taille agrandie, orientation illustrative », et le retire dès que la cible change, que la position
 * manque ou que le visiteur le masque. L'ancre elle-même reste vide et ne bouge pas.
 *
 * L'ancre est placée par le placeur que la couche des sondes reçoit aussi (cf.
 * `core/instrumentPlacement.ts`) : la caméra regarde donc précisément le point où le marqueur
 * est peint, dans les deux modes, pendant toute la transition Éduc↔Explo, et quand une sonde
 * en orbite est posée dans le système de son corps.
 *
 * DISPONIBILITÉ. Un corps du catalogue existe à toute date ; une sonde, non. Hors de la
 * couverture de son fichier Horizons (avant le lancement, au-delà de la solution de
 * trajectoire) la source ne répond pas, et un objet interstellaire n'est dessiné que dans sa
 * fenêtre autour du périhélie. Ici, la disponibilité est donc MESURÉE — la source a répondu ou
 * non — jamais déduite d'une date écrite à côté. Indisponible, l'ancre ne bouge plus et
 * l'interface le dit, plutôt que de laisser la caméra suivre une position périmée.
 */
import * as THREE from 'three';
import type { InstrumentPlacer } from '@/core/instrumentPlacement';
import type { HorizonsEphemerisService } from '@/core/HorizonsEphemerisService';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import {
  INTERSTELLAR_OBJECTS,
  interstellarSceneAU,
} from '@/config/interstellar';
import { MARKER_FRAMING_RADIUS, NAVIGABLE_TARGETS } from '@/config/navigable';

/** D'où vient la position d'un objet d'instrument, en UA dans le repère de la scène. */
type PositionSource = (date: Date) => THREE.Vector3 | null;

interface Anchor {
  name: string;
  group: THREE.Group;
  positionAU: PositionSource;
  available: boolean;
  target: CameraTarget;
}

/** Les jours que le fichier d'une sonde couvre, lus au manifeste à la construction. */
export interface DeclaredCoverage {
  readonly name: string;
  readonly fromMs: number;
  readonly toMs: number;
}

export interface NavigableAnchors {
  /** Cibles caméra, indexées par nom — à remettre à `CameraSystem.registerTargets`. */
  readonly targets: Record<string, CameraTarget>;
  /** Donne une ancre, et une entrée de `targets`, aux sondes entrées après le démarrage. */
  addSpacecraft(): void;
  /** Replace chaque ancre pour cette date et cet état de morph. À appeler par frame. */
  update(date: Date, morph: number): void;
  /** Vrai si la source a répondu pour cet objet au dernier `update`. */
  isAvailable(name: string): boolean;
  /**
   * Les sondes que rien n'a encore chargées : la liste les nomme, donc elle doit dire lesquelles n'existent pas à cette date. Leur
   * couverture DÉCLARÉE, au jour près, en tient lieu jusqu'à leur arrivée ; ensuite c'est la source qui répond.
   */
  announce(coverage: readonly DeclaredCoverage[]): void;
  /** Notifié quand l'ensemble des objets indisponibles change (et une fois au premier calcul). */
  onAvailabilityChange(
    listener: (unavailable: ReadonlySet<string>) => void
  ): void;
  dispose(): void;
}

/**
 * Construit les ancres et les ajoute à la scène. `horizons` sert aux sondes ; les objets
 * interstellaires se propagent depuis leurs éléments hyperboliques, sans fichier.
 */
export function createNavigableAnchors(
  scene: THREE.Scene,
  horizons: HorizonsEphemerisService,
  place: InstrumentPlacer,
  now: () => Date
): NavigableAnchors {
  const anchors: Anchor[] = [];
  const targets: Record<string, CameraTarget> = {};
  const listeners: ((unavailable: ReadonlySet<string>) => void)[] = [];
  let declared: readonly DeclaredCoverage[] = [];
  let unavailable: ReadonlySet<string> = new Set();
  let lastKey = '\u0000';

  /** Les objets qui ont déjà eu une place : une ancre qui n'en a jamais eu est restée au centre du repère, dans le Soleil. */
  const placed = new Set<string>();
  /** Demandé AU MOMENT DU VOL : l'adresse choisit la sonde avant que la première image n'ait placé les ancres. */
  const nowhere = ({ name, positionAU }: Anchor): boolean =>
    !placed.has(name) &&
    positionAU(now()) === null &&
    !horizons.publishes(name, now());

  const add = (name: string, positionAU: PositionSource): void => {
    const cfg = NAVIGABLE_TARGETS.get(name);
    if (!cfg) return;
    const group = new THREE.Group();
    group.name = name;
    // Le rayon de CADRAGE, lu par la caméra pour borner son zoom. Il ne décrit aucune taille
    // réelle et n'affiche rien (cf. `config/navigable.ts`).
    group.userData['radius'] = MARKER_FRAMING_RADIUS;
    scene.add(group);
    const anchor: Anchor = {
      name,
      group,
      positionAU,
      available: false,
      target: {
        group,
        cameraDistance: cfg.cameraDistance,
        isNowhere: () => nowhere(anchor),
      },
    };
    anchors.push(anchor);
    targets[name] = anchor.target;
  };

  /** Les sondes sans ancre : toutes au départ, puis chacune de celles qui arrivent. */
  const addSpacecraft = (): void => {
    for (const { name } of SPACECRAFT_MISSIONS)
      if (!targets[name])
        add(name, (date) => horizons.getHeliocentricAU(name, date));
  };
  addSpacecraft();

  // La règle même du marqueur (`interstellarSceneAU`) : la caméra suit le point dessiné.
  for (const object of INTERSTELLAR_OBJECTS)
    add(object.name, (date) => interstellarSceneAU(object, date, horizons));

  const scratch = new THREE.Vector3();

  const update = (date: Date, morph: number): void => {
    const off: string[] = [];
    for (const anchor of anchors) {
      const posAU = anchor.positionAU(date);
      anchor.available = posAU !== null;
      if (posAU) {
        place(scratch, anchor.name, posAU, date, morph);
        anchor.group.position.copy(scratch);
        placed.add(anchor.name);
      } else off.push(anchor.name);
    }
    const ms = date.getTime();
    for (const { name, fromMs, toMs } of declared)
      if (!targets[name] && (ms < fromMs || ms > toMs)) off.push(name);
    const key = off.join(';');
    if (key !== lastKey) {
      lastKey = key;
      unavailable = new Set(off);
      for (const listener of listeners) listener(unavailable);
    }
  };

  return {
    targets,
    addSpacecraft,
    announce: (coverage) => {
      declared = coverage;
    },
    update,
    isAvailable: (name) =>
      anchors.find((a) => a.name === name)?.available ?? false,
    onAvailabilityChange: (listener) => {
      listeners.push(listener);
      listener(unavailable);
    },
    dispose: () => {
      for (const anchor of anchors) scene.remove(anchor.group);
      anchors.length = 0;
      listeners.length = 0;
    },
  };
}
