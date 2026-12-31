/**
 * L'INTÉRIEUR D'UN MONDE (lot 35) : la coupe à dessiner et la phrase de chaque couche, d'après `config/interiorIndex.json`.
 * Pur : la fiche et les pages publiées disent la même chose, dans l'unité et la langue de chacune.
 */

/** La mesure telle qu'elle est publiée. `percent` est une part du rayon du monde. */
export interface PublishedMeasure {
  readonly kind: 'thickness' | 'radius' | 'percent';
  readonly value?: number;
  readonly minus?: number;
  readonly plus?: number;
  readonly from?: number;
  readonly to?: number;
  /** La publication ne donne qu'un maximum. */
  readonly bound?: 'max';
}
export interface InteriorLayer {
  readonly name: string;
  readonly topKm: number;
  readonly topRangeKm?: readonly number[];
  /** La publication dit une frontière étalée, sans bord net. */
  readonly diffuse?: boolean;
  /** Absent : la couche se déduit de ses voisines. */
  readonly given?: PublishedMeasure;
}
export interface Interior {
  readonly basis: string;
  readonly note?: string;
  readonly radiusKm: number;
  /** De la surface au centre. */
  readonly layers: readonly InteriorLayer[];
  readonly sources: readonly {
    readonly publisher: string;
    readonly title: string;
    readonly url: string;
    readonly retrieved: string;
  }[];
}

export type InteriorText = (
  key:
    | 'interior.range'
    | 'interior.max'
    | 'interior.thickness'
    | 'interior.radius'
    | 'interior.percent'
    | 'interior.percentSign'
    | 'interior.deducedThickness'
    | 'interior.deducedRadius',
  vars?: Record<string, string>
) => string;

/** Trois chiffres significatifs : une couche déduite n'en sait pas plus que ses voisines. */
const three = (n: number): number => Number(n.toPrecision(3));

/**
 * La phrase d'une couche : la mesure publiée quand il y en a une, sinon l'épaisseur qui reste, en disant qu'elle est déduite.
 * `convert` rend la distance dans l'unité choisie.
 */
export function layerMeasure(
  world: Interior,
  index: number,
  text: InteriorText,
  convert: (km: number) => { value: number; unit: string },
  format: (n: number, digits: number) => string
): string {
  const layer = world.layers[index]!;
  const { given } = layer;
  const { unit } = convert(1);
  const metric = convert(1).value === 1;
  const number = (km: number, exact: boolean): string => {
    const { value } = convert(km);
    return format(exact && metric ? value : three(value), 0);
  };
  if (!given) {
    const last = index === world.layers.length - 1;
    const size = layer.topKm - (last ? 0 : world.layers[index + 1]!.topKm);
    return text(last ? 'interior.deducedRadius' : 'interior.deducedThickness', {
      amount: `${number(size, false)} ${unit}`,
    });
  }
  const { kind, value, minus, plus = minus, from, to } = given;
  const percent = kind === 'percent';
  const km = (n: number): number => (percent ? (n * world.radiusKm) / 100 : n);
  const amountOf = (
    show: (n: number) => string,
    suffix: string,
    bare = false
  ): string => {
    if (value === undefined)
      return text('interior.range', {
        from: show(from!),
        to: show(to!),
        unit: suffix,
      });
    const said =
      bare || minus === undefined
        ? show(value)
        : minus === plus
          ? `${show(value)} ± ${show(minus)}`
          : `${show(value)} (−${show(minus)}, +${show(plus!)})`;
    const whole = `${said}${suffix}`;
    return given.bound ? text('interior.max', { amount: whole }) : whole;
  };
  const amount = amountOf((n) => number(km(n), !percent), ` ${unit}`);
  return percent
    ? text('interior.percent', {
        percent: amountOf(
          (n) => format(n, Number.isInteger(n) ? 0 : 1),
          text('interior.percentSign')
        ),
        // Une conversion n'a pas la précision de la mesure : sans son incertitude.
        amount: amountOf((n) => number(km(n), false), ` ${unit}`, true),
      })
    : text(kind === 'radius' ? 'interior.radius' : 'interior.thickness', {
        amount,
      });
}

/** Une couche entre deux parts du rayon (1 : la surface), et la part au-dessus de laquelle son mélange est fini. */
export interface GradientStop {
  readonly offset: number;
  readonly layer: number;
}

/**
 * Les arrêts d'un dégradé radial, du centre (0) à la surface (1) : un bord net pose deux arrêts au même endroit ; un bord étalé
 * passe d'une couleur à l'autre sur l'intervalle publié, ou sur un dixième du rayon quand il n'est pas chiffré.
 */
export function interiorStops(world: Interior): GradientStop[] {
  const stops: GradientStop[] = [];
  for (let i = world.layers.length - 1; i > 0; i--) {
    const { topKm, topRangeKm, diffuse } = world.layers[i]!;
    const at = topKm / world.radiusKm;
    const [low, high] = !diffuse
      ? [at, at]
      : topRangeKm
        ? [topRangeKm[0]! / world.radiusKm, topRangeKm[1]! / world.radiusKm]
        : [at - 0.05, at + 0.05];
    stops.push({ offset: low, layer: i }, { offset: high, layer: i - 1 });
  }
  return stops.length > 0 ? stops : [{ offset: 1, layer: 0 }];
}

/** Une part de disque, la pointe au centre du monde, en bas : le dessin et ses arcs, pour un rayon de `size`. */
export function wedge(size: number, halfAngleDeg = 32) {
  const a = (halfAngleDeg * Math.PI) / 180;
  const half = size * Math.sin(a);
  const round = (n: number): number => Math.round(n * 100) / 100;
  const ends = (r: number): [number, number, number] => [
    round(half - r * Math.sin(a)),
    round(half + r * Math.sin(a)),
    round(size - r * Math.cos(a)),
  ];
  return {
    width: round(2 * half),
    height: size,
    apexX: round(half),
    outline: (() => {
      const [x1, x2, y] = ends(size);
      return `M${round(half)} ${size}L${x1} ${y}A${size} ${size} 0 0 1 ${x2} ${y}Z`;
    })(),
    /** L'arc à une part du rayon. */
    arc: (part: number): string => {
      const r = round(size * part);
      const [x1, x2, y] = ends(r);
      return `M${x1} ${y}A${r} ${r} 0 0 1 ${x2} ${y}`;
    },
  };
}
