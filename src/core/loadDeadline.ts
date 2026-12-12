/**
 * LA DURÉE BORNÉE D'UN CHARGEMENT (GAL-SURFACE-STREAMING-RESILIENCE-001).
 *
 * Défaut reproduit en production : un service qui ne répond RIEN (ni en-tête, ni erreur) laisse la requête ouverte
 * sans limite ; six requêtes IGN muettes occupaient les six places du moteur, et plus rien n'était demandé tant que
 * la vue ne changeait pas. Chaque chargement porte donc une échéance, en DEUX temps :
 *
 *  - jusqu'aux en-têtes de la réponse (`LOAD_HEADERS_MS`) : une latence de serveur, indépendante du débit ;
 *  - puis, une fois les en-têtes reçus, un délai NEUF pour le corps et son décodage (`LOAD_BODY_MS`), qui dépend du
 *    débit du réseau.
 *
 * Mesuré le 2026-12-12 depuis un poste filaire, 36 tuiles par hôte, 6 en parallèle : une réponse arrivée met au plus
 * 0,3 s (EOX), 0,55 s (GIBS), 0,86 s (IGN) et 0,08 s (nos hauteurs), corps compris ; 3 requêtes IGN sur 36 n'avaient
 * rien reçu au bout de 60 s. Les deux délais laissent donc un facteur dix et plus au-dessus de la réponse saine. Un
 * réseau beaucoup plus lent n'est pas condamné : chaque silence constaté DOUBLE les délais suivants
 * (`loadDeadline`), jusqu'à `LOAD_DEADLINE_MAX_MS`.
 *
 * L'expiration n'est PAS une annulation : elle rejette par `LoadTimeoutError` (jamais `AbortError`), pour que
 * l'appelant la compte comme un échec passager et la redemande. Fonctionne sans `AbortSignal.timeout` ni
 * `AbortSignal.any` (Safari 14).
 */

export const LOAD_HEADERS_MS = 8000;
export const LOAD_BODY_MS = 20_000;
export const LOAD_DEADLINE_MAX_MS = 60_000;

export interface LoadDeadline {
  /** Jusqu'aux en-têtes. */
  headersMs: number;
  /** Puis pour le corps et le décodage, à partir des en-têtes. */
  bodyMs: number;
}

/** Les délais après `silences` expirations (celles de l'hôte ou de la tuile) : ils doublent, plafonnés. */
export function loadDeadline(silences: number): LoadDeadline {
  const factor = 2 ** Math.min(3, Math.max(0, Math.floor(silences) || 0));
  return {
    headersMs: Math.min(LOAD_DEADLINE_MAX_MS, LOAD_HEADERS_MS * factor),
    bodyMs: Math.min(LOAD_DEADLINE_MAX_MS, LOAD_BODY_MS * factor),
  };
}

export class LoadTimeoutError extends Error {
  constructor(readonly ms: number) {
    super(`aucune réponse en ${Math.round(ms / 1000)} s`);
    this.name = 'TimeoutError';
  }
}

function abortError(): Error {
  const error = new Error('chargement annulé');
  error.name = 'AbortError';
  return error;
}

/**
 * Exécute `run` sous échéance. `run` reçoit un signal ENFANT (abandonné à l'expiration comme à l'annulation du
 * parent) et `onHeaders`, à appeler quand la réponse commence à arriver.
 *
 * La promesse rendue se règle à l'expiration ou à l'annulation MÊME SI l'opération ignore le signal (un décodage
 * d'image ne s'annule pas) : une valeur arrivée ensuite est remise à `dispose`, jamais à l'appelant. Aucun minuteur
 * ni écouteur ne survit au règlement.
 */
export function withDeadline<T>(
  parent: AbortSignal,
  deadline: LoadDeadline,
  run: (signal: AbortSignal, onHeaders: () => void) => Promise<T>,
  dispose?: (value: T) => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (parent.aborted) {
      reject(abortError());
      return;
    }
    const child = new AbortController();
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (): boolean => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      parent.removeEventListener('abort', onParentAbort);
      return true;
    };
    const arm = (ms: number): void => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!finish()) return;
        // D'abord le rejet (avec SA raison), puis l'annulation : l'`AbortError` que `run` lèvera ne compte plus.
        reject(new LoadTimeoutError(ms));
        child.abort();
      }, ms);
    };
    const onParentAbort = (): void => {
      if (!finish()) return;
      reject(abortError());
      child.abort();
    };
    parent.addEventListener('abort', onParentAbort);
    arm(deadline.headersMs);
    let answered = false;
    const onHeaders = (): void => {
      if (settled || answered) return;
      answered = true;
      arm(deadline.bodyMs);
    };
    let running: Promise<T>;
    try {
      running = run(child.signal, onHeaders);
    } catch (error) {
      running = Promise.reject(error as Error);
    }
    running.then(
      (value) => {
        if (finish()) resolve(value);
        else dispose?.(value);
      },
      (error: unknown) => {
        if (finish()) reject(error as Error);
      }
    );
  });
}
