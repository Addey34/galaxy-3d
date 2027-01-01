import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import {
  PlanetarySurfaceEngine,
  type AttachedHeights,
  type HeightFetcher,
  type SurfaceHost,
  type TileFetcher,
} from './PlanetarySurfaceEngine';
import { pyramidWidthPx, WMTS_EQUIRECTANGULAR_2x1 } from '@/core/tilePyramid';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import type { SurfaceTileset } from '@/config/surfaceTilesets';
import { compareMapOf } from './compareMaterial';

/**
 * CE QUE LE MOTEUR DEMANDE, ET CE QU'IL NE REDEMANDE PAS.
 *
 * Trois affirmations qui tiennent à la POLITESSE vis-à-vis d'un service tiers dont aucune
 * limite de débit n'est publiée, et qu'aucune capture d'écran ne pourrait montrer :
 * une couverture stable ne redemande rien, un échec se retient, et la finesse déclarée au corps
 * ne s'ouvre qu'une fois un carreau réellement posé.
 *
 * Le hôte et le chargeur sont des doublures : c'est justement pour cela que le moteur les prend
 * en paramètre plutôt que d'aller les chercher.
 */

const TILESET: SurfaceTileset = {
  id: 'essai',
  body: 'essai',
  title: 'Mosaïque d’essai',
  mission: 'Essai',
  instrument: 'Essai',
  providerId: 'essai',
  service: {
    template:
      'https://example.test/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg',
    style: 'default',
    tileMatrixSet: 'default028mm',
    matrix: WMTS_EQUIRECTANGULAR_2x1,
  },
  matrix: WMTS_EQUIRECTANGULAR_2x1,
  minLevel: 2,
  maxLevel: 8,
  publishedPixelsPerDegree: 303,
  acquired: { from: 0, to: 1 },
  credit: 'Essai',
};

const RADIUS_KM = 1737.4;

function makeHost(): SurfaceHost & { declared: number[]; shell: number[] } {
  const group = new THREE.Object3D();
  // Rayon RENDU : la caméra du test est placée en unités de scène par rapport à lui.
  group.userData['radius'] = 1;
  const declared: number[] = [];
  const shell: number[] = [];
  return {
    declared,
    shell,
    setSurfaceShellScale: (factor) => shell.push(factor),
    name: 'essai',
    layerRadius: 1,
    group,
    attachSpinningChild: (object) => group.add(object),
    createSurfaceOverlayMaterial: () => new THREE.MeshBasicMaterial(),
    releaseSurfaceOverlayMaterial: () => undefined,
    // La VRAIE géographie du point, pas une constante : depuis le quadtree (lot 48), le moteur
    // confronte la visée au champ de la caméra, et une visée posée ailleurs que sous elle ne
    // verrait aucun carreau.
    worldPointToGeographic: (point) => localDirectionToGeographic(point),
    setStreamedImageryWidth: (widthPx) => {
      if (declared[declared.length - 1] === widthPx) return false;
      declared.push(widthPx);
      return true;
    },
    shippedSurfaceWidthPx: () => 8192,
  };
}

/**
 * Caméra à `altitudeKm` au-dessus du point (0°, 0°) d'un corps de rayon 1 unité placé à
 * l'origine, qui regarde son centre : la vue verticale d'avant le lot 48.
 */
