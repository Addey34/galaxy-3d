/**
 * LES JETS DES MONDES GLACÉS SUR LEUR GLOBE (lot 66). Couche d'instrument 2D, jamais un objet de la scène :
 *  - Encelade : un trait de lumière par geyser, dressé sur la place relevée par Cassini, d'une hauteur CHOISIE, et le cercle où sa source se trouve ;
 *  - Triton : les deux panaches confirmés, à leur vraie hauteur, et la traînée de Mahilani ;
 *  - Europe : deux endroits soupçonnés, un point d'interrogation dans un cercle, et rien qui jaillisse.
 *
 * Partagée par la fiche (`ui/iceJetsBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import {
  centreOf,
  firstSeen,
  orbitMoment,
  TIGER_STRIPES,
  type IceJetFile,
  type JetRow,
  type JetWorld,
  type OrbitMoment,
} from '@/core/iceJets';
import { KM_PER_AU } from '@/core/ScaleService';
import { bodyCenter } from '@/core/surfacePick';
import { t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  HALO,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

/** Les rayons des trois globes, km (ceux de leur fiche) : un cercle d'incertitude se dessine à sa taille. */
export const RADIUS_KM: Record<JetWorld, number> = {
  enceladus: 252.1,
  triton: 1352.6,
  europa: 1560.8,
};
/** La hauteur donnée aux jets d'Encelade, km : un choix de dessin, la vapeur monte bien plus haut. */
export const DRAWN_JET_KM = 130;
/** La révolution d'Encelade, heures. */
const ENCELADUS_HOURS = 32.885;
const ICE = '205, 235, 255';
const DARK = '34, 24, 20';

/** Ce qu'on choisit dans la liste : une rayure, un panache, un endroit soupçonné. */
export interface JetPlace {
  readonly id: string;
  readonly world: JetWorld;
  readonly lat: number;
  readonly lon: number;
  readonly frameKm: number;
}

export function jetPlaces(file: IceJetFile, world: JetWorld): JetPlace[] {
  if (world === 'enceladus')
    return TIGER_STRIPES.map((id) => ({
      id,
      world,
      ...centreOf(file.enceladus.stripes[id]),
      frameKm: 260,
    }));
  const places = world === 'triton' ? file.triton.plumes : file.europa;
  return places.map(({ id, lat, lon }) => ({
    id,
    world,
    lat,
    lon,
    frameKm: world === 'triton' ? 420 : 1600,
  }));
}

export const jetPlaceNamed = (
  file: IceJetFile,
  world: JetWorld,
  id: string | null | undefined
): JetPlace | null =>
  jetPlaces(file, world).find((place) => place.id === id) ?? null;

export const jetPlaceName = ({ id }: JetPlace): string =>
  t(`icejets.place.${id as 'damascus'}`);

/** Où plonger pour le voir. */
export const jetDive = (place: JetPlace): DivePlace => ({
  body: place.world,
  name: jetPlaceName(place),
  lat: place.lat,
  lon: place.lon,
  diameterKm: place.frameKm,
  unmarked: true,
});

/** De profil : où la caméra se tient, et combien elle cadre. */
const PROFILE = { lat: -28, besideSunDeg: 55, frameKm: 900 } as const;
const POLE_FRAME_KM = 420;

export interface IceJetEnvironment extends GlobeEnvironment {
  now(): Date;
  /** La position d'un corps autour du Soleil, comme la scène la calcule. */
  positionAU(name: string, date: Date): THREE.Vector3 | null;
  /** Remet la cible au centre de l'image. */
  recentre(): void;
}

export interface IceJetLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<IceJetFile>;
  show(file: IceJetFile, world: JetWorld, picked?: JetPlace | null): void;
  /**
   * D'où regarder : l'endroit choisi, une des vues d'Encelade, ou tous les endroits d'un autre monde. `raised` : le globe un peu plus haut, pour que
   * la légende d'une visite ne couvre pas ce qui dépasse en bas.
   */
  view(
    file: IceJetFile,
    world: JetWorld,
    id?: string,
    raised?: boolean
  ): DivePlace | null;
  hide(): void;
  isShown(): boolean;
  /** Où en est Encelade sur son orbite, à la date de la scène. */
  moment(): OrbitMoment | null;
}

let shared: IceJetLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function iceJetLayer(env: IceJetEnvironment): IceJetLayer {
  return (shared ??= create(env));
}

