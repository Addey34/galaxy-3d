/**
 * LES CHEMINS DES PIERRES FILMÉES (lot 53) : l'orbite qu'une météorite suivait autour du Soleil avant de tomber, mesurée pendant sa chute.
 *
 * Couche d'instrument 2D : la ligne seule, jamais la pierre. Elle suit la règle qui place les planètes (vraie échelle en Explo, distances
 * comprimées en Éducatif), et sa partie sous le plan de l'orbite de la Terre est en pointillé. Le point le plus loin porte sa marge. La
 * ceinture d'astéroïdes est une zone, pas des objets : ses bords sont ceux du JPL.
 */
import * as THREE from 'three';
import { formatIsoDay } from '@/core/dateText';
import type { LabelSpace } from '@/core/labelSpace';
import { scaleToScene } from '@/core/overlayScale';
import {
  reachesBelt,
  stonePoint,
  stoneYears,
  type StoneOrbit,
  type StoneOrbitFile,
} from '@/core/stoneOrbits';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { FrontierEnvironment } from './frontierLayer';
import {
  createInstrumentCanvas,
  frameAroundSun,
  type OverlayText,
} from './instrumentCanvas';
import './stoneOrbitLayer.css';

export interface StoneEnvironment extends Pick<
  FrontierEnvironment,
  'camera' | 'select' | 'selected' | 'morph' | 'foldCard'
> {
  /** Porte la scène à cet instant, lecture figée. */
  goTo(date: Date): void;
}

export interface StoneOrbitLayer {
  show(stone: string, card: boolean): Promise<void>;
  endTour(): void;
  /** À appeler chaque image, après les autres couches : elles gardent la priorité des noms. */
  update(morph: number, space: LabelSpace | null): void;
}

/** Toutes les pierres à la fois. */
export const ALL_STONES = 'all';
const OVERVIEW = 'overview';
const STEPS = 240;
const LINE = '255, 190, 120';
const BELT = '190, 200, 220';
/** Assez haut pour lire la forme des orbites, assez bas pour voir leur pente. */
const VIEW = [0.25, 0.85, 0.5] as const;

