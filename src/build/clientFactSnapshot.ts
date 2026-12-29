/**
 * LE RELEVÉ DES FAITS TEL QUE LE NAVIGATEUR LE REÇOIT : les seuls rayons publiés (lot 52, B), et la forme et la rotation qu'un
 * article publie (`config/articleShapes.ts`), sans leurs citations.
 *
 * `src/config/factSources.snapshot.json` (163 483 octets) n'a qu'un lecteur dans l'application,
 * `config/bodyFigure.ts`, qui n'y lit que `naifRotation.bodies[corps].radiiKm`. L'élagage de Vite
 * s'arrête à la clé de premier niveau : il embarquait donc toute la section `naifRotation`
 * (11 342 octets mesurés : identifiants NAIF, systèmes, coefficients de rotation) pour 1 047
 * octets de rayons. Le greffon `clientFactSnapshot` de `vite.config.ts` remplace, côté client
 * seulement, le relevé par ce que rend cette fonction ; les tests et les pages générées lisent
 * toujours le fichier entier.
 *
 * Deux gardes la tiennent (`clientFactSnapshot.test.ts`) : chaque corps garde EXACTEMENT ses
 * rayons, et aucun autre module livré n'importe le relevé, sans quoi il recevrait un objet
 * amputé sans le savoir.
 */
type Entry = {
  readonly radiiKm?: readonly number[] | null;
  readonly system?: number | null;
  readonly rotation?: Readonly<Record<string, unknown>> | null;
};
type ClientEntry = {
  radiiKm?: number[];
  system?: number;
  rotation?: Record<string, unknown>;
};

type Shape = {
  readonly body: string;
  readonly radiiKm: readonly number[];
  readonly rotation: Readonly<Record<string, unknown>>;
  readonly occultation: { readonly seenAt: string };
  readonly assumedPoleOf?: string;
  readonly lockedTo?: string;
  readonly closeUp?: true;
  readonly periodErrorHours?: number;
  readonly imaged?: true;
  readonly lightCurve?: true;
  readonly twoLobes?: true;
  readonly ringed?: true;
  readonly lobesKm?: readonly (readonly number[])[];
  readonly polarExponent?: number;
};

/** Un polynôme sans ses zéros de fin : il vaut la même chose, et presque aucun pôle publié ne dérive. */
const withoutTrailingZeros = (value: unknown): unknown => {
  if (!Array.isArray(value)) return value;
  let length = value.length;
  while (length > 1 && value[length - 1] === 0) length--;
  return value.slice(0, length);
};

/**
 * `rotating` : les corps dont la scène applique la rotation publiée (`publishedRotation` de leur fiche). `keep` : les corps servis,
 * ceux du démarrage ou ceux d'une famille tardive (`src/build/worldsPlugin.ts`).
 */
export function clientFactSnapshot(
  snapshot: {
    naifRotation: {
      systems?: Record<string, unknown>;
      bodies: Record<string, Entry>;
    };
    articles: Record<string, { readonly shapeOf?: readonly Shape[] }>;
  },
  rotating: readonly string[],
  keep: (body: string) => boolean = () => true
): {
  naifRotation: {
    systems: Record<string, unknown>;
    bodies: Record<string, ClientEntry>;
  };
  articles: Record<string, { shapeOf: Shape[] }>;
} {
  const bodies: Record<string, ClientEntry> = {};
  for (const [name, entry] of Object.entries(snapshot.naifRotation.bodies))
    if (Array.isArray(entry.radiiKm) && keep(name))
      bodies[name] = { radiiKm: [...entry.radiiKm] };
  // Les modèles de rotation que la scène applique (`config/datedRotation.ts`), et les arguments de leurs systèmes.
  const systems: Record<string, unknown> = {};
  for (const name of rotating) {
    if (!keep(name)) continue;
    const { system, rotation } = snapshot.naifRotation.bodies[name] ?? {};
    if (!rotation) throw new Error(`relevé : aucun modèle pour ${name}`);
    // Un terme nul ou absent se lit pareil (`core/iauPole.ts`) : ces modèles partent au démarrage, sans leurs zéros.
    const kept = Object.entries(rotation)
      .filter(
        ([field, value]) =>
          value !== null && !(field === 'pmQuadDegPerDay2' && value === 0)
      )
      .map(([field, value]) => [field, withoutTrailingZeros(value)]);
    bodies[name] = {
      ...bodies[name],
      ...(typeof system === 'number' ? { system } : {}),
      rotation: Object.fromEntries(kept),
    };
    const angles = snapshot.naifRotation.systems?.[String(system)];
    if (angles) systems[String(system)] = angles;
  }
  const articles: Record<string, { shapeOf: Shape[] }> = {};
  for (const [id, { shapeOf: all }] of Object.entries(snapshot.articles)) {
    const shapeOf = all?.filter(({ body }) => keep(body));
    if (shapeOf?.length)
      articles[id] = {
        shapeOf: shapeOf.map(
          ({
            body,
            radiiKm,
            rotation,
            occultation,
            assumedPoleOf,
            lockedTo,
            closeUp,
            periodErrorHours,
            imaged,
            lightCurve,
            twoLobes,
            ringed,
            lobesKm,
            polarExponent,
          }) => ({
            ...(assumedPoleOf ? { assumedPoleOf } : {}),
            ...(lockedTo ? { lockedTo } : {}),
            ...(closeUp ? { closeUp } : {}),
            ...(periodErrorHours ? { periodErrorHours } : {}),
            ...(imaged ? { imaged } : {}),
            ...(lightCurve ? { lightCurve } : {}),
            ...(twoLobes ? { twoLobes } : {}),
            ...(ringed ? { ringed } : {}),
            ...(lobesKm ? { lobesKm } : {}),
            ...(polarExponent ? { polarExponent } : {}),
            body,
            radiiKm,
            rotation,
            occultation: { seenAt: occultation.seenAt },
          })
        ),
      };
  }
  return { naifRotation: { systems, bodies }, articles };
}
