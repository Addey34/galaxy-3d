/**
 * LES MONDES TARDIFS, CÔTÉ NAVIGATEUR : leur index, et ce qui les fait entrer au catalogue.
 *
 * Module chargé à la demande (`config/worldsOnDemand.ts`), jamais au démarrage. Un monde tardif n'existe pas pour l'application
 * tant que personne ne l'a demandé : seul l'index le connaît (nom, genre, parent, couleur), pour les listes et la recherche. Le
 * demander charge son PAQUET, puis le pose dans les MÊMES tables que les mondes du démarrage : `CELESTIAL_CONFIG`,
 * `NAVIGABLE_BODIES`, rayons, rotations, couleurs, albédos. Après quoi rien ne le distingue d'eux.
 *
 * Un paquet par monde (`src/build/worldsPlugin.ts`), textes des quatre langues compris : en ouvrir un ne coûte jamais ses voisins.
 */
import groups, { packets } from 'virtual:late-worlds';
import type { BodyKind, CelestialBodyConfig, LocalizedText } from '@/types';
import { loadCatalogue, type EntityRecord } from '@/registry/load';
import type { HorizonsBodyManifest } from '@/core/HorizonsEphemerisService';
import { nameLateWorlds } from '@/i18n/bodyText';
import { CELESTIAL_CONFIG } from './bodies';
import { deriveTextures } from './catalog';
import { adoptFigures } from './datedRotation';
import { adoptAlbedos } from './displayAlbedo';
import gazetteerIndex from './gazetteerIndex.json';
import { LANDING_PAGE_BODIES, NAVIGABLE_BODIES } from './navigable';
import { adoptTraits, type WorldTraits } from './worldTraits';

/** L'index tel que la construction l'écrit : un parent, un genre, une proximité, puis `[id, couleur, nom anglais, noms qui en diffèrent]`. */
export type LateIndexGroup = readonly [
  parent: string | null,
  kind: BodyKind,
  near: 0 | 1,
  worlds: readonly (readonly [
    id: string,
    color: string,
    name: string,
    others?: Partial<LocalizedText>,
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

/** Ce qu'un monde entré au catalogue demande encore à la scène. */
export interface JoinedWorlds {
  /** Un parent toujours avant ses lunes. */
  readonly names: readonly string[];
  readonly ephemerides: Readonly<Record<string, HorizonsBodyManifest>>;
}

const worlds: readonly LateIndexRow[] = groups.flatMap(
  ([parent, kind, near, rows]) =>
    rows.map(([id, color, en, others]) => ({
      id,
      parent,
      kind,
      near: near === 1,
      color,
      displayName: { en, fr: en, es: en, 'pt-BR': en, ...others },
    }))
);
nameLateWorlds(worlds);

const byId = new Map(worlds.map((row) => [row.id, row]));

/** Les mondes que les listes doivent montrer sans qu'ils soient au catalogue. */
export const lateWorldRows = (): LateIndexRow[] =>
  worlds.filter((row) => !NAVIGABLE_BODIES.has(row.id));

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
      async (id) => [id, (await packets[id]!()).default] as const
    )
  );
  // À partir d'ici, plus aucune attente : un monde est au catalogue entier ou pas du tout.
  const names: string[] = [];
  const ephemerides: Record<string, HorizonsBodyManifest> = {};
  for (const [id, packet] of arrived) {
    if (NAVIGABLE_BODIES.has(id)) continue;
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
    Object.assign(ephemerides, packet.ephemerides);
  }
  return { names, ephemerides };
}
