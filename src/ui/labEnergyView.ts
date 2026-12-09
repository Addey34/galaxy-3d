/**
 * EXPÉRIENCE « ÉNERGIE STELLAIRE ET HABITABILITÉ » (GAL-SCIENCE-LAB-002) : l'état interactif et la présentation. Le calcul
 * est dans `core/labEnergyModel` (testé), qui réutilise `core/habitableZone` (Kopparapu et al. 2014) sans recopier un
 * coefficient ; les composants sont dans `ui/labShared`.
 *
 * Trois objets, JAMAIS confondus à l'écran :
 *   - un objet PUBLIÉ : le Soleil et les planètes du catalogue (mesures de la NASA, nature « mesuré ») ; une étoile et ses
 *     planètes lues dans l'instantané de la NASA Exoplanet Archive (valeurs publiées, ou calculées par l'archive : le
 *     drapeau de l'archive est dit) ;
 *   - un SCÉNARIO : la planète hypothétique que la personne règle (distance, albédo de Bond, répartition de la chaleur,
 *     émissivité) et l'étoile « libre » (température et rayon quelconques). Sa marque est un losange à contour pointillé
 *     et la nature « scénario hypothétique » ; aucun scénario n'est jamais présenté comme un objet réel ;
 *   - un CALCUL du laboratoire (flux, température d'équilibre, bords de zone) sur l'un ou l'autre.
 *
 * L'instantané de l'archive n'est lu qu'à la demande (le paquet de l'étoile choisie, `bucketUrl`), jamais à l'ouverture
 * du laboratoire ni au démarrage ; aucun second catalogue. Pas d'animation : rien à arrêter à la fermeture, sauf la
 * lecture réseau en cours, que `dispose` abandonne (jeton).
 */