function cameraAt(altitudeKm: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
  geographicToLocalDirection(0, 0, camera.position).multiplyScalar(
    1 + altitudeKm / RADIUS_KM
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/**
 * Les CARREAUX posés : les maillages du groupe. Le moteur y accroche aussi une ancre vide (le
 * repère où il mesure la visibilité des carreaux, lot 48), qui n'est pas un carreau.
 */
const meshes = (host: SurfaceHost): THREE.Mesh[] =>
  host.group.children.filter(
    (child): child is THREE.Mesh => child instanceof THREE.Mesh
  );

/** Une image décodée factice : le moteur n'en lit que la présence. */
const bitmap = (): ImageBitmap =>
  ({
    width: 256,
    height: 256,
    close: () => undefined,
  }) as unknown as ImageBitmap;

describe('ce que le moteur demande', () => {
  it('ne redemande RIEN quand la caméra ne bouge pas', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);

    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalledTimes(25));

    // Dix passes de plus, sans bouger : la première version redemandait la couverture entière
    // à chaque image (47 tuiles par seconde, mesuré dans le navigateur).
    for (let i = 0; i < 10; i += 1) engine.update(camera, 800);
    expect(fetchTile).toHaveBeenCalledTimes(25);
    engine.dispose();
  });

  it('retient un échec au lieu de le rejouer à chaque image', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => {
      throw new Error('503');
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM);

    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalledTimes(25));
    for (let i = 0; i < 10; i += 1) engine.update(camera, 800);
    expect(
      fetchTile,
      'un service en panne recevrait soixante requêtes par seconde'
    ).toHaveBeenCalledTimes(25);
    engine.dispose();
  });

  it('redemande un carreau en échec une fois le délai écoulé', async () => {
    let calls = 0;
    const fetchTile = vi.fn<TileFetcher>(async () => {
      calls += 1;
      if (calls <= 25) throw new Error('429');
      return bitmap();
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM);
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1000);
    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalledTimes(25));
    // Laisser les 25 échecs s'enregistrer (à l'instant 1000) avant d'avancer l'horloge.
    await new Promise((resolve) => setTimeout(resolve, 20));
    now.mockReturnValue(1000 + 9000);
    engine.update(camera, 800);
    await vi.waitFor(() =>
      expect(
        fetchTile.mock.calls.length,
        'un échec passager laissait un trou définitif'
      ).toBeGreaterThan(25)
    );
    now.mockRestore();
    engine.dispose();
  });

  describe('la reprise des carreaux en échec', () => {
    /** Un moteur dont CHAQUE chargement échoue ou réussit selon `ok`, horloge simulée. */
    function setup(host: SurfaceHost = makeHost()) {
      const state = { ok: false, calls: 0 };
      const fetchTile = vi.fn<TileFetcher>(async () => {
        state.calls += 1;
        if (!state.ok) throw new Error('503');
        return bitmap();
      });
      const engine = new PlanetarySurfaceEngine({
        // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
        fallbackLevels: 0,
        budget: { maxTiles: 25, maxConcurrentLoads: 25 },
        fetchTile,
      });
      engine.attach(host, TILESET, RADIUS_KM);
      const now = vi.spyOn(performance, 'now');
      now.mockReturnValue(1000);
      const camera = cameraAt(8);
      /** Avance l'horloge à `t`, passe une image, laisse les chargements se régler. */
      const at = async (t: number): Promise<number> => {
        now.mockReturnValue(t);
        engine.update(camera, 800);
        await new Promise((resolve) => setTimeout(resolve, 20));
        return state.calls;
      };
      return { engine, state, at, restore: () => now.mockRestore() };
    }

    it('espace de plus en plus les redemandes d’un carreau qui échoue toujours', async () => {
      const { engine, at, restore } = setup();
      expect(await at(1000)).toBe(25);
      // 1er échec à 1000 : retard 8 s.
      expect(await at(1000 + 7900)).toBe(25);
      expect(await at(1000 + 8100)).toBe(50);
      // 2e échec à 9100 : retard 16 s, donc rien avant 25 100.
      expect(await at(9100 + 15_900)).toBe(50);
      expect(await at(9100 + 16_100)).toBe(75);
      // 3e échec à 25 200 : retard 32 s.
      expect(await at(25_200 + 31_900)).toBe(75);
      expect(await at(25_200 + 32_100)).toBe(100);
      // 4e échec à 57 300 : retard 60 s (plafond), puis 60 s encore, sans jamais cesser.
      expect(await at(57_300 + 59_900)).toBe(100);
      expect(await at(57_300 + 60_100)).toBe(125);
      expect(await at(117_400 + 59_900)).toBe(125);
      expect(await at(117_400 + 60_100)).toBe(150);
      restore();
      engine.dispose();
    });

    it('un succès solde l’historique : le carreau est posé et ne garde aucun retard', async () => {
      const { engine, state, at, restore } = setup();
      await at(1000);
      await at(1000 + 8100);
      state.ok = true;
      expect(await at(9100 + 16_100)).toBe(75);
      const inner = engine as unknown as {
        _failed: Map<string, unknown>;
        _tiles: Map<string, unknown>;
      };
      // Les 25 carreaux sont posés, et plus aucun n'a d'historique d'échec.
      expect(inner._tiles.size).toBe(25);
      expect(inner._failed.size).toBe(0);
      restore();
      engine.dispose();
    });

    it('le retour du réseau rend tout de suite leur chance aux carreaux en attente', async () => {
      const { engine, state, at, restore } = setup();
      await at(1000);
      await at(1000 + 8100); // 2e échec : retard 16 s
      expect(await at(9100 + 1000)).toBe(50);
      state.ok = true;
      engine.retryFailedNow();
      expect(await at(9100 + 1100)).toBeGreaterThan(50);
      restore();
      engine.dispose();
    });

    it('l’écouteur « online » suit l’attachement : jamais plus d’un, aucun après détachement ou destruction', () => {
      // Comme le DOM : un ensemble d'écouteurs, où le même ajouté deux fois ne compte qu'une.
      const live = new Set<unknown>();
      vi.stubGlobal('window', {
        addEventListener: (type: string, fn: unknown) => {
          if (type === 'online') live.add(fn);
        },
        removeEventListener: (type: string, fn: unknown) => {
          if (type === 'online') live.delete(fn);
        },
      });
      try {
        const engine = new PlanetarySurfaceEngine({
          // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
          fallbackLevels: 0,
          budget: { maxTiles: 4, maxConcurrentLoads: 4 },
          fetchTile: async () => bitmap(),
        });
        expect(live.size, 'rien tant qu’aucun corps').toBe(0);
        engine.attach(makeHost(), TILESET, RADIUS_KM);
        expect(live.size).toBe(1);
        engine.attach(makeHost(), TILESET, RADIUS_KM); // autre corps
        expect(live.size).toBe(1);
        engine.detach();
        expect(live.size).toBe(0);
        engine.attach(makeHost(), TILESET, RADIUS_KM);
        expect(live.size).toBe(1);
        engine.dispose();
        expect(live.size, 'rien ne reste après la destruction').toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('au-delà de 2048 échecs, le plus ancien est oublié et la Map reste bornée', async () => {
      const fetchTile = vi.fn<TileFetcher>(async () => {
        throw new Error('503');
      });
      const engine = new PlanetarySurfaceEngine({
        // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
        fallbackLevels: 0,
        budget: { maxTiles: 25, maxConcurrentLoads: 25 },
        fetchTile,
      });
      engine.attach(makeHost(), TILESET, RADIUS_KM);
      const failed = (
        engine as unknown as {
          _failed: Map<string, { at: number; failures: number }>;
        }
      )._failed;
      for (let i = 0; i < 2048; i += 1)
        failed.set(`k${i}`, { at: 0, failures: 3 });
      const now = vi.spyOn(performance, 'now');
      now.mockReturnValue(1000);
      engine.update(cameraAt(8), 800);
      await vi.waitFor(() => expect(fetchTile).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(failed.size).toBeLessThanOrEqual(2048);
      expect(failed.has('k0'), 'le plus ancien part le premier').toBe(false);
      now.mockRestore();
      engine.dispose();
    });

    it('si le réseau réussit mais que la pose échoue, le retard continue de croître', async () => {
      const host = makeHost();
      let poseFails = true;
      const attach = host.attachSpinningChild;
      host.attachSpinningChild = (object) => {
        if (poseFails && (object as THREE.Mesh).isMesh)
          throw new Error('pose impossible');
        return attach(object);
      };
      const { engine, state, at, restore } = setup(host);
      state.ok = true; // le réseau répond toujours
      const failed = (
        engine as unknown as {
          _failed: Map<string, { at: number; failures: number }>;
        }
      )._failed;
      expect(await at(1000)).toBe(25);
      // 1er échec (pose) à 1000 : retard 8 s.
      expect(await at(1000 + 8100)).toBe(50);
      // 2e échec à 9100 : retard 16 s. Avec un historique soldé trop tôt, il serait reparti de 8 s.
      expect(await at(9100 + 8100)).toBe(50);
      expect([...failed.values()].every((e) => e.failures === 2)).toBe(true);
      expect(await at(9100 + 16_100)).toBe(75);
      expect([...failed.values()].every((e) => e.failures === 3)).toBe(true);
      // La pose réussit enfin (3e échec à 25 200 : retard 32 s) : l'historique est soldé.
      poseFails = false;
      expect(await at(25_200 + 32_100)).toBe(100);
      expect(failed.size).toBe(0);
      restore();
      engine.dispose();
    });

    it('l’événement « online » rend les carreaux éligibles à la passe suivante, sans doubler l’écouteur ni perdre le compte', async () => {
      const listeners = new Set<() => void>();
      vi.stubGlobal('window', {
        addEventListener: (type: string, fn: () => void) => {
          if (type === 'online') listeners.add(fn);
        },
        removeEventListener: (type: string, fn: () => void) => {
          if (type === 'online') listeners.delete(fn);
        },
      });
      try {
        const { engine, at, restore } = setup();
        expect(listeners.size).toBe(1);
        expect(await at(1000)).toBe(25);
        expect(await at(1000 + 8100)).toBe(50); // 2e échec : retard 16 s
        expect(await at(9100 + 1000)).toBe(50); // encore retenus
        for (const fn of listeners) fn(); // le navigateur annonce le retour du réseau
        expect(listeners.size, 'aucun écouteur de plus').toBe(1);
        expect(await at(9100 + 1100)).toBe(75); // redemandés aussitôt
        // Le compte est conservé : 3e échec, donc 32 s et non 8.
        expect(await at(10_300 + 16_100)).toBe(75);
        expect(await at(10_300 + 32_100)).toBe(100);
        restore();
        engine.dispose();
        expect(listeners.size).toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('changer de jeu remet les comptes à zéro', async () => {
      const { engine, at, restore } = setup();
      await at(1000);
      await at(1000 + 8100); // 2e échec : retard 16 s
      engine.attach(makeHost(), TILESET, RADIUS_KM);
      const failed = (engine as unknown as { _failed: Map<string, unknown> })
        ._failed;
      expect(failed.size).toBe(0);
      // Le premier échec du nouveau jeu retombe à 8 s, pas à 32.
      const base = (await at(9100 + 100)) as number;
      expect(await at(9100 + 100 + 8100)).toBeGreaterThan(base);
      restore();
      engine.dispose();
    });
  });

  it('ne demande rien tant que le corps est loin, ni sous sa surface', () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM);

    // 7 rayons : au-dessus du seuil de travail.
    const far = new THREE.PerspectiveCamera(55, 1.6, 0.1, 1000);
    far.position.set(0, 0, 7);
    engine.update(far, 800);
    // Caméra SOUS la surface : c'est l'état de la toute première image, avant le vol d'approche.
    const inside = new THREE.PerspectiveCamera(55, 1.6, 0.1, 1000);
    inside.position.set(0, 0, 0.5);
    engine.update(inside, 800);
    expect(fetchTile).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('refuse de peindre un niveau plus grossier que la texture livrée', () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM);
    // 1 500 km au-dessus de la Lune : le budget ne permet qu'un niveau bas, dont la finesse
    // est inférieure aux 8 192 px que l'hôte déclare servir.
    engine.update(cameraAt(1500), 800);
    expect(fetchTile).not.toHaveBeenCalled();
    expect(engine.state).toBeNull();
    engine.dispose();
  });
});

/**
 * LE RELIEF : partagé, facultatif, et jamais annoncé sans être posé.
 *
 * Une tuile de hauteurs du socle couvre 256 carreaux d'imagerie au niveau 8 : la demander par
 * carreau serait exactement l'erreur que la phase 9C a payée sur l'imagerie. Et un relief
 * indisponible ne doit pas emporter l'imagerie avec lui.
 */
describe('les carreaux quittés restent en mémoire un temps', () => {
  /** La même caméra qu'au-dessus, mais sur un autre méridien du même équateur. */
  function cameraOver(longitudeDeg: number, altitudeKm: number) {
    const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
    geographicToLocalDirection(0, longitudeDeg, camera.position).multiplyScalar(
      1 + altitudeKm / RADIUS_KM
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return camera;
  }

  it('retrouver un endroit quitté ne redemande rien et le montre aussitôt', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);

    const home = cameraOver(0, 8);
    // Le fondu d'entrée doit être fini : un carreau encore en fondu n'est jamais retenu.
    await vi.waitFor(
      () => {
        engine.update(home, 800);
        expect(fetchTile.mock.calls.length).toBeGreaterThan(0);
        expect(meshes(host).filter((m) => m.visible).length).toBeGreaterThan(0);
        expect(engine.busyCount).toBe(0);
      },
      { timeout: 4000 }
    );
    const first = new Set(meshes(host).map((m) => m.name));
    const requested = fetchTile.mock.calls.length;

    // On s'éloigne vers un autre méridien : les carreaux d'origine sortent de la vue.
    const away = cameraOver(120, 8);
    await vi.waitFor(
      () => {
        engine.update(away, 800);
        expect(fetchTile.mock.calls.length).toBeGreaterThan(requested);
        expect(engine.busyCount).toBe(0);
      },
      { timeout: 4000 }
    );
    // Ils sont MASQUÉS, pas détruits : toujours dans le groupe.
    const hidden = meshes(host).filter((m) => !m.visible);
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((m) => first.has(m.name))).toBe(true);

    // Retour : plus aucune requête, et les mêmes maillages redeviennent visibles.
    const afterAway = fetchTile.mock.calls.length;
    engine.update(home, 800);
    expect(fetchTile.mock.calls.length).toBe(afterAway);
    const back = meshes(host).filter((m) => m.visible && first.has(m.name));
    expect(back.length).toBeGreaterThan(0);
    engine.dispose();
  });

  it('retient un carreau encore en fondu, terminé d’un coup, au lieu de le détruire (#468)', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);

    const home = cameraOver(0, 8);
    // On attrape les carreaux AVANT la fin de leur fondu : posés, mais encore translucides.
    let fading: THREE.Mesh[] = [];
    await vi.waitFor(
      () => {
        engine.update(home, 800);
        fading = meshes(host).filter(
          (m) => (m.material as THREE.Material).transparent
        );
        expect(fading.length).toBeGreaterThan(0);
      },
      { timeout: 4000 }
    );
    const names = new Set(fading.map((m) => m.name));

    // On s'éloigne tout de suite : ces carreaux ne sont plus voulus.
    engine.update(cameraOver(120, 8), 800);

    // Aucun n'est détruit : tous restent dans le groupe, et finis (opaques), jamais à moitié faits.
    const kept = meshes(host).filter((m) => names.has(m.name));
    expect(kept.length).toBe(names.size);
    for (const m of kept) {
      const material = m.material as THREE.Material;
      expect(material.transparent, m.name).toBe(false);
      expect(material.opacity, m.name).toBe(1);
    }
    engine.dispose();
  });
});

