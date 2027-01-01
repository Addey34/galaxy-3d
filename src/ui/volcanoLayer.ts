/**
 * LES VOLCANS DE IO SUR SON GLOBE (lot 56). Couche d'instrument 2D : des repères, jamais de lave dessinée dans la scène. Un point est d'autant
 * plus gros que la source est puissante, de jour comme de nuit ; seule la face tournée vers nous est dessinée.
 *
 * Partagée par la fiche (`ui/volcanoesBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import {
  volcanoDotPx,
  volcanoNamed,
  type IoVolcano,
  type IoVolcanoFile,
} from '@/core/ioVolcanoes';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { OverlayText } from './instrumentCanvas';
import type { DivePlace } from './placeDive';

export const VOLCANO_WORLD = 'io';
const INK = '#ffab4a';
const GLOW = '255, 110, 30';
/** Ce qu'on cadre autour d'un volcan, km : Loki tient dans l'image avec ses voisins. */
const FRAME_KM = 1100;
/** Les noms écrits sur le globe : ceux des plus puissants seulement. */
const NAMED_FROM_GW = 500;
/** Le rayon du globe à l'écran, pixels, à partir duquel les points ont leur taille entière. */
const FULL_SIZE_PX = 260;

export interface VolcanoLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<IoVolcanoFile>;
  /** Le volcan de ce nom. */
  named(file: IoVolcanoFile, name: string | undefined): IoVolcano | undefined;
  /** Allume la couche, et entoure ce volcan s'il est donné. */
  show(file: IoVolcanoFile, picked?: IoVolcano | null): void;
  hide(): void;
  isShown(): boolean;
}

const degrees = (value: number, positive: string, negative: string): string =>
  `${Math.abs(value).toLocaleString(intlLocale(), { maximumFractionDigits: 1 })}° ${value < 0 ? negative : positive}`;

/** Le nom d'un volcan, sur le globe et dans la liste de la fiche ; sa place quand personne ne l'a nommé. */
export function volcanoName(volcano: IoVolcano): string {
  if (volcano.name)
    return volcano.centre
      ? t('volcanoes.centre', { name: volcano.name })
      : volcano.name;
  const east = volcano.lon > 180 ? volcano.lon - 360 : volcano.lon;
  return t('volcanoes.unnamed.at', {
    lat: degrees(volcano.lat, t('lab.sky.short.n'), t('lab.sky.short.s')),
    lon: degrees(east, t('lab.sky.short.e'), t('lab.sky.short.w')),
  });
}

/** Où plonger pour voir ce volcan. */
export const volcanoPlace = (volcano: IoVolcano): DivePlace => ({
  body: VOLCANO_WORLD,
  name: volcanoName(volcano),
  lat: volcano.lat,
  lon: volcano.lon,
  diameterKm: FRAME_KM,
  unmarked: true,
});

let shared: VolcanoLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function volcanoLayer(env: GlobeEnvironment): VolcanoLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): VolcanoLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<IoVolcanoFile> | null = null;
  let file: IoVolcanoFile | null = null;
  let picked: IoVolcano | null = null;
  let inked = false;

  const glow = ({ x, y }: Spot, radius: number): void => {
    const ctx = marks?.ctx;
    if (!ctx) return;
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
    halo.addColorStop(0, `rgba(${GLOW}, 0.55)`);
    halo.addColorStop(1, `rgba(${GLOW}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate, room, write } = marks;
    const object =
      file && env.target() === VOLCANO_WORLD
        ? env.body(VOLCANO_WORLD)
        : undefined;
    if (!file || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['volcanoes'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(object);
    // De loin, le globe est petit : les points rapetissent avec lui, sinon ils le couvrent.
    const scale = Math.max(0.25, Math.min(1, marks.radiusPx() / FULL_SIZE_PX));
    const seen: { volcano: IoVolcano; spot: Spot; radius: number }[] = [];
    for (const volcano of file.sources) {
      const spot = at(volcano.lat, volcano.lon);
      if (spot)
        seen.push({ volcano, spot, radius: volcanoDotPx(volcano) * scale });
    }
    for (const { spot, radius } of seen)
      if (radius > 5 * scale) glow(spot, radius * 3.2);
    // Du plus fort au plus faible : un petit voisin reste visible par-dessus un gros.
    for (const { volcano, spot, radius } of seen)
      if (volcano !== picked) disc(spot, radius, INK);
    const chosen = seen.find(({ volcano }) => volcano === picked);
    if (chosen) {
      // Vide : le volcan choisi se voit à l'intérieur de son cercle.
      disc(chosen.spot, chosen.radius + 5, '#ffffff', true);
      plate(
        volcanoName(chosen.volcano),
        chosen.spot.x,
        chosen.spot.y - chosen.radius - 20
      );
    }
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    const texts = seen.flatMap(({ volcano, spot }): OverlayText[] =>
      volcano.gigawatts >= NAMED_FROM_GW && volcano !== picked
        ? [[volcanoName(volcano), spot.x, spot.y, INK]]
        : []
    );
    canvas.dataset['names'] = [
      ...(chosen ? [volcanoName(chosen.volcano)] : []),
      ...write(texts, room),
    ].join(' | ');
    ctx.shadowBlur = 0;
    canvas.dataset['volcanoes'] = String(seen.length);
  });

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/io-volcanoes/sources.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`io-volcanoes : ${answer.status}`);
        return answer.json() as Promise<IoVolcanoFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    named: volcanoNamed,
    show(next, pick = null) {
      file = next;
      picked = pick;
      marks ??= createGlobeMarks('volcanoes-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    hide() {
      file = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => file !== null,
  };
}
