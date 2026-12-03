/**
 * LA PORTE DES CHARGEMENTS LOURDS (GAL-SPACECRAFT-EXPLORATION-001) : un nombre borné de chargements en
 * même temps, les autres attendent leur tour. Maths pures et file, sans DOM ni Three.js.
 *
 * Un changement de cible rapide (sondes qu'on parcourt à la palette) lance un chargement par sonde ;
 * chacun est annulé au changement suivant, mais l'annulation d'un décodage de texture par le navigateur
 * n'est pas instantanée. La porte garantit qu'il n'y en a jamais plus de `MAX_CONCURRENT_LOADS` à la
 * fois, et qu'un chargement annulé alors qu'il attendait ne démarre jamais.
 */
export const MAX_CONCURRENT_LOADS = 2;

let active = 0;
interface Waiter {
  cancelled: () => boolean;
  grant: (release: () => void) => void;
}
const queue: Waiter[] = [];

export function activeLoadCount(): number {
  return active;
}

export function queuedLoadCount(): number {
  return queue.length;
}

function pump(): void {
  while (active < MAX_CONCURRENT_LOADS && queue.length > 0) {
    const waiter = queue.shift()!;
    // Un chargement annulé pendant l'attente rend sa place sans jamais démarrer.
    if (waiter.cancelled()) {
      waiter.grant(() => undefined);
      continue;
    }
    active++;
    let released = false;
    waiter.grant(() => {
      if (released) return;
      released = true;
      active--;
      pump();
    });
  }
}

/**
 * Attend une place. `cancelled` est lu au moment où elle se libère : vrai, aucune place n'est prise et la
 * promesse résout quand même, avec une libération sans effet (l'appelant teste lui-même son annulation :
 * rien ne reste jamais en suspens).
 */
export function acquireLoadSlot(cancelled: () => boolean): Promise<() => void> {
  return new Promise((resolve) => {
    queue.push({
      cancelled,
      grant: resolve,
    });
    pump();
  });
}

/**
 * Compte des opérations NON INTERRUPTIBLES encore en vol (le décodage d'une texture embarquée par le navigateur) pour
 * que la place d'un chargement annulé ne soit rendue qu'une fois elles terminées : annuler ne doit pas laisser des
 * décodages réels s'accumuler derrière une porte qui croirait la place libre.
 */
export interface BusyTracker {
  begin(): void;
  end(): void;
  count(): number;
  /** Résout `'idle'` quand plus rien n'est en vol, ou `'capped'` après `capMs` (filet : une porte ne reste jamais fermée). */
  whenIdle(capMs: number): Promise<'idle' | 'capped'>;
}

export function createBusyTracker(): BusyTracker {
  let busy = 0;
  let waiters: (() => void)[] = [];
  return {
    begin: () => {
      busy++;
    },
    end: () => {
      busy = Math.max(0, busy - 1);
      if (busy > 0) return;
      const ready = waiters;
      waiters = [];
      for (const wake of ready) wake();
    },
    count: () => busy,
    whenIdle: (capMs) =>
      busy === 0
        ? Promise.resolve('idle')
        : new Promise((resolve) => {
            const timer = setTimeout(() => {
              waiters = waiters.filter((w) => w !== wake);
              resolve('capped');
            }, capMs);
            const wake = () => {
              clearTimeout(timer);
              resolve('idle');
            };
            waiters.push(wake);
          }),
  };
}