import { archiveNature, labFact, type LabResult } from '@/core/labFacts';
import {
  ARCHIVE_STAR_PRESETS,
  bondAlbedoForTemperature,
  EARTH_NASA,
  HZ_TEFF_MAX_K,
  HZ_TEFF_MIN_K,
  REDISTRIBUTION_AREA_RATIO,
  SOLAR_IRRADIANCE_W_M2,
  WATER_FREEZING_K,
  distanceForTemperatureAu,
  equilibriumTemperatureK,
  fluxWm2,
  fromLogSlider,
  inverseSquareRatio,
  planetEnergy,
  starScenario,
  toLogSlider,
  zoneEdgeTemperatures,
  type HzPlacement,
  type Radiative,
  type Redistribution,
  type StarScenario,
} from '@/core/labEnergyModel';
import {
  ARCHIVE_ACKNOWLEDGEMENT,
  bucketUrl,
  type SystemHostRow,
  type SystemsFile,
} from '@/core/exoplanetSystems';
import { convertTemperatureC } from '@/core/units';
import { t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { getAnnouncer } from './announcer';
import {
  assumptions,
  type Assumption,
  createSlider,
  el,
  figure,
  formatDecimals,
  formatSignificant,
  quantityResult,
  showInSceneButton,
  svgEl,
  unavailableText,
  type LabContext,
  type LabExperimentModule,
  type LabInstance,
} from './labShared';

const SOLAR_RADIUS_KM = 695_700;
const KELVIN_OFFSET = 273.15;
const D_MIN = 0.01;
const D_MAX = 50;
const X0 = 14;
const X1 = 346;
const REDISTRIBUTIONS: readonly Redistribution[] = [
  'uniform',
  'dayside',
  'substellar',
];
const TERRESTRIAL = ['mercury', 'venus', 'earth', 'mars'] as const;

type StarId = 'sun' | 'custom' | (typeof ARCHIVE_STAR_PRESETS)[number];

interface ArchivePlanet {
  name: string;
  axisAu: number | null;
  axisCalc: boolean;
  eccentricity: number | null;
}

interface ArchiveStar {
  host: string;
  teffK: number | null;
  teffCalc: boolean;
  radiusSun: number | null;
  radiusCalc: boolean;
  stars: number | null;
  planets: ArchivePlanet[];
  date: string;
  citation: string;
}

const archiveCache = new Map<string, ArchiveStar>();

async function loadArchiveStar(host: string): Promise<ArchiveStar> {
  const cached = archiveCache.get(host);
  if (cached) return cached;
  const res = await fetch(bucketUrl(host));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const file = (await res.json()) as SystemsFile;
  const row: SystemHostRow | undefined = file.systems.find(
    (s) => s[0] === host
  );
  if (!row) throw new Error(`hôte absent : ${host}`);
  const star: ArchiveStar = {
    host,
    teffK: row[7],
    teffCalc: row[8] === 1,
    radiusSun: row[9],
    radiusCalc: row[10] === 1,
    stars: row[4],
    planets: row[13].map((p) => ({
      name: p[0],
      axisAu: p[3],
      axisCalc: p[4] === 1,
      eccentricity: p[5],
    })),
    date: file.source.retrieved,
    citation: file.source.citation,
  };
  archiveCache.set(host, star);
  return star;
}

function mount(host: HTMLElement, ctx: LabContext): LabInstance {
  const root = el('div', 'lab-energy');
  host.append(root);

  const sunCfg = ctx.config('sun');
  const earthCfg = ctx.config('earth');
  const sunRadiusFact: LabResult = sunCfg
    ? labFact(sunCfg, 'radiusKm')
    : { ok: false, why: { reason: 'absent' } };
  const sunTempFact: LabResult = sunCfg
    ? labFact(sunCfg, 'meanTempC')
    : { ok: false, why: { reason: 'absent' } };
  const earthTempFact: LabResult = earthCfg
    ? labFact(earthCfg, 'meanTempC')
    : { ok: false, why: { reason: 'absent' } };
  /**
   * La Terre de la note « pas une température de surface » : l'équilibre est CALCULÉ ici (même formule, même
   * éclairement, albédo de la fiche de la NASA), la valeur mesurée est LUE dans la fiche de la Terre. Aucun nombre
   * n'est écrit dans la phrase.
   */
  const earthAssumption = (): Assumption => {
    const teq = equilibriumTemperatureK(SOLAR_IRRADIANCE_W_M2, {
      bondAlbedo: EARTH_NASA.bondAlbedo,
      redistribution: 'uniform',
      emissivity: 1,
    });
    const teqText = formatSignificant(teq, 3);
    if (!earthTempFact.ok)
      return { key: 'lab.e.assume2b', vars: { teq: teqText } };
    return {
      key: 'lab.e.assume2',
      vars: {
        teq: teqText,
        measured: formatSignificant(
          earthTempFact.quantity.value + KELVIN_OFFSET,
          3
        ),
      },
    };
  };
  const absentFact = !sunRadiusFact.ok ? sunRadiusFact : sunTempFact;
  if (!sunRadiusFact.ok || !sunTempFact.ok) {
    if (!absentFact.ok)
      root.append(el('p', 'lab-warning', unavailableText(absentFact.why)));
    return {
      setBodies: () => undefined,
      refresh: () => undefined,
      dispose: () => root.remove(),
    };
  }
  const sunRadiusSun = sunRadiusFact.quantity.value / SOLAR_RADIUS_KM;
  const sunTeffK = sunTempFact.quantity.value + KELVIN_OFFSET;

  const state = {
    starId: 'sun' as StarId,
    customTeff: 5772,
    customRadius: 1,
    distanceAu: 1,
    albedo: 0.3,
    redistribution: 'uniform' as Redistribution,
    emissivity: 1,
  };
  let archive: ArchiveStar | null = null;
  let loadState: 'idle' | 'loading' | 'failed' = 'idle';
  let token = 0;

  const star = (): StarScenario | null => {
    if (state.starId === 'sun') return starScenario(sunTeffK, sunRadiusSun);
    if (state.starId === 'custom')
      return starScenario(state.customTeff, state.customRadius);
    return archive
      ? starScenario(
          archive.teffK,
          archive.radiusSun,
          archive.teffCalc || archive.radiusCalc
        )
      : null;
  };
  const radiative = (): Radiative => ({
    bondAlbedo: state.albedo,
    redistribution: state.redistribution,
    emissivity: state.emissivity,
  });

  const intro = el('p', 'lab-note');
  const model = el('p', 'lab-note lab-note--model');

  // ── le choix de l'étoile ──
  const starBox = el('div', 'lab-control');
  const starLabel = el('label', 'lab-control-label');
  const starSelect = el('select', 'lab-select');
  starSelect.id = `lab-energy-star-${Math.random().toString(36).slice(2, 7)}`;
  starLabel.htmlFor = starSelect.id;
  starBox.append(starLabel, starSelect);
  const starStatus = el('p', 'lab-note');
  starStatus.setAttribute('role', 'status');

  // ── les commandes ──
  const customControls = el('div', 'lab-controls');
  const teffSlider = createSlider({
    min: 2000,
    max: 9000,
    step: 10,
    value: state.customTeff,
    onInput: (v) => {
      state.customTeff = v;
      render();
    },
    onChange: () => announce(),
  });
  teffSlider.input.dataset['control'] = 'teff';
  const radiusSlider = createSlider({
    min: 0,
    max: 1,
    step: 0.001,
    value: toLogSlider(1, 0.08, 5),
    onInput: (v) => {
      state.customRadius = fromLogSlider(v, 0.08, 5);
      render();
    },
    onChange: () => announce(),
  });
  radiusSlider.input.dataset['control'] = 'radius';
  customControls.append(teffSlider.root, radiusSlider.root);

  const controls = el('div', 'lab-controls');
  const distanceSlider = createSlider({
    min: 0,
    max: 1,
    step: 0.001,
    value: toLogSlider(state.distanceAu, D_MIN, D_MAX),
    onInput: (v) => {
      state.distanceAu = fromLogSlider(v, D_MIN, D_MAX);
      render();
    },
    onChange: () => announce(),
  });
  distanceSlider.input.dataset['control'] = 'distance';
  const albedoSlider = createSlider({
    min: 0,
    max: 0.95,
    step: 0.01,
    value: state.albedo,
    onInput: (v) => {
      state.albedo = v;
      render();
    },
    onChange: () => announce(),
  });
  albedoSlider.input.dataset['control'] = 'albedo';
  const emissivitySlider = createSlider({
    min: 0.5,
    max: 1,
    step: 0.01,
    value: state.emissivity,
    onInput: (v) => {
      state.emissivity = v;
      render();
    },
    onChange: () => announce(),
  });
  emissivitySlider.input.dataset['control'] = 'emissivity';
  controls.append(
    distanceSlider.root,
    albedoSlider.root,
    emissivitySlider.root
  );

  const redistBox = el('fieldset', 'lab-radio');
  const redistLegend = el('legend');
  redistBox.append(redistLegend);
  const redistInputs = new Map<Redistribution, HTMLInputElement>();
  const redistTexts = new Map<Redistribution, HTMLElement>();
  const radioName = `lab-redist-${Math.random().toString(36).slice(2, 7)}`;
  for (const mode of REDISTRIBUTIONS) {
    const label = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = radioName;
    input.value = mode;
    const text = el('span');
    label.append(input, text);
    redistBox.append(label);
    redistInputs.set(mode, input);
    redistTexts.set(mode, text);
    input.addEventListener('change', () => {
      if (!input.checked) return;
      state.redistribution = mode;
      render();
      announce();
    });
  }
  const albedoNote = el('p', 'lab-note');

  // ── les deux graphiques, sur le MÊME axe de distance ──
  const axis = svgEl('svg', {
    viewBox: '0 0 360 118',
    class: 'lab-stage lab-energy-axis',
    role: 'img',
  });
  const fluxChart = svgEl('svg', {
    viewBox: '0 0 360 132',
    class: 'lab-stage lab-energy-flux',
    role: 'img',
  });
  const axisCap = el('p', 'lab-note');
  const fluxCap = el('p', 'lab-note');
  const spread = svgEl('svg', {
    viewBox: '0 0 360 84',
    class: 'lab-stage lab-energy-spread',
    role: 'img',
  });
  const spreadCap = el('p', 'lab-note');

  const results = el('div', 'lab-cards');
  const bodies = el('div', 'lab-energy-bodies');
  const source = el('p', 'lab-note lab-energy-source');
  const links = el('div', 'lab-links');
  const notes = el('div', 'lab-notes');
  root.append(
    intro,
    model,
    starBox,
    starStatus,
    customControls,
    controls,
    redistBox,
    albedoNote,
    axis,
    axisCap,
    fluxChart,
    fluxCap,
    spread,
    spreadCap,
    results,
    bodies,
    source,
    links,
    notes
  );

  starSelect.addEventListener('change', () => {
    void chooseStar(starSelect.value as StarId);
  });

  async function chooseStar(id: StarId): Promise<void> {
    state.starId = id;
    archive = null;
    loadState = 'idle';
    const mine = ++token;
    if (id !== 'sun' && id !== 'custom') {
      loadState = 'loading';
      render();
      try {
        const loaded = await loadArchiveStar(id);
        if (mine !== token) return;
        archive = loaded;
        loadState = 'idle';
        // Pose la planète hypothétique là où la zone est, pour que l'étoile se lise tout de suite.
        const s = star();
        const mid = s?.zone
          ? Math.sqrt(s.zone.conservative.innerAu * s.zone.conservative.outerAu)
          : (loaded.planets.find((p) => p.axisAu !== null)?.axisAu ?? 1);
        state.distanceAu = Math.min(D_MAX, Math.max(D_MIN, mid));
        distanceSlider.set(toLogSlider(state.distanceAu, D_MIN, D_MAX));
      } catch {
        if (mine !== token) return;
        loadState = 'failed';
      }
    } else if (id === 'sun') {
      state.distanceAu = 1;
      distanceSlider.set(toLogSlider(1, D_MIN, D_MAX));
    }
    render();
    announce();
  }

  const au = (v: number): string =>
    t('lab.e.au', { v: formatSignificant(v, 3) });
  const wm2 = (v: number): string =>
    t('lab.e.wm2', { v: formatSignificant(v, 3) });
  const kelvin = (v: number): string => {
    const c = convertTemperatureC(v - KELVIN_OFFSET);
    return t('lab.e.kelvinPlus', {
      k: formatDecimals(v, 0),
      c: formatDecimals(c.value, 0),
      unit: c.unit,
    });
  };
  const earthFlux = (v: number): string =>
    t('lab.e.earthFlux', { v: formatSignificant(v, 3) });
  const placementText = (p: HzPlacement | null): string =>
    p ? t(`lab.e.place.${p}` as never) : t('lab.e.place.unknown');

  // ── l'axe des distances ──
  const xOf = (d: number): number =>
    X0 +
    ((Math.log10(d) - Math.log10(D_MIN)) /
      (Math.log10(D_MAX) - Math.log10(D_MIN))) *
      (X1 - X0);
  const clampX = (d: number): number => Math.min(X1, Math.max(X0, xOf(d)));

  const sky = (parent: SVGSVGElement, y: number, h: number): void => {
    for (const tick of [0.01, 0.1, 1, 10]) {
      parent.append(
        svgEl('line', {
          x1: xOf(tick),
          x2: xOf(tick),
          y1: y,
          y2: y + h,
          class: 'lab-gridline',
        })
      );
    }
  };
  const tickLabels = (parent: SVGSVGElement, y: number): void => {
    for (const tick of [0.01, 0.1, 1, 10]) {
      const label = svgEl('text', {
        x: xOf(tick),
        y,
        class: 'lab-svg-text lab-svg-text--mid',
      });
      label.textContent = formatSignificant(tick, 2);
      parent.append(label);
    }
    const unit = svgEl('text', {
      x: X1,
      y,
      class: 'lab-svg-text lab-svg-text--end',
    });
    unit.textContent = t('lab.e.auUnit');
    parent.append(unit);
  };

  const published = (): { name: string; au: number; solar: boolean }[] => {
    if (state.starId === 'sun')
      return TERRESTRIAL.map((name) => {
        const cfg = ctx.config(name);
        const d = cfg ? labFact(cfg, 'distanceAU') : null;
        return { name, au: d && d.ok ? d.quantity.value : NaN, solar: true };
      }).filter((p) => Number.isFinite(p.au));
    if (!archive) return [];
    return archive.planets
      .filter((p): p is ArchivePlanet & { axisAu: number } => p.axisAu !== null)
      .map((p) => ({ name: p.name, au: p.axisAu, solar: false }));
  };

  function drawAxis(s: StarScenario | null): void {
    axis.replaceChildren();
    axis.setAttribute('aria-label', t('lab.e.axisAlt'));
    sky(axis, 20, 70);
    if (s?.zone) {
      const z = s.zone;
      const band = (from: number, to: number, cls: string): void => {
        axis.append(
          svgEl('rect', {
            x: clampX(from),
            y: 52,
            width: Math.max(1, clampX(to) - clampX(from)),
            height: 22,
            class: cls,
          })
        );
      };
      band(
        z.optimistic.innerAu,
        z.optimistic.outerAu,
        'lab-hz lab-hz--optimistic'
      );
      band(
        z.conservative.innerAu,
        z.conservative.outerAu,
        'lab-hz lab-hz--conservative'
      );
      const label = svgEl('text', {
        x: clampX(Math.sqrt(z.optimistic.innerAu * z.optimistic.outerAu)),
        y: 49,
        class: 'lab-svg-text lab-svg-text--mid',
      });
      label.textContent = t('lab.e.hz');
      axis.append(label);
    }
    axis.append(
      svgEl('line', { x1: X0, x2: X1, y1: 74, y2: 74, class: 'lab-ground' })
    );
    published().forEach((p, i) => {
      const x = clampX(p.au);
      axis.append(
        svgEl('circle', {
          cx: x,
          cy: 74,
          r: 3.6,
          class: 'lab-pub-mark',
        })
      );
      const name = svgEl('text', {
        x,
        y: 88 + (i % 2) * 11,
        class: 'lab-svg-text lab-svg-text--mid',
      });
      name.textContent = p.solar ? bodyDisplayName(p.name) : p.name;
      axis.append(name);
    });
    // Le scénario : un losange à contour pointillé, jamais confondu avec un objet publié.
    const hx = clampX(state.distanceAu);
    axis.append(
      svgEl('rect', {
        x: hx - 4.5,
        y: 69.5,
        width: 9,
        height: 9,
        class: 'lab-scn-mark',
        transform: `rotate(45 ${hx} 74)`,
      })
    );
    const scn = svgEl('text', {
      x: hx,
      y: 14,
      class: 'lab-svg-text lab-svg-text--mid',
    });
    scn.textContent = t('lab.e.scenarioMark');
    axis.append(
      scn,
      svgEl('line', { x1: hx, x2: hx, y1: 17, y2: 66, class: 'lab-marker' })
    );
    const rad = radiative();
    if (s?.luminositySun) {
      const dFreeze = distanceForTemperatureAu(
        s.luminositySun,
        WATER_FREEZING_K,
        rad
      );
      if (dFreeze !== null && dFreeze >= D_MIN && dFreeze <= D_MAX)
        axis.append(
          svgEl('line', {
            x1: xOf(dFreeze),
            x2: xOf(dFreeze),
            y1: 40,
            y2: 74,
            class: 'lab-freeze',
          })
        );
    }
    tickLabels(axis, 112);
    axisCap.textContent = t('lab.e.axisCap');
  }

  function drawFlux(s: StarScenario | null): void {
    fluxChart.replaceChildren();
    fluxChart.setAttribute('aria-label', t('lab.e.fluxAlt'));
    const lMin = -5;
    const lMax = 5;
    const yOf = (v: number): number =>
      8 + (1 - (Math.log10(v) - lMin) / (lMax - lMin)) * 100;
    sky(fluxChart, 8, 100);
    for (let p = lMin; p <= lMax; p += 2)
      fluxChart.append(
        svgEl('line', {
          x1: X0,
          x2: X1,
          y1: yOf(10 ** p),
          y2: yOf(10 ** p),
          class: 'lab-gridline',
        })
      );
    fluxChart.append(
      svgEl('rect', {
        x: X0,
        y: 8,
        width: X1 - X0,
        height: 100,
        class: 'lab-frame',
      })
    );
    if (s?.zone) {
      fluxChart.append(
        svgEl('rect', {
          x: clampX(s.zone.optimistic.innerAu),
          y: 8,
          width: Math.max(
            1,
            clampX(s.zone.optimistic.outerAu) -
              clampX(s.zone.optimistic.innerAu)
          ),
          height: 100,
          class: 'lab-hz lab-hz--optimistic',
        }),
        svgEl('rect', {
          x: clampX(s.zone.conservative.innerAu),
          y: 8,
          width: Math.max(
            1,
            clampX(s.zone.conservative.outerAu) -
              clampX(s.zone.conservative.innerAu)
          ),
          height: 100,
          class: 'lab-hz lab-hz--conservative',
        })
      );
    }
    // La référence : le flux reçu par la Terre.
    fluxChart.append(
      svgEl('line', {
        x1: X0,
        x2: X1,
        y1: yOf(1),
        y2: yOf(1),
        class: 'lab-earth-line',
      })
    );
    const ref = svgEl('text', {
      x: X1 - 2,
      y: yOf(1) - 3,
      class: 'lab-svg-text lab-svg-text--end',
    });
    ref.textContent = t('lab.e.earthRef');
    fluxChart.append(ref);
    if (s?.luminositySun) {
      let path = '';
      let pen = false;
      for (let i = 0; i <= 120; i++) {
        const d = fromLogSlider(i / 120, D_MIN, D_MAX);
        const v = s.luminositySun / (d * d);
        const lg = Math.log10(v);
        if (lg < lMin || lg > lMax) {
          pen = false;
          continue;
        }
        path += `${pen ? 'L' : 'M'}${xOf(d).toFixed(1)} ${yOf(v).toFixed(1)} `;
        pen = true;
      }
      if (path)
        fluxChart.append(
          svgEl('path', { d: path.trim(), class: 'lab-trace-line' })
        );
      const flux = s.luminositySun / (state.distanceAu * state.distanceAu);
      const lg = Math.log10(flux);
      if (lg >= lMin && lg <= lMax)
        fluxChart.append(
          svgEl('rect', {
            x: xOf(state.distanceAu) - 4.5,
            y: yOf(flux) - 4.5,
            width: 9,
            height: 9,
            class: 'lab-scn-mark',
            transform: `rotate(45 ${xOf(state.distanceAu)} ${yOf(flux)})`,
          })
        );
      for (const p of published()) {
        const v = s.luminositySun / (p.au * p.au);
        const l2 = Math.log10(v);
        if (l2 >= lMin && l2 <= lMax)
          fluxChart.append(
            svgEl('circle', {
              cx: clampX(p.au),
              cy: yOf(v),
              r: 3,
              class: 'lab-pub-mark',
            })
          );
      }
    }
    // Les puissances de dix de l'axe vertical, DANS le cadre (la marge de gauche est trop étroite pour « 10⁻⁴ »).
    const SUPERSCRIPT: Record<number, string> = {
      [-4]: '10⁻⁴',
      [-2]: '10⁻²',
      0: '1',
      2: '10²',
      4: '10⁴',
    };
    for (const p of [-4, -2, 0, 2, 4]) {
      const label = svgEl('text', {
        x: X0 + 3,
        y: yOf(10 ** p) - 2,
        class: 'lab-svg-text',
      });
      label.textContent = SUPERSCRIPT[p] ?? '';
      fluxChart.append(label);
    }
    tickLabels(fluxChart, 126);
    fluxCap.textContent = t('lab.e.fluxCap');
  }

  function drawSpread(): void {
    spread.replaceChildren();
    spread.setAttribute('aria-label', t('lab.e.spreadAlt'));
    // La même énergie traverse une fenêtre à d, 2d, 3d : elle s'étale sur 1, 4, 9 fois la surface. Trois colonnes de
    // 120 unités : les carreaux en haut, le texte sur deux lignes dessous.
    const unit = 16;
    for (const [k, x0] of [
      [1, 14],
      [2, 134],
      [3, 254],
    ] as const) {
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++)
          spread.append(
            svgEl('rect', {
              x: x0 + i * unit,
              y: 4 + j * unit,
              width: unit,
              height: unit,
              class:
                k === 1
                  ? 'lab-spread-cell lab-spread-cell--lit'
                  : 'lab-spread-cell',
            })
          );
      const line = (y: number, text: string): void => {
        const node = svgEl('text', { x: x0, y, class: 'lab-svg-text' });
        node.textContent = text;
        spread.append(node);
      };
      line(66, t('lab.e.spread.d', { k }));
      line(
        77,
        t('lab.e.spread.f', {
          a: k * k,
          f: formatDecimals(inverseSquareRatio(k), 3),
        })
      );
    }
    spreadCap.textContent = t('lab.e.spreadCap');
  }

  function writeResults(s: StarScenario | null): void {
    results.replaceChildren();
    const card = (title: string, ...children: HTMLElement[]): void => {
      const article = el('article', 'lab-card');
      article.append(el('h3', 'lab-heading', title), ...children);
      results.append(article);
    };
    const rad = radiative();
    if (!s || s.luminositySun === null) {
      card(
        t('lab.e.h.star'),
        el(
          'p',
          'lab-fig lab-fig--na',
          loadState === 'failed'
            ? t('lab.e.archiveFailed')
            : t('lab.e.starMissing')
        )
      );
      return;
    }
    const energy = planetEnergy(s, state.distanceAu, null, rad);
    const lum = s.luminositySun;
    // ── l'étoile ──
    const starNature =
      state.starId === 'sun'
        ? ('derived' as const)
        : state.starId === 'custom'
          ? ('scenario' as const)
          : ('measured' as const);
    const starCards: HTMLElement[] = [
      figure({
        label: t('lab.e.f.teff'),
        result:
          state.starId === 'sun'
            ? sunTempFact.ok
              ? {
                  ok: true,
                  quantity: { ...sunTempFact.quantity, value: s.teffK },
                }
              : sunTempFact
            : quantityResult(
                s.teffK,
                state.starId === 'custom'
                  ? starNature
                  : archiveNature(archive?.teffCalc ?? false)
              ),
        format: (v) => t('lab.e.kelvin', { v: formatDecimals(v, 0) }),
        note:
          archive && state.starId !== 'sun' && state.starId !== 'custom'
            ? archive.teffCalc
              ? t('lab.e.archiveCalc')
              : t('lab.e.archivePublished')
            : undefined,
      }),
      figure({
        label: t('lab.e.f.radius'),
        result:
          state.starId === 'sun'
            ? sunRadiusFact.ok
              ? {
                  ok: true,
                  quantity: { ...sunRadiusFact.quantity, value: s.radiusSun },
                }
              : sunRadiusFact
            : quantityResult(
                s.radiusSun,
                state.starId === 'custom'
                  ? starNature
                  : archiveNature(archive?.radiusCalc ?? false)
              ),
        format: (v) => t('lab.e.rsun', { v: formatSignificant(v, 3) }),
        note:
          archive && state.starId !== 'sun' && state.starId !== 'custom'
            ? archive.radiusCalc
              ? t('lab.e.archiveCalc')
              : t('lab.e.archivePublished')
            : undefined,
      }),
      figure({
        label: t('lab.e.f.luminosity'),
        result: quantityResult(
          lum,
          state.starId === 'custom' ? 'scenario' : 'calculated'
        ),
        format: (v) => t('lab.e.lsun', { v: formatSignificant(v, 3) }),
        note: t('lab.e.f.luminosityNote'),
      }),
    ];
    card(t('lab.e.h.star'), ...starCards);
    // ── la planète hypothétique ──
    if (energy)
      card(
        t('lab.e.h.planet'),
        figure({
          label: t('lab.e.f.flux'),
          result: quantityResult(energy.atAxisWm2, 'scenario'),
          format: wm2,
          note: t('lab.e.f.fluxNote', {
            v: formatSignificant(energy.atAxisEarth, 3),
            s0: formatDecimals(SOLAR_IRRADIANCE_W_M2, 0),
          }),
        }),
        figure({
          label: t('lab.e.f.fluxEarth'),
          result: quantityResult(energy.atAxisEarth, 'scenario'),
          format: earthFlux,
        }),
        figure({
          label: t('lab.e.f.teq'),
          result: quantityResult(energy.equilibriumK, 'scenario'),
          format: kelvin,
          note: t('lab.e.f.teqNote', {
            r: REDISTRIBUTION_AREA_RATIO[rad.redistribution],
          }),
        }),
        figure({
          label: t('lab.e.f.place'),
          result: quantityResult(energy.atAxisEarth, 'scenario'),
          format: () => placementText(energy.placement),
          note: t('lab.e.f.placeNote'),
        })
      );
    // ── la zone ──
    const zone = s.zone;
    const edges = zoneEdgeTemperatures(s, rad);
    if (zone && edges)
      card(
        t('lab.e.h.zone'),
        figure({
          label: t('lab.e.f.conservative'),
          result: quantityResult(zone.conservative.innerAu),
          format: () =>
            t('lab.e.range', {
              a: au(zone.conservative.innerAu),
              b: au(zone.conservative.outerAu),
            }),
          note: t('lab.e.f.edgeTemps', {
            a: kelvin(edges.conservativeInnerK),
            b: kelvin(edges.conservativeOuterK),
          }),
        }),
        figure({
          label: t('lab.e.f.optimistic'),
          result: quantityResult(zone.optimistic.innerAu),
          format: () =>
            t('lab.e.range', {
              a: au(zone.optimistic.innerAu),
              b: au(zone.optimistic.outerAu),
            }),
          note: t('lab.e.f.edgeTemps', {
            a: kelvin(edges.optimisticInnerK),
            b: kelvin(edges.optimisticOuterK),
          }),
        }),
        el('p', 'lab-note', t('lab.e.zoneNote'))
      );
    else
      card(
        t('lab.e.h.zone'),
        el(
          'p',
          'lab-fig lab-fig--na',
          s.zoneStatus === 'outOfDomain'
            ? t('lab.e.zoneOutOfDomain', {
                teff: formatDecimals(s.teffK, 0),
                min: HZ_TEFF_MIN_K,
                max: HZ_TEFF_MAX_K,
              })
            : t('lab.e.zoneMissing')
        )
      );
    // ── la Terre : ce que vaut une température d'équilibre ──
    const earthTeq = equilibriumTemperatureK(SOLAR_IRRADIANCE_W_M2, {
      bondAlbedo: EARTH_NASA.bondAlbedo,
      redistribution: 'uniform',
      emissivity: 1,
    });
    card(
      t('lab.e.h.earth'),
      figure({
        label: t('lab.e.f.earthTeq'),
        // Calculée ICI à partir de l'éclairement solaire et de l'albédo de Bond publié : pas une constante publiée.
        result: quantityResult(earthTeq, 'calculated'),
        format: kelvin,
        note: t('lab.e.f.earthTeqNote', {
          b: formatDecimals(
            bondAlbedoForTemperature(
              SOLAR_IRRADIANCE_W_M2,
              EARTH_NASA.blackBodyK
            ),
            3
          ),
          a: formatDecimals(EARTH_NASA.bondAlbedo, 3),
          nasa: formatDecimals(EARTH_NASA.blackBodyK, 1),
        }),
      }),
      figure({
        label: t('lab.e.f.earthMeasured'),
        result: earthTempFact.ok
          ? {
              ok: true,
              quantity: {
                ...earthTempFact.quantity,
                value: earthTempFact.quantity.value + KELVIN_OFFSET,
              },
            }
          : earthTempFact,
        format: kelvin,
        note: t('lab.e.f.earthMeasuredNote'),
      })
    );
  }

  function writeBodies(s: StarScenario | null): void {
    bodies.replaceChildren();
    if (!s || s.luminositySun === null) return;
    const rad = radiative();
    const rows: HTMLElement[] = [];
    const header = el('h3', 'lab-heading', t('lab.e.h.bodies'));
    if (state.starId === 'sun') {
      for (const name of TERRESTRIAL) {
        const cfg = ctx.config(name);
        if (!cfg) continue;
        const dist = labFact(cfg, 'distanceAU');
        const temp = labFact(cfg, 'meanTempC');
        const article = el('article', 'lab-card');
        article.dataset['body'] = name;
        article.append(
          showInSceneButton(name, ctx.showBody),
          figure({
            label: t('lab.e.f.distance'),
            result: dist,
            format: au,
          })
        );
        if (dist.ok) {
          const flux = fluxWm2(s.luminositySun, dist.quantity.value);
          article.append(
            figure({
              label: t('lab.e.f.fluxEarth'),
              result: quantityResult(flux / SOLAR_IRRADIANCE_W_M2),
              format: earthFlux,
            }),
            figure({
              label: t('lab.e.f.teqScenario'),
              result: quantityResult(
                equilibriumTemperatureK(flux, rad),
                'scenario'
              ),
              format: kelvin,
              note: t('lab.e.f.teqScenarioNote'),
            })
          );
        }
        article.append(
          figure({
            label: t('lab.e.f.measuredMean'),
            result: temp.ok
              ? {
                  ok: true,
                  quantity: {
                    ...temp.quantity,
                    value: temp.quantity.value + KELVIN_OFFSET,
                  },
                }
              : temp,
            format: kelvin,
          })
        );
        rows.push(article);
      }
      bodies.append(
        header,
        el('p', 'lab-note', t('lab.e.bodiesSunNote')),
        el('div', 'lab-cards', undefined)
      );
      bodies.lastElementChild?.append(...rows);
      return;
    }
    if (!archive) return;
    const cards: HTMLElement[] = [];
    for (const planet of archive.planets) {
      const article = el('article', 'lab-card');
      article.dataset['body'] = planet.name;
      article.append(el('h4', 'lab-heading', planet.name));
      if (planet.axisAu === null) {
        article.append(el('p', 'lab-fig lab-fig--na', t('lab.e.noAxis')));
        cards.push(article);
        continue;
      }
      const energy = planetEnergy(s, planet.axisAu, planet.eccentricity, rad);
      if (!energy) continue;
      article.append(
        figure({
          label: t('lab.e.f.distance'),
          result: quantityResult(planet.axisAu, archiveNature(planet.axisCalc)),
          format: au,
          note: planet.axisCalc
            ? t('lab.e.archiveCalc')
            : t('lab.e.archivePublished'),
        }),
        figure({
          label: t('lab.e.f.fluxEarth'),
          result: quantityResult(energy.atAxisEarth),
          format: earthFlux,
        }),
        figure({
          label: t('lab.e.f.meanFlux'),
          result:
            energy.meanWm2 === null
              ? { ok: false, why: { reason: 'missingInput', missing: [] } }
              : quantityResult(energy.meanWm2 / SOLAR_IRRADIANCE_W_M2),
          format: earthFlux,
          note: energy.meanWm2 === null ? t('lab.e.eccUnknown') : undefined,
        }),
        figure({
          label: t('lab.e.f.teqScenario'),
          result: quantityResult(energy.equilibriumK, 'scenario'),
          format: kelvin,
          note: t('lab.e.f.teqScenarioNote'),
        }),
        figure({
          label: t('lab.e.f.place'),
          result: quantityResult(energy.atAxisEarth),
          format: () => placementText(energy.placement),
        })
      );
      cards.push(article);
    }
    const grid = el('div', 'lab-cards');
    grid.append(...cards);
    bodies.append(header);
    if (archive.stars !== null && archive.stars > 1)
      bodies.append(
        el('p', 'lab-note', t('lab.e.multiStar', { n: archive.stars }))
      );
    bodies.append(grid);
  }

  function writeSource(): void {
    source.replaceChildren();
    if (!archive || state.starId === 'sun' || state.starId === 'custom') return;
    source.append(
      el(
        'span',
        undefined,
        t('lab.e.source', { date: archive.date, citation: archive.citation })
      ),
      document.createTextNode(' '),
      el('span', undefined, ARCHIVE_ACKNOWLEDGEMENT)
    );
  }

  const sliderTexts = (s: StarScenario | null): void => {
    teffSlider.setText(
      t('lab.e.ctl.teff', { v: formatDecimals(state.customTeff, 0) }),
      t('lab.e.kelvin', { v: formatDecimals(state.customTeff, 0) })
    );
    radiusSlider.setText(
      t('lab.e.ctl.radius', { v: formatSignificant(state.customRadius, 3) }),
      t('lab.e.rsun', { v: formatSignificant(state.customRadius, 3) })
    );
    distanceSlider.setText(
      t('lab.e.ctl.distance', { v: au(state.distanceAu) }),
      au(state.distanceAu)
    );
    albedoSlider.setText(
      t('lab.e.ctl.albedo', { v: formatDecimals(state.albedo, 2) }),
      formatDecimals(state.albedo, 2)
    );
    emissivitySlider.setText(
      t('lab.e.ctl.emissivity', { v: formatDecimals(state.emissivity, 2) }),
      formatDecimals(state.emissivity, 2)
    );
    void s;
  };

  let summary = '';
  function render(): void {
    const s = star();
    root.dataset['star'] = state.starId;
    root.dataset['loadState'] = loadState;
    root.dataset['zone'] = s ? s.zoneStatus : 'none';
    customControls.hidden = state.starId !== 'custom';
    const rad = radiative();
    const energy = s ? planetEnergy(s, state.distanceAu, null, rad) : null;
    if (energy) {
      root.dataset['teq'] = energy.equilibriumK.toFixed(2);
      root.dataset['flux'] = energy.atAxisWm2.toFixed(3);
      root.dataset['placement'] = energy.placement ?? 'unknown';
    } else {
      delete root.dataset['teq'];
      delete root.dataset['flux'];
      delete root.dataset['placement'];
    }
    starStatus.textContent =
      loadState === 'loading'
        ? t('lab.e.archiveLoading')
        : loadState === 'failed'
          ? t('lab.e.archiveFailed')
          : '';
    albedoNote.textContent = t('lab.e.albedoNote');
    drawAxis(s);
    drawFlux(s);
    drawSpread();
    writeResults(s);
    writeBodies(s);
    writeSource();
    sliderTexts(s);
    summary = energy
      ? t('lab.e.announce', {
          flux: formatSignificant(energy.atAxisEarth, 3),
          teq: formatDecimals(energy.equilibriumK, 0),
          place: placementText(energy.placement),
        })
      : '';
  }

  const announce = (): void => {
    if (summary) getAnnouncer().announce(summary, 'lab-energy');
  };

  const writeText = (): void => {
    intro.textContent = t('lab.e.intro');
    model.textContent = t('lab.e.model');
    starLabel.textContent = t('lab.e.star');
    starSelect.replaceChildren();
    const option = (value: string, label: string): void => {
      const node = el('option', undefined, label);
      node.value = value;
      node.selected = value === state.starId;
      starSelect.append(node);
    };
    option('sun', t('lab.e.star.sun'));
    option('custom', t('lab.e.star.custom'));
    const group = el('optgroup');
    group.label = t('lab.e.star.archive');
    for (const name of ARCHIVE_STAR_PRESETS) {
      const node = el('option', undefined, name);
      node.value = name;
      node.selected = name === state.starId;
      group.append(node);
    }
    starSelect.append(group);
    redistLegend.textContent = t('lab.e.redist');
    for (const mode of REDISTRIBUTIONS) {
      redistTexts.get(mode)!.textContent = t(`lab.e.redist.${mode}` as never);
      redistInputs.get(mode)!.checked = state.redistribution === mode;
    }
    links.replaceChildren(
      ...['sun', 'venus', 'earth', 'mars'].map((name) =>
        showInSceneButton(name, ctx.showBody)
      )
    );
    notes.replaceChildren(
      assumptions([
        'lab.e.assume1',
        earthAssumption(),
        'lab.e.assume3',
        'lab.e.assume4',
        'lab.e.assume5',
        'lab.e.assume6',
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
      token++;
      root.remove();
    },
  };
}

export const experiment: LabExperimentModule = { mount };
export { mount };
