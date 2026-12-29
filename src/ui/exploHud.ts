/**
 * Couche de labels projetés — active en mode Éducatif ET Exploration.
 *
 * En Exploration (vraie échelle), les corps sont des points minuscules perdus dans le vide :
 * labels + points de repère maintiennent leur visibilité. En Éducatif, les corps sont des
 * meshes visibles : les labels apparaissent légèrement au-dessus de chaque corps pour
 * l'identifier. Dans les deux modes, la cible masque son nom pour ne pas couvrir l'astre,
 * et le clic cible le corps via la commande
 * de navigation partagée (`PlanetNavigation`).
 *
 * En Éducatif, seuls les corps possédant un mesh (planètes, naines texturées) sont étiquetés ;
 * astéroïdes et comètes sans texture restent sans label (corps invisibles à cette échelle).
 *
 * Piloté chaque frame par `AnimationSystem.onFrame`. Inerte (aucune écriture DOM) quand
 * `setActive(false)` a été appelé.
 */
import type { ScreenOcclusion } from '@/core/screenOcclusion';
import * as THREE from 'three';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import type { SceneSystem } from '@/components/systems/SceneSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { onLocaleChange } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { bodyAccentTriplet, onAccentChange } from './bodyAccent';
import { getSceneOverlayRects } from './sceneOverlay';
import type { LabelSpace } from '@/core/labelSpace';
import type { PlanetNavigation } from './planetNav';

const BODY_CONFIGS = perCatalogue(() => flattenBodies(CELESTIAL_CONFIG));
function labelRgb(name: string): string {
  return bodyAccentTriplet(BODY_CONFIGS().get(name), name);
}

/**
 * Les corps qu'un visiteur reconnaît et s'attend à voir nommés : l'étoile, les huit planètes,
 * et la Lune — la seule que tout le monde nomme sans hésiter.
 *
 * Deux consommateurs, pour la même raison. Ici, la vue d'ensemble Explo, où tous les corps se
 * projettent dans un même amas. Et, depuis `ui/orbitOptions`, l'état de départ des libellés en
 * Éducatif : le catalogue compte plus de cinquante entrées, et les afficher toutes donnait
 * vingt-quatre étiquettes empilées sur la vue initiale, dont Phobos, Hygie, Orcus et Bennu —
 * des noms qui n'aident pas à commencer. Les orbites appliquaient déjà cette retenue ; les
 * libellés ne l'avaient jamais reçue.
 *
 * C'est un état de DÉPART, pas une limite : le tableau de `#orbit-options` coche chaque corps
 * individuellement, et l'en-tête de colonne les coche tous d'un coup.
 */
export const MAJOR_BODIES = new Set([
  'sun',
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
]);

interface ProjectedLabel {
  name: string;
  element: HTMLButtonElement;
  x: number;
  y: number;
  z: number;
  target: boolean;
  major: boolean;
}

export interface LabelRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface LabelPlacement {
  /** Exact screen position of the projected body. The marker never leaves this anchor. */
  x: number;
  y: number;
  /** Text capsule offset relative to the marker. */
  textOffsetX: number;
  textOffsetY: number;
  /** Geometry of the line connecting marker and text. */
  leaderLength: number;
  leaderAngle: number;
  rect: LabelRect;
  offset: boolean;
  markerOnly: boolean;
}

