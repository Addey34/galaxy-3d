/**
 * LES ÉVÉNEMENTS DE MISSION, RÉSOLUS PAR UN SÉLECTEUR (GAL-MISSION-EXPLORATION-002).
 *
 * Cinq relevés dérivés des trajectoires Horizons existent déjà (`src/seo/*.json`, générés par
 * `pnpm flybys:generate`, `orbits:generate`, `contacts:generate`, `perihelia:generate`,
 * `perijoves:generate`) : survols, mises en orbite, contacts de surface, périhélies, périjoves.
 * Une visite guidée qui veut montrer l'un d'eux ne doit PAS recopier sa date (elle deviendrait fausse à la
 * prochaine révision d'Horizons, ce que le guetteur de dérive constate déjà pour les périhélies) : elle
 * le NOMME par un sélecteur et ce module le résout, à l'exécution, sur l'index que le build dérive des
 * relevés (`virtual:mission-events`, `vite.config.ts`).
 *
 * Module PUR, sans entrée/sortie ni DOM : le greffon du build (Node), le lecteur de visites et les tests
 * l'importent tels quels. Imports relatifs seulement, car la configuration de Vite ne résout pas `@/`.
 *
 * QUATRE ISSUES, jamais une date « au plus proche » : `ok`, `absent` (aucun relevé ne correspond),
 * `ambiguous` (plusieurs correspondent et le sélecteur ne départage pas : un survol de la Terre par
 * Rosetta existe en 2005, 2007 et 2009). L'hôte n'applique AUCUNE date dans les deux derniers cas.
 */

/** Les cinq natures d'événement, dans le vocabulaire des visites (kebab-case, comme les cibles). */
export const MISSION_EVENT_KINDS = [
  'flyby',
  'orbit-insertion',
  'surface-contact',
  'perihelion',
  'perijove',
] as const;
export type MissionEventKind = (typeof MISSION_EVENT_KINDS)[number];

/**
 * Ce qui désigne UN événement. `craft` est l'identifiant de la sonde du registre des sondes.
 *  - `body` : le corps survolé, orbité ou touché ; interdit pour un périhélie (le Soleil) et un périjove
 *    (Jupiter) ;
 *  - `occurrence` : le rang chronologique (1 = le plus ancien) parmi les événements de même sonde, même nature
 *    et même corps. Optionnel : absent, le sélecteur doit désigner un événement UNIQUE ;
 *  - `pj` : le numéro de périjove de la NASA, réservé à `perijove`.
 */
export interface MissionEventSelector {
  craft: string;
  event: MissionEventKind;
  body?: string;
  occurrence?: number;
  pj?: number;
}

/** Un événement de l'index : l'instant que la SCÈNE doit prendre, et ce qui le range. */
export interface MissionEvent {
  craft: string;
  kind: MissionEventKind;
  /** Le corps survolé, orbité ou touché ; absent pour un périhélie et un périjove. */
  body?: string;
  /**
   * L'instant, ISO 8601 en UTC. Pour un contact de surface c'est `sceneAt` du relevé (l'instant où la page
   * du contact ouvre la scène, quelques secondes AVANT le niveau de 1 bar de Cassini), pas `at`.
   */
  at: string;
  /** Rang chronologique parmi (sonde, nature, corps), à partir de 1. */
  rank: number;
  /** Numéro de périjove (NASA), pour `perijove` seulement. */
  pj?: number;
  /** Ce que le relevé publie à côté de la date (GAL-INSTRUMENTAL-EXPLORATION-001), pour le journal. */
  detail?: MissionEventDetail;
}

/** La façon dont une sonde a touché un corps, telle que le relevé des contacts la nomme. */
export type ContactKind = 'rest' | 'touch' | 'entry' | 'impact' | 'ground';

/**
 * Les grandeurs et la provenance d'un événement, LUES dans le relevé (aucune n'est recalculée ici). Les
 * distances sont au CENTRE du corps ; `altitudeKm` n'existe que là où le relevé la publie (périhélie : au-dessus
 * du rayon solaire ; périjove : au-dessus du rayon équatorial de Jupiter).
 */
export interface MissionEventDetail {
  /** L'instant lu sur la trajectoire, SEULEMENT quand la scène en prend un autre (contact). */
  observedAt?: string;
  distanceKm?: number;
  altitudeKm?: number;
  speedKmS?: number;
  contact?: ContactKind;
  /** La solution de trajectoire Horizons dont l'événement est tiré. */
  solution: string;
  /** Le jour où le relevé a été lu : un événement postérieur est une prédiction. */
  retrieved: string;
}

/** Un événement que la mesure n'a PAS daté, avec la raison écrite dans le relevé. */
export interface UndatedMissionEvent {
  craft: string;
  kind: 'orbit-insertion' | 'surface-contact';
  body: string;
  reason: string;
}

export type MissionEventIndex = readonly MissionEvent[];

/** Les champs publiés à côté de la date ; absents d'un relevé réduit à ses dates (tests). */
interface PublishedFields {
  distanceKm?: number;
  altitudeKm?: number;
  speedKmS?: number;
  solution?: string;
  retrieved?: string;
}

