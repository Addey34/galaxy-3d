/**
 * Groupes de corps, dans l'ordre où l'interface les présente, et leur nom.
 *
 * Une seule liste pour la palette de recherche ET pour le tableau des Réglages : les deux
 * surfaces nomment donc les mêmes familles avec les mêmes mots (« Lunes », « Sondes »…), au
 * lieu que chacune invente les siens.
 */
import { t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { BodyKind } from '@/types';

export interface BodyGroup {
  /** Clé i18n du nom du groupe, aussi posée en `data-group`. */
  key: string;
  kinds: ReadonlySet<BodyKind>;
}

export const BODY_GROUPS: readonly BodyGroup[] = [
  { key: 'nav.group.star', kinds: new Set<BodyKind>(['star']) },
  { key: 'nav.group.planet', kinds: new Set<BodyKind>(['planet']) },
  { key: 'nav.group.moon', kinds: new Set<BodyKind>(['moon']) },
  { key: 'nav.group.dwarf', kinds: new Set<BodyKind>(['dwarf']) },
  {
    key: 'nav.group.other',
    kinds: new Set<BodyKind>(['asteroid', 'comet']),
  },
  // Couche instrument : peinte par-dessus la scène, cherchable et réglable comme un corps
  // (cf. `config/navigable.ts`).
  { key: 'nav.group.spacecraft', kinds: new Set<BodyKind>(['spacecraft']) },
  {
    key: 'nav.group.interstellar',
    kinds: new Set<BodyKind>(['interstellar']),
  },
];

/** Un monde tel qu'une liste le range. */
export interface ListedWorld {
  readonly name: string;
  readonly kind: BodyKind;
  /** Le corps autour duquel il tourne ; `null` pour un corps de premier niveau. */
  readonly parent: string | null;
}

export interface ListedGroup<T> {
  readonly id: string;
  readonly key: string;
  /** Les lunes de CE monde. Absent : un groupe de `BODY_GROUPS` entier. */
  readonly parent?: string;
  readonly rows: readonly T[];
}

const MOONS = 'nav.group.moon';
/** Une planète a toujours sa ligne ; un autre monde à partir de trois lunes (Pluton), les autres lunes sont ensemble. */
const OWN_GROUP_FROM = 3;

/**
 * RANGE LES MONDES D'UNE LISTE, par type, et les lunes PAR PLANÈTE : à trois cents mondes, un seul groupe « Lunes » ne se lit plus.
 * Une seule règle pour la palette et les Réglages, dans l'ordre où les mondes sont donnés.
 */
export function groupWorlds<T extends ListedWorld>(
  worlds: readonly T[]
): ListedGroup<T>[] {
  const planets = new Set(
    worlds.filter(({ kind }) => kind === 'planet').map(({ name }) => name)
  );
  return BODY_GROUPS.flatMap(({ key, kinds }): ListedGroup<T>[] => {
    const rows = worlds.filter(({ kind }) => kinds.has(kind));
    if (rows.length === 0) return [];
    if (key !== MOONS) return [{ id: key, key, rows }];
    const byParent = new Map<string, T[]>();
    for (const row of rows) {
      const parent = row.parent ?? '';
      byParent.set(parent, [...(byParent.get(parent) ?? []), row]);
    }
    const own = [...byParent].filter(
      ([parent, moons]) => planets.has(parent) || moons.length >= OWN_GROUP_FROM
    );
    const named = new Set(own.map(([parent]) => parent));
    const others = rows.filter(({ parent }) => !named.has(parent ?? ''));
    const groups: ListedGroup<T>[] = own.map(([parent, moons]) => ({
      id: `${key}.${parent}`,
      key,
      parent,
      rows: moons,
    }));
    if (others.length > 0)
      groups.push({
        id: `${key}Other`,
        key: `${key}Other`,
        rows: others,
      });
    return groups;
  });
}

/** « Lunes · Jupiter » : sans article, donc juste dans les quatre langues. */
export const groupTitle = ({
  key,
  parent,
}: Pick<ListedGroup<unknown>, 'key' | 'parent'>): string =>
  parent ? `${t(key)} · ${bodyDisplayName(parent)}` : t(key);
