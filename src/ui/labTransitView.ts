/**
 * EXPÉRIENCE « DEVANT LE SOLEIL » (lot 65) : rejouer n'importe quel passage de Mercure ou de Vénus entre 1600 et 2200, depuis un lieu de son
 * choix, ou celui de la Terre vue de Mars ; et refaire la mesure de 1769, qui a donné la distance du Soleil.
 *
 * Le calcul est dans `core/sunTransits`, la liste dans `config/sunTransits`, le dessin dans `ui/sunTransitView`. L'expérience ne touche ni à
 * l'horloge ni à la caméra de la scène.
 */
import {
  gapOf1769,
  MEASURED_1769,
  NASA_TRANSITS,
  nextTransit,
  SOURCES_1769,
  sunTransit,
  SUN_TRANSITS,
  TRANSIT_PLANETS,
  type SunTransit,
} from '@/config/sunTransits';
import { cityZone } from '@/config/groundSky';
import { parseBuildingSetIndex } from '@/config/buildingSets';
import { auFromGap, AU_KM, transitSeconds } from '@/core/sunTransits';
import { intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { MessageKey } from '@/i18n/locales';
import { getAnnouncer } from './announcer';
import './labTransit.css';
import {
  assumptions,
  createSlider,
  el,
  formatWhole,
  prefersReducedMotion,
  type LabContext,
  type LabInstance,
} from './labShared';
import {
  clockText,
  createTransitView,
  dayText,
  namedPlace,
  transitPlanetName,
  type TransitPlace,
} from './sunTransitView';

const STEPS = 1000;
/** Une traversée entière se joue en vingt secondes. */
const PLAY_S = 20;
const FAMOUS = 'venus-1769-06-03';
const HISTORIC = ['tahiti', 'vardo', 'hoole'] as const;
/** Les passages dont on raconte quelque chose. */
const STORIES: Readonly<Record<string, MessageKey>> = {
  'mercury-1631-11-07': 'transit.story.1631m',
  'venus-1631-12-07': 'transit.story.1631v',
  'venus-1639-12-04': 'transit.story.1639',
  'venus-1761-06-06': 'transit.story.1761',
  [FAMOUS]: 'transit.story.1769',
  'venus-2012-06-06': 'transit.story.2012',
};
const MEASURES = ['whole', 'inside'] as const;
/** À moins de cet écart, le curseur est sur la bonne distance. */
const MATCH_S = 8;
const MILLION = 1e6;

/** « 22 min 28 s », « 6 h 29 min 35 s ». */
function spanText(seconds: number): string {
  const whole = Math.round(seconds);
  const [h, m, s] = [
    Math.floor(whole / 3600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  ].map((n) => formatWhole(n));
  return whole >= 3600
    ? t('transit.spanH', { h: h!, m: m!, s: s! })
    : t('transit.span', { m: m!, s: s! });
}

function link(url: string, text: string): HTMLAnchorElement {
  const a = el('a', undefined, text);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

function mount(host: HTMLElement, ctx: LabContext): LabInstance {
  let transit: SunTransit =
    !ctx.transits || ctx.transits === 'venus'
      ? sunTransit(FAMOUS)!
      : nextTransit(ctx.transits, ctx.om.simulationDate.getTime());
  let place: TransitPlace | null =
    transit.id === FAMOUS ? namedPlace('tahiti') : null;
  let other: TransitPlace | null = null;
  let cities: TransitPlace[] = [];
  let share = 0;
  let playing = false;
  let frame = 0;
  let last = 0;
  let disposed = false;

  const root = el('div', 'lab-transit');
  const safety = el('p', 'lab-note lab-note--model');
  const choices = el('div', 'lab-controls');
  const chooser = (id: string) => {
    const label = el('label', 'lab-control');
    const caption = el('span', 'lab-control-label');
    const select = el('select', 'lab-select');
    select.id = id;
    label.append(caption, select);
    choices.append(label);
    return { label, caption, select };
  };
  const which = chooser('lab-transit-which');
  const where = chooser('lab-transit-place');
  const against = chooser('lab-transit-other');
  const tale = el('p', 'lab-transit-tale');
  const view = createTransitView();
  view.canvas.id = 'lab-transit-canvas';
  const now = el('p', 'lab-transit-now');
  const play = el('button', 'lab-button lab-button--primary');
  play.type = 'button';
  play.id = 'lab-transit-play';
  const time = createSlider({
    min: 0,
    max: STEPS,
    step: 1,
    value: 0,
    onInput: (v) => {
      setPlaying(false);
      share = v / STEPS;
      paint();
    },
    onChange: () => getAnnouncer().announce(view.story(), 'lab-transit'),
  });
  time.input.id = 'lab-transit-time';
  const playRow = el('div', 'lab-controls lab-transit-play');
  playRow.append(play, time.root);
  const stepsTitle = el('h3', 'lab-heading');
  const steps = el('ul', 'lab-transit-steps');
  const span = el('p', 'lab-note');

  const method = el('div', 'lab-transit-method');
  const methodTitle = el('h3', 'lab-heading');
  const methodIntro = el('p', 'lab-note');
  const distance = createSlider({
    min: 120,
    max: 180,
    step: 0.5,
    value: 130,
    onInput: () => paintMethod(),
    onChange: () =>
      getAnnouncer().announce(verdict.textContent ?? '', 'lab-transit'),
  });
  distance.input.id = 'lab-transit-distance';
  const table = el('table', 'lab-transit-table');
  const verdict = el('p', 'lab-transit-verdict');
  const methodNote = el('p', 'lab-note');
  method.append(
    methodTitle,
    methodIntro,
    distance.root,
    table,
    verdict,
    methodNote
  );
  const notes = el('div');
  const sources = el('p', 'lab-note');
  root.append(
    safety,
    choices,
    tale,
    view.canvas,
    now,
    playRow,
    stepsTitle,
    steps,
    span,
    method,
    notes,
    sources
  );
  host.append(root);

  // ── la mesure de 1769 ──
  const gaps = {
    whole: gapOf1769('whole'),
    inside: gapOf1769('inside'),
  };
  const measured = (measure: (typeof MEASURES)[number]): number =>
    MEASURED_1769[measure].vardo - MEASURED_1769[measure].tahiti;

  function paintMethod(): void {
    const auKm = distance.get() * MILLION;
    const millions = distance
      .get()
      .toLocaleString(intlLocale(), { maximumFractionDigits: 1 });
    distance.setText(
      t('transit.method.slider', { n: millions }),
      t('transit.method.slider', { n: millions })
    );
    const head = el('tr');
    for (const key of ['what', 'measured', 'computed'] as const) {
      const cell = el('th', undefined, t(`transit.method.col.${key}`));
      cell.scope = 'col';
      head.append(cell);
    }
    let hit: string | null = null;
    table.replaceChildren(
      head,
      ...MEASURES.map((measure) => {
        const gap = gaps[measure](auKm);
        const row = el('tr');
        const name = el('th', undefined, t(`transit.method.${measure}`));
        name.scope = 'row';
        const close = Math.abs(gap - measured(measure)) < MATCH_S;
        if (close) hit = t(`transit.method.${measure}`);
        const computed = el('td', undefined, spanText(gap));
        if (close) computed.className = 'lab-transit-hit';
        row.append(
          name,
          el('td', undefined, spanText(measured(measure))),
          computed
        );
        return row;
      })
    );
    const [low, high] = MEASURES.map(
      (measure) => gaps[measure](auKm) - measured(measure)
    );
    verdict.textContent = hit
      ? t('transit.method.hit', { n: millions, what: hit })
      : t(
          low! > 0 && high! > 0
            ? 'transit.method.tooNear'
            : low! < 0 && high! < 0
              ? 'transit.method.tooFar'
              : 'transit.method.between'
        );
  }

  // ── le passage choisi ──
  const option = (value: string, text: string): HTMLOptionElement => {
    const o = el('option', undefined, text);
    o.value = value;
    return o;
  };
  const group = (
    label: string,
    options: readonly HTMLOptionElement[]
  ): HTMLOptGroupElement => {
    const g = el('optgroup');
    g.label = label;
    g.append(...options);
    return g;
  };
  const known = (): TransitPlace[] => [
    ...HISTORIC.map((id) => namedPlace(id)),
    ...cities,
  ];
  const placeGroups = (): HTMLOptGroupElement[] => [
    group(
      t('transit.places.history'),
      HISTORIC.map((id) => option(id, namedPlace(id).name))
    ),
    ...(cities.length
      ? [
          group(
            t('transit.places.cities'),
            cities.map((c) => option(c.id, c.name))
          ),
        ]
      : []),
  ];
  const writeChoices = (): void => {
    which.caption.textContent = t('transit.which');
    which.select.replaceChildren(
      ...TRANSIT_PLANETS.map((planet) =>
        group(
          planet === 'earth'
            ? t('transit.group.earth')
            : bodyDisplayName(planet),
          SUN_TRANSITS.filter((item) => item.planet === planet).map((item) =>
            option(
              item.id,
              `${bodyDisplayName(planet)}, ${dayText(item.middleMs)}`
            )
          )
        )
      )
    );
    which.select.value = transit.id;
    const fromMars = transit.from === 'mars';
    where.label.hidden = against.label.hidden = fromMars;
    where.caption.textContent = t('transit.from');
    where.select.replaceChildren(
      option('', t('transit.centre')),
      ...placeGroups()
    );
    where.select.value = place?.id ?? '';
    against.caption.textContent = t('transit.compare');
    against.select.replaceChildren(
      option('', t('transit.compare.none')),
      ...placeGroups()
    );
    against.select.value = other?.id ?? '';
  };

  const writeSteps = (): void => {
    const [mine, theirs] = view.contacts();
    const rows = [
      ['first', mine.first],
      ['second', mine.second],
      ['middle', mine.middle],
      ['third', mine.third],
      ['fourth', mine.fourth],
    ] as const;
    stepsTitle.textContent = t('transit.steps');
    steps.replaceChildren(
      ...rows
        .filter((row): row is [(typeof row)[0], number] => row[1] !== null)
        .map(([key, ms]) => {
          const item = el('li');
          const button = el('button', 'lab-link');
          button.type = 'button';
          button.textContent = [
            clockText(place, ms),
            t(`transit.step.${key}`),
            !view.isUp(ms) && t('transit.step.night'),
          ]
            .filter(Boolean)
            .join(' · ');
          button.addEventListener('click', () => {
            setPlaying(false);
            share = view.shareOf(ms);
            paint();
            getAnnouncer().announce(view.story(), 'lab-transit');
          });
          item.append(button);
          return item;
        })
    );
    const own = transitSeconds(mine, 'whole');
    const second = theirs && transitSeconds(theirs, 'whole');
    span.textContent =
      own === null
        ? t('transit.missed')
        : second !== null && place && other
          ? t('transit.spanBoth', {
              place: place.name,
              span: spanText(own),
              other: other.name,
              span2: spanText(second),
            })
          : t('transit.spanOne', { span: spanText(own) });
  };

  function paint(): void {
    view.seek(share);
    time.set(Math.round(share * STEPS));
    time.setText(
      t('transit.time', { time: clockText(place, view.atMs) }),
      view.story()
    );
    now.textContent = view.story();
  }

  function restart(): void {
    setPlaying(false);
    view.show({ transit, place, other });
    share = view.shareOf(view.atMs);
    tale.textContent = t(
      STORIES[transit.id] ??
        (transit.planet === 'earth'
          ? 'transit.story.earth'
          : transit.middleMs > ctx.om.simulationDate.getTime()
            ? 'transit.story.ahead'
            : 'transit.story.past'),
      {
        planet: transitPlanetName(transit.planet),
        day: dayText(transit.middleMs),
      }
    );
    writeChoices();
    writeSteps();
    paint();
  }

  const tick = (ms: number): void => {
    share = Math.min(1, share + Math.min(0.1, (ms - last) / 1000) / PLAY_S);
    last = ms;
    paint();
    if (share >= 1) setPlaying(false);
    else if (playing) frame = requestAnimationFrame(tick);
  };
  function setPlaying(on: boolean): void {
    cancelAnimationFrame(frame);
    // Moins de mouvement demandé : le bouton avance d'une étape, le curseur fait le reste.
    if (on && prefersReducedMotion()) {
      on = false;
      share = Math.min(1, share + 0.1);
      paint();
    }
    playing = on;
    play.textContent = t(on ? 'lab.o.pause' : 'transit.play');
    if (on) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  play.addEventListener('click', () => {
    if (!playing && share >= 0.999) share = 0;
    setPlaying(!playing);
  });
  which.select.addEventListener('change', () => {
    transit = sunTransit(which.select.value) ?? transit;
    if (transit.from === 'mars') place = other = null;
    restart();
  });
  where.select.addEventListener('change', () => {
    place = known().find(({ id }) => id === where.select.value) ?? null;
    restart();
  });
  against.select.addEventListener('change', () => {
    other = known().find(({ id }) => id === against.select.value) ?? null;
    restart();
  });

  const writeFixed = (): void => {
    safety.textContent = t('transit.safety');
    methodTitle.textContent = t('transit.method.title');
    methodIntro.textContent = t('transit.method.intro');
    methodNote.textContent = t('transit.method.note', {
      real: (AU_KM / MILLION).toLocaleString(intlLocale(), {
        maximumFractionDigits: 1,
      }),
      a: formatWhole(auFromGap(gaps.whole, measured('whole')) / MILLION),
      b: formatWhole(auFromGap(gaps.inside, measured('inside')) / MILLION),
    });
    notes.replaceChildren(
      assumptions([
        'transit.a.times',
        'transit.a.future',
        'transit.a.size',
        'transit.a.spots',
        'transit.a.air',
      ])
    );
    sources.replaceChildren(
      `${t('transit.sources')} `,
      link(NASA_TRANSITS.venus, 'NASA (1)'),
      ', ',
      link(NASA_TRANSITS.mercury, 'NASA (2)'),
      `. ${t('transit.sources1769')} `,
      link(SOURCES_1769.hell.url, SOURCES_1769.hell.by),
      ', ',
      link(SOURCES_1769.cook.url, SOURCES_1769.cook.by),
      '.'
    );
  };

  writeFixed();
  paintMethod();
  restart();
  setPlaying(false);

  void fetch('/assets/buildings/index.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((json: unknown) => {
      if (disposed) return;
      cities = parseBuildingSetIndex(json)
        .sets.filter((set) => set.body === 'earth')
        .map(({ id, centreLonLat: c, bboxLonLat: b }) => ({
          id,
          name: t(`bi.cities.name.${id}` as MessageKey),
          lon: c ? c[0] : (b[0] + b[2]) / 2,
          lat: c ? c[1] : (b[1] + b[3]) / 2,
          zone: cityZone(id),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, intlLocale()));
      writeChoices();
    })
    // Sans la liste des villes, les lieux de l'histoire suffisent.
    .catch(() => undefined);

  return {
    setBodies: () => undefined,
    refresh() {
      cities = cities.map((c) => ({
        ...c,
        name: t(`bi.cities.name.${c.id}` as MessageKey),
      }));
      const again = (p: TransitPlace | null): TransitPlace | null =>
        known().find(({ id }) => id === p?.id) ?? null;
      place = again(place);
      other = again(other);
      writeFixed();
      paintMethod();
      restart();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      view.dispose();
      root.remove();
    },
  };
}

export { mount };
