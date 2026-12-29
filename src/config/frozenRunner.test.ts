import { describe, expect, it } from 'vitest';
import {
  decideRun,
  frozenSince,
  type RunJob,
} from '../../scripts/lib/frozen-runner.mjs';
import { E2E_TEST_STEP } from '../../scripts/lib/envelope.mjs';

/** Une machine de GitHub figée : la reconnaître, et ne jamais couper une machine qui travaille ni cacher un échec. */
const NOW = Date.parse('2026-12-29T12:00:00Z');
const ago = (minutes: number): string =>
  new Date(NOW - minutes * 60_000).toISOString();
const working = (step: string, minutes: number, name = 'lot'): RunJob => ({
  name,
  status: 'in_progress',
  conclusion: null,
  started_at: ago(minutes + 2),
  steps: [
    {
      name: 'Set up job',
      status: 'completed',
      started_at: ago(minutes + 2),
      completed_at: ago(minutes),
    },
    { name: step, status: 'in_progress', started_at: ago(minutes) },
  ],
});
const done = (conclusion: string): RunJob => ({
  name: conclusion,
  status: 'completed',
  conclusion,
});
const running = { status: 'in_progress' };

describe('frozenSince', () => {
  it('laisse aux tests leur garde-fou de 30 min, et 15 min aux autres étapes', () => {
    expect(frozenSince(working(E2E_TEST_STEP, 32), NOW)).toBeNull();
    expect(frozenSince(working(E2E_TEST_STEP, 34), NOW)?.step).toBe(
      E2E_TEST_STEP
    );
    expect(frozenSince(working('Run actions/checkout', 17), NOW)).toBeNull();
    expect(
      frozenSince(working('Run actions/checkout', 19), NOW)
    ).not.toBeNull();
  });

  it('voit une machine muette entre deux étapes, ou qui n’en a jamais commencé', () => {
    const between: RunJob = {
      ...working('x', 40),
      steps: [
        { name: 'a', status: 'completed', completed_at: ago(40) },
        { name: 'b', status: 'pending', started_at: null },
      ],
    };
    expect(frozenSince(between, NOW)?.since).toBe(ago(40));
    const never = { ...working('x', 40), steps: [] };
    expect(frozenSince(never, NOW)?.since).toBe(ago(42));
  });

  it('ne dit rien d’un job en attente ou fini', () => {
    const queued = { ...working('x', 90), status: 'queued' };
    expect(frozenSince(queued, NOW)).toBeNull();
    expect(frozenSince(done('success'), NOW)).toBeNull();
  });
});

describe('decideRun', () => {
  const frozen = working(E2E_TEST_STEP, 50, 'figé');

  it('n’annule que lorsqu’il ne reste que des machines figées', () => {
    expect(decideRun(running, [done('success'), frozen], NOW)).toMatchObject({
      action: 'unfreeze',
      frozen: [{ name: 'figé' }],
    });
    const busy = working(E2E_TEST_STEP, 10);
    expect(decideRun(running, [frozen, busy], NOW).action).toBe('wait');
  });

  it('ne relance pas quand un job a échoué : la relance cacherait l’échec', () => {
    expect(decideRun(running, [done('failure'), frozen], NOW).action).toBe(
      'red'
    );
  });

  it('attend un run qui avance ou qui n’a pas commencé, et s’arrête à sa fin', () => {
    expect(decideRun(running, [working('x', 1)], NOW).action).toBe('wait');
    expect(decideRun({ status: 'queued' }, [], NOW).action).toBe('wait');
    expect(decideRun({ status: 'completed' }, [frozen], NOW).action).toBe(
      'done'
    );
  });
});
