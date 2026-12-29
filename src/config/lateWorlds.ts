/**
 * LES MONDES TARDIFS, CÔTÉ NAVIGATEUR : leur index, et ce qui les fait entrer au catalogue.
 *
 * Module chargé à la demande (`config/worldsOnDemand.ts`), jamais au démarrage. Un monde tardif n'existe pas pour l'application
 * tant que personne ne l'a demandé : seul l'index le connaît (nom, genre, parent, couleur), pour les listes et la recherche. Le
 * demander charge sa FAMILLE, puis le pose dans les MÊMES tables que les mondes du démarrage : `CELESTIAL_CONFIG`,
 * `NAVIGABLE_BODIES`, rayons, rotations, couleurs, albédos. Après quoi rien ne le distingue d'eux.
 *
 * Seul le monde demandé entre, pas toute sa famille : une planète a jusqu'à cent lunes, et chacune demande ses positions.
 */
import worlds, { families } from 'virtual:late-worlds';
import type { BodyKind, CelestialBodyConfig, LocalizedText } from '@/types';
import { loadCatalogue, type EntityRecord } from '@/registry/load';
import { hydrateLocalized, type DerivedTextLocale } from '@/core/registryText';
import type { HorizonsBodyManifest } from '@/core/HorizonsEphemerisService';
import { getLocale, onLocaleLoading } from '@/i18n';
import { nameLateWorlds } from '@/i18n/bodyText';
import type { Locale } from '@/i18n/locales';
import { CELESTIAL_CONFIG } from './bodies';
import { deriveTextures } from './catalog';
import { adoptFigures } from './datedRotation';
import { adoptAlbedos } from './displayAlbedo';
import gazetteerIndex from './gazetteerIndex.json';
import { LANDING_PAGE_BODIES, NAVIGABLE_BODIES } from './navigable';
import { adoptTraits, type WorldTraits } from './worldTraits';

/** Un monde tardif tel que les listes le montrent avant qu'il ne soit chargé. */
export interface LateIndexRow {
  readonly id: string;
  /** Le corps autour duquel il tourne, ou `null` pour un corps de premier niveau. */
  readonly parent: string | null;
  /** Le nom de sa famille. */
  readonly root: string;
  readonly kind: BodyKind;
  /** `0xRRGGBB`, comme dans les fiches. */
  readonly color: string;
  readonly displayName: LocalizedText;
}

/** Tout ce qu'une famille apporte (`src/build/worldsPlugin.ts`, `family`). */
export interface LateFamily {
  readonly worlds: readonly {
    readonly id: string;
    readonly parent: string | null;
    readonly record: EntityRecord;
  }[];
  readonly traits: WorldTraits;
  readonly figures: Parameters<typeof adoptFigures>[0];
  readonly gains: Readonly<Record<string, number>>;
  readonly albedos: Readonly<Record<string, number>>;
  readonly gazetteer: Readonly<Record<string, unknown>>;
  readonly ephemerides: Readonly<Record<string, HorizonsBodyManifest>>;
}

type TextMap = Readonly<Record<string, string>>;

export interface LateFamilyLoaders {
  readonly data: () => Promise<{ default: LateFamily }>;
  readonly texts: Readonly<
    Record<DerivedTextLocale, () => Promise<{ default: TextMap }>>
  >;
}

/** Ce qu'un monde entré au catalogue demande encore à la scène. */
export interface JoinedWorlds {
  /** Un parent toujours avant ses lunes. */
  readonly names: readonly string[];
  readonly ephemerides: Readonly<Record<string, HorizonsBodyManifest>>;
}

nameLateWorlds(worlds);

const byId = new Map(worlds.map((row) => [row.id, row]));
/** Les configurations entrées, par famille : leur texte suit la langue. */
const joined = new Map<string, CelestialBodyConfig[]>();
const adopted = new Map<string, LateFamily>();

/** Les mondes que les listes doivent montrer sans qu'ils soient au catalogue. */
export const lateWorldRows = (): LateIndexRow[] =>
  worlds.filter((row) => !NAVIGABLE_BODIES.has(row.id));

