/**
 * LE GREFFON DES MONDES : ce que le navigateur reçoit au démarrage, et ce qui voyage avec un monde tardif.
 *
 * Il fait trois choses, toutes dérivées des fiches du disque :
 *
 *   1. `virtual:entity-records` et `virtual:world-traits` : les fiches et leurs particularités. Au navigateur, sans les mondes
 *      tardifs (`lateWorlds.ts`) ; aux tests et aux pages générées, toutes ;
 *   2. les tables du démarrage dont les clés sont des corps (ordre, relevé des faits, albédos, index des noms) perdent les mondes
 *      tardifs, côté navigateur seulement ;
 *   3. `virtual:late-worlds` (l'index, chargé au premier besoin), `virtual:late-shelf/<famille>` (les chargeurs d'une famille) et
 *      `virtual:late-world/<paquet>` : tout ce qu'un monde demande, ses textes dans les quatre langues compris (2 Ko).
 *
 * L'ENTRÉE/SORTIE est ici, les règles dans `lateWorlds.ts` et `worldTraits.ts`. `root` se remplace par un dossier d'essai :
 * c'est ainsi que `lateWorlds.test.ts` ajoute 200 mondes et compare les modules du démarrage.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { LocalizedText } from '../types';
import { lateOwner } from '../../scripts/lib/startup-manifest.mjs';
import { shelfOf } from '../core/lateShelf';
import { clientFactSnapshot } from './clientFactSnapshot';
import {
  KM_PER_AU,
  isCompanion,
  lateCraft,
  lateWorlds,
  onlyBodies,
  startupRecord,
  tightestMoon,
  type LateWorld,
  type WorldRecord,
} from './lateWorlds';
import {
  buildWorldTraits,
  type TraitProduct,
  type TraitRecord,
} from './worldTraits';

const RECORDS_ID = 'virtual:entity-records';
const CRAFT_ID = 'virtual:spacecraft-records';
const TRAITS_ID = 'virtual:world-traits';
const INDEX_ID = 'virtual:late-worlds';
const PACKET_PREFIX = 'virtual:late-world/';
/** Une étagère de chargeurs (`shelfOf`) : une adresse directe n'en charge qu'une. */
const SHELF_PREFIX = 'virtual:late-shelf/';

/** Ce que seul le dépôt lit dans une fiche : jamais livré, ni au démarrage ni avec un monde tardif. */
export const REPOSITORY_ONLY_FIELDS: readonly string[] = [
  '$schema',
  'notes',
  'coverageNote',
];
/** Lus par l'inventaire et les tests, ou déjà rendus par `virtual:world-traits` : pas livrés au navigateur. */
export const SERVER_ONLY_FIELDS: readonly string[] = [
  'gaps',
  'publishedRotation',
  'measuredTint',
  'startup',
];

/**
 * La même chose dans le bloc `model` d'une fiche (lot 45) : la référence d'un albédo et l'écart de rayon admis ne sont lus que par les
 * pages générées et l'inventaire ; une couleur sans source (`null`) se lit comme un champ absent.
 */
export function slimModel<T>(record: T): T {
  const config = (record as { config?: { model?: Record<string, unknown> } })
    .config;
  const elements = (
    record as { elements?: { model?: Record<string, unknown> } }
  ).elements;
  const slim = (model: Record<string, unknown>): Record<string, unknown> => {
    const { albedoSource: _a, radiusMismatch: _r, ...rest } = model;
    if (rest['colourSource'] === null) delete rest['colourSource'];
    return rest;
  };
  return {
    ...record,
    ...(config?.model
      ? { config: { ...config, model: slim(config.model) } }
      : {}),
    ...(elements?.model
      ? { elements: { ...elements, model: slim(elements.model) } }
      : {}),
  };
}

type FullRecord = WorldRecord &
  TraitRecord & {
    readonly facts?: {
      readonly radiusKm?: { readonly value?: unknown };
      readonly distanceAU?: { readonly value?: number | { $km?: number } };
    };
    readonly config?: Record<string, unknown>;
    readonly elements?: Record<string, unknown>;
  };

