/**
 * LE JOURNAL DE MISSION (GAL-INSTRUMENTAL-EXPLORATION-001) : la surface. Un sujet (une sonde ou un monde), des
 * filtres par nature, une frise, une fiche de l'entrée choisie et la liste complète ; pour une sonde, ses
 * instruments, reliés aux observations que Galaxy livre. Le calcul est dans `core/missionJournal`
 * (pur, testé) ; ce fichier est un morceau DIFFÉRÉ (`ui/missionJournalOnDemand`).
 *
 * Contrats :
 *   - AUCUNE DATE ÉCRITE ICI : relevés, fiches et profils sont lus (`virtual:mission-events`,
 *     `virtual:observation-records`) ;
 *   - LA SCÈNE NE BOUGE QUE SUR DEMANDE, et une action qui la change garde ce qu'on regardait (corps, date,
 *     mode, lecture) pour le RETOUR : une puce « Revenir au journal » restitue ce contexte et rouvre le journal
 *     sur la même entrée ;
 *   - UNE RÉPONSE TARDIVE NE RÉACTIVE RIEN : un saut de date qui attend ses octets est abandonné si l'on
 *     choisit autre chose, rouvre le journal ou revient ;
 *   - LA PUCE NE PASSE SOUS AUCUNE CARTE : la mesure du relief et l'inspecteur météo, ancrés au même coin,
 *     la logent sous leur en-tête (`placeChip`) ;
 *   - UNE VISITE LANCÉE ICI CHANGE LA DATE : le retour la restitue (GAL-PRODUCT-MATURITY-002) ;
 *   - ce qui manque se dit : pas de trajectoire, pas de date, mesure exclue, archive absente.
 */
import './missionJournal.css';
import missionEvents, { undated } from 'virtual:mission-events';
import observationRecords from 'virtual:observation-records';
import tourCatalogue from 'virtual:tour-catalogue';
import { Body } from 'astronomy-engine';

import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { knownCraft } from '@/config/lateWorlds';
import {
  ensureWorlds,
  perCatalogue,
  worldReady,
} from '@/config/worldsOnDemand';
import {
  loadInstrumentIndex,
  loadSpacecraftArchive,
} from '@/config/instruments';
import {
  INSTRUMENT_OBSERVATIONS,
  PROBE_OBSERVATIONS,
} from '@/config/instrumentObservations';
import { formatDateText, formatIsoDay, LONG_DAY } from '@/core/dateText';
import { acquiredPhrase, periodKey } from '@/core/imageryProvenance';
import type { ObservationRecord } from '@/core/observationRecords';
import { EphemerisService } from '@/core/EphemerisService';
import { groupByHost, type SpacecraftArchive } from '@/core/instruments';
import {
  apparentDiameterDeg,
  lightSeconds,
  sunlightRatio,
} from '@/core/journalQuantities';
import {
  buildJournal,
  filterJournal,
  journalBodies,
  kindCounts,
  representability,
  type JournalEntry,
  type JournalKind,
  type JournalSources,
  type JournalSubject,
} from '@/core/missionJournal';
import { missionStanding } from '@/core/missions';
import { KM_PER_AU } from '@/core/ScaleService';
import { createStaleGuard } from '@/core/staleGuard';
import {
  convertDistanceKm,
  distanceDecimals,
  onUnitSystemChange,
} from '@/core/units';
import { getAnnouncer } from './announcer';
import { formatInteger } from './localNumber';
import { missionSpanText } from './missionsBlock';
import type { ObservationActions } from './observationAccess';
import type { OverlayCoordinator } from './overlayCoordinator';
import type { PublicAPI } from '@/SolarSystemApp';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { MessageKey } from '@/i18n/locales';

const SVG_NS = 'http://www.w3.org/2000/svg';
/**
 * Où « Regarder » pose la caméra, en rayons du corps. Sous le seuil du panneau d'imagerie (8) il ne suffit pas :
 * à 4 rayons la texture livrée suffit encore et aucune tuile n'est demandée (mesuré sur Titan) ; à 2,2 la
 * mosaïque et son bandeau de provenance apparaissent.
 */
const LOOK_RADII = 2.2;

export interface MissionJournalRequest {
  /** Une sonde ou un monde ; absent : le dernier sujet consulté. */
  craft?: string;
  body?: string;
}

export interface MissionJournal {
  open(request?: MissionJournalRequest): void;
  close(): void;
  isOpen(): boolean;
}

export interface MissionJournalDeps {
  api: PublicAPI;
  actions: ObservationActions;
  coordinator: OverlayCoordinator;
}

interface Return {
  body: string;
  atMs: number;
  mode: 'educ' | 'explo';
  playing: boolean;
  /** La date a été changée par le journal ou sa visite : seul ce qu'il a changé est restitué. */
  moved: boolean;
}

const CONFIGS = perCatalogue(() => flattenBodies(CELESTIAL_CONFIG));
const CRAFTS = knownCraft();
const SOURCES: JournalSources = {
  events: missionEvents,
  records: observationRecords,
  links: INSTRUMENT_OBSERVATIONS,
  probes: PROBE_OBSERVATIONS,
  crafts: CRAFTS,
};
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  return node;
}

const day = (ms: number): string =>
  formatIsoDay(
    new Date(ms).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );

const INSTANT: Intl.DateTimeFormatOptions = {
  ...LONG_DAY,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
};

const instant = (ms: number): string =>
  `${formatDateText(new Date(ms), INSTANT, getLocale(), intlLocale())} UTC`;

const decimal = (value: number, digits: number): string =>
  new Intl.NumberFormat(intlLocale(), {
    maximumFractionDigits: digits,
  }).format(value);