describe('un chargement que la vue a quitté', () => {
  it('va au bout quand il reste des créneaux, puis attend le retour masqué', async () => {
    const resolvers: ((image: ImageBitmap) => void)[] = [];
    const signals: AbortSignal[] = [];
    const fetchTile = vi.fn<TileFetcher>(
      (_url, signal) =>
        new Promise<ImageBitmap>((resolve) => {
          signals.push(signal as AbortSignal);
          resolvers.push(resolve);
        })
    );
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 200 },
      fetchTile,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);

    const at = (longitudeDeg: number) => {
      const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
      geographicToLocalDirection(
        0,
        longitudeDeg,
        camera.position
      ).multiplyScalar(1 + 8 / RADIUS_KM);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      return camera;
    };
    engine.update(at(0), 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalled());
    const homeCount = fetchTile.mock.calls.length;

    // La vue part ailleurs AVANT que rien n'ait répondu : de la place reste, donc rien n'est annulé.
    engine.update(at(120), 800);
    await vi.waitFor(() =>
      expect(fetchTile.mock.calls.length).toBeGreaterThan(homeCount)
    );
    expect(signals.slice(0, homeCount).every((s) => !s.aborted)).toBe(true);

    // Les images du premier endroit arrivent : posées masquées, jamais visibles.
    for (const resolve of resolvers.slice(0, homeCount)) resolve(bitmap());
    await vi.waitFor(() =>
      expect(meshes(host).length).toBeGreaterThanOrEqual(homeCount)
    );
    expect(meshes(host).filter((m) => m.visible)).toHaveLength(0);
    engine.dispose();
  });
});

