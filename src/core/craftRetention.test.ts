import { describe, expect, it } from 'vitest';
import {
  CraftRetention,
  craftBudgetFor,
  loadRadiiFor,
  type CraftBudget,
} from './craftRetention';
import {
  CRAFT_LOAD_RADII,
  modelVisible,
  nextFarSince,
  shouldLoadModel,
} from './craftPresence';

const MIB = 1024 * 1024;
const BUDGET: CraftBudget = {
  minLoadPx: 0.5,
  maxEntries: 2,
  maxBytes: 10 * MIB,
  ttlMs: 1000,
};

describe('rétention des modèles quittés : les trois bornes', () => {
  it('range, reprend (la reprise RETIRE l entrée), et ne reprend jamais deux fois', () => {
    const r = new CraftRetention<string>(BUDGET);
    expect(r.park('a', 'A', MIB, 0)).toEqual([]);
    expect(r.has('a')).toBe(true);
    expect(r.take('a')).toBe('A');
    expect(r.take('a')).toBeNull();
    expect(r.size).toBe(0);
  });

  it('au-delà du nombre d entrées, le moins récent part en premier', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A', MIB, 0);
    r.park('b', 'B', MIB, 1);
    expect(r.park('c', 'C', MIB, 2)).toEqual(['A']);
    expect(r.ids()).toEqual(['b', 'c']);
  });

  it('au-delà des octets estimés, on évince jusqu à tenir ; une entrée trop grosse seule n est pas gardée', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A', 6 * MIB, 0);
    expect(r.park('b', 'B', 6 * MIB, 1)).toEqual(['A']);
    expect(r.bytes).toBe(6 * MIB);
    expect(r.park('c', 'C', 11 * MIB, 2)).toEqual(['C']);
    expect(r.ids()).toEqual(['b']);
  });

  it('le modèle protégé (celui de la cible annoncée) échappe au nombre : le plus ancien AUTRE part', () => {
    const r = new CraftRetention<string>({ ...BUDGET, maxEntries: 1 });
    r.park('a', 'A', MIB, 0);
    r.protect('a');
    // Sans protection, B (le plus récent) chasserait A, le plus ancien : c'est le défaut que ceci garde.
    expect(r.park('b', 'B', MIB, 1)).toEqual(['B']);
    expect(r.ids()).toEqual(['a']);
    r.protect(null);
    expect(r.park('c', 'C', MIB, 2)).toEqual(['A']);
  });

  it('la protection ne retient pas au-delà de la durée', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A', MIB, 0);
    r.protect('a');
    expect(r.sweep(1000)).toEqual(['A']);
  });

  it('après la durée, l entrée est rendue (au tick, sans qu aucun autre modèle n arrive)', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A', MIB, 100);
    expect(r.sweep(1099)).toEqual([]);
    expect(r.sweep(1100)).toEqual(['A']);
    expect(r.size).toBe(0);
  });

  it('ranger sous un id déjà retenu rend l ancien : jamais deux copies', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A1', MIB, 0);
    expect(r.park('a', 'A2', MIB, 1)).toEqual(['A1']);
    expect(r.ids()).toEqual(['a']);
    // Le même objet rangé deux fois n est pas rendu (il est encore retenu).
    expect(r.park('a', 'A2', MIB, 2)).toEqual([]);
  });

  it('changer de budget évince aussitôt ce qui dépasse, clear rend tout', () => {
    const r = new CraftRetention<string>(BUDGET);
    r.park('a', 'A', MIB, 0);
    r.park('b', 'B', MIB, 1);
    expect(r.setBudget({ ...BUDGET, maxEntries: 1 }, 2)).toEqual(['A']);
    expect(r.clear()).toEqual(['B']);
    expect(r.size).toBe(0);
    expect(
      new CraftRetention<string>({ ...BUDGET, maxEntries: 0 }).park(
        'x',
        'X',
        1,
        0
      )
    ).toEqual(['X']);
  });
});

describe('profil matériel et distance de chargement par taille apparente', () => {
  it('le rendu logiciel et le mobile ont un budget plus étroit que le standard, jamais plus large', () => {
    const standard = craftBudgetFor({ mobile: false, software: false });
    for (const profile of [
      { mobile: true, software: false },
      { mobile: false, software: true },
      { mobile: true, software: true },
    ]) {
      const b = craftBudgetFor(profile);
      expect(b.minLoadPx).toBeGreaterThan(standard.minLoadPx);
      expect(b.maxEntries).toBeLessThanOrEqual(standard.maxEntries);
      expect(b.maxBytes).toBeLessThanOrEqual(standard.maxBytes);
      expect(b.ttlMs).toBeLessThanOrEqual(standard.ttlMs);
    }
  });

  it('le profil standard retombe sur la distance historique à 900 px et 45 degrés : rien ne change pour un grand écran', () => {
    expect(
      loadRadiiFor(
        craftBudgetFor({ mobile: false, software: false }).minLoadPx,
        45,
        900,
        CRAFT_LOAD_RADII
      )
    ).toBe(CRAFT_LOAD_RADII);
  });

  it('la distance se calcule sur la taille apparente : trois pixels à 900 px et 45 degrés, 724 rayons', () => {
    expect(loadRadiiFor(3, 45, 900, CRAFT_LOAD_RADII)).toBeCloseTo(724.2, 0);
    // Chaque doublement de la hauteur double la distance ; le plafond tient.
    expect(loadRadiiFor(3, 45, 1800, CRAFT_LOAD_RADII)).toBeCloseTo(1448.4, 0);
    expect(loadRadiiFor(3, 45, 5000, CRAFT_LOAD_RADII)).toBe(CRAFT_LOAD_RADII);
  });

  it('une entrée dégénérée retombe sur le plafond, jamais sur zéro ni sur NaN', () => {
    for (const bad of [
      [0, 45, 900],
      [3, 0, 900],
      [3, 45, 0],
      [Number.NaN, 45, 900],
    ] as const)
      expect(loadRadiiFor(bad[0], bad[1], bad[2], CRAFT_LOAD_RADII)).toBe(
        CRAFT_LOAD_RADII
      );
  });

  it('les décisions de chargement, de visibilité et de libération suivent la distance passée', () => {
    const r = 1;
    expect(shouldLoadModel(700, false, r, 724)).toBe(true);
    expect(shouldLoadModel(800, false, r, 724)).toBe(false);
    expect(modelVisible(false, 800, r, 724)).toBe(false);
    // Hystérésis de 10 % : déjà visible, il reste dessiné un peu plus loin.
    expect(modelVisible(true, 790, r, 724)).toBe(true);
    // Libération au double de la distance de chargement.
    expect(nextFarSince(null, 1400, 5, r, 724)).toBeNull();
    expect(nextFarSince(null, 1500, 5, r, 724)).toBe(5);
  });
});