interface CraftRecord {
  readonly id: string;
  readonly startup?: false;
  readonly color: string;
  readonly displayName: LocalizedText;
  readonly launchDate: string;
  readonly satelliteOf?: readonly {
    readonly body: string;
    readonly from: string;
    readonly to: string;
  }[];
}

interface Registry {
  readonly records: ReadonlyMap<string, FullRecord>;
  readonly order: readonly string[];
  readonly late: readonly LateWorld[];
  readonly craft: ReadonlyMap<string, CraftRecord>;
  /** Les sondes tardives, dans l'ordre de leur registre. */
  readonly lateCraftIds: readonly string[];
  /** Tous les tardifs, mondes et sondes : `assertUniqueBodyNames` leur interdit déjà de partager un nom. */
  readonly lateIds: ReadonlySet<string>;
}

const json = <T>(...path: string[]): T =>
  JSON.parse(readFileSync(join(...path), 'utf8')) as T;

function jsonFiles<T>(dir: string): T[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json') && name !== 'order.json')
    .sort()
    .map((name) => json<T>(dir, name));
}

export function readRegistry(root: string): Registry {
  const dir = join(root, 'src/registry/entities');
  const records = jsonFiles<FullRecord>(dir);
  const { order } = json<{ order: string[] }>(dir, 'order.json');
  const late = lateWorlds(records, order);
  const craftDir = join(root, 'src/registry/spacecraft');
  const craft = new Map(
    jsonFiles<CraftRecord>(craftDir).map((record) => [record.id, record])
  );
  const lateCraftIds = lateCraft(
    craft,
    json<{ order: string[] }>(craftDir, 'order.json').order
  );
  return {
    records: new Map(records.map((record) => [record.id, record])),
    order,
    late,
    craft,
    lateCraftIds,
    lateIds: new Set([...late.map(({ id }) => id), ...lateCraftIds]),
  };
}

const orbitOf = (record: FullRecord) =>
  record.config?.relativeOrbitalElements as
    { semiMajorAxisAU?: number } | undefined;

const radiusOf = (record?: FullRecord): number | undefined => {
  const value = record?.facts?.radiusKm?.value;
  return typeof value === 'number' ? value : undefined;
};

/** Distance (UA) et rayon affiché d'une lune, comme `core/educationalScale.ts` les lit. */
function educationalMoon(record: FullRecord): [number, number][] {
  const published = record.facts?.distanceAU?.value;
  const distanceAU =
    typeof published === 'number'
      ? published
      : published?.$km !== undefined
        ? published.$km / KM_PER_AU
        : orbitOf(record)?.semiMajorAxisAU;
  const radius = record.config?.radius;
  return distanceAU && typeof radius === 'number'
    ? [[Number(distanceAU.toPrecision(6)), radius]]
    : [];
}

const without = (
  record: object,
  fields: readonly string[]
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => !fields.includes(key))
  );

/** `[id, couleur, nom anglais]`, et les seules langues où le nom change. */
function indexRow(id: string, color: unknown, names: LocalizedText): unknown[] {
  const { en, ...others } = names;
  const differ = Object.entries(others).filter(([, name]) => name !== en);
  return [
    id,
    color,
    en,
    ...(differ.length > 0 ? [Object.fromEntries(differ)] : []),
  ];
}

/** Un instant de minuit s'écrit par son seul jour, que `Date.parse` lit au même instant (UTC). */
const shortInstant = (iso: string): string =>
  iso.replace(/T00:00(?::00(?:\.0+)?)?Z$/, '');

/** Un fichier de positions nommé comme son entrée ne garde que la fin de son nom (`.empreinte.bin`) : `config/lateWorlds.ts` le recompose. */
const shortFiles = (
  entries: Record<string, { file: string }>
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(entries).map(([name, entry]) => [
      name,
      entry.file.startsWith(`${name}.`)
        ? { ...entry, file: entry.file.slice(name.length) }
        : entry,
    ])
  );

const moduleOf = (value: unknown): string =>
  `export default ${JSON.stringify(value)};`;

/** `{"a":()=>import("préfixe/a"),…}` : un import dynamique par nom. */
const loadersOf = (prefix: string, names: readonly string[]): string =>
  `{${names
    .map(
      (name) =>
        `${JSON.stringify(name)}:()=>import(${JSON.stringify(prefix + name)})`
    )
    .join(',')}}`;

