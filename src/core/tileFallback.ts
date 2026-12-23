/**
 * LES ANCÊTRES DE REPLI (GAL-SURFACE-MULTILOD-001) : quels carreaux GROSSIERS montrer sous les feuilles
 * voulues que rien ne couvre encore. Pur, sans Three.js.
 *
 * Mesuré sur un parcours reproductible (`scripts/measure-surface-continuity.mjs`) : pendant une descente
 * vers Rome, la moitié des carreaux voulus restaient découverts (la texture globale se voyait à leur
 * place) pendant 16,6 s ; une feuille absente sans parent posé laisse voir un saut de finesse de
 * plusieurs niveaux quand elle arrive. Son ancêtre `levels` niveaux plus haut couvre aussi ses voisines
 * (4^levels feuilles) et reste valable d'un cran de molette à l'autre : le demander d'abord (ou le
 * reprendre parmi les carreaux retenus, sans requête) referme le trou plus tôt et réduit le saut.
 *
 * Règles : jamais plus grossier que le premier niveau peint (un carreau plus grossier que la texture
 * livrée du corps dégraderait la vue) ; une feuille déjà posée, ou couverte par un carreau posé franc
 * (parent gardé, enfant déjà là), n'en demande pas ; un ancêtre qui est lui-même une feuille voulue
 * n'est pas compté deux fois ; au plus `max` ancêtres (mémoire graphique bornée).
 */
import type { TileIndex } from './tilePyramid';

/**
 * La clé d'un carreau en UN nombre : ce module tourne à chaque image sur des centaines de carreaux et tous leurs
 * ancêtres, et une clé en texte y coûtait l'essentiel du temps. 22 bits par axe (niveau 20 compris), exact sous 2^53.
 */
const AXIS = 2 ** 22;
const keyOf = (index: TileIndex): number =>
  (index.level * AXIS + index.row) * AXIS + index.column;

/** Le carreau `coarse` contient-il `fine` (ou l'inverse) ? */
export function tilesOverlap(a: TileIndex, b: TileIndex): boolean {
  const [coarse, fine] = a.level <= b.level ? [a, b] : [b, a];
  const k = 2 ** (fine.level - coarse.level);
  return (
    Math.floor(fine.row / k) === coarse.row &&
    Math.floor(fine.column / k) === coarse.column
  );
}

/** L'ancêtre d'un carreau au niveau `level` (plus grossier ou égal). */
export function ancestorAt(index: TileIndex, level: number): TileIndex {
  const k = 2 ** (index.level - level);
  return {
    level,
    row: Math.floor(index.row / k),
    column: Math.floor(index.column / k),
  };
}

/**
 * L'INDEX DE COUVERTURE d'un ensemble de carreaux posés : en temps proportionnel à (carreaux × profondeur),
 * et non au produit des deux listes. La première version comparait chaque feuille à chaque carreau posé :
 * ~6 ms par passe pour 512 feuilles et 500 carreaux sur un PC rapide (mesuré le 2026-11-26), bien plus sur un
 * processeur lent ou un téléphone, à chaque passe du moteur (régression de GAL-SURFACE-MULTILOD-001, trouvée
 * par la CI de `main`).
 */
export interface CoverageIndex {
  /** Niveau du carreau posé le plus fin qui contient `index` (lui compris), ou `null`. */
  coarserOrSelf(index: TileIndex): number | null;
  /** Un carreau posé PLUS FIN est-il à l'intérieur de `index` ? */
  hasFiner(index: TileIndex): boolean;
}

/**
 * `floorLevel` : aucun carreau ne se pose ni ne se demande plus grossier (le premier niveau peint) ; les
 * ancêtres sous lui ne sont ni indexés ni cherchés.
 */
export function coverageIndex(
  solid: readonly TileIndex[],
  floorLevel = 0
): CoverageIndex {
  const own = new Set<number>();
  const inside = new Set<number>();
  let lowest = Number.POSITIVE_INFINITY;
  for (const p of solid) {
    own.add(keyOf(p));
    lowest = Math.min(lowest, p.level);
    for (let level = p.level - 1; level >= floorLevel; level -= 1)
      inside.add(keyOf(ancestorAt(p, level)));
  }
  return {
    coarserOrSelf(index) {
      for (let level = index.level; level >= lowest; level -= 1)
        if (own.has(keyOf(ancestorAt(index, level)))) return level;
      return null;
    },
    hasFiner(index) {
      return inside.has(keyOf(index));
    },
  };
}

