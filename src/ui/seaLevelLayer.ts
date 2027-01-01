/**
 * LA MER PLUS BASSE OU PLUS HAUTE, SUR LA TERRE (lot 70). Les fonds découverts et les terres noyées sont une coque
 * (`components/celestial/SeaLevel`) ; le niveau et le nom du lieu sont peints à plat.
 *
 * Partagée par la fiche (`ui/seaLevelBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { SeaLevel } from '@/components/celestial/SeaLevel';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  allMelted,
  iceAgeShown,
  oldestKyr,
  SEA_MAX_M,
  seaAt,
  seaPlace,
  type SeaLevelFile,
  type SeaPlace,
  type SeaState,
} from '@/core/seaLevel';
import { getUnitSystem } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  OTHER_AGE,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const SEA_WORLD = 'earth';
const MAP_PATH = '/assets/sea-level/relief.webp';
/** Le temps que met la mer à gagner un niveau choisi, ms. */
const GLIDE_MS = 1600;
/** Une seconde de lecture, en milliers d'années : les 800 000 ans en 40 s. */
const KYR_PER_S = 20;
const BAR_PX = 112;

export interface SeaLevelLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<SeaLevelFile>;
  /** `glide` : la mer y va doucement. `above` : le niveau s'écrit au-dessus de la carte d'une visite. */
  show(
    file: SeaLevelFile,
    state: SeaState,
    options?: { place?: SeaPlace | null; glide?: boolean; above?: boolean }
  ): void;
  /** Déroule l'histoire d'une époque à l'autre, en milliers d'années. */
  play(file: SeaLevelFile, from: number, to: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  state(): SeaState;
}

const number = (value: number, digits = 0): string =>
  value.toLocaleString(intlLocale(), { maximumFractionDigits: digits });

/** Des mètres, ou des pieds. */
export function metresName(metres: number): string {
  const size = Math.abs(metres);
  return getUnitSystem() === 'imperial'
    ? `${number(Math.round(size / 0.3048 / 5) * 5)}\u00a0ft`
    : `${number(size)}\u00a0m`;
}
export function seaName(metres: number): string {
  const whole = Math.round(metres);
  if (whole === 0) return t('sea.today');
  return t(whole < 0 ? 'sea.lower' : 'sea.higher', {
    height: metresName(whole),
  });
}
export function yearsName(kyr: number): string {
  const whole = Math.round(kyr);
  return whole === 0
    ? t('sea.now')
    : t('sea.ago', { years: number(whole * 1000) });
}

export function seaPlaceName(id: SeaPlace['id']): string {
  switch (id) {
    case 'channel':
      return t('sea.place.channel');
    case 'bering':
      return t('sea.place.bering');
    case 'sahul':
      return t('sea.place.sahul');
    case 'sunda':
      return t('sea.place.sunda');
    case 'provence':
      return t('sea.place.provence');
    case 'florida':
      return t('sea.place.florida');
    case 'lowlands':
      return t('sea.place.lowlands');
    case 'bengal':
      return t('sea.place.bengal');
    case 'antarctica':
      return t('sea.place.antarctica');
  }
}

export const seaDive = (place: SeaPlace): DivePlace => ({
  body: SEA_WORLD,
  name: seaPlaceName(place.id),
  lat: place.lat,
  lon: place.lon,
  diameterKm: place.frameKm,
  unmarked: true,
});

/** Le globe presque entier, l'Europe et l'Atlantique en face. */
const SEA_GLOBE: DivePlace = {
  body: SEA_WORLD,
  name: '',
  lat: 38,
  lon: -5,
  diameterKm: 11_500,
  unmarked: true,
};

/** Ce qu'une visite met en face : un lieu, ou le globe. */
export function seaView(id: SeaPlace['id'] | undefined): DivePlace {
  const place = id && seaPlace(id);
  return place ? seaDive(place) : SEA_GLOBE;
}

