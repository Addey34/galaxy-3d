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
