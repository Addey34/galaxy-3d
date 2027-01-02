/**
 * LES LUMIÈRES DE LA NUIT, SUR LE GLOBE (lot 84) : une carte par période, qui se fond dans la suivante, et le pays touché. Le calcul est
 * `core/nightLights`.
 *
 * Partagée par la fiche (`ui/nightLightsBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage. Une période se
 * charge quand on la demande : trois cartes au plus restent en mémoire.
 */
import * as THREE from 'three';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  NIGHT_LIGHTS_LIFT,
  NightLightsShell,
} from '@/components/celestial/NightLightsShell';
import {
  countryAt,
  lightPlace,
  mixAt,
  type LightView,
  type NightLightsFile,
} from '@/core/nightLights';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  takeGlobe,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

/** Pour la fiche, qui montre les mêmes couleurs sans emporter la coque avec elle. */
export { CHANGE_INKS } from '@/components/celestial/NightLightsShell';

export const LIGHTS_WORLD = 'earth';
const DATA = '/assets/night-lights';
/** Le temps d'une période à la suivante. */
const STEP_MS = 900;
const KEPT = 3;

export interface NightLightsLayer {
  /** Lit les nombres et les pays, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<NightLightsFile>;
  /** La Terre à cette période ; `since` : comparée à celle-là. */
  show(
    file: NightLightsFile,
    period: number,
    options?: { since?: number | null }
  ): void;
  /** Ce qui a changé depuis cette période ; `null` : la lumière elle-même. */
  compare(since: number | null): void;
  seek(period: number): void;
  /** Fait défiler les périodes, jusqu'à la dernière ou jusqu'à celle-là. */
  play(until?: number): void;
  pause(): void;
  countryAt(lat: number, lon: number): string | null;
  /** Écrit le nom du pays à cet endroit. */
  mark(spot: { lat: number; lon: number; name: string } | null): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  since(): number | null;
  period(): number;
}

/** « 1992 à 1994 ». */
export function periodText(file: NightLightsFile, period: number): string {
  const [first, last] = file.periods[period]!;
  return t('lights.period', { first: String(first), last: String(last) });
}
export const lightCountry = (code: string): string =>
  new Intl.DisplayNames(intlLocale(), { type: 'region' }).of(code) ?? code;

/** Ce qu'on met en face ; `over` : la fiche couvre le tiers droit d'un grand écran, la légende d'une visite le bas. */
export function lightsDive(id: LightView, over: 'card' | 'caption'): DivePlace {
  const { lat, lon, frameKm } = lightPlace(id)!;
  const wide = window.innerWidth > 900;
  const turn = frameKm / 111;
  const shrink = Math.cos((lat * Math.PI) / 180);
  return {
    body: LIGHTS_WORLD,
    name: '',
    lat: lat - (over === 'caption' ? turn * 0.2 : wide ? 0 : -turn * 0.35),
    lon: lon + (over === 'card' && wide ? (turn * 0.45) / shrink : 0),
    diameterKm: frameKm,
    unmarked: true,
  };
}

