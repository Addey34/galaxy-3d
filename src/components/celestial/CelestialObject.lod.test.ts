import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';
import { TEXTURE_QUALITY_PIXELS } from '@/components/systems/TextureSystem';
import { MAX_LOD_RUNS_IN_FLIGHT } from '@/core/lodTexturePolicy';

/**
 * LA TEXTURE DE BASE NE RECULE PAS SANS RAISON (GAL-SURFACE-CONTINUITY-002).
 *
 * Quatre défauts du même mécanisme (`CelestialObject.updateLODTextures`), reproduits ici avec le VRAI
 * `TextureSystem` (table de paliers, plafond du GPU) et un chargeur dont chaque requête est une promesse
 * que le test résout dans l'ordre qu'il veut : l'ordre d'arrivée du réseau est précisément ce qui décide.
 *
 *  1. Course : le chargement initial (palier 1k, lancé à la création) revient APRÈS que le LOD a posé le
 *     palier voulu, et l'écrase. La Terre restait à 1k caméra collée au sol.
 *  2. Échec : le palier était marqué « fait » AVANT le chargement ; un échec passager ne se rejouait
 *     jamais tant que la caméra restait dans le même palier.
 *  3. Oscillation : un recul d'un pixel au-dessus d'un seuil libérait (dispose) le palier fin, qu'il
 *     fallait retélécharger au retour.
 *  4. Descente obsolète : un palier plus grossier demandé en reculant, arrivé quand la caméra est déjà
 *     revenue, remplaçait le palier fin.
 */
const EARTH = 'earth';
const config = CELESTIAL_CONFIG.bodies;
const body = flattenBodies({ bodies: config }).get(EARTH)!;
const RADIUS = 10;

interface Request {
  path: string;
  quality: string;
  resolve: (texture: THREE.Texture) => void;
  reject: (error: Error) => void;
}

let system: TextureSystem;
let requests: Request[];
/** Toutes les requêtes demandées, même résolues : ce que le réseau a vu. */
let log: Request[];
let now = 0;

function makeSystem(): TextureSystem {
  const instance = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: config,
    performance: APP_SETTINGS.performance,
  });
  vi.spyOn(instance, 'loadTexture').mockImplementation(
    (path: string, quality: string) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        const request = { path, quality: String(quality), resolve, reject };
        requests.push(request);
        log.push(request);
      })
  );
  return instance;
}

function makeBody(): CelestialObject {
  return new CelestialObject(system, body, EARTH, {
    addUpdatable: () => {},
  } as unknown as AnimationSystem);
}

/** Caméra à `radii` rayons du corps, au champ de référence : le palier suit la distance, sans correction. */
function cameraAt(radii: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(65, 1.6, 1e-3, 1e6);
  camera.position.set(0, 0, radii * RADIUS);
  camera.updateMatrixWorld();
  return camera;
}

const surfacePath = (): string => body.textures?.surface as string;
const surfaceRequests = (): Request[] =>
  log.filter((r) => r.path === surfacePath());
const surfaceMap = (object: CelestialObject): THREE.Texture | null => {
  const mesh = (
    object as unknown as { layers: Map<string, THREE.Mesh> }
  ).layers.get('surface');
  return (mesh?.material as THREE.MeshStandardMaterial).map ?? null;
};
/** Rend la main aux continuations des promesses en attente. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};
const width = (quality: string): number => TEXTURE_QUALITY_PIXELS[quality] ?? 0;

beforeEach(() => {
  requests = [];
  log = [];
  now = 0;
  // Ce harnais simule le réseau à la hauteur de `loadTexture` : le transport annulable (`textureCancellation`,
  // GAL-TEXTURE-CANCELLATION-001) a son propre banc, `CelestialObject.cancel.test.ts`.
  vi.stubGlobal('window', { location: { search: '?texture-cancel-off' } });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  system = makeSystem();
});
afterEach(() => {
  system.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Lance un tick sans l'attendre : il reste en vol tant que le test ne résout pas sa requête. */
const startTick = (object: CelestialObject, radii: number): Promise<void> => {
  object.group.userData['radius'] = RADIUS;
  return object.updateLODTextures(cameraAt(radii), 250, 2);
};

