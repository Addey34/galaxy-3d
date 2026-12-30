/**
 * L'ESPACE PROFOND (GAL-UNIVERSE-EXPANSION-001) : l'interface de la vue qui place dans l'espace les objets du
 * ciel profond dont une distance est publiée. Chargée à la demande (bouton des Réglages, bouton « Voir dans
 * l'espace » d'une fiche du ciel profond, ou adresse `?view=deepspace`), jamais au démarrage.
 *
 * Même architecture que le voisinage solaire : un seul renderer, une seule boucle (`setRenderOverride`, la
 * simulation solaire est figée), une scène à part (`DeepSpaceScene`), des contrôles sur une SURFACE posée au-dessus
 * du canevas, les éléments de la scène solaire rendus inertes puis rétablis tels quels. Un changement
 * d'échelle est un recul géométrique de la caméra dans UN SEUL repère métrique (le kiloparsec) : on ne mélange
 * jamais la scène solaire et celle-ci.
 *
 * Le contrat de ce que la vue dit : direction et angle viennent du catalogue du ciel, la distance d'un article
 * cité (avec son incertitude et sa nature), la longueur est un calcul, et les points, cercles et traits sont
 * illustratifs. Un objet sans distance publiée n'entre pas ici : il reste une direction.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DeepSpaceScene } from '@/components/stellar/DeepSpaceScene';
import distancesRaw from '@/registry/deep-space/distances.json';
import {
  LEVELS,
  PC_PER_KPC,
  galacticCentreScene,
  levelById,
  levelCameraKpc,
  levelFocusHeightKpc,
  levelTransitionKpc,
  distanceUncertainty,
  lightYears,
  parseDeepSpaceData,
  placeObjects,
  readableDistance,
  resolveObject,
  type LevelId,
  type PlacedObject,
} from '@/core/deepSpace';
import {
  DEEP_VISIT,
  DEEP_VISIT_ID,
  clampStep,
  displayName,
  distanceText,
  errorText,
  fillText,
  stepValues,
  type Formatter,
} from '@/core/deepSpaceVisit';
import type { DeepSkyFile } from '@/core/deepsky';
import {
  SPIRAL_ARMS,
  SPIRAL_REFERENCE,
  SPIRAL_STARS,
  SPIRAL_SUN_TO_CENTRE_KPC,
  armLabelPoint,
} from '@/core/spiralArms';
import {
  parseDeepSpaceAddress,
  serializeDeepSpaceAddress,
  solarIdentity,
  serializeStellarAddress,
} from '@/core/stellarPermalink';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { getLocale, onLocaleChange, t } from '@/i18n';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import Logger from '@/utils/Logger';
import { getAnnouncer } from './announcer';
import { claimHistory } from './permalink';
import { createScaleLadder, placeScaleLadder } from './scaleLadder';
import { SHEET_BELOW, SHORT_SCREEN } from './stellarScreen';
import { leaveByHistory, stateFromSolar, switchView } from './viewHistory';
import type { OverlayCoordinator } from './overlayCoordinator';
import {
  maskElements,
  restoreElements,
  type MaskedElement,
} from './stellarMask';
import { TYPE_KEYS } from './deepSkyTypes';
import './stellarView.css';
import './stellarVisit.css';
import './deepSpaceView.css';

export const DEEP_SKY_URL = '/assets/sky/deepsky.json';
const PICK_RADIUS_PX = 22;
const CLICK_MOVE_TOLERANCE = 5;
const KEY_ROTATE_RAD = (6 * Math.PI) / 180;
const KEY_ZOOM = 1.15;
const LEVEL_MS = 1800;
/** La direction d'ouverture de la caméra : au-dessus du plan galactique, de biais, jamais dans le plan. */
const HOME_DIRECTION: readonly [number, number, number] = (() => {
  const elevation = (28 * Math.PI) / 180;
  const azimuth = (38 * Math.PI) / 180;
  return [
    Math.cos(elevation) * Math.cos(azimuth),
    Math.sin(elevation),
    -Math.cos(elevation) * Math.sin(azimuth),
  ] as const;
})();

export interface DeepSpaceHost {
  animation: {
    setRenderOverride(render: ((delta: number) => void) | null): void;
  };
  renderer: THREE.WebGLRenderer;
  coordinator: OverlayCoordinator;
  /** Le catalogue du ciel profond déjà lu par la couche, s'il l'est : il n'est pas relu. */
  deepSky?: () => DeepSkyFile | null;
  /** La vue se ferme par « Voir dans le ciel » : l'observation d'origine reprend sur cet objet. */
  onReturnToSky?(designation: string): void;
  /** Bascule vers le voisinage solaire : l'adresse est déjà écrite, il reste à l'ouvrir. */
  switchTo?(target: 'neighbourhood'): void;
}

export interface DeepSpaceView {
  /**
   * Ouvre la vue. `focus` : un identifiant d'objet (`ngc-5139`, `m-13`). `fromAddress` : l'adresse la demande
   * (lien, Suivant) ; objet, niveau et étape s'y lisent, et aucune entrée d'historique n'est ajoutée.
   * `visit` : commence le parcours guidé à son premier arrêt.
   */
  open(focus?: string, fromAddress?: boolean, visit?: boolean): void;
  close(): void;
  readonly isOpen: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  id?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (id) node.id = id;
  return node;
}

