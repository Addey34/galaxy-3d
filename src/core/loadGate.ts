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
