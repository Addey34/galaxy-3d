/**
 * ÉCHELLE DE RÉSOLUTION ADAPTATIVE (GAL-MOBILE-RESILIENCE-001, AC3). Module PUR : un gouverneur qui lit les durées
 * d'image et propose une échelle du rapport de pixels du rendu (1, 0,75 ou 0,5). Sur un appareil qui tient ses
 * images (le cas d'un GPU, d'un téléphone récent) il ne bouge jamais : l'échelle vaut 1 tant que la médiane des
 * durées reste sous `DOWN_MS`. En rendu logiciel ou sur un appareil réellement contraint, le coût d'une image est un
 * nombre de PIXELS (mesuré, ARCHITECTURE § « Moteur adaptatif ») : réduire le rapport de pixels est le levier qui
 * réduit ce coût, sans toucher à la scène, aux positions ni aux interactions (l'interface HTML et la sélection sont
 * en pixels CSS, ils ne dépendent pas du tampon de rendu).
 *
 * Stabilité : une fenêtre glissante de 3 s (au moins 6 images, les images de plus d'une seconde, onglet caché ou
 * rechargement, sont ignorées), un délai de 4 s entre deux changements, une REMONTÉE seulement si la durée PRÉVUE à
 * l'échelle supérieure (médiane x rapport de pixels, borne haute : une partie de l'image ne dépend pas des pixels)
 * reste sous `UP_PREDICTED_MS`, et un verrou de remontée, doublé à chaque rebond (redescente moins de 20 s après une
 * remontée), qui coupe les oscillations. Le choix explicite de qualité de l'utilisateur (`auto` exigé) désactive le
 * gouverneur : décision de l'appelant.
 */
export const RENDER_SCALE_LEVELS = [1, 0.75, 0.5] as const;
export type RenderScale = (typeof RENDER_SCALE_LEVELS)[number];

/** Médiane au-delà de laquelle on descend d'un échelon (moins de ~22 images par seconde). */
export const DOWN_MS = 45;
/** Durée prévue, après remontée, sous laquelle on remonte (marge de 30 % sous le seuil de descente). */
export const UP_PREDICTED_MS = 31;
const WINDOW_MS = 3000;
const MIN_SAMPLES = 6;
const COOLDOWN_MS = 4000;
const BOUNCE_MS = 20_000;
const LOCK_BASE_MS = 30_000;
const MAX_FRAME_MS = 1000;

export interface RenderScaleGovernor {
  /** Une image de `frameMs` terminée à l'instant `now` (ms) ; rend la nouvelle échelle si elle change. */
  push(frameMs: number, now: number): RenderScale | null;
  readonly scale: RenderScale;
  /** Repart de zéro à l'échelle donnée : fenêtre, délais, verrou de remontée. Rien de l'état passé ne survit. */
  reset(scale?: RenderScale): void;
}

export function createRenderScaleGovernor(
  initial: RenderScale = 1
): RenderScaleGovernor {
  let level = RENDER_SCALE_LEVELS.indexOf(initial);
  let samples: { t: number; ms: number }[] = [];
  let lastChange = -Infinity;
  let lastUp = -Infinity;
  let lockUntil = -Infinity;
  let lockMs = LOCK_BASE_MS;

  const median = (): number => {
    const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)]!;
  };
  const change = (next: number, now: number): RenderScale => {
    level = next;
    lastChange = now;
    samples = [];
    return RENDER_SCALE_LEVELS[level]!;
  };

  return {
    get scale() {
      return RENDER_SCALE_LEVELS[level]!;
    },
    reset(scale = 1) {
      level = Math.max(0, RENDER_SCALE_LEVELS.indexOf(scale));
      samples = [];
      lastChange = -Infinity;
      lastUp = -Infinity;
      lockUntil = -Infinity;
      lockMs = LOCK_BASE_MS;
    },
    push(frameMs, now) {
      if (!(frameMs > 0) || frameMs > MAX_FRAME_MS) return null;
      samples.push({ t: now, ms: frameMs });
      while (samples.length && samples[0]!.t < now - WINDOW_MS) samples.shift();
      if (samples.length < MIN_SAMPLES || now - lastChange < COOLDOWN_MS)
        return null;
      const m = median();
      if (m > DOWN_MS && level < RENDER_SCALE_LEVELS.length - 1) {
        // Une redescente juste après une remontée est un rebond : la remontée se verrouille plus longtemps.
        if (now - lastUp < BOUNCE_MS) {
          lockMs *= 2;
          lockUntil = now + lockMs;
        }
        return change(level + 1, now);
      }
      if (level > 0 && now >= lockUntil) {
        const ratio =
          (RENDER_SCALE_LEVELS[level - 1]! / RENDER_SCALE_LEVELS[level]!) ** 2;
        if (m * ratio < UP_PREDICTED_MS) {
          lastUp = now;
          return change(level - 1, now);
        }
      }
      return null;
    },
  };
}