type Exclusion = { probe: string; body: string; reason: string };

/** Les cinq relevés tels que `src/seo/*.json` les porte : seuls les champs lus ici sont déclarés. */
export interface MissionEventSources {
  flybys: {
    events: (PublishedFields & {
      probe: string;
      body: string;
      closestAt: string;
      closestKm?: number;
    })[];
  };
  insertions: {
    insertions: (PublishedFields & {
      probe: string;
      body: string;
      at: string;
    })[];
    excluded?: Exclusion[];
  };
  contacts: {
    contacts: (PublishedFields & {
      probe: string;
      body: string;
      at: string;
      sceneAt?: string;
      kind?: string;
      relativeSpeedKmS?: number;
    })[];
    excluded?: Exclusion[];
  };
  perihelia: { perihelia: (PublishedFields & { probe: string; at: string })[] };
  perijoves: {
    perijoves: (PublishedFields & { probe: string; pj: number; at: string })[];
  };
}

/** Le détail d'une ligne de relevé ; `undefined` si elle ne porte pas sa provenance. */
function detailOf(
  row: PublishedFields,
  extra: Partial<MissionEventDetail> = {}
): MissionEventDetail | undefined {
  if (row.solution === undefined || row.retrieved === undefined)
    return undefined;
  const detail: MissionEventDetail = {
    solution: row.solution,
    retrieved: row.retrieved,
    ...extra,
  };
  if (row.distanceKm !== undefined) detail.distanceKm = row.distanceKm;
  if (row.altitudeKm !== undefined) detail.altitudeKm = row.altitudeKm;
  if (row.speedKmS !== undefined) detail.speedKmS = row.speedKmS;
  return detail;
}

/**
 * Les événements que les relevés EXCLUENT faute de mesure (mise en orbite ou contact), avec leur raison : une
 * absence qui se dit, jamais un événement sans date glissé dans la chronologie.
 */
export function undatedMissionEvents(
  sources: MissionEventSources
): UndatedMissionEvent[] {
  const read = (
    kind: UndatedMissionEvent['kind'],
    rows: Exclusion[] = []
  ): UndatedMissionEvent[] =>
    rows.map((r) => ({
      craft: r.probe,
      kind,
      body: r.body,
      reason: r.reason,
    }));
  return [
    ...read('orbit-insertion', sources.insertions.excluded),
    ...read('surface-contact', sources.contacts.excluded),
  ];
}

/** Un identifiant de sonde ou de corps : kebab-case, comme `targetName` du schéma des visites. */
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function assertEvent(event: Omit<MissionEvent, 'rank'>, where: string): void {
  if (!NAME.test(event.craft))
    throw new Error(`${where} : sonde illisible « ${event.craft} »`);
  if (event.body !== undefined && !NAME.test(event.body))
    throw new Error(`${where} : corps illisible « ${event.body} »`);
  if (!ISO_Z.test(event.at) || Number.isNaN(Date.parse(event.at)))
    throw new Error(`${where} : instant illisible « ${event.at} »`);
}

/**
 * L'index de tous les événements, trié par instant puis par sonde, avec le rang de chacun. Lève sur une
 * ligne illisible ou sur deux événements identiques (même sonde, nature, corps, instant) : un relevé qui se
 * répète rendrait un sélecteur ambigu sans que personne ne le voie.
 */
export function buildMissionEventIndex(
  sources: MissionEventSources
): MissionEventIndex {
  const withDetail = (
    event: Omit<MissionEvent, 'rank'>,
    detail: MissionEventDetail | undefined
  ): Omit<MissionEvent, 'rank'> => (detail ? { ...event, detail } : event);
  const raw: Omit<MissionEvent, 'rank'>[] = [
    ...sources.flybys.events.map((e) =>
      withDetail(
        {
          craft: e.probe,
          kind: 'flyby' as const,
          body: e.body,
          at: e.closestAt,
        },
        detailOf(
          e,
          e.closestKm === undefined ? {} : { distanceKm: e.closestKm }
        )
      )
    ),
    ...sources.insertions.insertions.map((e) =>
      withDetail(
        {
          craft: e.probe,
          kind: 'orbit-insertion' as const,
          body: e.body,
          at: e.at,
        },
        detailOf(e)
      )
    ),
    ...sources.contacts.contacts.map((e) => {
      const scene = e.sceneAt ?? e.at;
      const extra: Partial<MissionEventDetail> = {};
      if (scene !== e.at) extra.observedAt = e.at;
      if (
        e.kind === 'rest' ||
        e.kind === 'touch' ||
        e.kind === 'entry' ||
        e.kind === 'impact' ||
        e.kind === 'ground'
      )
        extra.contact = e.kind;
      // Une entrée atmosphérique publie la vitesse RELATIVE à la planète en rotation, pas `speedKmS`.
      if (e.relativeSpeedKmS !== undefined) extra.speedKmS = e.relativeSpeedKmS;
      return withDetail(
        {
          craft: e.probe,
          kind: 'surface-contact' as const,
          body: e.body,
          at: scene,
        },
        detailOf(e, extra)
      );
    }),
    ...sources.perihelia.perihelia.map((e) =>
      withDetail(
        { craft: e.probe, kind: 'perihelion' as const, at: e.at },
        detailOf(e)
      )
    ),
    ...sources.perijoves.perijoves.map((e) =>
      withDetail(
        { craft: e.probe, kind: 'perijove' as const, at: e.at, pj: e.pj },
        detailOf(e)
      )
    ),
  ];
  raw.forEach((event, i) => assertEvent(event, `événement ${i}`));
  raw.sort(
    (a, b) =>
      Date.parse(a.at) - Date.parse(b.at) ||
      a.craft.localeCompare(b.craft) ||
      a.kind.localeCompare(b.kind) ||
      (a.body ?? '').localeCompare(b.body ?? '')
  );
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  return raw.map((event) => {
    const group = `${event.craft}|${event.kind}|${event.body ?? ''}`;
    const identity = `${group}|${event.at}`;
    if (seen.has(identity))
      throw new Error(`événement de mission en double : ${identity}`);
    seen.add(identity);
    const rank = (counts.get(group) ?? 0) + 1;
    counts.set(group, rank);
    return { ...event, rank };
  });
}

