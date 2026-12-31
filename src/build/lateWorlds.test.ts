import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  lateWorldIds,
  startupManifest,
  type EphemerisManifest,
} from '../../scripts/lib/startup-manifest.mjs';
import {
  COMPANION_RADII,
  isCompanion,
  lateWorlds,
  startupRecord,
  tightestMoon,
  type WorldRecord,
} from './lateWorlds';
import { worldsPlugin } from './worldsPlugin';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { educationalParentOrbitScale } from '@/core/educationalScale';
import type { CelestialBodyConfig } from '@/types';

/**
 * UN MONDE TARDIF NE COÛTE RIEN AU DÉMARRAGE, MESURÉ À 200.
 *
 * Le dépôt est recopié dans un dossier d'essai, 200 lunes fictives y entrent avec tout ce qu'une vraie apporte (fiche, faits relevés,
 * albédo, noms de lieux, fichier de positions), et les modules que le navigateur reçoit au démarrage sont comparés OCTET PAR OCTET
 * à ceux du dépôt. Le témoin inverse suit : les mêmes lunes sans `"startup": false` doivent, elles, alourdir le démarrage.
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ENTITIES = 'src/registry/entities';
const CRAFT = 'src/registry/spacecraft';
const TABLES = [
  'src/config/displayAlbedo.json',
  'src/config/gazetteerIndex.json',
  'src/config/factSources.snapshot.json',
];
const MANIFEST = 'public/assets/ephemerides/manifest.json';
const COUNT = 200;
/** Une lune qui figure dans toutes les tables : pôle, albédo, noms de lieux, positions. */
const MODEL = 'amalthea';
const PARENTS = ['jupiter', 'saturn', 'uranus', 'neptune'];

type Json = Record<string, unknown>;
const read = (root: string, file: string): Json =>
  JSON.parse(readFileSync(join(root, file), 'utf8')) as Json;
const write = (root: string, file: string, value: unknown): void =>
  writeFileSync(join(root, file), JSON.stringify(value));

/** Les motifs du glob que le navigateur reçoit, appliqués au dossier : les fiches gardées, dans l'ordre. */
function startupFiles(root: string, module: string): string[] {
  const patterns = JSON.parse(/glob\((\[.*?\])/.exec(module)![1]!) as string[];
  const excluded = new Set(
    patterns.filter((p) => p.startsWith('!')).map((p) => p.split('/').pop()!)
  );
  return readdirSync(join(root, ENTITIES))
    .filter((name) => name.endsWith('.json') && !excluded.has(name))
    .sort();
}

/** Tout ce que le greffon sert au démarrage du navigateur, et le manifeste qu'il demande. */
function startupModules(root: string): Record<string, string> {
  const plugin = worldsPlugin(root);
  const load = (name: string): string => plugin.load(`\0virtual:${name}`)!;
  const served = (file: string): string =>
    plugin.transform(
      readFileSync(join(root, file), 'utf8'),
      join(root, file)
    ) ?? readFileSync(join(root, file), 'utf8');
  const files = [
    ...startupFiles(root, load('entity-records')).map(
      (name) => `${ENTITIES}/${name}`
    ),
    `${ENTITIES}/order.json`,
    ...TABLES,
    `${CRAFT}/order.json`,
  ];
  return {
    craft: load('spacecraft-records'),
    traits: load('world-traits'),
    manifest: JSON.stringify(
      startupManifest(
        read(root, MANIFEST) as unknown as EphemerisManifest,
        lateWorldIds(root)
      )
    ),
    ...Object.fromEntries(files.map((file) => [file, served(file)])),
  };
}

const fictive = (i: number): string => `fictive${String(i).padStart(3, '0')}`;

/** Recopie dans toute table, à toute profondeur, l'entrée du modèle sous le nom du nouveau monde. */
function cloneEntries(value: unknown, ids: readonly string[]): void {
  if (typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) cloneEntries(item, ids);
    return;
  }
  const table = value as Json;
  for (const child of Object.values(table)) cloneEntries(child, ids);
  if (MODEL in table) for (const id of ids) table[id] = table[MODEL];
}

function addWorlds(root: string, late: boolean): void {
  const ids = Array.from({ length: COUNT }, (_, i) => fictive(i));
  const { startup: _late, ...model } = read(root, `${ENTITIES}/${MODEL}.json`);
  for (const id of ids)
    write(root, `${ENTITIES}/${id}.json`, {
      ...model,
      id,
      ...(late ? { startup: false } : {}),
      measuredTint: true,
    });
  PARENTS.forEach((parent, k) => {
    const file = `${ENTITIES}/${parent}.json`;
    const record = read(root, file) as { config: { satellites: string[] } };
    // Au MILIEU de la liste : leur place ne doit pas compter non plus.
    record.config.satellites.splice(
      1,
      0,
      ...ids.filter((_, i) => i % PARENTS.length === k)
    );
    write(root, file, record);
  });
  for (const file of [...TABLES, MANIFEST]) {
    const table = read(root, file);
    cloneEntries(table, ids);
    write(root, file, table);
  }
}

