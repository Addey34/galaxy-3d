/**
 * EXPÉRIENCE « GRAVITÉ » (GAL-SCIENCE-LAB-001) : l'état interactif et la présentation. Le calcul est dans
 * `core/labGravityModel` (testé), les composants dans `ui/labShared`.
 *
 * Le même objet est pesé et lâché sur plusieurs mondes. Sa MASSE est une saisie, la même partout ; son
 * POIDS, sa chute et la vitesse de libération changent avec le monde. La scène de chute montre, à la
 * cadence réelle (ou ralentie ou accélérée, dite), les objets arriver l'un après l'autre : c'est la
 * comparaison, pas un tableau.
 *
 * L'animation a sa propre horloge (`requestAnimationFrame`), arrêtée à la fermeture et sous
 * `prefers-reduced-motion`, où la chute est posée à son état final sans mouvement. Les valeurs affichées ne
 * dépendent jamais de la vitesse d'animation.
 */
import { convertAcceleration, convertMassKg } from '@/core/units';
import {
  convertFallHeightM,
  convertForceN,
  convertObjectMass,
  convertSpeedForLab,
  objectMassToKg,
} from '@/core/labUnits';
import { type LabResult } from '@/core/labFacts';
import {
  FALL_HEIGHT_RANGE_M,
  OBJECT_MASS_RANGE_KG,
  fallOf,
  gravityRow,
  weightOf,
  type FallResult,
  type GravityRow,
} from '@/core/labGravityModel';
import { t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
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
  withUnit,
  type LabContext,
  type LabExperimentModule,
  type LabInstance,
} from './labShared';

const STAGE_WIDTH = 600;
const STAGE_HEIGHT = 230;
const TOP = 26;
const GROUND = 178;
const BALL_RADIUS = 9;
/** La hauteur se règle sur un curseur logarithmique : 10^(v/100) mètres, de 1 m à 1 km. */
const HEIGHT_SLIDER = { min: 0, max: 300, step: 1 } as const;
const SPEEDS = [
  { value: 0.25, key: 'lab.g.speed.slow' },
  { value: 1, key: 'lab.g.speed.real' },
  { value: 4, key: 'lab.g.speed.fast' },
] as const;

const heightFromSlider = (v: number): number => 10 ** (v / 100);
const sliderFromHeight = (m: number): number => Math.round(Math.log10(m) * 100);

function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

