/**
 * SCHÉMA D'UN PRODUIT LIVRÉ (`src/registry/products/**.json`) : une couche de texture d'un corps,
 * ou la collection des binaires d'éphémérides. Même contrat que `provider.ts` : ce schéma Zod est
 * la seule déclaration, le type en sort par `z.infer`, le JSON Schema commité
 * (`product.schema.json`) en est généré par `pnpm schema:generate` et comparé par un test. Zod
 * reste en `devDependency` : rien ici n'atteint le bundle client (`bundleIsolation.test.ts`).
 *
 * Emprunts, lus à la source le 2026-09-18 (`docs/private/REGISTRES_LOT7.md` § 10) :
 *   - STAC Collection 1.1.0 pour `license` : identifiant SPDX, expression SPDX, ou la chaîne
 *     `other`. Et, mot pour mot : « If no link to a license is included and the `license` field is
 *     set to `other` [...] the Collection is private, and consumers have not been granted any
 *     explicit right to use the data. » D'où la règle tenue ici : `other` EXIGE un lien
 *     `rel: "license"`. Écrire `other` seul affirmerait le contraire du domaine public ;
 *   - STAC `providers[]` : `name` et `roles` parmi `licensor`, `producer`, `processor`, `host` ;
 *   - STAC `links[]` : `rel` et `href`.
 *
 * `rights` est NOTRE champ, pas celui de STAC : SPDX n'a aucun identifiant générique de domaine
 * public (seulement des dédicaces comme `CC0-1.0`, que personne n'a appliquées à ces images, et des
 * notices d'agences précises comme `NIST-PD`). Il dit POURQUOI la licence est `other`.
 *
 * `lineage` et `review` recopient tels quels les blocs historiques de l'ancien
 * `scripts/texture-sources.json` (`sources` et `reviews`) : c'est le journal de la recherche des
 * sources, avec son propre vocabulaire (`unconfirmed`, `public-domain-if-usgs`…). Il n'est pas
 * publié et n'est pas normalisé en SPDX : seule la licence du PRODUIT l'est.
 */
import { z } from 'zod';

const kebabId = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'identifiant en kebab-case');

/**
 * Ce que la couleur d'une surface représente : `natural` (visible, vraies couleurs),
 * `colorized` (monochrome teinté d'après des mesures de couleur), `monochrome`, `infrared`,
 * `radar`, `false-color` (rapports de bandes),
 * `generated` (texture produite par ce dépôt),
 * `illustrative` (carte d'artiste ou rendu représentatif retouché, pas une image résolue).
 */
export const COLOR_NATURES = [
  'natural',
  'colorized',
  'monochrome',
  'infrared',
  'radar',
  'false-color',
  'generated',
  'illustrative',
] as const;
export type ColorNature = (typeof COLOR_NATURES)[number];