let shared: SeaLevelLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function seaLevelLayer(env: GlobeEnvironment): SeaLevelLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): SeaLevelLayer {
  let file: SeaLevelFile | null = null;
  let map: THREE.Texture | null = null;
  let shell: SeaLevel | null = null;
  let state: SeaState = { metres: 0, kyr: null };
  let on = false;
  let above = false;
  let playing: { to: number } | null = null;
  let glide: { from: number; since: number } | null = null;
  /** La part visible des glaces d'autrefois et du roc nu : elles viennent et s'en vont doucement. */
  const fade = { iceAge: 0, melted: 0 };
  let last = 0;
  let marks: GlobeMarks | null = null;
  let inked = false;

  const advance = (now: number): number => {
    const passed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing && file && state.kyr !== null) {
      const way = Math.sign(playing.to - state.kyr);
      const next = state.kyr + way * passed * KYR_PER_S;
      const kyr = way * (playing.to - next) <= 0 ? playing.to : next;
      state = { metres: seaAt(file, kyr), kyr };
      if (kyr === playing.to) playing = null;
    }
    let metres = state.metres;
    if (glide) {
      const share = Math.min(1, (now - glide.since) / GLIDE_MS);
      const ease = share * share * (3 - 2 * share);
      metres = glide.from + (state.metres - glide.from) * ease;
      if (share === 1) glide = null;
    }
    const step = prefersReducedMotion() ? 1 : passed * 2;
    const towards = (value: number, goal: boolean): number =>
      goal ? Math.min(1, value + step) : Math.max(0, value - step);
    fade.iceAge = towards(fade.iceAge, !glide && iceAgeShown(state));
    fade.melted = towards(fade.melted, !glide && allMelted(state));
    return metres;
  };

  const paint = (metres: number): void => {
    const { begin, aim, centre, radiusPx, ctx } = marks!;
    begin();
    inked = true;
    if (!ctx) return;
    aim(env.body(SEA_WORLD)!);
    const middle = marks!.project(centre);
    if (!middle) return;
    const r = radiusPx() + 24;
    const card = above
      ? document.querySelector('.stour-card')?.getBoundingClientRect()
      : undefined;
    // En visite, juste au-dessus de la légende : le haut de l'écran porte les crédits de l'imagerie.
    const y = card?.height
      ? card.top - 22
      : Math.min(middle.y + r, window.innerHeight - BAR_PX);
    const level = seaName(metres);
    marks!.plate(
      state.kyr === null ? level : `${yearsName(state.kyr)} · ${level}`,
      window.innerWidth / 2,
      y
    );
  };

  env.onFrame(() => {
    const earth = env.body(SEA_WORLD);
    if (!marks || !earth) return;
    const here =
      on &&
      env.target() === SEA_WORLD &&
      // La carte d'un autre âge couvre le globe : la mer d'aujourd'hui n'y est plus.
      !earth.group.userData[OTHER_AGE];
    if (here && map && file)
      shell ??= new SeaLevel(earth, {
        map,
        rows: file.rows,
        columns: file.columns,
        offset: file.offset,
        renderOrder: DATA_OVERLAY_ORDER,
      });
    const metres = here && shell ? advance(performance.now()) : state.metres;
    shell?.set(metres, fade.iceAge, fade.melted);
    const visible = !!shell?.show(here, env.camera);
    marks.canvas.dataset['metres'] = visible ? String(Math.round(metres)) : '';
    marks.canvas.dataset['ice'] = visible
      ? String(Math.round(fade.iceAge))
      : '';
    if (visible) paint(metres);
    else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  let reading: Promise<SeaLevelFile> | null = null;
  return {
    load: () => {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/sea-level/index.json'),
        new THREE.TextureLoader().loadAsync(MAP_PATH),
        loadDeferredMessages(),
      ]).then(([answer, texture]) => {
        if (!answer.ok) throw new Error(`sea-level : ${answer.status}`);
        texture.colorSpace = THREE.NoColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.anisotropy = 4;
        map = texture;
        return answer.json() as Promise<SeaLevelFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show: (next, wanted, options = {}) => {
      const from = on ? state.metres : 0;
      file = next;
      playing = null;
      above = options.above ?? false;
      glide =
        options.glide && !prefersReducedMotion() && from !== wanted.metres
          ? { from, since: performance.now() }
          : null;
      state = { ...wanted, metres: Math.min(SEA_MAX_M, wanted.metres) };
      on = true;
      marks ??= createGlobeMarks('sea-level-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    play: (next, from, to) => {
      file = next;
      glide = null;
      last = performance.now();
      const kyr = Math.min(from, oldestKyr(next));
      state = { metres: seaAt(next, kyr), kyr };
      playing = { to };
    },
    pause: () => {
      playing = null;
    },
    hide: () => {
      on = false;
      playing = glide = null;
      fade.iceAge = fade.melted = 0;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => on,
    isPlaying: () => playing !== null,
    state: () => state,
  };
}
