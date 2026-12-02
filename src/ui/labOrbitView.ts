/**
 * EXPÉRIENCE « ORBITES » (GAL-SCIENCE-LAB-001) : l'état interactif et la présentation. Le calcul est dans
 * `core/labOrbitModel` (testé), les composants dans `ui/labShared`.
 *
 * Io, Europe et Ganymède tournent autour de Jupiter sur des orbites CIRCULAIRES idéalisées, aux périodes
 * publiées du catalogue. Ce n'est pas une éphéméride (aucune date réelle, aucune position prédite) : le
 * modèle montre ce que les périodes seules impliquent, et la vue le dit en tête. Elle distingue le RAPPORT DE
 * PÉRIODES (voisin de 1 : 2 : 4) de la LIBRATION de l'angle résonant, que ce modèle ne peut pas produire.
 *
 * L'expérience a sa PROPRE horloge, en jours de modèle : elle n'écrit jamais dans l'horloge de la scène
 * (ni date, ni vitesse). Sous `prefers-reduced-motion` elle démarre à l'arrêt et propose un pas d'un jour.
 */
import { labFact, type LabResult } from '@/core/labFacts';
import {
  RESONANT_START,
  laplaceAngle,
  laplaceCombination,
  laplaceDriftDegPerDay,
  laplaceUncertaintyDegPerDay,
  longitudes,
  periodRatios,
  periodSet,
  synodicPeriod,
  type OrbitPeriodSet,
} from '@/core/labOrbitModel';
import { AU_KM } from '@/core/labScaleModel';
import { t } from '@/i18n';
import { bodyAccentColor } from './bodyAccent';
import {
  assumptions,
  el,
  figure,
  formatDecimals,
  formatSignificant,
  prefersReducedMotion,
  showInSceneButton,
  svgEl,
  unavailableText,
  type LabContext,
  type LabExperimentModule,
  type LabInstance,
} from './labShared';

const MOONS = ['io', 'europa', 'ganymede'] as const;
const PLANET = 'jupiter';
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 100] as const;
const DEFAULT_SPEED_INDEX = 2;
/** Fenêtre de la courbe de φ, en jours de modèle. */
const TRACE_DAYS = 120;
const VIEW = 160;
const OUTER_RADIUS = 132;
const MARKER_RADII = [3.4, 3.8, 4.6] as const;

function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** Nombre de décimales d'un nombre publié : 1,769 en a trois. */
function decimalsOf(value: number): number {
  const text = String(value);
  return text.includes('.') ? (text.split('.')[1]?.length ?? 0) : 0;
}

