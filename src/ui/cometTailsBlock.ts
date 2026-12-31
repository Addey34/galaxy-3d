/**
 * LES QUEUES D'UNE COMÈTE À LA DATE DE LA SCÈNE (lot 30, 2026-12-31), sur sa fiche : leur longueur et d'où elle vient, de quoi reculer
 * pour les voir entières, et les dates où elles étaient les plus belles. Le calcul est `core/cometTails.ts`, le dessin
 * `components/celestial/CometTails.ts`, l'éclat et les relevés `config/cometTails.json`.
 *
 * Seule la comète choisie en porte : rien ne se calcule tant que sa fiche n'est pas ouverte. La case n'est pas mémorisée, comme tout
 * contenu de scène.
 */
import { CometTails } from '@/components/celestial/CometTails';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import COMETS from '@/config/cometTails.json';
import { formatIsoDay } from '@/core/dateText';
import {
  WATER_LIMIT_AU,
  cometStateAt,
  comaDiameterAu,
  tailEmerges,
  tailLengthAu,
  type CometState,
} from '@/core/cometTails';
import { DAY_MS } from '@/core/temporal';
import { convertDistanceKm } from '@/core/units';
import { viewAnglesFromDirection } from '@/core/viewAngles';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import { getAnnouncer } from './announcer';
import type { BodyInfoPanel } from './bodyInfo';
import { cometView } from './cometView';

export interface CometTailFacts {
  h: number;
  k: number;
  /** Le passage au plus près du Soleil lu dans la trajectoire ; absent s'il reste au-delà de 3 UA. */
  perihelion?: string;
  /** Faux quand la queue de gaz a été cherchée sans être vue. */
  gas?: boolean;
  observed?: {
    date: string;
    /** L'angle vu dans le ciel, ou la longueur publiée. */
    deg?: number;
    km?: number;
    label: string;
    url: string;
    lengthAu: number;
  };
}
export const COMET_TAILS = COMETS as Record<string, CometTailFacts>;

const AU_KM = 149_597_870.7;
/** La queue se recalcule quand la scène a avancé d'autant. À 100 km/s, la comète a parcouru 60 000 km, un millième de sa queue. */
const REDRAW_MS = 10 * 60_000;
/** Recul permis, en longueurs de queue. */
const MAX_REACHES = 12;

