/**
 * LA TERRE D'AUTREFOIS SUR LE GLOBE, ET LES BORDS DES PLAQUES D'AUJOURD'HUI (lot 63). La carte est une coque
 * (`components/celestial/AncientEarth`) ; les noms, la ville suivie et les plaques sont peints à plat.
 *
 * Partagée par la fiche (`ui/ancientEarthBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage. Tant qu'un
 * autre âge est à l'écran, les lieux d'aujourd'hui se taisent (`OTHER_AGE`).
 */
import * as THREE from 'three';
import { AncientEarth } from '@/components/celestial/AncientEarth';
import {
  ancientCity,
  ancientPlace,
  mapAge,
  mapPath,
  oldestAge,
  PLATE_PLACES,
  type AncientCity,
  type AncientEarthFile,
  type AncientLandId,
  type PlateFile,
  type PlateMove,
  type PlatePlace,
} from '@/core/ancientEarth';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  HALO,
  OTHER_AGE,
  type GlobeEnvironment,
  type GlobeMarks,
  takeGlobe,
} from './globeMarks';
import type { OverlayText } from './instrumentCanvas';
import type { DivePlace } from './placeDive';

export const ANCIENT_WORLD = 'earth';
export const PLATE_INK: Readonly<Record<PlateMove, string>> = {
  apart: '#ffab5e',
  slide: '#f4f1e8',
  close: '#6ec1ff',
};
const LAND_INK = '#ffffff';
/** D'une carte à la suivante, en ms : un choix du visiteur, ou la lecture continue. */
const FADE_MS = { pick: 350, play: 420 } as const;
/** Cartes gardées en mémoire : 11 Mo chacune une fois sur la carte graphique. */
const KEPT = 6;
/** Ce qu'on cadre, km : presque tout le globe pour un âge, une région pour un bord de plaques. */
const GLOBE_FRAME_KM = 11_500;
const PLATE_FRAME_KM = 2_600;
/** La barre de lecture, en bas de l'écran. */
const BAR_PX = 112;
/** Les boutons, en haut. */
const TOP_PX = 76;

export interface AncientEarthLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<AncientEarthFile>;
  loadPlates(): Promise<PlateFile>;
  /** `ageAbove` : l'âge s'écrit au-dessus du globe, la carte d'une visite couvrant le bas de l'écran. */
  show(
    file: AncientEarthFile,
    age: number,
    city?: AncientCity | null,
    ageAbove?: boolean
  ): void;
  /** Déroule le temps d'un âge à l'autre, carte après carte. */
  play(file: AncientEarthFile, from: number, to: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  /** L'âge demandé ou en cours de lecture. */
  age(): number;
  showPlates(file: PlateFile, picked?: PlatePlace | null): void;
  hidePlates(): void;
  arePlatesShown(): boolean;
}

export const ageName = (age: number): string =>
  age === 0
    ? t('ancient.today')
    : t('ancient.age', { age: age.toLocaleString(intlLocale()) });

/** En tête de phrase, une majuscule. */
export const sentence = (text: string): string =>
  text.charAt(0).toLocaleUpperCase(intlLocale()) + text.slice(1);

export function cityName({ name, names }: AncientCity): string {
  const locale = getLocale();
  return (
    (locale === 'fr'
      ? names?.fr
      : locale === 'es'
        ? names?.es
        : locale === 'pt-BR'
          ? names?.pt
          : undefined) ?? name
  );
}

export function landName(id: AncientLandId): string {
  switch (id) {
    case 'africa':
      return t('ancient.land.africa');
    case 'south-america':
      return t('ancient.land.south-america');
    case 'north-america':
      return t('ancient.land.north-america');
    case 'antarctica':
      return t('ancient.land.antarctica');
    case 'australia':
      return t('ancient.land.australia');
    case 'india':
      return t('ancient.land.india');
    case 'europe':
      return t('ancient.land.europe');
    case 'siberia':
      return t('ancient.land.siberia');
    case 'china':
      return t('ancient.land.china');
    case 'arabia':
      return t('ancient.land.arabia');
    case 'greenland':
      return t('ancient.land.greenland');
  }
}

export function plateName(id: PlatePlace['id']): string {
  switch (id) {
    case 'iceland':
      return t('plates.place.iceland');
    case 'east-africa':
      return t('plates.place.east-africa');
    case 'east-pacific':
      return t('plates.place.east-pacific');
    case 'california':
      return t('plates.place.california');
    case 'istanbul':
      return t('plates.place.istanbul');
    case 'new-zealand':
      return t('plates.place.new-zealand');
    case 'himalaya':
      return t('plates.place.himalaya');
    case 'japan':
      return t('plates.place.japan');
    case 'chile':
      return t('plates.place.chile');
    case 'tonga':
      return t('plates.place.tonga');
  }
}

