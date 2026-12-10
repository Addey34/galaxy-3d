/**
 * EXPÉRIENCE « PROFILS ATMOSPHÉRIQUES » (GAL-ATMOSPHERE-SCIENCE-002) : l'état interactif et la présentation. Le calcul est
 * dans `core/atmosphereExplorer` et `core/atmosphereChart` (testés), le dessin dans `ui/labAtmosphereChart`, les composants
 * dans `ui/labShared`. Aucune donnée n'est ajoutée : les deux profils sont ceux que la fiche lit déjà
 * (`config/atmosphereProfiles`, Galileo sur Jupiter, HASI sur Titan), chargés à la demande et retenus par ce module.
 *
 * Trois choses ne se mélangent jamais à l'écran :
 *   - un échantillon PUBLIÉ (toute lecture rend l'index d'un échantillon, rien n'est interpolé) ;
 *   - sa NATURE, dite avec lui : profil de l'entrée réduit par l'équipe, descente AJUSTÉE à l'adiabatique sèche (Jupiter, la
 *     source dit que ce ne sont pas des points mesurés), descente mesurée (Titan), lecture au sol ;
 *   - un SCHÉMA : la colonne colorée et la lecture animée sont des dessins, dits tels. La lecture avance à vitesse d'AFFICHAGE
 *     constante le long de l'axe choisi : elle ne porte ni durée ni trajectoire de la sonde.
 *
 * Deux modes. Le PROFIL d'un monde (axe vertical au choix : altitude ou pression logarithmique ; curseur sur les échantillons ;
 * clic ou toucher sur le schéma ; repères ; tableau des échantillons voisins) et la COMPARAISON à pression égale, la seule
 * grandeur qui a le même sens sur les deux mondes : l'altitude de Jupiter se compte depuis le niveau de 1 bar (il n'a pas de
 * sol), celle de Titan depuis le sol, et la comparaison ne les met jamais côte à côte sans le dire.
 *
 * Cycle de vie : la seule animation est la lecture (`requestAnimationFrame`), arrêtée à la pause, à la fin du profil, à chaque
 * changement de monde, de mode ou de fenêtre, et à `dispose`. Les profils sont chargés une fois par instance ; une réponse
 * tardive d'un rendu abandonné est ignorée (jeton).
 */
import './labAtmosphere.css';
import {
  ATMOSPHERE_WORLDS,
  loadAtmosphereProfile,
} from '@/config/atmosphereProfiles';
import { rampColor } from '@/core/atmosphereChart';
import {
  adjustedBelowKm,
  type AtmosphereProfile,
} from '@/core/atmosphereProfile';
import {
  buildSeries,
  commonPressureRange,
  compareAtPressure,
  fractionOfPressure,
  indexAtProgress,
  landmarks,
  pressureAtFraction,
  progressOf,
  tableWindow,
  type PressureLocation,
  type SampleNature,
  type Series,
  type SeriesPoint,
  type VerticalAxis,
} from '@/core/atmosphereExplorer';
import { formatIsoDay } from '@/core/dateText';
import { getLocale, intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { safeExternalUrl } from '@/utils/safeUrl';
import { getAnnouncer } from './announcer';
import {
  formatAltitude,
  formatHeight,
  formatKelvin,
  formatPressure,
  num,
} from './atmosphereFormat';
import { setCitationText } from './citationLinks';
import {
  drawCompareChart,
  drawProfileChart,
  type CompareChart,
  type ProfileChart,
} from './labAtmosphereChart';
import {
  assumptions,
  createSlider,
  el,
  prefersReducedMotion,
  showInSceneButton,
  type LabExperimentModule,
  type LabInstance,
  type Slider,
} from './labShared';

/** La durée d'AFFICHAGE de la lecture, du haut au bas du schéma. Un réglage d'écran, jamais une durée de mission. */
export const PLAY_SECONDS = 24;
/** Les lignes du tableau des échantillons voisins. */
const TABLE_ROWS = 9;
const SOURCE_HOSTS: ReadonlySet<string> = new Set(['atmos.nmsu.edu']);

type World = (typeof ATMOSPHERE_WORLDS)[number];
type Mode = 'profile' | 'compare';

interface Entry {
  readonly name: World;
  readonly profile: AtmosphereProfile;
  readonly series: Series;
}

const isWorld = (name: string | undefined): name is World =>
  (ATMOSPHERE_WORLDS as readonly string[]).includes(name ?? '');

let instanceCounter = 0;

const dateOf = (iso: string): string =>
  formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());

