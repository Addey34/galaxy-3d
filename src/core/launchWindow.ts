/**
 * PARTIR VERS UNE AUTRE PLANÈTE (lot 39) : quand, en combien de temps, et à quel prix.
 *
 * Le trajet est celui d'un engin lancé d'un coup, puis laissé à la seule attraction du Soleil : une ellipse qui part d'où est la planète de
 * départ ce jour-là et arrive où sera l'autre à la date d'arrivée. Trouver cette ellipse connaissant les deux lieux et la durée est le
 * PROBLÈME DE LAMBERT, résolu ici par les variables universelles (une seule écriture pour ellipse et hyperbole).
 *
 * Ce que ce calcul ne compte pas : l'aide d'une autre planète au passage, la poussée continue d'un moteur ionique, et les corrections en
 * route. Les vraies sondes parties d'un coup vers Mars et Vénus en sont les témoins (`launchWindow.test.ts`).
 */
import { Body, HelioState } from 'astronomy-engine';
// Convention d'échelle de temps (ΔT) installée dans astronomy-engine : cf. timeScale.ts.
import './timeScale';
import { MU_SUN_AU3_PER_DAY2 } from './twoBodyPropagation';

export type Vec = readonly [number, number, number];
export interface State {
  readonly r: Vec;
  readonly v: Vec;
}

const DAY_MS = 86_400_000;
/** Une vitesse d'une unité astronomique par jour, en km/s. */
export const AU_PER_DAY_KM_S = 149_597_870.7 / 86_400;

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec): number => Math.sqrt(dot(a, a));
const gap = (a: Vec, b: Vec): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Les fonctions de Stumpff C(z) et S(z), par leur série près de zéro. */
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-3)
    return [1 / 2 - z / 24 + (z * z) / 720, 1 / 6 - z / 120 + (z * z) / 5040];
  const s = Math.sqrt(Math.abs(z));
  return z > 0
    ? [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]
    : [(1 - Math.cosh(s)) / z, (s - Math.sinh(s)) / (s * z)];
}

/**
 * Les vitesses au départ et à l'arrivée du trajet de `r1` à `r2` en `days` jours, dans le sens de rotation des planètes (`north` : le nord
 * de leur plan), en moins d'un tour. `null` si les deux lieux sont alignés avec le Soleil : le plan du trajet n'est alors pas défini.
 */
export function lambert(
  r1: Vec,
  r2: Vec,
  days: number,
  north: Vec,
  mu = MU_SUN_AU3_PER_DAY2
): { v1: Vec; v2: Vec } | null {
  const [a, b] = [norm(r1), norm(r2)];
  if (!(a > 0 && b > 0 && days > 0)) return null;
  const cross: Vec = [
    r1[1] * r2[2] - r1[2] * r2[1],
    r1[2] * r2[0] - r1[0] * r2[2],
    r1[0] * r2[1] - r1[1] * r2[0],
  ];
  const cos = Math.min(1, Math.max(-1, dot(r1, r2) / (a * b)));
  const short = dot(cross, north) >= 0;
  const A = (short ? 1 : -1) * Math.sqrt(a * b * (1 + cos));
  if (Math.abs(A) < 1e-9 || norm(cross) < 1e-9) return null;

  const root = Math.sqrt(mu) * days;
  const yOf = (z: number, c: number, s: number): number =>
    a + b + (A * (z * s - 1)) / Math.sqrt(c);
  // La durée croît avec z : dichotomie, sûre partout, de l'hyperbole franche au tour complet.
  let low = -4 * Math.PI * Math.PI;
  let high = 4 * Math.PI * Math.PI;
  for (let i = 0; i < 60; i++) {
    const z = (low + high) / 2;
    const [c, s] = stumpff(z);
    const y = yOf(z, c, s);
    if (y < 0 || Math.pow(y / c, 1.5) * s + A * Math.sqrt(y) < root) low = z;
    else high = z;
    if (high - low < 1e-11) break;
  }
  const z = (low + high) / 2;
  const [c, s] = stumpff(z);
  const y = yOf(z, c, s);
  if (!(y > 0)) return null;
  const time = (Math.pow(y / c, 1.5) * s + A * Math.sqrt(y)) / Math.sqrt(mu);
  if (Math.abs(time - days) > 1e-3 * days) return null;
  const f = 1 - y / a;
  const g = A * Math.sqrt(y / mu);
  const gDot = 1 - y / b;
  const axis = (i: 0 | 1 | 2): [number, number] => [
    (r2[i] - f * r1[i]) / g,
    (gDot * r2[i] - r1[i]) / g,
  ];
  const [x, w, u] = [axis(0), axis(1), axis(2)];
  return { v1: [x[0], w[0], u[0]], v2: [x[1], w[1], u[1]] };
}

/** Le nord de l'écliptique J2000 en repère équatorial, celui des positions d'astronomy-engine. */
const EPS = (84_381.448 / 3600) * (Math.PI / 180);
export const ECLIPTIC_NORTH: Vec = [0, -Math.sin(EPS), Math.cos(EPS)];

/** L'équatorial J2000 ramené au plan de l'écliptique, vu de son nord. */
export const toEcliptic = (v: Vec): Vec => [
  v[0],
  v[1] * Math.cos(EPS) + v[2] * Math.sin(EPS),
  -v[1] * Math.sin(EPS) + v[2] * Math.cos(EPS),
];

