/**
 * LA RÉTENTION ET LE PROFIL DES MODÈLES D'ENGINS (GAL-ENGINE-ADAPTIVE-001, AC2). Pur : aucun DOM, aucun three.
 *
 * Pourquoi : avant ce lot, un modèle appartenait à UNE session de présence et était libéré à la seconde où la
 * caméra changeait de cible. Passer de Hubble à Aqua puis revenir à Hubble retéléchargeait et redécodait Hubble
 * (Draco, sans WebAssembly, donc des secondes en rendu logiciel) alors que le visiteur l'avait quitté deux
 * secondes plus tôt. Les surfaces (GAL-SURFACE-CONTINUITY-002) ont réglé le même problème avec des carreaux
 * RETENUS plutôt que détruits, bornés en durée et en octets : on reprend le PRINCIPE, pas une abstraction commune
 * (un carreau et un maillage n'ont ni la même identité, ni le même coût, ni la même vie).
 *
 * Trois bornes, jamais de rétention illimitée :
 *   - une DURÉE (`ttlMs`) : un modèle quitté depuis plus longtemps est libéré ;
 *   - un NOMBRE d'entrées et une ESTIMATION d'octets (`maxEntries`, `maxBytes`) : au-delà, le moins récemment
 *     utilisé part en premier. `bytes` est une ESTIMATION (octets de géométrie et de textures décodées), pas une
 *     mesure de mémoire du pilote : le registre `?debug-perf` reste la seule mesure du pilote.
 *
 * Le profil (`craftBudgetFor`) suit la règle déjà établie pour les carreaux de surface : un appareil mobile ou un
 * rendu logiciel (le processeur rastérise lui-même) reçoit un budget plus étroit, jamais une scène différente.
 */

export interface CraftProfile {
  /** Appareil mobile (`IS_MOBILE`, figé au démarrage). */
  mobile: boolean;
  /** Rendu logiciel (`isSoftwareRenderer`) : SwiftShader, llvmpipe. */
  software: boolean;
}

export interface CraftBudget {
  /**
   * Diamètre apparent minimal, en pixels, sous lequel le fichier n'est pas chargé : un modèle plus petit n'est
   * qu'un point que le repère peint déjà. `0,5` : le modèle ne se charge que s'il fera au moins un demi-pixel,
   * ce qui, à 900 px de haut et 45 degrés de champ, retombe sur la distance de chargement historique (le plafond
   * `CRAFT_LOAD_RADII`) : le profil standard ne change rien pour un grand écran.
   */
  minLoadPx: number;
  /** Combien de modèles quittés restent en mémoire pour un retour rapide. */
  maxEntries: number;
  /** Estimation des octets (géométrie et textures décodées) au-delà de laquelle le moins récent est libéré. */
  maxBytes: number;
  /** Combien de temps un modèle quitté est gardé (ms). */
  ttlMs: number;
}

const MIB = 1024 * 1024;

/** Le budget d'un profil. Les valeurs sont des CHOIX documentés, pas des mesures matérielles (cf. le rapport du lot). */
export function craftBudgetFor(profile: CraftProfile): CraftBudget {
  if (profile.software)
    // Le processeur dessine : un modèle de 100 000 triangles coûte même minuscule, donc on le charge tard
    // (au moins 3 pixels) et on n'en garde qu'un seul, peu de temps.
    return { minLoadPx: 3, maxEntries: 1, maxBytes: 32 * MIB, ttlMs: 15_000 };
  if (profile.mobile)
    return { minLoadPx: 2, maxEntries: 1, maxBytes: 32 * MIB, ttlMs: 20_000 };
  return { minLoadPx: 0.5, maxEntries: 2, maxBytes: 96 * MIB, ttlMs: 30_000 };
}

/**
 * La distance, en rayons de présentation, à laquelle un modèle fait `minPx` pixels de diamètre, plafonnée à
 * `cap` (la distance de chargement historique). Une fenêtre plus petite ou un budget plus exigeant rapprochent
 * le chargement ; un champ plus étroit (zoom optique) ne l'éloigne jamais au-delà du plafond.
 */
