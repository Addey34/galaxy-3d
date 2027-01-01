/**
 * EXPÉRIENCE « LE CIEL D'UN LIEU » (lot 37, 2026-12-31) : se tenir au sol d'un monde et lever les yeux.
 *
 * Le calcul est dans `core/groundSky` (54 témoins de JPL Horizons), l'orientation des mondes dans `config/groundSky`. Tout est à sa vraie
 * place et à sa vraie taille : Jupiter vu d'Io occupe son vrai angle. Seuls les points (étoiles, planètes lointaines) sont grossis, et la
 * vue le dit. Le curseur du temps court sur UN jour du lieu à partir de la date de la scène, qu'il ne touche pas.
 */
import {
  CLOUDED_ALBEDO,
  GROUND_AIR,
  cityZone,
  hasGroundSky,
  orientationAt,
  solarDayOf,
} from '@/config/groundSky';
import notablePlaces from '@/config/notablePlaces.json';
import { landingSitesOf } from '@/config/landingSites';
import { loadFormations } from '@/config/placeObservations';
import { parseBuildingSetIndex } from '@/config/buildingSets';
import { publishedAlbedo } from '@/config/displayAlbedo';
import { equatorialToScene } from '@/core/frames';
import { AU_KM } from '@/core/labScaleModel';
import {
  starDirection,
  starColor,
  yearsSinceJ2000,
  type StarCatalogueFile,
} from '@/core/starCatalogue';
import {
  EARTH_SUNRISE_DEG,
  angularDiameterDeg,
  apparentMagnitude,
  crossings,
  fromGround,
  groundFrame,
  horizonCircle,
  projectSky,
  skyPoint,
  solarHour,
  sunOverhead,
  type Crossing,
  type GroundFrame,
  type SkyPoint,
  type V3,
} from '@/core/groundSky';
import { formatDateText } from '@/core/dateText';
import { groundLight, sunContrast, type SkyDay } from '@/core/marsSky';
import { getLocale, intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { MessageKey } from '@/i18n/locales';
import { getAnnouncer } from './announcer';
import { bodyAccentColor } from './bodyAccent';
import { catalogueOrder, groupOfKind } from './labExperiments';
import {
  assumptions,
  createSlider,
  el,
  formatDecimals,
  formatWhole,
  type LabContext,
  type LabInstance,
} from './labShared';
import { createMarsAir, dayOf } from './labMarsAir';
import { createAnalemma } from './labAnalemma';
import './labSky.css';

const RAD = Math.PI / 180;
/** La plus faible étoile dessinée sous un ciel tout à fait noir : au-delà, la vue se brouille sans rien apprendre. */
const STAR_LIMIT = 5;
/** L'épaisseur de l'air de Mars un jour ordinaire : la médiane des trois rovers. Les couleurs du ciel ocre sont celles de ce jour. */
const ORDINARY_TAU = 0.7;
/** Sous ce seuil, un astre se voit encore à l'œil nu. */
const NAKED_EYE = 6;
/** La largeur moyenne de la pleine Lune vue de la Terre, en degrés : l'étalon que tout le monde connaît. */
const FULL_MOON_DEG = 0.518;
const TIME_STEPS = 288;
const WINDS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
const PLANETS = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
];

export interface SkyPlace {
  readonly body: string;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  /** Le fuseau d'une ville : l'heure qu'on y lit à sa montre. */
  readonly zone?: string | null;
  /** La fiche demande la tempête vue du sol : l'expérience s'ouvre dessus. */
  readonly storm?: true;
}

interface Seen {
  readonly name: string;
  readonly at: SkyPoint;
  readonly widthDeg: number;
  readonly magnitude: number | null;
  readonly distance: number;
  /** Du sol vers l'astre, et de l'astre vers le Soleil. */
  readonly toBody: V3;
  readonly toSun: V3;
}

const length = (v: V3): number => Math.hypot(v.x, v.y, v.z);
const windOf = (azDeg: number): (typeof WINDS)[number] =>
  WINDS[Math.round(azDeg / 45) % 8]!;
const windName = (azDeg: number): string =>
  t(`lab.sky.wind.${windOf(azDeg)}` as MessageKey);

let starFile: Promise<StarCatalogueFile> | null = null;
const loadStars = (): Promise<StarCatalogueFile> =>
  (starFile ??= fetch('/assets/sky/stars.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<StarCatalogueFile>;
    })
    .catch((error: unknown) => {
      starFile = null;
      throw error;
    }));