export const lateWorldRow = (id: string): LateIndexRow | undefined =>
  byId.get(id);

async function translate(
  root: string,
  configs: readonly CelestialBodyConfig[],
  locale: Locale
): Promise<void> {
  if (locale === 'en') return;
  const map = (await families[root]!.texts[locale]()).default;
  for (const config of configs) hydrateLocalized(config, map, locale);
}

// La langue change : les mondes déjà entrés reçoivent la nouvelle avant que l'interface ne se redessine.
onLocaleLoading(async (locale) => {
  await Promise.all(
    [...joined].map(([root, configs]) => translate(root, configs, locale))
  );
});

async function loadFamily(root: string): Promise<LateFamily> {
  const known = adopted.get(root);
  if (known) return known;
  const family = (await families[root]!.data()).default;
  if (adopted.has(root)) return adopted.get(root)!;
  // Les particularités d'abord : la rotation adoptée lit le repère de la carte.
  adoptTraits(family.traits);
  adoptFigures(family.figures);
  adoptAlbedos(family);
  Object.assign(gazetteerIndex.bodies, family.gazetteer);
  adopted.set(root, family);
  return family;
}

/** Les fichiers de positions de TOUS les mondes tardifs, pour préparer le mode hors ligne. */
export async function lateEphemerides(): Promise<
  Record<string, HorizonsBodyManifest>
> {
  const all = await Promise.all(
    Object.values(families).map((family) => family.data())
  );
  return Object.assign(
    {},
    ...all.map((module) => module.default.ephemerides)
  ) as Record<string, HorizonsBodyManifest>;
}

/**
 * Fait entrer ces mondes au catalogue. Les noms inconnus de l'index et ceux qui y sont déjà sont ignorés. Un corps de premier niveau
 * entre avec toutes ses lunes, une lune entre seule.
 */
export async function joinCatalogue(
  ids: readonly string[]
): Promise<JoinedWorlds> {
  const rows = ids
    .map((id) => byId.get(id))
    .filter((row): row is LateIndexRow => row !== undefined);
  // Une lune d'un monde tardif fait entrer ce monde.
  const wanted = new Set(
    rows.map(({ id, root }) => (byId.has(root) ? root : id))
  );
  const names: string[] = [];
  const ephemerides: Record<string, HorizonsBodyManifest> = {};
  for (const id of wanted) {
    const { parent, root } = byId.get(id)!;
    const family = await loadFamily(root);
    const members = family.worlds.filter(
      (world) => world.id === id || world.parent === id
    );
    const config = loadCatalogue(
      members.map(({ record }) => record),
      [id]
    )[id]!;
    const entries: [string, CelestialBodyConfig][] = [
      [id, config],
      ...Object.entries(config.satellites ?? {}),
    ];
    for (const [name, cfg] of entries) cfg.textures = deriveTextures(name, cfg);
    // La langue peut changer pendant le chargement : on relit après l'attente.
    let locale: Locale;
    do {
      locale = getLocale();
      await translate(
        root,
        entries.map(([, cfg]) => cfg),
        locale
      );
    } while (locale !== getLocale());

    // À partir d'ici, plus aucune attente : le monde est au catalogue entier ou pas du tout.
    if (NAVIGABLE_BODIES.has(id)) continue;
    if (parent === null) CELESTIAL_CONFIG.bodies[id] = config;
    else (CELESTIAL_CONFIG.bodies[parent]!.satellites ??= {})[id] = config;
    for (const [name, cfg] of entries) {
      (NAVIGABLE_BODIES as Map<string, CelestialBodyConfig>).set(name, cfg);
      (LANDING_PAGE_BODIES as Set<string>).add(name);
      names.push(name);
    }
    joined.set(root, [
      ...(joined.get(root) ?? []),
      ...entries.map(([, cfg]) => cfg),
    ]);
    const own = new Set(entries.map(([name]) => name));
    for (const [name, entry] of Object.entries(family.ephemerides))
      if ([name, entry.segmentOf, entry.center].some((n) => own.has(n ?? '')))
        ephemerides[name] = entry;
  }
  return { names, ephemerides };
}