export function setupCometTailsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  if (!anchor) return;
  const om = api.orbitalMechanics;

  const block = document.createElement('details');
  block.className = 'bi-measured bi-comet-tails';
  block.id = 'comet-tails';
  block.hidden = true;
  block.open = true;
  const summary = document.createElement('summary');
  const now = document.createElement('p');
  now.className = 'bi-comet-now';
  const basis = document.createElement('p');
  basis.className = 'bi-comet-basis';
  const button = (id: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bi-notable-place';
    b.dataset['comet'] = id;
    b.addEventListener('click', act);
    return b;
  };
  const whole = button('whole', () => showWhole());
  const earth = button('earth', () => showFromEarth());
  const seen = button('seen', () =>
    travel(Date.parse(COMET_TAILS[shown!]!.observed!.date), seen)
  );
  const near = button('near', () => travel(nearest!, near));
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'comet-tails-shown';
  box.checked = true;
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const note = document.createElement('p');
  note.className = 'bi-notable-hint';
  const sources = document.createElement('p');
  sources.className = 'bi-ring-sources';
  block.append(
    summary,
    now,
    basis,
    whole,
    earth,
    near,
    seen,
    toggle,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let shown: string | null = null;
  let nearest: number | null = null;
  let tails: CometTails | null = null;
  let target: CameraTarget | null = null;
  let state: CometState | null = null;
  let drawnMs = NaN;
  let drawnMorph = NaN;
  let asked: number | null = null;
  let written = '';

  const travel = (ms: number, from: HTMLButtonElement): void => {
    asked = ms;
    getAnnouncer().announce(from.textContent ?? '');
    om.jumpToDate(new Date(ms));
  };

  /** Perpendiculaire au plan de l'orbite, assez loin pour que la queue tienne du noyau (au centre) au bord. */
  const showWhole = (): void => {
    if (!tails?.reach) return;
    const { camera } = api.cameraSystem;
    const side = tails.pole.clone();
    if (side.y < 0) side.negate();
    // Un rien vers le Soleil : la queue s'éloigne en biais au lieu d'être exactement de face.
    side.addScaledVector(tails.axis, -0.25);
    const angles = viewAnglesFromDirection(side);
    if (!angles) return;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    api.cameraSystem.holdLevelView();
    api.cameraSystem.applyViewAngles(
      angles.azimuthDeg,
      angles.polarDeg,
      (tails.reach / (half * Math.min(camera.aspect, 1))) * 1.05
    );
  };

  const showFromEarth = (): void => {
    showWhole();
    api.cameraSystem.viewFromBody('earth');
  };

  const drop = (): void => {
    tails?.dispose();
    tails = null;
    if (target?.getMaxDistance) {
      delete target.getMaxDistance;
      if (shown && api.sceneSystem.getBody(shown) === (target as unknown))
        api.cameraSystem.refreshApproachBounds();
    }
    target = null;
    state = null;
    drawnMs = NaN;
  };

  const draw = (): void => {
    if (!shown) return;
    const facts = COMET_TAILS[shown]!;
    const ms = om.simulationDate.getTime();
    const morph = om.scaleMorph;
    if (Math.abs(ms - drawnMs) < REDRAW_MS && morph === drawnMorph) return;
    const name = shown;
    state = cometStateAt(
      (date) => api.horizonsEphemeris.getHeliocentricAU(name, date),
      ms
    );
    const body = api.sceneSystem.getBody(name);
    if (!state || !body || state.position.length() > WATER_LIMIT_AU) {
      if (tails) tails.group.visible = false;
      // Une position en route n'est pas une absence : on redemande à l'image suivante.
      drawnMs = state ? ms : NaN;
      drawnMorph = morph;
      return;
    }
    if (!tails) {
      tails = new CometTails();
      body.group.add(tails.group);
      target = body as CameraTarget;
      const own = tails;
      target.getMaxDistance = () =>
        own.group.visible ? own.reach * MAX_REACHES : undefined;
    }
    tails.group.visible = box.checked;
    tails.update(state, facts, morph);
    api.cameraSystem.refreshApproachBounds();
    drawnMs = ms;
    drawnMorph = morph;
  };
  box.addEventListener('change', () => {
    drawnMs = NaN;
  });

  const day = (ms: number): string =>
    formatIsoDay(
      new Date(ms).toISOString().slice(0, 10),
      getLocale(),
      intlLocale()
    );
  const number = (value: number, digits: number): string =>
    new Intl.NumberFormat(intlLocale(), {
      maximumSignificantDigits: digits,
    }).format(value);
  const lengthText = (au: number): string => {
    const { value, unit } = convertDistanceKm(au * AU_KM);
    return value >= 1e6
      ? t('comet.tail.millions', { count: number(value / 1e6, 2), unit })
      : `${number(value, 2)} ${unit}`;
  };

  const write = (): void => {
    if (!shown) return;
    const facts = COMET_TAILS[shown]!;
    const r = state?.position.length();
    const active = r !== undefined && r <= WATER_LIMIT_AU;
    const emerges = active && tailEmerges(facts.h, facts.k, r);
    const length = active
      ? (emerges ? tailLengthAu : comaDiameterAu)(facts.h, facts.k, r)
      : 0;
    const key = [
      getLocale(),
      shown,
      r?.toPrecision(3),
      active && lengthText(length),
    ].join(' ');
    if (key === written) return;
    written = key;
    summary.textContent = t('comet.tail.label');
    now.textContent =
      r === undefined
        ? t('comet.tail.unknown')
        : active
          ? t(emerges ? 'comet.tail.now' : 'comet.tail.short', {
              au: number(r, 3),
              length: lengthText(length),
            })
          : t('comet.tail.far', { au: number(r, 3) });
    basis.hidden = !active;
    const { observed } = facts;
    basis.textContent = observed
      ? t(observed.deg ? 'comet.tail.observed' : 'comet.tail.published', {
          deg: number(observed.deg ?? 0, 3),
          length: lengthText((observed.km ?? 0) / AU_KM),
          day: day(Date.parse(observed.date)),
        })
      : t('comet.tail.estimated');
    whole.hidden = earth.hidden = toggle.hidden = !active;
    whole.textContent = t('comet.tail.whole');
    earth.textContent = t('comet.tail.earth');
    near.hidden = nearest === null;
    if (nearest !== null)
      near.textContent = t('comet.tail.near', { day: day(nearest) });
    seen.hidden = !observed;
    if (observed)
      seen.textContent = t('comet.tail.seen', {
        day: day(Date.parse(observed.date)),
      });
    toggleText.textContent = t('comet.tail.show');
    note.textContent = t(
      facts.gas === false ? 'comet.tail.noGas' : 'comet.tail.note'
    );
    sources.replaceChildren();
    const links: [string, string][] = [
      ['Comets III', 'https://arxiv.org/abs/2309.12759'],
      [
        'A. Kammerer (Project Pluto)',
        'https://www.projectpluto.com/update7b.htm',
      ],
      observed
        ? [observed.label, observed.url]
        : ['JPL SBDB', 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html'],
    ];
    for (const [i, [label, url]] of links.entries()) {
      if (i > 0) sources.append(' · ');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      sources.append(a);
    }
  };

  const follow = (): void => {
    const current = bodyInfo.currentBody();
    const next = current && current in COMET_TAILS ? current : null;
    if (next !== shown) {
      drop();
      shown = next;
      written = '';
      const at = next ? COMET_TAILS[next]!.perihelion : undefined;
      nearest = at ? Date.parse(at) : null;
    }
    block.hidden = !shown;
    const canvas = document.querySelector('canvas');
    if (canvas)
      canvas.dataset['cometTails'] =
        shown && tails?.group.visible ? tails.reach.toPrecision(3) : 'none';
    write();
    if (
      asked !== null &&
      tails?.group.visible &&
      Math.abs(drawnMs - asked) < DAY_MS / 4
    ) {
      asked = null;
      showWhole();
    }
    if (
      cometView.asked &&
      tails?.group.visible &&
      tails.reach &&
      Math.abs(drawnMs - om.simulationDate.getTime()) < REDRAW_MS
    ) {
      (cometView.asked === 'earth' ? showFromEarth : showWhole)();
      cometView.asked = null;
    }
  };

  onLocaleChange(follow);
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    draw();
    const at = performance.now();
    if (at - lastCheck < 250) return;
    lastCheck = at;
    follow();
  });
}