export function findLabelPlacement(
  candidate: Pick<ProjectedLabel, 'name' | 'x' | 'y' | 'target'> &
    Partial<Pick<ProjectedLabel, 'major'>>,
  occupied: readonly LabelRect[],
  viewportWidth: number,
  viewportHeight: number,
  mode: 'educ' | 'explo'
): LabelPlacement | null {
  const markerSize = candidate.target ? 26 : 18;
  if (candidate.target) {
    const rect = {
      left: candidate.x - markerSize / 2,
      right: candidate.x + markerSize / 2,
      top: candidate.y - markerSize / 2,
      bottom: candidate.y + markerSize / 2,
    };
    if (
      rect.left < 6 ||
      rect.right > viewportWidth - 6 ||
      rect.top < 48 ||
      rect.bottom > viewportHeight - 46
    )
      return null;

    return {
      x: candidate.x,
      y: candidate.y,
      textOffsetX: 0,
      textOffsetY: 0,
      leaderLength: 0,
      leaderAngle: 0,
      rect,
      offset: false,
      markerOnly: false,
    };
  }

  // Only the text capsule moves to avoid collisions. The marker stays on the exact
  // projected body position and a leader keeps the marker-to-name relationship clear.
  const textWidth = Math.max(
    46,
    bodyDisplayName(candidate.name).length * 6.6 + 16
  );
  const textHeight = mode === 'educ' ? 22 : 20;
  const side = textWidth / 2 + 12;
  const offsets =
    mode === 'educ'
      ? [
          [0, -25],
          [side, 0],
          [-side, 0],
          [side, -24],
          [-side, -24],
          [0, 25],
          [side, 24],
          [-side, 24],
        ]
      : [
          [side, 0],
          [-side, 0],
          [0, -25],
          [0, 25],
          [side, -24],
          [-side, -24],
          [side, 24],
          [-side, 24],
        ];

  for (let index = 0; index < offsets.length; index++) {
    const [dx, dy] = offsets[index];
    const textX = candidate.x + dx;
    const textY = candidate.y + dy;
    const rect = {
      left: textX - textWidth / 2,
      right: textX + textWidth / 2,
      top: textY - textHeight / 2,
      bottom: textY + textHeight / 2,
    };
    if (
      rect.left < 6 ||
      rect.right > viewportWidth - 6 ||
      rect.top < 48 ||
      rect.bottom > viewportHeight - 46
    ) {
      continue;
    }
    const collides = occupied.some(
      (other) =>
        rect.left < other.right + 4 &&
        rect.right + 4 > other.left &&
        rect.top < other.bottom + 3 &&
        rect.bottom + 3 > other.top
    );
    if (!collides) {
      return {
        x: candidate.x,
        y: candidate.y,
        textOffsetX: dx,
        textOffsetY: dy,
        leaderLength: Math.hypot(dx, dy),
        leaderAngle: Math.atan2(dy, dx),
        rect,
        offset: index > 0,
        markerOnly: false,
      };
    }
  }

  if (candidate.major) {
    const markerSize = 14;
    const rect = {
      left: candidate.x - markerSize / 2,
      right: candidate.x + markerSize / 2,
      top: candidate.y - markerSize / 2,
      bottom: candidate.y + markerSize / 2,
    };
    return {
      x: candidate.x,
      y: candidate.y,
      textOffsetX: 0,
      textOffsetY: 0,
      leaderLength: 0,
      leaderAngle: 0,
      rect,
      offset: true,
      markerOnly: true,
    };
  }
  return null;
}

/**
 * Ce que l'image précédente a ÉCRIT dans le DOM d'un libellé. Réécrire une valeur identique
 * invalide quand même les styles du navigateur : avec ~40 libellés, c'était un recalcul complet
 * à chaque image même vue immobile. On n'écrit donc que les différences.
 */
interface WrittenLabel {
  shown: boolean;
  transform: string;
  offsetX: string;
  offsetY: string;
  leaderLength: string;
  leaderAngle: string;
  target: boolean;
  offset: boolean;
  markerOnly: boolean;
}

export class ExploHud {
  /** Les corps qui masquent un repère passé derrière eux (ligne 45.8), ou rien. */
  private _occlusion: ScreenOcclusion | null = null;

  /** Branche l'occultation par les corps (`core/screenOcclusion`), recomposée à chaque image. */
  setOcclusion(occlusion: ScreenOcclusion | null): void {
    this._occlusion = occlusion;
  }
  private readonly labelsLayer: HTMLDivElement;
  private readonly labels = new Map<string, HTMLButtonElement>();
  private readonly _ndc = new THREE.Vector3();
  private readonly nav: PlanetNavigation;
  private readonly controlSurface: HTMLElement;
  private active = false;
  private _mode: 'educ' | 'explo' = 'educ';
  private _lastTarget: string | null = null;
  /** En éduc, seuls les noms de ce Set reçoivent un label (corps avec mesh). */
  private _educFilter: ReadonlySet<string> | null = null;
  /** Corps exclus individuellement du panneau Réglages, dans les deux modes. */
  private _hiddenNames: ReadonlySet<string> = new Set();
  /** Place occupée partagée avec les couches d'instrument (cf. `core/labelSpace.ts`). */
  private _space: LabelSpace | null = null;
  private readonly _written = new Map<HTMLElement, WrittenLabel>();

  /** Déclare la place commune du frame ; sans elle, l'ExploHud se comporte comme avant. */
  setLabelSpace(space: LabelSpace | null): void {
    this._space = space;
  }

