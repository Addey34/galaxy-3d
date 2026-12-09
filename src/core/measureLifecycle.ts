/**
 * LE CYCLE DE VIE D'UNE MESURE — module sans DOM, testé (GAL-SURFACE-SCIENCE-001, continuation).
 *
 * Une mesure est liée à UN relief attaché au moteur de surface : l'identité d'attachement (`attachment`, le
 * jeton d'annulation que le moteur remplace à chaque changement de relief et au détachement). Ce module possède
 * ce qui a fait défaut quand le moteur remplaçait un relief par un autre SANS passer par « aucun relief » :
 *  - la mesure en vol lève `MeasureAborted` (son `isCurrent()` est faux) alors que personne ne l'a invalidée : l'état
 *    « occupé » restait vrai pour toujours ;
 *  - un résultat déjà rendu restait affiché, sous le titre et le crédit du NOUVEAU relief.
 *
 * Règle : l'état (mesure en vol, résultat) appartient à l'identité qui l'a produit ; si l'identité courante n'est
 * plus la sienne, tout est invalidé, une nouvelle mesure peut partir tout de suite, et rien d'ancien ne revient.
 * On ne compare jamais les objets rendus par `heightSource()` (une façade neuve à chaque appel) : seulement `attachment`.
 */
import type { GeoPoint } from './surfaceGeodesy';
import {
  measureProfile,
  MeasureAborted,
  type MeasureResult,
  type ReliefSource,
} from './surfaceMeasure';

/** Un relief lisible, avec l'identité de son attachement au moteur. */
export interface AttachedRelief extends ReliefSource {
  attachment: object;
}

export type LifecycleOutcome =
  /** Le résultat (ou le refus) de la mesure, qui appartient encore au relief courant. */
  | { kind: 'result'; result: MeasureResult }
  /** Une mesure plus récente, ou une invalidation, a pris la place : rien à rendre, rien à effacer. */
  | { kind: 'superseded' }
  /** Le relief a changé ou s'est détaché pendant la mesure : l'état est libre, le résultat est abandonné. */
  | { kind: 'detached' }
  /** La lecture a échoué. */
  | { kind: 'failed' };

export interface MeasureLifecycle {
  /** Une mesure est en vol. Faux dès qu'elle est terminée, abandonnée ou périmée, quelle qu'en soit la cause. */
  readonly busy: boolean;
  /** L'identité du relief auquel appartient la mesure en vol ou le résultat rendu, `null` si aucune. */
  readonly attachment: object | null;
  /** Abandonne la mesure en vol et oublie l'identité : l'appelant efface son résultat. */
  invalidate(): void;
  /**
   * Confronte l'identité courante du relief à celle de l'état. Vrai si l'état en avait une qui n'est plus
   * la bonne (il vient d'être invalidé : l'appelant efface son résultat et se redessine).
   */
  sync(current: object | null): boolean;
  /** Lance une mesure (abandonne la précédente). `current` rend l'identité courante du relief, à l'arrivée. */
  start(
    source: AttachedRelief,
    a: GeoPoint,
    b: GeoPoint,
    current: () => object | null
  ): Promise<LifecycleOutcome>;
}

export function createMeasureLifecycle(): MeasureLifecycle {
  let run = 0;
  let controller: AbortController | null = null;
  let busy = false;
  let bound: object | null = null;

  const invalidate = (): void => {
    run += 1;
    controller?.abort();
    controller = null;
    busy = false;
    bound = null;
  };

  return {
    get busy() {
      return busy;
    },
    get attachment() {
      return bound;
    },
    invalidate,
    sync(current) {
      if (bound === null || current === bound) return false;
      invalidate();
      return true;
    },
    async start(source, a, b, current) {
      invalidate();
      const mine = run;
      const abort = new AbortController();
      controller = abort;
      busy = true;
      bound = source.attachment;
      try {
        const result = await measureProfile(source, a, b, {
          signal: abort.signal,
        });
        if (mine !== run) return { kind: 'superseded' };
        if (current() !== source.attachment) {
          invalidate();
          return { kind: 'detached' };
        }
        busy = false;
        return { kind: 'result', result };
      } catch (error) {
        if (mine !== run) return { kind: 'superseded' };
        invalidate();
        return error instanceof MeasureAborted
          ? { kind: 'detached' }
          : { kind: 'failed' };
      }
    },
  };
}
