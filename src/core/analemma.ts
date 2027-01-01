/**
 * LE HUIT DU SOLEIL (lot 61) : la même heure à la montre, chaque jour de l'année, et la place du Soleil dans le ciel. Pur.
 *
 * La montre avance d'un pas égal ; le Soleil, non. Son avance ou son retard (l'équation du temps) et sa hauteur se lisent ici sur la vraie
 * place du Soleil au-dessus du globe, sans formule d'almanach : témoins dans le test. Les minutes sont celles du monde, 1 440 par jour.
 */
import type { SkyPoint } from './groundSky';

const RAD = Math.PI / 180;
const MINUTES_PER_DEG = 4;

/** Le point du globe qui a le Soleil au zénith, longitude EST. */
export interface SunOverhead {
  readonly lonDeg: number;
  readonly latDeg: number;
}

export interface AnalemmaDay {
  readonly ms: number;
  /** Minutes dont le Soleil devance la montre ; négatif : il est en retard. */
  readonly aheadMin: number;
  readonly latDeg: number;
}

const wrap = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Une année du monde, en `count` jours également espacés, à partir de `startMs`. `dayMs` : son jour solaire, signé. */
export function analemma(
  overhead: (ms: number) => SunOverhead | null,
  startMs: number,
  yearMs: number,
  dayMs: number,
  count = 120
): AnalemmaDay[] {
  const turn = Math.sign(dayMs);
  const raw: { ms: number; drift: number; latDeg: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const ms = startMs + (i / count) * yearMs;
    const sun = overhead(ms);
    if (!sun) return [];
    const drift = sun.lonDeg + (360 * (ms - startMs)) / dayMs;
    const before = raw.at(-1)?.drift ?? drift;
    raw.push({ ms, drift: before + wrap(drift - before), latDeg: sun.latDeg });
  }
  // Le jour publié est arrondi : ce qui reste de dérive au bout de l'année lui revient, pas au Soleil.
  const slope = (raw[count]!.drift - raw[0]!.drift) / count;
  const days = raw.slice(0, count).map((d, i) => d.drift - slope * i);
  const mean = days.reduce((sum, d) => sum + d, 0) / count;
  return days.map((drift, i) => ({
    ms: raw[i]!.ms,
    aheadMin: -turn * (drift - mean) * MINUTES_PER_DEG,
    latDeg: raw[i]!.latDeg,
  }));
}

/** Où est le Soleil dans le ciel de cette latitude, quand la montre dit `hour`. */
export function sunAtClock(
  { aheadMin, latDeg }: Pick<AnalemmaDay, 'aheadMin' | 'latDeg'>,
  placeLatDeg: number,
  hour: number
): SkyPoint {
  const h = ((hour - 12) * 15 + aheadMin / MINUTES_PER_DEG) * RAD;
  const [d, p] = [latDeg * RAD, placeLatDeg * RAD];
  const up =
    Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  const north =
    Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(h);
  const east = -Math.cos(d) * Math.sin(h);
  return {
    azDeg: (Math.atan2(east, north) / RAD + 360) % 360,
    altDeg: Math.asin(Math.min(1, Math.max(-1, up))) / RAD,
  };
}

/** Les quatre saisons du nord, par leur rang dans l'année : le Soleil passe l'équateur vers le nord, puis au plus haut, et ainsi de suite. */
export function seasonStarts(days: readonly AnalemmaDay[]): {
  spring: number;
  summer: number;
  autumn: number;
  winter: number;
} {
  const next = (i: number): number => days[(i + 1) % days.length]!.latDeg;
  const best = (score: (i: number) => number): number =>
    days.reduce((top, _, i) => (score(i) > score(top) ? i : top), 0);
  return {
    spring: days.findIndex((d, i) => d.latDeg < 0 && next(i) >= 0),
    summer: best((i) => days[i]!.latDeg),
    autumn: days.findIndex((d, i) => d.latDeg >= 0 && next(i) < 0),
    winter: best((i) => -days[i]!.latDeg),
  };
}
