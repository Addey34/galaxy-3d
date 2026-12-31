/**
 * LE JOURNAL DE MISSION (GAL-INSTRUMENTAL-EXPLORATION-001) : une lecture CHRONOLOGIQUE de ce que les sources de
 * Galaxy documentent d'une sonde ou d'un corps. Module PUR, testé.
 *
 * Il n'écrit aucune date : les événements viennent de l'index des relevés (`virtual:mission-events`), les
 * observations des fiches et des profils (`virtual:observation-records`), le lancement de la fiche de la sonde.
 * Il ne fait que les JOINDRE, les ranger et dire ce qu'on ne sait pas.
 *
 * Quatre distinctions tenues :
 *   - l'instant de la SOURCE (`atMs`) et celui que la SCÈNE prendrait (`sceneMs`), différents pour un contact ;
 *   - un événement postérieur à la lecture du relevé est PRÉDIT, jamais présenté comme mesuré ;
 *   - une observation datée n'est pas la date de la scène : aucune entrée d'observation n'en change ;
 *   - une sonde atmosphérique (Huygens, sonde Galileo) n'est pas l'orbiteur qui l'a portée : ses entrées ont
 *     `craft: null` et ne se confondent avec aucun engin du catalogue.
 */
import type {
  InstrumentObservationLink,
  ProbeObservationLink,
} from '@/config/instrumentObservations';
import type { MissionEvent, MissionEventKind } from './missionEvents';
import type { ObservationRecord } from './observationRecords';

export type JournalKind = 'launch' | MissionEventKind | 'observation';

/** Les natures, dans l'ordre où les filtres les proposent. */
export const JOURNAL_KINDS: readonly JournalKind[] = [
  'launch',
  'flyby',
  'orbit-insertion',
  'surface-contact',
  'perihelion',
  'perijove',
  'observation',
];

export type JournalSubject =
  { type: 'craft'; name: string } | { type: 'body'; name: string };

export interface JournalEntry {
  /** Stable pour un même contenu : le journal rouvre sur la même entrée. */
  readonly id: string;
  readonly kind: JournalKind;
  /** La sonde du catalogue ; `null` pour une mesure d'une sonde atmosphérique qui n'y est pas. */
  readonly craft: string | null;
  readonly body: string | null;
  /** L'instant de la source, en ms ; `null` : non daté. */
  readonly atMs: number | null;
  /** La fin d'un intervalle d'observation, en ms. */
  readonly endMs: number | null;
  /** L'instant que la scène prendrait ; `null` : cette entrée ne déplace pas la date. */
  readonly sceneMs: number | null;
  /** `day` : la source ne donne qu'un jour. */
  readonly precision: 'instant' | 'day';
  readonly predicted: boolean;
  readonly event?: MissionEvent;
  readonly observation?: {
    readonly record: ObservationRecord;
    /** Les relations déclarées (une par sonde du catalogue). */
    readonly links: readonly InstrumentObservationLink[];
    /** Présent pour une sonde atmosphérique. */
    readonly probe?: ProbeObservationLink;
  };
}

export interface JournalSources {
  readonly events: readonly MissionEvent[];
  readonly records: readonly ObservationRecord[];
  readonly links: readonly InstrumentObservationLink[];
  readonly probes: readonly ProbeObservationLink[];
  /** Les sondes du catalogue, avec leur jour de lancement. */
  readonly crafts: readonly { name: string; launchDate: string }[];
}

/** Le corps d'un événement : un périhélie se compte au Soleil, un périjove à Jupiter. */
export function eventBody(event: MissionEvent): string {
  if (event.kind === 'perihelion') return 'sun';
  if (event.kind === 'perijove') return 'jupiter';
  return event.body!;
}

/** Un événement postérieur au jour de lecture du relevé est une prédiction. */
export function isPredicted(event: MissionEvent): boolean {
  const retrieved = event.detail?.retrieved;
  if (!retrieved) return false;
  return Date.parse(event.at) > Date.parse(`${retrieved}T23:59:59Z`);
}

function fromEvent(event: MissionEvent): JournalEntry {
  const scene = Date.parse(event.at);
  const observed = event.detail?.observedAt;
  return {
    id: `${event.kind}:${event.craft}:${eventBody(event)}:${event.at}`,
    kind: event.kind,
    craft: event.craft,
    body: eventBody(event),
    atMs: observed ? Date.parse(observed) : scene,
    endMs: null,
    sceneMs: scene,
    precision: 'instant',
    predicted: isPredicted(event),
    event,
  };
}

function fromLaunch(craft: { name: string; launchDate: string }): JournalEntry {
  const day = Date.parse(`${craft.launchDate}T00:00:00Z`);
  return {
    id: `launch:${craft.name}`,
    kind: 'launch',
    craft: craft.name,
    body: 'earth',
    atMs: day,
    endMs: null,
    sceneMs: day,
    precision: 'day',
    predicted: false,
  };
}

const parseDate = (iso: string | null): number | null =>
  iso === null ? null : Date.parse(iso);

function fromProduct(
  record: ObservationRecord,
  links: readonly InstrumentObservationLink[],
  craft: string | null
): JournalEntry {
  // Dans le journal d'UNE sonde, l'intervalle d'un produit qui mêle plusieurs missions n'est pas le sien
  // (Dioné : Voyager 1980 à côté de Cassini) : l'entrée est non datée, et la période du produit se dit à part.
  const own = !(craft && record.mixed);
  return {
    id: `observation:${record.id}${craft ? `:${craft}` : ''}`,
    kind: 'observation',
    craft,
    body: record.body,
    atMs: own ? parseDate(record.from) : null,
    endMs: own ? parseDate(record.to) : null,
    sceneMs: null,
    precision: 'day',
    predicted: false,
    observation: { record, links },
  };
}