export function planetState(body: Body, ms: number): State {
  const s = HelioState(body, new Date(ms));
  return { r: [s.x, s.y, s.z], v: [s.vx, s.vy, s.vz] };
}

export interface Trip {
  readonly departMs: number;
  readonly days: number;
  /** Vitesse gardée une fois sorti de l'attraction de la planète de départ, et vitesse d'approche de l'autre, en km/s. */
  readonly leaveKmS: number;
  readonly arriveKmS: number;
  readonly from: State;
  readonly to: State;
  readonly v1: Vec;
}

export const arrivalOf = (trip: Trip): number =>
  trip.departMs + trip.days * DAY_MS;

/** La vitesse à ajouter depuis une orbite basse pour s'éloigner à `leaveKmS` : on part d'autant mieux qu'on pousse près du sol. */
export function boostKmS(
  leaveKmS: number,
  gmKm3S2: number,
  orbitKm: number
): number {
  return (
    Math.sqrt(leaveKmS * leaveKmS + (2 * gmKm3S2) / orbitKm) -
    Math.sqrt(gmKm3S2 / orbitKm)
  );
}

export interface Planet {
  readonly body: Body;
  /** Rayon moyen de l'orbite, en UA, et année, en jours. */
  readonly au: number;
  readonly year: number;
}

/** Le demi-tour d'ellipse qui touche les deux orbites : la durée de référence d'un voyage économe. */
export function halfEllipseDays(a: Planet, b: Planet): number {
  return (
    Math.PI * Math.sqrt(Math.pow((a.au + b.au) / 2, 3) / MU_SUN_AU3_PER_DAY2)
  );
}

/** Au bout de combien de jours les deux planètes se retrouvent dans la même position l'une par rapport à l'autre. */
export const meetingDays = (a: Planet, b: Planet): number =>
  1 / Math.abs(1 / a.year - 1 / b.year);

export class TripPlanner {
  private readonly states = new Map<string, State>();
  readonly halfTrip: number;
  readonly cycle: number;
  /** Le pas des durées essayées : la centième partie du voyage de référence, un jour au moins. */
  private readonly step: number;

  constructor(
    readonly from: Planet,
    readonly to: Planet
  ) {
    this.halfTrip = halfEllipseDays(from, to);
    this.cycle = meetingDays(from, to);
    this.step = Math.max(1, Math.round(this.halfTrip / 100));
  }

  private state(planet: Planet, day: number): State {
    const key = `${planet.body}|${day}`;
    let state = this.states.get(key);
    if (!state) {
      state = planetState(planet.body, day * DAY_MS);
      this.states.set(key, state);
    }
    return state;
  }

  /** Le trajet partant le jour `day` (jours entiers depuis 1970) et durant `days`. */
  trip(day: number, days: number): Trip | null {
    const from = this.state(this.from, day);
    const to = this.state(this.to, day + days);
    const path = lambert(from.r, to.r, days, ECLIPTIC_NORTH);
    if (!path) return null;
    return {
      departMs: day * DAY_MS,
      days,
      leaveKmS: gap(path.v1, from.v) * AU_PER_DAY_KM_S,
      arriveKmS: gap(path.v2, to.v) * AU_PER_DAY_KM_S,
      from,
      to,
      v1: path.v1,
    };
  }

  /** Le trajet le moins coûteux partant ce jour-là : la somme des deux vitesses, au départ et à l'arrivée, la plus petite. */
  bestFrom(day: number): Trip | null {
    let best: Trip | null = null;
    const cost = (t: Trip | null): number =>
      t ? t.leaveKmS + t.arriveKmS : Infinity;
    const [low, high] = [this.halfTrip * 0.4, this.halfTrip * 1.6];
    for (let d = Math.round(low); d <= high; d += this.step) {
      const trip = this.trip(day, d);
      if (cost(trip) < cost(best)) best = trip;
    }
    if (!best || this.step === 1) return best;
    const around = best.days;
    const fine = Math.max(1, Math.round(this.step / 8));
    for (let d = around - this.step; d <= around + this.step; d += fine) {
      const trip = this.trip(day, d);
      if (cost(trip) < cost(best)) best = trip;
    }
    return best;
  }

  /** Le meilleur trajet de chaque jour essayé, de `fromMs` sur `days` jours. */
  sweep(fromMs: number, days: number, every: number): Trip[] {
    const start = Math.ceil(fromMs / DAY_MS);
    const out: Trip[] = [];
    for (let d = 0; d <= days; d += every) {
      const trip = this.bestFrom(start + d);
      if (trip) out.push(trip);
    }
    return out;
  }
}

/** Les creux de la courbe : les fenêtres de départ, une par rencontre des deux planètes. */
export function windowsOf(sweep: readonly Trip[], cycle: number): Trip[] {
  const cost = (t: Trip): number => t.leaveKmS + t.arriveKmS;
  return sweep.filter((t, i) => {
    if (i === 0 || i === sweep.length - 1) return false;
    return sweep.every(
      (o) =>
        o === t ||
        Math.abs(o.departMs - t.departMs) > cycle * 0.45 * DAY_MS ||
        cost(o) > cost(t) ||
        (cost(o) === cost(t) && o.departMs > t.departMs)
    );
  });
}