function create(env: IceJetEnvironment): IceJetLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<IceJetFile> | null = null;
  let file: IceJetFile | null = null;
  let world: JetWorld | null = null;
  let picked: JetPlace | null = null;
  let inked = false;
  let moved = false;
  const recentre = (): void => {
    if (moved) env.recentre();
    moved = false;
  };
  const eye = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const top = new THREE.Vector3();

  /** Relue quand la date de la scène a bougé d'une minute : soixante positions à chaque image coûteraient pour rien. */
  let known: { minute: number; moment: OrbitMoment | null } | null = null;
  const moment = (): OrbitMoment | null => {
    const now = env.now().getTime();
    const minute = Math.round(now / 60_000);
    if (known?.minute !== minute)
      known = {
        minute,
        moment: orbitMoment(
          (ms) => {
            const date = new Date(ms);
            const moon = env.positionAU('enceladus', date);
            const planet = env.positionAU('saturn', date);
            return moon && planet ? moon.distanceTo(planet) * KM_PER_AU : null;
          },
          now,
          ENCELADUS_HOURS
        ),
      };
    return known.moment;
  };

  const project = (v: THREE.Vector3): Spot | null =>
    marks!.project(v.add(marks!.centre));

  /** Un jet : plus large en haut qu'en bas, et qui s'éteint en montant. `false` s'il est caché. */
  const beam = (
    ground: THREE.Vector3,
    height: number,
    strength: number,
    widthPx: number
  ): boolean => {
    const ctx = marks!.ctx!;
    const from = firstSeen(ground, eye, height);
    if (from === null) return false;
    const radius = ground.length();
    const a = project(foot.copy(ground).setLength(radius + height * from));
    const b = project(top.copy(ground).setLength(radius + height));
    if (!a || !b) return false;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [-dy / long, dx / long];
    const light = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    light.addColorStop(0, `rgba(${ICE}, ${strength * (1 - from)})`);
    light.addColorStop(0.35, `rgba(${ICE}, ${strength * 0.45 * (1 - from)})`);
    light.addColorStop(1, `rgba(${ICE}, 0)`);
    ctx.fillStyle = light;
    const low = widthPx * (0.25 + 0.75 * from);
    ctx.beginPath();
    ctx.moveTo(a.x + nx * low, a.y + ny * low);
    ctx.lineTo(b.x + nx * widthPx, b.y + ny * widthPx);
    ctx.lineTo(b.x - nx * widthPx, b.y - ny * widthPx);
    ctx.lineTo(a.x - nx * low, a.y - ny * low);
    ctx.fill();
    return true;
  };

  const paintEnceladus = (data: IceJetFile, perKm: number): number => {
    const { ctx, at, ground, centre } = marks!;
    const now = moment();
    // Environ quatre fois plus de grains au plus loin de Saturne qu'ailleurs : l'éclat du trait suit, sans prétendre à une mesure du jour.
    const pulse = 0.25 + 0.75 * (now?.part ?? 1);
    marks!.canvas.dataset['pulse'] = String(Math.round(pulse * 100) / 100);
    let seen = 0;
    const draw = ([lat, lon, km, sure]: JetRow, stripe: string): void => {
      const spot = at(lat, lon);
      const up = ground.clone().sub(centre);
      const chosen = picked?.id === stripe;
      const faded = picked && !chosen ? 0.35 : 1;
      const shown = beam(
        up,
        (up.length() * DRAWN_JET_KM) / RADIUS_KM.enceladus,
        0.95 * pulse * faded,
        Math.max(2, 5 * perKm)
      );
      if (shown || spot) seen++;
      if (!spot) return;
      const reach = (km ?? 2) * perKm;
      ctx!.beginPath();
      ctx!.arc(spot.x, spot.y, Math.max(1.6, reach), 0, Math.PI * 2);
      if (reach < 4) {
        ctx!.fillStyle = `rgba(${ICE}, ${0.95 * faded})`;
        ctx!.fill();
        return;
      }
      ctx!.setLineDash(sure ? [] : [4, 4]);
      for (const [width, ink] of [
        [3.5, HALO],
        [1.5, `rgba(${ICE}, ${faded})`],
      ] as const) {
        ctx!.lineWidth = width;
        ctx!.strokeStyle = ink;
        ctx!.stroke();
      }
      ctx!.setLineDash([]);
    };
    for (const [stripe, rows] of Object.entries(data.enceladus.stripes))
      for (const row of rows) draw(row, stripe);
    return seen;
  };

  const paintTriton = (data: IceJetFile, perKm: number): number => {
    const { ctx, at } = marks!;
    const { heightKm, plumes } = data.triton;
    const lift = heightKm / RADIUS_KM.triton;
    let seen = 0;
    for (const { lat, lon, cloudKm } of plumes) {
      const base = at(lat, lon);
      const head = at(lat, lon, 0, lift);
      if (!base || !head) continue;
      seen++;
      const line = (points: readonly Spot[], width: number): void => {
        for (const [extra, ink] of [
          [2.5, 'rgba(255, 255, 255, 0.55)'],
          [0, `rgba(${DARK}, 0.9)`],
        ] as const) {
          ctx!.beginPath();
          points.forEach(({ x, y }, i) =>
            i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)
          );
          ctx!.lineWidth = width + extra;
          ctx!.strokeStyle = ink;
          ctx!.stroke();
        }
      };
      ctx!.lineCap = 'round';
      if (cloudKm) {
        // Vers l'ouest, à la même latitude, à la hauteur où le panache s'arrête de monter.
        const perDeg =
          ((RADIUS_KM.triton * Math.PI) / 180) *
          Math.cos((lat * Math.PI) / 180);
        const trail: Spot[] = [];
        for (let i = 0; i <= 12; i++) {
          const spot = at(lat, lon - ((cloudKm / perDeg) * i) / 12, 0, lift);
          if (spot) trail.push(spot);
        }
        line(trail, Math.max(1.5, 4 * perKm));
      }
      line([base, head], Math.max(2, 2 * perKm));
      marks!.disc(base, 3, '#ffffff');
    }
    return seen;
  };

  const paintEuropa = (data: IceJetFile): number => {
    const { ctx, at } = marks!;
    let seen = 0;
    for (const { lat, lon } of data.europa) {
      const spot = at(lat, lon);
      if (!spot) continue;
      seen++;
      for (const [width, ink] of [
        [5, HALO],
        [2, '#ffffff'],
      ] as const) {
        ctx!.beginPath();
        ctx!.setLineDash([5, 4]);
        ctx!.arc(spot.x, spot.y, 17, 0, Math.PI * 2);
        ctx!.lineWidth = width;
        ctx!.strokeStyle = ink;
        ctx!.stroke();
      }
      ctx!.setLineDash([]);
      ctx!.font = '700 18px sans-serif';
      ctx!.textAlign = 'center';
      ctx!.textBaseline = 'middle';
      ctx!.lineWidth = 4;
      ctx!.strokeStyle = HALO;
      ctx!.strokeText('?', spot.x, spot.y + 1);
      ctx!.fillStyle = '#ffffff';
      ctx!.fillText('?', spot.x, spot.y + 1);
    }
    return seen;
  };

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, plate } = marks;
    const object =
      file && world && env.target() === world ? env.body(world) : undefined;
    if (!file || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['jets'] = '0';
      if (world && env.target() !== world) recentre();
      return;
    }
    begin();
    inked = true;
    aim(object);
    env.camera.getWorldPosition(eye).sub(marks.centre);
    const perKm = pixelsPerKm(marks, RADIUS_KM[world!]);
    const seen =
      world === 'enceladus'
        ? paintEnceladus(file, perKm)
        : world === 'triton'
          ? paintTriton(file, perKm)
          : paintEuropa(file);
    const spot = picked && at(picked.lat, picked.lon);
    if (spot) plate(jetPlaceName(picked!), spot.x, spot.y - 46);
    canvas.dataset['names'] = spot ? jetPlaceName(picked!) : '';
    canvas.dataset['jets'] = String(seen);
  });

  /** Pixels par kilomètre au point du globe le plus proche de nous. */
  const pixelsPerKm = (m: GlobeMarks, radiusKm: number): number => {
    const r = m.radiusPx();
    m.at(0, 0);
    const radius = m.ground.distanceTo(m.centre);
    const far = eye.length();
    return ((r / radiusKm) * far) / Math.max(far - radius, radius * 1e-4);
  };

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/ice-jets/jets.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`ice-jets : ${answer.status}`);
        return answer.json() as Promise<IceJetFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, where, pick = null) {
      file = next;
      world = where;
      picked = pick;
      marks ??= createGlobeMarks('ice-jets-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    view(data, where, id, raised = false) {
      const chosen = jetPlaceNamed(data, where, id);
      if (chosen) return jetDive(chosen);
      const frame = (
        lat: number,
        lon: number,
        diameterKm: number
      ): DivePlace => ({
        body: where,
        name: '',
        lat,
        lon,
        diameterKm,
        unmarked: true,
      });
      if (where !== 'enceladus') {
        const { lat, lon } = centreOf(
          jetPlaces(data, where).map((one) => [one.lat, one.lon] as const)
        );
        return frame(lat, lon, where === 'triton' ? 1500 : 3600);
      }
      if (id === 'pole') return frame(-90, 0, POLE_FRAME_KM);
      const globe = env.body(where);
      const sun = env.body('sun');
      if (!globe || !sun) return null;
      const { longitudeDeg } = globe.worldPointToGeographic(bodyCenter(sun));
      moved = raised;
      return {
        ...frame(
          PROFILE.lat,
          longitudeDeg + PROFILE.besideSunDeg,
          PROFILE.frameKm
        ),
        ...(raised
          ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
          : {}),
      };
    },
    hide() {
      recentre();
      file = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => file !== null,
    moment,
  };
}