function copyOfRepository(root: string): void {
  for (const dir of [ENTITIES, CRAFT, 'src/registry/products/textures'])
    cpSync(join(ROOT, dir), join(root, dir), { recursive: true });
  for (const file of [...TABLES, MANIFEST]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(ROOT, file), join(root, file));
  }
}

describe('200 mondes tardifs de plus', () => {
  const base = mkdtempSync(join(tmpdir(), 'late-worlds-'));
  const [before, after, witness] = ['before', 'after', 'witness'].map((name) =>
    join(base, name)
  ) as [string, string, string];

  beforeAll(() => {
    for (const root of [before, after, witness]) copyOfRepository(root);
    addWorlds(after, true);
    addWorlds(witness, false);
  });
  afterAll(() => rmSync(base, { recursive: true, force: true }));

  it('ne changent pas un octet de ce que le démarrage reçoit', () => {
    const [mine, theirs] = [startupModules(before), startupModules(after)];
    expect(Object.keys(theirs)).toEqual(Object.keys(mine));
    const changed = Object.keys(mine).filter((k) => mine[k] !== theirs[k]);
    expect(changed).toEqual([]);
  });

  it('alourdiraient le démarrage s’ils n’étaient pas tardifs (témoin)', () => {
    const [mine, theirs] = [startupModules(before), startupModules(witness)];
    expect(Object.keys(theirs).length).toBe(Object.keys(mine).length + COUNT);
    for (const file of ['traits', 'manifest', ...TABLES])
      expect(theirs[file]!.length, file).toBeGreaterThan(mine[file]!.length);
  });

  it('sont tous dans l’index, et chacun dans SON paquet, avec ses positions et ses textes', () => {
    const plugin = worldsPlugin(after);
    const index = plugin.load('\0virtual:late-worlds')!;
    for (let i = 0; i < COUNT; i++) {
      const id = fictive(i);
      const family = PARENTS[i % PARENTS.length]!;
      const shelf = plugin.load(`\0virtual:late-shelf/${family}`)!;
      expect(index).toContain(
        `"${family}":()=>import("virtual:late-shelf/${family}")`
      );
      expect(index).toContain(`["${id}",`);
      expect(shelf).toContain(`"${id}":()=>import("virtual:late-world/${id}")`);
      const packet = plugin.load(`\0virtual:late-world/${id}`)!;
      expect(packet).toContain(`"id":"${id}"`);
      expect(packet).toContain(`"${id}":{"file"`);
      expect(packet).toContain('"pt-BR":');
      // Aucun voisin : ouvrir une lune ne télécharge qu'elle.
      expect(packet).not.toContain(fictive((i + 1) % COUNT));
    }
  });

  it('tiennent dans l’index à moins de 100 octets chacun, leur chargeur étant sur l’étagère de leur famille', () => {
    // Une adresse directe (`/himalia/`) attend l'index entier et UNE étagère : le profil `late-link` du budget en dépend.
    const size = (root: string): number =>
      worldsPlugin(root).load('\0virtual:late-worlds')!.length;
    expect((size(after) - size(before)) / COUNT).toBeLessThan(100);
  });
});

describe('les sondes', () => {
  const plugin = worldsPlugin(ROOT);
  const order = (read(ROOT, `${CRAFT}/order.json`) as { order: string[] })
    .order;

  it('sont toutes tardives : leur glob les exclut, leur ordre est vide, le manifeste du démarrage n’en a aucune', () => {
    const module = plugin.load('\0virtual:spacecraft-records')!;
    for (const id of order) expect(module).toContain(`"!/${CRAFT}/${id}.json"`);
    expect(
      plugin.load('\0virtual:spacecraft-records', { ssr: true })
    ).not.toContain(order[0]);
    const file = join(ROOT, CRAFT, 'order.json');
    expect(plugin.transform(readFileSync(file, 'utf8'), file)).toBe(
      '{"order":[]}'
    );
    const { bodies } = startupManifest(
      read(ROOT, MANIFEST) as unknown as EphemerisManifest,
      lateWorldIds(ROOT)
    );
    const owner = (name: string) => bodies[name]?.segmentOf ?? name;
    expect(Object.keys(bodies).filter((n) => order.includes(owner(n)))).toEqual(
      []
    );
  });

  it('ont chacune un paquet : leur fiche, leurs positions et leurs segments, rien d’une autre', () => {
    for (const id of order) {
      const packet = JSON.parse(
        plugin
          .load(`\0virtual:late-world/${id}`)!
          .slice('export default '.length, -1)
      ) as {
        craft: { id: string };
        ephemerides: Record<string, { segmentOf?: string }>;
      };
      expect(packet.craft.id).toBe(id);
      expect(packet.ephemerides[id], id).toBeDefined();
      for (const [name, entry] of Object.entries(packet.ephemerides))
        expect(entry.segmentOf ?? name).toBe(id);
    }
  });
});