const httpsUrl = z.string().regex(/^https:\/\/[^\s"']+$/, 'URL https absolue');

/** Licence au sens STAC : SPDX, ou `other` (qui exige alors un lien de licence). */
const spdxOrOther = z
  .string()
  .regex(
    /^(other|[A-Za-z0-9.+-]+(\s+(AND|OR|WITH)\s+[A-Za-z0-9.+-]+)*)$/,
    'identifiant ou expression SPDX, ou « other »'
  )
  .refine(
    (value) => !['various', 'proprietary'].includes(value),
    'valeur dépréciée par STAC 1.1.0'
  );

const link = z.object({
  rel: z.enum(['license', 'via', 'describedby']),
  href: httpsUrl,
});

const provider = z.object({
  name: z.string().min(1),
  roles: z.array(z.enum(['licensor', 'producer', 'processor', 'host'])).min(1),
  url: httpsUrl.optional(),
});

/** Journal de recherche d'une source candidate (ancien bloc `sources`), recopié tel quel. */
const lineage = z
  .object({
    status: z.string(),
    downloadUrl: httpsUrl,
    sourcePage: httpsUrl,
    projection: z.string(),
    sourceResolution: z.string(),
    maxQuality: z.string(),
    outputBase: z.string(),
    license: z.string(),
    credit: z.string(),
    tier: z.string().optional(),
    importNote: z.string().optional(),
  })
  .strict();

/** Audit de qualité d'une couche (ancien bloc `reviews`), recopié tel quel. */
const review = z
  .object({
    status: z.string(),
    /**
     * URL de la page source, OU chemin du script qui a produit la couche : les 20 textures
     * procédurales du dépôt citent `scripts/generate-procedural-textures.mjs` comme source.
     */
    sourcePage: z
      .string()
      .regex(/^(https:\/\/[^\s"']+|scripts\/[a-z0-9-]+\.mjs)$/)
      .optional(),
    sourceResolution: z.string().optional(),
    /**
     * Largeur en PIXELS de la source réellement importée, LUE à son étiquette (`LINE_SAMPLES`
     * d'une étiquette PDS3, `Samples` d'un cube ISIS, ou les dimensions du fichier publié) —
     * jamais déduite d'un « m/pixel » ni du nom du produit. C'est le plafond de provenance de
     * l'échelle de résolutions (`core/textureLadder.ts`) : on ne livre jamais plus large que
     * ce que la source contient. Absente quand la source n'est pas conservée, ou qu'il n'y en
     * a pas (texture procédurale) : le plancher de détail mesuré arbitre alors seul.
     */
    sourcePixelWidth: z.number().int().positive().optional(),
    projection: z.string().optional(),
    qualityClass: z.string().optional(),
    note: z.string().optional(),
    processing: z.string().optional(),
    downloadUrl: httpsUrl.optional(),
    license: z.string().optional(),
    credit: z.string().optional(),
    attributionNeeded: z.boolean().optional(),
    provenanceNote: z.string().optional(),
  })
  .strict();

const textureIdentity = {
  $schema: z.string().optional(),
  id: kebabId,
  type: z.literal('texture'),
  body: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  /** Clé de couche telle que le catalogue la nomme (`surface`, `normalMap`…). */
  layer: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
};

/** Une couche LIVRÉE : elle a une licence, des fournisseurs et un crédit affichés. */
const shippedTexture = z
  .object({
    ...textureIdentity,
    shipped: z.literal(true),
    license: spdxOrOther,
    /** Pourquoi `other` : domaine public, ou produit par ce dépôt. Absent pour un SPDX. */
    rights: z.enum(['public-domain', 'generated']).optional(),
    links: z.array(link).optional(),
    /** Le premier fournisseur est celui que `/sources` crédite. */
    providers: z.array(provider).min(1),
    tier: z.literal('free'),
    illustrative: z.boolean().optional(),
    /** Exigé d'une surface illustrative : dessinée, photographiée sans carte, ou jamais résolue. */
    illustrativeBasis: z.enum(['drawn', 'imaged', 'unresolved']).optional(),
    /** Image montrée seulement à la DEMANDE du visiteur (`imaginedRelief` du corps) : d'office, le corps porte sa teinte. */
    onRequest: z.literal(true).optional(),
    /**
     * NATURE de la couleur affichée : ce que les pixels représentent, pas leur qualité.
     * Exigée de toute couche `surface` livrée (test `colorNature.test.ts`).
     */
    colorNature: z.enum(COLOR_NATURES).optional(),
    /** Lacunes de la carte d'origine comblées. */
    filled: z.boolean().optional(),
    /**
     * L'INTERVALLE d'observation d'une carte qui est un INSTANTANÉ (une atmosphère change : la carte vaut à
     * ces dates, pas à celle de la scène), en UTC, lu dans l'en-tête ou le README de la source
     * (GAL-CATALOG-EXCELLENCE-001). La fiche du corps le dit.
     */
    /**
     * TOUTES les éditions d'une couche qui en a plusieurs (GAL-ATMOSPHERES-001) : chaque observation datée,
     * sa source, sa résolution, la nature de sa couleur, ses paliers et la part de la surface complétée.
     * Les champs du haut de la fiche décrivent l'édition PAR DÉFAUT (`textureEditions` du corps), qui figure
     * aussi ici. L'application en lit une copie dérivée (`virtual:surface-edition-catalogue`).
     */
    editions: z
      .array(
        z
          .object({
            edition: z.string().regex(/^[a-z0-9]+(_[a-z0-9]+)*$/),
            observed: z
              .object({
                from: z
                  .string()
                  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
                to: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
              })
              .strict(),
            downloadUrl: httpsUrl,
            sourcePage: httpsUrl,
            sourcePixelWidth: z.number().int().positive(),
            tiers: z.array(z.enum(['1k', '2k', '4k', '8k'])).min(1),
            colorNature: z.enum(COLOR_NATURES),
            /** Part de la SURFACE (pondérée par le cosinus de la latitude) complétée, de 0 à 1. */
            filledShare: z.number().min(0).max(1),
            note: z.string(),
          })
          .strict()
      )
      .optional(),
    /**
     * Une carte PARTIELLE ne montre que ce que la sonde a vu : `share` est la part de la SURFACE (pondérée par le
     * cosinus de la latitude) venue de ses images, `probe` dit laquelle, `flyby` quand (absent d'une sonde qui a
     * accompagné le corps au lieu de le croiser). Le reste est d'une teinte unie, ou complété depuis ses bords
     * (`rest: 'edges'`), jamais dessiné. La fiche le dit. `fromEarth` : aucune sonde, un télescope au sol (Pallas).
     */
    seen: z
      .object({
        share: z.number().gt(0).lt(1),
        probe: z.string().min(1),
        /** Une seconde sonde, quand la carte réunit deux passages (Tempel 1). */
        alsoProbe: z.string().min(1).optional(),
        flyby: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        rest: z.literal('edges').optional(),
        fromEarth: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    observed: z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
      })
      .strict()
      .optional(),
    /** Page de la source affichée en lien du crédit. */
    sourceUrl: httpsUrl.optional(),
    /** Traitement appliqué après import, pour le dépôt. */
    postProcess: z.string().optional(),
    lineage: lineage.optional(),
    review: review,
  })
  .strict()
  .superRefine((product, ctx) => {
    if (product.license === 'other') {
      if (!product.rights)
        ctx.addIssue({
          code: 'custom',
          message: '« other » doit dire pourquoi (`rights`)',
        });
      if (!product.links?.some((l) => l.rel === 'license'))
        ctx.addIssue({
          code: 'custom',
          message:
            '« other » sans lien de licence vaut « données privées » en STAC : lien rel=license obligatoire',
        });
    } else if (product.rights) {
      ctx.addIssue({
        code: 'custom',
        message: '`rights` ne sert qu’à expliquer « other »',
      });
    }
  });

/** Une couche RELUE mais pas livrée : rien n'est publié à son sujet. */
const reviewedOnlyTexture = z
  .object({
    ...textureIdentity,
    shipped: z.literal(false),
    review: review,
  })
  .strict();

/**
 * La collection des binaires d'éphémérides. Le détail fichier par fichier reste dans
 * `public/assets/ephemerides/manifest.json`, écrit par `pnpm ephemeris:generate` : le recopier
 * ici ferait deux sources d'une même chose. Ce produit déclare la collection et pointe le
 * manifeste ; un test vérifie que les deux concordent.
 */
const ephemerisCollection = z
  .object({
    $schema: z.string().optional(),
    id: kebabId,
    type: z.literal('ephemeris-collection'),
    /** Chemin publié du manifeste, relatif à la racine du site. */
    manifest: z.string().regex(/^assets\/[a-z0-9/._-]+\.json$/),
    /** Fiche du registre `providers/` qui place les corps avec ces fichiers. */
    providerId: kebabId,
    license: spdxOrOther,
    rights: z.enum(['public-domain', 'generated', 'unreviewed']),
    links: z.array(link).min(1),
    providers: z.array(provider).min(1),
    /** Script qui produit la collection (lignée, au sens de `processing:lineage`). */
    generatedBy: z.string().regex(/^scripts\/[a-z0-9-]+\.mjs$/),
  })
  .strict()
  .superRefine((product, ctx) => {
    // `unreviewed` : aucune licence n'a encore été lue pour cette collection. Sans lien de
    // licence, STAC la lit comme « aucun droit accordé », ce qui est exactement vrai : Galaxy
    // n'en déclare aucun tant que les termes n'ont pas été lus à la source.
    if (
      product.license === 'other' &&
      product.rights !== 'unreviewed' &&
      !product.links.some((l) => l.rel === 'license')
    )
      ctx.addIssue({
        code: 'custom',
        message: '« other » exige un lien rel=license',
      });
    if (
      product.rights === 'unreviewed' &&
      product.links.some((l) => l.rel === 'license')
    )
      ctx.addIssue({
        code: 'custom',
        message: 'une licence non lue ne peut pas pointer un lien de licence',
      });
  });

/**
 * Un JEU DE TUILES d'imagerie planétaire, streamé à l'approche d'une surface (lot 9, phase 9C).
 *
 * C'est la fiche qui doit suffire à ajouter un corps : le moteur ne connaît aucun nom de corps,
 * aucun gabarit et aucun niveau. `service.template` est RECOPIÉ des capacités WMTS pointées par
 * le lien `describedby` — celui de Trek contient un double `/` après `1.0.0` et l'ordre
 * `{TileMatrix}/{TileRow}/{TileCol}`, que réécrire de mémoire donnerait des adresses valides
 * montrant un autre endroit du corps.
 *
 * `publishedPixelsPerDegree` est la finesse de la MOSAÏQUE, pas celle de la pyramide : Trek sert
 * la WAC jusqu'à 364 pixels par degré alors qu'elle est publiée à 303, et l'application doit le
 * dire plutôt qu'afficher une finesse que la source n'a pas (`tilePyramid.oversamplingFactor`).
 *
 * `acquired` est l'intervalle que la mosaïque DÉCRIT, au format STAC, et c'est lui que
 * `core/temporal.ts` classe : une mosaïque est une mesure sur la campagne qui l'a produite, pas
 * une image sans date.
 */
const imageryTileset = z
  .object({
    $schema: z.string().optional(),
    id: kebabId,
    type: z.literal('tileset'),
    /** Corps du catalogue que ce jeu recouvre. */
    body: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    /** Titre publié par la source, affiché dans le bandeau de provenance. */
    title: z.string().min(1),
    /** Fiche `providers/` du service contacté (rôle `tile-source`). */
    providerId: kebabId,
    /**
     * FOND DE RECHANGE d'un corps (lot 48) : le visiteur le choisit dans les réglages, à la place
     * de la mosaïque par défaut (la fiche sans variante et sans dimension de temps, une seule par
     * corps). Le vocabulaire est FERMÉ : le panneau, qui vit au démarrage, en porte le libellé
     * en quatre langues, et `config/surfaceTilesets.test.ts` confronte les deux. `false-colour` se
     * choisit corps par corps (« Imagerie de surface de ce corps »), les autres sont ceux de la Terre.
     */
    variant: z
      .enum(['shaded-relief', 'night-lights', 'sentinel-2', 'false-colour'])
      .optional(),
    /**
     * ÉDITION ANNUELLE d'un fond de rechange (lot 50) : EOX publie une mosaïque Sentinel-2 par
     * année, chacune sa couche, sa licence et son attribution. Plusieurs fiches partagent alors
     * la même variante, distinguées par leur année, et le fond montre celle de l'année de la
     * scène (`config/surfaceTilesets.ts::editionFor`). Écrites par `pnpm surface:editions`.
     */
    edition: z.number().int().min(1900).max(2100).optional(),
    /**
     * IMAGERIE RÉGIONALE (lot 53, pas 4) : plus fine que la base, servie par un WMS sur la grille
     * de la base, et seulement dans sa couverture, écrite par `pnpm surface:regions`
     * (`src/config/regionalCoverage.json`, clé = l'identifiant de la fiche). Jamais une base :
     * `config/surfaceTilesets.ts` l'écarte des mosaïques, et ses niveaux sont ceux qu'elle
     * prendrait sur sa propre matrice, confrontés à sa finesse publiée par la garde.
     */
    regional: z.literal(true).optional(),
    /**
     * EMPRISE d'une imagerie régionale qui n'est PAS un pays (GAL-IMMERSION-003B) : le rectangle
     * `[ouest, sud, est, nord]`, en degrés, que la source publie pour sa mosaïque (`WGS84BoundingBox`
     * des capacités WMTS citées par `rel=describedby`). Sans elle, la couverture vient de
     * `src/config/regionalCoverage.json` (frontières d'un pays). Réservée à une fiche `regional`.
     */
    coverage: z
      .object({
        bbox: z.tuple([
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
        ]),
      })
      .strict()
      .optional(),
    /**
     * MOSAÏQUE À CHOISIR (2026-10-31) : ses couleurs ne sont pas celles de l'oeil (rapports de
     * bandes infrarouges, prises de vue de dates différentes) et elle recouvre une base
     * continue ; le corps ne la montre donc qu'une fois choisie dans les Réglages (imagerie du
     * corps ciblé : « Automatique »), au lieu de la poser d'office. La base reste affichée.
     */
    optIn: z.literal(true).optional(),
    /**
     * HARMONISATION DE L'OCÉAN (2026-10-19) : l'océan de cette mosaïque n'a pas la couleur de la
     * texture de base du corps (celui du Blue Marble de GIBS vaut (2, 5, 20), celui de la texture
     * livrée (63, 82, 110)), et le remplacer carreau après carreau assombrissait l'eau de la scène.
     * Les deux couleurs sont MESURÉES (`tileSrgb` dans la mosaïque, à la date `measured`;
     * `baseSrgb` dans la texture livrée, relue par `config/surfaceTilesets.test.ts`), et le
     * shader ajoute leur écart aux seuls pixels que le masque d'eau de la base désigne. Le
     * bandeau de provenance le DIT : c'est une retouche d'une image publiée.
     */
    oceanMatch: z
      .object({
        tileSrgb: z.tuple([
          z.number().int().min(0).max(255),
          z.number().int().min(0).max(255),
          z.number().int().min(0).max(255),
        ]),
        baseSrgb: z.tuple([
          z.number().int().min(0).max(255),
          z.number().int().min(0).max(255),
          z.number().int().min(0).max(255),
        ]),
        measured: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        method: z.string().min(1),
      })
      .strict()
      .optional(),
    /**
     * Fondre la FRONTIÈRE EXTÉRIEURE de la couverture de ce jeu vers la texture globale du corps
     * (GAL-EARTH-VISUAL-COHERENCE-001, `core/coverageFeather`) : pour les jeux dont la couleur s'écarte
     * visiblement de la texture livrée. Absent : la couverture garde son bord net (autres corps, nuages).
     */
    coverageFeather: z.boolean().optional(),
    /**
     * Accorder l'EAU de cette imagerie régionale à celle de l'image de base (lot 7, `core/toneMatch`) : au large,
     * la photo cesse de finir par un carré d'une autre couleur. La terre n'est pas touchée.
     */
    waterFromBase: z.literal(true).optional(),
    /**
     * Donner à cette imagerie GRISE la teinte de la carte générale du même monde (lot 46, `core/toneMatch`) : la clarté
     * reste celle de la photo, la couleur est empruntée et le bandeau le dit.
     */
    tintFromBase: z.literal(true).optional(),
    /** Cette imagerie rend du BLANC opaque là où elle n'a pas de photo : la tuile montre alors la base. */
    whiteWhereMissing: z.literal(true).optional(),
    /**
     * L'absence de mesure, telle que ce jeu l'écrit dans ses images (`core/missingData`). `black` : une image
     * JPEG quotidienne, noire là où le satellite n'est pas passé. Absent : le noir du jeu est du sol.
     */
    noData: z.literal('black').optional(),
    mission: z.string().min(1),
    instrument: z.string().min(1),
    service: z
      .object({
        template: httpsUrl,
        style: z.string().min(1),
        tileMatrixSet: z.string().min(1),
        format: z.enum(['image/jpeg', 'image/png']),
        matrix: z
          .object({
            columnsAtLevelZero: z.number().int().positive(),
            rowsAtLevelZero: z.number().int().positive(),
            tileSizePx: z.number().int().positive(),
            /** Premier niveau exact et doublant ; absent = 0 (cf. `core/tilePyramid.ts`). */
            referenceLevel: z.number().int().min(0).optional(),
          })
          .strict(),
        /**
         * Les carreaux de la source sont en WEB MERCATOR (lot 7, 2026-12-30) : `{TileMatrix}`, `{TileRow}` et
         * `{TileCol}` sont alors ceux de cette projection, et `core/webMercator` compose chaque tuile de notre
         * grille. `maxZoom` est le dernier zoom que la source écrit. `matrix` et les niveaux restent les nôtres.
         */
        webMercator: z
          .object({ maxZoom: z.number().int().min(1).max(24) })
          .strict()
          .optional(),
        minLevel: z.number().int().min(0),
        maxLevel: z.number().int().min(0),
        /**
         * Longitude du CENTRE de la carte servie, quand ce n'est pas 0° : certaines mosaïques
         * (Encelade) sont publiées centrées sur 180°, et le service place alors la colonne 0 à 0°
         * et non à −180°. L'application pose la longitude 0 au centre ; `core/tileUrl.ts` décale
         * donc la colonne demandée d'une demi-matrice. Absent = 0.
         */
        centerLongitude: z.literal(180).optional(),
        /**
         * DIMENSION TEMPORELLE d'une couche datée (lot 48) : le gabarit porte alors un jeton
         * `{Time}`, un jour par image. Les jours publiés ne sont PAS recopiés ici : la couche
         * en gagne un chaque jour et ses trous changent, donc le client lit à l'exécution la
         * réponse DescribeDomains dont `domains` est le gabarit, recopié des capacités. Une
         * date hors de ces jours rend 404 SANS en-tête CORS chez GIBS : elle n'est jamais
         * demandée.
         */
        time: z
          .object({
            domains: httpsUrl,
            period: z.literal('P1D'),
          })
          .strict()
          .optional(),
      })
      .strict()
      .refine((s) => s.maxLevel >= s.minLevel, 'maxLevel < minLevel')
      .refine(
        (s) => s.template.includes('{Time}') === (s.time !== undefined),
        'un jeton {Time} et une dimension `time` vont ensemble'
      )
      .refine(
        (s) => s.minLevel >= (s.matrix.referenceLevel ?? 0),
        'minLevel sous le niveau de référence de la matrice'
      ),
    /** Finesse de la mosaïque publiée, en pixels par degré. */
    publishedPixelsPerDegree: z.number().positive(),
    /**
     * Intervalle décrit par la mosaïque (STAC). Une fin `null` veut dire « en cours », au sens
     * STAC, et n'est permise qu'à une couche DATÉE : une mosaïque est une campagne finie.
     */
    acquired: z
      .object({
        interval: z
          .array(
            z
              .array(
                z
                  .string()
                  .regex(
                    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
                    'instant ISO UTC'
                  )
                  .nullable()
              )
              .length(2)
          )
          .min(1),
        /**
         * NATURE de l'intervalle (GAL-SURFACE-COVERAGE-002). Absent : l'intervalle est celui que la
         * source déclare pour la mosaïque, lu comme tel (comportement de toutes les fiches
         * existantes). `candidate-envelope` : enveloppe CONSERVATIVE des images CANDIDATES dérivée
         * des index d'une archive (premier et dernier instant des images de la cible), PAS les
         * dates des images qui composent la mosaïque, que la source ne publie pas. Le bandeau de
         * provenance le dit. `mission-phase` (GAL-INSTRUMENTAL-EXPLORATION-001) : les bornes sont
         * celles de la phase de la mission, la source ne datant pas ses images ; le journal le dit.
         */
        basis: z.enum(['candidate-envelope', 'mission-phase']).optional(),
      })
      .strict(),
    /**
     * RÉSOLUTION EFFECTIVE (GAL-SURFACE-COVERAGE-002). Absent : rien n'est dit en plus de la
     * finesse d'échantillonnage. `varies-gap-filled` : la finesse publiée est celle de la GRILLE,
     * le détail réel dépend des images d'entrée, et des lacunes sont comblées par des images plus
     * grossières. Le bandeau distingue l'échantillonnage de l'observation.
     */
    effectiveResolution: z.enum(['varies-gap-filled']).optional(),
    license: spdxOrOther,
    /**
     * Pourquoi `other` : domaine public, ou AUTORISATION D'USAGE EXPLICITE qui n'est pas le domaine
     * public (`notice`, même mot que les jeux de hauteurs : « usage libre pour tous usages avec tel
     * crédit »). Jamais un CC0 ni un identifiant SPDX inventé. L'autorisation est portée par un
     * fournisseur de rôle `licensor` (celui qui l'accorde, son nom étant le crédit exigé) et par le
     * lien rel=license qui la publie.
     */
    rights: z.enum(['public-domain', 'notice']).optional(),
    links: z.array(link).min(1),
    providers: z.array(provider).min(1),
    /** Date à laquelle la fiche a été confrontée au service (gabarit, niveaux, CORS). */
    verified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date ISO AAAA-MM-JJ'),
  })
  .strict()
  .superRefine((product, ctx) => {
    if (product.license === 'other') {
      if (!product.rights)
        ctx.addIssue({
          code: 'custom',
          message: '« other » doit dire pourquoi (`rights`)',
        });
      if (!product.links.some((l) => l.rel === 'license'))
        ctx.addIssue({
          code: 'custom',
          message: '« other » exige un lien rel=license',
        });
      if (
        product.rights === 'notice' &&
        !product.providers.some((p) => p.roles.includes('licensor'))
      )
        ctx.addIssue({
          code: 'custom',
          message:
            '« notice » exige un fournisseur de rôle `licensor` : celui qui accorde l’usage, dont le nom est le crédit exigé',
        });
    } else if (product.rights) {
      ctx.addIssue({
        code: 'custom',
        message: '`rights` ne sert qu’à expliquer « other »',
      });
    }
    // Le gabarit est recopié d'un document de capacités : il doit être cité.
    if (!product.links.some((l) => l.rel === 'describedby'))
      ctx.addIssue({
        code: 'custom',
        message:
          'un jeu de tuiles cite les capacités WMTS dont son gabarit est recopié (rel=describedby)',
      });
    if (product.coverage) {
      const [west, south, east, north] = product.coverage.bbox;
      if (!product.regional)
        ctx.addIssue({
          code: 'custom',
          message:
            'une emprise est celle d’une imagerie régionale (`regional`)',
        });
      if (!(west < east && south < north))
        ctx.addIssue({
          code: 'custom',
          message:
            'emprise [ouest, sud, est, nord] : ouest < est et sud < nord',
        });
    }
    if (product.edition !== undefined && !product.variant)
      ctx.addIssue({
        code: 'custom',
        message:
          'une édition annuelle est celle d’un fond de rechange (`variant`)',
      });
    if (product.variant && product.service.time)
      ctx.addIssue({
        code: 'custom',
        message:
          'un fond de rechange est une mosaïque : pas de dimension `time`',
      });
    const [from, to] = product.acquired.interval[0]!;
    if (from === null)
      ctx.addIssue({ code: 'custom', message: 'une campagne a un début' });
    if (to === null && !product.service.time)
      ctx.addIssue({
        code: 'custom',
        message: 'seule une couche datée (`service.time`) peut être en cours',
      });
  });

/**
 * UN JEU DE TUILES DE HAUTEURS, cuit hors ligne depuis un modèle d'élévation publié (lot 9,
 * phase 9D).
 *
 * Il diffère d'un jeu d'imagerie sur un point qui décide de tout le reste : **il n'est servi par
 * personne**. Aucune source de hauteurs tuilée n'est publiée en CORS (la seule couche « DEM » de
 * Trek est une image 8 bits), donc `pnpm surface:tiles` lit un DEM publié (PDS3, ou GeoTIFF pour
 * la Terre) et écrit nos propres tuiles, livrées avec le site, ou servies par le service de données
 * quand elles sont trop lourdes pour lui (la Terre, 562 Mo : le manifeste déclare alors son
 * `tileOrigin`).
 *
 * Le détail — quantum, offset, rayon de référence, couverture, altitudes extrêmes, répertoire
 * haché — vit dans le MANIFESTE écrit par ce script, jamais recopié ici : deux déclarations
 * d'une même mesure finissent par diverger, et c'est la règle déjà appliquée à la collection
 * d'éphémérides. Un test confronte cette fiche au manifeste.
 */
const heightfieldSet = z
  .object({
    $schema: z.string().optional(),
    id: kebabId,
    type: z.literal('heightfield'),
    body: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    title: z.string().min(1),
    mission: z.string().min(1),
    instrument: z.string().min(1),
    /** Chemin publié du manifeste, relatif à la racine du site. */
    manifest: z.string().regex(/^assets\/[a-z0-9/._-]+\.json$/),
    /** Script qui cuit les tuiles (lignée, au sens de `processing:lineage`). */
    generatedBy: z.string().regex(/^scripts\/[a-z0-9-]+\.mjs$/),
    /** Intervalle d'acquisition déclaré par l'étiquette de la source. */
    acquired: z
      .object({
        interval: z
          .array(
            z
              .array(
                z
                  .string()
                  .regex(
                    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
                    'instant ISO UTC'
                  )
              )
              .length(2)
          )
          .min(1),
        /** Nature de l'intervalle quand les étiquettes n'en portent pas (même sens que pour les tuiles). */
        basis: z.enum(['candidate-envelope', 'mission-phase']).optional(),
      })
      .strict(),
    license: spdxOrOther,
    /**
     * Pourquoi `other` : domaine public, ou licence libre qui exige une MENTION (`notice`, le
     * Copernicus DEM GLO-30, lot 53). Une mention exigée est portée par un fournisseur dont le
     * nom la contient mot pour mot, parce que c'est le nom des fournisseurs que le badge affiche ;
     * ou par un fournisseur de rôle `licensor` quand la source accorde un usage libre « avec
     * citation des auteurs » sans être le domaine public (Encelade, Schenk et McKinnon 2024).
     */
    rights: z.enum(['public-domain', 'notice']).optional(),
    links: z.array(link).min(1),
    providers: z.array(provider).min(1),
    /** Date à laquelle la fiche a été confrontée à la source (étiquette, emprise, quantum). */
    verified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date ISO AAAA-MM-JJ'),
  })
  .strict()
  .superRefine((product, ctx) => {
    if (product.license === 'other') {
      if (!product.rights)
        ctx.addIssue({
          code: 'custom',
          message: '« other » doit dire pourquoi (`rights`)',
        });
      if (!product.links.some((l) => l.rel === 'license'))
        ctx.addIssue({
          code: 'custom',
          message: '« other » exige un lien rel=license',
        });
      if (
        product.rights === 'notice' &&
        !product.providers.some(
          (p) =>
            /all rights reserved/.test(p.name) || p.roles.includes('licensor')
        )
      )
        ctx.addIssue({
          code: 'custom',
          message:
            '« notice » exige un fournisseur dont le nom porte la mention exigée (ou de rôle `licensor`, celui qui accorde l’usage), affichée par le badge',
        });
    }
    // L'étiquette PDS lue par le cuiseur est le document qui porte le quantum et l'emprise :
    // elle doit être citée, comme les capacités WMTS le sont pour une imagerie.
    if (!product.links.some((l) => l.rel === 'describedby'))
      ctx.addIssue({
        code: 'custom',
        message:
          'un jeu de hauteurs cite l’étiquette du modèle d’élévation dont il est cuit (rel=describedby)',
      });
  });

const capInterval = z
  .object({
    interval: z.array(z.array(z.iso.datetime()).length(2)).length(1),
    basis: z.enum(['candidate-envelope', 'mission-phase']).optional(),
  })
  .strict();

/**
 * UNE CALOTTE POLAIRE (lot 10, `core/polarGrid`) : une mosaïque et un relief sur la même grille stéréographique, posés sur le pôle d'un corps à la
 * place des tuiles du globe, qui s'y pincent. La grille elle-même (pôle, rayon, côté) est dans le manifeste écrit par `pnpm polar:heights`.
 */
const polarCap = z
  .object({
    $schema: z.string().optional(),
    id: kebabId,
    type: z.literal('polarcap'),
    body: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    providerId: kebabId,
    mission: z.string().min(1),
    /** Distance au pôle où l'image commence à prendre le ton local du globe (`tone` du manifeste), tout à fait pris au bord. */
    pole: z.enum(['north', 'south']),
    toneRadiusKm: z.number().positive(),
    /** Distance au pôle, dans le plan, où le sol du globe s'arrête : la calotte y est encore pleine. */
    innerRadiusKm: z.number().positive(),
    /** Distance au pôle où la calotte a fini de s'effacer : l'image publiée va au moins jusque-là. */
    outerRadiusKm: z.number().positive(),
    imagery: z
      .object({
        title: z.string().min(1),
        instrument: z.string().min(1),
        /** La mosaïque publiée en projection polaire. Absente : `fromTileset`, celle du globe, cuite avec le relief. */
        template: httpsUrl.optional(),
        fromTileset: kebabId.optional(),
        tileSizePx: z.number().int().positive(),
        maxLevel: z.number().int().min(1),
        /** Le gain qui met cette mosaïque à la luminosité de celle du globe, MESURÉ sur l'anneau où les deux se touchent. */
        tone: z
          .object({
            gain: z.number().positive(),
            measured: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            method: z.string().min(1),
          })
          .strict()
          .optional(),
        acquired: capInterval,
      })
      .strict(),
    relief: z
      .object({
        title: z.string().min(1),
        instrument: z.string().min(1),
        manifest: z.string().regex(/^assets\/.*\.json$/),
        generatedBy: z.string().min(1),
        acquired: capInterval,
      })
      .strict(),
    license: z.literal('other'),
    rights: z.enum(['public-domain', 'notice']),
    links: z.array(link).min(2),
    providers: z.array(provider).min(1),
    verified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date ISO AAAA-MM-JJ'),
  })
  .strict()
  .refine(
    (cap) =>
      (cap.imagery.template === undefined) !==
      (cap.imagery.fromTileset === undefined),
    'une calotte a une image publiée ou celle du globe, jamais les deux'
  )
  .refine(
    (cap) =>
      cap.toneRadiusKm < cap.innerRadiusKm &&
      cap.innerRadiusKm < cap.outerRadiusKm,
    'la calotte s’efface vers l’extérieur'
  )
  .refine(
    (cap) =>
      ['license', 'describedby'].every((rel) =>
        cap.links.some((l) => l.rel === rel)
      ),
    'une calotte cite sa licence et le document de sa mosaïque'
  );

export const productSchema = z.union([
  shippedTexture,
  reviewedOnlyTexture,
  ephemerisCollection,
  imageryTileset,
  heightfieldSet,
  polarCap,
]);

export type ProductRecord = z.infer<typeof productSchema>;
export type ShippedTextureProduct = z.infer<typeof shippedTexture>;
export type ReviewedOnlyTextureProduct = z.infer<typeof reviewedOnlyTexture>;
export type EphemerisCollectionProduct = z.infer<typeof ephemerisCollection>;
export type ImageryTilesetProduct = z.infer<typeof imageryTileset>;
export type HeightfieldSetProduct = z.infer<typeof heightfieldSet>;
export type PolarCapProduct = z.infer<typeof polarCap>;

/** Le JSON Schema COMMITÉ, généré depuis le schéma Zod ci-dessus. */
export function productJsonSchema(): unknown {
  return z.toJSONSchema(productSchema, { io: 'input', unrepresentable: 'any' });
}

export function productJsonSchemaText(): string {
  return `${JSON.stringify(productJsonSchema(), null, 2)}\n`;
}
