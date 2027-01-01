/**
 * EXPÉRIENCE « PARTIR VERS UNE AUTRE PLANÈTE » (lot 39) : quand partir, combien de temps, à quel prix, et le retour. Le calcul est dans
 * `core/launchWindow` (testé contre les vraies sondes), les planètes et leurs faits dans `config/launchPlanets`.
 *
 * L'expérience lit la date de la scène au montage et n'y écrit jamais : ses dates sont les siennes.
 */
// Pose les noms des mondes tardifs : la plupart des sondes de la liste ne sont pas du démarrage.
import '@/config/lateWorlds';
import realTrips from '@/config/realTrips.json';
import {
  DESTINATIONS,
  launchPlanet,
  ORIGINS,
  PARKING_KM,
  type LaunchPlanetName,
} from '@/config/launchPlanets';
import { formatDateText, LONG_DAY } from '@/core/dateText';
import {
  arrivalOf,
  boostKmS,
  planetState,
  toEcliptic,
  TripPlanner,
  windowsOf,
  type Trip,
  type Vec,
} from '@/core/launchWindow';
import {
  MU_SUN_AU3_PER_DAY2,
  propagateTwoBody,
} from '@/core/twoBodyPropagation';
import { getLocale, intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { MessageKey } from '@/i18n/locales';
import { Vector3 } from 'three';
import { bodyAccentColor } from './bodyAccent';
import {
  assumptions,
  createSlider,
  el,
  formatDecimals,
  formatWhole,
  prefersReducedMotion,
  showInSceneButton,
  svgEl,
  type LabContext,
  type LabInstance,
} from './labShared';
import './labTrip.css';

const DAY = 86_400_000;
const VIEW = 170;
/** La courbe : largeur, hauteur, et la place des nombres à gauche et des dates en bas. */
const CHART = { w: 340, h: 150, left: 30, bottom: 20, top: 14 };
/** Au-delà de ce multiple du meilleur trajet, la courbe sort du cadre : plus aucune fusée n'y suffit. */
const ROOF = 3;
/** La durée d'un voyage joué à l'écran, en secondes. */
const PLAY_S = 8;

/** Une coordonnée du dessin, au dixième d'unité. */
const tenth = (v: number): string => String(Math.round(v * 10) / 10);
const cost = (trip: Trip): number => trip.leaveKmS + trip.arriveKmS;
const color = (value: number): string =>
  `#${value.toString(16).padStart(6, '0')}`;

function mount(host: HTMLElement, ctx: LabContext): LabInstance {
  const root = el('div', 'lab-trip');
  host.append(root);

  let from: LaunchPlanetName = 'earth';
  let to: LaunchPlanetName = 'mars';
  let planner = new TripPlanner(launchPlanet('earth'), launchPlanet('mars'));
  let sweep: Trip[] = [];
  let windows: Trip[] = [];
  let startMs = ctx.om.simulationDate.getTime();
  let trip: Trip | null = null;
  /** La vraie sonde rejouée, si la personne en a choisi une. */
  let probe: (typeof realTrips)[number] | null = null;
  let back: Trip | null = null;
  /** Où en est le voyage montré, de 0 (départ) à 1 (arrivée). */
  let progress = 0;
  let playing = false;
  let frame = 0;
  let last = 0;
  /** Deux recherches qui ne s'annulent pas l'une l'autre : la courbe, et le retour. */
  const search = { token: 0 };
  const homeward = { token: 0 };

  const day = (ms: number): string =>
    formatDateText(new Date(ms), LONG_DAY, getLocale(), intlLocale());
  const name = (id: string): string => bodyDisplayName(id);
  const every = (): number => Math.max(1, Math.round(planner.cycle / 200));

  // ── choix ──
  const intro = el('p', 'lab-note');
  const choices = el('div', 'lab-controls lab-trip-choices');
  const select = (
    id: string
  ): [HTMLLabelElement, HTMLElement, HTMLSelectElement] => {
    const label = el('label', 'lab-control');
    const caption = el('span', 'lab-control-label');
    const input = el('select', 'lab-select');
    input.id = id;
    label.append(caption, input);
    choices.append(label);
    return [label, caption, input];
  };
  const [, fromCaption, fromSelect] = select('lab-trip-from');
  const [, toCaption, toSelect] = select('lab-trip-to');
  const [probeLabel, probeCaption, probeSelect] = select('lab-trip-probe');

  // ── fenêtres ──
  const windowsTitle = el('h3', 'lab-heading');
  const windowsBox = el('div', 'lab-controls lab-trip-windows');
  const waitText = el('p', 'lab-note');
  const answer = el('p', 'lab-trip-answer');
  answer.setAttribute('role', 'status');
  const detail = el('p', 'lab-trip-detail');

  // ── le trajet, vu du dessus ──
  const map = svgEl('svg', {
    viewBox: `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}`,
    class: 'lab-trip-map',
    role: 'img',
  });
  const voyage = createSlider({
    min: 0,
    max: 1000,
    step: 1,
    value: 0,
    onInput: (v) => {
      setPlaying(false);
      progress = v / 1000;
      drawMoving();
    },
  });
  voyage.input.id = 'lab-trip-voyage';
  const play = el('button', 'lab-button lab-button--primary');
  play.type = 'button';
  play.id = 'lab-trip-play';
  play.addEventListener('click', () => {
    if (progress >= 1) progress = 0;
    setPlaying(!playing);
  });
  const playRow = el('div', 'lab-controls lab-trip-play');
  playRow.append(play, voyage.root);
  const mapNote = el('p', 'lab-note');

  // ── la courbe ──
  const chartTitle = el('h3', 'lab-heading');
  const chart = svgEl('svg', {
    viewBox: `0 0 ${CHART.w} ${CHART.h}`,
    class: 'lab-trip-chart',
    role: 'img',
  });
  const departure = createSlider({
    min: 0,
    max: 1,
    step: 1,
    value: 0,
    onInput: (v) => {
      const next = sweep[v];
      if (next) choose(next, null);
    },
  });
  departure.input.id = 'lab-trip-departure';
  const chartNote = el('p', 'lab-note');
  const shift = el('div', 'lab-controls');
  // Tant qu'aucun trajet n'est trouvé, ces réglages n'ont ni nom ni effet.
  const reveal = (ready: boolean): void => {
    playRow.hidden = departure.root.hidden = !ready;
  };
  reveal(false);
  const earlier = el('button', 'lab-button');
  const later = el('button', 'lab-button');
  for (const [button, sign] of [
    [earlier, -1],
    [later, 1],
  ] as const) {
    button.type = 'button';
    button.addEventListener('click', () => {
      startMs += sign * 2 * planner.cycle * DAY;
      compute();
    });
    shift.append(button);
  }

  const backTitle = el('h3', 'lab-heading');
  const backText = el('p', 'lab-trip-back');
  const links = el('div', 'lab-links');
  const notes = el('div', 'lab-notes');
  root.append(
    intro,
    choices,
    windowsTitle,
    windowsBox,
    waitText,
    answer,
    detail,
    map,
    playRow,
    mapNote,
    chartTitle,
    chart,
    departure.root,
    chartNote,
    shift,
    backTitle,
    backText,
    links,
    notes
  );

  // ── calcul, par tranches : la page reste vive pendant qu'il cherche ──
  const slice = (
    job: { token: number },
    plan: TripPlanner,
    fromMs: number,
    days: number,
    step: number,
    done: (trips: Trip[]) => void
  ): void => {
    const token = ++job.token;
    const out: Trip[] = [];
    const first = Math.ceil(fromMs / DAY);
    let d = 0;
    const next = (): void => {
      if (token !== job.token) return;
      const until = performance.now() + 12;
      while (d <= days && performance.now() < until) {
        const found = plan.bestFrom(first + d);
        if (found) out.push(found);
        d += step;
      }
      if (d <= days) setTimeout(next, 0);
      else done(out);
    };
    next();
  };

  /** Le meilleur jour autour d'un creux trouvé à grands pas. */
  const refine = (plan: TripPlanner, near: Trip, step: number): Trip => {
    let best = near;
    const middle = near.departMs / DAY;
    for (let d = middle - step + 1; d < middle + step; d++) {
      const found = plan.bestFrom(d);
      if (found && cost(found) < cost(best)) best = found;
    }
    return best;
  };

  const compute = (keep?: (typeof realTrips)[number]): void => {
    setPlaying(false);
    homeward.token++;
    root.setAttribute('aria-busy', 'true');
    const step = every();
    slice(search, planner, startMs, planner.cycle * 2.3, step, (found) => {
      sweep = found;
      windows = windowsOf(sweep, planner.cycle).map((w) =>
        refine(planner, w, step)
      );
      departure.input.max = String(sweep.length - 1);
      writeWindows();
      root.setAttribute('aria-busy', 'false');
      const real =
        keep &&
        planner.trip(
          Math.round(Date.parse(keep.launch) / DAY),
          Math.round((Date.parse(keep.arrive) - Date.parse(keep.launch)) / DAY)
        );
      const best = windows[0] ?? sweep[0];
      if (real) choose(real, keep);
      else if (best) choose(best, null);
    });
  };

  const choose = (next: Trip, real: typeof probe): void => {
    reveal(true);
    trip = next;
    probe = real;
    probeSelect.value = real?.probe ?? '';
    back = null;
    progress = 0;
    writeTrip();
    drawMap();
    drawChart();
    findBack(next);
  };

  /** La première bonne fenêtre de retour après l'arrivée. */
  const findBack = (out: Trip): void => {
    const can = ORIGINS.includes(to);
    backTitle.hidden = backText.hidden = !can;
    if (!can) return;
    backText.textContent = t('lab.trip.searching');
    const home = new TripPlanner(launchPlanet(to), launchPlanet(from));
    const step = Math.max(2, every());
    slice(homeward, home, arrivalOf(out), home.cycle * 1.4, step, (found) => {
      const first = windowsOf(found, home.cycle)[0];
      back = first ? refine(home, first, step) : null;
      writeBack();
    });
  };

  // ── lecture ──
  const years = (days: number): string =>
    days < 730
      ? t('lab.trip.days', { n: formatWhole(days) })
      : t('lab.trip.years', { n: formatDecimals(days / 365.25, 1) });

  const writeBack = (): void => {
    if (!trip || backText.hidden) return;
    if (!back) {
      backText.textContent = '';
      return;
    }
    backText.textContent = t('lab.trip.back', {
      world: name(to),
      wait: years((back.departMs - arrivalOf(trip)) / DAY),
      depart: day(back.departMs),
      arrive: day(arrivalOf(back)),
      total: years((arrivalOf(back) - trip.departMs) / DAY),
    });
  };

  const writeTrip = (): void => {
    if (!trip) return;
    const planet = launchPlanet(from);
    const boost = boostKmS(
      trip.leaveKmS,
      planet.gm,
      planet.radiusKm + PARKING_KM
    );
    answer.textContent = t('lab.trip.answer', {
      depart: day(trip.departMs),
      arrive: day(arrivalOf(trip)),
      days: years(trip.days),
    });
    const near = windows.reduce<Trip | null>(
      (a, b) =>
        !a ||
        Math.abs(b.departMs - trip!.departMs) <
          Math.abs(a.departMs - trip!.departMs)
          ? b
          : a,
      null
    );
    const parts = [
      t('lab.trip.boost', {
        v: formatDecimals(boost, 1),
        km: formatWhole(PARKING_KM),
      }),
    ];
    if (probe) {
      const off = near
        ? Math.round((trip.departMs - near.departMs) / DAY)
        : null;
      if (off !== null)
        parts.push(
          t(
            off === 0
              ? 'lab.trip.real.same'
              : off > 0
                ? 'lab.trip.real.after'
                : 'lab.trip.real.before',
            { name: name(probe.probe), n: formatWhole(Math.abs(off)) }
          )
        );
    } else if (near) {
      const ratio = cost(trip) / cost(near);
      parts.push(
        ratio < 1.02
          ? t('lab.trip.best')
          : ratio < ROOF
            ? t('lab.trip.more', { p: formatWhole((ratio - 1) * 100) })
            : t('lab.trip.never', { x: formatDecimals(ratio, 0) })
      );
    }
    detail.textContent = parts.join(' ');
    windowsBox.querySelectorAll('button').forEach((button, i) => {
      button.setAttribute(
        'aria-pressed',
        String(!probe && windows[i]?.departMs === trip?.departMs)
      );
    });
    let index = 0;
    sweep.forEach((s, i) => {
      if (
        Math.abs(s.departMs - trip!.departMs) <
        Math.abs(sweep[index]!.departMs - trip!.departMs)
      )
        index = i;
    });
    departure.set(index);
    departure.setText(
      t('lab.trip.departure', { date: day(trip.departMs) }),
      day(trip.departMs)
    );
  };

  // ── dessin du trajet ──
  let scale = 1;
  const flat = (v: Vec): [number, number] => {
    const e = toEcliptic(v);
    return [e[0] * scale, -e[1] * scale];
  };
  const moving = {
    from: svgEl('circle', { r: 6, class: 'lab-trip-planet' }),
    to: svgEl('circle', { r: 6, class: 'lab-trip-planet' }),
    craft: svgEl('circle', { r: 4, class: 'lab-trip-craft' }),
    done: svgEl('path', { class: 'lab-trip-done' }),
  };
  let points: [number, number][] = [];

  const line = (list: readonly (readonly [number, number])[]): string =>
    list.map(([x, y], i) => `${i ? 'L' : 'M'}${tenth(x)} ${tenth(y)}`).join('');

  const drawMap = (): void => {
    if (!trip) return;
    const [a, b] = [launchPlanet(from), launchPlanet(to)];
    const start = new Vector3(...trip.from.r);
    const speed = new Vector3(...trip.v1);
    const path: Vec[] = [];
    for (let i = 0; i <= 120; i++) {
      const p = propagateTwoBody(
        start,
        speed,
        (trip.days * i) / 120,
        MU_SUN_AU3_PER_DAY2
      );
      if (p) path.push([p.x, p.y, p.z]);
    }
    const far = Math.max(
      ...path.map((p) => Math.hypot(...p)),
      a.au * 1.1,
      b.au * 1.1
    );
    scale = (VIEW - 26) / far;
    points = path.map(flat);
    map.replaceChildren(
      svgEl('circle', { r: 5, class: 'lab-trip-sun', fill: '#ffd76a' })
    );
    for (const planet of [a, b]) {
      const ring: [number, number][] = [];
      for (let i = 0; i <= 120; i++)
        ring.push(
          flat(
            planetState(
              planet.body,
              trip.departMs + (planet.year * DAY * i) / 120
            ).r
          )
        );
      map.append(svgEl('path', { d: line(ring), class: 'lab-trip-orbit' }));
    }
    map.append(svgEl('path', { d: line(points), class: 'lab-trip-path' }));
    for (const [state, key, body] of [
      [trip.from, 'lab.trip.mark.depart', from],
      [trip.to, 'lab.trip.mark.arrive', to],
    ] as const) {
      const [x, y] = flat(state.r);
      map.append(
        svgEl('circle', { cx: x, cy: y, r: 9, class: 'lab-trip-stop' })
      );
      const out = 1 + 20 / Math.max(1, Math.hypot(x, y));
      const text = svgEl('text', {
        x: Math.max(-VIEW + 4, Math.min(VIEW - 4, x * out)),
        y: Math.max(-VIEW + 12, Math.min(VIEW - 6, y * out + 4)),
        class: 'lab-trip-label',
        'text-anchor':
          x > VIEW * 0.35 ? 'end' : x < -VIEW * 0.35 ? 'start' : 'middle',
      });
      text.textContent = t(key as MessageKey, { world: name(body) });
      map.append(text);
    }
    moving.from.setAttribute(
      'fill',
      color(bodyAccentColor(ctx.config(from), from))
    );
    moving.to.setAttribute('fill', color(bodyAccentColor(ctx.config(to), to)));
    map.append(moving.done, moving.from, moving.to, moving.craft);
    map.setAttribute(
      'aria-label',
      t('lab.trip.mapAlt', {
        from: name(from),
        to: name(to),
        days: years(trip.days),
      })
    );
    drawMoving();
  };

  const drawMoving = (): void => {
    if (!trip || points.length === 0) return;
    const now = trip.departMs + progress * trip.days * DAY;
    for (const [id, dot] of [
      [from, moving.from],
      [to, moving.to],
    ] as const) {
      const [x, y] = flat(planetState(launchPlanet(id).body, now).r);
      dot.setAttribute('cx', tenth(x));
      dot.setAttribute('cy', tenth(y));
    }
    const at = progress * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(at));
    const [p, q] = [points[i]!, points[i + 1]!];
    const x = p[0] + (q[0] - p[0]) * (at - i);
    const y = p[1] + (q[1] - p[1]) * (at - i);
    moving.craft.setAttribute('cx', tenth(x));
    moving.craft.setAttribute('cy', tenth(y));
    moving.done.setAttribute('d', line([...points.slice(0, i + 1), [x, y]]));
    voyage.set(Math.round(progress * 1000));
    const passed = Math.round(progress * trip.days);
    voyage.setText(
      t('lab.trip.voyage', { date: day(now), n: formatWhole(passed) }),
      day(now)
    );
  };

  const tick = (now: number): void => {
    progress = Math.min(
      1,
      progress + Math.min(0.1, (now - last) / 1000) / PLAY_S
    );
    last = now;
    drawMoving();
    if (progress >= 1) setPlaying(false);
    else if (playing) frame = requestAnimationFrame(tick);
  };

  const setPlaying = (on: boolean): void => {
    cancelAnimationFrame(frame);
    // Moins de mouvement demandé : on va droit à l'arrivée, le curseur sert à revenir en arrière.
    if (on && prefersReducedMotion()) {
      progress = 1;
      on = false;
      drawMoving();
    }
    playing = on;
    play.textContent = t(on ? 'lab.o.pause' : 'lab.trip.play');
    if (on) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  // ── dessin de la courbe ──
  const plot = {
    x: (ms: number): number => {
      const [a, b] = [sweep[0]!.departMs, sweep.at(-1)!.departMs];
      return CHART.left + ((ms - a) / (b - a)) * (CHART.w - CHART.left - 6);
    },
    y: (value: number, roof: number): number =>
      CHART.h -
      CHART.bottom -
      (Math.min(value, roof * 1.2) / roof) *
        (CHART.h - CHART.bottom - CHART.top),
  };
  const roofOf = (): number => Math.max(1, Math.min(...sweep.map(cost))) * ROOF;
  const hover = svgEl('g', { class: 'lab-trip-hover' });

  const drawChart = (): void => {
    chart.replaceChildren();
    if (sweep.length < 2 || !trip) return;
    const roof = roofOf();
    const bottom = CHART.h - CHART.bottom;
    const step = roof > 60 ? 20 : roof > 24 ? 10 : 5;
    for (let v = 0; v <= roof; v += step) {
      const y = plot.y(v, roof);
      chart.append(
        svgEl('line', {
          x1: CHART.left,
          x2: CHART.w - 6,
          y1: y,
          y2: y,
          class: 'lab-gridline',
        })
      );
      const text = svgEl('text', {
        x: CHART.left - 5,
        y: y + 3,
        class: 'lab-trip-tick',
        'text-anchor': 'end',
      });
      text.textContent = formatWhole(v);
      chart.append(text);
    }
    const [a, b] = [sweep[0]!.departMs, sweep.at(-1)!.departMs];
    const month = new Intl.DateTimeFormat(intlLocale(), {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    for (let i = 0; i < 4; i++) {
      const ms = a + ((b - a) * i) / 3;
      const text = svgEl('text', {
        x: plot.x(ms),
        y: CHART.h - 5,
        class: 'lab-trip-tick',
        'text-anchor': i === 0 ? 'start' : i === 3 ? 'end' : 'middle',
      });
      text.textContent = month.format(ms);
      chart.append(text);
    }
    // Hors du cadre, la courbe s'interrompt : la coupure dit qu'aucune fusée n'y suffit.
    let d = '';
    let open = false;
    for (const s of sweep) {
      const inside = cost(s) <= roof;
      if (inside)
        d += `${open ? 'L' : 'M'}${tenth(plot.x(s.departMs))} ${tenth(plot.y(cost(s), roof))}`;
      open = inside;
    }
    chart.append(svgEl('path', { d, class: 'lab-trip-curve' }));
    for (const w of windows)
      chart.append(
        svgEl('circle', {
          cx: plot.x(w.departMs),
          cy: plot.y(cost(w), roof),
          r: 4,
          class: 'lab-trip-window',
        })
      );
    const x = plot.x(trip.departMs);
    chart.append(
      svgEl('line', {
        x1: x,
        x2: x,
        y1: CHART.top,
        y2: bottom,
        class: 'lab-trip-cursor',
      }),
      hover
    );
    hover.replaceChildren();
    chart.setAttribute(
      'aria-label',
      t('lab.trip.chartAlt', {
        n: formatWhole(windows.length),
        dates: windows.map((w) => day(w.departMs)).join(', '),
      })
    );
  };

  const under = (event: PointerEvent): Trip | null => {
    if (sweep.length < 2) return null;
    const box = chart.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * CHART.w;
    const share = (x - CHART.left) / (CHART.w - CHART.left - 6);
    const i = Math.round(Math.min(1, Math.max(0, share)) * (sweep.length - 1));
    return sweep[i] ?? null;
  };
  let dragging = false;
  chart.addEventListener('pointerdown', (event) => {
    dragging = true;
    chart.setPointerCapture(event.pointerId);
    const at = under(event);
    if (at) choose(at, null);
  });
  chart.addEventListener('pointerup', () => (dragging = false));
  chart.addEventListener('pointercancel', () => (dragging = false));
  chart.addEventListener('pointerleave', () => hover.replaceChildren());
  chart.addEventListener('pointermove', (event) => {
    const at = under(event);
    if (!at) return;
    if (dragging) choose(at, null);
    const x = plot.x(at.departMs);
    const text = svgEl('text', {
      x: Math.min(CHART.w - 70, Math.max(CHART.left + 66, x)),
      y: 10,
      class: 'lab-trip-tip',
      'text-anchor': 'middle',
    });
    text.textContent = t('lab.trip.tip', {
      date: day(at.departMs),
      v: formatDecimals(cost(at), 1),
    });
    hover.replaceChildren(
      svgEl('line', {
        x1: x,
        x2: x,
        y1: CHART.top,
        y2: CHART.h - CHART.bottom,
        class: 'lab-gridline',
      }),
      text
    );
  });

  // ── textes ──
  const fill = (
    input: HTMLSelectElement,
    options: readonly (readonly [string, string])[],
    value: string
  ): void => {
    input.replaceChildren(
      ...options.map(([id, text]) => {
        const option = el('option', undefined, text);
        option.value = id;
        return option;
      })
    );
    input.value = value;
  };

  const writeWindows = (): void => {
    windowsBox.replaceChildren(
      ...windows.map((w) => {
        const button = el('button', 'lab-button', day(w.departMs));
        button.type = 'button';
        button.addEventListener('click', () => choose(w, null));
        return button;
      })
    );
  };

  const writeTexts = (): void => {
    intro.textContent = t('lab.trip.intro');
    fromCaption.textContent = t('lab.trip.from');
    toCaption.textContent = t('lab.trip.to');
    probeCaption.textContent = t('lab.trip.probe');
    fill(
      fromSelect,
      ORIGINS.map((id) => [id, name(id)]),
      from
    );
    fill(
      toSelect,
      DESTINATIONS.filter((id) => id !== from).map((id) => [id, name(id)]),
      to
    );
    const real = from === 'earth' ? realTrips.filter((r) => r.to === to) : [];
    probeLabel.hidden = real.length === 0;
    fill(
      probeSelect,
      [
        ['', t('lab.trip.probe.none')],
        ...real.map((r): [string, string] => [
          r.probe,
          `${name(r.probe)}, ${r.launch.slice(0, 4)}`,
        ]),
      ],
      probe?.probe ?? ''
    );
    windowsTitle.textContent = t('lab.trip.windows');
    waitText.textContent = t('lab.trip.wait', {
      from: name(from),
      to: name(to),
      n: formatDecimals(planner.cycle / 30.44, 0),
    });
    chartTitle.textContent = t('lab.trip.chartTitle');
    chartNote.textContent = t('lab.trip.chartNote', { x: formatWhole(ROOF) });
    mapNote.textContent = t('lab.trip.mapNote');
    earlier.textContent = t('lab.trip.earlier');
    later.textContent = t('lab.trip.later');
    backTitle.textContent = t('lab.trip.backTitle');
    play.textContent = t(playing ? 'lab.o.pause' : 'lab.trip.play');
    links.replaceChildren(
      showInSceneButton(from, ctx.showBody),
      showInSceneButton(to, ctx.showBody)
    );
    notes.replaceChildren(
      assumptions([
        'lab.trip.a.coast',
        'lab.trip.a.flyby',
        'lab.trip.a.cost',
        'lab.trip.a.landing',
        'lab.trip.a.sizes',
      ])
    );
  };

  const restart = (keep?: (typeof realTrips)[number]): void => {
    planner = new TripPlanner(launchPlanet(from), launchPlanet(to));
    probe = keep ?? null;
    writeTexts();
    ctx.refreshFollow?.();
    compute(keep);
  };

  /** Une autre route choisie après une sonde du passé repart de la date de la scène. */
  const leaveProbe = (): void => {
    if (probe) startMs = ctx.om.simulationDate.getTime();
  };

  fromSelect.addEventListener('change', () => {
    from = fromSelect.value as LaunchPlanetName;
    if (to === from) to = from === 'earth' ? 'mars' : 'earth';
    leaveProbe();
    restart();
  });
  toSelect.addEventListener('change', () => {
    to = toSelect.value as LaunchPlanetName;
    leaveProbe();
    restart();
  });
  probeSelect.addEventListener('change', () => {
    const real = realTrips.find((r) => r.probe === probeSelect.value);
    startMs = real
      ? Date.parse(real.launch) - planner.cycle * 0.6 * DAY
      : ctx.om.simulationDate.getTime();
    restart(real);
  });

  restart();

  return {
    setBodies: () => undefined,
    refresh() {
      writeTexts();
      writeWindows();
      writeTrip();
      writeBack();
      drawMap();
      drawChart();
    },
    worlds: () => [from, to],
    dispose() {
      search.token++;
      homeward.token++;
      setPlaying(false);
      root.remove();
    },
  };
}

export { mount };
