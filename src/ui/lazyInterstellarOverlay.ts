/**
 * LA COUCHE DES OBJETS INTERSTELLAIRES, CHARGÉE QUAND ELLE A QUELQUE CHOSE À PEINDRE (GAL-ENGINE-ADAPTIVE-002, AC4).
 *
 * `ui/interstellarOverlay` (marqueurs, noms, hyperboles, échantillonnage des trajectoires) pesait dans le démarrage
 * alors que, par défaut, elle ne peint RIEN : les trois objets sont masqués, aucun n'est sélectionné, aucune
 * trajectoire n'est tracée (`ui/defaultDisplay`). Cette façade tient la place au démarrage : même contrat que la
 * couche (`InterstellarLayer`), même canevas publié (identifiant, taille, attributs `data-*` que les gardes et les
 * lecteurs d'écran lisent), et le calcul « dormant » qui épargne au service Horizons les 701 Ko de 1I (règle
 * `dormantInterstellarNames`, la MÊME que celle de la couche). La vraie couche n'est chargée qu'au premier besoin :
 * un objet montré, sélectionné ou dont la trajectoire est demandée.
 *
 * Elle rejoue alors l'état reçu (source des positions, occultation, noms masqués, trajectoires, cible, activité)
 * dans l'ordre, retire le canevas de remplacement, et délègue tout ensuite. Un chargement qui échoue se retente au
 * prochain changement d'intention (un objet de plus demandé), jamais à chaque image ; la couche réelle n'est jamais créée deux fois.
 */
import type * as THREE from 'three';
import type { LabelSpace } from '@/core/labelSpace';
import type { ScreenOcclusion } from '@/core/screenOcclusion';
import {
  INTERSTELLAR_OBJECTS,
  dormantInterstellarNames,
  interstellarWindow,
} from '@/config/interstellar';
import Logger from '@/utils/Logger';
import type { InstrumentVisibility } from './orbitOptions';
import type {
  InterstellarOverlay,
  TrajectorySource,
} from './interstellarOverlay';

/** Ce que `MainSolarSystemApp` demande à la couche : celle-ci et sa façade l'implémentent. */
export interface InterstellarLayer extends InstrumentVisibility {
  setTrajectoryNames(names: ReadonlySet<string>): void;
  setPositionSource(source: TrajectorySource): void;
  setOcclusion(occlusion: ScreenOcclusion | null): void;
  setTarget(name: string | null): void;
  setActive(active: boolean): void;
  mount(parent?: HTMLElement): void;
  markerAt(x: number, y: number, radius?: number): string | null;
  update(
    camera: THREE.PerspectiveCamera,
    date: Date,
    morph: number,
    space?: LabelSpace | null
  ): void;
}

const NAMES = INTERSTELLAR_OBJECTS.map((object) => object.name);
const WINDOWS = INTERSTELLAR_OBJECTS.map(interstellarWindow);