describe('le relief sous les carreaux', () => {
  /** Une tuile de hauteurs encodée au format du cuiseur, plate à l'altitude donnée. */
  const heightTileBytes = (
    index: { level: number; row: number; column: number },
    metres: number
  ): ArrayBuffer => {
    const samples = 257;
    const buffer = new ArrayBuffer(32 + samples * samples * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < 4; i += 1) view.setUint8(i, 'GXHT'.charCodeAt(i));
    view.setUint16(4, 1, true);
    view.setUint16(6, 32, true);
    view.setUint16(8, index.level, true);
    view.setUint16(10, index.row, true);
    view.setUint16(12, index.column, true);
    view.setUint16(14, samples, true);
    view.setFloat64(16, 0.5, true);
    view.setFloat64(24, 0, true);
    new Int16Array(buffer, 32).fill(Math.round(metres / 0.5));
    return buffer;
  };

  const HEIGHTS: AttachedHeights = {
    set: {
      id: 'essai-relief',
      body: 'essai',
      title: 'Relief d’essai',
      mission: 'Essai',
      instrument: 'Essai',
      manifestPath: 'assets/height-tiles/essai/manifest.json',
      acquired: { from: 0, to: 1 },
      credit: 'Essai',
    },
    manifest: {
      directory: 'assets/height-tiles/essai/abcdef',
      tileOrigin: '',
      matrix: {
        columnsAtLevelZero: 2,
        rowsAtLevelZero: 1,
        tileSizePx: 256,
        referenceLevel: 0,
      },
      samples: 257,
      quantumMetres: 0.5,
      offsetMetres: 0,
      datumRadiusKm: RADIUS_KM,
      coverage: [{ levels: [4] }],
      minElevationMetres: -9000,
      maxElevationMetres: 10000,
      baseLevel: 4,
      // Le plancher MESURÉ par le cuiseur contre le globe rendu (ligne 45.3), délibérément
      // différent de l'ancienne règle (RADIUS_KM − 9) / RADIUS_KM : le moteur doit lire celui-ci.
      figureFloorRatio: 0.98765,
      figure: { source: 'sphere', renderRadiusKm: RADIUS_KM, radiiKm: null },
    },
  };

  it('ne demande une tuile de hauteurs qu’une fois pour tous les carreaux qu’elle couvre', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const fetchHeights = vi.fn<HeightFetcher>(async (url) => {
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      return heightTileBytes(
        { level: level!, row: row!, column: column! },
        -2000
      );
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      fetchHeights,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM, HEIGHTS);

    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalledTimes(25));
    await vi.waitFor(() => expect(host.shell.length).toBeGreaterThan(0));

    // 25 carreaux du niveau 8, mais au plus quatre tuiles de socle sous eux.
    expect(fetchHeights.mock.calls.length).toBeLessThanOrEqual(4);
    expect(fetchHeights).toHaveBeenCalled();
    // L'enveloppe descend au plancher que le cuiseur a MESURÉ, une seule fois.
    expect(host.shell).toEqual([0.98765]);

    // Le relief lu resserre le choix des carreaux : ceux du nouveau choix arrivent à leur tour, sous les mêmes tuiles de hauteurs.
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.relief?.level).toBe(4);
    });
    expect(fetchHeights.mock.calls.length).toBeLessThanOrEqual(4);
    expect(engine.state?.relief?.title).toBe('Relief d’essai');

    // Au détachement, la sphère reprend sa taille : sinon le corps resterait rétréci.
    engine.detach();
    expect(host.shell[host.shell.length - 1]).toBe(1);
  });

  it('le relief lu, le budget va au sol VU : un téléphone près du sol reçoit l’image fine', async () => {
    // Apollo 11, 2027-01-01 : la marge de la plus haute montagne (22 km) donnait 50 carreaux à du sol hors champ.
    const levelWith = async (heights: HeightFetcher) => {
      const engine = new PlanetarySurfaceEngine({
        fallbackLevels: 0,
        budget: { maxTiles: 50, maxConcurrentLoads: 50 },
        fetchTile: vi.fn<TileFetcher>(async () => bitmap()),
        fetchHeights: heights,
      });
      engine.attach(
        makeHost(),
        { ...TILESET, maxLevel: 14 },
        RADIUS_KM,
        HEIGHTS
      );
      const camera = cameraAt(0.3);
      // Jusqu'à ce que le niveau ne bouge plus : un nombre de tours fixe tombait avant l'arrivée du relief sur une machine chargée.
      let level = -1;
      for (let calm = 0, turn = 0; calm < 30 && turn < 1000; turn += 1) {
        engine.update(camera, 800);
        await new Promise((resolve) => setTimeout(resolve, 2));
        const now = engine.state?.level ?? 0;
        calm = now === level ? calm + 1 : 0;
        level = now;
      }
      engine.dispose();
      return level;
    };
    const blind = await levelWith(() => Promise.reject(new Error('muet')));
    const seen = await levelWith(async (url) => {
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      return heightTileBytes(
        { level: level!, row: row!, column: column! },
        -2000
      );
    });
    expect(seen).toBeGreaterThanOrEqual(blind + 2);
  });

  it('le relief reste POSÉ quand une calotte fait redemander des carreaux grossiers', async () => {
    // Mercure, 2026-12-30 : la calotte suivait le relief ANNONCÉ, qui s'éteint le temps que ces carreaux arrivent. Elle se retirait et
    // revenait à chaque image, chaque fois en annulant toutes les requêtes (4 243 en 30 s).
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const fetchHeights = vi.fn<HeightFetcher>(async (url) => {
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      return heightTileBytes(
        { level: level!, row: row!, column: column! },
        -2000
      );
    });
    const engine = new PlanetarySurfaceEngine({
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      fetchHeights,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM, HEIGHTS);
    const camera = cameraAt(8);
    expect(engine.reliefIsPosed).toBe(false);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(host.shell.length).toBeGreaterThan(0));
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.relief).not.toBeNull();
    });
    expect(engine.reliefIsPosed).toBe(true);

    fetchTile.mockImplementation(() => new Promise(() => undefined));
    engine.setPatch({
      covers: () => true,
      groundRadiusKm: () => null,
      widthPx: 0,
    });
    engine.update(camera, 800);
    expect(engine.state?.relief).toBeNull();
    expect(engine.reliefIsPosed).toBe(true);
    engine.dispose();
  });

  it('borne la jupe au dénivelé du carreau, pas à la sphère abaissée', async () => {
    // Première version : la jupe descendait jusqu'à la sphère livrée abaissée, pour qu'on ne
    // voie jamais à travers. Sur la Lune cela fait dix kilomètres de mur sous CHAQUE carreau,
    // et le bord de chacun se dessinait en noir. Ici les hauteurs sont constantes : le carreau
    // n'a aucun dénivelé, donc il ne doit avoir AUCUNE épaisseur.
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const fetchHeights = vi.fn<HeightFetcher>(async (url) => {
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      return heightTileBytes(
        { level: level!, row: row!, column: column! },
        -2000
      );
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      fetchHeights,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM, HEIGHTS);
    engine.update(cameraAt(8), 800);
    await vi.waitFor(() => expect(meshes(host).length).toBeGreaterThan(0));

    const mesh = meshes(host)[0] as THREE.Mesh;
    const position = mesh.geometry.getAttribute('position');
    const vertex = new THREE.Vector3();
    let lowest = Number.POSITIVE_INFINITY;
    let highest = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i);
      lowest = Math.min(lowest, vertex.length());
      highest = Math.max(highest, vertex.length());
    }
    // Le sommet est bien descendu de 2 000 m, mesurés dans l'unité locale du corps…
    expect(highest).toBeCloseTo(1 - 2 / RADIUS_KM, 6);
    // … et l'épaisseur du carreau reste nulle, là où une jupe jusqu'au socle vaudrait
    // 7 000 m, soit 4,0e-3 unité.
    expect(highest - lowest).toBeLessThan(1e-4);
    engine.dispose();
  });

  it('lit la tuile VOISINE pour la couronne d’un carreau de bord', async () => {
    // Deux carreaux d'imagerie de part et d'autre d'une frontière de tuile de hauteurs : leurs
    // normales de bord doivent coïncider. Sans traversée de frontière, la couronne est rabattue
    // sur le bord, la pente y est fausse des deux côtés, et l'éclairage trace une ligne nette
    // sur toute la largeur de l'écran. Le relief employé ici est COURBE : une pente droite ne
    // montrerait rien, puisque différence centrée et unilatérale y coïncident.
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const fetchHeights = vi.fn<HeightFetcher>(async (url) => {
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      const samples = 257;
      const buffer = new ArrayBuffer(32 + samples * samples * 2);
      const view = new DataView(buffer);
      for (let i = 0; i < 4; i += 1) view.setUint8(i, 'GXHT'.charCodeAt(i));
      view.setUint16(4, 1, true);
      view.setUint16(6, 32, true);
      view.setUint16(8, level!, true);
      view.setUint16(10, row!, true);
      view.setUint16(12, column!, true);
      view.setUint16(14, samples, true);
      view.setFloat64(16, 0.5, true);
      view.setFloat64(24, 0, true);
      const values = new Int16Array(buffer, 32);
      // Paraboloïde CONTINU d'une tuile à l'autre, exprimé dans l'index global de colonne.
      for (let y = 0; y < samples; y += 1)
        for (let x = 0; x < samples; x += 1) {
          // Relief ONDULÉ et CONTINU d'une tuile à l'autre, exprimé dans l'index global de
          // colonne. Il faut une courbure forte à l'échelle de l'échantillon : un relief mou
          // rendrait pente centrée et pente unilatérale indiscernables, et la garde ne
          // tiendrait rien (mesuré en falsifiant, avec un paraboloïde trop doux).
          const global = column! * (samples - 1) + x;
          values[y * samples + x] = Math.round(
            (3000 * Math.sin(global * 0.25)) / 0.5
          );
        }
      return buffer;
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      fetchHeights,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM, HEIGHTS);
    engine.update(cameraAt(8), 800);
    await vi.waitFor(() => expect(meshes(host).length).toBe(25));

    // La caméra vise 0°, 0° : la frontière des tuiles de socle (niveau 4) tombe exactement
    // entre les colonnes 255 et 256 du niveau 8.
    const west = meshes(host).find(
      (child) => child.name === 'tile_8_128_255'
    ) as THREE.Mesh | undefined;
    const east = meshes(host).find(
      (child) => child.name === 'tile_8_128_256'
    ) as THREE.Mesh | undefined;
    expect(west, 'carreau ouest absent').toBeDefined();
    expect(east, 'carreau est absent').toBeDefined();

    const normalOf = (mesh: THREE.Mesh, index: number): THREE.Vector3 =>
      new THREE.Vector3().fromBufferAttribute(
        mesh.geometry.getAttribute('normal'),
        index
      );
    // (s + 1)² sommets de nappe PLUS 4s de jupe : la racine carrée seule donnerait un s faux
    // d'un ou deux, et les indices de bord tomberaient à côté.
    const count = west!.geometry.getAttribute('position').count;
    const segments = Math.round(-3 + Math.sqrt(count + 8));
    const side = segments + 1;
    let worst = 0;
    for (let j = 0; j < side; j += 1) {
      const a = normalOf(west!, j * side + segments);
      const b = normalOf(east!, j * side);
      worst = Math.max(worst, 1 - Math.min(1, a.dot(b)));
    }
    // Les deux normales doivent être la MÊME : 1e-6 sur leur produit scalaire. La couronne
    // rabattue en donne cent fois plus (mesuré en falsifiant).
    expect(worst).toBeLessThan(1e-6);
    engine.dispose();
  });

  it('pose les carreaux PLATS quand les hauteurs manquent, sans rien annoncer', async () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const fetchHeights = vi.fn<HeightFetcher>(async () => {
      throw new Error('404');
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      fetchHeights,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM, HEIGHTS);

    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(meshes(host).length).toBe(25));
    engine.update(camera, 800);

    // L'imagerie reste : un relief absent ne fait pas disparaître le sol.
    expect(engine.state?.painted).toBe(25);
    // Et le bandeau ne parle pas d'un relief qui n'est pas là.
    expect(engine.state?.relief).toBeNull();
    expect(host.shell).toEqual([]);
    engine.dispose();
  });
});

