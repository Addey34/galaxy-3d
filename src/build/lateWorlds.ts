/**
 * LES MONDES TARDIFS : ceux qui ne partent pas au démarrage. Pur : il reçoit les fiches et l'ordre, il ne lit rien.
 *
 * Un monde coûte environ 1,2 Ko de JavaScript au démarrage, plus son entrée au manifeste des éphémérides et ses positions (mesuré le
 * 2026-12-29 sur 94 mondes). Les 143 lunes nommées qui manquent n'y tiendraient pas, et les 400 lunes connues encore moins. Une fiche
 * qui porte `"startup": false` sort donc du démarrage ENTIÈREMENT : configuration, faits, textes, rayons, couleurs, fichier de
 * positions. Elle voyage dans SON paquet, et rejoint la scène quand quelqu'un la demande (`src/config/lateWorlds.ts`). Un paquet par
 * monde, et non par planète : à 50 lunes de Jupiter ensemble, en ouvrir une en téléchargeait 116 Ko (mesuré le 2026-12-29).
 *
 * Le coût d'un monde tardif au démarrage est NUL, pas petit : `lateWorlds.test.ts` ajoute 200 mondes fictifs et compare les
 * modules du démarrage octet par octet.
 */
import { EDUCATIVE_PARENT_GAP } from '../core/educationalGap';

/** Ce que ce module lit d'une fiche. */
export interface WorldRecord {
  readonly id: string;
  readonly startup?: false;
  readonly source: 'catalogue' | 'small-body';
  readonly config?: { readonly satellites?: readonly string[] };
  readonly elements?: { readonly satellites?: readonly string[] };
}

export interface LateWorld {
  readonly id: string;
  /** Le corps autour duquel il tourne, ou `null` pour un corps de premier niveau. */
  readonly parent: string | null;
  /** Le paquet qui l'apporte : le sien, ou celui de son parent quand ce parent est tardif lui aussi. */
  readonly packet: string;
}

const satellitesOf = (record: WorldRecord): readonly string[] =>
  (record.source === 'catalogue' ? record.config : record.elements)
    ?.satellites ?? [];

/**
 * Les mondes tardifs, un parent toujours avant ses lunes, dans l'ordre du catalogue. Un monde du démarrage ne peut pas tourner
 * autour d'un monde tardif : il n'aurait pas de parent dans la scène.
 */
export function lateWorlds(
  records: readonly WorldRecord[],
  order: readonly string[]
): LateWorld[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const get = (id: string): WorldRecord => {
    const record = byId.get(id);
    if (!record) throw new Error(`mondes tardifs : fiche inconnue « ${id} »`);
    return record;
  };
  const out: LateWorld[] = [];
  for (const id of order) {
    const record = get(id);
    const late = record.startup === false;
    if (late) out.push({ id, parent: null, packet: id });
    for (const child of satellitesOf(record)) {
      if (get(child).startup === false)
        out.push({ id: child, parent: id, packet: late ? id : child });
      else if (late)
        throw new Error(
          `${child} part au démarrage, mais son parent ${id} est tardif : poser "startup": false sur ${child} aussi`
        );
    }
  }
  return out;
}

/** Les sondes tardives (`src/registry/spacecraft/`), chacune dans son paquet, dans l'ordre de leur registre. */
export function lateCraft(
  records: ReadonlyMap<string, { readonly startup?: false }>,
  order: readonly string[]
): string[] {
  return order.filter((id) => records.get(id)?.startup === false);
}

export const KM_PER_AU = 149_597_870.7;
/** Au-delà, une lune sort du cadre quand on regarde sa planète. Les lunes des anneaux sont à 2 ou 4 rayons, les irrégulières à plus de 90. */
export const COMPANION_RADII = 10;

/** Cette lune tourne-t-elle assez près de sa planète pour entrer dans la scène avec elle, sans qu'on la choisisse ? */
export function isCompanion(
  semiMajorAxisAU: number | undefined,
  parentRadiusKm: number | undefined
): boolean {
  if (!semiMajorAxisAU || !parentRadiusKm) return false;
  return semiMajorAxisAU * KM_PER_AU < COMPANION_RADII * parentRadiusKm;
}

/** La fiche telle que le démarrage la reçoit : sans ses lunes tardives. */
export function startupRecord<T extends object>(
  record: T,
  late: ReadonlySet<string>
): T {
  const source = record as unknown as WorldRecord;
  const satellites = satellitesOf(source);
  if (!satellites.some((id) => late.has(id))) return record;
  const kept = satellites.filter((id) => !late.has(id));
  const field = source.source === 'catalogue' ? 'config' : 'elements';
  const { satellites: _all, ...rest } = source[field] as Record<
    string,
    unknown
  >;
  return {
    ...record,
    // La liste garde sa PLACE en fin d'objet : seul l'ordre des lunes entre elles est lu.
    [field]: kept.length > 0 ? { ...rest, satellites: kept } : rest,
  };
}

/** Un objet dont les clés sont des corps, sans les mondes que `keep` refuse. */
export function onlyBodies<T>(
  table: Readonly<Record<string, T>>,
  keep: (body: string) => boolean
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(table).filter(([body]) => keep(body))
  );
}

/**
 * Parmi ces lunes `[distance en UA, rayon affiché]`, celle qui demande le plus d'écartement en mode Éducatif autour d'une planète de ce
 * rayon affiché : la règle de `core/educationalScale.ts`, jouée d'avance sur les lunes que le démarrage ne charge pas.
 */
export function tightestMoon(
  parentRadius: number,
  moons: readonly (readonly [number, number])[]
): readonly [number, number] | undefined {
  const need = ([distanceAU, radius]: readonly [number, number]): number =>
    (parentRadius + radius + EDUCATIVE_PARENT_GAP) / Math.sqrt(distanceAU);
  return moons.reduce<readonly [number, number] | undefined>(
    (best, moon) => (best && need(best) >= need(moon) ? best : moon),
    undefined
  );
}
