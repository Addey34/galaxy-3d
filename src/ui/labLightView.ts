/**
 * EXPÉRIENCE « LUMIÈRE ET ÉCLIPSES » (GAL-SCIENCE-LAB-002) : l'état interactif et la présentation. Le calcul est dans
 * `core/labLightModel` (testé), la géométrie de deux disques dans `core/discGeometry` (extraite de `core/eclipse.ts`),
 * les composants dans `ui/labShared`.
 *
 * Deux angles libres (l'élongation de la Lune et sa distance au nœud) et deux distances décrivent l'état ; quatre vues
 * le montrent EN MÊME TEMPS : la géométrie vue d'en haut, la même vue par la tranche de l'écliptique (où l'inclinaison
 * de l'orbite se lit), le disque lunaire tel qu'on le voit (la phase), et le ciel autour du Soleil ou l'ombre de la
 * Terre (l'éclipse). Ce n'est PAS une éphéméride : l'expérience ne prédit aucune éclipse datée et le dit en tête.
 *
 * Aucune horloge, aucune animation : l'état ne change que sous la main de la personne (rien à arrêter, et
 * `prefers-reduced-motion` n'a rien à retirer). Le laboratoire ne touche ni à la date ni à la caméra de la scène.
 */
import { labFact, type LabResult } from '@/core/labFacts';
import {
  EARTH_APHELION_KM,
  EARTH_PERIHELION_KM,
  LIGHT_PRESETS,
  MOON_INCLINATION_DEG,
  MOON_MEAN_APOGEE_KM,
  MOON_MEAN_PERIGEE_KM,
  angularDiameterDeg,
  earthShadow,
  eclipseLimits,
  eclipseShare,
  geometry,
  lunarEclipse,
  lunationsPerYear,
  nodeElongationDeg,
  nodeWindowDeg,
  orbitLatitudeAtDeg,
  solarEclipse,
  synodicMonthDays,
  type Geometry,
  type LightBodies,
  type LightState,
  type LunarEclipse,
  type SolarEclipse,
} from '@/core/labLightModel';
import { AU_KM } from '@/core/labScaleModel';
import { convertLabDistanceKm } from '@/core/labUnits';
import { t } from '@/i18n';
import { getAnnouncer } from './announcer';
import {
  assumptions,
  createSlider,
  el,
  figure,
  formatDecimals,
  formatDistanceValue,
  quantityResult,
  showInSceneButton,
  svgEl,
  unavailableText,
  withUnit,
  type LabContext,
  type LabExperimentModule,
  type LabInstance,
} from './labShared';

const RAD = Math.PI / 180;
const ORBIT_R = 62;
const FINE_RANGE = 3;

type PresetId = keyof typeof LIGHT_PRESETS;
const PRESET_ORDER: readonly PresetId[] = [
  'solarAtNode',
  'solarOffNode',
  'lunarAtNode',
  'lunarOffNode',
  'firstQuarter',
];

/** Ramène un angle dans ]−180, 180]. */
const wrap180 = (deg: number): number =>
  ((((deg + 180) % 360) + 360) % 360) - 180;
const wrap360 = (deg: number): number => ((deg % 360) + 360) % 360;

/**
 * Le chemin du disque lunaire éclairé, rayon `r`, centré en (0, 0). `k` est la fraction éclairée ; la Lune croissante est
 * éclairée à droite (hémisphère nord), la décroissante à gauche. Le bord éclairé est un demi-cercle ; le terminateur, une
 * demi-ellipse de demi-axe r·|2k − 1|, du côté éclairé pour un croissant et de l'autre pour un gibbeux.
 */
export function litPath(k: number, waxing: boolean, r: number): string {
  if (k <= 0.0005) return '';
  if (k >= 0.9995)
    return `M 0 ${-r} A ${r} ${r} 0 1 1 0 ${r} A ${r} ${r} 0 1 1 0 ${-r} Z`;
  const rx = Math.abs(2 * k - 1) * r;
  const limbSweep = waxing ? 1 : 0;
  const crescent = k < 0.5;
  const termSweep = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0;
  return `M 0 ${-r} A ${r} ${r} 0 0 ${limbSweep} 0 ${r} A ${rx} ${r} 0 0 ${termSweep} 0 ${-r} Z`;
}