describe('la finesse déclarée au corps', () => {
  it('ne s’ouvre qu’une fois un carreau POSÉ, puis ne se referme plus', async () => {
    // Chargements EN VOL : rien n'est encore posé, donc rien ne doit être promis au corps.
    let release: (() => void) | null = null;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchTile = vi.fn<TileFetcher>(async () => {
      await pending;
      return bitmap();
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);

    const camera = cameraAt(8);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalled());
    engine.update(camera, 800);
    expect(
      host.declared,
      'une fiche seule ne suffit pas à promettre un sol qu’un service en panne ne servira pas'
    ).toEqual([]);

    // Les images arrivent : un seul carreau posé suffit, et c'est le niveau MAXIMAL de la
    // fiche qui est déclaré, pas celui qui vient d'être peint.
    release!();
    // `update` est ce qui constate la pose : on le rejoue jusqu'à ce qu'un carreau soit là.
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(host.declared.length).toBe(1);
    });
    expect(host.declared[0]).toBe(pyramidWidthPx(8, WMTS_EQUIRECTANGULAR_2x1));

    // Éloigner la caméra jette les carreaux, mais ne referme PAS le plancher sous elle.
    const far = new THREE.PerspectiveCamera(55, 1.6, 0.1, 1000);
    far.position.set(0, 0, 7);
    engine.update(far, 800);
    expect(host.declared).toEqual([
      pyramidWidthPx(8, WMTS_EQUIRECTANGULAR_2x1),
    ]);

    // Le détachement, lui, la referme.
    engine.detach();
    expect(host.declared).toEqual([
      pyramidWidthPx(8, WMTS_EQUIRECTANGULAR_2x1),
      0,
    ]);
  });
});