  /**
   * @param nav             commande de navigation partagée (clic label → cible le corps)
   * @param controlSurface  surface OrbitControls (canvas WebGL) qui reçoit la molette
   *                        transférée depuis les labels pour préserver le zoom caméra.
   */
  constructor(nav: PlanetNavigation, controlSurface: HTMLElement) {
    this.nav = nav;
    this.controlSurface = controlSurface;

    this.labelsLayer = document.createElement('div');
    this.labelsLayer.id = 'explo-labels';

    // Changement de langue : ré-étiquette les labels déjà créés (nom d'affichage localisé).
    onLocaleChange(() => this._relabel());
    // Mode daltonien basculé : recolore les labels déjà créés (couleur figée à la création).
    onAccentChange(() => this._repaintAccents());
  }

  /** Ré-étiquette tous les labels existants dans la langue courante. */
  private _relabel(): void {
    this.labels.forEach((el, name) => {
      const label = bodyDisplayName(name);
      el.setAttribute('aria-label', label);
      const text = el.querySelector<HTMLElement>('.explo-label-text');
      if (text) text.textContent = label;
    });
  }

  /** Recolore tous les labels existants (palette daltonienne activée/désactivée). */
  private _repaintAccents(): void {
    this.labels.forEach((el, name) => {
      el.style.setProperty('--label-rgb', labelRgb(name));
    });
  }

  /** Ajoute la couche de labels au DOM (une fois, au démarrage). */
  mount(parent: HTMLElement = document.body): void {
    parent.append(this.labelsLayer);
  }

  /** Affiche/masque la couche. À l'extinction, masque tous les labels. */
  setActive(active: boolean): void {
    this.active = active;
    this.labelsLayer.classList.toggle('is-visible', active);
    if (!active) {
      this.labels.forEach((el) => {
        el.style.display = 'none';
        const written = this._written.get(el);
        if (written) written.shown = false;
      });
    }
  }

  /**
   * Bascule le mode d'affichage des labels.
   * Éduc : point + nom légèrement renforcés au-dessus des corps visibles.
   * Explo : même langage visuel sur chaque corps, à la vraie échelle.
   */
  setMode(mode: 'educ' | 'explo'): void {
    this._mode = mode;
    this.labelsLayer.classList.toggle('is-educ-mode', mode === 'educ');
  }

  /**
   * Définit les corps affichés en mode Éducatif (ceux avec un mesh).
   * Les corps absents du Set sont masqués en éduc ; tous sont visibles en explo.
   */
  setEducFilter(names: ReadonlySet<string>): void {
    this._educFilter = names;
  }

  /** Corps dont le label (nom + marqueur) reste masqué, quel que soit le mode. */
  setHiddenNames(names: ReadonlySet<string>): void {
    this._hiddenNames = names;
  }