export async function setupStoneOrbitLayer(
  env: StoneEnvironment
): Promise<StoneOrbitLayer> {
  const [answer] = await Promise.all([
    fetch('/assets/meteorites/orbits.json'),
    loadDeferredMessages(),
  ]);
  if (!answer.ok) throw new Error(`orbits.json : ${answer.status}`);
  const file = (await answer.json()) as StoneOrbitFile;
  const sky = createInstrumentCanvas('stone-overlay', env.camera.camera);
  const { canvas, ctx } = sky;

  const card = document.createElement('section');
  card.id = 'stone-card';
  card.className = 'instrument-card';
  card.hidden = true;
  card.setAttribute('aria-labelledby', 'stone-title');
  const title = document.createElement('h2');
  title.id = 'stone-title';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'instrument-close';
  close.textContent = '×';
  const field = document.createElement('label');
  const fieldName = document.createElement('span');
  const pick = document.createElement('select');
  field.append(fieldName, pick);
  const about = document.createElement('p');
  about.setAttribute('role', 'status');
  const day = document.createElement('button');
  day.type = 'button';
  const note = document.createElement('p');
  note.className = 'stone-note';
  const sources = document.createElement('p');
  // Replié : sur un téléphone, la carte ouverte cachait la moitié du dessin.
  const more = document.createElement('details');
  const moreName = document.createElement('summary');
  more.append(moreName, note, sources);
  card.append(title, close, field, about, day, more);
  document.body.append(card);

  /** Ce qui est dessiné : rien, une pierre, ou toutes. */
  let shown: readonly StoneOrbit[] = [];
  let shownMorph = 0;
  let opener: Element | null = null;
  const one = (): StoneOrbit | null => (shown.length === 1 ? shown[0]! : null);
  const number = (value: number, digits = 2): string =>
    new Intl.NumberFormat(intlLocale(), {
      maximumFractionDigits: digits,
    }).format(value);
  const dayText = (stone: StoneOrbit): string =>
    formatIsoDay(stone.fell.slice(0, 10), getLocale(), intlLocale());
  const countryText = (stone: StoneOrbit): string =>
    new Intl.DisplayNames(intlLocale(), { type: 'region' }).of(stone.country) ??
    stone.country;
  const aboutOne = (stone: StoneOrbit): string => {
    const margin = stone.farthest[1];
    return [
      t('stones.about.one', {
        name: stone.name,
        country: countryText(stone),
        date: dayText(stone),
        near: number(stone.nearest[0]),
        far: number(stone.farthest[0]),
        years: number(stoneYears(stone), 1),
      }),
      ...(margin >= 0.05
        ? [t('stones.margin', { margin: number(margin, 1) })]
        : []),
      ...(reachesBelt(stone, file.belt) ? [] : [t('stones.inner')]),
    ].join(' ');
  };
  const link = (text: string, href: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.href = href;
    a.textContent = text;
    return a;
  };
  const render = (): void => {
    const stone = one();
    title.textContent = t('stones.title');
    close.setAttribute('aria-label', t('stones.close'));
    fieldName.textContent = t('stones.pick');
    pick.replaceChildren(
      new Option(t('stones.all'), ALL_STONES),
      ...file.stones.map(
        (s) => new Option(`${s.name}, ${s.fell.slice(0, 4)}`, s.id)
      )
    );
    pick.value = stone?.id ?? ALL_STONES;
    about.textContent = stone
      ? aboutOne(stone)
      : t('stones.about.all', {
          count: number(file.stones.length),
          reach: number(
            file.stones.filter((s) => reachesBelt(s, file.belt)).length
          ),
        });
    day.hidden = !stone;
    day.textContent = t('stones.day');
    moreName.textContent = t('stones.more');
    note.textContent = t('stones.note', { known: number(file.known) });
    sources.replaceChildren(
      link(`${file.source.publisher}, ${file.source.title}`, file.source.url),
      ` · ${file.source.licence} · `,
      link(t('stones.belt.source'), file.belt.url)
    );
  };
  onLocaleChange(render);

  const erase = (): void => {
    shown = [];
    canvas.hidden = true;
    card.hidden = true;
  };
  const hide = (): void => {
    erase();
    env.camera.viewWide(null);
  };
  /** La case des frontières : une seule couche peinte à plat à la fois, leurs cartes ont la même place. */
  const frontiersOn = (): HTMLInputElement | null => {
    const box = document.getElementById('frontiers-toggle');
    return box instanceof HTMLInputElement && box.checked ? box : null;
  };
  close.addEventListener('click', () => {
    hide();
    if (opener instanceof HTMLElement) opener.focus();
  });
  pick.addEventListener('change', () => void show(pick.value, true));
  day.addEventListener('click', () => {
    const stone = one();
    if (stone) env.goTo(new Date(stone.fell));
  });

  const frame = (): Promise<void> => {
    shownMorph = Math.round(env.morph());
    const far = Math.max(
      file.belt.toAU,
      ...shown.map(({ farthest }) => farthest[0])
    );
    return frameAroundSun(
      env.camera,
      new THREE.Vector3(...VIEW),
      scaleToScene(new THREE.Vector3(), far, 0, 0, shownMorph).x,
      card.hidden !== false
    );
  };
  const show: StoneOrbitLayer['show'] = async (stone, withCard) => {
    const wanted =
      stone === ALL_STONES
        ? file.stones
        : file.stones.filter(({ id }) => id === stone);
    if (!wanted.length) return;
    frontiersOn()?.click();
    if (card.hidden && withCard) opener = document.activeElement;
    shown = wanted;
    canvas.hidden = false;
    card.hidden = !withCard;
    render();
    env.select(OVERVIEW);
    if (window.innerWidth <= 640) env.foldCard();
    await frame();
  };

  const p = new THREE.Vector3();
  const at = (
    { x, y, z }: { x: number; y: number; z: number },
    morph: number
  ): { x: number; y: number } | null =>
    sky.project(scaleToScene(p, x, y, z, morph));
  /** Le bord de la ceinture, dans le plan de l'orbite de la Terre. Faux si un bout passe derrière la caméra. */
  const ring = (au: number, morph: number): boolean => {
    for (let k = 0; k <= STEPS; k++) {
      const angle = (k / STEPS) * Math.PI * 2;
      const spot = at(
        { x: au * Math.cos(angle), y: 0, z: au * Math.sin(angle) },
        morph
      );
      if (!spot) return false;
      if (k) ctx!.lineTo(spot.x, spot.y);
      else ctx!.moveTo(spot.x, spot.y);
    }
    return true;
  };
  const trace = (stone: StoneOrbit, morph: number, below: boolean): void => {
    ctx!.beginPath();
    let pen = false;
    for (let k = 0; k <= STEPS; k++) {
      const point = stonePoint(stone, (k / STEPS) * 360);
      const spot = point.y < 0 === below ? at(point, morph) : null;
      if (!spot) {
        pen = false;
        continue;
      }
      if (pen) ctx!.lineTo(spot.x, spot.y);
      else ctx!.moveTo(spot.x, spot.y);
      pen = true;
    }
    ctx!.stroke();
  };

  const update: StoneOrbitLayer['update'] = (morph, space) => {
    if (!shown.length || !ctx) return;
    // Les frontières viennent d'être allumées : elles cadrent la vue, ce dessin s'efface sans y toucher.
    if (frontiersOn()) {
      erase();
      return;
    }
    // Parti voir un monde : peints à plat, les traits passeraient devant le globe, même ceux qui sont derrière.
    if ((env.selected() ?? OVERVIEW) !== OVERVIEW) {
      hide();
      return;
    }
    // Changer de mode change toutes les distances : la vue se recadre une fois les corps arrivés.
    if ((morph === 0 || morph === 1) && morph !== shownMorph) {
      if (card.hidden) shownMorph = morph;
      else void frame();
    }
    sky.begin();
    const texts: OverlayText[] = [];
    ctx.beginPath();
    if (ring(file.belt.fromAU, morph) && ring(file.belt.toAU, morph)) {
      ctx.fillStyle = `rgba(${BELT}, 0.1)`;
      ctx.fill('evenodd');
      const middle = (file.belt.fromAU + file.belt.toAU) / 2;
      const spot = at({ x: -middle, y: 0, z: 0 }, morph);
      if (spot)
        texts.push([t('stones.belt'), spot.x, spot.y, `rgb(${BELT})`, true]);
    }
    const stone = one();
    ctx.lineWidth = stone ? 2 : 1;
    ctx.strokeStyle = `rgba(${LINE}, ${stone ? 0.95 : 0.5})`;
    for (const s of shown) {
      trace(s, morph, false);
      ctx.setLineDash([4, 5]);
      trace(s, morph, true);
      ctx.setLineDash([]);
    }
    if (stone) {
      const ink = `rgb(${LINE})`;
      const dot = (spot: { x: number; y: number }): void => {
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, 4, 0, Math.PI * 2);
        ctx.fill();
      };
      const meet = at(stonePoint(stone, stone.at), morph);
      if (meet) {
        dot(meet);
        texts.unshift([
          t('stones.meet', { date: dayText(stone) }),
          meet.x,
          meet.y,
          ink,
        ]);
      }
      const far = stonePoint(stone, 180);
      const tip = at(far, morph);
      // La marge publiée du point le plus loin, à la même échelle que le reste.
      const ends = [-1, 1].map((sign) => {
        const k = 1 + (sign * stone.farthest[1]) / stone.farthest[0];
        return at({ x: far.x * k, y: far.y * k, z: far.z * k }, morph);
      });
      if (tip) {
        if (ends[0] && ends[1]) {
          ctx.lineWidth = 5;
          ctx.strokeStyle = `rgba(${LINE}, 0.45)`;
          ctx.beginPath();
          ctx.moveTo(ends[0].x, ends[0].y);
          ctx.lineTo(ends[1].x, ends[1].y);
          ctx.stroke();
        }
        dot(tip);
        texts.unshift([
          t('stones.far', { au: number(stone.farthest[0]) }),
          tip.x,
          tip.y,
          ink,
        ]);
      }
    }
    canvas.dataset['stones'] = shown.map(({ id }) => id).join(' ');
    canvas.dataset['names'] = sky.write(texts, space).join(' | ');
  };
  render();
  return {
    show,
    update,
    endTour() {
      if (shown.length && card.hidden) hide();
    },
  };
}
