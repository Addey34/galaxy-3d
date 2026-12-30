/**
 * COUCHE DES AURORES DU MOMENT (lot 7, 2026-12-30). Éteinte au départ. Elle ne demande rien tant qu'elle
 * n'est pas cochée, ni quand la scène est loin du présent : la NOAA ne publie que sa dernière prévision, et
 * une scène d'un autre jour affiche « indisponible » au lieu d'une aurore qui n'est pas la sienne.
 */
import { AuroraShell } from '@/components/celestial/AuroraShell';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  AURORA_REFRESH_MS,
  AURORA_URL,
  auroraCandidate,
  describesScene,
  parseAurora,
  sceneIsNearNow,
  type AuroraForecast,
} from '@/core/aurora';
import { createBackoff } from '@/core/retryBackoff';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import {
  createLoadStateRelay,
  createResolvedRelay,
  getEarth,
  type WeatherLayerHandle,
} from './earthLayer';
import type { MeteoLayerDiagnostics } from '@/core/meteoDiagnostics';

/** Rayon moyen de la Terre : les altitudes d'aurore sont publiées en kilomètres au-dessus du sol. */
const EARTH_RADIUS_KM = 6371;

/** Entre deux vérifications de la date de la scène. */
const CHECK_MS = 500;

export function setupAuroraLayer(api: PublicAPI): WeatherLayerHandle | null {
  const earth = getEarth(api, 'AuroraLayer');
  if (!earth) return null;

  const relay = createResolvedRelay();
  const loadState = createLoadStateRelay();
  const backoff = createBackoff();
  let phase: MeteoLayerDiagnostics['phase'] = 'idle';
  let wanted = false;
  let disposed = false;
  let shell: AuroraShell | null = null;
  let forecast: AuroraForecast | null = null;
  let readAt = -Infinity;
  let request: AbortController | null = null;
  let announced = '';

  const setPhase = (next: MeteoLayerDiagnostics['phase']): void => {
    if (phase === next) return;
    phase = next;
    loadState.push(next);
  };

  /** Dit au panneau et au canvas ce qui est montré. Appelé sur changement seulement. */
  const announce = (shown: AuroraForecast | null, scene: Date): void => {
    const candidate = auroraCandidate(shown, scene);
    // Sans prévision, la date affichée est celle de la scène : elle change quand la scène change de jour.
    const key = shown
      ? candidate.id
      : `none:${candidate.realDate.slice(0, 10)}`;
    if (key === announced) return;
    announced = key;
    relay.push(candidate);
    const canvas = document.querySelector('canvas');
    if (canvas) canvas.dataset['aurora'] = shown ? 'shown' : 'unavailable';
  };

  const read = async (): Promise<void> => {
    const controller = new AbortController();
    request = controller;
    if (!forecast) setPhase('loading');
    try {
      const response = await fetch(AURORA_URL, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = parseAurora(await response.json());
      if (disposed || controller.signal.aborted) return;
      forecast = next;
      readAt = performance.now();
      backoff.noteSuccess();
      shell ??= new AuroraShell({
        layerRadius: earth.layerRadius,
        radiusKm: EARTH_RADIUS_KM,
        figure: earth.figure,
        renderOrder: DATA_OVERLAY_ORDER + 5,
        sun: () => earth.sunWorld,
      });
      if (!shell.mesh.parent) earth.attachSpinningChild(shell.mesh);
      shell.setValues(next.values);
      setPhase('ready');
    } catch (error) {
      if (disposed || controller.signal.aborted) return;
      backoff.noteFailure(performance.now());
      setPhase(forecast ? 'ready' : 'error');
      Logger.warn('[AuroraLayer] prévision indisponible', error);
    } finally {
      if (request === controller) request = null;
      if (!disposed) sync();
    }
  };

  const sync = (): void => {
    const scene = api.orbitalMechanics.simulationDate;
    const near = wanted && sceneIsNearNow(scene, new Date());
    const now = performance.now();
    if (
      near &&
      !request &&
      now - readAt >= AURORA_REFRESH_MS &&
      backoff.shouldRetry(now)
    )
      void read();
    const shown =
      near && forecast && describesScene(forecast, scene) ? forecast : null;
    if (shell) shell.mesh.visible = shown !== null;
    if (!wanted) return;
    // Pendant la toute première lecture, rien n'est encore su : ni montré, ni indisponible.
    if (!shown && request && !forecast) return;
    announce(shown, scene);
  };

  let lastCheck = 0;
  const unsubscribe = api.animationSystem.onFrame(() => {
    if (!wanted) return;
    const now = performance.now();
    if (now - lastCheck < CHECK_MS) return;
    lastCheck = now;
    sync();
  });

  return {
    id: 'aurora',
    labelKey: 'weather.aurora',
    noteKey: 'weather.aurora.note',
    initial: false,
    setVisible: (visible) => {
      wanted = visible;
      if (!visible) {
        request?.abort();
        request = null;
        announced = '';
        delete document.querySelector('canvas')?.dataset['aurora'];
        if (phase === 'loading') setPhase('idle');
      }
      sync();
    },
    onResolved: relay.subscribe,
    onLoadStateChange: loadState.subscribe,
    diagnostics: () => ({
      id: 'aurora',
      family: 'model',
      targetLayer: 'aurora',
      visible: wanted,
      phase,
      updatedAt: Date.now(),
      source: auroraCandidate(forecast, api.orbitalMechanics.simulationDate),
      render: {
        exists: shell !== null,
        visible: shell?.mesh.visible ?? false,
      },
    }),
    dispose: () => {
      disposed = true;
      request?.abort();
      unsubscribe();
      shell?.dispose();
      shell = null;
    },
  };
}
