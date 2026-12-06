/**
 * UNE COUCHE MÉTÉO DONT LE CODE N'ARRIVE QU'AU PREMIER CLIC (GAL-ENGINE-ADAPTIVE-001, AC1).
 *
 * Le panneau itère des `WeatherLayerHandle` sans connaître leur nature (`ui/weatherLayers`) : ce handle MANDATAIRE
 * se fait passer pour la couche réelle (identifiant, libellé, note, éteinte au départ) tant qu'elle n'est pas
 * chargée, puis lui délègue tout. Rien ne change pour le visiteur sauf un chargement, annoncé par l'indicateur
 * `weather.loading` du panneau, la première fois qu'il coche une couche.
 *
 * Contrat :
 *  - une couche non chargée n'est PAS visible, donc l'inspection répond `inactive` (la vérité) et le diagnostic
 *    `idle` ;
 *  - `setVisible(true)` lance le chargement une seule fois (même appel répété, même promesse) ; la couche réelle
 *    reçoit alors l'état voulu AU MOMENT de l'arrivée (un clic annulé entre-temps ne la montre pas) ;
 *  - un chargement qui échoue est ANNONCÉ (`announceLoadFailure`) et se retente au prochain `setVisible(true)` ;
 *  - la légende n'existe qu'une fois la couche chargée (`onReady` dit au panneau de la dessiner) ;
 *  - `dispose()` est DÉFINITIF et idempotent : un chargement en route qui se résout ensuite voit son handle libéré
 *    aussitôt (jamais rattaché, aucun callback, jamais visible), un rejet tardif ne prévient personne, et plus rien
 *    ne redémarre.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import type { MeteoLayerDiagnostics } from '@/core/meteoDiagnostics';
import type { SourceCandidate } from '@/core/layerSource';
import Logger from '@/utils/Logger';
import type { WeatherLayerHandle } from './earthLayer';
import { announceLoadFailure } from './loadFailure';
import type { FieldReading } from '@/core/meteoInspect';
import {
  MODEL_WEATHER_SPECS,
  type ModelWeatherSpec,
} from './modelWeatherSpecs';
import { OBSERVED_WEATHER_SPECS } from './observedWeatherSpecs';

/**
 * `reading` absent : couche sans grille échantillonnable (satellite), le mandataire n'a pas d'`inspect`, comme la
 * couche réelle. `family` suit le diagnostic de la couche réelle.
 */
type LazyLayerSpec = Pick<ModelWeatherSpec, 'id' | 'labelKey' | 'noteKey'> & {
  readonly reading?: ModelWeatherSpec['reading'];
  readonly family: ModelWeatherSpec['family'] | 'observed';
};

/** La lecture d'une couche masquée : même forme que `readScalar` / `readWind` (`core/meteoInspect`) pour `inactive`. */
function inactiveReading(
  reading: NonNullable<LazyLayerSpec['reading']>
): FieldReading {
  const base = {
    availability: 'inactive' as const,
    provenance: null,
    phase: 'idle' as const,
  };
  return reading.kind === 'wind'
    ? {
        ...base,
        kind: 'wind',
        variable: 'wind',
        speedKmh: null,
        directionDeg: null,
        calm: null,
      }
    : {
        ...base,
        kind: 'scalar',
        variable: reading.variable,
        unit: reading.unit,
        value: null,
      };
}

type Phase = MeteoLayerDiagnostics['phase'];

