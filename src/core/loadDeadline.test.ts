import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOAD_BODY_MS,
  LOAD_DEADLINE_MAX_MS,
  LOAD_HEADERS_MS,
  LoadTimeoutError,
  loadDeadline,
  withDeadline,
} from './loadDeadline';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const never = () => new Promise<number>(() => undefined);
const outcome = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: Error) => error.name
  );

describe('la durée bornée d’un chargement', () => {
  it('les délais doublent à chaque silence, plafonnés', () => {
    expect(loadDeadline(0)).toEqual({
      headersMs: LOAD_HEADERS_MS,
      bodyMs: LOAD_BODY_MS,
    });
    expect(loadDeadline(1).headersMs).toBe(2 * LOAD_HEADERS_MS);
    expect(loadDeadline(99)).toEqual({
      headersMs: LOAD_DEADLINE_MAX_MS,
      bodyMs: LOAD_DEADLINE_MAX_MS,
    });
    expect(loadDeadline(Number.NaN).headersMs).toBe(LOAD_HEADERS_MS);
  });

  it('expire en LoadTimeoutError (jamais AbortError) et annule l’opération', async () => {
    let child: AbortSignal | null = null;
    const result = outcome(
      withDeadline(new AbortController().signal, loadDeadline(0), (signal) => {
        child = signal;
        return never();
      })
    );
    await vi.advanceTimersByTimeAsync(LOAD_HEADERS_MS);
    expect(await result).toBe(new LoadTimeoutError(0).name);
    expect(child!.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('les en-têtes reçus donnent au corps un délai NEUF, une seule fois', async () => {
    let settled = false;
    const result = outcome(
      withDeadline(
        new AbortController().signal,
        loadDeadline(0),
        (_signal, onHeaders) => {
          setTimeout(onHeaders, LOAD_HEADERS_MS - 1);
          // Un second appel ne repousse rien.
          setTimeout(onHeaders, LOAD_HEADERS_MS + 1000);
          return never();
        }
      )
    ).then((value) => {
      settled = true;
      return value;
    });
    await vi.advanceTimersByTimeAsync(LOAD_HEADERS_MS - 2 + LOAD_BODY_MS);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await result).toBe('TimeoutError');
  });

  it('une annulation du parent rejette aussitôt, même si l’opération ignore le signal', async () => {
    const parent = new AbortController();
    const removed = vi.spyOn(parent.signal, 'removeEventListener');
    const result = outcome(withDeadline(parent.signal, loadDeadline(0), never));
    parent.abort();
    expect(await result).toBe('AbortError');
    expect(removed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('une valeur arrivée après coup est remise à `dispose`, jamais à l’appelant', async () => {
    let resolve!: (value: number) => void;
    const dispose = vi.fn();
    const result = outcome(
      withDeadline(
        new AbortController().signal,
        loadDeadline(0),
        () => new Promise<number>((done) => (resolve = done)),
        dispose
      )
    );
    await vi.advanceTimersByTimeAsync(LOAD_HEADERS_MS);
    resolve(7);
    await vi.advanceTimersByTimeAsync(0);
    expect(await result).toBe('TimeoutError');
    expect(dispose).toHaveBeenCalledWith(7);
  });

  it('réussite : la valeur passe, plus aucun minuteur ni écouteur', async () => {
    const parent = new AbortController();
    const removed = vi.spyOn(parent.signal, 'removeEventListener');
    await expect(
      withDeadline(parent.signal, loadDeadline(0), async () => 3)
    ).resolves.toBe(3);
    expect(removed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
