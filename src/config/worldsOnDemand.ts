/**
 * DEMANDER UN MONDE QUI N'EST PAS AU DÉMARRAGE. La seule porte : choix dans une liste, recherche, visite, lien direct, réglage, ou
 * planète qu'on vient regarder (`ensureCompanions`).
 *
 * Un monde est PRÊT quand il est au catalogue et dans la scène, à sa place. Pour les mondes du démarrage c'est vrai tout de suite, et
 * rien ici ne charge quoi que ce soit : l'index des mondes tardifs (`config/lateWorlds.ts`) n'est demandé que pour un nom inconnu.
 */
import type { JoinedWorlds } from './lateWorlds';
import { NAVIGABLE_BODIES } from './navigable';

type LateWorldsModule = typeof import('./lateWorlds');

let module: Promise<LateWorldsModule> | null = null;
/** Les mondes en route : au catalogue peut-être, pas encore dans la scène. */
const pending = new Map<string, Promise<boolean>>();
let placeInScene: ((worlds: JoinedWorlds) => Promise<void>) | null = null;
const listeners = new Set<(names: readonly string[]) => void>();
/** Ce qui est entré AVANT la scène (lien direct) : elle le lit en se construisant. */
let early: JoinedWorlds['ephemerides'] = {};

export function lateWorldsModule(): Promise<LateWorldsModule> {
  module ??= import('./lateWorlds').catch((error: unknown) => {
    module = null; // un lien qui a lâché : la prochaine demande réessaie
    throw error;
  });
  return module;
}

/** Le monde est au catalogue ET dans la scène. */
export const worldReady = (name: string): boolean =>
  NAVIGABLE_BODIES.has(name) && !pending.has(name);

/** La scène existe : ce qui entre désormais au catalogue passe aussi par elle. */
export function attachScene(
  place: (worlds: JoinedWorlds) => Promise<void>
): void {
  placeInScene = place;
}

export const earlyEphemerides = (): JoinedWorlds['ephemerides'] => early;

/** Prévenu quand des mondes sont prêts, avant que celui qui les a demandés ne reprenne la main. */
export function onWorldsJoined(
  listener: (names: readonly string[]) => void
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let revision = 0;

/**
 * Une table tirée du catalogue, refaite quand un monde tardif y entre. Une table construite une fois au chargement d'un module
 * ignorerait tout ce qui arrive après : `lateWorldTables.test.ts` refuse cette forme dans l'interface.
 */
export function perCatalogue<T>(build: () => T): () => T {
  let builtAt = -1;
  let value: T;
  return () => {
    if (builtAt !== revision) {
      value = build();
      builtAt = revision;
    }
    return value;
  };
}

/**
 * On regarde ce corps : les petites lunes proches de sa planète entrent aussi (celles des anneaux, pas les irrégulières, trop loin pour
 * être vues de là). Un échec se tait : personne ne les a demandées, et regarder la planète de nouveau réessaie.
 */
export async function ensureCompanions(name: string): Promise<void> {
  try {
    const { companionsOf } = await lateWorldsModule();
    const names = companionsOf(name);
    if (names.length > 0) await ensureWorlds(names);
  } catch {
    /* L'index n'est pas arrivé. */
  }
}

async function join(names: readonly string[]): Promise<void> {
  const worlds = await (await lateWorldsModule()).joinCatalogue(names);
  revision++;
  if (placeInScene) await placeInScene(worlds);
  else early = { ...early, ...worlds.ephemerides };
  for (const listener of listeners) listener(worlds.names);
}

/**
 * Rend ces mondes prêts. Vrai quand ils le sont TOUS ; faux si un nom n'existe nulle part, ou si le réseau n'a pas répondu (une
 * nouvelle demande réessaie).
 */
export async function ensureWorlds(names: readonly string[]): Promise<boolean> {
  const missing = names.filter((name) => !NAVIGABLE_BODIES.has(name));
  const fresh = missing.filter((name) => !pending.has(name));
  if (fresh.length > 0) {
    const run = join(fresh).then(
      () => true,
      () => false
    );
    for (const name of fresh) pending.set(name, run);
    void run.finally(() => {
      for (const name of fresh) pending.delete(name);
    });
  }
  await Promise.all(names.map((name) => pending.get(name)));
  return names.every(worldReady);
}
