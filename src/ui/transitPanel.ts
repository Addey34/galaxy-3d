/**
 * TRANSIT ET PHASE D'UNE PLANÈTE (GAL-TRANSIT-PHASE-001) : le panneau que la fiche d'une planète de l'exploration d'un
 * système (`ui/systemExplorer`) monte sous ses faits. Morceau chargé à la demande, à la première fiche qui porte un
 * bloc de transit ; jamais au démarrage.
 *
 * Tout vient de l'éphéméride PUBLIÉE par l'archive (`core/transitEphemeris`) : Galaxy ne détient aucun transit
 * individuel observé, et le panneau ne dit jamais « observé ». La phase est un repère en TEMPS ; aucune position 3D n'est
 * déduite (l'orientation de l'orbite dans le ciel n'est pas publiée). La géométrie et la courbe de lumière sont des
 * MODÈLES étiquetés comme tels.
 *
 * Le temps du panneau est le sien (UTC, saisi ici) : il n'est pas l'horloge de la scène du Système solaire.
 */
import { BaryState, Body } from 'astronomy-engine';
import {
  buildEphemeris,
  dateFromJdUtc,
  earthArrivalShiftDays,
  impliedDuration,
  jdUtcFromDate,
  modelFlux,
  phaseAt,
  sigmaOf,
  tdbMinusUtcDays,
  ephemerisStatus,
  transitImpossible,
  transitKind,
  transitModel,
  transitTime,
  transitsAround,
  type EphemerisRefusal,
  type Measured,
  type TransitEphemeris,
  type TransitKind,
  type TransitModel,
} from '@/core/transitEphemeris';
import type {
  SystemHostRow,
  SystemPlanetRow,
  TransitBlock,
  TransitQuantity,
} from '@/core/exoplanetSystems';
import '@/core/timeScale';
import { getLocale, t } from '@/i18n';

export interface TransitPanelInput {
  row: SystemPlanetRow;
  /** La ligne de l'étoile hôte (position et rayon), ou null. */
  host: SystemHostRow | null;
  /** Table des références du paquet de ce système. */
  refs: readonly (readonly [string, string])[];
  /** Instant initial (ms UTC) ; défaut : maintenant. */
  initialMs?: number;
  /** L'instant choisi change (pour le retrouver après un changement de langue). */
  onTime?(ms: number): void;
  /** L'instant initial vient de l'adresse (`tt=`) : s'il ne peut pas s'appliquer, le panneau le dit. */
  fromAddress?: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Diagramme de l'étoile : rayon du disque (unités du viewBox). */
const STAR_R = 40;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}
function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const fmt = (value: number, digits: number): string =>
  new Intl.NumberFormat(getLocale(), {
    maximumSignificantDigits: digits,
  }).format(value);
