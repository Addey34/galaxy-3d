/**
 * D'OÙ VENAIENT LES PIERRES FILMÉES (lot 53) : la porte d'entrée, seule au démarrage. `stoneOrbitLayer` et son relevé ne se chargent qu'à la
 * première demande (la fiche de la Terre, la couche des météorites, ou une visite).
 */
import type { StoneEnvironment, StoneOrbitLayer } from './stoneOrbitLayer';

export interface StoneOrbits {
  /** Montre le chemin de cette pierre, ou de toutes ; `card` : avec sa carte. Résout une fois la caméra arrivée. */
  show(stone: string, card?: boolean): Promise<void>;
  /** La visite est finie : ce qu'elle a dessiné s'efface. */
  endTour(): void;
  update: StoneOrbitLayer['update'];
}

export function setupStoneOrbits(env: StoneEnvironment): StoneOrbits {
  let loading: Promise<StoneOrbitLayer> | null = null;
  let ready: StoneOrbitLayer | null = null;
  return {
    async show(stone, card = false) {
      const layer = await (loading ??= import('./stoneOrbitLayer')
        .then((m) => m.setupStoneOrbitLayer(env))
        .then((layer) => (ready = layer))
        .catch(() => {
          loading = null;
          return null as never;
        }));
      await layer?.show(stone, card);
    },
    endTour() {
      ready?.endTour();
    },
    update: (...frame) => ready?.update(...frame),
  };
}