/** Le plus proche échelon de la grille (une échelle étrangère, fixée à la main, ne désynchronise pas le gouverneur). */
function nearestScale(value: number): RenderScale {
  return RENDER_SCALE_LEVELS.reduce((best, level) =>
    Math.abs(level - value) < Math.abs(best - value) ? level : best
  );
}

/** Ce que le contrôleur lit et applique : le mode de qualité, la session XR, l'échelle réellement posée. */
export interface RenderScaleEnvironment {
  /** Vrai en qualité `auto` ; un choix explicite de l'utilisateur le rend faux. */
  isAuto(): boolean;
  isXR(): boolean;
  current(): number;
  apply(scale: number): void;
}

/**
 * LE GOUVERNEUR ET L'ÉCHELLE RÉELLEMENT APPLIQUÉE RESTENT D'ACCORD (GAL-MOBILE-RESILIENCE-001, finalisation). Le
 * gouverneur ne sait rien de ce qui change l'échelle hors de lui : un choix de qualité explicite la rend à 1, la
 * session XR interrompt les images, une échelle fixée à la main la déplace. Le contrôleur tient donc l'invariant :
 * avant chaque décision, l'état du gouverneur est celui de l'échelle posée, et toute sortie d'un mode non automatique
 * ou de la XR repart d'un état NEUF (aucune fenêtre, aucun délai, aucun verrou hérité d'avant).
 */
export function createRenderScaleController(env: RenderScaleEnvironment): {
  frame(frameMs: number, now: number): void;
  readonly governor: RenderScaleGovernor;
} {
  const governor = createRenderScaleGovernor();
  let suspended = false;
  return {
    governor,
    frame(frameMs, now) {
      if (env.isXR()) {
        suspended = true;
        return;
      }
      if (!env.isAuto()) {
        // Préférence explicite : pleine résolution, gouverneur remis à zéro, repris neuf au retour en auto.
        if (env.current() !== 1) env.apply(1);
        governor.reset(1);
        suspended = true;
        return;
      }
      const posed = nearestScale(env.current());
      if (suspended || governor.scale !== posed) {
        governor.reset(posed);
        suspended = false;
        // La première image après une interruption n'est pas une mesure de rendu (XR, bascule de mode).
        return;
      }
      const next = governor.push(frameMs, now);
      if (next !== null) env.apply(next);
    },
  };
}

export type RenderScaleMode =
  { kind: 'off' } | { kind: 'fixed'; scale: number } | { kind: 'auto' };

/**
 * Le MODE de l'échelle de résolution, d'une seule règle (nommée, testée) :
 *  - `?render-scale=off` : pleine résolution ; `=0.75`, `=0.5` : échelle fixée (A/B) ; `=auto` : le gouverneur ;
 *  - sans paramètre : le gouverneur pour un visiteur, MAIS pleine résolution constante pour un navigateur piloté
 *    (`navigator.webdriver`) : 18 spécifications e2e mesurent des pixels, et leur résultat ne doit pas dépendre de la
 *    vitesse du processeur du runner (`terminator.spec.ts`, rougi sinon). Le chemin adaptatif se qualifie en
 *    demandant `?render-scale=auto`.
 */
export function resolveRenderScaleMode(
  search: string,
  webdriver: boolean
): RenderScaleMode {
  const raw = new URLSearchParams(search).get('render-scale');
  if (raw === 'off') return { kind: 'off' };
  if (raw === 'auto') return { kind: 'auto' };
  if (raw !== null) {
    const scale = Number(raw);
    return scale > 0 && scale <= 1 ? { kind: 'fixed', scale } : { kind: 'off' };
  }
  return webdriver ? { kind: 'off' } : { kind: 'auto' };
}
