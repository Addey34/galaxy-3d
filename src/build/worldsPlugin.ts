/**
 * LE GREFFON DES MONDES : ce que le navigateur reçoit au démarrage, et ce qui voyage avec une famille.
 *
 * Il fait trois choses, toutes dérivées des fiches du disque :
 *
 *   1. `virtual:entity-records` et `virtual:world-traits` : les fiches et leurs particularités. Au navigateur, sans les mondes
 *      tardifs (`lateWorlds.ts`) ; aux tests et aux pages générées, toutes ;
 *   2. les tables du démarrage dont les clés sont des corps (ordre, relevé des faits, albédos, index des noms) perdent les mondes
 *      tardifs, côté navigateur seulement ;
 *   3. `virtual:late-worlds` (l'index, chargé au premier besoin), `virtual:late-family/<racine>` (tout ce que ses mondes demandent) et
 *      `virtual:late-family-text/<racine>/<langue>` (leurs textes traduits).
 *
 * L'ENTRÉE/SORTIE est ici, les règles dans `lateWorlds.ts` et `worldTraits.ts`. `root` se remplace par un dossier d'essai :
 * c'est ainsi que `lateWorlds.test.ts` ajoute 200 mondes et compare les modules du démarrage.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  DERIVED_TEXT_LOCALES,
  collectTranslations,
  stripToEnglish,
  type DerivedTextLocale,
} from '../core/registryText';
import { lateOwner } from '../../scripts/lib/startup-manifest.mjs';
import { clientFactSnapshot } from './clientFactSnapshot';
import { frenchSpacing } from './frenchSpacing';
import {
  lateWorlds,
  onlyBodies,
  startupRecord,
  type LateWorld,
  type WorldRecord,
} from './lateWorlds';
import {
  buildWorldTraits,
  type TraitProduct,
  type TraitRecord,
} from './worldTraits';

const RECORDS_ID = 'virtual:entity-records';
const TRAITS_ID = 'virtual:world-traits';
const INDEX_ID = 'virtual:late-worlds';
const FAMILY_PREFIX = 'virtual:late-family/';
const TEXT_PREFIX = 'virtual:late-family-text/';

/** Ce que seul le dépôt lit dans une fiche : jamais livré, ni au démarrage ni avec une famille. */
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

type FullRecord = WorldRecord &
  TraitRecord & {
    readonly config?: Record<string, unknown>;
    readonly elements?: Record<string, unknown>;
  };

interface Registry {
  readonly records: ReadonlyMap<string, FullRecord>;
  readonly order: readonly string[];
  readonly late: readonly LateWorld[];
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
  return {
    records: new Map(records.map((record) => [record.id, record])),
    order,
    late,
    lateIds: new Set(late.map(({ id }) => id)),
  };
}

const without = (
  record: object,
  fields: readonly string[]
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => !fields.includes(key))
  );

const moduleOf = (value: unknown): string =>
  `export default ${JSON.stringify(value)};`;

/** Le registre relu au plus une fois par demi-seconde : chaque fiche transformée le demande, et une construction en a des centaines. */
const REGISTRY_TTL_MS = 500;

