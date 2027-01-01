/** LES TRAJETS QU'UNE ACTIVITÉ CHRONOMÈTRE (lot 47), lus dans les routes livrées. À la construction seulement. */
import MARS from '../../public/assets/routes/mars.json';
import MOON from '../../public/assets/routes/moon.json';
import type { RouteReader } from '@/core/activityValues';
import { decodeWalk, metresBetween, type MoonWalkFile } from '@/core/moonWalks';
import {
  decodeRoute,
  routeBody,
  type RouteName,
  type RoverRouteFile,
} from '@/core/roverRoutes';

const mars = MARS as unknown as RoverRouteFile;
const moon = MOON as unknown as MoonWalkFile;

export const routeSource = (
  name: RouteName
): { label: string; url: string; asOf: string } => {
  const { source, asOf } =
    routeBody(name) === 'moon'
      ? moon.walks.find((walk) => walk.mission === name)!
      : mars.routes.find((route) => route.name === name)!;
  return { ...source, asOf };
};

/** À pied ou en voiture : ce qui sépare deux instants d'une même sortie. */
function onTheMoon(name: RouteName, from: number, to: number) {
  const out = moon.walks
    .filter((walk) => walk.mission === name)
    .map(decodeWalk)
    .filter((walk) => walk.times[0]! <= from && walk.times.at(-1)! >= to);
  const walk = out.find((w) => w.vehicle) ?? out[0];
  if (!walk) return undefined;
  const points = [...walk.times.keys()].filter(
    (i) => walk.times[i]! >= from && walk.times[i]! <= to
  );
  const place = (i: number) => ({
    lat: walk.latitudes[i]!,
    lon: walk.longitudes[i]!,
  });
  let metres = 0;
  for (const i of points.slice(1))
    metres += metresBetween(place(i - 1), place(i));
  const first = points[0];
  const last = points.at(-1);
  if (first === undefined || last === undefined || last === first)
    return undefined;
  return { metres, minutes: (walk.times[last]! - walk.times[first]!) / 60_000 };
}

/** Sur Mars : du soir du jour `from` au soir du jour `to`. */
function onMars(name: RouteName, from: number, to: number) {
  const record = mars.routes.find((route) => route.name === name);
  if (!record) return undefined;
  const { days, flightSeconds } = decodeRoute(record, mars.solMs);
  const kmAt = (sol: number) =>
    days.filter((day) => day.sol <= sol).at(-1)?.km ?? 0;
  const metres = (kmAt(to) - kmAt(from)) * 1000;
  if (!(metres > 0)) return undefined;
  return {
    metres,
    sols: to - from,
    ...(flightSeconds
      ? {
          minutes:
            days.reduce(
              (sum, day, i) =>
                day.sol > from && day.sol <= to ? sum + flightSeconds[i]! : sum,
              0
            ) / 60,
        }
      : {}),
  };
}

export const catalogueRouteReader: RouteReader = (name, from, to) =>
  routeBody(name) === 'moon'
    ? onTheMoon(name, new Date(from).getTime(), new Date(to).getTime())
    : typeof from === 'number' && typeof to === 'number'
      ? onMars(name, from, to)
      : undefined;
