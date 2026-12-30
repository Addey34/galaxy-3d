/**
 * SCHÉMA D'UN FOURNISSEUR (`src/registry/providers/*.json`). Source unique : le schéma Zod
 * ci-dessous, d'où sont tirés À LA FOIS le type TypeScript (`z.infer`) et le JSON Schema commité
 * (`provider.schema.json`, régénéré et comparé par `provider.schema.test.ts`). Deux déclarations
 * d'une même chose finissent par diverger : ce dépôt l'a payé plusieurs fois.
 *
 * ZOD N'EST PAS LIVRÉ. Il est en `devDependency` et n'est importé que par les tests et
 * `scripts/generate-registry-schemas.mjs`. Le registre lui-même (`providers/index.ts`) n'en prend
 * que le TYPE, par `import type`, qui s'efface à la compilation :
 * `src/registry/schema/bundleIsolation.test.ts` refuse un import de valeur depuis `src/`, et
 * vérifie l'absence de zod dans `dist/assets/*.js` quand un build existe.
 *
 * Ce que le schéma emprunte, et à qui (lu à la source le 2026-09-18, cf.
 * `docs/private/REGISTRES_LOT7.md` § 3) :
 *   - STAC 1.1.0 pour `extent.temporal.interval` : un tableau de paires `[début, fin]` où `null`
 *     signifie « pas de borne de ce côté ». C'est exactement la distinction dont Galaxy a besoin :
 *     un binaire Horizons est borné des deux côtés, astronomy-engine ne l'est d'aucun ;
 *   - EPNCore / EPN-TAP 2.0 pour la cadence (`time_sampling_step_min/max`, en secondes) ;
 *   - `core/temporal.ts` pour `kind` d'un fournisseur de position : c'est le `ProductKind` de
 *     l'application, dont la logique ne change pas d'une ligne ici.
 *
 * `role` est NOTRE discriminant, pas celui de STAC. STAC nomme `providers[].roles`
 * (`licensor`, `producer`, `processor`, `host`) le rôle d'un organisme vis-à-vis d'un produit :
 * cette notion-là appartient aux `products/` (phase 2), pas à cette fiche.
 */
import { z } from 'zod';

/** Identifiant de fiche : minuscules, chiffres et tirets, jamais de tiret en bordure. */
const providerId = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'identifiant en kebab-case');

