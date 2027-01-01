/**
 * LE CADRE OÙ UNE VISITE REJOUE UN PASSAGE DEVANT LE SOLEIL (lot 65) : le dessin de `ui/sunTransitView`, au-dessus de la scène et sous la carte
 * de la visite. Il joue en boucle tant qu'il est montré ; qui demande moins de mouvement voit le milieu du passage, immobile.
 */
import './transitStage.css';
import { sunTransit } from '@/config/sunTransits';
import type { TransitStepView } from '@/core/tourEngine';
import { prefersReducedMotion } from './labShared';
import { createTransitView, namedPlace } from './sunTransitView';

const PLAY_MS = 18_000;
const REST_MS = 2_000;

export interface TransitStage {
  show(view: TransitStepView): void;
  hide(): void;
}

export function createTransitStage(): TransitStage {
  const root = document.createElement('figure');
  root.id = 'transit-stage';
  root.hidden = true;
  const text = document.createElement('figcaption');
  const view = createTransitView();
  root.append(view.canvas, text);
  document.body.append(root);
  let frame = 0;
  let began = 0;
  let day: readonly [number, number] = [0, 1];

  const tick = (ms: number): void => {
    const share = Math.min(1, ((ms - began) % (PLAY_MS + REST_MS)) / PLAY_MS);
    view.seek(day[0] + (day[1] - day[0]) * share);
    text.textContent = view.story();
    frame = requestAnimationFrame(tick);
  };
  const hide = (): void => {
    cancelAnimationFrame(frame);
    root.hidden = true;
  };
  return {
    show({ transit: id, place, compare }) {
      const transit = sunTransit(id);
      if (!transit) return hide();
      cancelAnimationFrame(frame);
      root.hidden = false;
      view.show({
        transit,
        place: place ? namedPlace(place) : null,
        other: compare ? namedPlace(compare) : null,
      });
      text.textContent = view.story();
      if (prefersReducedMotion()) return;
      day = view.daylight();
      began = performance.now();
      frame = requestAnimationFrame(tick);
    },
    hide,
  };
}