/** Les lieux connus d'un monde : ses villes en 3D pour la Terre, ses sites d'atterrissage et ses lieux remarquables ailleurs. */
async function placesOf(body: string): Promise<SkyPlace[]> {
  if (body === 'earth') {
    const response = await fetch('/assets/buildings/index.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseBuildingSetIndex(await response.json())
      .sets.filter((set) => set.body === body)
      .map(({ id, centreLonLat: c, bboxLonLat: b }) => ({
        body,
        name: t(`bi.cities.name.${id}` as MessageKey),
        lon: c ? c[0] : (b[0] + b[2]) / 2,
        lat: c ? c[1] : (b[1] + b[3]) / 2,
        zone: cityZone(id),
      }));
  }
  const wanted = new Set([
    ...landingSitesOf(body).map((s) => s.name),
    ...(
      (notablePlaces.bodies as Record<string, { name: string }[]>)[body] ?? []
    ).map((p) => p.name),
  ]);
  if (wanted.size === 0) return [];
  const known = (await loadFormations(body)) ?? [];
  return known
    .filter((f) => wanted.has(f.name))
    .map(({ name, lat, lon }) => ({ body, name, lat, lon }));
}

export function mount(
  host: HTMLElement,
  ctx: LabContext,
  bodies: readonly string[]
): LabInstance {
  const worlds = catalogueOrder().filter(({ name, cfg }) =>
    hasGroundSky(name, cfg)
  );
  const cfgOf = (name: string) => ctx.config(name)!;
  const asked = ctx.place;
  let world =
    asked?.body ??
    bodies.find((name) => worlds.some((w) => w.name === name)) ??
    'earth';
  if (!worlds.some((w) => w.name === world)) world = 'earth';
  let places: SkyPlace[] = [];
  let place: SkyPlace =
    asked?.body === world
      ? asked
      : { body: world, name: '', lat: world === 'earth' ? 48.86 : 0, lon: 0 };
  /** Vrai tant que le lieu vient de l'expérience, pas de la personne : la liste arrivée, il en devient le premier. */
  let placeIsDefault = asked?.body !== world;
  const start = ctx.om.simulationDate.getTime();
  let step = 0;
  let view: SkyPoint = { azDeg: 180, altDeg: 28 };
  let stars: StarCatalogueFile | null = null;
  let disposed = false;

  const root = el('div', 'lab-sky');
  const intro = el('p', 'lab-note');
  const where = el('div', 'lab-controls');
  const worldLabel = el('label', 'lab-control');
  const worldText = el('span', 'lab-control-label');
  const worldSelect = el('select', 'lab-select');
  worldSelect.id = 'lab-sky-world';
  worldLabel.append(worldText, worldSelect);
  const placeLabel = el('label', 'lab-control');
  const placeText = el('span', 'lab-control-label');
  const placeSelect = el('select', 'lab-select');
  placeSelect.id = 'lab-sky-place';
  placeLabel.append(placeText, placeSelect);
  const latitude = createSlider({
    min: -90,
    max: 90,
    step: 1,
    value: 0,
    onInput: (lat) => movePlace({ lat }),
  });
  const longitude = createSlider({
    min: -180,
    max: 180,
    step: 1,
    value: 0,
    onInput: (lon) => movePlace({ lon }),
  });
  where.append(worldLabel, placeLabel, latitude.root, longitude.root);

  const canvas = el('canvas', 'lab-sky-canvas');
  canvas.id = 'lab-sky-canvas';
  canvas.setAttribute('role', 'img');
  const now = el('p', 'lab-sky-now');
  const time = createSlider({
    min: 0,
    max: TIME_STEPS,
    step: 1,
    value: 0,
    onInput: (value) => {
      step = value;
      draw();
    },
    onChange: () => getAnnouncer().announce(now.textContent ?? '', 'lab-sky'),
  });
  const jumps = el('div', 'lab-buttons lab-sky-jumps');
  const jumpButton = (key: MessageKey, go: () => void): HTMLButtonElement => {
    const button = el('button', 'lab-button');
    button.type = 'button';
    button.dataset['key'] = key;
    button.addEventListener('click', go);
    jumps.append(button);
    return button;
  };
  jumpButton('lab.sky.now', () => goTo(start));
  const riseButton = jumpButton('lab.sky.toRise', () => goTo(sunEvent(true)));
  const setButton = jumpButton('lab.sky.toSet', () => goTo(sunEvent(false)));
  const direction = createSlider({
    min: 0,
    max: 359,
    step: 1,
    value: 180,
    onInput: (azDeg) => {
      view = { ...view, azDeg };
      draw();
    },
  });
  const height = createSlider({
    min: 5,
    max: 88,
    step: 1,
    value: 28,
    onInput: (altDeg) => {
      view = { ...view, altDeg };
      draw();
    },
  });
  const controls = el('div', 'lab-controls');
  controls.append(time.root, direction.root, height.root);
  const sunLines = el('div', 'lab-sky-sun');
  const air = el('p', 'lab-note lab-sky-air');
  const upTitle = el('h3', 'lab-heading');
  const upList = el('ul', 'lab-sky-list');
  upList.id = 'lab-sky-up';
  const downTitle = el('h3', 'lab-heading');
  const downList = el('p', 'lab-note');
  downList.id = 'lab-sky-down';
  const notes = el('div');
  const marsAir = createMarsAir({
    paint(target, at, ms, tau) {
      const ground = groundAt(ms, at);
      const sun = ground && seenFrom(ground, 'sun', ms);
      if (!ground || !sun) return 0;
      paint(
        target,
        { azDeg: sun.at.azDeg, altDeg: 12 },
        ms,
        ground,
        [sun],
        tau
      );
      return sun.at.altDeg;
    },
    hourAt(at, ms) {
      const ground = groundAt(ms, at);
      const sun = ground && seenFrom(ground, 'sun', ms);
      return ground && sun
        ? solarHour(ground.pole, ground.meridian, at.lon, sun.toBody, dayMs())
        : 12;
    },
    ready() {
      draw();
      if (asked?.storm) marsAir.root.scrollIntoView({ block: 'start' });
    },
  });
  const eight = createAnalemma({
    start,
    overhead(name, ms) {
      const date = new Date(ms);
      const axes = orientationAt(name, cfgOf(name), date);
      const at = ctx.om.heliocentricAU(name, date);
      return axes && at
        ? sunOverhead(axes, { x: -at.x, y: -at.y, z: -at.z })
        : null;
    },
    spans: (name) => ({
      yearMs: yearOf(name) * 86_400_000,
      dayMs: solarDay(name),
    }),
  });
  root.append(
    intro,
    where,
    canvas,
    now,
    jumps,
    controls,
    sunLines,
    air,
    marsAir.root,
    upTitle,
    upList,
    downTitle,
    downList,
    eight.root,
    notes
  );
  host.append(root);

  /** Le jour solaire du monde, en ms, signé : dans quel sens le Soleil traverse le ciel. */
  let day: { world: string; ms: number } | null = null;
  const dayMs = (): number => {
    if (day?.world !== world) day = { world, ms: solarDay(world) };
    return day.ms;
  };
  const yearOf = (name: string): number =>
    cfgOf(ctx.parentOf(name) ?? name).realData?.orbitPeriodDays ?? 1e9;
  const solarDay = (name: string): number =>
    (solarDayOf(name, cfgOf(name), yearOf(name), new Date(start)) ?? 1) *
    86_400_000;
  const instant = (): number => start + (step / TIME_STEPS) * Math.abs(dayMs());

  const groundAt = (
    ms: number,
    at: SkyPlace = place
  ): { frame: GroundFrame; centre: V3; pole: V3; meridian: V3 } | null => {
    const date = new Date(ms);
    const axes = orientationAt(world, cfgOf(world), date);
    const centre = ctx.om.heliocentricAU(world, date);
    if (!axes || !centre) return null;
    const frame = groundFrame(axes.pole, axes.meridian, at.lat, at.lon);
    return { frame, centre, ...axes };
  };
  const radiusOf = (name: string): number =>
    Number(cfgOf(name).realData?.radiusKm ?? 0) / AU_KM;

  const seenFrom = (
    ground: NonNullable<ReturnType<typeof groundAt>>,
    name: string,
    ms: number
  ): Seen | null => {
    const body = ctx.om.heliocentricAU(name, new Date(ms));
    if (!body) return null;
    const toBody = fromGround(
      ground.frame,
      ground.centre,
      radiusOf(world),
      body
    );
    const distance = length(toBody);
    const fromSun = length(body);
    const albedo = CLOUDED_ALBEDO[name] ?? publishedAlbedo(name);
    const cos =
      fromSun > 0
        ? (toBody.x * body.x + toBody.y * body.y + toBody.z * body.z) /
          (distance * fromSun)
        : 1;
    return {
      name,
      at: skyPoint(ground.frame, toBody),
      widthDeg: angularDiameterDeg(radiusOf(name), distance),
      distance,
      toBody,
      toSun: { x: -body.x, y: -body.y, z: -body.z },
      magnitude:
        name === 'sun' || albedo === undefined
          ? null
          : apparentMagnitude({
              albedo,
              radiusAu: radiusOf(name),
              fromSunAu: fromSun,
              fromEyeAu: distance,
              phaseRad: Math.acos(Math.min(1, Math.max(-1, cos))),
              bare: !(name in CLOUDED_ALBEDO) || name === 'mars',
            }),
    };
  };

  /** Le Soleil, les planètes, l'astre autour duquel on tourne et ses autres lunes. */
  const candidates = (): string[] => {
    const carrier = ctx.parentOf(world);
    const family = catalogueOrder()
      .filter(({ name }) => {
        const parent = ctx.parentOf(name);
        return parent !== null && (parent === world || parent === carrier);
      })
      .map(({ name }) => name);
    return [
      ...new Set(['sun', ...(carrier ? [carrier] : []), ...PLANETS, ...family]),
    ].filter((name) => name !== world && ctx.config(name));
  };
  const visible = (s: Seen): boolean =>
    s.name === 'sun' ||
    s.widthDeg > 0.1 ||
    (s.magnitude !== null && s.magnitude <= NAKED_EYE);

  const sunLimit = (): number => {
    if (world === 'earth') return EARTH_SUNRISE_DEG;
    const at = ctx.om.heliocentricAU(world, new Date(start));
    return at ? -angularDiameterDeg(radiusOf('sun'), length(at)) / 2 : 0;
  };
  let sunCrossings: { crossing: Crossing; azDeg: number }[] = [];
  let sunUpAtStart = true;
  const findSun = (): void => {
    const sun = (ms: number): SkyPoint | null => {
      const ground = groundAt(ms);
      return ground ? (seenFrom(ground, 'sun', ms)?.at ?? null) : null;
    };
    const limit = sunLimit();
    sunUpAtStart = (sun(start)?.altDeg ?? -90) >= limit;
    sunCrossings = crossings(
      (ms) => sun(ms)?.altDeg ?? -90,
      start,
      Math.abs(dayMs()),
      limit
    ).map((crossing) => ({ crossing, azDeg: sun(crossing.ms)?.azDeg ?? 0 }));
  };
  const sunEvent = (rising: boolean): number =>
    sunCrossings.find((c) => c.crossing.rising === rising)?.crossing.ms ??
    start;
  const goTo = (ms: number): void => {
    step = Math.min(
      TIME_STEPS,
      Math.ceil(((ms - start) / Math.abs(dayMs())) * TIME_STEPS)
    );
    time.set(step);
    const ground = groundAt(instant());
    const sun = ground && seenFrom(ground, 'sun', instant());
    if (ms !== start && sun) look({ ...sun.at, altDeg: 18 });
    draw();
    getAnnouncer().announce(now.textContent ?? '', 'lab-sky');
  };
  const look = (to: SkyPoint): void => {
    view = {
      azDeg: (Math.round(to.azDeg) + 360) % 360,
      altDeg: Math.min(88, Math.max(5, Math.round(to.altDeg))),
    };
    direction.set(view.azDeg);
    height.set(view.altDeg);
  };
  /** À l'arrivée, on regarde ce qu'il y a de plus frappant : un grand disque, sinon la planète la plus brillante, sinon le Soleil. */
  const lookAtBest = (): void => {
    const ms = instant();
    const ground = groundAt(ms);
    if (!ground) return;
    const up = candidates()
      .map((name) => seenFrom(ground, name, ms))
      .filter((s): s is Seen => s !== null && visible(s) && s.at.altDeg > 0);
    const score = (s: Seen): number =>
      s.name === 'sun'
        ? 0
        : s.widthDeg > 0.3
          ? 100 + s.widthDeg
          : 20 - (s.magnitude ?? 20);
    const best = up.sort((a, b) => score(b) - score(a))[0];
    look(
      best
        ? { azDeg: best.at.azDeg, altDeg: Math.max(18, best.at.altDeg - 17) }
        : { azDeg: 180, altDeg: 18 }
    );
  };

  const clock = (ms: number): string => {
    const zone = place.zone ?? 'UTC';
    const text = formatDateText(
      new Date(ms),
      {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: zone,
        ...(Math.abs(dayMs()) > 10 * 86_400_000 ? { year: 'numeric' } : {}),
      },
      getLocale(),
      intlLocale()
    );
    return place.zone ? text : `${text} UTC`;
  };

  /** Jusqu'où l'œil voit les étoiles : le jour les efface sous un air clair ou poussiéreux, jamais sans air. */
  const starLimit = (sunAlt: number, tau: number | null = null): number => {
    const kind = GROUND_AIR[world];
    if (!kind || kind === 'veiled') return STAR_LIMIT;
    return (
      (STAR_LIMIT - 1.086 * (tau ?? 0)) *
      Math.min(1, Math.max(0, (-sunAlt - 3) / 12))
    );
  };
  /** Ce qu'un air plus chargé que d'ordinaire laisse de la clarté du ciel, à l'écran : 1 un jour ordinaire, 0 dans le noir. */
  const daylightOf = (tau: number | null, sunAlt: number): number =>
    tau === null
      ? 1
      : Math.min(
          1,
          groundLight(tau, sunAlt) / groundLight(ORDINARY_TAU, sunAlt)
        ) **
        (1 / 2.2);
  const skyColours = (sunAlt: number, left: number): [string, string] => {
    const kind = GROUND_AIR[world];
    if (!kind || kind === 'veiled') return ['#04060d', '#090d18'];
    const day = Math.min(1, Math.max(0, (sunAlt + 9) / 15)) * left;
    const blend = (a: number[], b: number[]): string =>
      `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * day)).join(',')})`;
    return kind === 'dust'
      ? [
          blend([4, 6, 13], [150, 112, 82]),
          blend([14, 12, 18], [205, 165, 125]),
        ]
      : [
          blend([4, 6, 13], [58, 112, 178]),
          blend([16, 20, 38], [160, 196, 226]),
        ];
  };

  /** `tau` : l'épaisseur de l'air mesurée ce jour-là ; `null` quand on ne la connaît pas. */
  const paint = (
    canvas: HTMLCanvasElement,
    view: SkyPoint,
    ms: number,
    ground: NonNullable<ReturnType<typeof groundAt>>,
    seen: readonly Seen[],
    tau: number | null
  ): void => {
    const box = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const tall = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = tall * ratio;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.scale(ratio, ratio);
    // 90° de large sur un grand écran, 66° sur un téléphone : un visage tourné vers une direction.
    const fov = (width < 520 ? 66 : 90) * RAD;
    const k = width / 2 / (2 * Math.tan(fov / 4));
    const cx = width / 2;
    const cy = tall / 2;
    const toScreen = (at: SkyPoint): [number, number] | null => {
      const p = projectSky(at, view);
      return p ? [cx + p.x * k, cy - p.y * k] : null;
    };
    const sunAlt = seen.find((s) => s.name === 'sun')?.at.altDeg ?? -90;
    const left = daylightOf(tau, sunAlt);
    const [zenith, low] = skyColours(sunAlt, left);
    const ink = getComputedStyle(root).color;

    g.fillStyle = GROUND_AIR[world] === 'dust' ? '#2b1a12' : '#15171c';
    g.fillRect(0, 0, width, tall);
    if (left < 1) {
      g.fillStyle = `rgba(4,4,8,${1 - left})`;
      g.fillRect(0, 0, width, tall);
    }
    const horizon = horizonCircle(view.altDeg);
    const hy = cy - horizon.y * k;
    const hr = horizon.radius * k;
    g.save();
    g.beginPath();
    g.arc(cx, hy, hr, 0, 2 * Math.PI);
    g.clip();
    const gradient = g.createLinearGradient(0, hy + hr - 2 * tall, 0, hy + hr);
    gradient.addColorStop(0, zenith);
    gradient.addColorStop(0.55, zenith);
    gradient.addColorStop(1, low);
    g.fillStyle = gradient;
    g.fillRect(0, 0, width, tall);

    const taken: [number, number, number, number][] = [];
    const label = (text: string, x: number, y: number): boolean => {
      const w = g.measureText(text).width;
      const left = Math.min(width - w - 4, Math.max(4, x));
      const rect: [number, number, number, number] = [
        left,
        y - 12,
        left + w,
        y + 4,
      ];
      if (y < 12 || y > tall - 2) return false;
      if (
        taken.some(
          (o) =>
            rect[0] < o[2] && rect[2] > o[0] && rect[1] < o[3] && rect[3] > o[1]
        )
      )
        return false;
      taken.push(rect);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(3,6,14,0.75)';
      g.strokeText(text, left, y);
      g.fillText(text, left, y);
      return true;
    };

    /** Les disques déjà situés : ce qui est derrière l'un d'eux ne s'écrit pas. */
    const discs = seen
      .filter((s) => s.widthDeg > 0.5)
      .map((s) => ({ s, xy: toScreen(s.at) }));
    const hidden = (x: number, y: number, distance: number): boolean =>
      discs.some(
        ({ s, xy }) =>
          xy !== null &&
          s.distance < distance &&
          Math.hypot(xy[0] - x, xy[1] - y) < (s.widthDeg / 2) * RAD * k
      );

    // Les étoiles nommées attendent les planètes pour écrire leur nom.
    const named: [string, number, number][] = [];
    const limit = starLimit(sunAlt, tau);
    if (stars) {
      const years = yearsSinceJ2000(new Date(ms));
      const dir: number[] = [0, 0, 0];
      for (const star of stars.stars) {
        if (star[2] > limit) break;
        starDirection(star, years, dir);
        const at = skyPoint(
          ground.frame,
          equatorialToScene(dir[0]!, dir[1]!, dir[2]!)
        );
        if (at.altDeg < 0) continue;
        const xy = toScreen(at);
        if (!xy || xy[0] < 0 || xy[0] > width || xy[1] < 0 || xy[1] > tall)
          continue;
        const [r, gr, b] = starColor(star[3]);
        g.fillStyle = `rgba(${Math.round(r * 255)},${Math.round(gr * 255)},${Math.round(b * 255)},${Math.min(1, 0.35 + (limit - star[2]) * 0.2)})`;
        g.beginPath();
        g.arc(
          xy[0],
          xy[1],
          Math.max(0.6, 2.4 - star[2] * 0.36),
          0,
          2 * Math.PI
        );
        g.fill();
        if (star[2] < 1.6 && star[8] && !hidden(xy[0], xy[1], Infinity))
          named.push([star[8], xy[0], xy[1]]);
      }
    }

    g.font = '600 12px system-ui, sans-serif';
    for (const s of [...seen].sort((a, b) => b.distance - a.distance)) {
      if (s.at.altDeg < -s.widthDeg) continue;
      const xy = toScreen(s.at);
      if (!xy) continue;
      const [x, y] = xy;
      if (hidden(x, y, s.distance)) continue;
      const radius = (s.widthDeg / 2) * RAD * k;
      if (x < -radius || x > width + radius || y < -radius || y > tall + radius)
        continue;
      const colour = `#${bodyAccentColor(ctx.config(s.name), s.name).toString(16).padStart(6, '0')}`;
      const drawn = Math.max(radius, s.name === 'sun' ? 2.5 : 2.2);
      if (s.name === 'sun') {
        // Un disque deux fois plus clair que le ciel se devine, mille fois plus clair éblouit.
        const shine =
          tau === null
            ? 1
            : Math.min(
                1,
                Math.max(0, Math.log10(sunContrast(tau, s.at.altDeg) / 2) / 3)
              );
        if (shine === 0) continue;
        g.globalAlpha = shine;
        const glow = g.createRadialGradient(x, y, drawn, x, y, drawn + 34);
        glow.addColorStop(0, 'rgba(255,240,200,0.85)');
        glow.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(x, y, drawn + 34, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = '#fff6da';
        g.beginPath();
        g.arc(x, y, drawn, 0, 2 * Math.PI);
        g.fill();
        g.globalAlpha = 1;
      } else if (radius < 4) {
        g.fillStyle = colour;
        g.beginPath();
        g.arc(x, y, drawn, 0, 2 * Math.PI);
        g.fill();
      } else {
        // La part éclairée : un demi-disque du côté du Soleil, et une demi-ellipse qui dit la phase.
        const nudge = 0.01 * s.distance;
        const far = length(s.toSun);
        const edge = toScreen(
          skyPoint(ground.frame, {
            x: s.toBody.x + (s.toSun.x / far) * nudge,
            y: s.toBody.y + (s.toSun.y / far) * nudge,
            z: s.toBody.z + (s.toSun.z / far) * nudge,
          })
        );
        const cosPhase =
          -(
            s.toBody.x * s.toSun.x +
            s.toBody.y * s.toSun.y +
            s.toBody.z * s.toSun.z
          ) /
          (s.distance * far);
        g.fillStyle = '#10131c';
        g.beginPath();
        g.arc(x, y, radius, 0, 2 * Math.PI);
        g.fill();
        g.save();
        g.translate(x, y);
        if (edge) g.rotate(Math.atan2(edge[1] - y, edge[0] - x));
        g.fillStyle = colour;
        g.beginPath();
        g.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
        g.ellipse(
          0,
          0,
          radius * Math.abs(cosPhase),
          radius,
          0,
          Math.PI / 2,
          (3 * Math.PI) / 2,
          cosPhase < 0
        );
        g.fill();
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 1;
        g.beginPath();
        g.arc(x, y, radius, 0, 2 * Math.PI);
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      if (s.at.altDeg > -s.widthDeg / 2)
        label(bodyDisplayName(s.name), x + Math.min(drawn, 60) + 5, y + 4);
    }
    g.font = '11px system-ui, sans-serif';
    g.fillStyle = 'rgba(214,226,255,0.8)';
    for (const [text, x, y] of named) label(text, x + 6, y + 4);
    g.restore();

    // L'horizon et ses directions, par-dessus.
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(cx, hy, hr, 0, 2 * Math.PI);
    g.stroke();
    g.textAlign = 'center';
    g.fillStyle = ink;
    for (let i = 0; i < 8; i++) {
      const xy = toScreen({ azDeg: i * 45, altDeg: 0 });
      if (!xy || xy[0] < 14 || xy[0] > width - 14) continue;
      g.font = `${i % 2 ? '600 11px' : '700 14px'} system-ui, sans-serif`;
      g.fillText(
        t(`lab.sky.short.${WINDS[i]!}` as MessageKey),
        xy[0],
        xy[1] + 18
      );
      g.beginPath();
      g.moveTo(xy[0], xy[1]);
      g.lineTo(xy[0], xy[1] + 5);
      g.stroke();
    }
  };

  const degrees = (value: number): string =>
    `${formatWhole(Math.round(value))}°`;

  const draw = (): void => {
    const ms = instant();
    const ground = groundAt(ms);
    if (!ground || disposed) return;
    const seen = candidates()
      .map((name) => seenFrom(ground, name, ms))
      .filter((s): s is Seen => s !== null && visible(s));
    const up = seen
      .filter(
        // Le Soleil est levé par la même règle que son heure de lever.
        (s) => s.at.altDeg >= (s.name === 'sun' ? sunLimit() : -s.widthDeg / 2)
      )
      .sort((a, b) => b.at.altDeg - a.at.altDeg);
    const down = seen.filter((s) => !up.includes(s));
    const measured = marsAir.measuredAt(place, ms);
    paint(canvas, view, ms, ground, seen, measured?.tau ?? null);
    writeAir(measured);

    const sun = seen.find((s) => s.name === 'sun');
    const hour = sun
      ? solarHour(ground.pole, ground.meridian, place.lon, sun.toBody, dayMs())
      : 0;
    const minutes = Math.floor(hour * 60);
    now.textContent = t('lab.sky.at', {
      time: clock(ms),
      hour: String(Math.floor(minutes / 60)).padStart(2, '0'),
      minute: String(minutes % 60).padStart(2, '0'),
    });
    time.setText(t('lab.sky.time'), now.textContent);
    direction.setText(
      t('lab.sky.direction', { wind: windName(view.azDeg) }),
      `${windName(view.azDeg)}, ${degrees(view.azDeg)}`
    );
    height.setText(
      t('lab.sky.height', { deg: degrees(view.altDeg) }),
      degrees(view.altDeg)
    );
    const drowned = starLimit(sun?.at.altDeg ?? -90) < 1;
    upTitle.textContent = t('lab.sky.up');
    upList.replaceChildren(
      ...(up.length
        ? up.map((s) => {
            const item = el('li');
            item.dataset['body'] = s.name;
            const parts = [
              t('lab.sky.where', {
                deg: degrees(Math.max(0, s.at.altDeg)),
                wind: windName(s.at.azDeg),
              }),
            ];
            const moons = s.widthDeg / FULL_MOON_DEG;
            if (moons > 1.2)
              parts.push(
                t('lab.sky.moons', {
                  v: moons < 10 ? formatDecimals(moons, 1) : formatWhole(moons),
                })
              );
            else if (drowned && s.name !== 'sun' && s.widthDeg < 0.1)
              parts.push(t('lab.sky.drowned'));
            item.append(
              el('strong', undefined, bodyDisplayName(s.name)),
              ` ${parts.join(', ')}`
            );
            return item;
          })
        : [el('li', undefined, t('lab.sky.none'))])
    );
    downTitle.textContent = t('lab.sky.down');
    downTitle.hidden = downList.hidden = down.length === 0;
    downList.textContent = down.map((s) => bodyDisplayName(s.name)).join(', ');
    canvas.setAttribute(
      'aria-label',
      t('lab.sky.chart', {
        wind: windName(view.azDeg),
        list: up.map((s) => bodyDisplayName(s.name)).join(', '),
      })
    );
    canvas.dataset['up'] = up.map((s) => s.name).join(' ');
    canvas.dataset['stars'] = stars ? 'ready' : 'none';
  };

  const writeAir = (measured: SkyDay | null): void => {
    const kind = t(`lab.sky.air.${GROUND_AIR[world] ?? 'none'}` as MessageKey);
    air.textContent = measured
      ? `${kind} ${t('lab.sky.mars.here', {
          rover: place.name,
          day: dayOf(measured, Math.abs(dayMs())),
          tau: formatDecimals(measured.tau, 2),
        })}`
      : kind;
  };

  const writeSun = (): void => {
    const line = (rising: boolean): HTMLElement | null => {
      const event = sunCrossings.find((c) => c.crossing.rising === rising);
      if (!event) return null;
      const row = el('p');
      row.dataset['sun'] = rising ? 'rise' : 'set';
      row.append(
        el('strong', undefined, t(rising ? 'lab.sky.rise' : 'lab.sky.set')),
        ` ${t('lab.sky.sunAt', { time: clock(event.crossing.ms), wind: windName(event.azDeg) })}`
      );
      return row;
    };
    const lines = [line(true), line(false)].filter((x) => x !== null);
    sunLines.replaceChildren(
      ...(lines.length
        ? lines
        : [
            el(
              'p',
              undefined,
              t(sunUpAtStart ? 'lab.sky.noSet' : 'lab.sky.noRise')
            ),
          ])
    );
    riseButton.disabled = line(true) === null;
    setButton.disabled = line(false) === null;
    const days = Math.abs(dayMs()) / 86_400_000;
    sunLines.append(
      el(
        'p',
        undefined,
        days < 2
          ? t('lab.sky.dayHours', { v: formatDecimals(days * 24, 1) })
          : t('lab.sky.dayDays', { v: formatDecimals(days, 1) })
      )
    );
  };

  const writePlaces = (): void => {
    const own = el('option', undefined, t('lab.sky.custom'));
    own.value = '';
    placeSelect.replaceChildren(
      own,
      ...places.map((p, i) => {
        const option = el('option', undefined, p.name);
        option.value = String(i);
        return option;
      })
    );
    const at = places.findIndex((p) => p.name === place.name);
    placeSelect.value = at < 0 ? '' : String(at);
    const free = at < 0;
    latitude.root.hidden = longitude.root.hidden = !free;
    latitude.set(Math.round(place.lat));
    longitude.set(Math.round(((place.lon + 540) % 360) - 180));
    writeCoordinates();
  };
  const writeCoordinates = (): void => {
    const lat = `${formatWhole(Math.abs(Math.round(place.lat)))}° ${t(place.lat < 0 ? 'lab.sky.short.s' : 'lab.sky.short.n')}`;
    const east = ((place.lon + 540) % 360) - 180;
    const lon = `${formatWhole(Math.abs(Math.round(east)))}° ${t(east < 0 ? 'lab.sky.short.w' : 'lab.sky.short.e')}`;
    latitude.setText(`${t('lab.sky.lat')} : ${lat}`, lat);
    longitude.setText(`${t('lab.sky.lon')} : ${lon}`, lon);
  };

  /** Le lieu ou le monde a changé : tout se recalcule, le curseur du temps garde sa place. */
  const settle = (): void => {
    findSun();
    writeSun();
    draw();
    eight.placeAt(place.lat);
  };
  const movePlace = (part: Partial<Pick<SkyPlace, 'lat' | 'lon'>>): void => {
    place = { body: world, name: '', lat: place.lat, lon: place.lon, ...part };
    writeCoordinates();
    settle();
  };

  const loadPlaces = (): void => {
    const forWorld = world;
    placesOf(world)
      .catch(() => [] as SkyPlace[])
      .then((list) => {
        if (disposed || world !== forWorld) return;
        const collator = new Intl.Collator(intlLocale());
        places = [...list].sort((a, b) => collator.compare(a.name, b.name));
        // Un lieu demandé par une fiche retrouve son fuseau dans la liste.
        const same = places.find((p) => p.name === place.name);
        if (placeIsDefault && places.length)
          place =
            places.find((p) => p.name === t('bi.cities.name.paris-bdtopo')) ??
            bestPlace();
        else if (same) place = same;
        writePlaces();
        settle();
        if (placeIsDefault) {
          lookAtBest();
          draw();
        }
      })
      .catch(() => undefined);
  };

  /** Le premier lieu montré : sur une lune, celui d'où l'astre qu'elle suit est le plus haut ; ailleurs, le dernier site atteint. */
  const bestPlace = (): SkyPlace => {
    const carrier = ctx.parentOf(world);
    const kept = place;
    let best = places[0]!;
    let highest = -Infinity;
    const landed = landingSitesOf(world);
    for (const candidate of places) {
      place = candidate;
      const ground = groundAt(start);
      const score = carrier
        ? ((ground && seenFrom(ground, carrier, start)?.at.altDeg) ?? -90)
        : landed.findIndex((s) => s.name === candidate.name);
      if (score > highest) [best, highest] = [candidate, score];
    }
    place = kept;
    return best;
  };

  const setWorld = (name: string): void => {
    world = name;
    places = [];
    place = { body: world, name: '', lat: 0, lon: 0 };
    placeIsDefault = true;
    step = 0;
    time.set(0);
    writeAll();
    settle();
    lookAtBest();
    draw();
    loadPlaces();
    ctx.refreshFollow?.();
  };

  const writeAll = (): void => {
    intro.textContent = t('lab.sky.intro');
    worldText.textContent = t('lab.sky.world');
    placeText.textContent = t('lab.sky.place');
    worldSelect.replaceChildren();
    for (const group of ['planet', 'moon', 'other'] as const) {
      const names = worlds.filter(({ cfg }) => groupOfKind(cfg.kind) === group);
      if (names.length === 0) continue;
      const box = el('optgroup');
      box.label = t(`lab.bodies.group.${group}`);
      for (const { name } of names) {
        const option = el('option', undefined, bodyDisplayName(name));
        option.value = name;
        box.append(option);
      }
      worldSelect.append(box);
    }
    worldSelect.value = world;
    for (const button of jumps.querySelectorAll('button'))
      button.textContent = t(button.dataset['key'] as MessageKey);
    marsAir.show(world === 'mars');
    marsAir.refresh();
    eight.refresh();
    notes.replaceChildren(
      assumptions([
        'lab.sky.assume1',
        'lab.sky.assume2',
        'lab.sky.assume3',
        'lab.sky.assume4',
      ])
    );
    writePlaces();
  };

  worldSelect.addEventListener('change', () => setWorld(worldSelect.value));
  placeSelect.addEventListener('change', () => {
    placeIsDefault = false;
    const chosen = places[Number(placeSelect.value)];
    place =
      placeSelect.value !== '' && chosen
        ? chosen
        : { ...place, name: '', zone: null };
    writePlaces();
    settle();
    lookAtBest();
    draw();
  });
  // Tourner la tête : glisser de côté. Sur un téléphone, glisser vers le haut fait toujours défiler la page.
  let grab: { x: number; azDeg: number } | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    grab = { x: event.clientX, azDeg: view.azDeg };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!grab) return;
    const perPixel = (canvas.clientWidth < 520 ? 66 : 90) / canvas.clientWidth;
    look({
      azDeg: grab.azDeg - (event.clientX - grab.x) * perPixel + 360,
      altDeg: view.altDeg,
    });
    draw();
  });
  for (const type of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(type, () => (grab = null));

  const resized = new ResizeObserver(() => {
    draw();
    marsAir.paint();
    eight.paint();
  });
  resized.observe(canvas);

  writeAll();
  settle();
  lookAtBest();
  draw();
  loadPlaces();
  loadStars()
    .then((file) => {
      stars = file;
      draw();
    })
    .catch(() => undefined);

  return {
    setBodies: () => undefined,
    worlds: () => [world],
    refresh() {
      const kept = place;
      writeAll();
      place = kept;
      settle();
      loadPlaces();
    },
    dispose() {
      disposed = true;
      resized.disconnect();
    },
  };
}