let shared: NightLightsLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function nightLightsLayer(env: GlobeEnvironment): NightLightsLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): NightLightsLayer {
  let marks: GlobeMarks | null = null;
  let shell: NightLightsShell | null = null;
  let file: NightLightsFile | null = null;
  let lands: Uint8Array | null = null;
  let reading: Promise<NightLightsFile> | null = null;
  let shown = false;
  let inked = false;
  let at = 0;
  let since: number | null = null;
  let until: number | null = null;
  let last = 0;
  let spot: { lat: number; lon: number; name: string } | null = null;
  /** Les cartes prêtes, la plus récemment demandée à la fin ; `null` : en route. */
  const maps = new Map<number, THREE.Texture | null>();
  const refused = new Map<number, number>();

  const answer = async (name: string): Promise<Response> => {
    const got = await fetch(`${DATA}/${name}`);
    if (!got.ok) throw new Error(`lumières : ${name}, ${got.status}`);
    return got;
  };

  /** La carte d'une période si elle est là ; sinon, la demande. */
  const mapOf = (period: number): THREE.Texture | null => {
    const ready = maps.get(period);
    if (ready !== undefined) {
      maps.delete(period);
      maps.set(period, ready);
      return ready;
    }
    if (performance.now() - (refused.get(period) ?? -Infinity) < 5000)
      return null;
    maps.set(period, null);
    answer(`lights-${file!.periods[period]![0]}.webp`)
      .then((got) => got.blob())
      .then((blob) =>
        createImageBitmap(blob, {
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none',
        })
      )
      .then((image) => {
        const map = new THREE.Texture(image, THREE.UVMapping);
        map.format = THREE.RedFormat;
        map.flipY = false;
        map.wrapS = THREE.RepeatWrapping;
        map.minFilter = THREE.LinearMipmapLinearFilter;
        map.anisotropy = 4;
        map.unpackAlignment = 1;
        map.needsUpdate = true;
        // Gardée tant que la carte vit : une carte graphique qui redémarre la redemande.
        map.addEventListener('dispose', () => image.close());
        maps.set(period, map);
        // Les plus anciennement demandées s'en vont ; celles à l'écran viennent de l'être.
        for (const [old, kept] of maps) {
          if (maps.size <= KEPT) break;
          if (!kept || onScreen().includes(old)) continue;
          kept.dispose();
          maps.delete(old);
        }
      })
      .catch(() => {
        maps.delete(period);
        refused.set(period, performance.now());
      });
    return null;
  };
  const onScreen = (): number[] => {
    if (since !== null) return [since, Math.round(at)];
    const { from, to } = mixAt(at, file!.periods.length);
    return [from, to];
  };

  const advance = (): void => {
    const now = performance.now();
    const passed = Math.min(100, now - last);
    last = now;
    const [from, to] = onScreen() as [number, number];
    const [before, after] = [mapOf(from), mapOf(to)];
    // L'horloge attend les cartes : rien ne saute sur une ligne lente.
    if (!before || !after) return;
    shell!.setLights(
      before,
      after,
      since === null ? at - from : 1,
      since !== null
    );
    marks!.canvas.dataset['ready'] = `${from}-${to}`;
    if (until === null) return;
    if (to + 1 <= until) mapOf(to + 1);
    at = Math.min(until, at + passed / STEP_MS);
    if (at >= until) until = null;
  };

  const paint = (): void => {
    const { begin, aim, at: place, disc, plate, ctx, canvas } = marks!;
    begin();
    inked = true;
    canvas.dataset['period'] = String(Math.round(at));
    canvas.dataset['since'] = since === null ? '' : String(since);
    if (!ctx) return;
    aim(env.body(LIGHTS_WORLD)!);
    // En visite, juste au-dessus de la légende ; dans la fiche, le bloc dit déjà la période.
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    if (card?.height)
      plate(
        since === null
          ? periodText(file!, Math.round(at))
          : t('lights.change', {
              before: periodText(file!, since),
              after: periodText(file!, Math.round(at)),
            }),
        window.innerWidth / 2,
        card.top - 22
      );
    if (!spot) return;
    const here = place(spot.lat, spot.lon, 0, NIGHT_LIGHTS_LIFT);
    if (!here) return;
    disc(here, 4, '#ffffff');
    plate(spot.name, here.x, here.y - 20);
  };

  env.onFrame(() => {
    if (!marks || !shell) return;
    const globe =
      shown && env.target() === LIGHTS_WORLD
        ? env.body(LIGHTS_WORLD)
        : undefined;
    shell.mesh.visible = !!globe;
    if (globe) {
      shell.setSea(globe.oceanMap());
      advance();
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const load = (): Promise<NightLightsFile> => {
    if (reading) return reading;
    reading = Promise.all([
      answer('index.json').then(
        (got) => got.json() as Promise<NightLightsFile>
      ),
      answer('lands.webp').then((got) => got.blob()),
      loadDeferredMessages(),
    ]).then(async ([read, blob]) => {
      // Sans les pays, il reste la carte : un navigateur qui brouille les images relues la montre quand même.
      lands = await greyBytes(blob, read.lands).catch(() => null);
      return read;
    });
    // Un fichier qui n'est pas venu se redemande à la fois suivante.
    reading.catch(() => (reading = null));
    return reading;
  };

  const layer: NightLightsLayer = {
    load,
    show(next, period, options = {}) {
      takeGlobe(layer);
      file = next;
      shown = true;
      at = period;
      since = options.since ?? null;
      until = null;
      spot = null;
      const globe = env.body(LIGHTS_WORLD);
      if (!globe) return;
      shell ??= new NightLightsShell(globe, next, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('night-lights-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    compare(next) {
      since = next;
      at = Math.round(at);
      until = null;
    },
    seek(period) {
      at = period;
      until = null;
    },
    play(to = (file?.periods.length ?? 1) - 1) {
      if (!file || !shown) return;
      since = null;
      if (at >= to) at = 0;
      until = to;
      last = performance.now();
    },
    pause() {
      until = null;
      at = Math.round(at);
    },
    countryAt: (lat, lon) => file && lands && countryAt(file, lands, lat, lon),
    mark(next) {
      spot = next;
    },
    hide() {
      shown = false;
      until = null;
      spot = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    isPlaying: () => until !== null,
    since: () => since,
    period: () => Math.round(at),
  };
  return layer;
}