describe('isCompanion', () => {
  const AU = 149_597_870.7;

  it('garde les lunes des anneaux, écarte les irrégulières', () => {
    // Pan et Télesto autour de Saturne, Puck autour d'Uranus : demi-grands axes et rayons publiés.
    for (const [km, radius] of [
      [133_600, 60_268],
      [294_700, 60_268],
      [86_000, 25_559],
    ] as const)
      expect(isCompanion(km / AU, radius), String(km)).toBe(true);
    // Phœbé et Himalia, à 215 et 160 rayons.
    expect(isCompanion(12_929_400 / AU, 60_268)).toBe(false);
    expect(isCompanion(11_439_000 / AU, 71_492)).toBe(false);
    expect(isCompanion((COMPANION_RADII * 60_268) / AU, 60_268)).toBe(false);
  });

  it('ne devine rien sans distance ou sans rayon', () => {
    expect(isCompanion(undefined, 60_268)).toBe(false);
    expect(isCompanion(0.001, undefined)).toBe(false);
  });
});

describe('tightestMoon', () => {
  it('garde la lune qui demande le plus d’écartement, pas forcément la plus proche', () => {
    expect(
      tightestMoon(0.5, [
        [0.01, 0.04],
        [0.0099, 0.001],
      ])
    ).toEqual([0.01, 0.04]);
    expect(tightestMoon(0.5, [])).toBeUndefined();
  });

  it('donne au démarrage l’écartement Éducatif du catalogue entier, planète par planète', () => {
    const plugin = worldsPlugin(ROOT);
    for (const name of PARENTS) {
      const file = `${ENTITIES}/${name}.json`;
      const { config } = JSON.parse(
        plugin.transform(readFileSync(join(ROOT, file), 'utf8'), `/${file}`)!
      ) as { config: Pick<CelestialBodyConfig, 'tightestMoon'> & Json };
      const whole = CELESTIAL_CONFIG.bodies[name]!;
      const atStartup = {
        ...whole,
        tightestMoon: config.tightestMoon,
        satellites: Object.fromEntries(
          Object.entries(whole.satellites!).filter(([moon]) =>
            (config['satellites'] as string[]).includes(moon)
          )
        ),
      };
      const expected = educationalParentOrbitScale(whole);
      expect(educationalParentOrbitScale(atStartup), name).toBeCloseTo(
        expected,
        5
      );
      // Témoin : sans ce champ, les lunes reculeraient à l'arrivée d'une plus proche.
      expect(
        educationalParentOrbitScale({ ...atStartup, tightestMoon: undefined }),
        name
      ).toBeLessThan(expected * 0.95);
    }
  });
});

describe('lateWorlds', () => {
  const world = (
    id: string,
    satellites: string[] = [],
    late = false
  ): WorldRecord => ({
    id,
    source: 'catalogue',
    config: { satellites },
    ...(late ? { startup: false as const } : {}),
  });

  it('range un parent avant ses lunes, et nomme leur paquet', () => {
    const records = [
      world('a', ['b', 'c']),
      world('b'),
      world('c', [], true),
      world('d', ['e'], true),
      world('e', [], true),
    ];
    expect(lateWorlds(records, ['a', 'd'])).toEqual([
      { id: 'c', parent: 'a', packet: 'c' },
      { id: 'd', parent: null, packet: 'd' },
      { id: 'e', parent: 'd', packet: 'd' },
    ]);
  });

  it('refuse une lune du démarrage autour d’un monde tardif', () => {
    const records = [world('d', ['e'], true), world('e')];
    expect(() => lateWorlds(records, ['d'])).toThrow(/e part au démarrage/);
  });

  it('refuse un nom sans fiche', () => {
    expect(() => lateWorlds([], ['zz'])).toThrow(/fiche inconnue/);
  });

  it('retire d’une fiche ses lunes tardives, et rend la même quand elle n’en a pas', () => {
    const parent = world('a', ['b', 'c']);
    expect(startupRecord(parent, new Set(['x']))).toBe(parent);
    expect(startupRecord(parent, new Set(['c']))).toEqual(world('a', ['b']));
    expect(startupRecord(parent, new Set(['b', 'c']))).toEqual({
      id: 'a',
      source: 'catalogue',
      config: {},
    });
  });
});