function mount(host: HTMLElement, ctx: LabContext): LabInstance {
  const root = el('div', 'lab-light');
  host.append(root);

  const sun = ctx.config('sun');
  const earth = ctx.config('earth');
  const moon = ctx.config('moon');
  const absent: LabResult = { ok: false, why: { reason: 'absent' } };
  const f = {
    sunR: sun ? labFact(sun, 'radiusKm') : absent,
    earthR: earth ? labFact(earth, 'radiusKm') : absent,
    moonR: moon ? labFact(moon, 'radiusKm') : absent,
    moonD: moon ? labFact(moon, 'distanceAU') : absent,
    earthD: earth ? labFact(earth, 'distanceAU') : absent,
    moonP: moon ? labFact(moon, 'orbitPeriodDays') : absent,
    earthP: earth ? labFact(earth, 'orbitPeriodDays') : absent,
  };
  const missing = Object.values(f).find((r) => !r.ok);
  if (missing && !missing.ok) {
    root.append(el('p', 'lab-warning', unavailableText(missing.why)));
    return {
      setBodies: () => undefined,
      refresh: () => undefined,
      dispose: () => root.remove(),
    };
  }
  const value = (r: LabResult): number => (r.ok ? r.quantity.value : 0);
  const bodies: LightBodies = {
    sunRadiusKm: value(f.sunR),
    earthRadiusKm: value(f.earthR),
    moonRadiusKm: value(f.moonR),
  };
  const moonMeanKm = value(f.moonD) * AU_KM;
  const earthMeanKm = value(f.earthD) * AU_KM;
  const synodic = synodicMonthDays(value(f.moonP), value(f.earthP));

  // ── l'état : l'élongation (grossière et fine), la distance au nœud, les deux distances ──
  const state = {
    coarse: LIGHT_PRESETS.solarAtNode.elongationDeg as number,
    fine: 0,
    node: LIGHT_PRESETS.solarAtNode.argumentOfLatitudeDeg as number,
    moonKm: moonMeanKm,
    sunKm: earthMeanKm,
  };
  const lightState = (): LightState => ({
    elongationDeg: wrap360(state.coarse + state.fine),
    argumentOfLatitudeDeg: state.node,
    moonDistanceKm: state.moonKm,
    sunDistanceKm: state.sunKm,
    inclinationDeg: MOON_INCLINATION_DEG,
  });

  const intro = el('p', 'lab-note');
  const model = el('p', 'lab-note lab-note--model');

  // ── les quatre vues ──
  const views = el('div', 'lab-light-views');
  const makeFigure = (
    label: string
  ): { fig: HTMLElement; svg: SVGSVGElement; cap: HTMLElement } => {
    const fig = el('figure', 'lab-light-view');
    const svg = svgEl('svg', { class: 'lab-stage lab-light-svg', role: 'img' });
    const cap = el('figcaption', 'lab-note');
    fig.append(svg, cap);
    svg.dataset['view'] = label;
    return { fig, svg, cap };
  };
  const top = makeFigure('top');
  const side = makeFigure('side');
  const phase = makeFigure('phase');
  const sky = makeFigure('sky');
  top.svg.setAttribute('viewBox', '-100 -100 200 200');
  side.svg.setAttribute('viewBox', '-100 -42 200 84');
  phase.svg.setAttribute('viewBox', '-50 -50 100 100');
  sky.svg.setAttribute('viewBox', '0 0 240 140');
  views.append(top.fig, side.fig, phase.fig, sky.fig);

  // ── commandes ──
  const presetBox = el('fieldset', 'lab-radio lab-presets');
  const presetLegend = el('legend');
  presetBox.append(presetLegend);
  const presetButtons = new Map<PresetId, HTMLButtonElement>();
  for (const id of PRESET_ORDER) {
    const button = el('button', 'lab-button');
    button.type = 'button';
    button.dataset['preset'] = id;
    button.addEventListener('click', () => {
      state.coarse = LIGHT_PRESETS[id].elongationDeg;
      state.fine = 0;
      state.node = LIGHT_PRESETS[id].argumentOfLatitudeDeg;
      phaseSlider.set(state.coarse);
      fineSlider.set(0);
      nodeSlider.set(state.node);
      render();
      announce();
    });
    presetBox.append(button);
    presetButtons.set(id, button);
  }
  const makeSlider = (
    control: string,
    min: number,
    max: number,
    step: number,
    initial: number,
    apply: (v: number) => void
  ): ReturnType<typeof createSlider> => {
    const slider = createSlider({
      min,
      max,
      step,
      value: initial,
      onInput: (v) => {
        apply(v);
        render();
      },
      onChange: () => announce(),
    });
    slider.input.dataset['control'] = control;
    return slider;
  };
  const phaseSlider = makeSlider('elongation', 0, 360, 1, state.coarse, (v) => {
    state.coarse = v;
  });
  const fineSlider = makeSlider(
    'fine',
    -FINE_RANGE,
    FINE_RANGE,
    0.01,
    0,
    (v) => {
      state.fine = v;
    }
  );
  const nodeSlider = makeSlider('node', 0, 360, 0.5, state.node, (v) => {
    state.node = v;
  });
  const moonSlider = makeSlider(
    'moonDistance',
    MOON_MEAN_PERIGEE_KM,
    MOON_MEAN_APOGEE_KM,
    100,
    state.moonKm,
    (v) => {
      state.moonKm = v;
    }
  );
  const sunSlider = makeSlider(
    'sunDistance',
    EARTH_PERIHELION_KM,
    EARTH_APHELION_KM,
    10_000,
    state.sunKm,
    (v) => {
      state.sunKm = v;
    }
  );
  const controls = el('div', 'lab-controls');
  controls.append(
    phaseSlider.root,
    fineSlider.root,
    nodeSlider.root,
    moonSlider.root,
    sunSlider.root
  );
  const controlsNote = el('p', 'lab-note');

  // ── résultats ──
  const results = el('div', 'lab-cards');
  const rarity = el('div', 'lab-rarity');
  const nodeBar = svgEl('svg', {
    viewBox: '0 0 360 78',
    class: 'lab-stage lab-nodebar',
    role: 'img',
  });
  const rarityText = el('div', 'lab-rarity-text');
  rarity.append(nodeBar, rarityText);
  const links = el('div', 'lab-links');
  const notes = el('div', 'lab-notes');
  root.append(
    intro,
    model,
    presetBox,
    controls,
    controlsNote,
    views,
    results,
    rarity,
    links,
    notes
  );

  const kindText = (key: string): string => t(`lab.l.kind.${key}` as never);
  const phaseText = (name: string): string => t(`lab.l.phase.${name}` as never);
  const deg = (v: number, digits = 2): string =>
    t('lab.o.angleValue', { v: formatDecimals(v, digits) });
  const distText = (km: number): string => {
    const q = convertLabDistanceKm(km);
    return withUnit(formatDistanceValue(q.value), q.unit);
  };

  function drawTop(l: LightState): void {
    top.svg.replaceChildren();
    top.svg.setAttribute('aria-label', t('lab.l.topAlt'));
    const e = l.elongationDeg * RAD;
    // Le Soleil est à gauche, très loin : ses rayons arrivent parallèles. La Lune tourne dans le sens direct.
    const mx = -ORBIT_R * Math.cos(e);
    const my = -ORBIT_R * Math.sin(e);
    const body = (cx: number, cy: number, r: number, cls: string): void => {
      top.svg.append(svgEl('circle', { cx, cy, r, class: `${cls} lab-dark` }));
      // La moitié éclairée est celle qui regarde le Soleil : le demi-disque de gauche.
      top.svg.append(
        svgEl('path', {
          d: `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} Z`,
          class: `${cls} lab-lit`,
        })
      );
    };
    for (let i = -3; i <= 3; i++)
      top.svg.append(
        svgEl('line', {
          x1: -98,
          x2: -78,
          y1: i * 24,
          y2: i * 24,
          class: 'lab-ray',
        })
      );
    top.svg.append(
      svgEl('circle', { cx: 0, cy: 0, r: ORBIT_R, class: 'lab-orbit-ring' }),
      svgEl('line', {
        x1: 0,
        y1: 0,
        x2: -ORBIT_R - 8,
        y2: 0,
        class: 'lab-gridline',
      }),
      svgEl('line', { x1: 0, y1: 0, x2: mx, y2: my, class: 'lab-gridline' })
    );
    body(0, 0, 9, 'lab-earth');
    body(mx, my, 4.5, 'lab-moon-disc');
    const text = (x: number, y: number, label: string): void => {
      const node = svgEl('text', { x, y, class: 'lab-svg-text' });
      node.textContent = label;
      top.svg.append(node);
    };
    text(-98, -90, t('lab.l.sun'));
    text(12, 4, t('lab.l.earth'));
    text(mx + 8, my - 6, t('lab.l.moon'));
    text(-52, my > 0 ? 22 : -14, deg(l.elongationDeg, 0));
    top.cap.textContent = t('lab.l.topCap');
  }

  function drawSide(l: LightState, g: Geometry): void {
    side.svg.replaceChildren();
    side.svg.setAttribute('aria-label', t('lab.l.sideAlt'));
    const node = nodeElongationDeg(
      l.elongationDeg,
      l.argumentOfLatitudeDeg,
      l.inclinationDeg
    );
    let path = '';
    for (let a = 0; a <= 360; a += 4) {
      const beta = orbitLatitudeAtDeg(a, node, l.inclinationDeg) * RAD;
      const x = -ORBIT_R * Math.cos(beta) * Math.cos(a * RAD);
      const y = -ORBIT_R * Math.sin(beta);
      path += `${a === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)} `;
    }
    side.svg.append(
      svgEl('line', { x1: -98, x2: 98, y1: 0, y2: 0, class: 'lab-ground' }),
      svgEl('path', { d: path.trim(), class: 'lab-orbit-ring' })
    );
    const label = (x: number, y: number, text: string): void => {
      const node2 = svgEl('text', { x, y, class: 'lab-svg-text' });
      node2.textContent = text;
      side.svg.append(node2);
    };
    label(48, 11, t('lab.l.ecliptic'));
    label(-98, -30, t('lab.l.sunSide'));
    for (const offset of [0, 180]) {
      const x = -ORBIT_R * Math.cos((node + offset) * RAD);
      side.svg.append(
        svgEl('rect', {
          x: x - 2.5,
          y: -2.5,
          width: 5,
          height: 5,
          class: 'lab-node-mark',
          transform: `rotate(45 ${x} 0)`,
        })
      );
    }
    const beta = g.latitudeDeg * RAD;
    const mx = -ORBIT_R * Math.cos(beta) * Math.cos(l.elongationDeg * RAD);
    const my = -ORBIT_R * Math.sin(beta);
    side.svg.append(
      svgEl('circle', { cx: 0, cy: 0, r: 7, class: 'lab-earth lab-lit' }),
      svgEl('circle', { cx: mx, cy: my, r: 4, class: 'lab-moon-disc lab-lit' })
    );
    side.cap.textContent = t('lab.l.sideCap');
  }

  function drawPhase(l: LightState, g: Geometry): void {
    phase.svg.replaceChildren();
    const name = phaseText(g.phase);
    phase.svg.setAttribute(
      'aria-label',
      t('lab.l.phaseAlt', {
        phase: name,
        v: formatDecimals(g.illuminated * 100, 0),
      })
    );
    const e = wrap360(l.elongationDeg);
    phase.svg.append(
      svgEl('circle', { cx: 0, cy: 0, r: 40, class: 'lab-phase-dark' })
    );
    const d = litPath(g.illuminated, e > 0 && e < 180, 40);
    if (d) phase.svg.append(svgEl('path', { d, class: 'lab-phase-lit' }));
    phase.cap.textContent = t('lab.l.phaseCap', {
      phase: name,
      v: formatDecimals(g.illuminated * 100, 1),
    });
  }

  function drawSky(
    l: LightState,
    g: Geometry,
    solar: SolarEclipse,
    lunar: LunarEclipse,
    shadow: ReturnType<typeof earthShadow>
  ): void {
    sky.svg.replaceChildren();
    const cx = 120;
    const cy = 70;
    const e = wrap180(l.elongationDeg);
    if (Math.abs(e) <= 90) {
      sky.svg.setAttribute('aria-label', t('lab.l.skySunAlt'));
      const scale = 36 / g.sunRadiusDeg;
      // L'est est à gauche, le nord en haut : une élongation positive met la Lune à l'est du Soleil.
      const dx = -e * scale;
      const dy = -g.latitudeDeg * scale;
      const mr = g.moonRadiusDeg * scale;
      sky.svg.append(svgEl('circle', { cx, cy, r: 36, class: 'lab-sun-disc' }));
      const far = Math.hypot(dx, dy) > 120 + mr;
      if (far) {
        const ang = Math.atan2(dy, dx);
        const px = cx + Math.cos(ang) * 108;
        const py = cy + Math.sin(ang) * 58;
        const wing = (a: number): string =>
          `M ${px} ${py} l ${-7 * Math.cos(a)} ${-7 * Math.sin(a)}`;
        sky.svg.append(
          svgEl('path', {
            d: `${wing(ang - 0.5)} ${wing(ang + 0.5)}`,
            class: 'lab-arrow',
          })
        );
      } else
        sky.svg.append(
          svgEl('circle', {
            cx: cx + dx,
            cy: cy + dy,
            r: mr,
            class: 'lab-moon-sky',
          })
        );
      // Le contour du Soleil passe PAR-DESSUS la Lune : une éclipse totale cache le disque, le contour le montre encore.
      sky.svg.append(
        svgEl('circle', { cx, cy, r: 36, class: 'lab-sun-outline' })
      );
      sky.cap.textContent = far
        ? t('lab.l.skyFar', { v: formatDecimals(g.separationDeg, 1) })
        : t('lab.l.skySunCap', {
            kind: kindText(`solar.${solar.kind}`),
            v: formatDecimals(solar.obscuration * 100, 1),
          });
      return;
    }
    sky.svg.setAttribute('aria-label', t('lab.l.skyShadowAlt'));
    const scale = 62 / shadow.penumbraRadiusDeg;
    const axisE = wrap180(l.elongationDeg - 180);
    const mx = cx - axisE * scale;
    const my = cy - g.latitudeDeg * scale;
    sky.svg.append(
      svgEl('circle', {
        cx: mx,
        cy: my,
        r: g.moonRadiusDeg * scale,
        class: 'lab-moon-sky lab-moon-sky--lit',
      }),
      svgEl('circle', {
        cx,
        cy,
        r: shadow.penumbraRadiusDeg * scale,
        class: 'lab-penumbra',
      }),
      svgEl('circle', {
        cx,
        cy,
        r: shadow.umbraRadiusDeg * scale,
        class: 'lab-umbra',
      })
    );
    const text = (y: number, label: string): void => {
      const node = svgEl('text', {
        x: cx,
        y,
        class: 'lab-svg-text lab-svg-text--mid',
      });
      node.textContent = label;
      sky.svg.append(node);
    };
    text(cy + 3, t('lab.l.umbra'));
    text(cy - shadow.penumbraRadiusDeg * scale - 3, t('lab.l.penumbra'));
    sky.cap.textContent = t('lab.l.skyShadowCap', {
      kind: kindText(`lunar.${lunar.kind}`),
      v: formatDecimals(lunar.umbralCoverage * 100, 1),
    });
  }

  function drawNodeBar(l: LightState): void {
    nodeBar.replaceChildren();
    nodeBar.setAttribute('aria-label', t('lab.l.nodeBarAlt'));
    const limits = eclipseLimits(l, bodies);
    const rows: { key: string; limit: number }[] = [
      { key: 'solarEarth', limit: limits.solarEarthDeg },
      { key: 'lunar', limit: limits.lunarPartialDeg },
      { key: 'solarGeo', limit: limits.solarGeocentricDeg },
    ];
    rows.forEach((row, i) => {
      const y = 4 + i * 21;
      const w = nodeWindowDeg(row.limit, l.inclinationDeg);
      const label = svgEl('text', { x: 2, y: y + 8, class: 'lab-svg-text' });
      label.textContent = t(`lab.l.rare.row.${row.key}` as never);
      nodeBar.append(label);
      nodeBar.append(
        svgEl('rect', {
          x: 0,
          y: y + 11,
          width: 360,
          height: 6,
          class: 'lab-band-track',
        })
      );
      for (const centre of [0, 180, 360]) {
        const from = Math.max(0, centre - w);
        const to = Math.min(360, centre + w);
        nodeBar.append(
          svgEl('rect', {
            x: from,
            y: y + 11,
            width: to - from,
            height: 6,
            class: `lab-band lab-band--${row.key}`,
          })
        );
      }
    });
    const x = wrap360(l.argumentOfLatitudeDeg);
    nodeBar.append(
      svgEl('line', { x1: x, x2: x, y1: 0, y2: 68, class: 'lab-marker' }),
      svgEl('path', {
        d: `M ${x - 4} 68 L ${x + 4} 68 L ${x} 61 Z`,
        class: 'lab-marker-head',
      })
    );
    for (const [text, at, cls] of [
      ['0°', 2, ''],
      ['180°', 180, ' lab-svg-text--mid'],
      ['360°', 358, ' lab-svg-text--end'],
    ] as const) {
      const tick = svgEl('text', { x: at, y: 77, class: `lab-svg-text${cls}` });
      tick.textContent = text;
      nodeBar.append(tick);
    }
  }

  function writeResults(
    l: LightState,
    g: Geometry,
    solar: SolarEclipse,
    lunar: LunarEclipse
  ): void {
    results.replaceChildren();
    const card = (title: string, ...children: HTMLElement[]): void => {
      const article = el('article', 'lab-card');
      article.append(el('h3', 'lab-heading', title), ...children);
      results.append(article);
    };
    const pct = (v: number): string =>
      t('lab.l.pct', { v: formatDecimals(v * 100, 1) });
    card(
      t('lab.l.h.phase'),
      figure({
        label: t('lab.l.f.illuminated'),
        result: quantityResult(g.illuminated),
        format: pct,
        note: t('lab.l.f.illuminatedNote'),
      }),
      figure({
        label: t('lab.l.f.phaseName'),
        result: quantityResult(g.illuminated),
        format: () => phaseText(g.phase),
      }),
      figure({
        label: t('lab.l.f.phaseAngle'),
        result: quantityResult(g.phaseAngleDeg),
        format: (v) => deg(v, 2),
        note: t('lab.l.f.phaseAngleNote'),
      })
    );
    card(
      t('lab.l.h.geometry'),
      figure({
        label: t('lab.l.f.separation'),
        result: quantityResult(g.separationDeg),
        format: (v) => deg(v, 2),
        note: t('lab.l.f.separationNote'),
      }),
      figure({
        label: t('lab.l.f.latitude'),
        result: quantityResult(g.latitudeDeg),
        format: (v) => deg(v, 2),
        note: t('lab.l.f.latitudeNote', {
          i: formatDecimals(MOON_INCLINATION_DEG, 3),
        }),
      }),
      figure({
        label: t('lab.l.f.sunDiameter'),
        result: quantityResult(
          angularDiameterDeg(bodies.sunRadiusKm, l.sunDistanceKm)
        ),
        format: (v) => deg(v, 3),
      }),
      figure({
        label: t('lab.l.f.moonDiameter'),
        result: quantityResult(
          angularDiameterDeg(bodies.moonRadiusKm, l.moonDistanceKm)
        ),
        format: (v) => deg(v, 3),
        note: t('lab.l.f.sizeRatio', { v: formatDecimals(solar.sizeRatio, 3) }),
      })
    );
    card(
      t('lab.l.h.solar'),
      figure({
        label: t('lab.l.f.solarKind'),
        result: quantityResult(solar.obscuration),
        format: () => kindText(`solar.${solar.kind}`),
      }),
      figure({
        label: t('lab.l.f.obscuration'),
        result: quantityResult(solar.obscuration),
        format: pct,
        note: t('lab.l.f.obscurationNote'),
      }),
      figure({
        label: t('lab.l.f.magnitude'),
        result: quantityResult(solar.magnitude),
        format: (v) => formatDecimals(v, 3),
        note: t('lab.l.f.magnitudeNote'),
      })
    );
    card(
      t('lab.l.h.lunar'),
      figure({
        label: t('lab.l.f.lunarKind'),
        result: quantityResult(lunar.umbralCoverage),
        format: () => kindText(`lunar.${lunar.kind}`),
      }),
      figure({
        label: t('lab.l.f.axis'),
        result: quantityResult(lunar.axisSeparationDeg),
        format: (v) => deg(v, 2),
        note: t('lab.l.f.axisNote'),
      }),
      figure({
        label: t('lab.l.f.umbralCoverage'),
        result: quantityResult(lunar.umbralCoverage),
        format: pct,
      }),
      figure({
        label: t('lab.l.f.umbralMagnitude'),
        result: quantityResult(lunar.umbralMagnitude),
        // Loin de l'ombre la magnitude est très négative et ne dit rien : on la borne à « < −1 ».
        format: (v) => (v < -1 ? '< −1' : formatDecimals(v, 3)),
        note: t('lab.l.f.umbralMagnitudeNote'),
      })
    );
    // Les entrées du catalogue, avec leur nature et leur source : jamais recopiées d'ici.
    card(
      t('lab.l.h.catalogue'),
      figure({
        label: t('lab.l.f.sunRadius'),
        result: f.sunR,
        format: (v) => distText(v),
      }),
      figure({
        label: t('lab.l.f.earthRadius'),
        result: f.earthR,
        format: (v) => distText(v),
      }),
      figure({
        label: t('lab.l.f.moonRadius'),
        result: f.moonR,
        format: (v) => distText(v),
      }),
      figure({
        label: t('lab.l.f.moonMean'),
        result: f.moonD,
        format: (v) => distText(v * AU_KM),
      })
    );
    card(
      t('lab.l.h.reference'),
      figure({
        label: t('lab.l.f.inclination'),
        result: quantityResult(MOON_INCLINATION_DEG, 'reference'),
        format: (v) => deg(v, 3),
        note: t('lab.l.f.referenceNote'),
      }),
      figure({
        label: t('lab.l.f.moonRange'),
        result: quantityResult(MOON_MEAN_PERIGEE_KM, 'reference'),
        format: () =>
          t('lab.l.f.rangeValue', {
            p: distText(MOON_MEAN_PERIGEE_KM),
            a: distText(MOON_MEAN_APOGEE_KM),
          }),
        note: t('lab.l.f.referenceNote'),
      }),
      figure({
        label: t('lab.l.f.sunRange'),
        result: quantityResult(EARTH_PERIHELION_KM, 'reference'),
        format: () =>
          t('lab.l.f.rangeValue', {
            p: distText(EARTH_PERIHELION_KM),
            a: distText(EARTH_APHELION_KM),
          }),
        note: t('lab.l.f.referenceNote'),
      })
    );
  }

  function writeRarity(l: LightState): void {
    const limits = eclipseLimits(l, bodies);
    const perYear = lunationsPerYear(value(f.earthP), synodic);
    const line = (key: string, limit: number): HTMLElement => {
      const share = eclipseShare(limit, l.inclinationDeg);
      return el(
        'p',
        'lab-rarity-line',
        t('lab.l.rare.line', {
          label: t(`lab.l.rare.row.${key}` as never),
          limit: formatDecimals(limit, 2),
          window: formatDecimals(nodeWindowDeg(limit, l.inclinationDeg), 1),
          share: formatDecimals(share * 100, 1),
          year: formatDecimals(share * perYear, 1),
        })
      );
    };
    rarityText.replaceChildren(
      el('h3', 'lab-heading', t('lab.l.h.rarity')),
      el('p', 'lab-note', t('lab.l.rare.intro')),
      line('solarGeo', limits.solarGeocentricDeg),
      line('solarEarth', limits.solarEarthDeg),
      line('lunar', limits.lunarPartialDeg),
      el(
        'p',
        'lab-note',
        t('lab.l.rare.flat', {
          synodic: formatDecimals(synodic, 2),
          n: formatDecimals(perYear, 2),
        })
      ),
      el('p', 'lab-note', t('lab.l.rare.model'))
    );
  }

  const sliderTexts = (): void => {
    phaseSlider.setText(
      t('lab.l.ctl.phase', { v: formatDecimals(wrap360(state.coarse), 0) }),
      deg(state.coarse, 0)
    );
    fineSlider.setText(
      t('lab.l.ctl.fine', { v: formatDecimals(state.fine, 2) }),
      deg(state.fine, 2)
    );
    nodeSlider.setText(
      t('lab.l.ctl.node', { v: formatDecimals(state.node, 1) }),
      deg(state.node, 1)
    );
    moonSlider.setText(
      t('lab.l.ctl.moonDistance', { v: distText(state.moonKm) }),
      distText(state.moonKm)
    );
    sunSlider.setText(
      t('lab.l.ctl.sunDistance', { v: distText(state.sunKm) }),
      distText(state.sunKm)
    );
  };

  let summary = '';
  const render = (): void => {
    const l = lightState();
    const g = geometry(l, bodies);
    const solar = solarEclipse(g);
    const shadow = earthShadow(l, bodies);
    const lunar = lunarEclipse(g, shadow);
    root.dataset['solar'] = solar.kind;
    root.dataset['lunar'] = lunar.kind;
    root.dataset['phase'] = g.phase;
    root.dataset['illuminated'] = g.illuminated.toFixed(4);
    root.dataset['obscuration'] = solar.obscuration.toFixed(4);
    root.dataset['separation'] = g.separationDeg.toFixed(4);
    summary = t('lab.l.announce', {
      phase: phaseText(g.phase),
      solar: kindText(`solar.${solar.kind}`),
      lunar: kindText(`lunar.${lunar.kind}`),
    });
    drawTop(l);
    drawSide(l, g);
    drawPhase(l, g);
    drawSky(l, g, solar, lunar, shadow);
    drawNodeBar(l);
    writeResults(l, g, solar, lunar);
    writeRarity(l);
    sliderTexts();
  };

  const announce = (): void => {
    if (summary) getAnnouncer().announce(summary, 'lab-light');
  };

  const writeText = (): void => {
    intro.textContent = t('lab.l.intro');
    model.textContent = t('lab.l.model');
    presetLegend.textContent = t('lab.l.presets');
    for (const [id, button] of presetButtons)
      button.textContent = t(`lab.l.preset.${id}` as never);
    controlsNote.textContent = t('lab.l.controlsNote');
    links.replaceChildren(
      ...['sun', 'earth', 'moon'].map((name) =>
        showInSceneButton(name, ctx.showBody)
      )
    );
    notes.replaceChildren(
      assumptions([
        'lab.l.assume1',
        'lab.l.assume2',
        'lab.l.assume3',
        'lab.l.assume4',
        'lab.l.assume5',
        'lab.l.assume6',
      ])
    );
  };

  writeText();
  render();

  return {
    setBodies: () => undefined,
    refresh() {
      writeText();
      render();
    },
    dispose() {
      root.remove();
    },
  };
}

export const experiment: LabExperimentModule = { mount };
export { mount };