export function worldsPlugin(root: string) {
  let cached: { at: number; registry: Registry } | null = null;
  const registryNow = (): Registry => {
    const now = Date.now();
    if (!cached || now - cached.at > REGISTRY_TTL_MS)
      cached = { at: now, registry: readRegistry(root) };
    return cached.registry;
  };
  const products = (): TraitProduct[] =>
    jsonFiles(join(root, 'src/registry/products/textures'));

  /** Tout ce que les mondes d'une famille demandent, en une fois. */
  const family = (registry: Registry, rootId: string): unknown => {
    const members = registry.late.filter((world) => world.root === rootId);
    if (members.length === 0)
      throw new Error(`famille tardive inconnue : ${rootId}`);
    const ids = new Set(members.map(({ id }) => id));
    const keep = (body: string): boolean => ids.has(body);
    const albedo = json<{
      gains: Record<string, number>;
      albedos: Record<string, number>;
    }>(root, 'src/config/displayAlbedo.json');
    const gazetteer = json<{ bodies: Record<string, unknown> }>(
      root,
      'src/config/gazetteerIndex.json'
    );
    const manifest = json<{
      bodies: Record<string, { file: string; center?: string }>;
    }>(root, 'public/assets/ephemerides/manifest.json');
    return {
      worlds: members.map(({ id, parent }) => ({
        id,
        parent,
        record: stripToEnglish(
          without(registry.records.get(id)!, [
            ...REPOSITORY_ONLY_FIELDS,
            ...SERVER_ONLY_FIELDS,
          ])
        ),
      })),
      traits: buildWorldTraits(
        [...registry.records.values()],
        products(),
        keep
      ),
      figures: clientFactSnapshot(
        json(root, 'src/config/factSources.snapshot.json'),
        rotationBodies([...registry.records.values()]),
        keep
      ),
      gains: onlyBodies(albedo.gains, keep),
      albedos: onlyBodies(albedo.albedos, keep),
      gazetteer: onlyBodies(gazetteer.bodies, keep),
      ephemerides: Object.fromEntries(
        Object.entries(manifest.bodies).filter(
          ([name, entry]) => lateOwner(name, entry, ids) !== null
        )
      ),
    };
  };

  const index = ({ late, records }: Registry): string => {
    const families = [...new Set(late.map((world) => world.root))];
    const worlds = late.map(({ id, parent, root: rootId }) => {
      const record = records.get(id)!;
      const body = (record.config ?? record.elements)!;
      return {
        id,
        parent,
        root: rootId,
        kind: body.kind ?? 'asteroid',
        color: body.orbitalColor ?? body.color ?? body.fallbackColor,
        displayName: body.displayName,
      };
    });
    const loaders = families.map((rootId) => {
      const texts = DERIVED_TEXT_LOCALES.map(
        (locale) =>
          `${JSON.stringify(locale)}:()=>import(${JSON.stringify(`${TEXT_PREFIX}${rootId}/${locale}`)})`
      );
      return `${JSON.stringify(rootId)}:{data:()=>import(${JSON.stringify(FAMILY_PREFIX + rootId)}),texts:{${texts.join(',')}}}`;
    });
    return `${moduleOf(worlds)}\nexport const families={${loaders.join(',')}};`;
  };

  const isLate = (body: string): boolean => registryNow().lateIds.has(body);

  return {
    name: 'worlds',
    enforce: 'pre' as const,
    resolveId(id: string): string | null {
      return id === RECORDS_ID ||
        id === TRAITS_ID ||
        id === INDEX_ID ||
        id.startsWith(FAMILY_PREFIX) ||
        id.startsWith(TEXT_PREFIX)
        ? `\0${id}`
        : null;
    },
    load(id: string, options?: { ssr?: boolean }): string | null {
      if (!id.startsWith('\0virtual:')) return null;
      const name = id.slice(1);
      if (name === RECORDS_ID) {
        // Le glob garde chaque fiche dans la chaîne des greffons (texte différé, notes retirées) ; au navigateur il EXCLUT les
        // tardives par leur nom : elles n'y laissent rien, pas même un `null`.
        const excluded = options?.ssr
          ? []
          : [...registryNow().lateIds].map(
              (late) => `!/src/registry/entities/${late}.json`
            );
        const patterns = [
          '/src/registry/entities/*.json',
          '!/src/registry/entities/order.json',
          ...excluded,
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
      if (name.startsWith(FAMILY_PREFIX))
        return moduleOf(
          family(registryNow(), name.slice(FAMILY_PREFIX.length))
        );
      if (name.startsWith(TEXT_PREFIX)) {
        const [rootId, locale] = name.slice(TEXT_PREFIX.length).split('/');
        if (!(DERIVED_TEXT_LOCALES as readonly string[]).includes(locale!))
          throw new Error(`langue inconnue pour une famille : ${locale}`);
        const { late, records } = registryNow();
        const map: Record<string, string> = {};
        for (const world of late)
          if (world.root === rootId)
            collectTranslations(
              records.get(world.id),
              locale as DerivedTextLocale,
              map
            );
        const text = moduleOf(map);
        return locale === 'fr' ? frenchSpacing(text) : text;
      }
      return null;
    },
    transform(
      code: string,
      id: string,
      options?: { ssr?: boolean }
    ): string | null {
      if (options?.ssr) return null;
      const file = id.replace(/\\/g, '/');
      if (/\/src\/registry\/entities\/order\.json$/.test(file)) {
        const { order } = JSON.parse(code) as { order: string[] };
        return JSON.stringify({ order: order.filter((body) => !isLate(body)) });
      }
      if (/\/src\/registry\/entities\/[^/]+\.json$/.test(file)) {
        const { lateIds } = registryNow();
        return JSON.stringify(
          startupRecord(without(JSON.parse(code), SERVER_ONLY_FIELDS), lateIds)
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
        const data = JSON.parse(code);
        const { lateIds } = registryNow();
        return JSON.stringify({
          ...data,
          bodies: onlyBodies(data.bodies, (body) => !lateIds.has(body)),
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
