/**
 * LA FOUDRE SUR LE GLOBE (lot 68).
 *  - Terre : la carte d'un mois ou de l'année (`components/celestial/LightningMap`), l'endroit choisi, et des étincelles tirées au hasard d'après
 *    cette carte, au rythme réel de la planète. Aucune n'est un éclair relevé : la fiche le dit. Immobiles quand le visiteur a demandé moins de
 *    mouvement.
 *  - Jupiter : les endroits d'où Juno a entendu la foudre.
 *
 * Partagée par la fiche (`ui/lightningBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { LightningMap } from '@/components/celestial/LightningMap';
import {
  byteOf,
  lightningMapPath,
  lightningSum,
  scaleOf,
  stepsOf,
  strikeAt,
  type EarthLightning,
  type JupiterLightning,
  type LightningPlace,
  type LightningWorld,
} from '@/core/lightning';
import { bodyCenter } from '@/core/surfacePick';
import { getLocale } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import type { DivePlace } from './placeDive';

/** Du violet sombre au jaune pâle : de plus en plus clair avec le nombre d'éclairs. */
export const LIGHTNING_INKS = [
  '#5b2a9e',
  '#a8329e',
  '#ee5a5a',
  '#ffab45',
  '#fff7b0',
] as const;
export const SFERIC_INK = '#fff2a0';
export const WHISTLER_INK = '#8fc4ff';
/** Durée d'une étincelle à l'écran, en ms. */
const SPARK_MS = 420;
/** Ce qu'on cadre, km. */
const FRAME_KM = { world: 11_000, place: 4200, jupiter: 125_000 } as const;
/** La vue d'ensemble de la Terre : l'Atlantique, entre les deux endroits les plus foudroyés. */
const EARTH_VIEW = [6, -24] as const;
/** Jupiter d'un peu haut, du côté éclairé. */
const JUPITER_LAT = 35;

export interface LightningFiles {
  earth: EarthLightning;
  jupiter: JupiterLightning;
}
export interface LightningEnvironment extends GlobeEnvironment {
  /** Remet la cible au centre de l'image. */
  recentre(): void;
}
export interface LightningLayer {
  /** Lit le relevé de ce monde, une seule fois ; rejette s'il n'est pas venu. */
  load<W extends LightningWorld>(world: W): Promise<LightningFiles[W]>;
  /** Montre la Terre : l'année (0) ou un mois (1 à 12), et l'endroit choisi. `false` si autre chose a été demandé entre-temps. */
  showEarth(
    file: EarthLightning,
    month: number,
    picked?: LightningPlace | null
  ): Promise<boolean>;
  showJupiter(file: JupiterLightning): void;
  /** D'où regarder. `raised` : le globe un peu plus haut, pour que la légende d'une visite ne le couvre pas. */
  dive(
    world: LightningWorld,
    place: LightningPlace | null,
    raised?: boolean
  ): DivePlace;
  hide(): void;
  shown(): LightningWorld | null;
  /** Une carte demandée n'est pas encore arrivée. */
  isComing(): boolean;
  month(): number;
}

export const lightningPlaceName = ({ names }: LightningPlace): string =>
  names[['en', 'fr', 'es', 'pt-BR'].indexOf(getLocale())] ?? names[0];

let shared: LightningLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function lightningLayer(env: LightningEnvironment): LightningLayer {
  return (shared ??= create(env));
}

interface Spark {
  lat: number;
  lon: number;
  born: number;
  size: number;
}