describe('la texture de base ne recule pas sans raison', () => {
  it('le palier voulu proche, déjà posé, n’est pas écrasé par le chargement initial en retard (course)', async () => {
    const object = makeBody();
    await settle();
    const bootstrap = surfaceRequests().find((r) => r.quality === '1k');
    expect(
      bootstrap,
      'le chargement initial demande le palier 1k'
    ).toBeDefined();

    // Caméra collée au corps : le palier voulu est le plus fin.
    const wanted = system.resolveSurfaceQuality(EARTH, 1.5)!;
    expect(width(wanted)).toBeGreaterThan(width('1k'));
    const lod = startTick(object, 1.5);
    await settle();
    const fine = surfaceRequests().find((r) => r.quality === wanted)!;
    expect(fine).toBeDefined();
    const fineTexture = new THREE.Texture();
    fine.resolve(fineTexture);
    // Les autres couches du tick : on les laisse à leur propre résolution, sans effet ici.
    for (let i = 0; i < 12; i += 1) {
      await settle();
      for (const r of requests.filter((q) => q.path !== surfacePath()))
        r.resolve(new THREE.Texture());
    }
    await lod;
    expect(surfaceMap(object)).toBe(fineTexture);

    // Le réseau rend enfin le 1k du chargement initial : il ne doit RIEN remplacer.
    bootstrap!.resolve(new THREE.Texture());
    await settle();
    expect(surfaceMap(object)).toBe(fineTexture);
  });

  it('un échec de chargement est rejoué après le délai, sans que la caméra bouge', async () => {
    const object = makeBody();
    await settle();
    // Le chargement initial aboutit : on part d'un corps posé.
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();

    const first = startTick(object, 1.5);
    await settle();
    expect(requests.length).toBeGreaterThan(0);
    // Chaque couche échoue à son tour : le tick pose une requête par couche, l'une après l'autre.
    for (let i = 0; i < 16; i += 1) {
      for (const r of requests.splice(0)) r.reject(new Error('HTTP 429'));
      await settle();
    }
    await first;

    // La caméra n'a pas bougé : le LOD suivant, une fois le délai passé, redemande.
    now += 60_000;
    requests.length = 0;
    const second = startTick(object, 1.5);
    await settle();
    expect(requests.length, 'la reprise redemande le palier').toBeGreaterThan(
      0
    );
    for (let i = 0; i < 12; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
    await second;
  });

  it('ne libère pas le palier fin pour un recul d’un cheveu au-dessus du seuil (hystérésis)', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();

    const wanted = system.resolveSurfaceQuality(EARTH, 1.5)!;
    const drain = async (promise: Promise<void>) => {
      for (let i = 0; i < 16; i += 1) {
        for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
        await settle();
      }
      await promise;
    };
    await drain(startTick(object, 1.5));
    const fine = surfaceMap(object);
    expect(fine).not.toBeNull();

    // Juste au-delà de la frontière du palier fin (2,5 rayons) : la qualité nominale serait plus basse.
    const justBeyond = 2.6;
    expect(system.resolveSurfaceQuality(EARTH, justBeyond)).not.toBe(wanted);
    log.length = 0;
    await drain(startTick(object, justBeyond));
    expect(surfaceRequests(), 'aucune requête de palier plus bas').toHaveLength(
      0
    );
    expect(surfaceMap(object)).toBe(fine);

    // Franchement au-delà : le palier descend.
    await drain(startTick(object, 8));
    expect(surfaceMap(object)).not.toBe(fine);
  });

  it('une descente obsolète (la caméra est revenue) ne remplace pas le palier fin', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    const drain = async (promise: Promise<void>) => {
      for (let i = 0; i < 16; i += 1) {
        for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
        await settle();
      }
      await promise;
    };
    await drain(startTick(object, 1.5));
    const fine = surfaceMap(object);

    // La caméra recule franchement : un palier plus bas est demandé et reste en vol…
    const slow = startTick(object, 8);
    await settle();
    const coarse = requests.filter((r) => r.path === surfacePath()).at(-1)!;
    expect(width(coarse.quality)).toBeLessThan(
      width(system.resolveSurfaceQuality(EARTH, 1.5)!)
    );
    // …la caméra revient AVANT son arrivée (l'intention récente part sans attendre ; l'ancienne est périmée).
    const back = startTick(object, 1.5);
    coarse.resolve(new THREE.Texture());
    await settle();
    await drain(slow);
    await drain(back);
    expect(surfaceMap(object)).toBe(fine);
  });

  it('une descente partiellement posée puis un retour proche du seuil est rattrapée sur TOUTES les couches', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    const drain = async (promise: Promise<void>) => {
      for (let i = 0; i < 16; i += 1) {
        for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
        await settle();
      }
      await promise;
    };
    await drain(startTick(object, 1.5));

    // Juste au-delà de la marge d'hystérésis (2,5 × 1,25 rayons) : la descente est franche, mais
    // le retour voulu (2,4 rayons, palier fin) reste à moins du seuil de distance (2) de celle-ci.
    const far = 3.2;
    const near = 2.4;
    expect(width(system.resolveSurfaceQuality(EARTH, far)!)).toBeLessThan(
      width(system.resolveSurfaceQuality(EARTH, near)!)
    );
    const slow = startTick(object, far);
    await settle();
    // La première couche arrive et est posée (la caméra veut encore le palier bas)…
    const first = requests.splice(0);
    expect(first.length).toBeGreaterThan(0);
    for (const r of first) r.resolve(new THREE.Texture());
    await settle();
    // …la caméra revient, puis les couches suivantes du même tick arrivent : celles-là sont jetées.
    void startTick(object, near);
    await drain(slow);

    const applied = (
      object as unknown as { _appliedQuality: Map<string, string> }
    )._appliedQuality;
    const stale = (): string[] =>
      [...applied.entries()]
        .filter(
          ([key, quality]) =>
            quality !== system.resolveLayerQuality(EARTH, key, near)
        )
        .map(([key]) => key);
    // Depuis GAL-ENGINE-ADAPTIVE-002 l'intention récente remplace l'ancienne sans attendre : la descente n'est
    // plus forcément posée en partie. Seul compte l'état final ci-dessous.

    // Le tick suivant, caméra revenue au palier fin, doit remettre toutes les couches au palier voulu.
    await drain(startTick(object, near));
    expect(stale(), 'couches restées à un palier plus grossier').toEqual([]);
  });

  it('une requête lente ne retient pas une intention plus récente (Pluton, 1k retardé)', async () => {
    const object = makeBody();
    await settle();
    // Le chargement initial est servi ; le LOD lointain demande le palier bas et RESTE en vol (réseau lent).
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    const far = startTick(object, 60);
    await settle();
    const slow = requests.filter((r) => r.path === surfacePath());
    // La caméra descend tout de suite : le palier fin est DEMANDÉ sans attendre la requête lente.
    const near = startTick(object, 1.5);
    await settle();
    const fineWanted = system.resolveSurfaceQuality(EARTH, 1.5)!;
    const asked = requests
      .filter((r) => r.path === surfacePath())
      .map((r) => r.quality);
    expect(asked).toContain(fineWanted);
    // La lente arrive APRÈS : elle ne recule pas le palier posé.
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    void slow;
    for (let i = 0; i < 16; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
    await Promise.all([far, near]);
    const applied = (
      object as unknown as { _appliedQuality: Map<string, string> }
    )._appliedQuality;
    expect(applied.get('surface')).toBe(fineWanted);
  });

  it('une même intention n est pas redemandée, et la borne de chargements simultanés est tenue', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    void startTick(object, 60);
    await settle();
    const first = requests.filter((r) => r.path === surfacePath()).length;
    void startTick(object, 61); // même palier : dédupliqué
    await settle();
    expect(requests.filter((r) => r.path === surfacePath()).length).toBe(first);
    void startTick(object, 1.5); // 2e chargement
    await settle();
    const second = requests.filter((r) => r.path === surfacePath()).length;
    expect(second).toBeGreaterThan(first);
    // Une intention de plus (4k) : une troisième requête part, la borne reste tenue.
    void startTick(object, 4);
    await settle();
    expect(
      requests.filter((r) => r.path === surfacePath()).length
    ).toBeGreaterThan(second);
    const running = (object as unknown as { _lodRunsInFlight: number })
      ._lodRunsInFlight;
    expect(running).toBeLessThanOrEqual(MAX_LOD_RUNS_IN_FLIGHT);
    for (let i = 0; i < 16; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
  });

  it('plusieurs requêtes périmées lentes ne retiennent pas l intention courante (Pluton, 1k et 2k retardés)', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    // Deux intentions successives, chacune dont la requête reste en vol (réseau lent) : deux périmées en attente.
    const slow: Request[] = [];
    for (const radii of [6, 4]) {
      void startTick(object, radii);
      await settle();
      slow.push(...requests.filter((r) => r.path === surfacePath()));
      requests = requests.filter((r) => r.path !== surfacePath());
    }
    expect(slow.length).toBeGreaterThanOrEqual(2);
    // La caméra est au sol : le palier fin est DEMANDÉ sans attendre l'une des deux.
    const fineWanted = system.resolveSurfaceQuality(EARTH, 1.5)!;
    void startTick(object, 1.5);
    await settle();
    expect(
      requests.filter((r) => r.path === surfacePath()).map((r) => r.quality)
    ).toContain(fineWanted);
    // Les périmées arrivent ensuite, dans le désordre : le palier fin n'est pas reculé.
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    for (const r of [...slow].reverse()) r.resolve(new THREE.Texture());
    for (let i = 0; i < 16; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
    const applied = (
      object as unknown as { _appliedQuality: Map<string, string> }
    )._appliedQuality;
    expect(applied.get('surface')).toBe(fineWanted);
    expect(
      (object as unknown as { _lodRunsInFlight: number })._lodRunsInFlight
    ).toBe(0);
  });

  it('quatre places saturées : aucun cinquième run, et l intention courante reprend quand une place se libère', async () => {
    const object = makeBody();
    await settle();
    for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
    await settle();
    const inflight = (): number =>
      (object as unknown as { _lodRunsInFlight: number })._lodRunsInFlight;
    const asked = (): number =>
      log.filter((r) => r.path === surfacePath()).length;
    // Oscillation 2k / 4k / 2k / 4k : chaque changement d'intention part, aucune requête n'aboutit (réseau lent).
    for (const radii of [6, 4, 6, 4]) {
      void startTick(object, radii);
      await settle();
    }
    expect(inflight()).toBe(MAX_LOD_RUNS_IN_FLIGHT);
    const saturated = asked();
    // Une cinquième intention (le palier fin, 8k) n'ouvre PAS de run : la borne tient, rien n'est demandé.
    void startTick(object, 2.2);
    await settle();
    void startTick(object, 2.2);
    await settle();
    expect(inflight()).toBe(MAX_LOD_RUNS_IN_FLIGHT);
    expect(asked()).toBe(saturated);
    // Une place se libère (la plus ancienne arrive, périmée) : l'intention COURANTE reprend au tick suivant.
    const first = requests.find((r) => r.path === surfacePath())!;
    first.resolve(new THREE.Texture());
    await settle();
    expect(inflight()).toBeLessThan(MAX_LOD_RUNS_IN_FLIGHT);
    void startTick(object, 2.2);
    await settle();
    expect(inflight()).toBe(MAX_LOD_RUNS_IN_FLIGHT);
    expect(asked()).toBeGreaterThan(saturated);
    // Tout finit par arriver : plus aucun run, le palier voulu est posé, rien n'est resté en vol.
    for (let i = 0; i < 24; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
    void startTick(object, 2.2);
    for (let i = 0; i < 8; i += 1) {
      for (const r of requests.splice(0)) r.resolve(new THREE.Texture());
      await settle();
    }
    expect(inflight()).toBe(0);
    const applied = (
      object as unknown as { _appliedQuality: Map<string, string> }
    )._appliedQuality;
    expect(applied.get('surface')).toBe(
      system.resolveSurfaceQuality(EARTH, 2.2)
    );
  });
});
