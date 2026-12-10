import { describe, expect, it } from 'vitest';

import {
  createMeasureLifecycle,
  type AttachedRelief,
} from './measureLifecycle';
import { MAX_PARALLEL_TILES } from './surfaceMeasure';
import { sourceOf } from './surfaceMeasure.fixtures';

/**
 * LE CYCLE DE VIE D'UNE MESURE (GAL-SURFACE-SCIENCE-001, continuation).
 *
 * Le défaut : le moteur remplace un relief par un autre SANS passer par « aucun relief ». La mesure en vol levait
 * `MeasureAborted` alors que personne ne l'avait invalidée, et l'état « occupé » restait vrai pour toujours ; un
 * résultat déjà rendu restait affiché sous le crédit du nouveau relief. Ce fichier rejoue ce remplacement.
 */
const field = (lat: number, lon: number): number => 10 * lat + 2 * lon;
const A = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
const B = { latitudeDeg: 1.5, longitudeDeg: 0.5 };

/** Un relief attaché de l'essai : l'identité est un objet, le « moteur » (`world.current`) la remplace à volonté. */
interface World {
  current: object | null;
}
function reliefOf(world: World): AttachedRelief & {
  requested: string[];
  /** Les lectures LANCÉES (à l'appel de `tile`, avant le signal du test), pas celles qui ont fini. */
  launched: string[];
  gate: Promise<void>;
  release: () => void;
} {
  const attachment = {};
  world.current = attachment;
  const base = sourceOf(field);
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const read = base.tile;
  const launched: string[] = [];
  const relief = Object.assign(base, {
    attachment,
    launched,
    gate,
    release,
    isCurrent: () => world.current === attachment,
    // Les lectures attendent le signal du test : la mesure est « en vol » tant qu'on ne le donne pas.
    tile: async (index: Parameters<typeof read>[0]) => {
      launched.push(`${index.level}/${index.row}/${index.column}`);
      await gate;
      return read(index);
    },
  });
  return relief;
}

describe('un relief remplacé par un autre, sans jamais être absent', () => {
  it('abandonne la mesure en vol, libère l’état, et laisse repartir une mesure tout de suite', async () => {
    const world: World = { current: null };
    const old = reliefOf(world);
    const life = createMeasureLifecycle();
    const pending = life.start(old, A, B, () => world.current);
    expect(life.busy).toBe(true);
    expect(life.attachment).toBe(old.attachment);

    // Le moteur pose un AUTRE relief : l'ancien n'est plus courant, l'état ne passe jamais par « aucun relief ».
    const next = reliefOf(world);
    const launchedAtSwap = old.launched.length;
    next.release();
    old.release();
    const outcome = await pending;

    expect(outcome.kind).toBe('detached');
    expect(life.busy).toBe(false);
    expect(life.attachment).toBeNull();
    // Les lectures déjà en vol finissent, mais AUCUNE n'est lancée sur l'ancien relief après son remplacement.
    expect(launchedAtSwap).toBeGreaterThan(0);
    expect(old.launched.length).toBe(launchedAtSwap);

    // Une nouvelle mesure part immédiatement, sur le nouveau relief seulement.
    const again = life.start(next, A, B, () => world.current);
    const second = await again;
    expect(second.kind).toBe('result');
    expect(life.busy).toBe(false);
    expect(next.requested.length).toBeGreaterThan(0);
    expect(old.launched.length).toBe(launchedAtSwap);
  });

  it('ne rend pas le résultat d’un relief remplacé à l’instant même où il finissait', async () => {
    const world: World = { current: null };
    const old = reliefOf(world);
    old.release();
    const life = createMeasureLifecycle();
    // L'ancien relief répond encore (il est « courant » pour la mesure) mais l'identité du monde a déjà changé :
    // la confrontation d'arrivée l'attrape, même quand `isCurrent()` n'a pas encore basculé.
    old.isCurrent = () => true;
    const outcome = await life.start(old, A, B, () => ({}));
    expect(outcome.kind).toBe('detached');
    expect(life.busy).toBe(false);
    expect(life.attachment).toBeNull();
  });

  it('un résultat rendu est abandonné quand l’identité change (sync), une fois, pas quand elle ne change pas', async () => {
    const world: World = { current: null };
    const relief = reliefOf(world);
    relief.release();
    const life = createMeasureLifecycle();
    const outcome = await life.start(relief, A, B, () => world.current);
    expect(outcome.kind).toBe('result');
    expect(life.attachment).toBe(relief.attachment);

    // Même identité : rien ne bouge, même après plusieurs confrontations.
    expect(life.sync(relief.attachment)).toBe(false);
    expect(life.sync(relief.attachment)).toBe(false);
    expect(life.attachment).toBe(relief.attachment);

    // Autre identité (jamais « aucune ») : l'état est invalidé une fois.
    expect(life.sync({})).toBe(true);
    expect(life.attachment).toBeNull();
    expect(life.sync({})).toBe(false);
  });

  it('un détachement (plus aucune identité) invalide aussi un résultat rendu', async () => {
    const world: World = { current: null };
    const relief = reliefOf(world);
    relief.release();
    const life = createMeasureLifecycle();
    await life.start(relief, A, B, () => world.current);
    expect(life.sync(null)).toBe(true);
    expect(life.attachment).toBeNull();
  });
});

describe('invalider et remplacer une mesure', () => {
  it('invalider arrête les lectures : aucune requête nouvelle, aucun état occupé, et une autre mesure peut partir', async () => {
    const world: World = { current: null };
    const relief = reliefOf(world);
    const life = createMeasureLifecycle();
    // Une diagonale qui demande plus de tuiles que de lectures simultanées : une seconde vague existerait.
    const far = { latitudeDeg: 2.7, longitudeDeg: 2.7 };
    const pending = life.start(
      relief,
      { latitudeDeg: 0.1, longitudeDeg: 0.1 },
      far,
      () => world.current
    );
    const launchedAtInvalidation = relief.launched.length;
    expect(launchedAtInvalidation).toBe(MAX_PARALLEL_TILES);
    life.invalidate();
    expect(life.busy).toBe(false);
    expect(life.attachment).toBeNull();
    relief.release();
    expect((await pending).kind).toBe('superseded');
    // Les lectures déjà en vol finissent, aucune autre n'est LANCÉE après l'invalidation.
    expect(relief.launched.length).toBe(launchedAtInvalidation);

    const next = reliefOf(world);
    next.release();
    expect((await life.start(next, A, B, () => world.current)).kind).toBe(
      'result'
    );
  });

  it('une mesure plus récente remplace la précédente, qui ne rend rien', async () => {
    const world: World = { current: null };
    const relief = reliefOf(world);
    const life = createMeasureLifecycle();
    const first = life.start(relief, A, B, () => world.current);
    const second = life.start(relief, A, B, () => world.current);
    relief.release();
    expect((await first).kind).toBe('superseded');
    expect((await second).kind).toBe('result');
    expect(life.busy).toBe(false);
  });

  it('une lecture qui échoue rend l’état libre', async () => {
    const world: World = { current: null };
    const relief = reliefOf(world);
    relief.release();
    relief.tile = async () => {
      throw new Error('réseau');
    };
    const life = createMeasureLifecycle();
    expect((await life.start(relief, A, B, () => world.current)).kind).toBe(
      'failed'
    );
    expect(life.busy).toBe(false);
    expect(life.attachment).toBeNull();
  });
});