/**
 * CHANGER DE JOUR SANS PERDRE LE SOL (lot 48).
 *
 * Une couche datée change de jeu à chaque jour de la scène, sur le MÊME corps. Détacher puis
 * rattacher remettrait la finesse déclarée à zéro (la caméra remonterait) et ferait disparaître
 * le sol jusqu'à l'arrivée des nouvelles tuiles. Le moteur garde donc les carreaux du jour
 * précédent jusqu'à ce que le nouveau couvre le champ, et le bandeau décrit ce qui est PEINT.
 */
describe('changement de jour d’une couche datée', () => {
  const day = (iso: string): SurfaceTileset => ({
    ...TILESET,
    id: `essai@${iso}`,
    service: {
      ...TILESET.service,
      template: TILESET.service.template.replace('{Style}', iso),
    },
  });

  it('garde le sol du jour précédent, sans redéclarer la finesse, puis le remplace', async () => {
    const pending: Array<() => void> = [];
    const urls: string[] = [];
    const fetchTile = vi.fn<TileFetcher>(
      (url) =>
        new Promise<ImageBitmap>((resolve) => {
          urls.push(url);
          pending.push(() => resolve(bitmap()));
        })
    );
    const states: Array<{ id: string; painted: number } | null> = [];
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
      onState: (s) => states.push(s && { id: s.tilesetId, painted: s.painted }),
    });
    const host = makeHost();
    const camera = cameraAt(8);

    engine.attach(host, day('2026-10-10'), RADIUS_KM);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending).toHaveLength(25));
    pending.splice(0).forEach((done) => done());
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.painted).toBe(25);
    });
    const declared = [...host.declared];
    const children = meshes(host).length;

    engine.attach(host, day('2026-10-11'), RADIUS_KM);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending).toHaveLength(25));
    expect(urls.slice(25).every((u) => u.includes('/2026-10-11/'))).toBe(true);
    // Rien de neuf n'est peint : on voit encore le 10, et le bandeau le DIT.
    expect(meshes(host).length).toBe(children);
    expect(engine.state?.tilesetId).toBe('essai@2026-10-10');
    expect(host.declared, 'aucun détachement').toEqual(declared);

    pending.splice(0).forEach((done) => done());
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.tilesetId).toBe('essai@2026-10-11');
      expect(engine.state?.painted).toBe(25);
    });
    // Le 10 part une fois le 11 complet ET VISIBLE (son fondu fini, GAL-SURFACE-MONOTONIC-LOD-001) : pas de
    // double couverture, mais jamais de trou pendant le fondu.
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(meshes(host).length).toBe(children);
    });
    expect(states.every((s) => s !== null)).toBe(true);
    engine.dispose();
  });

  it('ne garde qu’UNE génération quand les jours défilent plus vite que le réseau', async () => {
    const pending: Array<() => void> = [];
    const fetchTile = vi.fn<TileFetcher>(
      () =>
        new Promise<ImageBitmap>((resolve) =>
          pending.push(() => resolve(bitmap()))
        )
    );
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, day('2026-10-01'), RADIUS_KM);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending).toHaveLength(25));
    pending.splice(0).forEach((done) => done());
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.painted).toBe(25);
    });

    // Dix jours traversés, chacun n'ayant reçu que quelques tuiles avant le suivant.
    for (let d = 2; d <= 11; d += 1) {
      engine.attach(
        host,
        day(`2026-10-${String(d).padStart(2, '0')}`),
        RADIUS_KM
      );
      engine.update(camera, 800);
      await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0));
      const before = meshes(host).length;
      pending.splice(0, 3).forEach((done) => done());
      pending.length = 0;
      // Trois carreaux du jour RÉELLEMENT peints avant que le suivant n'arrive.
      await vi.waitFor(() => expect(meshes(host).length).toBe(before + 3));
    }
    // Les 25 carreaux du 1er, plus les 3 du jour courant : jamais l'accumulation (55 sinon).
    expect(meshes(host).length).toBe(28);
    engine.update(camera, 800);
    // Les trois carreaux du dernier jour sont posés mais pas encore visibles : c'est le 1er qu'on voit, et
    // c'est lui que le bandeau nomme (GAL-SURFACE-STREAMING-RESILIENCE-001).
    expect(engine.state?.tilesetId).toBe('essai@2026-10-01');
    engine.dispose();
  });
});