/** Une distance dans le système d'unités choisi ; une vitesse y ajoute « par seconde ». */
const distance = (km: number): string => {
  const { value, unit } = convertDistanceKm(km);
  return `${decimal(value, distanceDecimals(value))} ${unit}`;
};
const speed = (kmPerSecond: number): string => {
  const { value, unit } = convertDistanceKm(kmPerSecond);
  return `${decimal(value, 2)} ${unit}/s`;
};

const kindText = (kind: JournalKind): string =>
  t(`journal.kind.${kind}` as MessageKey);

/** Une forme par nature, pour que la couleur ne soit jamais seule à la dire. */
function mark(kind: JournalKind): SVGElement {
  const g = svg('g', { class: `journal-mark journal-mark--${kind}` });
  switch (kind) {
    case 'launch':
      g.append(svg('path', { d: 'M0 -7 L5 5 L-5 5 Z' }));
      break;
    case 'flyby':
      g.append(svg('circle', { r: 4.5 }));
      break;
    case 'orbit-insertion':
      g.append(svg('rect', { x: -4.5, y: -4.5, width: 9, height: 9 }));
      break;
    case 'surface-contact':
      g.append(
        svg('path', { d: 'M-5 -5 L5 5 M-5 5 L5 -5', class: 'journal-cross' })
      );
      break;
    case 'perihelion':
    case 'perijove':
      g.append(svg('path', { d: 'M0 -6 L6 0 L0 6 L-6 0 Z' }));
      break;
    case 'observation':
      g.append(svg('circle', { r: 3, class: 'journal-ring' }));
      break;
  }
  return g;
}

