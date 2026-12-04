import { describe, expect, it, vi } from 'vitest';
import type { PublicAPI } from '@/SolarSystemApp';
import type { WeatherLayerHandle } from './earthLayer';
import { lazyWeatherLayer } from './lazyWeatherLayer';
import { MODEL_WEATHER_SPECS } from './modelWeatherSpecs';
import { setupModelWeatherLayer } from './modelWeatherLayers';

const announceLoadFailure = vi.hoisted(() => vi.fn());
vi.mock('./loadFailure', () => ({ announceLoadFailure }));

/** Une API minimale : une Terre qui n'a besoin de rien tant que la couche est éteinte. */
const fakeApi = (): PublicAPI =>
  ({
    sceneSystem: {
      getBody: () => ({
        getLayerDiagnostics: () => ({ exists: false, visible: false }),
      }),
    },
    animationSystem: { onFrame: () => () => undefined },
    orbitalMechanics: { simulationDate: new Date('2026-12-04T12:00:00Z') },
  }) as unknown as PublicAPI;

const SPEC = {
  id: 'x-model',
  labelKey: 'weather.cloudsModel',
  noteKey: 'weather.cloudsModel.note',
  reading: { kind: 'scalar', variable: 'cloudCover', unit: '%' },
  family: 'model',
} as const;

function fakeReal(): WeatherLayerHandle & { visible: boolean[] } {
  const visible: boolean[] = [];
  return {
    id: SPEC.id,
    labelKey: SPEC.labelKey,
    initial: false,
    visible,
    setVisible: (v) => visible.push(v),
    dispose: vi.fn(),
    legendGradient: { css: 'red' },
  };
}

describe('la table des couches modèle confrontée aux couches réelles', () => {
  for (const spec of MODEL_WEATHER_SPECS)
    it(`${spec.id} : identité, éteinte au départ, inspectable`, () => {
      const real = setupModelWeatherLayer(spec.id, fakeApi());
      expect(real).not.toBeNull();
      expect(real!.id).toBe(spec.id);
      expect(real!.labelKey).toBe(spec.labelKey);
      expect(real!.noteKey).toBe(spec.noteKey);
      expect(real!.initial).toBe(false);
      expect(typeof real!.inspect).toBe('function');
      expect(real!.diagnostics!().family).toBe(spec.family);
      expect(
        lazyWeatherLayer(spec, () => Promise.resolve(null)).diagnostics!()
          .family
      ).toBe(spec.family);
      // Une couche réelle éteinte répond `inactive` avec la même variable et la même unité que le mandataire.
      const lazy = lazyWeatherLayer(spec, () => Promise.resolve(null));
      const a = real!.inspect!(10, 20);
      const b = lazy.inspect!(10, 20);
      expect(b).toMatchObject({
        kind: a.kind,
        variable: a.variable,
        availability: 'inactive',
      });
      if (a.kind === 'scalar' && b.kind === 'scalar')
        expect(b.unit).toBe(a.unit);
      real!.dispose();
    });
});

describe('lazyWeatherLayer', () => {
  it('ne charge rien tant que la couche reste éteinte', () => {
    const load = vi.fn(() => Promise.resolve(fakeReal()));
    const layer = lazyWeatherLayer(SPEC, load);
    layer.setVisible(false);
    expect(load).not.toHaveBeenCalled();
    expect(layer.initial).toBe(false);
    expect(layer.legendGradient).toBeUndefined();
  });

  it('charge une seule fois, puis délègue et pose la légende', async () => {
    const real = fakeReal();
    const load = vi.fn(() => Promise.resolve(real));
    const layer = lazyWeatherLayer(SPEC, load);
    const ready = vi.fn();
    layer.onReady!(ready);
    layer.setVisible(true);
    layer.setVisible(true);
    await vi.waitFor(() => expect(real.visible).toEqual([true]));
    expect(load).toHaveBeenCalledTimes(1);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(layer.legendGradient).toEqual({ css: 'red' });
    layer.setVisible(false);
    expect(real.visible).toEqual([true, false]);
  });

  it("un clic annulé pendant le chargement ne montre pas la couche à l'arrivée", async () => {
    const real = fakeReal();
    let resolve!: (h: WeatherLayerHandle) => void;
    const layer = lazyWeatherLayer(
      SPEC,
      () => new Promise<WeatherLayerHandle>((r) => (resolve = r))
    );
    layer.setVisible(true);
    layer.setVisible(false);
    resolve(real);
    await Promise.resolve();
    await Promise.resolve();
    expect(real.visible).toEqual([]);
  });

  it('annonce la phase de chargement, puis celle de la couche réelle', async () => {
    const real = fakeReal();
    const states: string[] = [];
    const layer = lazyWeatherLayer(SPEC, () => Promise.resolve(real));
    layer.onLoadStateChange!((s) => states.push(s));
    layer.setVisible(true);
    expect(states).toEqual(['loading']);
    await vi.waitFor(() => expect(real.visible).toEqual([true]));
  });

  it('un échec de chargement passe en erreur et se retente au clic suivant', async () => {
    const real = fakeReal();
    const load = vi
      .fn<() => Promise<WeatherLayerHandle | null>>()
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue(real);
    const states: string[] = [];
    const layer = lazyWeatherLayer(SPEC, load);
    layer.onLoadStateChange!((s) => states.push(s));
    layer.setVisible(true);
    await vi.waitFor(() => expect(states).toContain('error'));
    expect(announceLoadFailure).toHaveBeenCalledWith('weather-model');
    layer.setVisible(true);
    await vi.waitFor(() => expect(real.visible).toEqual([true]));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('le diagnostic dit « idle » avant le chargement', () => {
    const layer = lazyWeatherLayer(SPEC, () => Promise.resolve(null));
    expect(layer.diagnostics!()).toMatchObject({
      id: SPEC.id,
      visible: false,
      phase: 'idle',
    });
  });
});