  /** À appeler chaque frame quand actif. Lit des positions déjà à jour (post-suivi caméra). */
  update(
    camera: THREE.PerspectiveCamera,
    cameraSystem: CameraSystem,
    sceneSystem: SceneSystem
  ): void {
    if (!this.active) return;

    // LU AVANT d'écrire le moindre style : mesurer une mise en page juste après des écritures
    // oblige le navigateur à tout recalculer sur-le-champ, à chaque image (mesuré le 2026-10-29,
    // `getBoundingClientRect` + recalcul natif : le HUD coûtait ~7,7 ms par image, 25 %, sur
    // `earth-explo` au palier medium). Ces rectangles sont ceux des docks et panneaux, que les
    // écritures ci-dessous ne déplacent pas.
    const occupied: LabelRect[] = getSceneOverlayRects();
    const targetName = cameraSystem.targetName;
    const targetChanged = targetName !== this._lastTarget;
    this._lastTarget = targetName;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const candidates: ProjectedLabel[] = [];

    // Rien n'est masqué d'avance : un libellé qui reste placé au même endroit ne doit pas être
    // éteint puis rallumé. Les libellés non placés cette image sont masqués en fin de passe.
    if (targetChanged) {
      this.labels.forEach((element) =>
        element.classList.remove('is-acquiring')
      );
    }
    const placedNow = new Set<HTMLElement>();

    // Vue d'ensemble Explo (aucune cible suivie) : à cette échelle, TOUS les corps projettent
    // dans un même amas minuscule au centre — sans filtre, c'est une bouillie de labels
    // superposés qui ne donne aucune envie d'explorer. Ne garder que les planètes majeures ici ;
    // dès qu'une cible est suivie, la sélectivité naturelle de la projection à l'écran suffit
    // (la plupart des corps sortent du cadre), donc pas de filtre à cette étape.
    const isOverview = this._mode === 'explo' && targetName === null;

    sceneSystem.forEachBodyWorldPosition((bodyName, worldPos) => {
      if (
        this._mode === 'educ' &&
        this._educFilter &&
        !this._educFilter.has(bodyName)
      ) {
        return;
      }
      // Créé même si masqué ci-dessous : d'autres surfaces (recherche, tests) s'attendent à
      // ce que le label existe dans le DOM dès qu'un corps est navigable, pas seulement une
      // fois affiché — `.explo-label` est masqué par défaut en CSS (display: none).
      //
      // L'ORDRE COMPTE, et l'avoir inversé a coûté quatre tests e2e. Le filtre du panneau était
      // d'abord placé AVANT cette ligne : les corps décochés n'obtenaient alors jamais leur
      // élément, et la recherche ne pouvait plus les atteindre. Masquer n'est pas supprimer —
      // tout ce qui suit décide de l'AFFICHAGE, jamais de l'existence.
      const element = this._label(bodyName);

      // La cible SUIVIE traverse toujours le filtre du panneau, même décochée.
      //
      // Attention à ce que cette ligne fait vraiment — je l'ai d'abord justifiée en écrivant
      // qu'elle « garde son nom affiché », et c'est FAUX : le CSS masque délibérément le texte
      // et le trait de la cible, et met son point à `opacity: 0`, pour ne pas écrire par-dessus
      // l'astre qu'on regarde (cf. l'en-tête de ce module, et `.explo-label.is-target` dans
      // styles.css). Un corps ciblé ne montre donc rien, exception ou pas ; il est nommé par la
      // fiche d'info et par le relevé du HUD.
      //
      // Ce qu'elle garantit réellement, mesuré en la retirant : sans elle, un corps décoché puis
      // sélectionné n'atteint jamais le positionnement, donc n'obtient JAMAIS la classe
      // `is-target`. L'élément existe mais reste anonyme pour tout ce qui interroge
      // `.explo-label.is-target` — le HUD, l'animation d'acquisition, et plusieurs scénarios e2e.
      if (bodyName !== targetName && this._hiddenNames.has(bodyName)) return;
      if (isOverview && !MAJOR_BODIES.has(bodyName)) return;
      // Une lune passée derrière sa planète ne garde pas son étiquette par-dessus ; un corps ne
      // se cache pas derrière lui-même (ligne 45.8).
      if (this._occlusion?.hides(worldPos.x, worldPos.y, worldPos.z, bodyName))
        return;
      this._ndc.copy(worldPos).project(camera);
      const onScreen =
        this._ndc.z >= -1 &&
        this._ndc.z <= 1 &&
        this._ndc.x >= -1 &&
        this._ndc.x <= 1 &&
        this._ndc.y >= -1 &&
        this._ndc.y <= 1;
      if (!onScreen) return;

      candidates.push({
        name: bodyName,
        element,
        x: (this._ndc.x * 0.5 + 0.5) * width,
        y: (-this._ndc.y * 0.5 + 0.5) * height,
        z: this._ndc.z,
        target: bodyName === targetName,
        major: MAJOR_BODIES.has(bodyName),
      });
    });

    candidates.sort(
      (a, b) =>
        Number(b.target) - Number(a.target) ||
        Number(b.major) - Number(a.major) ||
        a.z - b.z
    );

    // La place occupée est PARTAGÉE avec les couches d'instrument quand l'appelant en fournit
    // une : sans cela, chaque couche évitait ses propres libellés et écrivait sur ceux des
    // autres (« 1I/ʻOumuamua » par-dessus « Lune », signalé le 2026-09-15).
    for (const fixed of occupied) this._space?.add(fixed);
    for (const candidate of candidates) {
      const placement = this._placeLabel(candidate, occupied, width, height);
      if (!placement) continue;

      const { element } = candidate;
      placedNow.add(element);
      this._write(element, candidate, placement);
      if (candidate.target && targetChanged) {
        element.classList.remove('is-acquiring');
        void element.offsetWidth;
        element.classList.add('is-acquiring');
        window.setTimeout(() => element.classList.remove('is-acquiring'), 1800);
      }
      occupied.push(placement.rect);
      this._space?.add(placement.rect);
    }

    // Les libellés affichés (ou encore marqués cible / repère seul) à l'image précédente et non
    // placés dans celle-ci s'éteignent ; les autres sont déjà éteints, on n'y touche pas.
    this._written.forEach((written, element) => {
      if (placedNow.has(element)) return;
      if (!written.shown && !written.target && !written.markerOnly) return;
      element.style.display = 'none';
      element.classList.remove('is-target', 'is-marker-only');
      written.shown = false;
      written.target = false;
      written.markerOnly = false;
    });
  }