const fmtFixed = (value: number, decimals: number): string =>
  new Intl.NumberFormat(getLocale(), {
    useGrouping: false,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

/** Une durée en jours, dite dans l'unité qui la rend lisible. */
function duration(days: number): string {
  const s = Math.abs(days) * 86_400;
  if (s < 90) return t('tr.unit.sec', { v: fmt(s, 2) });
  if (s < 2 * 3600) return t('tr.unit.min', { v: fmt(s / 60, 2) });
  if (s < 2 * 86_400) return t('tr.unit.hour', { v: fmt(s / 3600, 2) });
  return t('tr.unit.day', { v: fmt(s / 86_400, 2) });
}

const measured = (q: TransitQuantity | null): Measured | null =>
  q ? { value: q[0], errUpper: q[1], errLower: q[2] } : null;

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');
/** « 2026-12-09 14:03 » à la minute, en UTC (indépendant de la langue). */
function utcText(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}
function inputValue(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function parseInput(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const ms = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * L'instant, en ms UTC, où la lumière d'un transit qui passe au barycentre à `jdTdb` arrive à la TERRE : TDB ramené à
 * l'UTC, puis le décalage de lumière (la Terre est jusqu'à 8,3 minutes plus près ou plus loin de l'étoile que le
 * barycentre).
 */
function earthArrivalMs(jdTdb: number, raDeg: number, decDeg: number): number {
  // TDB → UTC : un seul passage suffit (TDB - UTC varie de quelques millisecondes sur la correction elle-même).
  let jdUtc = jdTdb - tdbMinusUtcDays(jdTdb);
  jdUtc = jdTdb - tdbMinusUtcDays(jdUtc);
  jdUtc += earthShiftDays(jdUtc, raDeg, decDeg);
  return dateFromJdUtc(jdUtc).getTime();
}

/** Le décalage de lumière (jours) à ajouter à un instant barycentrique pour avoir l'instant à la Terre, à `jdUtc`. */
function earthShiftDays(jdUtc: number, raDeg: number, decDeg: number): number {
  const s = BaryState(Body.Earth, dateFromJdUtc(jdUtc));
  return earthArrivalShiftDays([s.x, s.y, s.z], raDeg, decDeg);
}

export interface TransitPanel {
  element: HTMLElement;
  /** Vrai quand l'éphéméride de la planète est propagable : seul cas où un instant a un sens. */
  propagable: boolean;
  dispose(): void;
}

export function createTransitPanel(input: TransitPanelInput): TransitPanel {
  const { row, host, refs } = input;
  const block = row[18] as TransitBlock;
  const root = el('section', 'tp');
  root.id = 'system-transit';
  const heading = el('h4', 'tp-heading');
  heading.textContent = t('tr.title');
  const intro = el('p', 'sv-note');
  intro.textContent = t('tr.intro');
  root.append(heading, intro);

  const refLabel = (i: number | null): string | null =>
    i === null ? null : (refs[i]?.[0] ?? null);
  const fact = (label: string, value: string | HTMLElement): HTMLElement[] => {
    const dt = el('dt');
    dt.textContent = label;
    const dd = el('dd');
    if (typeof value === 'string') dd.textContent = value;
    else dd.append(value);
    return [dt, dd];
  };
  const refLink = (i: number | null): HTMLElement | string => {
    const entry = i === null ? undefined : refs[i];
    if (!entry) return t('tr.unknownRef');
    const a = el('a');
    a.href = entry[1];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = entry[0];
    return a;
  };

  // ---- l'éphéméride, ou la raison de son absence
  const t0q = measured(block.t0);
  const periodM: Measured | null =
    row[1] === null
      ? null
      : { value: row[1], errUpper: block.pe[0], errLower: block.pe[1] };
  const built = buildEphemeris({
    t0: t0q,
    t0Ref: block.t0 ? block.t0[3] : null,
    frame: block.fr,
    period: periodM,
    periodRef: block.pr,
    transiting: block.tr === 1,
    t0RefLabel: refLabel(block.t0 ? block.t0[3] : null),
    periodRefLabel: refLabel(block.pr),
  });

  // Une planète non détectée en transit : ses temps sont des CONJONCTIONS, aucune géométrie ni courbe de transit.
  const conj = block.tr !== 1;
  const impossible = transitImpossible(
    block.rr ? block.rr[0] : null,
    block.b ? block.b[0] : null
  );
  const kc = (key: string): Parameters<typeof t>[0] =>
    (conj ? `${key}.conj` : key) as Parameters<typeof t>[0];

  const facts = el('dl', 'exo-facts');
  const notes = el('div', 'sv-notes');
  const withCalc = (text: string, q: TransitQuantity | null): string =>
    q && q[4] === 1 ? `${text} ${t('tr.calc')}` : text;

  // Les paramètres publiés, avec leur nature (publiés, calculés par l'archive) : toujours montrés, même sans éphéméride.
  if (block.t0) {
    const s = sigmaOf({ errUpper: block.t0[1], errLower: block.t0[2] });
    facts.append(
      ...fact(
        t(kc('tr.t0')),
        s === null
          ? t('tr.t0NoErr', {
              jd: fmtFixed(block.t0[0], 6),
              frame: block.fr ?? '?',
            })
          : t('tr.t0Value', {
              jd: fmtFixed(block.t0[0], 6),
              frame: block.fr ?? '?',
              s: duration(s),
            })
      )
    );
  }
  if (row[1] !== null) {
    const s = sigmaOf({ errUpper: block.pe[0], errLower: block.pe[1] });
    facts.append(
      ...fact(
        t('tr.period'),
        s === null
          ? t('tr.periodNoErr', { p: fmt(row[1], 9) })
          : t('tr.periodValue', { p: fmt(row[1], 9), s: duration(s) })
      )
    );
  }
  if (block.t0 || block.pr !== null)
    facts.append(
      ...fact(
        t('tr.source'),
        block.t0 && block.pr !== null && block.t0[3] !== block.pr
          ? (() => {
              const wrap = el('span');
              wrap.append(refLink(block.t0![3]), ' / ', refLink(block.pr));
              return wrap;
            })()
          : refLink(block.t0 ? block.t0[3] : block.pr)
      )
    );
  /** Une grandeur du modèle, avec sa nature (publiée ou calculée par l'archive) et sa SOURCE consultable. */
  const sourced = (text: string, q: TransitQuantity): HTMLElement => {
    const wrap = el('span');
    wrap.append(`${text} · ${t('tr.src')} : `, refLink(q[3]));
    return wrap;
  };
  if (block.du)
    facts.append(
      ...fact(
        t('tr.duration'),
        sourced(
          withCalc(t('tr.durationValue', { v: fmt(block.du[0], 4) }), block.du),
          block.du
        )
      )
    );
  if (block.de)
    facts.append(
      ...fact(
        t('tr.depth'),
        sourced(
          withCalc(t('tr.depthValue', { v: fmt(block.de[0], 3) }), block.de),
          block.de
        )
      )
    );
  if (block.rr)
    facts.append(
      ...fact(
        t('tr.ratio'),
        sourced(withCalc(fmt(block.rr[0], 4), block.rr), block.rr)
      )
    );
  if (block.b)
    facts.append(
      ...fact(
        t('tr.impact'),
        sourced(withCalc(fmt(block.b[0], 3), block.b), block.b)
      )
    );
  // Les paramètres qui fixent la géométrie viennent-ils de publications différentes ?
  const geoRefs = [block.du, block.rr, block.b]
    .filter((q): q is TransitQuantity => q !== null)
    .map((q) => q[3]);
  const geoMixedNames =
    new Set(geoRefs).size > 1
      ? [...new Set(geoRefs)].map((i) => refLabel(i) ?? t('tr.unknownRef'))
      : null;

  // Cohérence géométrique : la durée que la géométrie publiée implique contre la durée publiée.
  const model: TransitModel | null = transitModel({
    ratio: block.rr ? block.rr[0] : null,
    depthPercent: block.de ? block.de[0] : null,
    durationHours: block.du ? block.du[0] : null,
    impact: block.b ? block.b[0] : null,
  });
  {
    const implied = impliedDuration({
      periodDays: row[1] ?? NaN,
      semiMajorAxisAu: row[3],
      starRadiusSun: host ? host[9] : null,
      ratio: block.rr ? block.rr[0] : null,
      impact: block.b ? block.b[0] : null,
      eccentricity: row[5],
      omegaDeg: block.w ? block.w[0] : null,
    });
    if (implied !== null && block.du) {
      const d = ((implied.hours - block.du[0]) / block.du[0]) * 100;
      facts.append(
        ...fact(
          t('tr.consistency'),
          t('tr.consistencyValue', {
            v: fmt(implied.hours, 3),
            d: fmtFixed(Math.abs(d), 0),
          }) +
            (implied.assumedCircular ? ` (${t('tr.consistencyCircular')})` : '')
        )
      );
      if (Math.abs(d) > 25) {
        const warn = el('p', 'sv-note');
        warn.textContent = t('tr.consistencyWarn');
        notes.append(warn);
      }
    }
  }
  root.append(facts);

  const addNote = (text: string): void => {
    const p = el('p', 'sv-note');
    p.textContent = text;
    notes.append(p);
  };

  const refusalText = (reason: EphemerisRefusal): string => {
    switch (reason) {
      case 'noT0':
        return t('tr.refuse.noT0');
      case 'noPeriod':
        return t('tr.refuse.noPeriod');
      case 'noFrame':
        return t('tr.refuse.noFrame');
      case 'mixedReferences': {
        const r = built as Extract<typeof built, { ok: false }>;
        return t('tr.refuse.mixed', {
          a: r.t0RefLabel ?? t('tr.unknownRef'),
          b: r.periodRefLabel ?? t('tr.unknownRef'),
        });
      }
    }
  };

  // ---- le temps, les transits les plus proches, la phase
  const readout = el('dl', 'exo-facts tp-readout');
  const eventList = el('ul', 'tp-events');
  const geoBox = el('div', 'tp-figure');
  const lcBox = el('div', 'tp-figure');
  let ms = input.initialMs ?? Date.now();
  let ephemeris: TransitEphemeris | null = null;
  const ra = host ? host[1] : 0;
  const dec = host ? host[2] : 0;

  const controls = el('div', 'tp-controls');
  const whenLabel = el('label', 'tp-when');
  whenLabel.textContent = t('tr.when');
  const when = el('input');
  when.type = 'datetime-local';
  when.step = '60';
  whenLabel.append(when);
  const mkBtn = (
    key: Parameters<typeof t>[0],
    on: () => void
  ): HTMLButtonElement => {
    const b = el('button', 'sv-btn tp-btn');
    b.type = 'button';
    b.textContent = t(key);
    b.addEventListener('click', on);
    return b;
  };

  /** L'instant `atMs` (UTC, à la Terre) ramené au barycentre, en jours TDB : l'échelle de l'éphéméride. */
  const jdTdbOf = (atMs: number): number => {
    const jdUtc = jdUtcFromDate(new Date(atMs));
    return jdUtc + tdbMinusUtcDays(jdUtc) - earthShiftDays(jdUtc, ra, dec);
  };

  function setTime(next: number): void {
    ms = next;
    when.value = inputValue(ms);
    input.onTime?.(ms);
    update();
  }
  function jumpTo(n: number): void {
    if (!ephemeris) return;
    const timing = transitTime(ephemeris, n);
    setTime(earthArrivalMs(timing.jdTdb, ra, dec));
  }
  function stepTransit(direction: -1 | 1): void {
    if (!ephemeris) return;
    // Les transits voisins, vus de la Terre : le plus proche au-delà d'une seconde dans la direction demandée.
    const epoch = Math.round(
      (jdTdbOf(ms) - ephemeris.t0Jd) / ephemeris.periodDays
    );
    const times: number[] = [];
    for (let n = epoch - 3; n <= epoch + 3; n++)
      times.push(earthArrivalMs(transitTime(ephemeris, n).jdTdb, ra, dec));
    const candidates = times.filter((at) =>
      direction === 1 ? at > ms + 1000 : at < ms - 1000
    );
    if (candidates.length === 0) return;
    setTime(
      direction === 1 ? Math.min(...candidates) : Math.max(...candidates)
    );
  }

  function kindLabel(kind: TransitKind): string {
    return t(kc(`tr.kind.${kind}`));
  }

  function update(): void {
    if (!ephemeris) return;
    const e = ephemeris;
    const jd = jdTdbOf(ms);
    const nowJd = jdTdbOf(Date.now());
    const ph = phaseAt(e, jd);
    // ---- la phase
    let phaseText: string;
    if (ph.sigmaBound === null)
      phaseText = t('tr.phaseNoSigma', { v: fmtFixed(ph.phase, 4) });
    else if (!ph.known)
      phaseText = t('tr.phaseUnknown', {
        // Au-delà de l'orbite entière, la phase ne veut plus rien dire : plafonné à 100 %.
        b: fmt(Math.min(ph.sigmaBound * 100, 100), 2),
        n: fmt(Math.abs(Math.round(ph.epoch)), 3),
      });
    else
      phaseText = t(kc('tr.phaseKnown'), {
        v: fmtFixed(ph.phase, 4),
        i: fmt(ph.sigmaIndependent!, 2),
        b: fmt(ph.sigmaBound, 2),
      });
    const phaseDt = el('dt');
    phaseDt.textContent = t('tr.phase');
    const phaseDd = el('dd');
    phaseDd.textContent = phaseText;
    readout.replaceChildren(phaseDt, phaseDd);

    // ---- les transits qui encadrent la date
    const around = transitsAround(e, jd, 1, 2);
    eventList.replaceChildren(
      ...around.map((timing) => {
        const li = el('li');
        const kind = kindLabel(transitKind(timing.cycles, timing.jdTdb, nowJd));
        const date = utcText(new Date(earthArrivalMs(timing.jdTdb, ra, dec)));
        if (timing.sigmaBoundDays === null)
          li.textContent = t('tr.eventNoSigma', { kind, date });
        else if (
          timing.cycles === 0 ||
          duration(timing.sigmaIndependentDays!) ===
            duration(timing.sigmaBoundDays)
        )
          li.textContent = t('tr.eventRef', {
            kind,
            date,
            i: duration(timing.sigmaIndependentDays!),
          });
        else
          li.textContent = t('tr.eventKnown', {
            kind,
            date,
            i: duration(timing.sigmaIndependentDays!),
            b: duration(timing.sigmaBoundDays),
          });
        return li;
      })
    );

    // ---- la géométrie et la courbe, à l'écart au milieu du transit le plus proche (vu du barycentre)
    // Phase non connue : ni planète ni curseur temporel (le modèle statique reste, sans repère de date).
    const nearest = Math.round(ph.epoch);
    const dtDays = ph.known ? jd - transitTime(e, nearest).jdTdb : null;
    drawGeometry(dtDays, ph.known);
    drawCurve(dtDays);
  }

  function drawGeometry(dtDays: number | null, phaseKnown = true): void {
    geoBox.replaceChildren();
    const title = el('h5', 'tp-subheading');
    title.textContent = t('tr.geo.title');
    geoBox.append(title);
    if (conj || impossible) {
      const p = el('p', 'sv-note');
      p.textContent = conj ? t('tr.geo.conj') : t('tr.geo.impossible');
      geoBox.append(p);
      return;
    }
    if (!block.b || !block.rr || !block.du) {
      const p = el('p', 'sv-note');
      p.textContent = t('tr.geo.none');
      geoBox.append(p);
      return;
    }
    const b = block.b[0];
    const k = block.rr[0];
    const half = Math.sqrt(Math.max(0, (1 + k) ** 2 - b * b));
    const t14 = block.du[0] / 24;
    // Position le long de la corde, en rayons de l'étoile, à vitesse constante : ±half aux premier et dernier contacts.
    const along = dtDays === null ? 0 : (dtDays / (t14 / 2)) * half;
    const onDiagram = dtDays !== null && Math.abs(along) <= half * 1.6;
    const inTransit = dtDays !== null && Math.abs(along) <= half;
    const W = 200;
    const H = 100;
    const cx = W / 2;
    const cy = H / 2;
    const s = svg('svg', {
      viewBox: `0 0 ${W} ${H}`,
      class: 'tp-svg',
      role: 'img',
      'aria-label': t('tr.geo.alt'),
    });
    s.append(
      svg('circle', { cx, cy, r: STAR_R, class: 'tp-star' }),
      svg('line', {
        x1: cx - half * STAR_R * 1.6,
        x2: cx + half * STAR_R * 1.6,
        y1: cy - b * STAR_R,
        y2: cy - b * STAR_R,
        class: 'tp-chord',
      })
    );
    const pr = Math.max(k * STAR_R, 0);
    if (onDiagram) {
      const px = cx + along * STAR_R;
      const py = cy - b * STAR_R;
      s.append(svg('circle', { cx: px, cy: py, r: pr, class: 'tp-planet' }));
      if (pr < 2)
        s.append(svg('circle', { cx: px, cy: py, r: 4, class: 'tp-ring' }));
    }
    geoBox.append(s);
    if (!phaseKnown) {
      const unknown = el('p', 'sv-note');
      unknown.textContent = t('tr.geo.unknown');
      geoBox.append(unknown);
    }
    if (dtDays !== null) {
      const caption = el('p', 'sv-note');
      caption.textContent = inTransit ? t('tr.geo.in') : t('tr.geo.out');
      geoBox.append(caption);
    }
    const note = el('p', 'sv-note');
    note.textContent = t('tr.geo.note', { k: fmt(k, 3) });
    geoBox.append(note);
    if (onDiagram && k * STAR_R < 2) {
      const tiny = el('p', 'sv-note');
      tiny.textContent = t('tr.geo.tiny');
      geoBox.append(tiny);
    }
  }

  function drawCurve(dtDays: number | null): void {
    lcBox.replaceChildren();
    const title = el('h5', 'tp-subheading');
    title.textContent = t('tr.lc.title');
    lcBox.append(title);
    if (conj || impossible) {
      const p = el('p', 'sv-note');
      p.textContent = conj ? t('tr.lc.conj') : t('tr.lc.impossible');
      lcBox.append(p);
      return;
    }
    if (!model) {
      const p = el('p', 'sv-note');
      p.textContent = t('tr.lc.none');
      lcBox.append(p);
      return;
    }
    const W = 240;
    const H = 110;
    const left = 30;
    const right = 8;
    const top = 10;
    const bottom = 24;
    const range = model.durationDays; // ±T14 autour du milieu
    const yTop = 1;
    const yBottom = 1 - model.depth * 1.3;
    const x = (dt: number): number =>
      left + ((dt + range) / (2 * range)) * (W - left - right);
    const y = (f: number): number =>
      top + ((yTop - f) / (yTop - yBottom)) * (H - top - bottom);
    const points: string[] = [];
    const N = 160;
    for (let i = 0; i <= N; i++) {
      const dt = -range + (2 * range * i) / N;
      points.push(`${fmtNum(x(dt))},${fmtNum(y(modelFlux(model, dt)))}`);
    }
    const hours = model.durationDays * 24;
    const s = svg('svg', {
      viewBox: `0 0 ${W} ${H}`,
      class: 'tp-svg',
      role: 'img',
      'aria-label': t('tr.lc.alt', {
        d: fmt(model.depth * 100, 3),
        h: fmt(hours, 3),
      }),
    });
    s.append(
      svg('line', {
        x1: left,
        x2: W - right,
        y1: y(1),
        y2: y(1),
        class: 'tp-axis',
      }),
      svg('polyline', { points: points.join(' '), class: 'tp-curve' })
    );
    const tx = (x0: number, anchor: string, text: string): SVGTextElement => {
      const node = svg('text', {
        x: x0,
        y: H - 8,
        'text-anchor': anchor,
        class: 'tp-label',
      });
      node.textContent = text;
      return node;
    };
    s.append(
      tx(x(-range), 'start', fmt(-hours, 2)),
      tx(x(0), 'middle', '0'),
      tx(x(range), 'end', fmt(hours, 2))
    );
    const yl = svg('text', { x: 2, y: top + 4, class: 'tp-label' });
    yl.textContent = '100 %';
    const yl2 = svg('text', {
      x: 2,
      y: y(1 - model.depth) + 3,
      class: 'tp-label',
    });
    yl2.textContent = `${fmtFixed((1 - model.depth) * 100, 2)} %`;
    s.append(yl, yl2);
    if (dtDays !== null && Math.abs(dtDays) <= range)
      s.append(
        svg('line', {
          x1: x(dtDays),
          x2: x(dtDays),
          y1: top,
          y2: H - bottom,
          class: 'tp-cursor',
        })
      );
    const axis = el('p', 'sv-note tp-axis-note');
    axis.textContent = `${t('tr.lc.axisX')} · ${t('tr.lc.axisY')}`;
    lcBox.append(s, axis);
    const lines = [t('tr.lc.note')];
    if (model.contacts === 'boxNoIngress') lines.push(t('tr.lc.box'));
    if (model.depthConsistent === false) lines.push(t('tr.lc.depthMismatch'));
    if (model.grazing) lines.push(t('tr.lc.grazing'));
    for (const text of lines) {
      const p = el('p', 'sv-note');
      p.textContent = text;
      lcBox.append(p);
    }
  }
  const fmtNum = (v: number): string => String(Math.round(v * 100) / 100);

  // ---- l'assemblage
  // Le temps de l'archive d'une planète non détectée en transit est une conjonction inférée, pas un transit.
  if (block.t0 && conj) addNote(t('tr.conjunction'));
  if (geoMixedNames && !conj)
    addNote(t('tr.geoMixed', { names: geoMixedNames.join(', ') }));
  if (!built.ok) {
    addNote(refusalText(built.reason));
    if (input.fromAddress) addNote(t('tr.addr.refused'));
  } else {
    ephemeris = built.ephemeris;
    const e = ephemeris;
    if (ephemerisStatus(built) === 'nominal') addNote(t('tr.nominal'));
    if (!e.frame.originExact)
      addNote(t('tr.frameOrigin', { frame: e.frame.label }));
    if (e.frame.assumed)
      addNote(
        t('tr.frameAssumed', {
          frame: e.frame.label,
          s: duration(e.systematicDays),
        })
      );
    when.value = inputValue(ms);
    when.addEventListener('change', () => {
      const parsed = parseInput(when.value);
      if (parsed !== null) setTime(parsed);
    });
    controls.append(
      whenLabel,
      mkBtn(kc('tr.btn.prev'), () => stepTransit(-1)),
      mkBtn(kc('tr.btn.ref'), () => jumpTo(0)),
      mkBtn(kc('tr.btn.next'), () => stepTransit(1)),
      mkBtn('tr.btn.now', () => setTime(Date.now()))
    );
    const nearestTitle = el('h5', 'tp-subheading');
    nearestTitle.textContent = t(kc('tr.nearest'));
    const unc = el('p', 'sv-note');
    unc.textContent = t('tr.uncNote');
    root.append(controls, readout, nearestTitle, eventList, unc, geoBox, lcBox);
    update();
  }
  root.append(notes);
  if (!built.ok) {
    // Sans éphéméride, la courbe modèle reste possible (elle ne dépend pas du temps) : montrée au repos.
    drawGeometry(null);
    drawCurve(null);
    root.append(geoBox, lcBox);
  }
  return {
    element: root,
    propagable: built.ok,
    dispose: () => root.remove(),
  };
}
