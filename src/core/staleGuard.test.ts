import { describe, expect, it } from 'vitest';
import { createStaleGuard } from './staleGuard';

describe('commandes différées', () => {
  it('la dernière commande est seule valable', () => {
    const guard = createStaleGuard();
    const a = guard.issue();
    const b = guard.issue();
    expect(guard.isCurrent(a)).toBe(false);
    expect(guard.isCurrent(b)).toBe(true);
  });
  it('une nouvelle sélection périme la commande en attente, même vers la même cible', () => {
    const guard = createStaleGuard();
    const a = guard.issue();
    guard.invalidate();
    expect(guard.isCurrent(a)).toBe(false);
    expect(guard.isCurrent(guard.issue())).toBe(true);
  });
});