export function createLazyInterstellarOverlay(): InterstellarLayer {
  let real: InterstellarOverlay | null = null;
  let loading: Promise<void> | null = null;
  /** Échec du chargement : pas de nouvelle tentative avant un changement d'état pertinent (pas de rafale par image). */
  let failedAt: string | null = null;
  let parent: HTMLElement | null = null;
  let source: TrajectorySource | null = null;
  let occlusion: ScreenOcclusion | null = null;
  let active = false;
  let target: string | null = null;
  let hidden: ReadonlySet<string> = new Set();
  let hiddenLabels: ReadonlySet<string> = new Set();
  let paths: ReadonlySet<string> = new Set();

  // Le canevas de remplacement : mêmes identifiant, taille et attributs que la couche réelle au repos.
  const stub = document.createElement('canvas');
  stub.id = 'interstellar-overlay';
  stub.dataset['markers'] = '0';
  stub.dataset['paths'] = '0';
  stub.dataset['measuredPaths'] = '0';
  stub.dataset['tracks'] = String(NAMES.length);
  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    stub.width = Math.round(window.innerWidth * dpr);
    stub.height = Math.round(window.innerHeight * dpr);
  };

  const scene = () => ({ hidden, target, paths });
  const syncDormant = (): void =>
    source?.setDormant?.(dormantInterstellarNames(NAMES, scene()));
  /** Quelque chose serait peint ou demandé : un objet non dormant (montré, sélectionné ou tracé). */
  const needed = (): boolean =>
    dormantInterstellarNames(NAMES, scene()).size < NAMES.length;

  /** L'intention pertinente : les objets non dormants (montrés, sélectionnés ou tracés). */
  const intention = (): string =>
    [...dormantInterstellarNames(NAMES, scene())].sort().join('|');

  const load = (): void => {
    if (real || loading) return;
    // Un échec n'est retenté que si l'intention a changé depuis (nouvel objet demandé).
    if (failedAt !== null && failedAt === intention()) return;
    loading = import('./interstellarOverlay')
      .then(({ InterstellarOverlay: Overlay }) => {
        const layer = new Overlay();
        // Ordre de la couche d'origine : source, occultation, réglages, cible, puis le canevas et l'activité.
        if (source) layer.setPositionSource(source);
        layer.setOcclusion(occlusion);
        layer.setHiddenNames(hidden);
        layer.setHiddenLabelNames(hiddenLabels);
        layer.setTrajectoryNames(paths);
        layer.setTarget(target);
        window.removeEventListener('resize', resize);
        stub.remove();
        layer.mount(parent ?? document.body);
        layer.setActive(active);
        real = layer;
      })
      .catch((error: unknown) => {
        failedAt = intention();
        Logger.warn(`[Interstellaires] couche indisponible : ${String(error)}`);
      })
      .finally(() => {
        loading = null;
      });
  };
  // Les setters ne font que tenir le calcul des dormants à jour ; la DÉCISION de charger se prend à l'image
  // (`update`), une fois le tableau des réglages appliqué : au démarrage la source arrive AVANT les noms masqués,
  // et charger dans le setter chargerait à tort la couche pour un état transitoire.
  const changed = (): void => {
    if (!real) syncDormant();
  };

  return {
    mount(host = document.body) {
      parent = host;
      host.append(stub);
      resize();
      window.addEventListener('resize', resize, { passive: true });
    },
    setPositionSource(next) {
      source = next;
      if (real) real.setPositionSource(next);
      else changed();
    },
    setOcclusion(next) {
      occlusion = next;
      real?.setOcclusion(next);
    },
    setActive(next) {
      active = next;
      stub.classList.toggle('is-visible', next);
      real?.setActive(next);
    },
    setTarget(name) {
      if (target === name) return;
      target = name;
      if (real) real.setTarget(name);
      else changed();
    },
    setHiddenNames(names) {
      hidden = new Set(names);
      if (real) real.setHiddenNames(names);
      else changed();
    },
    setHiddenLabelNames(names) {
      hiddenLabels = new Set(names);
      real?.setHiddenLabelNames(names);
    },
    setTrajectoryNames(names) {
      paths = new Set(names);
      if (real) real.setTrajectoryNames(names);
      else changed();
    },
    markerAt: (x, y, radius) => real?.markerAt(x, y, radius) ?? null,
    update(camera, date, morph, space = null) {
      if (real) {
        real.update(camera, date, morph, space);
        return;
      }
      if (needed()) load();
      // Au repos : les objets dont la fenêtre contient la date (ce que la couche réelle publie comme `tracks`).
      const now = date.getTime();
      const tracks = WINDOWS.filter(
        (w) => now >= w.from.getTime() && now <= w.to.getTime()
      ).length;
      if (stub.dataset['tracks'] !== String(tracks))
        stub.dataset['tracks'] = String(tracks);
    },
  };
}