export interface FallbackOptions {
  /** Feuilles voulues par la sélection, dans son ordre. */
  leaves: readonly TileIndex[];
  /** La feuille est-elle déjà posée ? */
  painted(index: TileIndex): boolean;
  /** Carreaux posés FRANCS (ni retenus, ni en fondu) de la génération courante. */
  solid: readonly TileIndex[];
  firstDrawableLevel: number;
  /** Niveaux au-dessus de la feuille (0 : aucun repli). */
  levels: number;
  /**
   * Carreaux déjà posés mais retenus, ou en vol. Un ancêtre assez grossier parmi eux est GARDÉ au lieu d'en
   * demander un autre : pendant un zoom continu le niveau des feuilles monte à chaque cran, donc `leaf.level −
   * levels` aussi, et l'ancêtre de repli changeait avant d'être arrivé.
   */
  standing?: readonly TileIndex[];
  /**
   * LE RELAIS : une feuille déjà couverte, mais par un carreau plus grossier qu'elle de plus de `relayGap`
   * niveaux, redemande un ancêtre plus proche. Absent : jamais.
   */
  relayGap?: number;
  max: number;
  /**
   * Niveau d'une SECONDE couverture, d'une autre source, à demander d'abord sous cette feuille, ou `null`
   * (GAL-SURFACE-STREAMING-RESILIENCE-001) : une feuille d'imagerie régionale a ses ancêtres chez le MÊME
   * fournisseur ; si lui se tait, seule la mosaïque de base peut couvrir ce sol.
   */
  coverLevelAt?(leaf: TileIndex): number | null;
}

export function fallbackAncestors(options: FallbackOptions): TileIndex[] {
  const { leaves, painted, solid, firstDrawableLevel, levels, max } = options;
  if (levels <= 0 || max <= 0) return [];
  const leafKeys = new Set(leaves.map(keyOf));
  const covered = coverageIndex(solid, firstDrawableLevel);
  const out: TileIndex[] = [];
  const seen = new Set<number>();
  const uncovered = leaves.filter(
    (leaf) =>
      !painted(leaf) &&
      covered.coarserOrSelf(leaf) === null &&
      !covered.hasFiner(leaf)
  );
  const push = (leaf: TileIndex, level: number): void => {
    if (level < firstDrawableLevel || level >= leaf.level) return;
    const ancestor = ancestorAt(leaf, level);
    const key = keyOf(ancestor);
    if (seen.has(key) || leafKeys.has(key) || out.length >= max) return;
    seen.add(key);
    out.push(ancestor);
  };
  // Les couvertures d'une autre source d'abord : ce sont elles qui tiennent si la source des feuilles se tait.
  if (options.coverLevelAt)
    for (const leaf of uncovered) {
      const level = options.coverLevelAt(leaf);
      if (level !== null) push(leaf, level);
    }
  const standing = coverageIndex(options.standing ?? [], firstDrawableLevel);
  const levelAbove = (leaf: TileIndex, up: number): number =>
    Math.max(firstDrawableLevel, leaf.level - up);
  // Sous une vue large, les ancêtres à `levels` niveaux peuvent dépasser `max` : un cran plus grossier en demande
  // quatre fois moins et couvre TOUT, là où le plafond laissait des feuilles sans repli.
  const lowerable = uncovered.filter((leaf) => leaf.level > firstDrawableLevel);
  const count = (up: number): number =>
    new Set(
      lowerable.map((leaf) => keyOf(ancestorAt(leaf, levelAbove(leaf, up))))
    ).size;
  let lift = levels;
  while (
    count(lift) > max &&
    lowerable.some((leaf) => leaf.level - lift > firstDrawableLevel)
  )
    lift += 1;
  /** Demande un ancêtre `up` niveaux plus haut, ou garde celui, aussi grossier, qui est déjà en route. */
  const ask = (leaf: TileIndex, up: number, cover: number | null): void => {
    const level = levelAbove(leaf, up);
    if (level >= leaf.level) return;
    const kept = standing.coarserOrSelf(ancestorAt(leaf, level));
    push(
      leaf,
      kept !== null && (cover === null || kept > cover) ? kept : level
    );
  };
  for (const leaf of uncovered) ask(leaf, lift, null);
  if (options.relayGap !== undefined)
    for (const leaf of leaves) {
      const cover = covered.coarserOrSelf(leaf);
      if (cover === null || leaf.level - cover <= options.relayGap) continue;
      if (!painted(leaf) && !covered.hasFiner(leaf)) ask(leaf, levels, cover);
    }
  return out;
}