/** La caméra face à ce point du globe d'un autre âge. */
export const globeView = (lat: number, lon: number): DivePlace => ({
  body: ANCIENT_WORLD,
  name: '',
  lat,
  lon,
  diameterKm: GLOBE_FRAME_KM,
  unmarked: true,
});
export const platePlace = (place: PlatePlace): DivePlace => ({
  body: ANCIENT_WORLD,
  name: plateName(place.id),
  lat: place.lat,
  lon: place.lon,
  diameterKm: PLATE_FRAME_KM,
  unmarked: true,
});

export const pickPlate = (id: string): PlatePlace | undefined =>
  PLATE_PLACES.find((place) => place.id === id);

let shared: AncientEarthLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function ancientEarthLayer(env: GlobeEnvironment): AncientEarthLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): AncientEarthLayer {
  let file: AncientEarthFile | null = null;
  let shell: AncientEarth | null = null;
  let city: AncientCity | null = null;
  let wanted = 0;
  let playing: { to: number } | null = null;
  let above = false;
  let drawn: number | null = null;
  let next: { age: number; since: number } | null = null;
  const maps = new Map<number, THREE.Texture>();
  const coming = new Set<number>();
  const loader = new THREE.TextureLoader();
  let marks: GlobeMarks | null = null;
  let inked = false;

  let plates: PlateFile | null = null;
  let plateMarks: GlobeMarks | null = null;
  let platePick: PlatePlace | null = null;
  let platesInked = false;

  const fetchMap = (age: number): THREE.Texture | null => {
    const ready = maps.get(age);
    if (ready || coming.has(age)) return ready ?? null;
    coming.add(age);
    loader
      .loadAsync(mapPath(age))
      .then((texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.anisotropy = 4;
        maps.set(age, texture);
      })
      .catch(() => undefined)
      // Une carte qui n'est pas venue se redemande une seconde plus tard, pas à chaque image.
      .finally(() => setTimeout(() => coming.delete(age), 1000));
    return null;
  };
  const forget = (): void => {
    const far = [...maps.keys()]
      .filter((age) => age !== drawn && age !== next?.age)
      .sort((a, b) => Math.abs(b - wanted) - Math.abs(a - wanted));
    while (maps.size > KEPT && far.length) {
      const age = far.shift()!;
      maps.get(age)!.dispose();
      maps.delete(age);
    }
  };

  /** Avance d'une carte à l'autre. Rend l'âge affiché et la part faite vers le suivant. */
  const advance = (now: number): { age: number; to: number; share: number } => {
    const step = file!.step;
    if (playing && !next && drawn === wanted && drawn !== null) {
      if (wanted === playing.to) playing = null;
      else wanted += Math.sign(playing.to - wanted) * step;
    }
    if (playing) {
      const way = Math.sign(playing.to - wanted);
      for (let k = 1; k <= 3; k++) {
        const ahead = wanted + way * k * step;
        if (ahead >= 0 && ahead <= oldestAge(file!)) fetchMap(ahead);
      }
    }
    const texture = fetchMap(wanted);
    if (drawn === null) {
      if (!texture) return { age: wanted, to: wanted, share: 0 };
      const earth = env.body(ANCIENT_WORLD)!;
      shell ??= new AncientEarth(earth, texture);
      shell.blend(texture, texture, 0);
      drawn = wanted;
    }
    if (!next && drawn !== wanted && texture)
      next = { age: wanted, since: now };
    let share = 0;
    if (next) {
      share = Math.min(
        1,
        (now - next.since) / (playing ? FADE_MS.play : FADE_MS.pick)
      );
      shell!.blend(maps.get(drawn)!, maps.get(next.age)!, share);
      if (share === 1) {
        drawn = next.age;
        next = null;
        share = 0;
        shell!.blend(maps.get(drawn)!, maps.get(drawn)!, 0);
      }
    }
    forget();
    return { age: drawn, to: next?.age ?? drawn, share };
  };

  const paintNames = (at: { age: number; to: number; share: number }): void => {
    const { begin, aim, centre, radiusPx, ctx, room, canvas } = marks!;
    begin();
    inked = true;
    if (!ctx || !file) return;
    aim(env.body(ANCIENT_WORLD)!);
    /** Entre deux cartes, le lieu glisse au lieu de sauter. */
    const spotOf = (
      place: (age: number) => { lat: number; lon: number } | null
    ): { x: number; y: number } | null => {
      const [a, b] = [place(at.age), place(at.to)];
      if (!a || !b) return null;
      const turn = ((b.lon - a.lon + 540) % 360) - 180;
      return marks!.at(
        a.lat + (b.lat - a.lat) * at.share,
        a.lon + turn * at.share
      );
    };
    const middle = marks!.project(centre);
    if (middle) {
      const r = radiusPx() + 24;
      const low = above
        ? Math.max(middle.y - r, TOP_PX)
        : Math.min(middle.y + r, window.innerHeight - BAR_PX);
      marks!.plate(
        sentence(ageName(at.share < 0.5 ? at.age : at.to)),
        middle.x,
        low
      );
    }
    let told = '';
    if (city) {
      const spot = spotOf((age) => ancientCity(file!, city!, age));
      if (spot) {
        marks!.disc(spot, 7, '#ff5d5d');
        told = cityName(city);
        marks!.plate(told, spot.x, spot.y - 22);
      }
    }
    const texts: OverlayText[] = [];
    for (const land of file.lands) {
      const spot = spotOf((age) => ancientPlace(file!, land, age));
      if (spot)
        texts.push([
          landName(land.id as AncientLandId),
          spot.x,
          spot.y,
          LAND_INK,
        ]);
    }
    const written = marks!.write(texts, room);
    canvas.dataset['names'] = written.join('|');
    canvas.dataset['city'] = told;
  };

  const paintPlates = (): void => {
    const { begin, aim, at, ctx, canvas } = plateMarks!;
    begin();
    platesInked = true;
    if (!ctx || !plates) return;
    aim(env.body(ANCIENT_WORLD)!);
    ctx.lineJoin = ctx.lineCap = 'round';
    const paths: Record<PlateMove, Path2D> = {
      apart: new Path2D(),
      slide: new Path2D(),
      close: new Path2D(),
    };
    let seen = 0;
    for (const { kind, at: points } of plates.edges) {
      let open = false;
      for (let i = 0; i < points.length; i += 2) {
        const spot = at(points[i]!, points[i + 1]!);
        if (!spot) {
          open = false;
          continue;
        }
        if (open) paths[kind].lineTo(spot.x, spot.y);
        else paths[kind].moveTo(spot.x, spot.y);
        open = true;
        seen++;
      }
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = HALO;
    for (const path of Object.values(paths)) ctx.stroke(path);
    ctx.lineWidth = 2;
    for (const kind of ['slide', 'close', 'apart'] as const) {
      ctx.strokeStyle = PLATE_INK[kind];
      ctx.stroke(paths[kind]);
    }
    let name = '';
    const spot = platePick && at(platePick.lat, platePick.lon);
    if (spot) {
      name = plateName(platePick!.id);
      plateMarks!.disc(spot, 11, '#ffffff', true);
      plateMarks!.plate(name, spot.x, spot.y - 30);
    }
    canvas.dataset['seen'] = String(seen);
    canvas.dataset['names'] = name;
  };

  env.onFrame(() => {
    const here = env.target() === ANCIENT_WORLD;
    const earth = env.body(ANCIENT_WORLD);
    if (!earth) return;
    const state = file && here ? advance(performance.now()) : null;
    const visible = !!shell?.show(!!state, env.camera);
    earth.group.userData[OTHER_AGE] = visible;
    if (marks) {
      if (visible && state) paintNames(state);
      else if (inked) {
        marks.begin();
        inked = false;
        marks.canvas.dataset['names'] = marks.canvas.dataset['city'] = '';
      }
      marks.canvas.dataset['age'] = visible ? String(state!.age) : '';
    }
    if (plateMarks) {
      if (plates && here && !visible) paintPlates();
      else if (platesInked) {
        plateMarks.begin();
        platesInked = false;
        plateMarks.canvas.dataset['seen'] = '0';
      }
    }
  });

  const once = <T>(path: string): (() => Promise<T>) => {
    let reading: Promise<T> | null = null;
    return () => {
      if (reading) return reading;
      reading = Promise.all([
        fetch(`/assets/ancient-earth/${path}`),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`ancient-earth : ${answer.status}`);
        return answer.json() as Promise<T>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    };
  };

  const open = (next: AncientEarthFile): void => {
    file = next;
    marks ??= createGlobeMarks('ancient-overlay', env.camera, true);
    marks.canvas.hidden = false;
  };

  const layer: AncientEarthLayer = {
    load: once<AncientEarthFile>('ancient.json'),
    loadPlates: once<PlateFile>('plates.json'),
    show(data, age, followed = city, ageAbove = false) {
      takeGlobe(layer);
      open(data);
      above = ageAbove;
      playing = null;
      city = followed;
      wanted = mapAge(data, age);
    },
    play(data, from, to) {
      open(data);
      wanted = mapAge(data, from);
      playing = { to: mapAge(data, to) };
    },
    pause() {
      playing = null;
    },
    hide() {
      file = null;
      playing = next = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => file !== null,
    isPlaying: () => playing !== null,
    age: () => wanted,
    showPlates(data, picked = null) {
      plates = data;
      platePick = picked;
      plateMarks ??= createGlobeMarks('plates-overlay', env.camera);
      plateMarks.canvas.hidden = false;
    },
    hidePlates() {
      plates = null;
      if (plateMarks) plateMarks.canvas.hidden = true;
    },
    arePlatesShown: () => plates !== null,
  };
  return layer;
}