export function lazyWeatherLayer(
  spec: LazyLayerSpec,
  load: () => Promise<WeatherLayerHandle | null>
): WeatherLayerHandle {
  let real: WeatherLayerHandle | null = null;
  let pending: Promise<void> | null = null;
  let wanted = false;
  /** Destruction DÉFINITIVE : ni activation, ni callback, ni redémarrage, et tout handle tardif est libéré. */
  let disposed = false;
  let phase: Phase = 'idle';
  let stateCb: ((state: Phase) => void) | undefined;
  let resolvedCb: ((candidate: SourceCandidate) => void) | undefined;
  let readyCb: (() => void) | undefined;

  const push = (next: Phase): void => {
    if (disposed) return;
    phase = next;
    stateCb?.(next);
  };

  const reading = spec.reading;
  const start = (): void => {
    if (disposed || real || pending) return;
    push('loading');
    pending = load()
      .then((handle) => {
        pending = null;
        if (disposed) {
          // Arrivé APRÈS la destruction : libéré tout de suite, jamais rattaché ni rendu visible.
          handle?.dispose();
          return;
        }
        if (!handle) {
          push('idle');
          return;
        }
        real = handle;
        if (stateCb) handle.onLoadStateChange?.(stateCb);
        if (resolvedCb) handle.onResolved?.(resolvedCb);
        readyCb?.();
        if (wanted) handle.setVisible(true);
        else push('idle');
      })
      .catch((error: unknown) => {
        pending = null;
        // Un rejet après la destruction n'a plus personne à prévenir : ni état, ni annonce.
        if (disposed) return;
        Logger.warn(
          `[Météo] couche ${spec.id} indisponible : ${String(error)}`
        );
        push('error');
        announceLoadFailure('weather-model');
      });
  };

  return {
    id: spec.id,
    labelKey: spec.labelKey,
    noteKey: spec.noteKey,
    initial: false,
    get legendGradient() {
      return real?.legendGradient;
    },
    setVisible: (visible) => {
      if (disposed) return;
      wanted = visible;
      if (real) real.setVisible(visible);
      else if (visible) start();
    },
    onLoadStateChange: (cb) => {
      if (disposed) return;
      stateCb = cb;
      if (real) real.onLoadStateChange?.(cb);
    },
    onResolved: (cb) => {
      if (disposed) return;
      resolvedCb = cb;
      real?.onResolved?.(cb);
    },
    onReady: (cb) => {
      if (disposed) return;
      readyCb = cb;
      if (real) cb();
    },
    diagnostics: () =>
      real?.diagnostics?.() ?? {
        id: spec.id,
        family: spec.family,
        visible: false,
        phase,
        updatedAt: Date.now(),
      },
    inspect: reading
      ? (lat, lon) =>
          real?.inspect ? real.inspect(lat, lon) : inactiveReading(reading)
      : undefined,
    dispose: () => {
      // Idempotent : le second appel ne refait rien (la couche réelle ne se libère qu'une fois).
      if (disposed) return;
      disposed = true;
      wanted = false;
      stateCb = undefined;
      resolvedCb = undefined;
      readyCb = undefined;
      real?.dispose();
      real = null;
    },
  };
}

/**
 * La couche modèle `id`, chargée à la demande ; `null` quand son réglage la désactive (le `setup*Layer` réel rendrait
 * `null` aussi, mais on ne charge pas un morceau pour l'apprendre).
 */
export function lazyModelWeatherLayer(
  api: PublicAPI,
  id: string
): WeatherLayerHandle | null {
  const spec = MODEL_WEATHER_SPECS.find((s) => s.id === id);
  if (!spec) throw new Error(`couche météo modèle inconnue : ${id}`);
  if (!spec.enabled) return null;
  return lazyWeatherLayer(spec, () =>
    import('./modelWeatherLayers').then((m) =>
      m.setupModelWeatherLayer(id, api)
    )
  );
}

/**
 * La couche satellite `id` (pluie, température de l'air ou de la mer), chargée à la demande ; `null` quand son
 * réglage la désactive. Refuse une couche allumée au démarrage : le panneau l'activerait avant l'arrivée du code.
 */
export function lazyObservedWeatherLayer(
  api: PublicAPI,
  id: string
): WeatherLayerHandle | null {
  const spec = OBSERVED_WEATHER_SPECS.find((s) => s.id === id);
  if (!spec) throw new Error(`couche météo satellite inconnue : ${id}`);
  if (!spec.enabled) return null;
  if (spec.initial)
    throw new Error(`couche météo ${id} allumée au départ : non différable`);
  return lazyWeatherLayer(spec, () =>
    import('./observedWeatherLayers').then((m) =>
      m.setupObservedWeatherLayer(id, api)
    )
  );
}
