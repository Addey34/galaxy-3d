/**
 * LES MONDES TARDIFS, CÔTÉ NAVIGATEUR : leur index, et ce qui les fait entrer au catalogue.
 *
 * Module chargé à la demande (`config/worldsOnDemand.ts`), jamais au démarrage. Un monde tardif n'existe pas pour l'application
 * tant que personne ne l'a demandé : seul l'index le connaît (nom, genre, parent, couleur), pour les listes et la recherche. Le
 * demander charge son PAQUET, puis le pose dans les MÊMES tables que les mondes du démarrage : `CELESTIAL_CONFIG`,
 * `NAVIGABLE_BODIES`, rayons, rotations, couleurs, albédos. Après quoi rien ne le distingue d'eux.
 *
 * Un paquet par monde (`src/build/worldsPlugin.ts`), textes des quatre langues compris : en ouvrir un ne coûte jamais ses voisins. Leurs
 * chargeurs sont rangés par famille (`shelfOf`) : une adresse directe n'en charge qu'une étagère.
 */
import groups, { shelves } from 'virtual:late-worlds';
import { shelfOf } from '@/core/lateShelf';
import { lifespanOf } from '@/core/lifespan';
import type { BodyKind, CelestialBodyConfig, LocalizedText } from '@/types';
import { loadCatalogue, type EntityRecord } from '@/registry/load';
import { spacecraftMission } from '@/registry/spacecraft';
import type { SpacecraftRecord } from '@/registry/schema/spacecraft';
import type { HorizonsBodyManifest } from '@/core/HorizonsEphemerisService';
import { nameLateWorlds } from '@/i18n/bodyText';
import { CELESTIAL_CONFIG } from './bodies';
import { deriveTextures } from './catalog';
import { adoptFigures } from './datedRotation';
import { adoptAlbedos } from './displayAlbedo';
import gazetteerIndex from './gazetteerIndex.json';
import {
  LANDING_PAGE_BODIES,
  NAVIGABLE_BODIES,
  adoptSpacecraft,
} from './navigable';
import { SPACECRAFT_MISSIONS, type SpacecraftMission } from './spacecraft';
import { adoptTraits, type WorldTraits } from './worldTraits';

/** L'index tel que la construction l'écrit : un parent, un genre, une proximité, puis `[id, couleur, nom anglais, noms qui en diffèrent]`. */
export type LateIndexGroup = readonly [
  parent: string | null,
  kind: BodyKind,
  near: 0 | 1,
  worlds: readonly (readonly [
    id: string,
    color: string | 0,
    name: string,
    others?: Partial<LocalizedText> | 0,
    launchDate?: string | 0,
    covers?: readonly [from: string | 0, to: string | 0],
    ...phases: (readonly [body: string, from: string, to: string])[],
  ])[],
];

/** Un monde tardif tel que les listes le montrent avant qu'il ne soit chargé. */
export interface LateIndexRow {
  readonly id: string;
  /** Le corps autour duquel il tourne, ou `null` pour un corps de premier niveau. */
  readonly parent: string | null;
  readonly kind: BodyKind;
  /** Assez près de sa planète pour entrer avec elle (`src/build/lateWorlds.ts`, `isCompanion`). */
  readonly near: boolean;
  /** `0xRRGGBB`, comme dans les fiches. */
  readonly color: string;
  readonly displayName: LocalizedText;
  /** Une sonde : ce que le journal et les fiches des mondes en disent avant qu'elle ne soit chargée. */
  readonly craft?: Pick<SpacecraftMission, 'launchDate' | 'satelliteOf'>;
  /** Une sonde : les jours que ses positions couvrent. Un monde borné dans le temps : ses bornes (`core/lifespan.ts`). */
  readonly covers?: { readonly fromMs: number; readonly toMs: number };
}

/** Tout ce qu'un monde apporte, et les lunes qui entrent avec lui. */
export interface LatePacket {
  /** Le monde du paquet d'abord, puis ses lunes. */
  readonly records: readonly EntityRecord[];
  readonly traits: WorldTraits;
  readonly figures: Parameters<typeof adoptFigures>[0];
  readonly gains: Readonly<Record<string, number>>;
  readonly albedos: Readonly<Record<string, number>>;
  readonly gazetteer: Readonly<Record<string, unknown>>;
  readonly ephemerides: Readonly<Record<string, HorizonsBodyManifest>>;
}

/** Une sonde n'apporte que sa fiche et ses positions : elle n'a rien de ce que la scène fabrique. */
export interface LateCraftPacket {
  readonly craft: SpacecraftRecord;
  readonly ephemerides: LatePacket['ephemerides'];
}

/** Les chargeurs d'une famille de paquets (`core/lateShelf.ts`). */
export type LateShelf = Readonly<
  Record<string, () => Promise<{ default: LatePacket | LateCraftPacket }>>
>;

/** Ce qu'un monde entré au catalogue demande encore à la scène. */
export interface JoinedWorlds {
  /** Un parent toujours avant ses lunes. */
  readonly names: readonly string[];
  readonly ephemerides: Readonly<Record<string, HorizonsBodyManifest>>;
}