function mount(
  host: HTMLElement,
  ctx: LabContext,
  initialBodies: readonly string[]
): LabInstance {
  let bodies = [...initialBodies];
  let objectKg: number = OBJECT_MASS_RANGE_KG.default;
  let heightM: number = FALL_HEIGHT_RANGE_M.default;
  let speed = 1;
  /** Secondes réelles de chute écoulées dans l'animation, ou `null` : l'objet est en haut. */
  let elapsed: number | null = null;
  let frame = 0;
  let lastTime = 0;

  const root = el('div', 'lab-gravity');

  // ── commandes ──
  const controls = el('div', 'lab-controls');
  const massLabel = el('label', 'lab-control');
  const massCaption = el('span', 'lab-control-label');
  const massInput = el('input');
  massInput.type = 'number';
  massInput.inputMode = 'decimal';
  massInput.step = 'any';
  massInput.className = 'lab-number';
  const massUnit = el('span', 'lab-unit');
  massLabel.append(massCaption, massInput, massUnit);

  const heightLabel = el('label', 'lab-control');
  const heightCaption = el('span', 'lab-control-label');
  const heightInput = el('input');
  heightInput.type = 'range';
  heightInput.min = String(HEIGHT_SLIDER.min);
  heightInput.max = String(HEIGHT_SLIDER.max);
  heightInput.step = String(HEIGHT_SLIDER.step);
  heightInput.className = 'lab-range';
  const heightOutput = el('output', 'lab-unit');
  heightLabel.append(heightCaption, heightInput, heightOutput);

  const speedLabel = el('label', 'lab-control');
  const speedCaption = el('span', 'lab-control-label');
  const speedSelect = el('select', 'lab-select');
  for (const option of SPEEDS) {
    const node = el('option');
    node.value = String(option.value);
    speedSelect.append(node);
  }
  speedLabel.append(speedCaption, speedSelect);

  const buttons = el('div', 'lab-buttons');
  const dropButton = el('button', 'lab-button lab-button--primary');
  dropButton.type = 'button';
  const resetButton = el('button', 'lab-button');
  resetButton.type = 'button';
  buttons.append(dropButton, resetButton);
  controls.append(massLabel, heightLabel, speedLabel, buttons);

  const massVsWeight = el('p', 'lab-note');

  // ── scène de chute ──
  const stage = svgEl('svg', {
    viewBox: `0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`,
    class: 'lab-stage',
    role: 'img',
  });
  const timer = el('p', 'lab-timer');
  timer.setAttribute('aria-hidden', 'true');
  const stageSummary = el('p', 'sr-only');

  const cards = el('div', 'lab-cards');
  const notes = el('div', 'lab-notes');
  root.append(controls, massVsWeight, stage, timer, stageSummary, cards, notes);
  host.append(root);

  let balls: {
    ball: SVGCircleElement;
    row: GravityRow;
    fall: FallResult | null;
  }[] = [];

  const earthGravity = (): number | null => {
    const earth = ctx.config('earth');
    if (!earth) return null;
    const g = gravityRow(earth).gravity;
    return g.ok ? g.quantity.value : null;
  };

  const rowFor = (name: string): GravityRow | null => {
    const cfg = ctx.config(name);
    return cfg ? gravityRow(cfg) : null;
  };

  const fallResult = (
    row: GravityRow,
    result: FallResult | null,
    pick: (f: FallResult) => number
  ): LabResult =>
    result
      ? { ok: true, quantity: { value: pick(result), nature: 'calculated' } }
      : { ok: false, why: { reason: 'missingInput', missing: ['gravity'] } };

  const drawStage = (): void => {
    stage.replaceChildren();
    balls = [];
    const rows = bodies
      .map((name) => ({ name, row: rowFor(name) }))
      .filter((r): r is { name: string; row: GravityRow } => r.row !== null);
    stage.setAttribute('aria-label', t('lab.g.chart'));
    const width = STAGE_WIDTH / Math.max(1, rows.length);
    rows.forEach(({ name, row }, index) => {
      const cx = width * index + width / 2;
      const color = hexColor(bodyAccentColor(ctx.config(name), name));
      stage.append(
        svgEl('line', {
          x1: cx,
          x2: cx,
          y1: TOP,
          y2: GROUND,
          class: 'lab-track',
        }),
        svgEl('line', {
          x1: cx - width * 0.32,
          x2: cx + width * 0.32,
          y1: GROUND + BALL_RADIUS,
          y2: GROUND + BALL_RADIUS,
          stroke: color,
          class: 'lab-ground',
        })
      );
      const fall = fallOf(row, heightM);
      if (fall) {
        const ball = svgEl('circle', {
          cx,
          cy: TOP,
          r: BALL_RADIUS,
          fill: color,
          class: 'lab-ball',
        });
        ball.dataset['body'] = name;
        stage.append(ball);
        balls.push({ ball, row, fall });
      } else {
        const none = svgEl('text', {
          x: cx,
          y: (TOP + GROUND) / 2,
          class: 'lab-stage-text',
          'text-anchor': 'middle',
        });
        none.textContent = '∅';
        stage.append(none);
      }
      const label = svgEl('text', {
        x: cx,
        y: GROUND + 30,
        class: 'lab-stage-label',
        'text-anchor': 'middle',
      });
      label.textContent = bodyDisplayName(name);
      stage.append(label);
      const g = svgEl('text', {
        x: cx,
        y: GROUND + 46,
        class: 'lab-stage-sub',
        'text-anchor': 'middle',
      });
      if (row.gravity.ok) {
        const q = convertAcceleration(row.gravity.quantity.value);
        g.textContent = withUnit(formatSignificant(q.value, 3), q.unit);
      } else g.textContent = t('lab.g.noFall');
      stage.append(g);
    });
    placeBalls();
  };

  const placeBalls = (): void => {
    let longest = 0;
    for (const { ball, fall } of balls) {
      if (!fall) continue;
      const fraction =
        elapsed === null ? 0 : Math.min(1, (elapsed / fall.timeS) ** 2);
      ball.setAttribute('cy', String(TOP + fraction * (GROUND - TOP)));
      longest = Math.max(longest, fall.timeS);
    }
    timer.textContent =
      elapsed === null
        ? ''
        : t('lab.g.timer', {
            time: formatDecimals(Math.min(elapsed, longest || elapsed), 2),
          });
  };

  const longestFall = (): number =>
    balls.reduce((max, b) => Math.max(max, b.fall?.timeS ?? 0), 0);

  const stop = (): void => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    elapsed = (elapsed ?? 0) + dt * speed;
    placeBalls();
    if (elapsed >= longestFall()) {
      elapsed = longestFall();
      placeBalls();
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const drop = (): void => {
    stop();
    elapsed = 0;
    if (prefersReducedMotion() || balls.length === 0) {
      elapsed = longestFall();
      placeBalls();
      return;
    }
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const reset = (): void => {
    stop();
    elapsed = null;
    placeBalls();
  };

  const summary = (): void => {
    stageSummary.textContent = bodies
      .map((name) => {
        const row = rowFor(name);
        const fall = row ? fallOf(row, heightM) : null;
        const h = convertFallHeightM(heightM);
        return fall
          ? t('lab.g.fallSummary', {
              name: bodyDisplayName(name),
              time: t('lab.g.timer', { time: formatDecimals(fall.timeS, 2) }),
              height: withUnit(formatSignificant(h.value, 3), h.unit),
            })
          : `${bodyDisplayName(name)}: ${t('lab.g.noFall')}`;
      })
      .join('. ');
  };

  const drawCards = (): void => {
    cards.replaceChildren();
    const rows = bodies
      .map((name) => ({ name, row: rowFor(name) }))
      .filter((r): r is { name: string; row: GravityRow } => r.row !== null);
    const weights = rows.map(({ row }) => {
      const w = weightOf(row, objectKg);
      return w.ok ? w.quantity.value : 0;
    });
    const maxWeight = Math.max(...weights, 0);
    const reference = earthGravity();
    rows.forEach(({ name, row }, index) => {
      const card = el('article', 'lab-card');
      card.dataset['body'] = name;
      const head = el('header', 'lab-card-head');
      const swatch = el('span', 'lab-swatch');
      swatch.style.background = hexColor(
        bodyAccentColor(ctx.config(name), name)
      );
      head.append(swatch, showInSceneButton(name, ctx.showBody));
      card.append(head);

      card.append(
        figure({
          label: t('lab.g.mass'),
          result: row.mass,
          format: (kg) => {
            const q = convertMassKg(kg);
            return withUnit(formatSignificant(q.value, 3), q.unit);
          },
        })
      );
      card.append(
        figure({
          label: t(row.oneBarReference ? 'lab.g.gravity1Bar' : 'lab.g.gravity'),
          result: row.gravity,
          format: (g) => {
            const q = convertAcceleration(g);
            return withUnit(formatSignificant(q.value, 3), q.unit);
          },
        })
      );

      const weight = weightOf(row, objectKg);
      const ratio =
        weight.ok && reference
          ? formatSignificant(weight.quantity.value / (objectKg * reference), 3)
          : null;
      card.append(
        figure({
          label: t('lab.g.weight'),
          result: weight,
          format: (n) => {
            const q = convertForceN(n);
            return withUnit(formatSignificant(q.value, 3), q.unit);
          },
          ...(ratio ? { note: t('lab.g.weightRatio', { ratio }) } : {}),
        })
      );
      if (weight.ok && maxWeight > 0) {
        const meter = el('div', 'lab-meter');
        meter.setAttribute('aria-hidden', 'true');
        const fill = el('i');
        fill.style.width = `${Math.max(2, (weights[index]! / maxWeight) * 100)}%`;
        meter.append(fill);
        card.append(meter);
      }

      card.append(
        figure({
          label: t('lab.g.escape'),
          result: row.escapeSpeedMs,
          format: (ms) => {
            const q = convertSpeedForLab(ms);
            return withUnit(formatSignificant(q.value, 3), q.unit);
          },
        })
      );

      const fall = fallOf(row, heightM);
      card.append(
        figure({
          label: t('lab.g.fall'),
          result: fallResult(row, fall, (f) => f.timeS),
          format: (s) => withUnit(formatDecimals(s, 2), 's'),
        }),
        figure({
          label: t('lab.g.impact'),
          result: fallResult(row, fall, (f) => f.impactSpeedMs),
          format: (ms) => {
            const q = convertSpeedForLab(ms);
            return withUnit(formatSignificant(q.value, 3), q.unit);
          },
        })
      );
      if (fall && !fall.withinValidity)
        card.append(
          el(
            'p',
            'lab-warning',
            t('lab.g.outOfValidity', {
              pct: Number.isFinite(fall.gravityChange)
                ? `${formatSignificant(fall.gravityChange * 100, 2)} %`
                : '?',
            })
          )
        );
      if (row.oneBarReference)
        card.append(el('p', 'lab-note', t('lab.g.oneBarNote')));
      cards.append(card);
    });
  };

  const writeControls = (): void => {
    massCaption.textContent = t('lab.g.objectMass');
    heightCaption.textContent = t('lab.g.height');
    speedCaption.textContent = t('lab.g.speed');
    dropButton.textContent = t('lab.g.drop');
    resetButton.textContent = t('lab.g.reset');
    massVsWeight.textContent = t('lab.g.massVsWeight');
    const m = convertObjectMass(objectKg);
    massInput.value = formatInputNumber(m.value);
    massUnit.textContent = m.unit;
    const h = convertFallHeightM(heightM);
    heightInput.value = String(sliderFromHeight(heightM));
    heightOutput.textContent = withUnit(formatSignificant(h.value, 3), h.unit);
    SPEEDS.forEach((option, index) => {
      const node = speedSelect.options[index];
      if (node) node.textContent = t(option.key);
    });
    speedSelect.value = String(speed);
    notes.replaceChildren(
      assumptions([
        'lab.g.assume1',
        'lab.g.assume2',
        'lab.g.assume3',
        'lab.g.assume4',
      ])
    );
    // Les attributs de saisie suivent l'unité affichée.
    massInput.min = formatInputNumber(
      convertObjectMass(OBJECT_MASS_RANGE_KG.min).value
    );
    massInput.max = formatInputNumber(
      convertObjectMass(OBJECT_MASS_RANGE_KG.max).value
    );
    massInput.setAttribute(
      'aria-label',
      `${t('lab.g.objectMass')} (${m.unit})`
    );
  };

  const redraw = (): void => {
    drawStage();
    drawCards();
    summary();
  };

  massInput.addEventListener('input', () => {
    const typed = Number(massInput.value.replace(',', '.'));
    if (!Number.isFinite(typed) || typed <= 0) return;
    const kg = Math.min(
      OBJECT_MASS_RANGE_KG.max,
      Math.max(OBJECT_MASS_RANGE_KG.min, objectMassToKg(typed))
    );
    objectKg = kg;
    drawCards();
  });
  massInput.addEventListener('change', () => {
    const m = convertObjectMass(objectKg);
    massInput.value = formatInputNumber(m.value);
  });
  heightInput.addEventListener('input', () => {
    const raw = heightFromSlider(Number(heightInput.value));
    heightM = Math.min(
      FALL_HEIGHT_RANGE_M.max,
      Math.max(FALL_HEIGHT_RANGE_M.min, raw)
    );
    const h = convertFallHeightM(heightM);
    heightOutput.textContent = withUnit(formatSignificant(h.value, 3), h.unit);
    stop();
    elapsed = null;
    redraw();
  });
  speedSelect.addEventListener('change', () => {
    speed = Number(speedSelect.value) || 1;
  });
  dropButton.addEventListener('click', drop);
  resetButton.addEventListener('click', reset);

  writeControls();
  redraw();

  return {
    setBodies(names) {
      bodies = [...names];
      stop();
      elapsed = null;
      redraw();
    },
    refresh() {
      writeControls();
      redraw();
    },
    dispose() {
      stop();
      root.remove();
    },
  };
}

/** La valeur d'un champ numérique : l'attribut `value` d'un `<input type=number>` veut un point décimal. */
function formatInputNumber(value: number): string {
  return String(Number(value.toPrecision(4)));
}

export const experiment: LabExperimentModule = { mount };
export { mount };
