import { describe, expect, it } from 'vitest';
import {
  acceptLoadedTier,
  keepFinerTier,
  TIER_DOWNGRADE_MARGIN,
} from './lodTexturePolicy';

describe('acceptLoadedTier', () => {
  const base = { appliedPx: 8192, wantedPx: 8192 };

  it('pose tout quand rien n’est posé ou que le palier ne baisse pas', () => {
    expect(
      acceptLoadedTier({
        appliedPx: 0,
        loadedPx: 1024,
        wantedPx: 8192,
        origin: 'initial',
      })
    ).toBe(true);
    expect(
      acceptLoadedTier({
        appliedPx: 2048,
        loadedPx: 2048,
        wantedPx: 2048,
        origin: 'initial',
      })
    ).toBe(true);
    expect(
      acceptLoadedTier({
        appliedPx: 2048,
        loadedPx: 8192,
        wantedPx: 8192,
        origin: 'lod',
      })
    ).toBe(true);
  });

  it('le chargement initial ne remplace JAMAIS un palier plus fin', () => {
    expect(
      acceptLoadedTier({ ...base, loadedPx: 1024, origin: 'initial' })
    ).toBe(false);
  });

  it('une descente du LOD n’est posée que si la caméra la veut encore', () => {
    expect(
      acceptLoadedTier({
        ...base,
        loadedPx: 2048,
        wantedPx: 2048,
        origin: 'lod',
      })
    ).toBe(true);
    expect(
      acceptLoadedTier({
        ...base,
        loadedPx: 2048,
        wantedPx: 8192,
        origin: 'lod',
      })
    ).toBe(false);
    // La caméra veut plus grossier encore : un palier intermédiaire reste plus proche du voulu.
    expect(
      acceptLoadedTier({
        ...base,
        loadedPx: 4096,
        wantedPx: 1024,
        origin: 'lod',
      })
    ).toBe(true);
  });

  it('une largeur inconnue ne bloque rien', () => {
    expect(acceptLoadedTier({ ...base, loadedPx: 0, origin: 'initial' })).toBe(
      true
    );
  });
});

describe('keepFinerTier', () => {
  it('garde le palier fin tant que la marge le sert encore', () => {
    expect(
      keepFinerTier({ currentPx: 8192, nominalPx: 4096, atMarginPx: 8192 })
    ).toBe(true);
  });

  it('le lâche une fois la descente franche', () => {
    expect(
      keepFinerTier({ currentPx: 8192, nominalPx: 4096, atMarginPx: 4096 })
    ).toBe(false);
  });

  it('ne retient jamais une MONTÉE ni un palier égal', () => {
    expect(
      keepFinerTier({ currentPx: 2048, nominalPx: 4096, atMarginPx: 4096 })
    ).toBe(false);
    expect(
      keepFinerTier({ currentPx: 4096, nominalPx: 4096, atMarginPx: 4096 })
    ).toBe(false);
  });

  it('la marge est une vraie marge', () => {
    expect(TIER_DOWNGRADE_MARGIN).toBeGreaterThan(1);
  });
});
