/**
 * GAL-TEXTURE-CANCELLATION-001 : une requête de texture est réellement annulée quand TOUS ses demandeurs
 * ont renoncé, jamais avant (déduplication), jamais si un demandeur sans signal l'attend.
 */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextureSystem } from './TextureSystem';

interface FakeFetch {
  path: string;
  signal?: AbortSignal;
  finish: () => void;
}

async function makeSystem(): Promise<TextureSystem> {
  const { TEXTURE_SETTINGS, APP_SETTINGS } = await import('@/config/engine');
  const { CELESTIAL_CONFIG } = await import('@/config/bodies');
  const system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: CELESTIAL_CONFIG.bodies,
    performance: APP_SETTINGS.performance,
  });
  // Décodage simulé : le test porte sur le transport, pas sur le décodeur.
  (
    system as unknown as {
      textureLoader: { loadAsync: () => Promise<THREE.Texture> };
    }
  ).textureLoader.loadAsync = () => Promise.resolve(new THREE.Texture());
  // Le transport se charge à la première requête portant un signal : l'amorcer avec un signal déjà annulé.
  const warm = new AbortController();
  warm.abort();
  await system.getLODTexture('pluto', 'surface', 5, warm.signal).catch(() => 0);
  return system;
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('transport de texture annulable', () => {
  let fetches: FakeFetch[];
  beforeEach(() => {
    fetches = [];
    vi.stubGlobal(
      'fetch',
      (path: string, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((resolve, reject) => {
          const entry: FakeFetch = {
            path,
            signal: init?.signal,
            finish: () =>
              resolve({
                ok: true,
                blob: () => Promise.resolve(new Blob()),
              } as Response),
          };
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          );
          fetches.push(entry);
        })
    );
  });
  afterEach(() => {
    TextureSystem.getInstance({} as never).dispose();
    vi.unstubAllGlobals();
  });

  it('compte la requête comme en vol dès son appel, jamais 0 pendant la charge différée', async () => {
    const system = await makeSystem();
    const seen: number[] = [];
    system.onPendingLoadsChange((n) => seen.push(n));
    const controller = new AbortController();
    const promise = system.getLODTexture(
      'pluto',
      'surface',
      5,
      controller.signal
    );
    // Avant que l'import ne se règle : le chargement est déjà dû.
    expect(system.pendingLoads).toBeGreaterThan(0);
    await tick();
    expect(fetches).toHaveLength(1);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((n) => n > 0)).toBe(true);
    fetches[0]!.finish();
    await promise;
    expect(system.pendingLoads).toBe(0);
    // Un import qui échoue ne laisse pas le compte à 1.
    const aborted = new AbortController();
    aborted.abort();
    await system
      .getLODTexture('pluto', 'surface', 5, aborted.signal)
      .catch(() => 0);
    expect(system.pendingLoads).toBe(0);
  });

  it('annule la requête quand son seul demandeur renonce, et libère la place', async () => {
    const system = await makeSystem();
    const controller = new AbortController();
    const promise = system.getLODTexture(
      'pluto',
      'surface',
      5,
      controller.signal
    );
    await tick();
    expect(system.pendingLoads).toBe(1);
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetches[0].signal?.aborted).toBe(true);
    expect(system.pendingLoads).toBe(0);
  });

  it("garde la requête tant qu'un demandeur avec signal reste, l'annule au dernier", async () => {
    const system = await makeSystem();
    const a = new AbortController();
    const b = new AbortController();
    const pa = system.getLODTexture('pluto', 'surface', 5, a.signal);
    await tick();
    const pb = system.getLODTexture('pluto', 'surface', 5, b.signal);
    await tick();
    expect(fetches).toHaveLength(1);
    a.abort();
    await expect(pa).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetches[0].signal?.aborted).toBe(false);
    b.abort();
    await expect(pb).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetches[0].signal?.aborted).toBe(true);
  });

  it('ne coupe jamais une requête attendue par un demandeur sans signal', async () => {
    const system = await makeSystem();
    const a = new AbortController();
    const pa = system.getLODTexture('pluto', 'surface', 5, a.signal);
    await tick();
    const permanent = system.getLODTexture('pluto', 'surface', 5);
    a.abort();
    await expect(pa).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetches[0].signal?.aborted).toBe(false);
    fetches[0].finish();
    await expect(permanent).resolves.toBeInstanceOf(THREE.Texture);
    expect(system.pendingLoads).toBe(0);
  });

  it('une requête annulée puis redemandée repart avec une requête neuve', async () => {
    const system = await makeSystem();
    const a = new AbortController();
    const pa = system.getLODTexture('pluto', 'surface', 5, a.signal);
    await tick();
    a.abort();
    await expect(pa).rejects.toMatchObject({ name: 'AbortError' });
    const b = new AbortController();
    const pb = system.getLODTexture('pluto', 'surface', 5, b.signal);
    await tick();
    expect(fetches).toHaveLength(2);
    expect(fetches[1].signal?.aborted).toBe(false);
    fetches[1].finish();
    await expect(pb).resolves.toBeInstanceOf(THREE.Texture);
  });

  it('un signal déjà annulé ne lance aucune requête', async () => {
    const system = await makeSystem();
    const a = new AbortController();
    a.abort();
    await expect(
      system.getLODTexture('pluto', 'surface', 5, a.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetches).toHaveLength(0);
  });

  it('une texture qui arrive avant la renonciation est posée normalement (cache)', async () => {
    const system = await makeSystem();
    const a = new AbortController();
    const pa = system.getLODTexture('pluto', 'surface', 5, a.signal);
    await tick();
    fetches[0].finish();
    await expect(pa).resolves.toBeInstanceOf(THREE.Texture);
    a.abort();
    // Servie par le cache, sans nouvelle requête.
    await system.getLODTexture('pluto', 'surface', 5);
    expect(fetches).toHaveLength(1);
  });
});