  /** Écrit l'état d'un libellé placé, en ne touchant que ce qui diffère de l'image précédente. */
  private _write(
    element: HTMLElement,
    candidate: ProjectedLabel,
    placement: LabelPlacement
  ): void {
    let w = this._written.get(element);
    if (!w) {
      w = {
        shown: false,
        transform: '',
        offsetX: '',
        offsetY: '',
        leaderLength: '',
        leaderAngle: '',
        target: false,
        offset: false,
        markerOnly: false,
      };
      this._written.set(element, w);
    }
    if (!w.shown) {
      element.style.display = 'block';
      w.shown = true;
    }
    const transform =
      'translate3d(' + placement.x + 'px, ' + placement.y + 'px, 0)';
    if (w.transform !== transform) {
      element.style.transform = transform;
      w.transform = transform;
    }
    const offsetX = `${placement.textOffsetX}px`;
    if (w.offsetX !== offsetX) {
      element.style.setProperty('--label-offset-x', offsetX);
      w.offsetX = offsetX;
    }
    const offsetY = `${placement.textOffsetY}px`;
    if (w.offsetY !== offsetY) {
      element.style.setProperty('--label-offset-y', offsetY);
      w.offsetY = offsetY;
    }
    const leaderLength = `${placement.leaderLength}px`;
    if (w.leaderLength !== leaderLength) {
      element.style.setProperty('--leader-length', leaderLength);
      w.leaderLength = leaderLength;
    }
    const leaderAngle = `${placement.leaderAngle}rad`;
    if (w.leaderAngle !== leaderAngle) {
      element.style.setProperty('--leader-angle', leaderAngle);
      w.leaderAngle = leaderAngle;
    }
    if (w.target !== candidate.target) {
      element.classList.toggle('is-target', candidate.target);
      w.target = candidate.target;
    }
    if (w.offset !== placement.offset) {
      element.classList.toggle('is-offset', placement.offset);
      w.offset = placement.offset;
    }
    if (w.markerOnly !== placement.markerOnly) {
      element.classList.toggle('is-marker-only', placement.markerOnly);
      w.markerOnly = placement.markerOnly;
    }
  }

  private _placeLabel(
    candidate: ProjectedLabel,
    occupied: readonly LabelRect[],
    viewportWidth: number,
    viewportHeight: number
  ): LabelPlacement | null {
    return findLabelPlacement(
      candidate,
      occupied,
      viewportWidth,
      viewportHeight,
      this._mode
    );
  }

  private _label(name: string): HTMLButtonElement {
    let element = this.labels.get(name);
    if (element) return element;

    element = document.createElement('button');
    element.type = 'button';
    element.className = 'explo-label';
    element.dataset.bodyName = name;
    if (MAJOR_BODIES.has(name)) element.classList.add('is-major');
    element.setAttribute('aria-label', bodyDisplayName(name));
    element.style.setProperty('--label-rgb', labelRgb(name));

    const dot = document.createElement('span');
    dot.className = 'explo-label-dot';
    dot.setAttribute('aria-hidden', 'true');
    const leader = document.createElement('span');
    leader.className = 'explo-label-leader';
    leader.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'explo-label-text';
    text.textContent = bodyDisplayName(name);
    element.append(leader, dot, text);

    element.addEventListener('click', () => {
      if (this.active) this.nav.selectBody(name);
    });
    element.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.controlSurface.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: event.clientX,
            clientY: event.clientY,
            deltaX: event.deltaX,
            deltaY: event.deltaY,
            deltaMode: event.deltaMode,
            ctrlKey: event.ctrlKey,
            shiftKey: event.shiftKey,
            altKey: event.altKey,
            metaKey: event.metaKey,
          })
        );
      },
      { passive: false }
    );

    this.labelsLayer.append(element);
    this.labels.set(name, element);
    return element;
  }
}