const percent = (fraction: number): string =>
  fraction < 0.001
    ? `< ${new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 1 }).format(0.001)}`
    : new Intl.NumberFormat(intlLocale(), {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(fraction);

const natureText = (nature: SampleNature): string =>
  t(`lab.a.nature.${nature}`);

/** L'altitude d'un point, dite avec son référentiel : signée depuis le niveau de 1 bar, hauteur depuis le sol. */
function altitudeText(series: Series, point: SeriesPoint): string {
  if (series.reference === 'surface')
    return point.nature === 'surface'
      ? t('bi.atmosphere.ground')
      : formatHeight(point.altitudeKm);
  return formatAltitude(point.altitudeKm);
}

const altitudeLabel = (series: Series): string =>
  t(
    series.reference === 'surface'
      ? 'lab.a.altitude.ground'
      : 'lab.a.altitude.bar1'
  );

function readoutRows(
  series: Series,
  point: SeriesPoint
): { label: string; value: string; nature?: SampleNature }[] {
  return [
    { label: altitudeLabel(series), value: altitudeText(series, point) },
    {
      label: t('bi.atmosphere.pressure'),
      value: formatPressure(point.pressureBar),
    },
    {
      label: t('bi.atmosphere.temperature'),
      value: formatKelvin(point.temperatureK),
    },
    {
      label: t('lab.a.nature'),
      value: natureText(point.nature),
      nature: point.nature,
    },
  ];
}

function readoutList(
  series: Series,
  point: SeriesPoint,
  className = 'lab-atmo-readout'
): HTMLElement {
  const list = el('dl', className);
  for (const row of readoutRows(series, point)) {
    const group = el('div', 'lab-atmo-row');
    group.append(el('dt', undefined, row.label));
    const value = el('dd', undefined, row.value);
    if (row.nature) value.dataset['nature'] = row.nature;
    group.append(value);
    list.append(group);
  }
  return list;
}

const announce = (text: string): void =>
  getAnnouncer().announce(text, 'lab-atmo');

export const mount: LabExperimentModule['mount'] = (
  host,
  ctx,
  bodies
): LabInstance => {
  const uid = `lab-atmo-${++instanceCounter}`;
  const root = el('div', 'lab-atmo');
  host.append(root);

  let disposed = false;
  let renderToken = 0;
  let mode: Mode = 'profile';
  let world: World = (bodies.find(isWorld) ?? ATMOSPHERE_WORLDS[0]) as World;
  let axis: VerticalAxis = 'altitude';
  let view: 'all' | 'lower' = 'all';
  let index = 0;
  let pressure = 1;
  const entries = new Map<World, Entry>();
  /** Ce que le rendu courant doit défaire : la lecture animée, surtout. */
  let teardown: (() => void)[] = [];

  const toolbar = el('div', 'lab-atmo-toolbar');
  const stage = el('div', 'lab-atmo-stage');
  root.append(toolbar, stage);

  // ---- le chargement : un profil à la fois, retenu
  const entryOf = async (name: World): Promise<Entry | null> => {
    const known = entries.get(name);
    if (known) return known;
    const answer = await loadAtmosphereProfile(name);
    if (!answer || answer.kind !== 'profile') return null;
    const entry: Entry = {
      name,
      profile: answer.profile,
      series: buildSeries(answer.profile),
    };
    entries.set(name, entry);
    return entry;
  };

  const release = (): void => {
    for (const undo of teardown) undo();
    teardown = [];
  };

  // ---- la barre : le monde, ou la comparaison
  const renderToolbar = (): void => {
    const group = el('div', 'lab-atmo-segment');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t('lab.a.worlds'));
    const button = (
      id: string,
      text: string,
      pressed: boolean,
      onClick: () => void
    ): HTMLButtonElement => {
      const b = el('button', 'lab-atmo-toggle', text);
      b.type = 'button';
      b.dataset['focusId'] = id;
      b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', onClick);
      return b;
    };
    for (const name of ATMOSPHERE_WORLDS)
      group.append(
        button(
          `world-${name}`,
          bodyDisplayName(name),
          mode === 'profile' && world === name,
          () => {
            mode = 'profile';
            world = name;
            index = 0;
            void render();
          }
        )
      );
    group.append(
      button('compare', t('lab.a.compare'), mode === 'compare', () => {
        mode = 'compare';
        void render();
      })
    );
    toolbar.replaceChildren(group);
  };

  const withFocusKept = (draw: () => void): void => {
    const active = document.activeElement;
    const id =
      active instanceof HTMLElement && root.contains(active)
        ? active.dataset['focusId']
        : undefined;
    draw();
    if (id)
      root
        .querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(id)}"]`)
        ?.focus();
  };

  const render = async (): Promise<void> => {
    const token = ++renderToken;
    release();
    withFocusKept(renderToolbar);
    const names: World[] =
      mode === 'compare' ? [...ATMOSPHERE_WORLDS] : [world];
    const cached = names.map((n) => entries.get(n));
    const ready = (found: (Entry | undefined | null)[]): found is Entry[] =>
      found.every((e) => !!e);
    let found: (Entry | undefined | null)[] = cached;
    if (!ready(cached)) {
      stage.textContent = t('lab.a.loading');
      stage.setAttribute('aria-busy', 'true');
      found = await Promise.all(names.map((n) => entryOf(n)));
      if (disposed || token !== renderToken) return;
      stage.removeAttribute('aria-busy');
    }
    if (!ready(found)) {
      stage.replaceChildren(el('p', 'lab-note', t('lab.a.loadFailed')));
      announce(t('lab.a.loadFailed'));
      return;
    }
    withFocusKept(() => {
      if (mode === 'compare')
        renderCompare(found[0] as Entry, found[1] as Entry);
      else renderProfile(found[0] as Entry);
    });
    ctx.refreshFollow?.();
  };

  // ==========================================================================================================
  // Le profil d'un monde
  // ==========================================================================================================
  function renderProfile(entry: Entry): void {
    const { series, profile } = entry;
    const lowerFrom = series.gaps.at(-1)?.toIndex ?? null;
    if (view === 'lower' && lowerFrom === null) view = 'all';
    const fromIndex = view === 'lower' && lowerFrom !== null ? lowerFrom : 0;
    const last = series.points.length - 1;
    index = Math.min(last, Math.max(fromIndex, index));

    const chart: ProfileChart = drawProfileChart({
      series,
      axis,
      fromIndex,
      uid,
      ariaLabel: t('lab.a.chartLabel', {
        body: bodyDisplayName(entry.name),
        other: t(
          axis === 'altitude' ? 'lab.a.word.pressure' : 'lab.a.word.altitude'
        ),
        n: num(index + 1),
        total: num(series.points.length),
      }),
    });

    // ---- ce qui dit d'où vient le profil
    const place = {
      min: num(profile.latitudeDeg.min, 1),
      max: num(profile.latitudeDeg.max, 1),
      date: dateOf(
        profile.segments.find((s) => s.kind === 'entry')?.start ??
          profile.bundle.retrieved
      ),
    };
    const local = el(
      'p',
      'lab-note',
      profile.surface
        ? t('bi.atmosphere.localTitan', {
            ...place,
            low: num(profile.surface.temperatureRangeK[0], 1),
            high: num(profile.surface.temperatureRangeK[1], 1),
          })
        : t('bi.atmosphere.local', place)
    );

    // ---- la figure : le schéma, sa légende, et ce qui dit que la colonne est un schéma
    const figure = el('figure', 'lab-atmo-figure');
    figure.append(chart.svg);
    const caption = el('figcaption', 'lab-atmo-caption');
    caption.append(el('p', 'lab-atmo-schematic', t('lab.a.columnNote')));
    const ramp = el('span', 'lab-atmo-ramp');
    ramp.style.background = `linear-gradient(to right, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map(rampColor).join(', ')})`;
    ramp.setAttribute('aria-hidden', 'true');
    const legend = el('p', 'lab-atmo-legend');
    legend.append(
      ramp,
      document.createTextNode(
        t('lab.a.legend.range', {
          cold: `${num(series.minTemperatureK)}\u00a0K`,
          hot: `${num(series.maxTemperatureK)}\u00a0K`,
        })
      )
    );
    caption.append(legend);
    const lines = el('ul', 'lab-atmo-keys');
    lines.append(el('li', undefined, t('lab.a.legend.solid')));
    if (series.points.some((p) => p.nature === 'fitted'))
      lines.append(el('li', 'lab-atmo-key--dashed', t('lab.a.legend.dashed')));
    if (series.gaps.length > 0)
      lines.append(el('li', 'lab-atmo-key--gap', t('lab.a.legend.gap')));
    caption.append(lines);
    figure.append(caption);

    // ---- les réglages
    const toggles = el('div', 'lab-atmo-options');
    const choice = <T extends string>(
      groupLabel: string,
      id: string,
      items: readonly { value: T; text: string; disabled?: boolean }[],
      current: T,
      pick: (value: T) => void
    ): HTMLElement => {
      const wrap = el('div', 'lab-atmo-option');
      wrap.append(el('span', 'lab-atmo-option-label', groupLabel));
      const group = el('div', 'lab-atmo-segment');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', groupLabel);
      for (const item of items) {
        const b = el('button', 'lab-atmo-toggle', item.text);
        b.type = 'button';
        b.dataset['focusId'] = `${id}-${item.value}`;
        b.disabled = item.disabled === true;
        b.setAttribute('aria-pressed', String(item.value === current));
        b.addEventListener('click', () => pick(item.value));
        group.append(b);
      }
      wrap.append(group);
      return wrap;
    };
    toggles.append(
      choice(
        t('lab.a.axis'),
        'axis',
        [
          { value: 'altitude', text: t('lab.a.axis.altitude') },
          { value: 'pressure', text: t('lab.a.axis.pressure') },
        ] as const,
        axis,
        (value) => {
          axis = value;
          void render();
        }
      )
    );
    if (lowerFrom !== null)
      toggles.append(
        choice(
          t('lab.a.view'),
          'view',
          [
            { value: 'all', text: t('lab.a.view.all') },
            { value: 'lower', text: t('lab.a.view.lower') },
          ] as const,
          view,
          (value) => {
            view = value;
            void render();
          }
        )
      );

    // ---- la lecture : curseur, pas, lecture animée
    const readout = el('div', 'lab-atmo-readout-host');
    const published = el('p', 'lab-atmo-published', t('lab.a.published'));
    const tableBody = el('tbody');
    const tableDetails = el('details', 'lab-atmo-table');
    const marks: { index: number; button: HTMLButtonElement }[] = [];

    function select(next: number, options: { announce?: boolean } = {}): void {
      const clamped = Math.min(last, Math.max(fromIndex, next));
      index = clamped;
      const point = series.points[clamped] as SeriesPoint;
      chart.setSelected(clamped);
      readout.replaceChildren(readoutList(series, point));
      slider.set(clamped);
      slider.setText(
        `${t('lab.a.position')} · ${t('lab.a.sampleOf', { n: num(clamped + 1), total: num(series.points.length) })}`,
        t('lab.a.positionValue', {
          n: num(clamped + 1),
          total: num(series.points.length),
          altitude: altitudeText(series, point),
          pressure: formatPressure(point.pressureBar),
        })
      );
      for (const m of marks) {
        const active = m.index === clamped;
        m.button.classList.toggle('is-active', active);
        if (active) m.button.setAttribute('aria-current', 'true');
        else m.button.removeAttribute('aria-current');
      }
      if (tableDetails.open) renderTable();
      if (options.announce)
        announce(
          t('lab.a.announce', {
            n: num(clamped + 1),
            total: num(series.points.length),
            altitude: altitudeText(series, point),
            pressure: formatPressure(point.pressureBar),
            temperature: formatKelvin(point.temperatureK),
          })
        );
    }

    const slider: Slider = createSlider({
      min: fromIndex,
      max: last,
      step: 1,
      value: index,
      onInput: (value) => {
        pause();
        select(value);
      },
      onChange: (value) => select(value, { announce: true }),
    });
    slider.input.addEventListener('keydown', (event) => {
      if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
      event.preventDefault();
      pause();
      select(index + (event.key === 'PageDown' ? 10 : -10), { announce: true });
    });
    slider.input.dataset['focusId'] = 'slider';

    const stepper = el('div', 'lab-atmo-steps');
    const step = (
      text: string,
      delta: number,
      id: string
    ): HTMLButtonElement => {
      const b = el('button', 'lab-button', text);
      b.type = 'button';
      b.dataset['focusId'] = id;
      b.addEventListener('click', () => {
        pause();
        select(index + delta, { announce: true });
      });
      return b;
    };

    // La lecture animée : à vitesse d'AFFICHAGE constante le long de l'axe, jamais une durée de mission.
    const reduced = prefersReducedMotion();
    const playButton = el('button', 'lab-button lab-button--primary');
    playButton.type = 'button';
    playButton.dataset['focusId'] = 'play';
    let playing = false;
    let frame = 0;
    let started = 0;
    let startProgress = 0;
    const setPlayText = (): void => {
      playButton.textContent = playing
        ? t('lab.a.pause')
        : index >= last
          ? t('lab.a.replay')
          : t('lab.a.play');
      playButton.setAttribute('aria-pressed', String(playing));
    };
    function pause(options: { announce?: boolean } = {}): void {
      if (!playing) return;
      playing = false;
      cancelAnimationFrame(frame);
      setPlayText();
      if (options.announce) select(index, { announce: true });
    }
    const tick = (now: number): void => {
      if (!playing) return;
      const progress = Math.min(
        1,
        startProgress + (now - started) / 1000 / PLAY_SECONDS
      );
      const next = indexAtProgress(series, axis, progress, fromIndex);
      if (next !== index) select(next);
      if (progress >= 1) pause({ announce: true });
      else frame = requestAnimationFrame(tick);
    };
    playButton.addEventListener('click', () => {
      if (reduced) return;
      if (playing) {
        pause({ announce: true });
        return;
      }
      startProgress =
        index >= last ? 0 : progressOf(series, axis, index, fromIndex);
      if (index >= last) select(fromIndex);
      started = performance.now();
      playing = true;
      setPlayText();
      frame = requestAnimationFrame(tick);
    });
    teardown.push(() => {
      playing = false;
      cancelAnimationFrame(frame);
    });
    if (reduced) {
      playButton.disabled = true;
      playButton.title = t('lab.a.noMotion');
    }
    stepper.append(
      step(`↑ ${t('lab.a.step.prev')}`, -1, 'prev'),
      step(`↓ ${t('lab.a.step.next')}`, 1, 'next'),
      playButton
    );
    const playNote = el(
      'p',
      'lab-note',
      reduced
        ? t('lab.a.noMotion')
        : t('lab.a.playNote', { seconds: String(PLAY_SECONDS) })
    );

    // ---- clic, toucher ou glisser de la souris sur le schéma : l'échantillon le plus proche de la hauteur
    let dragging = false;
    const pick = (event: PointerEvent): void => {
      const found = chart.indexAtClientY(event.clientY);
      if (found === null) return;
      pause();
      select(found);
    };
    chart.svg.addEventListener('pointerdown', (event) => {
      dragging = event.pointerType !== 'touch';
      pick(event);
    });
    chart.svg.addEventListener('pointermove', (event) => {
      if (dragging && event.buttons === 1) pick(event);
    });
    chart.svg.addEventListener('pointerup', () => {
      dragging = false;
      select(index, { announce: true });
    });
    chart.svg.addEventListener('pointercancel', () => {
      dragging = false;
    });

    // ---- les repères : des sauts vers des échantillons dérivés des données, sans nom de couche
    const marksBox = el('div', 'lab-atmo-marks');
    marksBox.append(el('h4', 'lab-atmo-subhead', t('lab.a.landmarks')));
    const markList = el('div', 'lab-atmo-mark-list');
    for (const mark of landmarks(series)) {
      if (mark.index < fromIndex) continue;
      const names = mark.kinds.flatMap((kind) =>
        kind === 'pressure'
          ? mark.referenceBar.map((bar) =>
              t('lab.a.mark.pressure', { pressure: formatPressure(bar) })
            )
          : [t(`lab.a.mark.${kind}`)]
      );
      const b = el('button', 'lab-atmo-mark-button', names.join(' · '));
      b.type = 'button';
      b.dataset['focusId'] = `mark-${mark.index}`;
      b.addEventListener('click', () => {
        pause();
        select(mark.index, { announce: true });
      });
      marks.push({ index: mark.index, button: b });
      markList.append(b);
    }
    marksBox.append(markList, el('p', 'lab-note', t('lab.a.markNote')));

    // ---- les intervalles sans échantillon, dits
    const gapNotes = series.gaps
      .filter((gap) => gap.toIndex > fromIndex)
      .map((gap) => {
        const point = (i: number): SeriesPoint =>
          series.points[i] as SeriesPoint;
        return el(
          'p',
          'lab-note lab-atmo-gapnote',
          t('lab.a.gapNote', {
            upper: altitudeText(series, point(gap.fromIndex)),
            lower: altitudeText(series, point(gap.toIndex)),
          })
        );
      });

    // ---- le tableau accessible : les échantillons voisins, chacun sélectionnable
    tableDetails.append(el('summary', undefined, t('lab.a.table')));
    const table = el('table', 'lab-atmo-grid-table');
    table.append(el('caption', undefined, t('lab.a.tableCaption')));
    const headRow = el('tr');
    for (const text of [
      t('lab.a.col.n'),
      altitudeLabel(series),
      t('bi.atmosphere.pressure'),
      t('bi.atmosphere.temperature'),
      t('lab.a.col.nature'),
    ]) {
      const th = el('th', undefined, text);
      th.scope = 'col';
      headRow.append(th);
    }
    const thead = el('thead');
    thead.append(headRow);
    table.append(thead, tableBody);
    const tableWrap = el('div', 'lab-atmo-table-wrap');
    tableWrap.append(table);
    tableDetails.append(tableWrap);
    function renderTable(): void {
      const hadFocus = tableBody.contains(document.activeElement);
      const [from, to] = tableWindow(series.points.length, index, TABLE_ROWS);
      tableBody.replaceChildren();
      for (let i = from; i < to; i++) {
        const point = series.points[i] as SeriesPoint;
        const tr = el('tr');
        if (i === index) {
          tr.classList.add('is-selected');
          tr.setAttribute('aria-current', 'true');
        }
        const first = el('th');
        first.scope = 'row';
        const b = el('button', 'lab-atmo-row-button', num(i + 1));
        b.type = 'button';
        b.dataset['index'] = String(i);
        b.setAttribute('aria-label', t('lab.a.row.select', { n: num(i + 1) }));
        b.addEventListener('click', () => {
          pause();
          select(i, { announce: true });
        });
        first.append(b);
        tr.append(first);
        for (const text of [
          altitudeText(series, point),
          formatPressure(point.pressureBar),
          formatKelvin(point.temperatureK),
          natureText(point.nature),
        ])
          tr.append(el('td', undefined, text));
        tableBody.append(tr);
      }
      if (hadFocus)
        tableBody
          .querySelector<HTMLElement>(`button[data-index="${index}"]`)
          ?.focus();
    }
    tableDetails.addEventListener('toggle', () => {
      if (tableDetails.open) renderTable();
    });

    // ---- d'où viennent les échantillons, et ce que le profil ne dit pas
    const sources = el('details', 'lab-atmo-sources');
    sources.append(el('summary', undefined, t('lab.a.sourceTitle')));
    const citation = el('p', 'lab-atmo-citation');
    setCitationText(
      citation,
      t('bi.atmosphere.citation', {
        authors: profile.bundle.authors,
        year: String(profile.bundle.year),
        title: profile.bundle.title,
        doi: profile.bundle.doi,
        reference: profile.reference.text,
        date: dateOf(profile.bundle.retrieved),
      }),
      [profile.bundle.doi]
    );
    const products = el('ul', 'lab-atmo-products');
    const productItem = (
      key: 'lab.a.src.segment' | 'lab.a.src.surface',
      kind: string,
      product: string,
      url: string
    ): void => {
      const li = el('li');
      const href = safeExternalUrl(url, SOURCE_HOSTS);
      const [before = '', after = ''] = t(key, {
        kind,
        product: '\u0000',
      }).split('\u0000');
      li.append(document.createTextNode(before));
      if (href) {
        const a = el('a', undefined, product);
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        li.append(a);
      } else li.append(document.createTextNode(product));
      li.append(document.createTextNode(after));
      products.append(li);
    };
    const seen = new Set<SampleNature>();
    for (const segment of profile.segments) {
      const nature: SampleNature =
        segment.kind === 'entry'
          ? 'entry'
          : segment.method !== undefined
            ? 'fitted'
            : 'descent';
      seen.add(nature);
      productItem(
        'lab.a.src.segment',
        natureText(nature),
        segment.product,
        segment.url
      );
    }
    for (const product of profile.surface?.products ?? [])
      productItem(
        'lab.a.src.surface',
        natureText('surface'),
        product.product,
        product.url
      );
    sources.append(citation, products);
    const fittedBelow = adjustedBelowKm(profile);

    const notes = assumptions([
      'lab.a.assume.local',
      'lab.a.assume.refs',
      fittedBelow === null
        ? 'lab.a.assume.titan'
        : {
            key: 'lab.a.assume.fitted',
            vars: { altitude: formatAltitude(fittedBelow) },
          },
      'lab.a.assume.colour',
      'lab.a.assume.time',
      'lab.a.assume.layers',
    ]);

    const links = el('div', 'lab-links');
    for (const name of ATMOSPHERE_WORLDS)
      links.append(showInSceneButton(name, ctx.showBody));

    const side = el('div', 'lab-atmo-side');
    side.append(
      readout,
      published,
      slider.root,
      stepper,
      playNote,
      toggles,
      marksBox
    );
    const main = el('div', 'lab-atmo-main');
    main.append(figure, side);
    stage.replaceChildren(
      local,
      main,
      ...gapNotes,
      tableDetails,
      sources,
      notes,
      links
    );
    select(index);
    setPlayText();
  }

  // ==========================================================================================================
  // La comparaison à pression égale
  // ==========================================================================================================
  function renderCompare(first: Entry, second: Entry): void {
    const range = commonPressureRange(first.series, second.series);
    if (range === null) {
      stage.replaceChildren(el('p', 'lab-note', t('lab.a.unavailable')));
      return;
    }
    pressure = Math.min(range[1], Math.max(range[0], pressure));
    const chart: CompareChart = drawCompareChart({
      first: first.series,
      second: second.series,
      firstName: bodyDisplayName(first.name),
      secondName: bodyDisplayName(second.name),
      range,
      ariaLabel: t('lab.a.cmp.chartLabel'),
    });
    const figure = el('figure', 'lab-atmo-figure');
    figure.append(chart.svg);
    const legend = el('ul', 'lab-atmo-keys');
    for (const [className, entry, shape] of [
      ['lab-atmo-key--a', first, '●'],
      ['lab-atmo-key--b', second, '■'],
    ] as const) {
      const li = el('li', className);
      li.append(
        el('span', 'lab-atmo-key-shape', shape),
        document.createTextNode(` ${bodyDisplayName(entry.name)}`)
      );
      legend.append(li);
    }
    const caption = el('figcaption', 'lab-atmo-caption');
    caption.append(legend);
    figure.append(caption);

    const intro = el('p', 'lab-note', t('lab.a.cmp.intro'));
    const rangeNote = el(
      'p',
      'lab-note',
      t('lab.a.cmp.range', {
        low: formatPressure(range[0]),
        high: formatPressure(range[1]),
      })
    );
    const cards = el('div', 'lab-atmo-cards');
    const slider = createSlider({
      min: 0,
      max: 1000,
      step: 1,
      value: Math.round(fractionOfPressure(range, pressure) * 1000),
      onInput: (value) => set(pressureAtFraction(range, value / 1000), false),
      onChange: () => set(pressure, true),
    });
    slider.input.dataset['focusId'] = 'pressure';

    const describe = (entry: Entry, where: PressureLocation): HTMLElement => {
      const card = el('section', 'lab-atmo-card');
      card.append(el('h4', 'lab-atmo-subhead', bodyDisplayName(entry.name)));
      if (where.kind === 'sample') {
        const point = entry.series.points[where.index] as SeriesPoint;
        card.append(
          readoutList(
            entry.series,
            point,
            'lab-atmo-readout lab-atmo-readout--card'
          )
        );
        card.append(
          el(
            'p',
            'lab-note',
            t('lab.a.cmp.offset', { offset: percent(where.offset) })
          )
        );
      } else if (where.kind === 'gap') {
        const p = (i: number): SeriesPoint =>
          entry.series.points[i] as SeriesPoint;
        card.append(
          el(
            'p',
            'lab-atmo-absent',
            t('lab.a.cmp.gap', {
              upper: altitudeText(entry.series, p(where.gap.fromIndex)),
              lower: altitudeText(entry.series, p(where.gap.toIndex)),
            })
          )
        );
      } else card.append(el('p', 'lab-atmo-absent', t('lab.a.cmp.outside')));
      return card;
    };
    const summary = (entry: Entry, where: PressureLocation): string => {
      if (where.kind !== 'sample')
        return t('lab.a.announce.cmpNone', {
          name: bodyDisplayName(entry.name),
        });
      const point = entry.series.points[where.index] as SeriesPoint;
      return t('lab.a.announce.cmpSample', {
        name: bodyDisplayName(entry.name),
        altitude: altitudeText(entry.series, point),
        temperature: formatKelvin(point.temperatureK),
      });
    };
    function set(bar: number, speak: boolean): void {
      pressure = Math.min(range![1], Math.max(range![0], bar));
      const comparison = compareAtPressure(
        first.series,
        second.series,
        pressure
      );
      const indexOf = (where: PressureLocation): number | null =>
        where.kind === 'sample' ? where.index : null;
      chart.set(pressure, indexOf(comparison.a), indexOf(comparison.b));
      cards.replaceChildren(
        describe(first, comparison.a),
        describe(second, comparison.b)
      );
      slider.set(Math.round(fractionOfPressure(range!, pressure) * 1000));
      slider.setText(
        `${t('lab.a.cmp.slider')} · ${formatPressure(pressure)}`,
        formatPressure(pressure)
      );
      if (speak)
        announce(
          t('lab.a.announce.cmp', {
            pressure: formatPressure(pressure),
            first: summary(first, comparison.a),
            second: summary(second, comparison.b),
          })
        );
    }
    let dragging = false;
    const pick = (event: PointerEvent): void => {
      const bar = chart.pressureAtClientY(event.clientY);
      if (bar !== null) set(bar, false);
    };
    chart.svg.addEventListener('pointerdown', (event) => {
      dragging = event.pointerType !== 'touch';
      pick(event);
    });
    chart.svg.addEventListener('pointermove', (event) => {
      if (dragging && event.buttons === 1) pick(event);
    });
    chart.svg.addEventListener('pointerup', () => {
      dragging = false;
      set(pressure, true);
    });
    chart.svg.addEventListener('pointercancel', () => {
      dragging = false;
    });

    const presets = el('div', 'lab-atmo-presets');
    for (const bar of [1, 0.1, 0.001]) {
      if (bar < range[0] || bar > range[1]) continue;
      const b = el(
        'button',
        'lab-button',
        t('lab.a.cmp.go', { pressure: formatPressure(bar) })
      );
      b.type = 'button';
      b.dataset['focusId'] = `preset-${bar}`;
      b.addEventListener('click', () => set(bar, true));
      presets.append(b);
    }
    const links = el('div', 'lab-links');
    for (const name of ATMOSPHERE_WORLDS)
      links.append(showInSceneButton(name, ctx.showBody));
    const notes = assumptions([
      'lab.a.assume.local',
      'lab.a.assume.refs',
      'lab.a.assume.colour',
      'lab.a.assume.layers',
    ]);
    const side = el('div', 'lab-atmo-side');
    side.append(
      slider.root,
      presets,
      cards,
      el('p', 'lab-note lab-note--model', t('lab.a.cmp.altNote'))
    );
    const main = el('div', 'lab-atmo-main');
    main.append(figure, side);
    stage.replaceChildren(intro, rangeNote, main, notes, links);
    set(pressure, false);
  }

  // ---- l'API vers le panneau
  void render();

  return {
    setBodies(names) {
      const next = names.find(isWorld);
      if (!next || (mode === 'profile' && next === world)) return;
      mode = 'profile';
      world = next;
      index = 0;
      void render();
    },
    refresh() {
      void render();
    },
    worlds: () => (mode === 'compare' ? [...ATMOSPHERE_WORLDS] : [world]),
    dispose() {
      disposed = true;
      renderToken++;
      release();
    },
  };
};