let shade = '';
/** Tout l'index déplié, arrivés compris. */
export const worlds: readonly LateIndexRow[] = groups.flatMap(
  ([parent, kind, near, rows]) =>
    rows.map(([id, color, en, others, launchDate, covers, ...phases]) => ({
      id,
      parent,
      kind,
      near: near === 1,
      // `0` : la couleur de la ligne précédente.
      color: (shade = color || shade),
      displayName: {
        en,
        fr: en,
        es: en,
        'pt-BR': en,
        ...(others || {}),
      },
      ...(covers
        ? {
            covers: lifespanOf({
              from: covers[0] || undefined,
              to: covers[1] || undefined,
            }),
          }
        : {}),
      ...(launchDate
        ? {
            craft: {
              launchDate,
              satelliteOf: phases.map(([body, from, to]) => ({
                body,
                fromMs: Date.parse(from),
                toMs: Date.parse(to),
              })),
            },
          }
        : {}),
    }))
);
nameLateWorlds(worlds);

const byId = new Map(worlds.map((row) => [row.id, row]));

/** Les mondes que les listes doivent montrer sans qu'ils soient au catalogue. */
export const lateWorldRows = (): LateIndexRow[] =>
  worlds.filter((row) => !NAVIGABLE_BODIES.has(row.id));

/** Toutes les sondes, arrivées ou non : leur lancement et les corps qu'elles ont accompagnés. */
export const knownCraft = (): Pick<
  SpacecraftMission,
  'name' | 'launchDate' | 'satelliteOf'
>[] => {
  const present = new Set(SPACECRAFT_MISSIONS.map(({ name }) => name));
  return [
    ...SPACECRAFT_MISSIONS,
    ...worlds.flatMap(({ id, craft }) =>
      craft && !present.has(id) ? [{ name: id, ...craft }] : []
    ),
  ];
};

/** Les jours que couvre chaque sonde de l'index, et ceux d'un monde qui n'existe pas à toute date : la liste les grise en dehors. */
export const lateCoverage = (): {
  name: string;
  craft: boolean;
  fromMs: number;
  toMs: number;
}[] =>
  worlds.flatMap(({ id, craft, covers }) =>
    covers ? [{ name: id, craft: craft !== undefined, ...covers }] : []
  );

/** Les petites lunes qui entrent quand on regarde ce corps, ou la planète dont il est la lune. */
export function companionsOf(name: string): string[] {
  const { bodies } = CELESTIAL_CONFIG;
  const planet = bodies[name]
    ? name
    : Object.keys(bodies).find((id) => bodies[id]!.satellites?.[name]);
  return worlds
    .filter((row) => row.near && row.parent === planet)
    .map(({ id }) => id);
}

/** Le paquet d'un monde : le sien, ou celui de son parent quand ce parent est tardif (il n'entre pas sans lui). */
const packetOf = ({ id, parent }: LateIndexRow): string =>
  parent !== null && byId.has(parent) ? parent : id;

/** Charge un paquet, en passant par l'étagère de sa famille. */
export async function fetchPacket(
  id: string
): Promise<LatePacket | LateCraftPacket> {
  const { parent, kind } = byId.get(id)!;
  const shelf = await shelves[shelfOf(parent, kind === 'spacecraft')]!();
  return (await shelf.default[id]!()).default;
}

/** Un paquet n'écrit que la fin d'un nom de fichier quand le début est celui de son entrée. */
export function addEphemerides(
  into: Record<string, HorizonsBodyManifest>,
  entries: LatePacket['ephemerides']
): void {
  for (const [name, entry] of Object.entries(entries))
    into[name] = entry.file.startsWith('.')
      ? { ...entry, file: name + entry.file }
      : entry;
}

/**
 * Fait entrer ces mondes au catalogue. Les noms inconnus de l'index et ceux qui y sont déjà sont ignorés. Un corps de premier niveau
 * entre avec toutes ses lunes, une lune entre seule. Tous entrent, ou aucun si un paquet n'arrive pas.
 */
export async function joinCatalogue(
  ids: readonly string[]
): Promise<JoinedWorlds> {
  const rows = ids.flatMap((id) => byId.get(id) ?? []);
  const arrived = await Promise.all(
    [...new Set(rows.map(packetOf))].map(
      async (id) => [id, await fetchPacket(id)] as const
    )
  );
  // À partir d'ici, plus aucune attente : un monde est au catalogue entier ou pas du tout.
  const names: string[] = [];
  const ephemerides: Record<string, HorizonsBodyManifest> = {};
  for (const [id, packet] of arrived) {
    if (NAVIGABLE_BODIES.has(id)) continue;
    if ('craft' in packet) {
      adoptSpacecraft(spacecraftMission(packet.craft));
      names.push(id);
      addEphemerides(ephemerides, packet.ephemerides);
      continue;
    }
    // Les particularités d'abord : la rotation adoptée lit le repère de la carte.
    adoptTraits(packet.traits);
    adoptFigures(packet.figures);
    adoptAlbedos(packet);
    Object.assign(gazetteerIndex.bodies, packet.gazetteer);
    const config = loadCatalogue(packet.records, [id])[id]!;
    const { parent } = byId.get(id)!;
    if (parent === null) CELESTIAL_CONFIG.bodies[id] = config;
    else (CELESTIAL_CONFIG.bodies[parent]!.satellites ??= {})[id] = config;
    for (const [name, cfg] of [
      [id, config] as const,
      ...Object.entries(config.satellites ?? {}),
    ]) {
      cfg.textures = deriveTextures(name, cfg);
      (NAVIGABLE_BODIES as Map<string, CelestialBodyConfig>).set(name, cfg);
      (LANDING_PAGE_BODIES as Set<string>).add(name);
      names.push(name);
    }
    addEphemerides(ephemerides, packet.ephemerides);
  }
  return { names, ephemerides };
}