function create(env: LightningEnvironment): LightningLayer {
  let marks: GlobeMarks | null = null;
  let shell: LightningMap | null = null;
  let world: LightningWorld | null = null;
  let earth: EarthLightning | null = null;
  let jupiter: JupiterLightning | null = null;
  let picked: LightningPlace | null = null;
  let month = 0;
  let total: Float64Array | null = null;
  let sparks: Spark[] = [];
  let last = 0;
  let owed = 0;
  let inked = false;
  let asked = 0;
  let coming = 0;
  let moved = false;
  const maps = new Map<number, Promise<Uint8Array>>();

  const mapOf = (file: EarthLightning, which: number): Promise<Uint8Array> => {
    let map = maps.get(which);
    if (!map) {
      map = fetch(lightningMapPath(which)).then(async (answer) => {
        if (!answer.ok) throw new Error(`foudre ${which} : ${answer.status}`);
        const bytes = new Uint8Array(await answer.arrayBuffer());
        if (bytes.length !== file.rows * file.columns)
          throw new Error(`foudre ${which} : carte tronquée`);
        return bytes;
      });
      maps.set(which, map);
      map.catch(() => maps.delete(which));
    }
    return map;
  };

  const paintSparks = (now: number): number => {
    const { ctx, at } = marks!;
    // Un onglet revenu au premier plan ne lâche pas d'un coup tous les éclairs manqués.
    const seconds = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!total) return 0;
    const still = prefersReducedMotion();
    // Sans mouvement : les éclairs d'une seconde, immobiles.
    if (!still) owed += seconds * earth!.satellites;
    else if (sparks.length === 0) owed = earth!.satellites;
    for (; owed >= 1; owed--)
      sparks.push({
        ...strikeAt(
          total,
          earth!.columns,
          Math.random(),
          Math.random(),
          Math.random()
        ),
        born: now,
        size: 0.6 + Math.random() * 0.8,
      });
    if (!still) sparks = sparks.filter(({ born }) => now - born < SPARK_MS);
    const scale = Math.max(0.5, Math.min(1.6, marks!.radiusPx() / 260));
    let seen = 0;
    for (const { lat, lon, born, size } of sparks) {
      const spot = at(lat, lon);
      if (!spot) continue;
      seen++;
      const life = still ? 0.9 : 1 - (now - born) / SPARK_MS;
      const radius = 14 * size * scale;
      const glow = ctx!.createRadialGradient(
        spot.x,
        spot.y,
        0,
        spot.x,
        spot.y,
        radius
      );
      glow.addColorStop(0, `rgba(255, 255, 255, ${0.95 * life})`);
      glow.addColorStop(0.2, `rgba(255, 255, 255, ${0.9 * life})`);
      glow.addColorStop(0.4, `rgba(190, 210, 255, ${0.45 * life})`);
      glow.addColorStop(1, 'rgba(150, 180, 255, 0)');
      ctx!.fillStyle = glow;
      ctx!.beginPath();
      ctx!.arc(spot.x, spot.y, radius, 0, Math.PI * 2);
      ctx!.fill();
    }
    return seen;
  };

  const paintJupiter = (file: JupiterLightning): number => {
    const { at, disc } = marks!;
    const scale = Math.max(0.5, Math.min(1.4, marks!.radiusPx() / 260));
    let seen = 0;
    for (const [list, ink] of [
      [file.whistlers, WHISTLER_INK],
      [file.sferics, SFERIC_INK],
    ] as const)
      for (const [lat, lon] of list) {
        const spot = at(lat, lon);
        if (!spot) continue;
        seen++;
        disc(spot, 3.4 * scale, ink);
      }
    return seen;
  };

  env.onFrame(() => {
    const here = world !== null && env.target() === world;
    const object = here ? env.body(world!) : undefined;
    if (shell) shell.mesh.visible = !!object && world === 'earth' && !!total;
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate } = marks;
    if (!object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['world'] = '';
      return;
    }
    begin();
    inked = true;
    aim(object);
    let name = '';
    if (world === 'earth') {
      canvas.dataset['sparks'] = String(paintSparks(performance.now()));
      const spot = picked && at(picked.lat, picked.lon);
      if (spot) {
        name = lightningPlaceName(picked!);
        disc(spot, 13, '#ffffff', true);
        plate(name, spot.x, spot.y - 30);
      }
    } else canvas.dataset['marks'] = String(paintJupiter(jupiter!));
    canvas.dataset['world'] = world!;
    canvas.dataset['month'] = String(month);
    canvas.dataset['names'] = name;
  });

  const readings = new Map<LightningWorld, Promise<unknown>>();
  const open = (): void => {
    marks ??= createGlobeMarks('lightning-overlay', env.camera);
    marks.canvas.hidden = false;
  };
  return {
    load<W extends LightningWorld>(which: W) {
      let reading = readings.get(which);
      if (!reading) {
        reading = Promise.all([
          fetch(`/assets/lightning/${which}.json`),
          loadDeferredMessages(),
        ]).then(([answer]) => {
          if (!answer.ok) throw new Error(`lightning : ${answer.status}`);
          return answer.json() as Promise<unknown>;
        });
        readings.set(which, reading);
        // Un relevé qui n'est pas venu se redemande à la fois suivante.
        reading.catch(() => readings.delete(which));
      }
      return reading as Promise<LightningFiles[W]>;
    },
    async showEarth(file, next, place = null) {
      const mine = ++asked;
      coming = mine;
      const map = await mapOf(file, next).finally(() => {
        if (coming === mine) coming = 0;
      });
      const globe = env.body('earth');
      if (mine !== asked || !globe) return false;
      shell ??= new LightningMap(globe, {
        columns: file.columns,
        rows: file.rows,
        inks: LIGHTNING_INKS,
        renderOrder: DATA_OVERLAY_ORDER,
      });
      const scale = scaleOf(file, next);
      if (world !== 'earth' || month !== next || !total) {
        shell.setMap(
          map,
          stepsOf(next).map((step) => byteOf(step, scale))
        );
        total = lightningSum(map, scale, file.rows, file.columns);
        sparks = [];
        last = performance.now();
      }
      earth = file;
      world = 'earth';
      month = next;
      picked = place;
      open();
      return true;
    },
    showJupiter(file) {
      asked++;
      jupiter = file;
      world = 'jupiter';
      picked = null;
      open();
    },
    dive(which, place, raised = false) {
      moved = raised;
      const globe = env.body(which);
      const sun = env.body('sun');
      const [lat, lon] = place
        ? [place.lat, place.lon]
        : which === 'earth'
          ? EARTH_VIEW
          : [
              JUPITER_LAT,
              globe && sun
                ? globe.worldPointToGeographic(bodyCenter(sun)).longitudeDeg
                : 0,
            ];
      return {
        body: which,
        name: '',
        lat,
        lon,
        diameterKm:
          which === 'jupiter'
            ? FRAME_KM.jupiter
            : place
              ? FRAME_KM.place
              : FRAME_KM.world,
        unmarked: true,
        ...(raised
          ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
          : {}),
      };
    },
    hide() {
      asked++;
      world = null;
      picked = null;
      sparks = [];
      if (moved) env.recentre();
      moved = false;
      if (marks) marks.canvas.hidden = true;
    },
    shown: () => world,
    isComing: () => coming > 0 && coming === asked,
    month: () => month,
  };
}