export function loadRadiiFor(
  minPx: number,
  fovDeg: number,
  viewportHeightPx: number,
  cap: number
): number {
  if (!(minPx > 0) || !(fovDeg > 0) || !(viewportHeightPx > 0)) return cap;
  const half = Math.tan((fovDeg * Math.PI) / 360);
  return Math.min(cap, viewportHeightPx / (half * minPx));
}

interface Entry<T> {
  value: T;
  bytes: number;
  /** Quand le modèle a été rangé (ms, horloge de l'appelant) : la durée de rétention part de là. */
  since: number;
}

/**
 * Les modèles quittés, par id de modèle. `take` RETIRE l'entrée (le modèle est de nouveau posé dans la scène : il
 * ne peut pas être à deux endroits) ; `park` range, puis applique les bornes. Toute méthode qui évince rend les
 * valeurs évincées : l'appelant les libère, ce module ne sait rien de ce qu'est un modèle.
 */
export class CraftRetention<T> {
  private readonly entries = new Map<string, Entry<T>>();
  /** Le modèle que la cible SUIVANTE va reprendre : il ne part ni pour le nombre ni pour les octets. */
  private protectedId: string | null = null;

  constructor(private budget: CraftBudget) {}

  /** Change le budget (le profil peut changer en cours de route) ; ce qui dépasse est évincé et rendu. */
  setBudget(budget: CraftBudget, now: number): T[] {
    this.budget = budget;
    return this.sweep(now);
  }

  /**
   * Protège le modèle `id` des bornes de NOMBRE et d'OCTETS (jamais de la durée) : c'est celui que la cible qui
   * s'annonce va reprendre. Sans cela, ranger l'engin qu'on quitte évinçait justement celui vers lequel on va (à une
   * place, A -> B -> A rechargeait A : B, le plus récent, chassait A, le plus ancien, une image avant la reprise).
   * `null` lève la protection. Un modèle protégé qui dépasse le nombre fait partir le plus ancien AUTRE.
   */
  protect(id: string | null): void {
    this.protectedId = id;
  }

  get size(): number {
    return this.entries.size;
  }

  get bytes(): number {
    let total = 0;
    for (const e of this.entries.values()) total += e.bytes;
    return total;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  /** Les ids retenus, du moins récent au plus récent. */
  ids(): string[] {
    return [...this.entries.keys()];
  }

  /** Reprend le modèle retenu pour `id` (et le retire de la rétention), `null` s'il n'y en a pas. */
  take(id: string): T | null {
    const entry = this.entries.get(id);
    if (!entry) return null;
    this.entries.delete(id);
    return entry.value;
  }

  /**
   * Range un modèle quitté. Un modèle déjà retenu sous le même id est ÉVINCÉ (rendu) : jamais deux copies. Une
   * entrée qui dépasse à elle seule `maxBytes` n'est pas gardée (elle est rendue aussitôt avec les autres évincés).
   */
  park(id: string, value: T, bytes: number, now: number): T[] {
    const evicted: T[] = [];
    const previous = this.entries.get(id);
    if (previous) {
      this.entries.delete(id);
      if (previous.value !== value) evicted.push(previous.value);
    }
    if (this.budget.maxEntries <= 0 || bytes > this.budget.maxBytes) {
      evicted.push(value);
      return evicted;
    }
    this.entries.set(id, { value, bytes, since: now });
    return [...evicted, ...this.sweep(now)];
  }

  /** Applique la durée, puis le nombre, puis les octets : le moins récent d'abord. Rend ce qui part. */
  sweep(now: number): T[] {
    const evicted: T[] = [];
    for (const [id, entry] of this.entries)
      if (now - entry.since >= this.budget.ttlMs) {
        this.entries.delete(id);
        evicted.push(entry.value);
      }
    const evictOldest = (): boolean => {
      for (const id of this.entries.keys()) {
        if (id === this.protectedId) continue;
        evicted.push(this.entries.get(id)!.value);
        this.entries.delete(id);
        return true;
      }
      return false;
    };
    while (this.entries.size > this.budget.maxEntries && evictOldest());
    while (this.bytes > this.budget.maxBytes && evictOldest());
    return evicted;
  }

  /** Vide tout (fin de vie du contrôleur) et rend les valeurs. */
  clear(): T[] {
    const all = [...this.entries.values()].map((e) => e.value);
    this.entries.clear();
    return all;
  }
}