function mount(host: HTMLElement, ctx: LabContext): LabInstance {
  const root = el('div', 'lab-orbit');
  host.append(root);

  const cfgs = MOONS.map((name) => ctx.config(name));
  const planet = ctx.config(PLANET);
  const periodFacts: LabResult[] = cfgs.map((cfg) =>
    cfg
      ? labFact(cfg, 'orbitPeriodDays')
      : { ok: false, why: { reason: 'absent' } }
  );
  const distanceFacts: LabResult[] = cfgs.map((cfg) =>
    cfg ? labFact(cfg, 'distanceAU') : { ok: false, why: { reason: 'absent' } }
  );
  const radiusFact: LabResult = planet
    ? labFact(planet, 'radiusKm')
    : { ok: false, why: { reason: 'absent' } };

  const missing = [...periodFacts, ...distanceFacts, radiusFact].find(
    (r) => !r.ok
  );
  if (missing && !missing.ok) {
    root.append(el('p', 'lab-warning', unavailableText(missing.why)));
    return {
      setBodies: () => undefined,
      refresh: () => undefined,
      dispose: () => root.remove(),
    };
  }
  const published = periodFacts.map((r) => (r.ok ? r.quantity.value : 0)) as [
    number,
    number,
    number,
  ];
  const orbitKm = distanceFacts.map((r) =>
    r.ok ? r.quantity.value * AU_KM : 0
  );
  const jupiterKm = radiusFact.ok ? radiusFact.quantity.value : 0;
  const halfUnit = 0.5 * 10 ** -Math.min(...published.map(decimalsOf));

  let set: OrbitPeriodSet = 'exact';
  let speedIndex = DEFAULT_SPEED_INDEX;
  let playing = !prefersReducedMotion();
  let days = 0;
  let frame = 0;
  let lastTime = 0;
  let trace: { t: number; phi: number }[] = [];

  const periods = (): [number, number, number] => periodSet(published, set);

  // ── texte d'introduction ──
  const intro = el('p', 'lab-note');
  const model = el('p', 'lab-note lab-note--model');
  const clock = el('p', 'lab-note');

  // ── vue de dessus ──
  const chart = svgEl('svg', {
    viewBox: `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}`,
    class: 'lab-orbits',
    role: 'img',
  });
  const scale = OUTER_RADIUS / Math.max(...orbitKm);
  const markers: SVGCircleElement[] = [];
  chart.append(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: Math.max(1.5, jupiterKm * scale),
      class: 'lab-planet',
      fill: hexColor(bodyAccentColor(planet, PLANET)),
    })
  );
  MOONS.forEach((name, i) => {
    chart.append(
      svgEl('circle', {
        cx: 0,
        cy: 0,
        r: orbitKm[i]! * scale,
        class: 'lab-orbit-ring',
      })
    );
    const marker = svgEl('circle', {
      r: MARKER_RADII[i]!,
      fill: hexColor(bodyAccentColor(ctx.config(name), name)),
      class: 'lab-moon',
    });
    marker.dataset['body'] = name;
    markers.push(marker);
    chart.append(marker);
  });
  const markersNote = el('p', 'lab-note');

  // ── commandes ──
  const controls = el('div', 'lab-controls');
  const playButton = el('button', 'lab-button lab-button--primary');
  playButton.type = 'button';
  const stepButton = el('button', 'lab-button');
  stepButton.type = 'button';
  const resetButton = el('button', 'lab-button');
  resetButton.type = 'button';
  const speedLabel = el('label', 'lab-control');
  const speedCaption = el('span', 'lab-control-label');
  const speedInput = el('input', 'lab-range');
  speedInput.type = 'range';
  speedInput.min = '0';
  speedInput.max = String(SPEEDS.length - 1);
  speedInput.step = '1';
  speedLabel.append(speedCaption, speedInput);
  controls.append(playButton, stepButton, resetButton, speedLabel);
  const elapsedText = el('p', 'lab-timer');

  const setBox = el('fieldset', 'lab-radio');
  const setLegend = el('legend');
  setBox.append(setLegend);
  const setInputs = new Map<OrbitPeriodSet, HTMLInputElement>();
  const setTexts = new Map<OrbitPeriodSet, HTMLElement>();
  const radioName = `lab-set-${Math.random().toString(36).slice(2, 7)}`;
  for (const value of ['exact', 'published'] as const) {
    const label = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = radioName;
    input.value = value;
    const text = el('span');
    label.append(input, text);
    setBox.append(label);
    setInputs.set(value, input);
    setTexts.set(value, text);
    input.addEventListener('change', () => {
      if (!input.checked) return;
      set = value;
      trace = [];
      writeFigures();
      drawMarkers();
    });
  }
  const setNote = el('p', 'lab-note');

  // ── grandeurs ──
  const figures = el('div', 'lab-cards lab-cards--compact');
  const ratios = el('div', 'lab-ratios');
  const angleBox = el('div', 'lab-angle');
  const angleValue = el('p', 'lab-angle-value');
  angleValue.dataset['role'] = 'phi';
  const angleVerdict = el('p', 'lab-note');
  const libration = el('p', 'lab-note');
  const traceChart = svgEl('svg', {
    viewBox: '0 0 300 90',
    class: 'lab-trace',
    role: 'img',
  });
  const traceCaption = el('p', 'lab-note');
  const synodic = el('p', 'lab-note');
  const links = el('div', 'lab-links');
  const notes = el('div', 'lab-notes');
  angleBox.append(
    angleValue,
    angleVerdict,
    traceChart,
    traceCaption,
    libration
  );

  root.append(
    intro,
    model,
    chart,
    markersNote,
    controls,
    elapsedText,
    clock,
    setBox,
    setNote,
    figures,
    ratios,
    synodic,
    angleBox,
    links,
    notes
  );

  const currentLongitudes = (): [number, number, number] =>
    longitudes(days, periods(), RESONANT_START);

  const drawMarkers = (): void => {
    const l = currentLongitudes();
    markers.forEach((marker, i) => {
      const angle = (l[i]! * Math.PI) / 180;
      const r = orbitKm[i]! * scale;
      marker.setAttribute('cx', String(r * Math.cos(angle)));
      marker.setAttribute('cy', String(-r * Math.sin(angle)));
    });
    const phi = laplaceAngle(l);
    angleValue.textContent = `${t('lab.o.angle')}: ${t('lab.o.angleValue', {
      v: formatDecimals(phi, 2),
    })}`;
    angleValue.dataset['phi'] = String(phi);
    elapsedText.textContent = t('lab.o.elapsed', {
      days: formatDecimals(days, 1),
    });
  };

  const drawTrace = (): void => {
    traceChart.replaceChildren();
    traceChart.setAttribute('aria-label', t('lab.o.traceAlt'));
    traceChart.append(
      svgEl('line', { x1: 0, x2: 300, y1: 45, y2: 45, class: 'lab-gridline' }),
      svgEl('rect', { x: 0, y: 0, width: 300, height: 90, class: 'lab-frame' })
    );
    if (trace.length < 2) return;
    const end = trace[trace.length - 1]!.t;
    const start = end - TRACE_DAYS;
    let path = '';
    let previous: number | null = null;
    for (const sample of trace) {
      if (sample.t < start) continue;
      const x = ((sample.t - start) / TRACE_DAYS) * 300;
      const y = 90 - (sample.phi / 360) * 90;
      // Un saut de 360° est un retour de l'angle, pas un trait à tracer.
      const jump = previous !== null && Math.abs(sample.phi - previous) > 180;
      path += `${path === '' || jump ? 'M' : 'L'}${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10} `;
      previous = sample.phi;
    }
    traceChart.append(
      svgEl('path', { d: path.trim(), class: 'lab-trace-line' })
    );
  };

  const pushTrace = (): void => {
    const phi = laplaceAngle(currentLongitudes());
    const last = trace[trace.length - 1];
    if (last && days < last.t) trace = [];
    trace.push({ t: days, phi });
    const cutoff = days - TRACE_DAYS * 1.2;
    while (trace.length > 2 && trace[0]!.t < cutoff) trace.shift();
  };

  const stop = (): void => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    days += dt * SPEEDS[speedIndex]!;
    pushTrace();
    drawMarkers();
    drawTrace();
    frame = playing ? requestAnimationFrame(tick) : 0;
  };

  const syncPlayback = (): void => {
    stop();
    playButton.textContent = t(playing ? 'lab.o.pause' : 'lab.o.play');
    playButton.setAttribute('aria-pressed', String(playing));
    if (playing) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  const writeFigures = (): void => {
    const p = periods();
    figures.replaceChildren();
    MOONS.forEach((name, i) => {
      const card = el('article', 'lab-card');
      card.dataset['body'] = name;
      const head = el('header', 'lab-card-head');
      const swatch = el('span', 'lab-swatch');
      swatch.style.background = hexColor(
        bodyAccentColor(ctx.config(name), name)
      );
      head.append(swatch, showInSceneButton(name, ctx.showBody));
      card.append(head);
      // L'accord exact ne change que la période de Ganymède : elle devient une grandeur calculée ici.
      const result: LabResult =
        set === 'exact' && i === 2
          ? { ok: true, quantity: { value: p[2], nature: 'calculated' } }
          : (periodFacts[i] as LabResult);
      card.append(
        figure({
          label: t('lab.o.period'),
          result,
          format: (v) =>
            t('lab.o.days', {
              v: formatSignificant(v, set === 'exact' && i === 2 ? 5 : 4),
            }),
        })
      );
      figures.append(card);
    });

    const r = periodRatios(p[0], p[1], p[2]);
    ratios.replaceChildren(
      el('p', 'lab-ratio', t('lab.o.ratios')),
      el(
        'p',
        undefined,
        t('lab.o.ratio21', { v: formatSignificant(r.p2OverP1, 4) })
      ),
      el(
        'p',
        undefined,
        t('lab.o.ratio32', { v: formatSignificant(r.p3OverP2, 4) })
      ),
      el('p', 'lab-note', t('lab.o.ratioNote'))
    );
    synodic.textContent = t('lab.o.synodic', {
      days: formatDecimals(synodicPeriod(p[0], p[1]), 2),
      days2: formatDecimals(synodicPeriod(p[1], p[2]), 2),
    });

    const drift = laplaceDriftDegPerDay(p);
    angleVerdict.textContent =
      Math.abs(drift) < 1e-9
        ? t('lab.o.stays')
        : t('lab.o.drifts', {
            rate: formatSignificant(drift * 365.25, 2),
          });
    angleVerdict.dataset['drift'] =
      Math.abs(drift) < 1e-9 ? 'none' : 'rounding';

    const residual = laplaceCombination(
      published[0],
      published[1],
      published[2]
    );
    const bound = laplaceUncertaintyDegPerDay(
      published[0],
      published[1],
      published[2],
      halfUnit
    );
    setNote.textContent =
      set === 'exact'
        ? t('lab.o.set.exactNote', {
            period: formatSignificant(p[2], 5),
            published: formatSignificant(published[2], 4),
          })
        : t('lab.o.set.publishedNote', {
            residual: formatSignificant(residual, 2),
            bound: formatSignificant(bound, 2),
          });
  };

  const writeText = (): void => {
    intro.textContent = t('lab.o.intro');
    model.textContent = t('lab.o.model');
    clock.textContent = t('lab.o.clock');
    markersNote.textContent = t('lab.o.markers');
    chart.setAttribute('aria-label', t('lab.o.chart'));
    stepButton.textContent = t('lab.o.step');
    resetButton.textContent = t('lab.o.reset');
    speedCaption.textContent = t('lab.o.speed', {
      v: formatSignificant(SPEEDS[speedIndex]!, 3),
    });
    speedInput.value = String(speedIndex);
    setLegend.textContent = t('lab.o.set');
    setTexts.get('exact')!.textContent = t('lab.o.set.exact');
    setTexts.get('published')!.textContent = t('lab.o.set.published');
    for (const [value, input] of setInputs) input.checked = set === value;
    libration.textContent = t('lab.o.libration');
    traceCaption.textContent = t('lab.o.trace', { days: TRACE_DAYS });
    links.replaceChildren(
      ...[PLANET, ...MOONS].map((name) => showInSceneButton(name, ctx.showBody))
    );
    notes.replaceChildren(
      assumptions(['lab.o.assume1', 'lab.o.assume2', 'lab.o.assume3'])
    );
    syncPlayback();
  };

  playButton.addEventListener('click', () => {
    playing = !playing;
    syncPlayback();
  });
  stepButton.addEventListener('click', () => {
    days += 1;
    pushTrace();
    drawMarkers();
    drawTrace();
  });
  resetButton.addEventListener('click', () => {
    days = 0;
    trace = [];
    pushTrace();
    drawMarkers();
    drawTrace();
  });
  speedInput.addEventListener('input', () => {
    speedIndex = Math.min(
      SPEEDS.length - 1,
      Math.max(0, Number(speedInput.value))
    );
    speedCaption.textContent = t('lab.o.speed', {
      v: formatSignificant(SPEEDS[speedIndex]!, 3),
    });
  });

  writeText();
  writeFigures();
  pushTrace();
  drawMarkers();
  drawTrace();

  return {
    setBodies: () => undefined,
    refresh() {
      writeText();
      writeFigures();
      drawMarkers();
      drawTrace();
    },
    dispose() {
      stop();
      playing = false;
      root.remove();
    },
  };
}

export const experiment: LabExperimentModule = { mount };
export { mount };
