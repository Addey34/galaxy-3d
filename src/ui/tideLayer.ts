/**
 * COUCHE DES MARÉES (lot 7, 2026-12-30). Éteinte au départ. Un seul fichier, livré avec l'application et demandé au
 * premier clic ; ensuite tout se calcule ici, pour n'importe quelle date de 1900 à 2100, sans réseau
 * (`core/tides`). En accélérant le temps, on voit les ondes tourner autour de points où la mer ne bouge pas.
 */
import type * as THREE from 'three';
import tideModel from '@/config/tideModel.json';
import {
  createTideMap,
  decodeTides,
  tideCandidate,
  tideHeights,
  tideLegendCss,
  TIDE_LEGEND_M,
  TIDE_STEP_MS,
  tideStep,
  type TideModel,
} from '@/core/tides';
import type { MeteoLayerDiagnostics } from '@/core/meteoDiagnostics';
import { intlLocale } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import {
  createLoadStateRelay,
  createResolvedRelay,
  getEarth,
  type WeatherLayerHandle,
} from './earthLayer';
import { createMeteoDataTexture } from './meteoTexture';

/** Le mesh des cartes de donnée, partagé avec les températures : le panneau les rend exclusives. */
const TARGET = 'thermal';

/** Entre deux calculs quand le temps file : quatre cartes par seconde au plus. */
const REPAINT_MS = 250;

const bound = (metres: number): string =>
  `${new Intl.NumberFormat(intlLocale(), { signDisplay: 'always' }).format(metres)} m`;

export function setupTideLayer(api: PublicAPI): WeatherLayerHandle | null {
  const earth = getEarth(api, 'TideLayer');
  if (!earth) return null;

  const relay = createResolvedRelay();
  const loadState = createLoadStateRelay();
  let phase: MeteoLayerDiagnostics['phase'] = 'idle';
  let wanted = false;
  let request: AbortController | null = null;
  let model: TideModel | null = null;
  let map: ReturnType<typeof createTideMap> | null = null;
  let heights: Float32Array<ArrayBuffer> | undefined;
  let texture: THREE.DataTexture | null = null;
  let shown = false;
  let painted: number | null = null;
  let lastPaint = -Infinity;
  let announced = '';

  const setPhase = (next: MeteoLayerDiagnostics['phase']): void => {
    phase = next;
    loadState.push(next);
  };

  const hide = (): void => {
    if (!shown) return;
    shown = false;
    earth.restoreLayerMaterial(TARGET);
    earth.setLayerVisible(TARGET, false);
  };

  const sync = (): void => {
    if (!wanted || !model || !map) return;
    const scene = api.orbitalMechanics.simulationDate;
    const step = tideStep(scene);
    const candidate = tideCandidate(scene);
    const key = step === null ? candidate.realDate.slice(0, 10) : candidate.id;
    if (key !== announced) {
      announced = key;
      relay.push(candidate);
    }
    if (step === null) {
      hide();
      return;
    }
    const now = performance.now();
    if (step !== painted && (now - lastPaint >= REPAINT_MS || !shown)) {
      heights = tideHeights(model, new Date(step * TIDE_STEP_MS), heights);
      map.paint(heights);
      if (texture) texture.needsUpdate = true;
      else texture = createMeteoDataTexture(map.data, map.width, map.height);
      painted = step;
      lastPaint = now;
    }
    if (!shown && texture) {
      earth.setDataOverlay(TARGET, texture, { opacity: 1 });
      earth.setLayerVisible(TARGET, true);
      shown = true;
    }
  };

  const load = async (): Promise<void> => {
    const controller = new AbortController();
    request = controller;
    setPhase('loading');
    try {
      const response = await fetch(`/${tideModel.file}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = decodeTides(await response.arrayBuffer());
      if (controller.signal.aborted) return;
      model = next;
      map = createTideMap(next);
      setPhase('ready');
      sync();
    } catch {
      if (!controller.signal.aborted) setPhase('error');
    } finally {
      if (request === controller) request = null;
    }
  };

  const unsubscribe = api.animationSystem.onFrame(sync);

  return {
    id: 'tides',
    labelKey: 'weather.tides',
    noteKey: 'weather.tides.note',
    initial: false,
    legendGradient: {
      css: tideLegendCss(),
      loText: () => bound(-TIDE_LEGEND_M),
      hiText: () => bound(TIDE_LEGEND_M),
    },
    setVisible: (visible) => {
      wanted = visible;
      if (!visible) {
        request?.abort();
        request = null;
        if (phase === 'loading') setPhase('idle');
        hide();
        return;
      }
      announced = '';
      if (model) sync();
      else if (!request) void load();
    },
    onResolved: relay.subscribe,
    onLoadStateChange: loadState.subscribe,
    diagnostics: () => ({
      id: 'tides',
      family: 'model',
      targetLayer: TARGET,
      visible: wanted,
      phase,
      updatedAt: Date.now(),
      source: tideCandidate(api.orbitalMechanics.simulationDate),
      render: earth.getLayerDiagnostics(TARGET),
    }),
    dispose: () => {
      wanted = false;
      request?.abort();
      unsubscribe();
      hide();
      texture?.dispose();
      texture = null;
    },
  };
}
