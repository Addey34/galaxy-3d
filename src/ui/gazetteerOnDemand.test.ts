import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type CelestialObject from '@/components/celestial/CelestialObject';
import { GAZETTEER_LOAD_RADII } from '@/core/layerDistances';

/**
 * Les noms de la surface partent à l'APPROCHE, pas au démarrage : au-dessus du seuil, sans nom à écrire ou couche éteinte, rien
 * n'est importé ; ensuite tout est délégué à la même couche, une seule fois.
 */
const built = vi.fn();
const draw = vi.fn();
const setActive = vi.fn();
let broken = false;
vi.mock('./gazetteerOverlay', () => ({
  get GazetteerOverlay() {
    if (broken) throw new Error('hors ligne');
    return class {
      constructor(...args: unknown[]) {
        built(...args);
      }
      mount = vi.fn();
      setActive = setActive;
      draw = draw;
      placeAt = () => ({ name: 'Alpha' });
    };
  },
}));

const canvas = {
  id: '',
  dataset: {} as Record<string, string>,
  classList: { toggle: vi.fn() },
};
const parent = { append: vi.fn() } as unknown as HTMLElement;
const camera = new THREE.PerspectiveCamera();
const RADIUS = 2;
const body = {
  group: Object.assign(new THREE.Group(), { userData: { radius: RADIUS } }),
} as unknown as CelestialObject;
const at = (radii: number) => {
  camera.position.set(0, 0, radii * RADIUS);
  camera.updateMatrixWorld();
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function layer() {
  const { setupGazetteerOnDemand } = await import('./gazetteerOnDemand');
  const made = setupGazetteerOnDemand(
    new Map([['moon', 1737]]),
    { name: 'earth', radiusKm: 6371 },
    parent
  );
  made.setActive(true);
  return made;
}

beforeEach(() => {
  broken = false;
  vi.clearAllMocks();
  vi.stubGlobal('document', { createElement: () => canvas });
});
afterEach(() => vi.unstubAllGlobals());

describe('les noms de la surface, chargés à l’approche', () => {
  it('rien loin du corps, rien sans nom à écrire, rien quand la couche est éteinte', async () => {
    const made = await layer();
    at(GAZETTEER_LOAD_RADII + 0.1);
    made.draw(camera, body, 'moon', null, null);
    at(3);
    made.draw(camera, body, 'sun', null, null);
    made.draw(camera, undefined, null, null, null);
    made.setActive(false);
    made.draw(camera, body, 'moon', null, null);
    await settle();
    expect(built).not.toHaveBeenCalled();
    expect(made.placeAt(1, 1)).toBeNull();
    // Le canevas est là dès le départ, avec les témoins que lisent les tests de navigateur.
    expect(canvas.classList.toggle.mock.calls).toEqual([
      ['is-visible', true],
      ['is-visible', false],
    ]);
    expect(canvas).toMatchObject({
      id: 'gazetteer-overlay',
      dataset: { names: '0' },
    });
  });

  it.each(['moon', 'earth'])(
    '%s, sous le seuil : une couche, sur le même canevas, et tout lui est délégué',
    async (name) => {
      const made = await layer();
      at(GAZETTEER_LOAD_RADII - 0.1);
      made.draw(camera, body, name, null, null);
      made.draw(camera, body, name, null, null);
      await vi.waitFor(() => expect(setActive).toHaveBeenCalledWith(true));
      expect(built).toHaveBeenCalledTimes(1);
      expect(built.mock.calls[0]![2]).toBe(canvas);
      made.draw(camera, body, name, null, null);
      expect(draw).toHaveBeenCalledWith(camera, body, name, null, null);
      expect(made.placeAt(1, 1)).toEqual({ name: 'Alpha' });
      made.setActive(false);
      expect(setActive).toHaveBeenLastCalledWith(false);
    }
  );

  it('un chargement qui échoue ne se retente pas à chaque image', async () => {
    broken = true;
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const made = await layer();
    at(3);
    made.draw(camera, body, 'moon', null, null);
    await settle();
    await settle();
    broken = false;
    made.draw(camera, body, 'moon', null, null);
    await settle();
    expect(built).not.toHaveBeenCalled();
    now.mockReturnValue(7000);
    made.draw(camera, body, 'moon', null, null);
    await vi.waitFor(() => expect(built).toHaveBeenCalledTimes(1));
    now.mockRestore();
  });
});