/**
 * LE RIDEAU AVANT/APRÈS (lot 50, pas 2) : chaque carreau porte l'image de DEUX éditions, et ne
 * se montre qu'avec les deux, sans quoi un côté de la ligne afficherait l'autre année sans le
 * dire.
 */
describe('le rideau avant/après', () => {
  const edition = (year: number): SurfaceTileset => ({
    ...TILESET,
    id: `essai-${year}`,
    edition: year,
    credit: `Essai ${year}`,
    service: {
      ...TILESET.service,
      template: TILESET.service.template.replace('{Style}', String(year)),
    },
  });

  it('demande les deux images de chaque tuile, et ne montre le carreau qu’avec les deux', async () => {
    const pending = new Map<string, () => void>();
    const fetchTile = vi.fn<TileFetcher>(
      (url) =>
        new Promise<ImageBitmap>((resolve) => {
          pending.set(url, () => resolve(bitmap()));
        })
    );
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, edition(2023), RADIUS_KM, null, edition(2022));
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending.size).toBe(50));
    const urls = [...pending.keys()];
    expect(urls.filter((u) => u.includes('/2023/'))).toHaveLength(25);
    expect(urls.filter((u) => u.includes('/2022/'))).toHaveLength(25);

    // Les seules images de 2023 : aucun carreau, il manque l'autre côté.
    for (const [url, done] of pending) if (url.includes('/2023/')) done();
    await new Promise((r) => setTimeout(r, 0));
    expect(meshes(host)).toHaveLength(0);

    for (const [url, done] of pending) if (url.includes('/2022/')) done();
    await vi.waitFor(() => expect(meshes(host)).toHaveLength(25));
    for (const mesh of meshes(host))
      expect(compareMapOf(mesh.material as THREE.Material)).not.toBeNull();
    engine.update(camera, 800);
    expect(engine.state?.edition).toBe(2023);
    expect(engine.state?.compare?.edition).toBe(2022);
    expect(engine.state?.compare?.credit).toBe('Essai 2022');
    engine.dispose();
  });

  it('retient l’échec d’une des deux images comme celui de la tuile', async () => {
    const fetchTile = vi.fn<TileFetcher>(async (url) => {
      if (url.includes('/2022/')) throw new Error('404');
      return bitmap();
    });
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, edition(2023), RADIUS_KM, null, edition(2022));
    engine.update(camera, 800);
    await vi.waitFor(() => expect(fetchTile).toHaveBeenCalledTimes(50));
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 5; i += 1) engine.update(camera, 800);
    expect(fetchTile).toHaveBeenCalledTimes(50);
    expect(meshes(host)).toHaveLength(0);
    engine.dispose();
  });

  it('retirer la comparaison ouvre une génération sans rideau, et garde le sol jusque-là', async () => {
    const pending: Array<() => void> = [];
    const fetchTile = vi.fn<TileFetcher>(
      () =>
        new Promise<ImageBitmap>((resolve) =>
          pending.push(() => resolve(bitmap()))
        )
    );
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    const host = makeHost();
    const camera = cameraAt(8);
    const main = edition(2023);
    engine.attach(host, main, RADIUS_KM, null, edition(2022));
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending).toHaveLength(50));
    pending.splice(0).forEach((done) => done());
    await vi.waitFor(() => expect(meshes(host)).toHaveLength(25));
    const declared = [...host.declared];

    engine.attach(host, main, RADIUS_KM, null, null);
    engine.update(camera, 800);
    await vi.waitFor(() => expect(pending).toHaveLength(25));
    // Le rideau est encore PEINT, et le bandeau le dit tant que rien d'autre ne l'est.
    expect(engine.state?.compare?.edition).toBe(2022);
    expect(host.declared, 'aucun détachement').toEqual(declared);
    pending.splice(0).forEach((done) => done());
    // Le rideau part avec la génération précédente, une fois la nouvelle visible (fondu fini).
    await vi.waitFor(() => {
      engine.update(camera, 800);
      expect(engine.state?.compare).toBeNull();
      expect(engine.state?.painted).toBe(25);
      expect(meshes(host)).toHaveLength(25);
    });
    for (const mesh of meshes(host))
      expect(compareMapOf(mesh.material as THREE.Material)).toBeNull();
    engine.dispose();
  });

  it('refuse une édition comparée sur une autre grille', () => {
    const engine = new PlanetarySurfaceEngine({
      // Ce fichier essaie un autre mécanisme et compte les requêtes : sans ancêtres de repli.
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile: async () => bitmap(),
    });
    const host = makeHost();
    const other = {
      ...edition(2022),
      matrix: { ...TILESET.matrix, columnsAtLevelZero: 10, rowsAtLevelZero: 5 },
    };
    engine.attach(host, edition(2023), RADIUS_KM, null, other);
    engine.update(cameraAt(8), 800);
    expect(engine.state?.compare ?? null).toBeNull();
    engine.dispose();
  });
});

