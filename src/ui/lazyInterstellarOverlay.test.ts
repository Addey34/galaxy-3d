import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INTERSTELLAR_OBJECTS } from '@/config/interstellar';

const calls = vi.hoisted(() => ({ log: [] as string[], created: 0 }));
vi.mock('./interstellarOverlay', () => ({
  InterstellarOverlay: class {
    constructor() {
      calls.created += 1;
    }
    setPositionSource() {
      calls.log.push('source');
    }
    setOcclusion() {
      calls.log.push('occlusion');
    }
    setHiddenNames(n: ReadonlySet<string>) {
      calls.log.push(`hidden:${[...n].length}`);
    }
    setHiddenLabelNames() {
      calls.log.push('labels');
    }
    setTrajectoryNames(n: ReadonlySet<string>) {
      calls.log.push(`paths:${[...n].join(',')}`);
    }
    setTarget(n: string | null) {
      calls.log.push(`target:${n}`);
    }
    mount() {
      calls.log.push('mount');
    }
    setActive(a: boolean) {
      calls.log.push(`active:${a}`);
    }
    markerAt() {
      return 'ʻOumuamua';
    }
    update() {
      calls.log.push('update');
    }
  },
}));

import { createLazyInterstellarOverlay } from './lazyInterstellarOverlay';

const names = INTERSTELLAR_OBJECTS.map((o) => o.name);

function stubDom() {
  const stub = {
    id: '',
    width: 0,
    height: 0,
    dataset: {} as Record<string, string>,
    classList: { toggle: vi.fn() },
    remove: vi.fn(),
  };
  vi.stubGlobal('document', {
    createElement: () => stub,
    body: { append: vi.fn() },
  });
  vi.stubGlobal('window', {
    innerWidth: 800,
    innerHeight: 450,
    devicePixelRatio: 1,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  return stub;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createLazyInterstellarOverlay', () => {
  beforeEach(() => {
    calls.log.length = 0;
    calls.created = 0;
  });

  it('au repos : un canevas publié, des objets dormants, la vraie couche NON chargée', async () => {
    const stub = stubDom();
    const layer = createLazyInterstellarOverlay();
    const setDormant = vi.fn();
    layer.mount();
    layer.setPositionSource({ setDormant } as never);
    layer.setHiddenNames(new Set(names));
    layer.setTrajectoryNames(new Set());
    layer.setActive(true);
    layer.update({} as never, new Date(), 0);
    await flush();
    expect(calls.created).toBe(0);
    expect(stub.id).toBe('interstellar-overlay');
    expect(stub.dataset['tracks']).toBe(String(names.length));
    expect(stub.width).toBe(800);
    // Les trois objets sont dormants : le service ne charge rien pour eux.
    expect(setDormant.mock.calls.at(-1)![0].size).toBe(names.length);
    expect(layer.markerAt(1, 1)).toBeNull();
  });

  it('un objet sélectionné charge la couche UNE fois et rejoue l’état dans l’ordre', async () => {
    stubDom();
    const layer = createLazyInterstellarOverlay();
    layer.mount();
    layer.setPositionSource({ setDormant: vi.fn() } as never);
    layer.setHiddenNames(new Set(names));
    layer.setActive(true);
    layer.setTarget(names[0]!);
    layer.setTarget(names[0]!);
    layer.setTrajectoryNames(new Set([names[1]!]));
    layer.update({} as never, new Date(), 0);
    await flush();
    expect(calls.created).toBe(1);
    expect(calls.log.slice(0, 7)).toEqual([
      'source',
      'occlusion',
      `hidden:${names.length}`,
      'labels',
      `paths:${names[1]}`,
      `target:${names[0]}`,
      'mount',
    ]);
    expect(calls.log).toContain('active:true');
    // Ensuite tout est délégué.
    expect(layer.markerAt(1, 1)).toBe('ʻOumuamua');
    layer.update({} as never, new Date(), 0);
    expect(calls.log.at(-1)).toBe('update');
  });

  it('un objet montré (non masqué) charge la couche', async () => {
    stubDom();
    const layer = createLazyInterstellarOverlay();
    layer.mount();
    layer.setHiddenNames(new Set(names.slice(1)));
    layer.update({} as never, new Date(), 0);
    await flush();
    expect(calls.created).toBe(1);
  });
});

describe('reprise après un import rejeté', () => {
  it('une seule tentative tant que l’intention ne change pas, une nouvelle si elle change', async () => {
    stubDom();
    vi.resetModules();
    let imports = 0;
    vi.doMock('./interstellarOverlay', () => {
      imports += 1;
      throw new Error('réseau');
    });
    const { createLazyInterstellarOverlay: make } =
      await import('./lazyInterstellarOverlay');
    const layer = make();
    layer.mount();
    layer.setPositionSource({ setDormant: vi.fn() } as never);
    layer.setHiddenNames(new Set(names.slice(1)));
    for (let i = 0; i < 5; i += 1) {
      layer.update({} as never, new Date(), 0);
      await flush();
    }
    expect(imports).toBe(1);
    // Un autre objet devient pertinent : une nouvelle tentative, une seule.
    layer.setHiddenNames(new Set(names.slice(2)));
    for (let i = 0; i < 5; i += 1) {
      layer.update({} as never, new Date(), 0);
      await flush();
    }
    expect(imports).toBe(2);
    vi.doUnmock('./interstellarOverlay');
  });
});
