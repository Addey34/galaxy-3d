/**
 * LA FIN DU TRANSFERT, VUE PAR LE NAVIGATEUR (GAL-CI-RELIABILITY-001, 2026-12-01).
 *
 * `core/transferRate` mesure le débit du LIEN. Or l'instant où `fetch().arrayBuffer()` se
 * résout côté JavaScript n'est pas la fin du transfert : c'est le premier moment où le fil
 * principal a pu reprendre la main. Sur un appareil lent, entre les deux passent plusieurs
 * images. Mesuré le 2026-12-01 (images de 1,4 s, 80 requêtes de 119 octets) : 59 ms de
 * transfert au total, 63 603 ms comptées par l'ancienne mesure, soit 0 ko/s pour un lien qui en
 * servait 162. Le pool d'éphémérides en concluait « lien lent » et restait à six requêtes.
 *
 * Resource Timing donne la fin du transfert (`responseEnd`) sur la MÊME horloge que
 * `performance.now()`. Il la donne aussi pour une ressource d'une autre origine, sans
 * `Timing-Allow-Origin` : seuls les détails (taille, requête, réponse) sont mis à zéro, pas
 * `startTime` ni `responseEnd`. C'est le cas de l'origine des éphémérides en production.
 *
 * Deux pièges, payés ici et non découverts plus tard :
 *  - le tampon de Resource Timing est de 250 entrées par défaut, et une scène en charge autant
 *    de textures : une lecture directe de `getEntriesByName` perdrait les entrées d'éphémérides
 *    sans le dire. Un `PerformanceObserver` les reçoit même tampon plein ;
 *  - l'observateur est livré dans une TÂCHE, donc après la reprise du fil principal : on lit
 *    `takeRecords()` au moment de la question, qui rend ce qui est déjà arrivé.
 *
 * Aucune entrée trouvée (navigateur sans Resource Timing, requête servie sans entrée, test) :
 * la réponse est `null` et l'appelant garde l'ancienne mesure. Jamais un débit inventé.
 */

/** Une fin de transfert, en millisecondes de l'horloge de `performance.now()`. */
interface TransferEntry {
  readonly startMs: number;
  readonly endMs: number;
}

/** Ce que l'observateur donne : ce qu'on en lit, rien de plus. */
interface ResourceEntryLike {
  readonly name: string;
  readonly startTime: number;
  readonly responseEnd: number;
}

/** La source d'entrées : un observateur dans le navigateur, une liste dans un test. */
export interface ResourceEntrySource {
  /** Les entrées arrivées depuis la dernière question, tampon de la page non compris. */
  take(): readonly ResourceEntryLike[];
}

/** Combien d'entrées non réclamées on garde par adresse : un corps n'a qu'une requête en vol. */
const MAX_UNCLAIMED_PER_URL = 8;

/**
 * Tolérance entre l'appel à `fetch` et le `startTime` de l'entrée : les deux sont lus sur la
 * même horloge, mais l'entrée commence quand le navigateur prend la requête, jamais avant l'appel.
 */
const START_SLACK_MS = 1;

/** Fabrique d'une source, à qui l'on dit quelles adresses garder (l'observateur voit TOUT). */
export type ResourceSourceFactory = (
  accepts: (name: string) => boolean
) => ResourceEntrySource | null;

export class TransferEndLookup {
  private readonly _makeSource: ResourceSourceFactory;
  private _source: ResourceEntrySource | null | undefined;
  private readonly _watched = new Set<string>();
  private readonly _unclaimed = new Map<string, TransferEntry[]>();

  constructor(makeSource: ResourceSourceFactory) {
    this._makeSource = makeSource;
  }

  /**
   * À appeler AVANT `fetch` : seules les adresses annoncées sont gardées, parce que la page
   * charge des centaines de textures et de tuiles dont personne ici n'a besoin. La source est
   * créée à la première annonce, donc rien n'est observé tant qu'aucune requête ne part.
   */
  watch(url: string): void {
    if (this._source === undefined)
      this._source = this._makeSource((name) => this._watched.has(name));
    this._watched.add(url);
  }

  /**
   * La fin du transfert de la requête sur `url` lancée à `notBeforeMs`, ou `null`. L'entrée est
   * RÉCLAMÉE : une même entrée ne sert pas deux requêtes (deux plages du même fichier, l'une
   * après l'autre, ont chacune la leur).
   */
  endOf(url: string, notBeforeMs: number): number | null {
    const source = this._source;
    if (!source || !Number.isFinite(notBeforeMs)) return null;
    for (const entry of source.take()) {
      if (!this._watched.has(entry.name)) continue;
      if (
        !Number.isFinite(entry.startTime) ||
        !Number.isFinite(entry.responseEnd)
      )
        continue;
      const list = this._unclaimed.get(entry.name) ?? [];
      list.push({ startMs: entry.startTime, endMs: entry.responseEnd });
      if (list.length > MAX_UNCLAIMED_PER_URL) list.shift();
      this._unclaimed.set(entry.name, list);
    }
    const list = this._unclaimed.get(url);
    if (!list) return null;
    // La plus ANCIENNE entrée qui a commencé après l'appel : ce sont les requêtes de cette
    // adresse, dans l'ordre où elles sont parties.
    let pick = -1;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i]!;
      if (entry.startMs < notBeforeMs - START_SLACK_MS) continue;
      if (pick < 0 || entry.startMs < list[pick]!.startMs) pick = i;
    }
    if (pick < 0) return null;
    const [entry] = list.splice(pick, 1);
    // Une fin à zéro est ce que rend une réponse opaque : ce n'est pas une mesure.
    return entry!.endMs > entry!.startMs ? entry!.endMs : null;
  }
}

/**
 * La source du navigateur, ou `null` quand il n'observe pas Resource Timing (Node, vieux
 * navigateur). `buffered: true` rattrape ce qui est arrivé avant l'observateur.
 */
export const browserResourceSource: ResourceSourceFactory = (accepts) => {
  if (typeof PerformanceObserver === 'undefined') return null;
  const supported = PerformanceObserver.supportedEntryTypes;
  if (!supported || !supported.includes('resource')) return null;
  try {
    // Sans rappel la file de l'observateur grossirait sans fin : le rappel range ce qui
    // intéresse dans une réserve que `take` vide, et jette le reste.
    const reserve: ResourceEntryLike[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (accepts(entry.name))
          reserve.push(entry as unknown as ResourceEntryLike);
    });
    observer.observe({ type: 'resource', buffered: true });
    return {
      take: () => {
        const fresh = (
          observer.takeRecords() as unknown as ResourceEntryLike[]
        ).filter((entry) => accepts(entry.name));
        return reserve.splice(0, reserve.length).concat(fresh);
      },
    };
  } catch {
    return null;
  }
};