/** Une URL que la fiche d'un corps a le droit de proposer en lien (`utils/safeUrl.ts`). */
const httpsUrl = z
  .string()
  .regex(/^https:\/\/[^\s"']+$/, 'URL https absolue')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'URL analysable');

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date ISO AAAA-MM-JJ');

/** Instant STAC : date-heure UTC, ou `null` pour une borne ouverte. */
const instant = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, 'instant ISO UTC')
  .nullable();

const identity = {
  /** Présent dans chaque fichier pour que l'éditeur valide pendant la saisie. */
  $schema: z.string().optional(),
  id: providerId,
  /** Qui publie : agence, base de données, ou auteurs d'un article. */
  publisher: z.string().min(1),
  /** Titre tel que publié par la source, ou ce que Galaxy en utilise. */
  title: z.string().min(1),
  url: httpsUrl,
};

/**
 * Source primaire d'un FAIT affiché (rayon, masse, gravité…). Ces fiches alimentent
 * `FACT_SOURCES` : leur forme est celle que `ui/bodyInfo.ts`, `seo/sourcesPage.ts` et
 * `config/factProvenance.test.ts` lisent déjà.
 */
const factSourceProvider = z.object({
  ...identity,
  role: z.literal('fact-source'),
  kind: z.enum(['agency', 'database', 'article', 'preprint']),
  /** Revue et pages pour un article. */
  journal: z.string().min(1).optional(),
  /** `AAAA` ou `AAAA-MM-JJ`, tel que publié. */
  published: z
    .string()
    .regex(/^\d{4}(-\d{2}-\d{2})?$/, 'AAAA ou AAAA-MM-JJ')
    .optional(),
  doi: z.string().min(1).optional(),
  /** Date à laquelle la source a été lue pour ce catalogue. */
  accessed: isoDay,
});

/**
 * Couverture temporelle au sens STAC : la première paire est la couverture d'ensemble.
 * Paire écrite comme un tableau de deux éléments plutôt qu'un tuple : c'est la forme que
 * TypeScript infère d'un import JSON, et le registre doit pouvoir s'y comparer sans conversion.
 */
const temporalExtent = z.object({
  interval: z.array(z.array(instant).length(2)).min(1),
});

/**
 * Source qui PLACE un corps à une date (`core/positionProvenance.ts`). `positionSource` est la
 * clé que `BodyPositionResolver` renvoie ; `validationProviderId` est le nom de la même source
 * dans `src/config/horizons-validation-summary.json`. Une seule table, deux lecteurs : c'est
 * l'ancienne `SUMMARY_PROVIDER`.
 */
const positionSourceProvider = z.object({
  ...identity,
  role: z.literal('position-source'),
  /** `ProductKind` de `core/temporal.ts`. Une position est toujours une éphéméride. */
  kind: z.literal('ephemeris'),
  positionSource: z.enum(['horizons', 'spk', 'astronomy-engine', 'kepler']),
  validationProviderId: z.string().min(1),
  /**
   * Absente quand la couverture n'est PAS une propriété du fournisseur : chaque produit déclare
   * alors la sienne (un noyau SPK porte l'intervalle de chaque segment dans ses propres données).
   * `null` des deux côtés veut dire « répond à n'importe quelle date », jamais « on ne sait pas ».
   */
  extent: z.object({ temporal: temporalExtent }).optional(),
  /** Cadence d'échantillonnage, en secondes (EPNCore `time_sampling_step_min/max`). */
  samplingStepSeconds: z
    .object({ min: z.number().positive(), max: z.number().positive() })
    .optional(),
  /** Note pour le dépôt, jamais affichée : pourquoi `extent` est absente, par exemple. */
  coverageNote: z.string().min(1).optional(),
});

/**
 * Un texte localisé : les QUATRE langues sont obligatoires depuis le lot 20.
 *
 * Optionnelles, l'espagnol et le portugais auraient produit une application « traduite » où une
 * fiche sur deux parle anglais, sans que rien ne le dise. Ici, une fiche incomplète est refusée
 * au chargement, et `scripts/localized-fields.mjs --check` le dit fichier par fichier.
 */
const localized = z
  .object({
    en: z.string().min(1),
    fr: z.string().min(1),
    es: z.string().min(1),
    'pt-BR': z.string().min(1),
  })
  .strict();

/**
 * Ce que partagent les fiches des services CONTACTÉS À L'EXÉCUTION, depuis le navigateur du
 * visiteur : d'où `host`, qui doit apparaître dans la CSP de `firebase.json`, et `terms`, que
 * `/sources` publie. Ce bloc n'a été extrait qu'au DEUXIÈME cas réel (les tuiles de surface du
 * lot 9, après les deux fournisseurs d'événements du lot 8) : c'est la règle du dépôt, on ne
 * généralise pas sur un seul exemple.
 *
 * `license` suit la même règle que `products/` (STAC 1.1.0) : identifiant SPDX, ou `other`
 * accompagné d'un lien de licence et d'un `rights` qui dit pourquoi. Aucune donnée d'agence
 * n'est supposée libre : la date de `accessed` est celle où les conditions ont été LUES.
 */
const runtimeService = {
  ...identity,
  /** Hôte autorisé par la CSP de `firebase.json`, sans schéma ni chemin. */
  host: z.string().regex(/^[a-z0-9.-]+$/, 'hôte sans schéma ni chemin'),
  license: z
    .string()
    .regex(
      /^(other|[A-Za-z0-9.+-]+(\s+(AND|OR|WITH)\s+[A-Za-z0-9.+-]+)*)$/,
      'identifiant SPDX ou « other »'
    ),
  /** Pourquoi la licence est `other`. SPDX n'a pas d'identifiant générique de domaine public. */
  rights: z.enum(['public-domain']).optional(),
  /** Page des conditions, obligatoire : `other` sans lien voudrait dire « aucun droit accordé ». */
  licenseUrl: httpsUrl,
  /** Crédit à AFFICHER, tel que la source le demande. */
  attribution: z.string().min(1),
  /** Date à laquelle les conditions ont été lues à la source. */
  accessed: isoDay,
  /** Couverture temporelle déclarée, au format STAC (bornes `null` autorisées). */
  extent: z.object({ temporal: temporalExtent }),
  /** Cadence d'échantillonnage, en secondes (EPNCore `time_sampling_step_min/max`). */
  samplingStepSeconds: z
    .object({ min: z.number().positive(), max: z.number().positive() })
    .optional(),
  /** Ce que Galaxy en fait, et sous quelles conditions : publié tel quel par `/sources`. */
  use: localized,
  terms: localized,
};

/**
 * Service d'ÉVÉNEMENTS TERRESTRES interrogé depuis le navigateur du visiteur (séismes USGS,
 * événements naturels NASA EONET). Troisième rôle du registre, et le premier dont la fiche
 * décrit un service contacté à l'exécution.
 */
const eventSourceProvider = z.object({
  ...runtimeService,
  role: z.literal('event-source'),
  /** `ProductKind` de `core/temporal.ts` : une mesure, un événement rapporté ou une prévision. */
  kind: z.enum(['measurement', 'report', 'forecastModel']),
});

/**
 * Service de TUILES d'imagerie planétaire streamées à l'approche d'une surface (NASA Trek).
 * Quatrième rôle. Sa particularité vis-à-vis d'`event-source` : ses réponses sont des IMAGES,
 * donc son hôte doit figurer à la fois dans `connect-src` ET dans `img-src` — c'est le mur
 * exact sur lequel la légende GIBS s'est cassée au lot 8b, alors que sa couleur était déjà
 * autorisée en `connect-src`.
 *
 * `terms` dit aussi ce qui N'A PAS été trouvé : Trek ne publie pas de conditions propres à son
 * service de tuiles, et une dépendance non contractualisée se déclare comme telle plutôt que
 * d'être supposée libre parce que le contenu l'est.
 */
const tileSourceProvider = z.object({
  ...runtimeService,
  role: z.literal('tile-source'),
  /** `ProductKind` de `core/temporal.ts` : une mosaïque d'imagerie est une mesure. */
  kind: z.literal('measurement'),
});

export const providerSchema = z.discriminatedUnion('role', [
  factSourceProvider,
  positionSourceProvider,
  eventSourceProvider,
  tileSourceProvider,
]);

export type ProviderRecord = z.infer<typeof providerSchema>;
export type FactSourceProvider = z.infer<typeof factSourceProvider>;
export type PositionSourceProvider = z.infer<typeof positionSourceProvider>;
export type EventSourceProvider = z.infer<typeof eventSourceProvider>;
export type TileSourceProvider = z.infer<typeof tileSourceProvider>;

/**
 * Le JSON Schema COMMITÉ, généré depuis le schéma Zod ci-dessus. Une seule fonction, appelée par
 * `scripts/generate-registry-schemas.mjs` (qui écrit) et par `provider.schema.test.ts` (qui
 * compare) : le fichier ne peut donc pas dériver du schéma qui fait foi.
 */
export function providerJsonSchema(): unknown {
  return z.toJSONSchema(providerSchema, { io: 'input' });
}

/** Sérialisation exacte du fichier commité (une seule écriture possible). */
export function providerJsonSchemaText(): string {
  return `${JSON.stringify(providerJsonSchema(), null, 2)}\n`;
}