const format: Formatter = {
  number: (value, digits) =>
    new Intl.NumberFormat(getLocale(), {
      maximumSignificantDigits: digits,
    }).format(value),
  fixed: (value, digits) =>
    new Intl.NumberFormat(getLocale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value),
};

function fact(label: string, value: string | HTMLElement): HTMLElement[] {
  const dt = el('dt');
  dt.textContent = label;
  const dd = el('dd');
  if (typeof value === 'string') dd.textContent = value;
  else dd.append(value);
  return [dt, dd];
}

/** Retire l'adresse de la vue (un lien qui la demandait sans pouvoir l'obtenir ne doit pas se rejouer). */
export function abandonDeepSpaceAddress(): void {
  const next = `${window.location.pathname}${serializeDeepSpaceAddress(window.location.search, null)}${window.location.hash}`;
  window.history.replaceState(null, '', next);
}

export async function setupDeepSpaceView(
  host: DeepSpaceHost,
  fetchImpl: typeof fetch = fetch
): Promise<DeepSpaceView | null> {
  let sky: DeepSkyFile | null = host.deepSky?.() ?? null;
  if (!sky) {
    try {
      const res = await fetchImpl(DEEP_SKY_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sky = (await res.json()) as DeepSkyFile;
      if (!Array.isArray(sky.objects) || sky.objects.length === 0)
        throw new Error('fichier vide');
    } catch (err) {
      Logger.warn('[deepSpaceView] ciel profond illisible', err);
      return null;
    }
  }
  const data = parseDeepSpaceData(distancesRaw);
  const { placed, missing } = placeObjects(data, sky.objects);
  if (missing.length > 0)
    Logger.warn('[deepSpaceView] objets du registre absents du ciel', missing);
  if (placed.length === 0) return null;
  // Les phrases de la vue sont hors démarrage : `t()` rendrait les clés brutes sans elles.
  await loadDeferredMessages();
  const centre = galacticCentreScene(data.galacticCentre.pc);

  interface Session {
    /** `silent` : la vue est remplacée par une autre, rien ne l'annonce. */
    close(viaHistory?: boolean, silent?: boolean): void;
    followAddress(address: ReturnType<typeof parseDeepSpaceAddress>): void;
  }
  let opened: Session | null = null;
  let baseAddress: string | null = null;
  let pushed = false;
  const here = (search = window.location.search): string =>
    `${window.location.pathname}${search}${window.location.hash}`;
  const solarNow = (): string =>
    solarIdentity(window.location.pathname, window.location.search);
  const write = (
    address: Parameters<typeof serializeDeepSpaceAddress>[1],
    how: 'push' | 'replace'
  ): void => {
    const next = here(
      serializeDeepSpaceAddress(window.location.search, address)
    );
    if (next === here()) return;
    if (how === 'push') window.history.pushState(stateFromSolar(), '', next);
    else window.history.replaceState(window.history.state, '', next);
  };

  // Retour et Suivant : la vue suit l'adresse ; le permalien solaire n'y touche pas quand seule la vue a changé.
  claimHistory((): boolean => {
    const address = parseDeepSpaceAddress(window.location.search);
    const viewOnly = baseAddress !== null && solarNow() === baseAddress;
    if (opened && !address) opened.close(true);
    else if (opened && address) opened.followAddress(address);
    else if (!opened && address) {
      // Ouvrir APRÈS que les autres vues ont répondu au même mouvement : elles rendent d'abord la boucle.
      queueMicrotask(() => {
        if (opened || !parseDeepSpaceAddress(window.location.search)) return;
        open(undefined, true);
        if (viewOnly && opened) pushed = true;
      });
    }
    return viewOnly;
  });

  function open(focus?: string, fromAddress = false, visit = false): void {
    if (opened) return;
    // Même garde que la vue du voisinage : l'adresse doit encore demander la vue à l'arrivée du module.
    if (fromAddress && !parseDeepSpaceAddress(window.location.search)) return;
    const refuse = (announce: string | null): void => {
      if (announce) getAnnouncer().announce(t(announce));
      if (fromAddress && parseDeepSpaceAddress(window.location.search))
        write(null, 'replace');
    };
    if (host.renderer.xr.isPresenting) return refuse(null);
    if (host.renderer.getContext().isContextLost())
      return refuse('ds.unavailable');
    const active =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    const opener: HTMLElement | null = active?.closest('#orbit-options')
      ? document.getElementById('settings-trigger')
      : active?.closest('.surface--info')
        ? document.getElementById('info-trigger')
        : active;
    host.coordinator.closeAll();
    const reduced = prefersReducedMotion();
    const canvas = host.renderer.domElement;
    const requested = fromAddress
      ? parseDeepSpaceAddress(window.location.search)
      : null;

    const scene = new DeepSpaceScene(
      placed,
      centre,
      window.innerWidth / Math.max(1, window.innerHeight)
    );
    let current = -1;
    let levelId: LevelId = 'near';
    // La visite : null (aucune), ou le rang de l'étape ; `paused` quand le visiteur l'a quittée sans fermer la vue.
    let visitStep: number | null = null;
    let visitPaused = false;
    let compare = -1;
    let addressLive = false;

    // ---- le DOM de la vue
    const root = el(
      'section',
      'stellar-view deep-space-view',
      'deep-space-view'
    );
    root.setAttribute('aria-labelledby', 'deep-space-title');
    const top = el('header', 'sv-top');
    const title = el('h2', 'sv-title', 'deep-space-title');
    const back = el('button', 'sv-button sv-back', 'deep-space-back');
    const reset = el('button', 'sv-button', 'deep-space-reset');
    const visitStart = el('button', 'sv-button', 'deep-space-visit-start');
    for (const b of [back, reset, visitStart]) b.type = 'button';
    top.append(title, back, reset, visitStart);
    const levelButtons = LEVELS.map((level) => {
      const b = el('button', 'sv-button ds-level');
      b.type = 'button';
      b.dataset['level'] = level.id;
      return b;
    });
    // Les niveaux sont des barreaux de la barre des échelles ; le Système solaire est le bouton « Retour ».
    const ladder = createScaleLadder({
      current: () => levelId,
      own: new Map(levelButtons.map((b) => [b.dataset['level'] as LevelId, b])),
      go: (rung) => {
        if (rung !== 'neighbourhood') return;
        const search = serializeStellarAddress(window.location.search, {});
        switchView(
          search,
          () => session.close(true, true),
          () => host.switchTo?.('neighbourhood')
        );
      },
    });
    ladder.element.id = 'deep-space-levels';
    const field = el('p', 'sv-scale sv-field', 'deep-space-field');
    const head = el('div', 'sv-head');
    head.append(top, field);
    const surface = el('div', 'sv-surface', 'deep-space-surface');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-describedby', 'deep-space-help');
    const help = el('p', 'sv-help', 'deep-space-help');
    const labels = el('div', 'sv-labels');
    labels.setAttribute('aria-hidden', 'true');
    const side = el('aside', 'sv-side');
    const visitBox = el('section', 'sv-visit ds-visit', 'deep-space-visit');
    visitBox.hidden = true;
    const listTitle = el('h3', 'sv-heading', 'deep-space-list-title');
    const list = el('ul', 'sv-list', 'deep-space-list');
    list.setAttribute('aria-labelledby', 'deep-space-list-title');
    const card = el('div', 'sv-card', 'deep-space-card');
    card.setAttribute('role', 'region');
    card.setAttribute('aria-labelledby', 'deep-space-card-title');
    const cardTitle = el('h3', 'sv-heading', 'deep-space-card-title');
    const facts = el('dl', 'exo-facts');
    const notes = el('div', 'sv-notes');
    const toSky = el('button', 'sv-button', 'deep-space-to-sky');
    toSky.type = 'button';
    toSky.hidden = true;
    card.append(cardTitle, facts, notes, toSky);
    const symbolicNote = el('p', 'sv-note sv-symbolic');
    const armsNote = el('p', 'sv-note', 'deep-space-arms');
    const frameNote = el('p', 'sv-note sv-frame');
    side.append(
      visitBox,
      listTitle,
      list,
      card,
      armsNote,
      symbolicNote,
      frameNote
    );
    root.append(surface, labels, head, help, side);
    document.body.append(root);

    const toMask: Element[] = [];
    for (const child of Array.from(document.body.children)) {
      if (
        child === root ||
        child === canvas ||
        /^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(child.tagName) ||
        child.hasAttribute('aria-live') ||
        child.classList.contains('sr-only') ||
        child.hasAttribute('data-stellar-hidden')
      )
        continue;
      toMask.push(child);
    }
    const inert: MaskedElement[] = maskElements(toMask);
    document.body.classList.add('stellar-view-active');

    // ---- la caméra et les contrôles (sur la surface, jamais sur le canevas solaire)
    const controls = new OrbitControls(scene.camera, surface);
    controls.target.set(0, 0, 0);
    controls.enableDamping = !reduced;
    controls.dampingFactor = 0.12;
    controls.screenSpacePanning = true;
    controls.minDistance = 0.004;
    controls.maxDistance = levelCameraKpc(LEVELS[LEVELS.length - 1]!) * 3;
    let transition: {
      t0: number;
      from: number;
      to: number;
      direction: THREE.Vector3;
    } | null = null;
    const direction = (): THREE.Vector3 => {
      // La caméra démarre à l'origine : sans direction encore posée, on part de l'angle d'ouverture (un vecteur nul
      // normalisé reste nul et la caméra s'écraserait sur le Soleil).
      const offset = scene.camera.position.clone().sub(controls.target);
      return offset.lengthSq() < 1e-12
        ? new THREE.Vector3(...HOME_DIRECTION)
        : offset.normalize();
    };
    const placeCamera = (distance: number, dir?: THREE.Vector3): void => {
      const d = dir ?? new THREE.Vector3(...HOME_DIRECTION);
      controls.target.set(0, levelFocusHeightKpc(distance), 0);
      scene.camera.position.copy(controls.target).addScaledVector(d, distance);
      scene.fitClipping(distance);
      controls.update();
    };
    const endTransition = (): void => {
      if (!transition) return;
      const { to, direction: dir } = transition;
      transition = null;
      controls.enabled = true;
      placeCamera(to, dir);
    };

    /** Change d'échelle : un recul géométrique de la caméra (interruptible), ou un saut sous mouvement réduit. */
    const setLevel = (id: LevelId, animate = true): void => {
      const level = levelById(id);
      const changed = id !== levelId;
      levelId = id;
      scene.setLevel(level);
      armsNote.hidden = id !== 'galaxy';
      root.dataset['level'] = id;
      levelButtons.forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset['level'] === id))
      );
      ladder.render();
      // Un écran étroit (téléphone, portrait) voit moins de largeur : on recule d'autant pour que le dernier cercle reste dans le champ.
      const target =
        levelCameraKpc(level) * Math.max(1, 1 / (scene.camera.aspect * 1.1));
      const dir = direction();
      if (!changed && !transition) {
        placeCamera(target, dir);
      } else if (reduced || !animate) {
        transition = null;
        controls.enabled = true;
        placeCamera(target, dir);
      } else {
        const from = scene.camera.position.distanceTo(controls.target);
        transition = {
          t0: performance.now(),
          from,
          to: target,
          direction: dir,
        };
        controls.enabled = false;
      }
      buildLabels();
      if (changed)
        getAnnouncer().announce(
          t('ds.level.announce', { name: t(`ds.level.${id}`) })
        );
      syncAddress();
    };

    // ---- les textes, réécrits au changement de langue
    const uncertaintyPc = (d: PlacedObject['distance']): number => {
      const u = distanceUncertainty(d);
      return Math.min(u.plusPc, u.minusPc);
    };
    const objectDistanceText = (o: PlacedObject): string =>
      distanceText(o.distance.pc, format);
    const render = (): void => {
      title.textContent = t('ds.title');
      back.textContent = t('ds.back');
      reset.textContent = t('ds.reset');
      visitStart.textContent = t('ds.visit.start');
      ladder.render();
      levelButtons.forEach((b) => {
        b.textContent = t(`ds.level.${b.dataset['level'] as LevelId}`);
      });
      help.textContent = t('ds.help');
      surface.setAttribute('aria-label', t('ds.title'));
      listTitle.textContent = t('ds.list');
      cardTitle.textContent = t('ds.selected');
      symbolicNote.textContent = t('ds.symbolic');
      const source = el('a');
      source.href = `https://doi.org/${SPIRAL_REFERENCE.doi}`;
      source.rel = 'noopener noreferrer';
      source.target = '_blank';
      source.textContent = t('ds.card.referenceValue', {
        authors: SPIRAL_REFERENCE.authors,
        year: String(SPIRAL_REFERENCE.year),
        doi: SPIRAL_REFERENCE.doi,
      });
      armsNote.replaceChildren(
        `${t('ds.arms.note', {
          stars: String(SPIRAL_STARS),
          centre: format.fixed(SPIRAL_SUN_TO_CENTRE_KPC, 2),
        })} `,
        source
      );
      frameNote.textContent = t('ds.frame');
      toSky.textContent = t('ds.backSky');
      list.replaceChildren(
        ...placed.flatMap((o, i) => {
          const item = el('li');
          const button = el('button', 'sv-star');
          button.type = 'button';
          button.dataset['index'] = String(i);
          button.dataset['slug'] = o.slug;
          button.setAttribute('aria-pressed', String(i === current));
          button.textContent = t('ds.listItem', {
            name: displayName(o),
            distance: objectDistanceText(o),
          });
          button.addEventListener('click', () => select(i));
          item.append(button);
          if (placed[i - 1]?.level === o.level) return [item];
          // Un titre à chaque changement d'échelle : à soixante lignes, la liste nue ne se lit plus.
          const heading = el('li', 'ds-list-level');
          heading.textContent = t(`ds.level.${o.level}`);
          return [heading, item];
        })
      );
      renderCard();
      renderField(true);
      renderVisit();
      buildLabels();
    };

    // ---- l'échelle lue : la largeur du champ au niveau du Soleil
    let fieldAt = 0;
    let fieldText = '';
    const renderField = (force = false): void => {
      const now = performance.now();
      if (!force && now - fieldAt < 100) return;
      fieldAt = now;
      // La profondeur du Soleil le long du regard : la visée peut être au-dessus de lui.
      const distance = Math.max(
        0,
        -scene.camera.position.dot(
          scene.camera.getWorldDirection(new THREE.Vector3())
        )
      );
      const widthKpc =
        2 *
        distance *
        Math.tan((scene.camera.fov * Math.PI) / 360) *
        scene.camera.aspect;
      const widthPc = widthKpc * PC_PER_KPC;
      const text = t('ds.field', {
        value: distanceText(widthPc, format),
        ly: format.number(lightYears(widthPc), 3),
      });
      if (text !== fieldText) {
        fieldText = text;
        field.textContent = text;
      }
    };

    // ---- la fiche de l'objet choisi
    function renderCard(): void {
      toSky.hidden = current < 0 || !host.onReturnToSky;
      if (current < 0) {
        facts.replaceChildren();
        notes.textContent = t('ds.noSelection');
        return;
      }
      const o = placed[current]!;
      const d = o.distance;
      const ref = data.references[d.ref]!;
      const link = el('a');
      link.href = `https://doi.org/${ref.doi}`;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      link.textContent = t('ds.card.referenceValue', {
        authors: ref.authors,
        year: String(ref.year),
        doi: ref.doi,
      });
      const typeKey = TYPE_KEYS[o.sky[3]];
      cardTitle.textContent = displayName(o);
      facts.replaceChildren(
        ...fact(t('deep.card.designation'), o.designation),
        ...fact(typeKey ? t(typeKey) : o.sky[3], o.sky[4] ?? ''),
        ...fact(
          t('ds.card.direction'),
          t('ds.card.directionValue', {
            l: format.fixed(o.l, 2),
            b: format.fixed(o.b, 2),
          })
        ),
        ...(o.sky[8] !== null
          ? fact(
              t('ds.card.apparent'),
              t('ds.card.apparentValue', {
                arcmin: format.number(o.sky[8], 3),
                moons: format.fixed(o.moons ?? 0, 1),
              })
            )
          : []),
        ...fact(
          t('ds.card.distance'),
          t('ds.card.distanceValue', {
            distance: distanceText(d.pc, format, uncertaintyPc(d)),
            err: errorText(o.distance, format),
            ly: format.number(lightYears(d.pc), 3),
          })
        ),
        ...fact(t('ds.card.nature'), t(`ds.nature.${d.nature}`)),
        ...fact(t('ds.card.method'), t(`ds.method.${d.method}`)),
        ...fact(t('ds.card.applies'), t(`ds.of.${d.of}`)),
        ...(o.extentPc !== null
          ? fact(t('ds.card.extent'), distanceText(o.extentPc, format))
          : []),
        ...(d.lineOfSightDepthPc
          ? fact(
              t('ds.card.depth'),
              (() => {
                const r = readableDistance(d.lineOfSightDepthPc);
                return t('ds.card.depthValue', {
                  value: format.fixed(r.value, 0),
                  unit: r.unit,
                });
              })()
            )
          : []),
        ...fact(t('ds.card.reference'), link)
      );
      const lines = [t('ds.card.skyOnly')];
      if (o.extentPc !== null) lines.push(t('ds.card.extentNote'));
      if (d.errMeaning === 'unspecified')
        lines.push(t('ds.card.errUnspecified'));
      lines.push(t('ds.card.read', { date: data.readOn }));
      notes.replaceChildren(
        ...lines.map((line) => {
          const p = el('p', 'sv-note');
          p.textContent = line;
          return p;
        })
      );
    }

    function select(index: number, announce = true): void {
      current = index;
      scene.setSelected(index);
      list
        .querySelectorAll<HTMLButtonElement>('button.sv-star')
        .forEach((b) =>
          b.setAttribute(
            'aria-pressed',
            String(Number(b.dataset['index']) === index)
          )
        );
      root.dataset['selected'] = index >= 0 ? placed[index]!.slug : '';
      if (index >= 0 && placed[index]!.level !== levelId)
        setLevel(placed[index]!.level);
      renderCard();
      layout();
      buildLabels();
      if (announce && index >= 0)
        getAnnouncer().announce(
          t('ds.selectedAnnounce', {
            name: displayName(placed[index]!),
            distance: objectDistanceText(placed[index]!),
          })
        );
      syncAddress();
    }

    // ---- les noms : le Soleil, le centre galactique, les objets du niveau, les cercles d'échelle
    interface Label {
      el: HTMLElement;
      priority: number;
      point(): [number, number, number];
      width: number;
    }
    let labelItems: Label[] = [];
    function buildLabels(): void {
      labels.replaceChildren();
      labelItems = [];
      const add = (
        text: string,
        className: string,
        priority: number,
        point: () => [number, number, number]
      ): void => {
        const node = el('span', `sv-label ${className}`);
        node.textContent = text;
        node.style.display = 'none';
        labels.append(node);
        labelItems.push({ el: node, priority, point, width: 0 });
      };
      add(t('ds.sun'), 'sv-label--sun', 100, () => [0, 0, 0]);
      if (scene.currentLevel.id === 'galaxy') {
        for (const arm of SPIRAL_ARMS)
          add(t(`ds.arm.${arm.id}`), 'sv-label--arm', 75, () =>
            armLabelPoint(arm)
          );
        add(
          t('ds.centre', {
            distance: distanceText(data.galacticCentre.pc, format),
          }),
          'sv-label--axis',
          80,
          () => centre
        );
      }
      placed.forEach((o, i) => {
        if (!scene.isShown(i)) return;
        const text = `${displayName(o)} · ${objectDistanceText(o)}`;
        add(
          text,
          `sv-label--star${i === compare ? ' ds-label--compare' : ''}`,
          i === current ? 90 : i === compare ? 70 : 60 - i,
          () => scene.positionOf(i)
        );
      });
      for (const pc of scene.currentLevel.ringsPc) {
        const r = readableDistance(pc);
        add(
          t('ds.ring', { value: format.fixed(r.value, 0), unit: r.unit }),
          'sv-label--ring',
          10,
          () => [0, 0, pc / PC_PER_KPC]
        );
      }
      labelItems.sort((a, b) => b.priority - a.priority);
    }
    let boxes: DOMRect[] = [];
    let boxesAt = -Infinity;
    const obstacles = (): DOMRect[] => {
      const now = performance.now();
      if (now - boxesAt < 250) return boxes;
      boxesAt = now;
      boxes = [...head.children, help, side]
        .map((node) => node.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      return boxes;
    };
    const updateLabels = (): void => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const placedBoxes: Array<{ x: number; y: number; w: number }> = [];
      const covered = obstacles();
      for (const item of labelItems) {
        const s = scene.projectVector(item.point(), width, height);
        let visible = false;
        if (s && s.x > 0 && s.x < width && s.y > 60 && s.y < height) {
          if (item.el.style.display === 'none') item.el.style.display = '';
          if (item.width === 0) item.width = item.el.offsetWidth || 90;
          for (const y of [s.y + 16, s.y - 16]) {
            const clash = placedBoxes.some(
              (p) =>
                Math.abs(p.x - s.x) < (p.w + item.width) / 2 + 6 &&
                Math.abs(p.y - y) < 18
            );
            if (clash) continue;
            const left = s.x - item.width / 2;
            const under = covered.some(
              (r) =>
                left < r.right &&
                left + item.width > r.left &&
                y - 8 < r.bottom &&
                y + 8 > r.top
            );
            if (under) continue;
            placedBoxes.push({ x: s.x, y, w: item.width });
            item.el.style.transform = `translate(${Math.round(s.x - item.width / 2)}px, ${Math.round(y - 8)}px)`;
            item.el.dataset['sx'] = String(Math.round(s.x));
            item.el.dataset['sy'] = String(Math.round(s.y));
            visible = true;
            break;
          }
        }
        item.el.style.display = visible ? '' : 'none';
      }
    };

    // ---- le parcours guidé : les mêmes arrêts que `DEEP_VISIT`, les nombres lus dans les données
    const visitProgress = el('p', 'sv-visit-progress');
    const visitHeading = el(
      'h3',
      'sv-heading sv-visit-title',
      'deep-space-visit-title'
    );
    visitBox.setAttribute('aria-labelledby', 'deep-space-visit-title');
    const visitText = el('p', 'sv-visit-body');
    const kinds = el('details', 'sv-visit-reading');
    const kindsTitle = el('summary');
    const kindsList = el('ul', 'sv-visit-reading-list');
    kinds.append(kindsTitle, kindsList);
    const visitNav = el('div', 'sv-visit-nav');
    const prev = el('button', 'sv-button');
    const next = el('button', 'sv-button sv-button--primary');
    const leave = el('button', 'sv-button');
    for (const b of [prev, next, leave]) b.type = 'button';
    visitNav.append(prev, next, leave);
    const pausedText = el('p', 'sv-visit-body');
    const resume = el('button', 'sv-button sv-button--primary');
    resume.type = 'button';
    const runningBox = el('div', 'sv-visit-running');
    runningBox.append(visitProgress, visitHeading, visitText, kinds, visitNav);
    const pausedBox = el('div', 'sv-visit-paused');
    pausedBox.append(pausedText, resume);
    visitBox.append(runningBox, pausedBox);
    function renderVisit(): void {
      // Les boutons portent leur nom même quand le parcours est fermé : jamais un contrôle sans nom dans le DOM.
      prev.textContent = t('ds.visit.prev');
      next.textContent = t('ds.visit.next');
      leave.textContent = t('ds.visit.leave');
      resume.textContent = t('ds.visit.resume');
      kindsTitle.textContent = t('ds.visit.kinds');
      visitBox.hidden = visitStep === null;
      if (visitStep === null) return;
      runningBox.hidden = visitPaused;
      pausedBox.hidden = !visitPaused;
      pausedText.textContent = t('ds.visit.paused');
      resume.textContent = t('ds.visit.resume');
      if (visitPaused) return;
      const step = DEEP_VISIT[visitStep]!;
      let body: string;
      try {
        body = fillText(
          t(`ds.visit.s.${step.id}.body`),
          stepValues(step, placed, format)
        );
      } catch (error) {
        // Un emplacement sans valeur ne s'affiche jamais « {x} » : la visite le dit et s'arrête là.
        Logger.warn('[deepSpaceView] étape de parcours illisible', error);
        body = t('ds.unavailable');
      }
      visitProgress.textContent = t('ds.visit.progress', {
        n: String(visitStep + 1),
        total: String(DEEP_VISIT.length),
      });
      visitHeading.textContent = t(`ds.visit.s.${step.id}.title`);
      visitText.textContent = body;
      kindsTitle.textContent = t('ds.visit.kinds');
      kindsList.replaceChildren(
        ...(
          ['catalogued', 'measured', 'computed', 'illustrative'] as const
        ).map((kind) => {
          const li = el('li');
          li.textContent = t(`ds.visit.kind.${kind}`);
          return li;
        })
      );
      prev.textContent = t('ds.visit.prev');
      next.textContent = t('ds.visit.next');
      leave.textContent = t('ds.visit.leave');
      prev.disabled = visitStep === 0;
      next.disabled = visitStep === DEEP_VISIT.length - 1;
    }
    function goStep(rank: number): void {
      const step = DEEP_VISIT[clampStep(rank)]!;
      visitStep = clampStep(rank);
      visitPaused = false;
      const index = placed.findIndex((p) => p.designation === step.focus);
      compare = step.compare
        ? placed.findIndex((p) => p.designation === step.compare)
        : -1;
      if (placed[index]!.level !== step.level || levelId !== step.level)
        setLevel(step.level);
      select(index, false);
      renderVisit();
      layout();
      getAnnouncer().announce(t(`ds.visit.s.${step.id}.title`));
      syncAddress();
    }
    prev.addEventListener('click', () => goStep((visitStep ?? 0) - 1));
    next.addEventListener('click', () => goStep((visitStep ?? 0) + 1));
    leave.addEventListener('click', () => {
      visitPaused = true;
      compare = -1;
      renderVisit();
      buildLabels();
      resume.focus();
    });
    resume.addEventListener('click', () => goStep(visitStep ?? 0));
    visitStart.addEventListener('click', () => goStep(0));

    // ---- l'adresse suit l'observation, une fois l'entrée posée
    function syncAddress(): void {
      if (!addressLive) return;
      write(
        {
          obj: current >= 0 ? placed[current]!.slug : undefined,
          level: levelId,
          ...(visitStep !== null && !visitPaused
            ? { visit: DEEP_VISIT_ID, step: visitStep }
            : {}),
        },
        'replace'
      );
    }

    // ---- les gestes : clic sur un point, clavier
    let start: { id: number; x: number; y: number } | null = null;
    const pick = (clientX: number, clientY: number): number => {
      const rect = surface.getBoundingClientRect();
      let best = -1;
      let bestDistance = PICK_RADIUS_PX;
      placed.forEach((_, i) => {
        if (!scene.isShown(i)) return;
        const s = scene.projectVector(
          scene.positionOf(i),
          rect.width,
          rect.height
        );
        if (!s) return;
        const dist = Math.hypot(
          s.x + rect.left - clientX,
          s.y + rect.top - clientY
        );
        if (dist < bestDistance) {
          bestDistance = dist;
          best = i;
        }
      });
      return best;
    };
    surface.addEventListener('pointerdown', (event) => {
      endTransition();
      if (!event.isPrimary || event.button !== 0) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    surface.addEventListener('pointerup', (event) => {
      if (!start || event.pointerId !== start.id) return;
      const from = start;
      start = null;
      if (
        Math.hypot(event.clientX - from.x, event.clientY - from.y) >
        CLICK_MOVE_TOLERANCE
      )
        return;
      const hit = pick(event.clientX, event.clientY);
      if (hit >= 0) select(hit);
    });
    surface.addEventListener('wheel', endTransition, { passive: true });
    const orbit = (dAzimuth: number, dPolar: number): void => {
      const offset = scene.camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += dAzimuth;
      spherical.phi = Math.max(
        0.05,
        Math.min(Math.PI - 0.05, spherical.phi + dPolar)
      );
      scene.camera.position
        .copy(controls.target)
        .add(offset.setFromSpherical(spherical));
      controls.update();
    };
    const zoom = (factor: number): void => {
      const offset = scene.camera.position.clone().sub(controls.target);
      const next = Math.max(
        controls.minDistance,
        Math.min(controls.maxDistance, offset.length() * factor)
      );
      scene.camera.position.copy(controls.target).add(offset.setLength(next));
      scene.fitClipping(next);
      controls.update();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        session.close();
        return;
      }
      if (event.target instanceof HTMLElement && event.target !== surface) {
        // Les touches de la vue ne volent ni un champ de saisie ni un bouton : seule la surface les prend.
        if (!(event.key === 'Home' && event.target === root)) return;
      }
      switch (event.key) {
        case 'ArrowLeft':
          endTransition();
          orbit(-KEY_ROTATE_RAD, 0);
          break;
        case 'ArrowRight':
          endTransition();
          orbit(KEY_ROTATE_RAD, 0);
          break;
        case 'ArrowUp':
          endTransition();
          orbit(0, -KEY_ROTATE_RAD);
          break;
        case 'ArrowDown':
          endTransition();
          orbit(0, KEY_ROTATE_RAD);
          break;
        case '+':
        case '=':
          endTransition();
          zoom(1 / KEY_ZOOM);
          break;
        case '-':
          endTransition();
          zoom(KEY_ZOOM);
          break;
        case 'Home':
          setLevel(levelId, false);
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    root.addEventListener('keydown', onKey);
    back.addEventListener('click', () => session.close());
    reset.addEventListener('click', () => setLevel(levelId, false));
    levelButtons.forEach((b) =>
      b.addEventListener('click', () => {
        compare = -1;
        setLevel(b.dataset['level'] as LevelId);
      })
    );
    toSky.addEventListener('click', () => {
      if (current < 0) return;
      const designation = placed[current]!.designation;
      session.close();
      host.onReturnToSky?.(designation);
    });

    // ---- la boucle : un rendu de remplacement ; la simulation solaire est figée
    // Le cadrage : le centre de la zone libre (bandeau et volet exclus) reçoit le Soleil. Réévalué à chaque
    // changement du volet (objet choisi, étape) : sa hauteur change sur téléphone.
    function layout(): void {
      const w = window.innerWidth;
      const h = window.innerHeight;
      scene.resize(w, h);
      const sheet = side.getBoundingClientRect();
      const bar = head.getBoundingClientRect();
      const phone = window.matchMedia(SHEET_BELOW).matches;
      // Téléphone couché : comme le voisinage (`ui/stellarView.ts`), la scène se centre sous l'en-tête.
      const short = window.matchMedia(SHORT_SCREEN).matches;
      const free = phone
        ? { x0: 0, x1: w, y0: bar.bottom + 8, y1: sheet.top - 8 }
        : { x0: 0, x1: sheet.left - 8, y0: short ? bar.bottom : 0, y1: h };
      const dx = Math.round((free.x0 + free.x1) / 2 - w / 2);
      const dy = Math.round((free.y0 + free.y1) / 2 - h / 2);
      scene.setFraming(w, h, dx, dy);
      boxesAt = -Infinity;
    }
    const resize = (): void => layout();
    window.addEventListener('resize', resize);
    host.animation.setRenderOverride(() => {
      if (transition) {
        const p = (performance.now() - transition.t0) / LEVEL_MS;
        if (p >= 1) endTransition();
        else {
          const d = levelTransitionKpc(transition.from, transition.to, p);
          placeCamera(d, transition.direction);
        }
      } else controls.update();
      scene.fitClipping(scene.camera.position.distanceTo(controls.target));
      scene.render(host.renderer);
      updateLabels();
      renderField();
    });
    const unplaceLadder = placeScaleLadder(
      ladder.element,
      head,
      field,
      side,
      () => layout()
    );
    const unlocale = onLocaleChange(() => {
      void loadDeferredMessages().then(render);
    });

    let closed = false;
    const session: Session = {
      close(viaHistory = false, silent = false) {
        if (closed) return;
        closed = true;
        // D'abord rendre la boucle à la scène solaire, puis libérer la scène et les contrôles, le DOM, le focus.
        host.animation.setRenderOverride(null);
        window.removeEventListener('resize', resize);
        unplaceLadder();
        unlocale?.();
        controls.dispose();
        scene.dispose();
        root.remove();
        document.body.classList.remove('stellar-view-active');
        restoreElements(inert);
        opened = null;
        const wasPushed = pushed;
        pushed = false;
        if (!viaHistory)
          leaveByHistory(wasPushed, () => write(null, 'replace'));
        (opener && document.contains(opener) ? opener : canvas).focus?.();
        if (!silent) getAnnouncer().announce(t('st.closed'));
      },
      followAddress(address) {
        if (!address) return;
        const wanted = address.obj ? resolveObject(placed, address.obj) : null;
        addressLive = false;
        if (address.level) setLevel(address.level, false);
        if (wanted) select(placed.indexOf(wanted), false);
        if (address.visit === DEEP_VISIT_ID) goStep(clampStep(address.step));
        addressLive = true;
      },
    };

    // ---- l'arrivée
    opened = session;
    render();
    layout();
    // Le niveau d'ouverture : celui de l'objet demandé, celui de l'adresse, sinon la Voie lactée.
    const wanted =
      (requested?.obj ?? focus)
        ? resolveObject(placed, requested?.obj ?? focus ?? '')
        : null;
    if ((requested?.obj ?? focus) && !wanted)
      getAnnouncer().announce(t('ds.unknownObject'));
    setLevel(requested?.level ?? wanted?.level ?? 'galaxy', false);
    if (wanted) select(placed.indexOf(wanted), false);
    if (requested?.visit === DEEP_VISIT_ID) goStep(clampStep(requested.step));
    else if (visit) goStep(0);
    baseAddress = solarNow();
    addressLive = true;
    const address = {
      obj: current >= 0 ? placed[current]!.slug : undefined,
      level: levelId,
      ...(visitStep !== null && !visitPaused
        ? { visit: DEEP_VISIT_ID, step: visitStep }
        : {}),
    };
    if (fromAddress) {
      pushed = false;
      write(address, 'replace');
    } else {
      pushed = true;
      write(address, 'push');
    }
    getAnnouncer().announce(t('ds.opened'));
    (visitStep !== null ? next : back).focus();
    ladder.takeFocus();
  }

  return {
    open,
    close: () => opened?.close(),
    get isOpen() {
      return opened !== null;
    },
  };
}
