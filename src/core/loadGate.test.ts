import { describe, expect, it, vi } from 'vitest';
import {
  MAX_CONCURRENT_LOADS,
  acquireLoadSlot,
  activeLoadCount,
  createBusyTracker,
  queuedLoadCount,
} from './loadGate';

describe('porte des chargements', () => {
  it('ne laisse jamais plus de MAX_CONCURRENT_LOADS en cours, les autres attendent', async () => {
    const releases: (() => void)[] = [];
    const granted: number[] = [];
    for (let i = 0; i < 5; i++)
      void acquireLoadSlot(() => false).then((release) => {
        granted.push(i);
        releases.push(release);
      });
    await Promise.resolve();
    expect(activeLoadCount()).toBe(MAX_CONCURRENT_LOADS);
    expect(granted).toEqual([0, 1]);
    expect(queuedLoadCount()).toBe(3);
    releases[0]!();
    await Promise.resolve();
    expect(granted).toEqual([0, 1, 2]);
    expect(activeLoadCount()).toBe(MAX_CONCURRENT_LOADS);
    // Tout rendre : rien ne reste pris.
    releases[1]!();
    await Promise.resolve();
    releases[2]!();
    await Promise.resolve();
    releases[3]!();
    await Promise.resolve();
    releases[4]!();
    expect(activeLoadCount()).toBe(0);
    expect(queuedLoadCount()).toBe(0);
  });

  it('un chargement annulé pendant l attente ne prend aucune place et ne reste pas en suspens', async () => {
    const releases: (() => void)[] = [];
    for (let i = 0; i < MAX_CONCURRENT_LOADS; i++)
      void acquireLoadSlot(() => false).then((r) => releases.push(r));
    await Promise.resolve();
    let cancelled = false;
    let settled = false;
    void acquireLoadSlot(() => cancelled).then(() => {
      settled = true;
    });
    cancelled = true;
    releases[0]!();
    await Promise.resolve();
    expect(settled).toBe(true);
    expect(activeLoadCount()).toBe(MAX_CONCURRENT_LOADS - 1);
    releases[1]!();
    expect(activeLoadCount()).toBe(0);
  });

  it('libérer deux fois ne rend qu une place', async () => {
    const release = await acquireLoadSlot(() => false);
    expect(activeLoadCount()).toBe(1);
    release();
    release();
    expect(activeLoadCount()).toBe(0);
  });
});

describe('compteur d opérations non interruptibles', () => {
  it('résout tout de suite quand rien n est en vol', async () => {
    const tracker = createBusyTracker();
    expect(await tracker.whenIdle(1000)).toBe('idle');
  });

  it('attend la dernière opération en vol, pas la première', async () => {
    const tracker = createBusyTracker();
    tracker.begin();
    tracker.begin();
    let result: string | null = null;
    void tracker.whenIdle(60_000).then((r) => (result = r));
    tracker.end();
    await Promise.resolve();
    expect(result).toBeNull();
    expect(tracker.count()).toBe(1);
    tracker.end();
    await Promise.resolve();
    expect(result).toBe('idle');
  });

  it('un filet borne l attente : une opération qui ne finit jamais ne ferme pas la porte pour toujours', async () => {
    vi.useFakeTimers();
    try {
      const tracker = createBusyTracker();
      tracker.begin();
      const pending = tracker.whenIdle(500);
      await vi.advanceTimersByTimeAsync(499);
      let done = false;
      void pending.then(() => (done = true));
      await Promise.resolve();
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(2);
      expect(await pending).toBe('capped');
    } finally {
      vi.useRealTimers();
    }
  });

  it('un end() en trop ne rend pas le compte négatif', () => {
    const tracker = createBusyTracker();
    tracker.end();
    expect(tracker.count()).toBe(0);
  });
});