/**
 * Part des feuilles en attente qu'un groupe grossier doit couvrir pour paraître. Pas 1 : pendant un zoom continu
 * de nouvelles feuilles entrent au bord du champ à chaque cran, et un seul ancêtre encore en vol là-bas laissait
 * nu tout le sol sous la caméra (mesuré au-dessus de Rome : 7,8 s au lieu de 4,7 s).
 */
export const COARSE_READY_SHARE = 0.9;

/**
 * LE SOL GROSSIER D'ABORD (2026-12-23) : quels carreaux RETENUS montrer sans attendre les feuilles.
 *
 * Les feuilles se révèlent en groupe (`core/tileReveal`), et pendant un zoom continu ce groupe n'est jamais
 * complet : la texture globale restait seule à l'écran jusqu'à 8 s, alors que des ancêtres déjà décodés
 * auraient couvert le sol. Ils se montrent donc ensemble dès qu'ils couvrent `COARSE_READY_SHARE` des feuilles
 * découvertes, jamais un par un : un îlot net au milieu du flou est ce que la révélation groupée évite. Même
 * règle, à part, pour le relais : des ancêtres plus proches sous les feuilles trop en avance sur leur couverture.
 *
 * Rend les carreaux à montrer, aucun tant qu'il faut attendre.
 */
export function coarseGroup(options: {
  leaves: readonly TileIndex[];
  /** Carreaux francs, ou dont le fondu a commencé. */
  shown: readonly TileIndex[];
  /** Carreaux posés, décodés, encore retenus. */
  held: readonly TileIndex[];
  firstDrawableLevel: number;
  relayGap?: number;
}): TileIndex[] {
  const { leaves, firstDrawableLevel, relayGap } = options;
  const shown = coverageIndex(options.shown, firstDrawableLevel);
  const held = coverageIndex(options.held, firstDrawableLevel);
  const bare = { waiting: 0, covered: 0, tiles: new Map<number, TileIndex>() };
  const relay = { waiting: 0, covered: 0, tiles: new Map<number, TileIndex>() };
  const horizon: TileIndex[] = [];
  for (const leaf of leaves) {
    if (shown.hasFiner(leaf)) continue;
    const cover = shown.coarserOrSelf(leaf);
    // Une feuille déjà au niveau le plus grossier (l'horizon) n'a pas d'ancêtre et se charge en dernier : on ne
    // l'attend pas, mais elle paraît avec le groupe si elle est là.
    if (leaf.level <= firstDrawableLevel) {
      if (cover === null && held.coarserOrSelf(leaf) !== null)
        horizon.push(leaf);
      continue;
    }
    if (
      cover !== null &&
      (relayGap === undefined || leaf.level - cover <= relayGap)
    )
      continue;
    const group = cover === null ? bare : relay;
    group.waiting += 1;
    // Un ancêtre d'abord : montrer la feuille seule ferait un îlot net. À défaut, elle-même.
    const level =
      held.coarserOrSelf(ancestorAt(leaf, leaf.level - 1)) ??
      held.coarserOrSelf(leaf);
    if (level === null || (cover !== null && level <= cover)) continue;
    group.covered += 1;
    const tile = ancestorAt(leaf, level);
    group.tiles.set(keyOf(tile), tile);
  }
  const ready = (group: typeof bare): TileIndex[] =>
    group.covered > 0 && group.covered >= group.waiting * COARSE_READY_SHARE
      ? [...group.tiles.values()]
      : [];
  const ground = ready(bare);
  return [...ground, ...(ground.length > 0 ? horizon : []), ...ready(relay)];
}