/** Les paquets de chaque étagère, dans l'ordre du catalogue. */
function shelvesOf({ late, lateCraftIds }: Registry): Map<string, string[]> {
  const shelves = new Map<string, string[]>();
  const put = (shelf: string, id: string): void => {
    shelves.set(shelf, [...(shelves.get(shelf) ?? []), id]);
  };
  // Une lune entrée avec son parent tardif n'a pas de paquet à elle.
  for (const { id, parent, packet } of late)
    if (packet === id) put(shelfOf(parent, false), id);
  for (const id of lateCraftIds) put(shelfOf(null, true), id);
  return shelves;
}

/**
 * Le registre et les grandes tables, relus au plus une fois par demi-seconde : chaque fiche transformée et chaque paquet les
 * demandent, et une construction en a des centaines (44 ms par paquet quand chacun relisait tout).
 */
const READ_TTL_MS = 500;

export function worldsPlugin(root: string) {
  const recent = new Map<string, { at: number; value: unknown }>();
  const recently = <T>(key: string, read: () => T): T => {
    const now = Date.now();
    const known = recent.get(key);
    if (known && now - known.at <= READ_TTL_MS) return known.value as T;
    const value = read();
    // Datée après la lecture : une machine chargée met parfois plus d'une demi-seconde à lire.
    recent.set(key, { at: Date.now(), value });
    return value;
  };
  const registryNow = (): Registry =>
    recently('registry', () => readRegistry(root));
  const table = <T>(file: string): T =>
    recently(file, () => json<T>(root, file));
  const products = (): TraitProduct[] =>
    recently('products', () =>
      jsonFiles(join(root, 'src/registry/products/textures'))
    );

  /** Les entrées du manifeste complet qui dépendent de ces tardifs. */
  const ephemeridesOf = (ids: ReadonlySet<string>): Record<string, unknown> => {
    const { bodies } = table<{
      bodies: Record<string, { file: string; center?: string }>;
    }>('public/assets/ephemerides/manifest.json');
    return shortFiles(
      Object.fromEntries(
        Object.entries(bodies).filter(
          ([name, entry]) => lateOwner(name, entry, ids) !== null
        )
      )
    );
  };

  /** Le premier et le dernier jour du fichier d'une sonde : la liste la grise hors de là sans l'avoir chargée. */
  const coveredDays = (id: string): [string, string] => {
    const { bodies } = table<{
      bodies: Record<
        string,
        { startJdTdb: number; stepDays: number; sampleCount: number }
      >;
    }>('public/assets/ephemerides/manifest.json');
    const { startJdTdb, stepDays, sampleCount } = bodies[id]!;
    const day = (jd: number): string =>
      new Date((jd - 2_440_587.5) * 86_400_000).toISOString().slice(0, 10);
    // Le jour ENTAMÉ compte : la source, une fois là, tranche à la minute.
    return [
      day(startJdTdb),
      day(startJdTdb + (sampleCount - 1) * stepDays + 1),
    ];
  };

  /** Tout ce qu'un monde tardif demande, et les lunes qui entrent avec lui ; une sonde n'a que sa fiche et ses positions. */
  const packet = (registry: Registry, packetId: string): unknown => {
    if (registry.lateCraftIds.includes(packetId))
      return {
        craft: without(registry.craft.get(packetId)!, [
          ...REPOSITORY_ONLY_FIELDS,
          ...SERVER_ONLY_FIELDS,
        ]),
        ephemerides: ephemeridesOf(new Set([packetId])),
      };
    const members = registry.late.filter((world) => world.packet === packetId);
    if (members.length === 0)
      throw new Error(`monde tardif inconnu : ${packetId}`);
    const ids = new Set(members.map(({ id }) => id));
    const keep = (body: string): boolean => ids.has(body);
    const albedo = table<{
      gains: Record<string, number>;
      albedos: Record<string, number>;
    }>('src/config/displayAlbedo.json');
    const gazetteer = table<{ bodies: Record<string, unknown> }>(
      'src/config/gazetteerIndex.json'
    );
    return {
      records: members.map(({ id }) =>
        slimModel(
          without(registry.records.get(id)!, [
            ...REPOSITORY_ONLY_FIELDS,
            ...SERVER_ONLY_FIELDS,
          ])
        )
      ),
      traits: buildWorldTraits(
        [...registry.records.values()],
        products(),
        keep
      ),
      figures: clientFactSnapshot(
        table('src/config/factSources.snapshot.json'),
        rotationBodies([...registry.records.values()]),
        keep
      ),
      gains: onlyBodies(albedo.gains, keep),
      albedos: onlyBodies(albedo.albedos, keep),
      gazetteer: onlyBodies(gazetteer.bodies, keep),
      ephemerides: ephemeridesOf(ids),
    };
  };

  /**
   * L'index, compact parce qu'une adresse directe l'attend : un groupe par parent, par genre et par proximité (`isCompanion`), puis
   * `[id, couleur, nom anglais]` et les seules langues où le nom change. Une sonde ajoute son lancement et les corps dont elle a été le
   * satellite : le journal et les fiches des mondes la citent sans la charger. `config/lateWorlds.ts` le déplie.
   */
  const index = (registry: Registry): string => {
    const { late, records, craft, lateCraftIds } = registry;
    type Group = [string | null, string, 0 | 1, unknown[][]];
    const groups: Group[] = [];
    for (const { id, parent } of late) {
      const record = records.get(id)!;
      const body = (record.config ?? record.elements)!;
      const kind = String(body.kind ?? 'asteroid');
      const color = body.orbitalColor ?? body.color ?? body.fallbackColor;
      const row: unknown[] = indexRow(
        id,
        color,
        body.displayName as LocalizedText
      );
      // Un monde borné dans le temps le dit à la liste, sans lancement.
      const { from = 0, to = 0 } =
        (body.lifespan as { from?: string; to?: string } | undefined) ?? {};
      if (from || to) row.push(...(row.length < 4 ? [0] : []), 0, [from, to]);
      const near = isCompanion(
        orbitOf(record)?.semiMajorAxisAU,
        parent === null ? undefined : radiusOf(records.get(parent))
      )
        ? 1
        : 0;
      const last = groups.at(-1);
      const group: Group =
        last?.[0] === parent && last[1] === kind && last[2] === near
          ? last
          : [parent, kind, near, []];
      if (group !== last) groups.push(group);
      group[3].push(row);
    }
    if (lateCraftIds.length > 0)
      groups.push([
        null,
        'spacecraft',
        0,
        lateCraftIds.map((id) => {
          const { color, displayName, launchDate, satelliteOf } =
            craft.get(id)!;
          const [name, tint, en, others = 0] = indexRow(id, color, displayName);
          return [
            name,
            tint,
            en,
            others,
            launchDate,
            coveredDays(id),
            ...(satelliteOf ?? []).map(({ body, from, to }) => [
              body,
              shortInstant(from),
              shortInstant(to),
            ]),
          ];
        }),
      ]);
    // Une couleur déjà donnée par la ligne du dessus ne se répète pas : les petites lunes d'une planète partagent leur gris.
    for (const [, , , rows] of groups)
      for (let i = rows.length - 1; i > 0; i--)
        if (rows[i]![1] === rows[i - 1]![1]) rows[i]![1] = 0;
    return `${moduleOf(groups)}\nexport const shelves=${loadersOf(SHELF_PREFIX, [...shelvesOf(registry).keys()])};`;
  };

  const isLate = (body: string): boolean => registryNow().lateIds.has(body);

  return {
    name: 'worlds',
    enforce: 'pre' as const,
    resolveId(id: string): string | null {
      return id === RECORDS_ID ||
        id === CRAFT_ID ||
        id === TRAITS_ID ||
        id === INDEX_ID ||
        id.startsWith(SHELF_PREFIX) ||
        id.startsWith(PACKET_PREFIX)
        ? `\0${id}`
        : null;
    },
    load(id: string, options?: { ssr?: boolean }): string | null {
      if (!id.startsWith('\0virtual:')) return null;
      const name = id.slice(1);
      if (name === RECORDS_ID || name === CRAFT_ID) {
        // Le glob garde chaque fiche dans la chaîne des greffons (texte différé, notes retirées) ; au navigateur il EXCLUT les
        // tardives par leur nom : elles n'y laissent rien, pas même un `null`.
        const { late, lateCraftIds } = registryNow();
        const [dir, absent] =
          name === RECORDS_ID
            ? ['/src/registry/entities', late.map(({ id }) => id)]
            : ['/src/registry/spacecraft', lateCraftIds];
        const patterns = [
          `${dir}/*.json`,
          `!${dir}/order.json`,
          ...(options?.ssr ? [] : absent.map((id) => `!${dir}/${id}.json`)),
        ];
        return `export default Object.values(import.meta.glob(${JSON.stringify(patterns)}, { eager: true, import: 'default' }));`;
      }
      if (name === TRAITS_ID) {
        const { records, lateIds } = registryNow();
        return moduleOf(
          buildWorldTraits(
            [...records.values()],
            products(),
            (body) => options?.ssr === true || !lateIds.has(body)
          )
        );
      }
      if (name === INDEX_ID) return index(registryNow());
      if (name.startsWith(SHELF_PREFIX)) {
        const packets = shelvesOf(registryNow()).get(
          name.slice(SHELF_PREFIX.length)
        );
        if (!packets) throw new Error(`étagère inconnue : ${name}`);
        return `export default ${loadersOf(PACKET_PREFIX, packets)};`;
      }
      if (name.startsWith(PACKET_PREFIX))
        return moduleOf(
          packet(registryNow(), name.slice(PACKET_PREFIX.length))
        );
      return null;
    },
    transform(
      code: string,
      id: string,
      options?: { ssr?: boolean }
    ): string | null {
      if (options?.ssr) return null;
      const file = id.replace(/\\/g, '/');
      if (/\/src\/registry\/(entities|spacecraft)\/order\.json$/.test(file)) {
        const { order } = JSON.parse(code) as { order: string[] };
        return JSON.stringify({ order: order.filter((body) => !isLate(body)) });
      }
      if (/\/src\/registry\/entities\/[^/]+\.json$/.test(file)) {
        const { lateIds, late, records } = registryNow();
        const record = startupRecord(
          without(
            JSON.parse(code),
            SERVER_ONLY_FIELDS
          ) as unknown as FullRecord,
          lateIds
        );
        const moon =
          typeof record.config?.radius === 'number' &&
          tightestMoon(
            record.config.radius,
            late
              .filter(({ parent }) => parent === record.id)
              .flatMap(({ id: child }) => educationalMoon(records.get(child)!))
          );
        return JSON.stringify(
          moon
            ? { ...record, config: { ...record.config, tightestMoon: moon } }
            : record
        );
      }
      if (/\/src\/config\/displayAlbedo\.json$/.test(file)) {
        const { gains, albedos } = JSON.parse(code);
        const { lateIds } = registryNow();
        const keep = (body: string): boolean => !lateIds.has(body);
        // Les lignes de mesure (`rows`) ne servent qu'aux tests.
        return JSON.stringify({
          gains: onlyBodies(gains, keep),
          albedos: onlyBodies(albedos, keep),
        });
      }
      if (/\/src\/config\/gazetteerIndex\.json$/.test(file)) {
        // Le navigateur ne demande que QUELS corps ont des noms ; source, comptes et poids servent aux pages construites.
        const { bodies } = JSON.parse(code);
        const { lateIds } = registryNow();
        return JSON.stringify({
          bodies: Object.fromEntries(
            Object.keys(bodies)
              .filter((body) => !lateIds.has(body))
              .map((body) => [body, 1])
          ),
        });
      }
      if (/\/src\/config\/factSources[.]snapshot[.]json$/.test(file)) {
        const { lateIds, records } = registryNow();
        return JSON.stringify(
          clientFactSnapshot(
            JSON.parse(code),
            rotationBodies([...records.values()]),
            (body) => !lateIds.has(body)
          )
        );
      }
      return null;
    },
  };
}

/** Les corps dont on applique la rotation publiée, dans l'ordre des fiches. */
export function rotationBodies(records: readonly TraitRecord[]): string[] {
  return records.filter((r) => r.publishedRotation).map((r) => r.id);
}