export type MissionEventResolution =
  | { status: 'ok'; event: MissionEvent; date: Date }
  | { status: 'absent' }
  | { status: 'ambiguous'; count: number };

/**
 * Le sélecteur formé de façon COHÉRENTE ? Une règle pour le schéma des visites ET pour l'hôte (qui refuse
 * un sélecteur incohérent plutôt que de le deviner) : un corps pour un survol, une mise en orbite et un
 * contact ; aucun pour un périhélie et un périjove ; `pj` seulement pour un périjove, qui n'a pas de rang.
 * Rend les messages d'erreur, vide si le sélecteur est cohérent.
 */
export function missionSelectorIssues(
  selector: MissionEventSelector
): string[] {
  const issues: string[] = [];
  const needsBody =
    selector.event === 'flyby' ||
    selector.event === 'orbit-insertion' ||
    selector.event === 'surface-contact';
  if (needsBody && selector.body === undefined)
    issues.push(`« ${selector.event} » dépend d’un corps : le nommer`);
  if (!needsBody && selector.body !== undefined)
    issues.push(
      `« ${selector.event} » ne dépend d’aucun corps : le nommer n’aurait aucun effet`
    );
  if (selector.event === 'perijove') {
    if (selector.pj === undefined)
      issues.push('un périjove se désigne par son numéro `pj`');
    if (selector.occurrence !== undefined)
      issues.push(
        'un périjove se désigne par `pj`, pas par un rang : `occurrence` n’aurait aucun effet'
      );
  } else {
    if (selector.pj !== undefined)
      issues.push(
        `« ${selector.event} » n’a pas de numéro de périjove : \`pj\` n’aurait aucun effet`
      );
  }
  return issues;
}

/**
 * Résout UN événement. Un sélecteur incohérent (cf. `missionSelectorIssues`) ne correspond à rien :
 * `absent`, jamais une devinette. `occurrence` choisit par rang ; sans lui, plusieurs correspondances
 * donnent `ambiguous`.
 */
export function resolveMissionEvent(
  index: MissionEventIndex,
  selector: MissionEventSelector
): MissionEventResolution {
  if (missionSelectorIssues(selector).length > 0) return { status: 'absent' };
  const matches = index.filter(
    (event) =>
      event.craft === selector.craft &&
      event.kind === selector.event &&
      (selector.body === undefined || event.body === selector.body) &&
      (selector.pj === undefined || event.pj === selector.pj)
  );
  const chosen =
    selector.occurrence === undefined
      ? matches
      : matches.filter((event) => event.rank === selector.occurrence);
  if (chosen.length === 0) return { status: 'absent' };
  if (chosen.length > 1) return { status: 'ambiguous', count: chosen.length };
  const event = chosen[0]!;
  return { status: 'ok', event, date: new Date(event.at) };
}

/**
 * La tolérance entre l'instant demandé et celui que la scène porte une fois le saut appliqué, en
 * millisecondes. La visite tourne à 1:1 (`setTimeScale 1` précède tout saut, exigé par les tests des visites) :
 * entre l'application du saut et le moment où l'hôte lit la scène, l'horloge n'avance que de la durée de
 * l'attente, bornée par `DATE_SETTLE_TIMEOUT_MS` (25 s) du moteur ; 30 s la couvrent, une autre date en est
 * très loin (la plus proche paire d'événements d'une même sonde est séparée de plusieurs jours).
 */
export const MISSION_DATE_TOLERANCE_MS = 30_000;

/** La date de la scène est-elle celle de l'événement demandé, à la tolérance près ? */
export function sceneMatchesEvent(sceneDate: Date, eventDate: Date): boolean {
  const gap = sceneDate.getTime() - eventDate.getTime();
  // L'horloge avance (1:1) : la scène est AU PLUS TARD de la tolérance après l'instant, jamais avant.
  return gap >= -1000 && gap <= MISSION_DATE_TOLERANCE_MS;
}