function fromProbe(
  record: ObservationRecord,
  probe: ProbeObservationLink
): JournalEntry {
  const from = parseDate(record.from);
  return {
    id: `observation:${record.id}`,
    kind: 'observation',
    craft: null,
    body: record.body,
    atMs: from,
    endMs: parseDate(record.to),
    sceneMs: from,
    precision: 'instant',
    predicted: false,
    observation: { record, links: [], probe },
  };
}

/** L'ordre : chronologique, les entrées non datées à la fin, départagées par identifiant. */
export function sortJournal(entries: readonly JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => {
    if (a.atMs !== b.atMs) {
      if (a.atMs === null) return 1;
      if (b.atMs === null) return -1;
      return a.atMs - b.atMs;
    }
    return a.id.localeCompare(b.id);
  });
}

export function buildJournal(
  subject: JournalSubject,
  sources: JournalSources
): JournalEntry[] {
  const out: JournalEntry[] = [];
  const records = new Map(sources.records.map((r) => [r.id, r]));
  const wanted = (craft: string, body: string): boolean =>
    subject.type === 'craft' ? craft === subject.name : body === subject.name;

  for (const event of sources.events)
    if (wanted(event.craft, eventBody(event))) out.push(fromEvent(event));

  if (subject.type === 'craft') {
    const craft = sources.crafts.find((c) => c.name === subject.name);
    if (craft) out.push(fromLaunch(craft));
  }

  // Les produits reliés : une entrée par produit, avec ses sondes (toutes pour un corps).
  const byProduct = new Map<string, InstrumentObservationLink[]>();
  for (const link of sources.links) {
    const record = records.get(link.product);
    if (!record) continue;
    if (!wanted(link.craft, record.body)) continue;
    const list = byProduct.get(link.product) ?? [];
    list.push(link);
    byProduct.set(link.product, list);
  }
  // Des images rapprochées du même instrument aux mêmes bornes (dix lieux de Mercure, neuf de Titan) feraient dix fois la même ligne,
  // au même titre et à la même date : une seule les dit.
  const shownRegions = new Set<string>();
  for (const [product, links] of byProduct) {
    const record = records.get(product)!;
    if (record.regional) {
      const same = [record.body, record.instrument, record.from, record.to];
      const key = same.join('|');
      if (shownRegions.has(key)) continue;
      shownRegions.add(key);
    }
    out.push(
      fromProduct(record, links, subject.type === 'craft' ? subject.name : null)
    );
  }

  // Les sondes atmosphériques : sur leur corps, et chez la sonde qui les a portées.
  for (const probe of sources.probes) {
    const record = records.get(`profile-${probe.body}`);
    if (!record) continue;
    const shown =
      subject.type === 'body'
        ? subject.name === probe.body
        : probe.carrier.craft === subject.name;
    if (shown) out.push(fromProbe(record, probe));
  }

  return sortJournal(out);
}

/** Combien d'entrées de chaque nature ; une nature absente n'y figure pas. */
export function kindCounts(
  entries: readonly JournalEntry[]
): ReadonlyMap<JournalKind, number> {
  const counts = new Map<JournalKind, number>();
  for (const kind of JOURNAL_KINDS) {
    const n = entries.filter((e) => e.kind === kind).length;
    if (n > 0) counts.set(kind, n);
  }
  return counts;
}

/** Un filtre vide montre tout : on ne se retrouve jamais devant une liste vidée par erreur. */
export function filterJournal(
  entries: readonly JournalEntry[],
  hidden: ReadonlySet<JournalKind>
): JournalEntry[] {
  const kept = entries.filter((e) => !hidden.has(e.kind));
  return kept.length === 0 ? [...entries] : kept;
}

/** Les corps qui ont au moins une entrée, dans l'ordre alphabétique des clés. */
export function journalBodies(sources: JournalSources): string[] {
  const bodies = new Set<string>();
  for (const event of sources.events) bodies.add(eventBody(event));
  for (const link of sources.links) {
    const record = sources.records.find((r) => r.id === link.product);
    if (record) bodies.add(record.body);
  }
  for (const probe of sources.probes) bodies.add(probe.body);
  return [...bodies].sort();
}

/**
 * Cette entrée se montre-t-elle dans la scène ? Un événement et un lancement demandent que la trajectoire livrée
 * couvre l'instant ; une mesure de sonde atmosphérique montre son corps, que la scène place à toute date ; une
 * observation sans date de scène n'a rien à y faire.
 */
export type Representability = 'yes' | 'no-date' | 'outside-trajectory';

/**
 * La couverture que rend `trajectoryCoverage` est rentrée de 120 s à chaque bout, et sa grille en TDB, avance de
 * 69 s sur l'UTC, lue comme de l'UTC : la fin RÉELLE d'une trajectoire est 51 s après `toMs`. Sans cette marge,
 * l'entrée de Cassini dans Saturne (34 s après `toMs`, servie par la grille) serait dite hors trajectoire.
 */
const COVERAGE_END_SLACK_MS = 50_000;

export function representability(
  entry: JournalEntry,
  coverage: (craft: string) => { fromMs: number; toMs: number } | null
): Representability {
  if (entry.sceneMs === null) return 'no-date';
  if (entry.craft === null || entry.kind === 'observation') return 'yes';
  const range = coverage(entry.craft);
  if (!range) return 'outside-trajectory';
  return entry.sceneMs >= range.fromMs &&
    entry.sceneMs <= range.toMs + COVERAGE_END_SLACK_MS
    ? 'yes'
    : 'outside-trajectory';
}