describe('la révélation groupée se coupe pour une couche sans rien dessous (2026-12-22)', () => {
  // Une tuile arrive, les autres restent en vol : la situation d'une descente, où le groupe n'est jamais complet.
  async function firstTileOpacity(groupReveal?: boolean): Promise<number> {
    let served = 0;
    const engine = new PlanetarySurfaceEngine({
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile: async () => {
        served += 1;
        return served === 1 ? bitmap() : new Promise<ImageBitmap>(() => {});
      },
      ...(groupReveal === undefined ? {} : { groupReveal }),
    });
    const host = makeHost();
    engine.attach(host, TILESET, RADIUS_KM);
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    engine.update(cameraAt(8), 800);
    await vi.waitFor(() => expect(meshes(host)).toHaveLength(1));
    // Passé le fondu d'entrée, mais bien avant le plafond de rétention (8 s).
    now.mockReturnValue(3000);
    engine.update(cameraAt(8), 800);
    const material = meshes(host)[0].material as THREE.MeshBasicMaterial;
    const opacity = material.opacity;
    now.mockRestore();
    engine.dispose();
    return opacity;
  }

  it('le sol attend son groupe : la première tuile reste invisible', async () => {
    expect(await firstTileOpacity()).toBe(0);
  });

  it('sans rétention, la première tuile se montre dès son arrivée', async () => {
    expect(await firstTileOpacity(false)).toBe(1);
  });
});