export function setupMissionJournal(deps: MissionJournalDeps): MissionJournal {
  const { api, actions, coordinator } = deps;
  const om = api.orbitalMechanics;
  const ephemeris = new EphemerisService();
  const guard = createStaleGuard();

  let subject: JournalSubject = { type: 'craft', name: CRAFTS[0]!.name };
  const hidden = new Set<JournalKind>();
  let selectedId: string | null = null;
  let entries: JournalEntry[] = [];
  let shown: JournalEntry[] = [];
  let returnTo: Return | null = null;
  let opener: Element | null = null;
  let renderToken = 0;

  // ── Structure ────────────────────────────────────────────────────────────────────────
  const panel = el('div', 'surface surface--journal');
  panel.id = 'mission-journal';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'mission-journal-title');
  const header = el('header', 'surface-header');
  const title = el('h2', 'surface-title');
  title.id = 'mission-journal-title';
  const closeButton = el('button', 'surface-close');
  closeButton.type = 'button';
  closeButton.innerHTML =
    '<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  header.append(title, closeButton);

  const body = el('div', 'surface-body journal-body');
  const subjectLabel = el('label', 'journal-subject');
  const subjectText = el('span');
  const select = el('select', 'journal-select');
  select.id = 'journal-subject';
  subjectLabel.append(subjectText, select);
  const summary = el('p', 'journal-summary');
  const filters = el('div', 'journal-filters');
  filters.setAttribute('role', 'group');
  const rail = el('div', 'journal-rail');
  rail.setAttribute('role', 'slider');
  rail.tabIndex = 0;
  const railSvg = svg('svg', {
    width: '100%',
    height: '62',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  rail.append(railSvg);
  const nav = el('div', 'journal-nav');
  const prev = el('button', 'journal-step', '‹');
  prev.type = 'button';
  const position = el('span', 'journal-position');
  const next = el('button', 'journal-step', '›');
  next.type = 'button';
  nav.append(prev, position, next);
  const detail = el('article', 'journal-detail');
  detail.id = 'journal-detail';
  const listCaption = el('h3', 'journal-caption');
  const list = el('ol', 'journal-list');
  const gaps = el('ul', 'journal-gaps');
  const instruments = el('details', 'journal-instruments');
  const instrumentsSummary = el('summary');
  const instrumentsBody = el('div');
  instruments.append(instrumentsSummary, instrumentsBody);
  const note = el('p', 'journal-note');
  body.append(
    subjectLabel,
    summary,
    filters,
    rail,
    nav,
    detail,
    instruments,
    gaps,
    listCaption,
    list,
    note
  );
  panel.append(header, body);
  document.body.append(panel);

  // La puce de retour vit hors du panneau : elle reste quand le journal se ferme.
  const chip = el('div', 'journal-return');
  chip.hidden = true;
  const chipBack = el('button', 'journal-return-back');
  chipBack.type = 'button';
  chipBack.id = 'journal-return';
  const chipDismiss = el('button', 'journal-return-dismiss', '×');
  chipDismiss.type = 'button';
  chip.append(chipBack, chipDismiss);
  document.body.append(chip);

  /**
   * La puce est ancrée en bas à gauche, le coin des cartes de visée (`.surface--inspector`) qui la couvraient
   * aux trois tailles mesurées. Quand l'une est ouverte, la puce devient sa première ligne : plus aucune
   * géométrie à deviner, et la carte garde toutes ses commandes. Les cartes s'ouvrent et se ferment en
   * changeant une classe du `<body>` (`sm-armed`, `wi-armed`) : c'est ce fait qu'on observe.
   */
  const placeChip = (): void => {
    const header = document.querySelector(
      '.surface--inspector:not([hidden]) > .bi-header'
    );
    if (header) {
      if (header.nextElementSibling !== chip) header.after(chip);
    } else if (chip.parentElement !== document.body) document.body.append(chip);
    chip.classList.toggle('is-docked', header !== null);
  };
  new MutationObserver(placeChip).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });

  // ── Lectures de la scène ─────────────────────────────────────────────────────────────
  const coverage = (craft: string): { fromMs: number; toMs: number } | null =>
    api.horizonsEphemeris.trajectoryCoverage(craft);

  const selected = (): JournalEntry | null =>
    shown.find((e) => e.id === selectedId) ?? shown[0] ?? null;

  const astroOf = (name: string): Body | null => {
    const cfg = CONFIGS().get(name);
    if (cfg?.astroBody !== undefined) return cfg.astroBody;
    for (const [parent, config] of Object.entries(CELESTIAL_CONFIG.bodies))
      if (config.satellites && name in config.satellites)
        return CELESTIAL_CONFIG.bodies[parent]!.astroBody ?? null;
    return null;
  };

  // ── Titres ───────────────────────────────────────────────────────────────────────────
  const entryTitle = (entry: JournalEntry): string => {
    const craft = entry.craft ? bodyDisplayName(entry.craft) : '';
    const target = entry.body ? bodyDisplayName(entry.body) : '';
    switch (entry.kind) {
      case 'launch':
        return t('journal.title.launch', { craft });
      case 'flyby':
        return t('journal.title.flyby', { craft, body: target });
      case 'orbit-insertion':
        return t('journal.title.orbit', { craft, body: target });
      case 'surface-contact': {
        const kind = entry.event?.detail?.contact ?? 'touch';
        return t(`journal.title.contact.${kind}` as MessageKey, {
          craft,
          body: target,
        });
      }
      case 'perihelion':
        return t('journal.title.perihelion', { craft });
      case 'perijove':
        return t('journal.title.perijove', {
          craft,
          pj: formatInteger(entry.event?.pj ?? 0),
        });
      case 'observation': {
        const obs = entry.observation!;
        if (obs.probe)
          return t('journal.title.probe', {
            probe: t(`journal.probe.${obs.probe.probe}` as MessageKey),
            body: target,
          });
        return t(`journal.obsType.${obs.record.type}` as MessageKey, {
          body: target,
        });
      }
    }
  };

  /** Une mosaïque ou un relief se datent au MOIS (ce que leurs sources donnent), une texture à ses jours. */
  const productDate = (record: ObservationRecord, ms: number): string =>
    record.type === 'texture'
      ? day(ms)
      : new Intl.DateTimeFormat(intlLocale(), {
          year: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        }).format(ms);

  /**
   * La période d'un produit, avec la NATURE de ses bornes (`core/imageryProvenance`, la question que le
   * bandeau de surface pose) : une enveloppe d'images candidates ou une phase de mission ne sont jamais
   * écrites comme des dates d'acquisition.
   */
  const periodText = (record: ObservationRecord): string => {
    const from = productDate(record, Date.parse(record.from!));
    if (record.to === null) return t('journal.since', { from });
    const to = productDate(record, Date.parse(record.to));
    const phrase = acquiredPhrase({
      day: null,
      acquiredBasis: record.basis ?? null,
      sameMonth: from === to,
    });
    if (phrase === 'candidates' || phrase === 'mission')
      return t(
        periodKey(record.type === 'heightfield' ? 'relief' : 'imagery', phrase),
        { from, to }
      );
    return from === to ? from : t('journal.range', { from, to });
  };

  const entryDate = (entry: JournalEntry): string => {
    if (entry.atMs === null)
      return t(
        entry.observation?.record.mixed
          ? 'journal.mixedShort'
          : 'journal.undatedShort'
      );
    if (entry.observation && !entry.observation.probe)
      return periodText(entry.observation.record);
    return entry.precision === 'day' ? day(entry.atMs) : instant(entry.atMs);
  };

  /** La date d'une ligne de la liste : courte, mais qui ne fait jamais d'une borne un jour d'observation. */
  const listDate = (entry: JournalEntry): string => {
    if (entry.atMs === null) return entryDate(entry);
    const record = entry.observation?.probe
      ? undefined
      : entry.observation?.record;
    if (!record) return day(entry.atMs);
    if (record.basis && record.to !== null)
      return t(`journal.periodShort.${record.basis}` as MessageKey, {
        from: String(new Date(entry.atMs).getUTCFullYear()),
        to: String(new Date(record.to).getUTCFullYear()),
      });
    return productDate(record, entry.atMs);
  };

  // ── Rendu ────────────────────────────────────────────────────────────────────────────
  const renderSubjects = (): void => {
    const group = (key: MessageKey, names: string[], type: string): Node => {
      const g = document.createElement('optgroup');
      g.label = t(key);
      for (const name of names) {
        const option = el('option', undefined, bodyDisplayName(name));
        option.value = `${type}:${name}`;
        g.append(option);
      }
      return g;
    };
    select.replaceChildren(
      group(
        'journal.group.crafts',
        CRAFTS.map((c) => c.name),
        'craft'
      ),
      group(
        'journal.group.worlds',
        journalBodies(SOURCES).filter((b) => CONFIGS().has(b)),
        'body'
      )
    );
    select.value = `${subject.type}:${subject.name}`;
  };

  const renderFilters = (): void => {
    const counts = kindCounts(entries);
    filters.replaceChildren(
      ...[...counts].map(([kind, count]) => {
        const button = el('button', `journal-filter journal-filter--${kind}`);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(!hidden.has(kind)));
        button.append(
          el('span', undefined, kindText(kind)),
          el('span', 'journal-count', formatInteger(count))
        );
        button.addEventListener('click', () => {
          if (hidden.has(kind)) hidden.delete(kind);
          else hidden.add(kind);
          // On ne cache jamais la dernière nature visible : le filtre vide montre tout (`filterJournal`).
          if (![...counts.keys()].some((k) => !hidden.has(k))) hidden.clear();
          renderContent();
          filters
            .querySelector<HTMLElement>(`.journal-filter--${kind}`)
            ?.focus();
        });
        return button;
      })
    );
    filters.hidden = counts.size < 2;
    filters.setAttribute('aria-label', t('journal.filters'));
  };

  const renderRail = (): void => {
    const dated = shown.filter((e) => e.atMs !== null);
    rail.hidden = dated.length === 0;
    nav.hidden = shown.length === 0;
    railSvg.replaceChildren();
    if (!dated.length) return;
    const start = Math.min(...dated.map((e) => e.atMs!));
    const end = Math.max(...dated.map((e) => e.endMs ?? e.atMs!));
    const span = Math.max(end - start, 86_400_000);
    const x = (ms: number): number => 4 + ((ms - start) / span) * 92;
    railSvg.append(
      svg('line', {
        x1: '4%',
        x2: '96%',
        y1: 30,
        y2: 30,
        class: 'journal-axis',
      })
    );
    const firstYear = new Date(start).getUTCFullYear();
    const lastYear = new Date(end).getUTCFullYear();
    const every = Math.max(1, Math.ceil((lastYear - firstYear + 1) / 7));
    for (let year = firstYear; year <= lastYear; year += every) {
      const ms = Math.max(start, Date.UTC(year, 0, 1));
      const at = `${x(ms)}%`;
      railSvg.append(
        svg('line', { x1: at, x2: at, y1: 26, y2: 34, class: 'journal-tick' })
      );
      const label = svg('text', {
        x: at,
        y: 54,
        'text-anchor': 'middle',
        class: 'journal-year',
      });
      label.textContent = String(year);
      railSvg.append(label);
    }
    // Les intervalles d'observation d'abord, les marques par-dessus.
    let lane = 0;
    for (const entry of dated) {
      if (entry.kind !== 'observation' || entry.endMs === null) continue;
      const from = x(entry.atMs!);
      railSvg.append(
        svg('rect', {
          x: `${from}%`,
          width: `${Math.max(x(entry.endMs) - from, 0.4)}%`,
          y: 6 + (lane++ % 3) * 4,
          height: 3,
          class: entry.observation?.record.basis
            ? 'journal-span journal-span--bounds'
            : 'journal-span',
        })
      );
    }
    const current = selected();
    for (const entry of dated) {
      const holder = svg('svg', {
        x: `${x(entry.atMs!)}%`,
        y: 30,
        overflow: 'visible',
      });
      if (entry.id === current?.id)
        holder.append(svg('circle', { r: 10, class: 'journal-selected' }));
      holder.append(mark(entry.kind));
      railSvg.append(holder);
    }
  };

  const factRow = (
    into: HTMLElement,
    label: string,
    value: string,
    computed = false
  ): void => {
    const dt = el('dt', undefined, label);
    const dd = el('dd', undefined, value);
    if (computed)
      dd.append(el('span', 'journal-computed', t('journal.computed')));
    into.append(dt, dd);
  };

  /** La taille apparente du corps vu depuis la sonde, à la même échelle que la Lune vue de la Terre. */
  const discs = (name: string, angle: number, moon: number): Node => {
    const frame = 56;
    const scale = frame / Math.max(angle, moon * 4);
    const picture = svg('svg', {
      viewBox: '0 0 240 86',
      class: 'journal-discs',
      // La phrase écrite dessous dit la même chose : l'image reste muette pour un lecteur d'écran.
      'aria-hidden': 'true',
      focusable: 'false',
    });
    const r = Math.max((angle * scale) / 2, 0.8);
    const m = Math.max((moon * scale) / 2, 0.8);
    picture.append(
      svg('circle', { cx: 70, cy: 36, r, class: 'journal-disc' }),
      svg('circle', {
        cx: 180,
        cy: 36,
        r: m,
        class: 'journal-disc journal-disc--moon',
      })
    );
    for (const [x, text] of [
      [70, name],
      [180, bodyDisplayName('moon')],
    ] as const) {
      const label = svg('text', {
        x,
        y: 80,
        'text-anchor': 'middle',
        class: 'journal-disc-name',
      });
      label.textContent = text;
      picture.append(label);
    }
    return picture;
  };

  const eventFacts = (entry: JournalEntry): HTMLElement => {
    const facts = el('dl', 'journal-facts');
    const event = entry.event!;
    const d = event.detail;
    if (!d) return facts;
    const target = entry.body!;
    const name = bodyDisplayName(target);
    const radius = CONFIGS().get(target)?.realData?.radiusKm;
    // Pour une entrée atmosphérique, la distance est celle du niveau 1 bar par définition, et la vitesse y est
    // celle d'une trajectoire que Horizons PROLONGE à travers la planète : ni l'une ni l'autre n'est une mesure.
    const entering = d.contact === 'entry';
    if (!entering && d.distanceKm !== undefined) {
      factRow(
        facts,
        t('journal.fact.distance', { body: name }),
        distance(d.distanceKm)
      );
      if (radius)
        factRow(
          facts,
          t('journal.fact.radii', { body: name }),
          decimal(d.distanceKm / radius, 2),
          true
        );
    }
    if (d.altitudeKm !== undefined)
      factRow(
        facts,
        t(
          event.kind === 'perijove'
            ? 'journal.fact.altitudeEquator'
            : 'journal.fact.altitudeSun'
        ),
        distance(d.altitudeKm)
      );
    if (!entering && d.speedKmS !== undefined)
      factRow(
        facts,
        t('journal.fact.speed', { body: name }),
        speed(d.speedKmS)
      );
    // La lumière du Soleil et le temps de signal : des positions d'éphémérides, quand le corps en a une.
    const astro = astroOf(target);
    const at = new Date(entry.atMs!);
    let sunDistanceKm: number | null = null;
    if (event.kind === 'perihelion') sunDistanceKm = d.distanceKm ?? null;
    else if (astro !== null && astro !== Body.Sun)
      sunDistanceKm =
        ephemeris.getHeliocentricAU(astro, at).length() * KM_PER_AU;
    const sunlight =
      sunDistanceKm === null ? null : sunlightRatio(sunDistanceKm);
    if (sunlight !== null)
      factRow(
        facts,
        t('journal.fact.sunlight'),
        `× ${decimal(sunlight, sunlight >= 10 ? 0 : 3)}`,
        true
      );
    if (astro !== null && astro !== Body.Earth) {
      const au = ephemeris
        .getHeliocentricAU(astro, at)
        .distanceTo(ephemeris.getHeliocentricAU(Body.Earth, at));
      factRow(
        facts,
        t('journal.fact.light'),
        t('journal.minutes', { n: decimal(lightSeconds(au) / 60, 1) }),
        true
      );
    }
    return facts;
  };

  const appendDiscs = (into: HTMLElement, entry: JournalEntry): void => {
    const d = entry.event?.detail;
    const target = entry.body;
    if (!d?.distanceKm || !target) return;
    const radius = CONFIGS().get(target)?.realData?.radiusKm;
    const angle = radius ? apparentDiameterDeg(radius, d.distanceKm) : null;
    const moonRadius = CONFIGS().get('moon')?.realData?.radiusKm;
    if (angle === null || !moonRadius) return;
    const at = new Date(entry.atMs!);
    const moonKm =
      ephemeris.getParentRelativeAU(Body.Moon, Body.Earth, at).length() *
      KM_PER_AU;
    const moon = apparentDiameterDeg(moonRadius, moonKm);
    if (moon === null) return;
    const name = bodyDisplayName(target);
    const caption = el(
      'p',
      'journal-discs-caption',
      t('journal.discs', {
        body: name,
        angle: decimal(angle, angle < 1 ? 3 : 1),
        moon: decimal(moon, 3),
      })
    );
    into.append(discs(name, angle, moon), caption);
  };

  // ── Actions ──────────────────────────────────────────────────────────────────────────
  const remember = (moved: boolean): void => {
    returnTo = {
      body: actions.getSelectedBody() ?? 'overview',
      atMs: om.simulationDate.getTime(),
      mode: actions.getMode(),
      playing: !actions.isPaused(),
      moved,
    };
    renderChip();
  };

  const renderChip = (): void => {
    chipBack.textContent = t('journal.back');
    chipDismiss.setAttribute('aria-label', t('journal.back.dismiss'));
  };

  /** Quand la date demandée est appliquée ; abandonné si un autre geste est passé entre-temps. */
  const whenDated = (run: () => void): void => {
    const token = guard.issue();
    const wantedTarget = actions.getSelectedBody();
    const check = (): void => {
      if (
        !guard.isCurrent(token) ||
        actions.getSelectedBody() !== wantedTarget
      ) {
        off();
        return;
      }
      if (om.pendingJumpDate !== null) return;
      off();
      run();
    };
    const off = api.animationSystem.onFrame(check);
    check();
  };

  /**
   * La sélection arrive trop loin pour que l'imagerie diffusée se charge : on s'approche une fois le vol fini.
   * Abandonné si un autre geste ou une autre cible est passé.
   */
  const approach = (name: string): void => {
    const token = guard.issue();
    const off = api.animationSystem.onFrame(() => {
      const camera = api.cameraSystem;
      if (!guard.isCurrent(token) || camera.targetName !== name) return off();
      if (camera.isFlying) return;
      off();
      camera.viewAtRadii(name, LOOK_RADII);
    });
  };

  const showInScene = (entry: JournalEntry): void => {
    const target = entry.craft ?? entry.body!;
    // La mesure d'une sonde atmosphérique : la scène montre son corps, la sonde n'est pas dessinée.
    const select = entry.kind === 'observation' ? entry.body! : target;
    remember(true);
    actions.pause();
    actions.setMode('explo');
    om.jumpToDate(new Date(entry.sceneMs!));
    getAnnouncer().announce(
      t('a11y.dateChanged', { date: day(entry.sceneMs!) })
    );
    close();
    whenDated(() => {
      actions.selectBody(select);
      actions.sync();
      // Sur petit écran, la fiche que la sélection ouvre couvrirait ce qu'on vient demander à voir.
      if (window.matchMedia('(max-width: 640px)').matches)
        coordinator.closeAll();
    });
  };

  const leaveTo = (run: () => void): void => {
    remember(false);
    close();
    run();
  };

  /**
   * Une visite lancée depuis le journal change la date (et la restitution de fin de visite ne la rend pas) :
   * le retour au journal la rend, elle, une fois la visite réellement démarrée. La puce attend ce démarrage,
   * pour qu'un retour cliqué pendant le téléchargement ne laisse pas la visite arriver par-dessus le journal.
   */
  const leaveToTour = (id: string): void => {
    remember(false);
    const mine = returnTo!;
    close();
    chip.hidden = true;
    void actions.startTour(id).then((started) => {
      if (returnTo !== mine) return;
      mine.moved = started;
      chip.hidden = isOpen();
    });
  };

  const actionButton = (
    into: HTMLElement,
    text: string,
    kind: string,
    run: () => void
  ): void => {
    const button = el('button', 'journal-action', text);
    button.type = 'button';
    button.dataset['kind'] = kind;
    button.addEventListener('click', run);
    into.append(button);
  };

  const appendActions = (into: HTMLElement, entry: JournalEntry): void => {
    const box = el('div', 'journal-actions');
    const target = entry.body;
    const name = target ? bodyDisplayName(target) : '';
    const can = representability(entry, coverage);
    if (can === 'yes')
      actionButton(box, t('journal.action.scene'), 'scene', () =>
        showInScene(entry)
      );
    if (target && CONFIGS().has(target))
      actionButton(box, t('journal.action.card', { body: name }), 'card', () =>
        leaveTo(() => {
          actions.selectBody(target);
          actions.sync();
        })
      );
    const obs = entry.observation;
    if (obs) {
      if (obs.probe && target)
        actionButton(box, t('journal.action.profile'), 'profile', () =>
          leaveTo(() =>
            actions.openLab({ experiment: 'atmosphere', body: target })
          )
        );
      if (!obs.probe && target) {
        if (obs.record.type === 'heightfield')
          actionButton(
            box,
            t('journal.action.measure', { body: name }),
            'measure',
            () =>
              leaveTo(() => {
                actions.selectBody(target);
                actions.openMeasure(target);
                actions.sync();
              })
          );
        else
          actionButton(
            box,
            t('journal.action.imagery', { body: name }),
            'imagery',
            () =>
              leaveTo(() => {
                actions.selectBody(target);
                if (obs.record.type === 'tileset')
                  actions.showImagery(target, obs.record.optIn === true);
                actions.sync();
                approach(target);
              })
          );
      }
    }
    // Une visite qui montre cette sonde ; à défaut aucune. Celle qui rejoint aussi ce monde passe devant.
    const toursOfCraft = tourCatalogue.filter(
      (item) => entry.craft !== null && item.crafts.includes(entry.craft)
    );
    const tour =
      toursOfCraft.find((item) => target && item.bodies.includes(target)) ??
      toursOfCraft[0];
    if (tour)
      actionButton(
        box,
        t('journal.action.tour', { title: tour.title[getLocale()] }),
        'tour',
        () => leaveToTour(tour.id)
      );
    if (box.childElementCount) into.append(box);
    if (can === 'outside-trajectory')
      into.append(el('p', 'journal-gap', t('journal.scene.outside')));
  };

  const appendObservation = (into: HTMLElement, entry: JournalEntry): void => {
    const obs = entry.observation!;
    const facts = el('dl', 'journal-facts');
    if (obs.probe) {
      factRow(facts, t('journal.fact.instrument'), obs.record.instrument ?? '');
      factRow(
        facts,
        t('journal.fact.measured'),
        t('journal.range', {
          from: instant(entry.atMs!),
          to: instant(entry.endMs!),
        })
      );
      into.append(facts);
      const probe = t(`journal.probe.${obs.probe.probe}` as MessageKey);
      into.append(
        el(
          'p',
          'journal-honest',
          t('journal.probeCarried', {
            probe,
            craft: bodyDisplayName(obs.probe.carrier.craft),
          })
        )
      );
      if (obs.record.doi)
        into.append(
          el('p', 'journal-source', t('journal.doi', { doi: obs.record.doi }))
        );
      return;
    }
    if (obs.record.instrument)
      factRow(facts, t('journal.fact.recordInstrument'), obs.record.instrument);
    const archived = el('dd', 'journal-archive');
    facts.append(el('dt', undefined, t('journal.fact.archive')), archived);
    into.append(facts);
    const token = renderToken;
    void Promise.all(
      obs.links.map(async (link) => {
        await loadInstrumentIndex();
        const archive = await loadSpacecraftArchive(link.craft);
        if (!archive || archive === 'absent') return [];
        return archive.instruments
          .filter((i) =>
            link.instruments.some((id) => i.lid?.endsWith(`:${id}`))
          )
          .map((i) => i.name);
      })
    ).then((names) => {
      if (token !== renderToken) return;
      const all = names.flat();
      archived.textContent = all.length
        ? all.join(' ; ')
        : t('journal.archiveUnavailable');
    });
    into.append(
      el(
        'p',
        'journal-honest',
        entry.atMs !== null
          ? t(
              obs.record.basis
                ? 'journal.boundsNotScene'
                : 'journal.obsNotScene'
            )
          : obs.record.mixed && obs.record.from && obs.record.to
            ? t('journal.obsMixed', { period: periodText(obs.record) })
            : t('journal.obsUndated')
      ),
      el('p', 'journal-honest', t('journal.attribution'))
    );
  };

  const renderDetail = (): void => {
    const entry = selected();
    detail.replaceChildren();
    detail.hidden = !entry;
    if (!entry) return;
    detail.dataset['entry'] = entry.id;
    detail.append(
      el('p', `journal-kind journal-kind--${entry.kind}`, kindText(entry.kind)),
      el('h3', 'journal-heading', entryTitle(entry)),
      el('p', 'journal-when', entryDate(entry))
    );
    if (entry.event) {
      const d = entry.event.detail;
      if (entry.sceneMs !== null && entry.sceneMs !== entry.atMs)
        detail.append(
          el(
            'p',
            'journal-honest',
            t('journal.sceneInstant', { instant: instant(entry.sceneMs) })
          )
        );
      if (d?.contact === 'entry')
        detail.append(el('p', 'journal-honest', t('journal.entryNote')));
      detail.append(eventFacts(entry));
      appendDiscs(detail, entry);
      if (d)
        detail.append(
          el(
            'p',
            'journal-source',
            t(entry.predicted ? 'journal.predicted' : 'journal.derived', {
              solution: d.solution,
              date: day(Date.parse(`${d.retrieved}T00:00:00Z`)),
            })
          )
        );
    } else if (entry.kind === 'launch') {
      detail.append(el('p', 'journal-source', t('journal.launchSource')));
    } else appendObservation(detail, entry);
    appendActions(detail, entry);
  };

  const renderList = (): void => {
    listCaption.textContent = t('journal.list');
    const current = selected();
    list.replaceChildren(
      ...shown.map((entry) => {
        const li = document.createElement('li');
        const button = el('button', `journal-item journal-item--${entry.kind}`);
        button.type = 'button';
        button.dataset['entry'] = entry.id;
        if (entry.id === current?.id)
          button.setAttribute('aria-current', 'true');
        button.append(
          el('span', 'journal-item-title', entryTitle(entry)),
          el('span', 'journal-item-date', listDate(entry))
        );
        button.addEventListener('click', () => {
          choose(entry.id);
          detail.scrollIntoView({ block: 'nearest' });
          list
            .querySelector<HTMLElement>(
              `[data-entry="${CSS.escape(entry.id)}"]`
            )
            ?.focus({ preventScroll: true });
        });
        li.append(button);
        return li;
      })
    );
  };

  const renderGaps = (): void => {
    gaps.replaceChildren(
      ...undated
        .filter((u) =>
          subject.type === 'craft'
            ? u.craft === subject.name
            : u.body === subject.name
        )
        .map((u) =>
          el(
            'li',
            'journal-gap',
            t('journal.excluded', {
              craft: bodyDisplayName(u.craft),
              kind: kindText(u.kind),
              body: bodyDisplayName(u.body),
              reason: t(`journal.reason.${u.reason}` as MessageKey),
            })
          )
        )
    );
  };

  const appendInstrumentList = (
    into: HTMLElement,
    list_: SpacecraftArchive['instruments']
  ): void => {
    const ul = el('ul');
    for (const item of list_) {
      const li = el('li');
      li.append(el('span', undefined, item.name));
      const linked = entries.filter((e) =>
        e.observation?.links.some(
          (l) =>
            l.craft === subject.name &&
            l.instruments.some((id) => item.lid?.endsWith(`:${id}`))
        )
      );
      for (const entry of linked) {
        const button = el('button', 'journal-link', entryTitle(entry));
        button.type = 'button';
        button.addEventListener('click', () => {
          hidden.delete('observation');
          choose(entry.id);
          detail.scrollIntoView({ block: 'nearest' });
          detail.querySelector<HTMLElement>('button')?.focus();
        });
        li.append(button);
      }
      ul.append(li);
    }
    into.append(ul);
  };

  const renderInstruments = (): void => {
    instruments.hidden = subject.type !== 'craft';
    if (subject.type !== 'craft') return;
    const craft = subject.name;
    instrumentsSummary.textContent = t('journal.instruments');
    instrumentsBody.replaceChildren();
    const token = renderToken;
    void loadSpacecraftArchive(craft).then((archive) => {
      if (token !== renderToken) return;
      instrumentsBody.replaceChildren();
      if (!archive) {
        instrumentsBody.append(
          el('p', 'journal-gap', t('journal.archiveUnavailable'))
        );
        return;
      }
      if (archive === 'absent') {
        instrumentsBody.append(
          el('p', 'journal-gap', t('bi.instruments.absent'))
        );
        return;
      }
      const { groups, orphans } = groupByHost(archive);
      const withHost = groups.length > 1;
      for (const group of groups) {
        if (withHost)
          instrumentsBody.append(el('p', 'journal-host', group.host.name));
        if (group.instruments.length === 0)
          instrumentsBody.append(
            el('p', 'journal-gap', t('bi.instruments.hostEmpty'))
          );
        else appendInstrumentList(instrumentsBody, group.instruments);
      }
      if (orphans.length) appendInstrumentList(instrumentsBody, orphans);
      if (archive.source)
        instrumentsBody.append(
          el(
            'p',
            'journal-gap',
            `${t('bi.instruments.pageNote', {
              publisher: archive.source.publisher,
              date: day(Date.parse(`${archive.source.retrieved}T00:00:00Z`)),
            })} ${archive.source.title}.`
          )
        );
      if (archive.investigations.length) {
        instrumentsBody.append(
          el('p', 'journal-host', t('bi.instruments.investigations'))
        );
        const ul = el('ul');
        for (const investigation of archive.investigations) {
          const standing = missionStanding(investigation, om.simulationDate);
          const li = el('li');
          li.append(
            el('span', undefined, investigation.name),
            el(
              'span',
              'journal-item-date',
              missionSpanText(investigation, (iso) =>
                day(Date.parse(`${iso}T00:00:00Z`))
              )
            )
          );
          li.dataset['standing'] = standing;
          ul.append(li);
        }
        instrumentsBody.append(ul);
      }
      if (!entries.some((e) => e.observation))
        instrumentsBody.append(
          el('p', 'journal-gap', t('journal.noObservations'))
        );
    });
  };

  const renderPosition = (): void => {
    const current = selected();
    const index = current ? shown.indexOf(current) : 0;
    position.textContent = t('journal.position', {
      index: formatInteger(index + 1),
      count: formatInteger(shown.length),
    });
    prev.disabled = index <= 0;
    next.disabled = index >= shown.length - 1;
    rail.setAttribute('aria-valuemin', '1');
    rail.setAttribute('aria-valuemax', String(Math.max(shown.length, 1)));
    rail.setAttribute('aria-valuenow', String(index + 1));
    rail.setAttribute(
      'aria-valuetext',
      current ? `${entryTitle(current)}, ${entryDate(current)}` : ''
    );
  };

  const renderSelection = (): void => {
    renderToken++;
    renderRail();
    renderPosition();
    renderDetail();
    renderInstruments();
    for (const button of list.querySelectorAll<HTMLElement>('.journal-item'))
      if (button.dataset['entry'] === selected()?.id)
        button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
  };

  const choose = (id: string): void => {
    selectedId = id;
    renderSelection();
  };

  const renderContent = (): void => {
    // Une sonde tardive : ses positions arrivent, puis le journal se redessine avec elles.
    const { type, name } = subject;
    if (type === 'craft' && !worldReady(name))
      void ensureWorlds([name]).then((ready) => {
        if (ready && isOpen() && subject.name === name) renderContent();
      });
    entries = buildJournal(subject, SOURCES);
    shown = filterJournal(entries, hidden);
    if (!shown.some((e) => e.id === selectedId))
      selectedId = shown[0]?.id ?? null;
    title.textContent = t('journal.title');
    closeButton.setAttribute('aria-label', t('journal.close'));
    subjectText.textContent = t('journal.subject');
    rail.setAttribute('aria-label', t('journal.timeline'));
    prev.setAttribute('aria-label', t('journal.prev'));
    next.setAttribute('aria-label', t('journal.next'));
    const trajectory = subject.type === 'craft' ? coverage(subject.name) : null;
    summary.textContent =
      subject.type === 'craft'
        ? entries.some((e) => e.event)
          ? t('journal.summary.craft', { count: formatInteger(entries.length) })
          : t(trajectory ? 'journal.noEvents' : 'journal.noTrajectory')
        : t('journal.summary.body', { count: formatInteger(entries.length) });
    note.textContent = t('journal.sources');
    renderFilters();
    renderList();
    renderGaps();
    renderSelection();
    renderChip();
  };

  // ── Ouverture et fermeture ───────────────────────────────────────────────────────────
  const isOpen = (): boolean => !panel.hidden;

  function close(): void {
    if (panel.hidden) return;
    const inside = panel.contains(document.activeElement);
    panel.hidden = true;
    renderToken++;
    chip.hidden = returnTo === null;
    placeChip();
    if (inside) {
      const back =
        opener instanceof HTMLElement && opener.offsetParent !== null
          ? opener
          : document.getElementById('info-trigger');
      back?.focus();
    }
  }

  coordinator.register('journal', close);

  const open = (request?: MissionJournalRequest): void => {
    guard.invalidate();
    const asked = request?.craft ?? request?.body;
    if (asked) {
      subject = request?.craft
        ? { type: 'craft', name: asked }
        : { type: 'body', name: asked };
      selectedId = null;
      hidden.clear();
    }
    if (!isOpen()) opener = document.activeElement;
    coordinator.requestOpen('journal');
    panel.hidden = false;
    // La puce reste cachée tant que le journal est ouvert : elle réapparaît à sa fermeture.
    chip.hidden = true;
    renderSubjects();
    renderContent();
    closeButton.focus();
  };

  closeButton.addEventListener('click', close);
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  select.addEventListener('change', () => {
    const [type, name] = select.value.split(':') as ['craft' | 'body', string];
    subject = { type, name };
    selectedId = null;
    hidden.clear();
    renderContent();
  });
  const step = (delta: number): void => {
    const current = selected();
    if (!current) return;
    const target = shown[shown.indexOf(current) + delta];
    if (target) choose(target.id);
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  rail.addEventListener('keydown', (event) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      Home: -shown.length,
      End: shown.length,
    };
    const delta = moves[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const current = selected();
    if (!current) return;
    const index = Math.max(
      0,
      Math.min(shown.length - 1, shown.indexOf(current) + delta)
    );
    choose(shown[index]!.id);
  });
  rail.addEventListener('click', (event) => {
    const dated = shown.filter((e) => e.atMs !== null);
    if (!dated.length) return;
    const box = rail.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    const start = Math.min(...dated.map((e) => e.atMs!));
    const end = Math.max(...dated.map((e) => e.endMs ?? e.atMs!));
    const span = Math.max(end - start, 86_400_000);
    const at = start + ((ratio * 100 - 4) / 92) * span;
    const nearest = dated.reduce((best, e) =>
      Math.abs(e.atMs! - at) < Math.abs(best.atMs! - at) ? e : best
    );
    choose(nearest.id);
  });

  chipBack.addEventListener('click', () => {
    const was = returnTo;
    if (!was) return;
    returnTo = null;
    chip.hidden = true;
    guard.invalidate();
    // Une visite en cours n'est pas interrompue : elle se ferme avec son propre bouton.
    coordinator.closeAll();
    actions.setMode(was.mode);
    if (was.moved) om.jumpToDate(new Date(was.atMs));
    whenDated(() => {
      actions.selectBody(was.body);
      actions.sync();
      // L'état d'où l'on venait, dans les deux sens : la lecture a pu être relancée ou arrêtée entre-temps.
      if (was.playing) actions.resume();
      else actions.pause();
      open();
    });
  });
  chipDismiss.addEventListener('click', () => {
    returnTo = null;
    // Dans une carte, le bouton disparaît sous le focus : la croix de la carte le reprend.
    const card = chip.closest('.surface--inspector');
    chip.hidden = true;
    card?.querySelector<HTMLElement>('.bi-close')?.focus();
  });

  const rewrite = (): void => {
    if (returnTo) renderChip();
    if (isOpen()) {
      renderSubjects();
      renderContent();
    }
  };
  onLocaleChange(rewrite);
  onUnitSystemChange(rewrite);

  return { open, close, isOpen };
}
