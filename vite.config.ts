import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import {
  LANDING_PAGE_GLOB_IGNORES,
  NAVIGATE_FALLBACK_DENYLIST,
  ONLINE_ONLY_GLOB_IGNORES,
} from './src/seo/pwaRouting';
import {
  dropUnusedMaterialShaders,
  stripGlslComments as stripGlslSource,
  stripThreeShaderIndent,
} from './src/build/glslComments';
import {
  buildTourCatalogue,
  tourCatalogueModule,
  type TourSection,
} from './src/registry/tours/catalogue';
import { buildSurfaceEditions } from './src/core/surfaceEditions';
import {
  buildMissionEventIndex,
  undatedMissionEvents,
} from './src/core/missionEvents';
import { buildObservationRecords } from './src/core/observationRecords';
import {
  INSTRUMENT_OBSERVATIONS,
  PROBE_OBSERVATIONS,
} from './src/config/instrumentObservations';
import { frenchSpacingModule } from './src/build/frenchSpacing';
import {
  REPOSITORY_ONLY_FIELDS,
  slimModel,
  readRegistry,
  worldsPlugin,
} from './src/build/worldsPlugin';
import { tourPacksPlugin } from './src/build/tourPacks';
import type {
  BuildingManifestSummary,
  HeightManifestSummary,
} from './src/seo/sourcesPage';
import type { PolarManifestSummary } from './src/seo/polarSection';
import {
  collectTranslations,
  collectDeferredText,
  deferFactProvenance,
  deferLongText,
  isRuntimeServiceFiche,
  stripToEnglish,
  CARD_TEXT_LOCALES,
  DERIVED_TEXT_LOCALES,
  type DerivedTextLocale,
} from './src/core/registryText';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Removes authoring-only HTML comments from the production document. Comments are
 * useful while editing the static shell, but they add no runtime value and expose
 * internal implementation notes in the deployed page source.
 */
function stripProductionHtmlComments() {
  return {
    name: 'strip-production-html-comments',
    transformIndexHtml(html: string): string {
      return html.replace(/<!--[\s\S]*?-->/g, '');
    },
  };
}

/**
 * LA BALISE D'AUDIENCE N'EXISTE QUE DANS LE BUILD (2026-10-20). Écrite dans `index.html`, elle
 * partait aussi du serveur de développement et de chaque test de navigateur, avec le MÊME jeton
 * que la production : sur 30 jours le tableau de bord comptait 305 k pages vues, presque toutes
 * `localhost/`, contre 340 réelles. Cloudflare Web Analytics est sans cookie et son jeton est
 * public (visible dans la source de toute page servie) ; il n'est pas un secret.
 */
const ANALYTICS_BEACON = {
  src: 'https://static.cloudflareinsights.com/beacon.min.js',
  token: '0e30fd8b340b406889644940b0fdfceb',
};

function analyticsBeacon() {
  return {
    name: 'analytics-beacon',
    apply: 'build' as const,
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: {
            type: 'module',
            src: ANALYTICS_BEACON.src,
            'data-cf-beacon': JSON.stringify({ token: ANALYTICS_BEACON.token }),
          },
          injectTo: 'head' as const,
        },
      ];
    },
  };
}

/**
 * Retire les COMMENTAIRES et l'indentation des shaders GLSL écrits en gabarits
 * (`src/build/glslComments.ts`) : le minifieur ne touche jamais au contenu d'une chaîne, et
 * 14,5 Ko de commentaires partaient au démarrage (2026-10-11). Actif en dev AUSSI, pour que la
 * suite e2e compile les shaders transformés ; les fins de ligne sont gardées, donc les numéros
 * de ligne du serveur de dev restent justes.
 */
function stripGlslComments() {
  return {
    name: 'strip-glsl-comments',
    enforce: 'pre' as const,
    transform(code: string, id: string): { code: string; map: null } | null {
      if (!/[\\/]src[\\/].+\.ts$/.test(id) || /\.test\.ts$/.test(id))
        return null;
      const out = stripGlslSource(code, id);
      return out === null ? null : { code: out, map: null };
    },
  };
}

/** L'indentation des chunks GLSL de three et les programmes jamais compilés, au build seulement (`src/build/glslComments.ts`). */
function stripThreeIndent() {
  return {
    name: 'strip-three-shader-indent',
    apply: 'build' as const,
    enforce: 'pre' as const,
    transform(code: string, id: string): { code: string; map: null } | null {
      if (
        !/[\\/]node_modules[\\/].*three[\\/]build[\\/]three\.(module|core)\.js$/.test(
          id
        )
      )
        return null;
      const used = dropUnusedMaterialShaders(code) ?? code;
      const out = stripThreeShaderIndent(used) ?? used;
      // Les lignes ne bougent pas : la carte source reste valable.
      return out === code ? null : { code: out, map: null };
    },
  };
}

/**
 * Retire des fiches du registre (`src/registry/**.json`) ce qui ne sert qu'au dépôt : `$schema`
 * (pour l'éditeur), `notes` (les commentaires du catalogue d'origine, qui portent la provenance
 * et les pièges) et `coverageNote`. Aucun chargeur ne les lit ; sans ce retrait, chaque visiteur
 * téléchargerait les commentaires de tout le catalogue.
 *
 * `enforce: 'pre'` : passe AVANT le plugin JSON de Vite, qui reçoit donc une fiche déjà allégée.
 * Les tests de schéma lisent les fichiers sur le disque, pas par import : ils voient tout.
 */
function stripRegistryNotes() {
  return {
    name: 'strip-registry-notes',
    enforce: 'pre' as const,
    transform(code: string, id: string): string | null {
      if (!/[\\/]src[\\/]registry[\\/].+\.json$/.test(id)) return null;
      const data = JSON.parse(code) as Record<string, unknown>;
      for (const key of REPOSITORY_ONLY_FIELDS) delete data[key];
      return JSON.stringify(data);
    },
  };
}

/**
 * UNE FICHE LIVRÉE EST UNE SEULE VALEUR (lot 45). Le greffon JSON de Vite exporte aussi chaque champ par son nom, et rien ne les importe :
 * chaque fiche du démarrage partait en sept variables puis un objet qui les rassemble. Passe APRÈS lui, au navigateur seulement ;
 * le littéral laisse le minifieur retirer les guillemets des clés, ce que `JSON.parse` interdit.
 */
function registryDefaultOnly() {
  return {
    name: 'registry-default-only',
    transform(
      code: string,
      id: string,
      options?: { ssr?: boolean }
    ): { code: string; map: null } | null {
      if (options?.ssr || !/[\\/]src[\\/]registry[\\/].+\.json$/.test(id))
        return null;
      const at = code.lastIndexOf('export default ');
      const named = code.slice(0, at).trim();
      if (at < 0 || !named.startsWith('export const ')) return null;
      // Ce que le greffon JSON vient d'écrire : des constantes, puis l'objet qui les nomme. Il se relit tel quel.
      const value = new Function(
        `${code.slice(0, at).replace(/export const /g, 'const ')}; return (${code
          .slice(at + 'export default '.length)
          .trim()
          .replace(/;$/, '')});`
      )() as unknown;
      return { code: `export default ${JSON.stringify(value)};`, map: null };
    },
  };
}

/**
 * Les espaces insécables du français, posées sur ce que reçoit le navigateur : règle et portée dans
 * `src/build/frenchSpacing.ts`. Actif en dev aussi, pour que la suite e2e lise les textes livrés.
 */
function frenchSpacingPlugin() {
  return {
    name: 'french-spacing',
    enforce: 'pre' as const,
    transform(
      code: string,
      id: string,
      options?: { ssr?: boolean }
    ): string | null {
      return options?.ssr ? null : frenchSpacingModule(code, id);
    },
  };
}

/**
 * LE TEXTE NON ANGLAIS DU REGISTRE NE PART PAS DANS LE BUNDLE — il est DÉRIVÉ par langue.
 *
 * Les fiches sont importées par `import.meta.glob({ eager: true })`, donc tout leur contenu part
 * chez le visiteur. Mesuré au lot 20 : les traductions espagnole et portugaise ajoutaient 50 263
 * octets payés par TOUS, y compris les anglophones. Ce greffon fait deux choses complémentaires :
 *
 *   1. il retire les langues autres que l'anglais des fiches SERVIES AU NAVIGATEUR ;
 *   2. il expose `virtual:registry-text/<langue>`, une carte « anglais -> traduction » construite
 *      depuis les MÊMES fiches sur le disque, chargée à la demande avec le dictionnaire de la
 *      langue (`config/catalogueText.ts`).
 *
 * `options.ssr` décide, et c'est le point délicat : le build des pages (`ssrLoadModule`) et les
 * tests Vitest ont besoin des QUATRE langues — `/methodology` écrit les noms de corps en français.
 * Ils passent par la voie SSR, qui n'est donc pas allégée. Le navigateur, en dev comme en
 * production, reçoit la version allégée : la voie exercée par les tests e2e est bien celle qui est
 * livrée.
 */
const TOUR_CATALOGUE_ID = 'virtual:tour-catalogue';
/** Les éditions datées des surfaces (GAL-ATMOSPHERES-001), dérivées des fiches : lues par la fiche du corps. */
const SURFACE_EDITIONS_ID = 'virtual:surface-edition-catalogue';
/**
 * Les événements de mission (GAL-MISSION-EXPLORATION-002) : l'index que les visites interrogent par un sélecteur,
 * DÉRIVÉ des cinq relevés `src/seo/*.json` (survols, mises en orbite, contacts, périhélies, périjoves) à chaque
 * build, jamais recopié. Les fichiers sont LUS par le greffon (Node) : `src/seo/` reste hors du bundle, seul
 * l'index compact y entre, dans un morceau chargé à la première étape `jumpToMissionEvent`.
 */
const MISSION_EVENTS_ID = 'virtual:mission-events';
/**
 * Les observations reliées à un instrument (GAL-INSTRUMENTAL-EXPLORATION-001) : DÉRIVÉES des fiches produits et des
 * profils atmosphériques nommés par `config/instrumentObservations`, lues par le journal de mission.
 */
const OBSERVATION_RECORDS_ID = 'virtual:observation-records';

function deriveRegistryText() {
  const PREFIX = 'virtual:registry-text/catalogue-';
  /**
   * Le texte LONG des fiches (descriptions, raisons, crédits, liens) voyage à part, dans TOUTES
   * les langues, et n'arrive qu'à la première ouverture d'une fiche : cf.
   * `core/registryText.ts::DEFERRED_TEXT_KEYS`. Seuls les registres que lit la fiche sont
   * concernés ; les fournisseurs et les visites gardent leur texte au démarrage.
   */
  const CARD_PREFIX = 'virtual:registry-text/card-';
  const DEFERRING_DIRS = ['entities', 'spacecraft', 'interstellar'];
  // Les fournisseurs contactés à l'exécution n'ont pas leur texte au catalogue du démarrage :
  // `core/registryText.ts::isRuntimeServiceFiche`, seule propriétaire de la règle.
  const isRuntimeService = isRuntimeServiceFiche;
  const isRegistryJson = (id: string): boolean =>
    /[\\/]src[\\/]registry[\\/].+\.json$/.test(id) &&
    !/order\.json$/.test(id) &&
    !/[\\/]schema[\\/]/.test(id) &&
    // GAL-TOUR-SCALE-001 : une visite voyage dans SON morceau avec ses quatre langues, jamais
    // réduite à l'anglais ni reposée depuis la carte du catalogue.
    !/[\\/]registry[\\/]tours[\\/]/.test(id) &&
    // GAL-OBJECT-IMMERSION-001 : les modèles d'engins (noms, pièces) voyagent dans le morceau de
    // l'inspection avec leurs quatre langues ; réduits à l'anglais, ils n'auraient pas de texte français.
    !/[\\/]registry[\\/]craft[\\/]/.test(id) &&
    // GAL-UNIVERSE-005 : une visite du voisinage voyage dans son morceau avec ses quatre langues.
    !/[\\/]registry[\\/]stellar-visits[\\/]/.test(id);
  const defersText = (id: string): boolean => {
    const dir = /[\\/]registry[\\/]([^\\/]+)[\\/]/.exec(id)?.[1];
    return dir !== undefined && DEFERRING_DIRS.includes(dir);
  };

  /** Les fiches du disque, lues une fois par demande de module virtuel. */
  const readFiches = async (
    ssr: boolean,
    only?: readonly string[]
  ): Promise<{ dir: string; fiche: unknown }[]> => {
    const { readdirSync, readFileSync } = await import('fs');
    // Au navigateur, un monde tardif a ses textes dans son paquet (`src/build/worldsPlugin.ts`), pas ici.
    const late = ssr ? new Set<string>() : readRegistry(__dirname).lateIds;
    const out: { dir: string; fiche: unknown }[] = [];
    for (const dir of [
      'entities',
      'spacecraft',
      'interstellar',
      'providers',
      'presets',
    ]) {
      if (only && !only.includes(dir)) continue;
      const full = resolve(__dirname, 'src/registry', dir);
      for (const name of readdirSync(full))
        if (
          name.endsWith('.json') &&
          name !== 'order.json' &&
          !(
            (dir === 'entities' || dir === 'spacecraft') &&
            late.has(name.slice(0, -'.json'.length))
          )
        )
          out.push({
            dir,
            fiche: JSON.parse(readFileSync(resolve(full, name), 'utf-8')),
          });
    }
    return out;
  };

  return {
    name: 'derive-registry-text',
    enforce: 'pre' as const,
    resolveId(id: string): string | null {
      return id.startsWith(PREFIX) ||
        id.startsWith(CARD_PREFIX) ||
        id === TOUR_CATALOGUE_ID ||
        id === SURFACE_EDITIONS_ID ||
        id === MISSION_EVENTS_ID ||
        id === OBSERVATION_RECORDS_ID
        ? `\0${id}`
        : null;
    },
    async load(
      id: string,
      options?: { ssr?: boolean }
    ): Promise<string | null> {
      const ssr = options?.ssr === true;
      // Le catalogue léger des visites (GAL-TOUR-SCALE-001) : identifiant et titre dans les quatre
      // langues, dans l'ordre de `order.json`, dérivés des fiches. Le sélecteur le lit sans
      // qu'aucune visite ne soit ouverte ; `buildTourCatalogue` refuse un ordre qui ne recouvre
      // pas exactement les fiches, donc un build ne livre jamais un sélecteur incohérent.
      // Les éditions datées des surfaces : chaque fiche de texture qui en déclare, et l'édition par
      // défaut de chaque corps (`textureEditions`). `buildSurfaceEditions` refuse une couche dont l'édition
      // par défaut manque à la liste : un build ne livre jamais une fiche incohérente.
      if (id === `\0${SURFACE_EDITIONS_ID}`) {
        const { readdirSync, readFileSync } = await import('fs');
        const read = (dir: string) =>
          readdirSync(resolve(__dirname, dir))
            .filter((name) => name.endsWith('.json') && name !== 'order.json')
            .map((name) =>
              JSON.parse(readFileSync(resolve(__dirname, dir, name), 'utf-8'))
            );
        const defaults: Record<string, Record<string, string>> = {};
        for (const entity of read('src/registry/entities'))
          if (entity.config?.textureEditions)
            defaults[entity.id] = entity.config.textureEditions;
        return `export default ${JSON.stringify(
          buildSurfaceEditions(read('src/registry/products/textures'), defaults)
        )};`;
      }
      if (id === `\0${MISSION_EVENTS_ID}`) {
        const { readFileSync } = await import('fs');
        const read = (file: string) =>
          JSON.parse(
            readFileSync(resolve(__dirname, 'src/seo', file), 'utf-8')
          );
        const sources = {
          flybys: read('flybyEvents.json'),
          insertions: read('orbitInsertions.json'),
          contacts: read('surfaceContacts.json'),
          perihelia: read('perihelia.json'),
          perijoves: read('perijoves.json'),
        };
        return (
          `export default ${JSON.stringify(buildMissionEventIndex(sources))};\n` +
          `export const undated = ${JSON.stringify(undatedMissionEvents(sources))};`
        );
      }
      if (id === `\0${OBSERVATION_RECORDS_ID}`) {
        const { readdirSync, readFileSync } = await import('fs');
        const json = (file: string) =>
          JSON.parse(readFileSync(resolve(__dirname, file), 'utf-8'));
        const products = ['tilesets', 'heightfields', 'textures'].flatMap(
          (dir) =>
            readdirSync(resolve(__dirname, 'src/registry/products', dir))
              .filter((name) => name.endsWith('.json'))
              .map((name) => json(`src/registry/products/${dir}/${name}`))
        );
        const bodies = PROBE_OBSERVATIONS.map((p) => p.body);
        return `export default ${JSON.stringify(
          buildObservationRecords(
            products,
            bodies.map((body) =>
              json(`public/assets/atmosphere-profiles/${body}.json`)
            ),
            INSTRUMENT_OBSERVATIONS.map((l) => l.product),
            bodies
          )
        )};`;
      }
      if (id === `\0${TOUR_CATALOGUE_ID}`) {
        const { readdirSync, readFileSync } = await import('fs');
        const dir = resolve(__dirname, 'src/registry/tours');
        const records = readdirSync(dir)
          .filter((name) => name.endsWith('.json') && name !== 'order.json')
          .map((name) => JSON.parse(readFileSync(resolve(dir, name), 'utf-8')));
        const { order, sections } = JSON.parse(
          readFileSync(resolve(dir, 'order.json'), 'utf-8')
        ) as { order: string[]; sections: TourSection[] };
        return tourCatalogueModule(
          buildTourCatalogue(records, order, sections)
        );
      }
      // La provenance des faits (lot 52) : par corps, chaque fait privé de sa valeur, sous la
      // forme même que le navigateur reçoit pour le reste de la fiche (raisons en empreintes).
      if (id === `\0${CARD_PREFIX}facts`) {
        const map: Record<string, unknown> = {};
        for (const { fiche } of await readFiches(ssr, DEFERRING_DIRS)) {
          const { provenance } = deferFactProvenance(
            deferLongText(stripToEnglish(fiche))
          );
          if (provenance) map[(fiche as { id: string }).id] = provenance;
        }
        if (Object.keys(map).length < 50)
          throw new Error(
            `provenance des faits : ${Object.keys(map).length} corps seulement, fiches non lues ?`
          );
        return `export default ${JSON.stringify(map)};`;
      }
      if (id.startsWith(`\0${CARD_PREFIX}`)) {
        const locale = id.slice(`\0${CARD_PREFIX}`.length);
        if (!(CARD_TEXT_LOCALES as readonly string[]).includes(locale))
          throw new Error(`langue inconnue pour le texte de fiche : ${locale}`);
        const map: Record<string, string> = {};
        for (const { fiche } of await readFiches(ssr, DEFERRING_DIRS))
          collectDeferredText(
            fiche,
            locale as (typeof CARD_TEXT_LOCALES)[number],
            map
          );
        // Même garde que la carte du démarrage : un module presque vide voudrait dire que les
        // fiches n'ont pas été lues, et la fiche s'ouvrirait sans aucun texte.
        if (Object.keys(map).length < 50)
          throw new Error(
            `texte de fiche en ${locale} : ${Object.keys(map).length} entrées seulement, fiches non lues ?`
          );
        return `export default ${JSON.stringify(map)};`;
      }
      if (!id.startsWith(`\0${PREFIX}`)) return null;
      const locale = id.slice(`\0${PREFIX}`.length);
      if (!(DERIVED_TEXT_LOCALES as readonly string[]).includes(locale))
        throw new Error(
          `langue inconnue pour le texte du registre : ${locale}`
        );
      const map: Record<string, string> = {};
      // Les blocs différés n'entrent pas dans la carte du démarrage : ils sont dans `card-`.
      for (const { dir, fiche } of await readFiches(ssr)) {
        if (dir === 'providers' && isRuntimeService(fiche)) continue;
        collectTranslations(
          fiche,
          locale as DerivedTextLocale,
          map,
          DEFERRING_DIRS.includes(dir)
        );
      }
      // Un module vide voudrait dire que les fiches n'ont pas été lues : mieux vaut casser le
      // build que servir une langue silencieusement vide.
      if (Object.keys(map).length < 50)
        throw new Error(
          `texte du registre en ${locale} : ${Object.keys(map).length} entrées seulement, fiches non lues ?`
        );
      return `export default ${JSON.stringify(map)};`;
    },
    transform(
      code: string,
      id: string,
      options?: { ssr?: boolean }
    ): string | null {
      if (options?.ssr) return null;
      if (!isRegistryJson(id)) return null;
      const parsed = JSON.parse(code);
      if (
        /[\\/]registry[\\/]providers[\\/]/.test(id) &&
        isRuntimeService(parsed)
      )
        throw new Error(
          `${id} : fournisseur contacté à l'exécution importé par le CLIENT ; son texte n'est pas au catalogue du démarrage (cf. RUNTIME_SERVICE_ROLES)`
        );
      const english = stripToEnglish(slimModel(parsed));
      return JSON.stringify(
        defersText(id)
          ? deferFactProvenance(deferLongText(english)).fiche
          : english
      );
    },
  };
}

const SITE_ORIGIN = 'https://galaxy.adrianguichard.dev';

/**
 * Taille à laquelle la carte équirectangulaire est relue avant d'être projetée.
 *
 * Le disque fait 440 px et n'en montre qu'un hémisphère : au centre, un pixel écran couvre
 * environ 0,41° de longitude, un texel de cette largeur 0,35°. C'est le point d'équilibre —
 * plus large, la texture est suréchantillonnée et scintille au bord ; plus étroite, le centre
 * du disque devient flou. Le rééchantillonnage de sharp fait la moyenne des texels, ce qu'un
 * simple filtrage bilinéaire sur la 2k d'origine ne ferait pas.
 */
const CARD_TEXTURE_WIDTH = 1024;
const CARD_TEXTURE_HEIGHT = 512;

/**
 * Une page d'atterrissage statique par corps — `dist/jupiter/index.html` — plus le sitemap
 * complet. Le POURQUOI et les contraintes vivent dans `src/seo/bodyLandingPage.ts` ; ici on ne
 * fait que de l'entrée/sortie.
 *
 * Le catalogue est du TypeScript qui importe par l'alias `@/`, que Node ne sait pas résoudre.
 * On passe donc par le chargeur de modules de Vite lui-même (`ssrLoadModule`) : les pages sont
 * générées à partir EXACTEMENT du même catalogue que l'application, sans copie ni export
 * intermédiaire qui pourrait dériver.
 */
function bodyLandingPages() {
  return {
    name: 'galaxy-body-landing-pages',
    apply: 'build' as const,
    async closeBundle(): Promise<void> {
      const { createServer } = await import('vite');
      const { mkdir, readdir, readFile, stat, writeFile } =
        await import('fs/promises');
      const sharp = (await import('sharp')).default;
      const loader = await createServer({
        configFile: false,
        logLevel: 'error',
        // Aucun observateur de fichiers : ce chargeur ne fait que `ssrLoadModule`. Par défaut il
        // parcourait toute la racine, `.cache` compris ; à 140 000 fichiers (tuiles GLO-30 et
        // cellules du lot 53), le parcours saturait la machine et le build échouait sur « transport
        // invoke timed out after 60000ms » (mesuré le 2026-10-17).
        server: { middlewareMode: true, watch: null },
        resolve: { alias: { '@': resolve(__dirname, 'src') } },
        // Ce chargeur ne sert JAMAIS un navigateur : il ne fait que `ssrLoadModule`. Sans ces
        // deux lignes, son explorateur de dépendances cherche à résoudre
        // `virtual:registry-text/catalogue-*` et imprime « Error: The following dependencies are
        // imported but could not be resolved » dans un build qui sort pourtant en code 0. Un
        // avertissement qui dit « Error » sans rien casser est exactement ce qui fera rater le
        // prochain vrai message, donc on le supprime à la source : le greffon pour que les
        // modules virtuels se résolvent, et pas d'exploration pour ne rien pré-empaqueter.
        plugins: [
          worldsPlugin(__dirname),
          tourPacksPlugin(__dirname),
          deriveRegistryText(),
        ],
        optimizeDeps: { noDiscovery: true, include: [] },
      });
      try {
        const catalogue = (await loader.ssrLoadModule(
          '/src/config/bodies.ts'
        )) as typeof import('./src/config/bodies');
        const seo = (await loader.ssrLoadModule(
          '/src/seo/bodyLandingPage.ts'
        )) as typeof import('./src/seo/bodyLandingPage');
        const card = (await loader.ssrLoadModule(
          '/src/seo/socialCard.ts'
        )) as typeof import('./src/seo/socialCard');
        const eclipseSeo = (await loader.ssrLoadModule(
          '/src/seo/eclipseLandingPage.ts'
        )) as typeof import('./src/seo/eclipseLandingPage');

        // Les langues autres que l'anglais, lues dans le propriétaire unique de la liste.
        const OTHER_LOCALES = DERIVED_TEXT_LOCALES;
        const DOC_LOCALE_COUNT = DERIVED_TEXT_LOCALES.length + 1;

        const dist = resolve(__dirname, 'dist');
        // `closeBundle` tourne AUSSI quand le bundle a échoué, et `dist/index.html` n'existe
        // alors pas. Lancer une ENOENT ici REMPLACE l'erreur d'origine par la nôtre : c'est
        // arrivé au lot 20, et le vrai message (celui qui disait quoi corriger) était perdu. On
        // rend donc la main en le disant, et l'erreur de rollup remonte intacte.
        const baseHtmlPath = resolve(dist, 'index.html');
        if (!existsSync(baseHtmlPath)) {
          console.warn(
            `  pages de corps non générées : ${baseHtmlPath} absent, donc le bundle n'a pas ` +
              `été émis. L'erreur qui suit (ou précède) est la vraie cause.`
          );
          return;
        }
        const baseHtml = await readFile(baseHtmlPath, 'utf-8');
        /**
         * LES MISSIONS (2026-10-04) : le catalogue écrit par `pnpm missions:generate`, lu UNE
         * fois. Il nourrit les pages `/missions/`, et les liens que les pages de corps et de
         * sondes portent vers elles : un lien ne peut donc pas viser une page absente.
         */
        const missionSeo = (await loader.ssrLoadModule(
          '/src/seo/missionPages.ts'
        )) as typeof import('./src/seo/missionPages');
        const missionCatalogue = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/seo/missionCatalogue.json'),
            'utf-8'
          )
        ) as import('./src/seo/missionPages').MissionCatalogue;
        const missionsByBody = missionSeo.missionsByBody(missionCatalogue);
        /**
         * LES SURVOLS (2026-10-12) : le relevé écrit par `pnpm flybys:generate`, mesuré à la
         * seconde contre Horizons. Lu ici parce que les pages de corps et de sondes portent la
         * liste des leurs, tirée du relevé même qui fait les pages `/flybys/`.
         */
        const flybySeo = (await loader.ssrLoadModule(
          '/src/seo/flybyPages.ts'
        )) as typeof import('./src/seo/flybyPages');
        const flybyRecord = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/seo/flybyEvents.json'),
            'utf-8'
          )
        ) as import('./src/seo/flybyPages').FlybyRecord;
        const flybyNavigable = (await loader.ssrLoadModule(
          '/src/config/navigable.ts'
        )) as typeof import('./src/config/navigable');
        /**
         * LES MISES EN ORBITE (lot 49) : le relevé écrit par `pnpm orbits:generate`. Les pages de
         * corps et de sondes listent leurs survols PUIS leurs mises en orbite, dans un même
         * fragment (`events`), tiré des deux relevés qui font les pages.
         */
        const orbitSeo = (await loader.ssrLoadModule(
          '/src/seo/orbitInsertionPages.ts'
        )) as typeof import('./src/seo/orbitInsertionPages');
        const orbitRecord = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/seo/orbitInsertions.json'),
            'utf-8'
          )
        ) as import('./src/seo/orbitInsertionPages').OrbitInsertionRecord;
        /** LES PÉRIHÉLIES (lot 69) : le relevé écrit par `pnpm perihelia:generate`, listé après les mises en orbite. */
        const perihelionSeo = (await loader.ssrLoadModule(
          '/src/seo/perihelionPages.ts'
        )) as typeof import('./src/seo/perihelionPages');
        const perihelionRecord = JSON.parse(
          await readFile(resolve(__dirname, 'src/seo/perihelia.json'), 'utf-8')
        ) as import('./src/seo/perihelionPages').PerihelionRecord;
        /** LES PÉRIJOVES DE JUNO : le relevé écrit par `pnpm perijoves:generate`, listé après les périhélies. */
        const perijoveSeo = (await loader.ssrLoadModule(
          '/src/seo/perijovePages.ts'
        )) as typeof import('./src/seo/perijovePages');
        const perijoveRecord = JSON.parse(
          await readFile(resolve(__dirname, 'src/seo/perijoves.json'), 'utf-8')
        ) as import('./src/seo/perijovePages').PerijoveRecord;
        /** LES CONTACTS (lot 49, pas 3) : le relevé écrit par `pnpm contacts:generate`, listé après. */
        const contactSeo = (await loader.ssrLoadModule(
          '/src/seo/surfaceContactPages.ts'
        )) as typeof import('./src/seo/surfaceContactPages');
        const contactRecord = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/seo/surfaceContacts.json'),
            'utf-8'
          )
        ) as import('./src/seo/surfaceContactPages').SurfaceContactRecord;
        const eventLists = (locale: import('./src/i18n/locales').Locale) => {
          const inputs = {
            config: catalogue.CELESTIAL_CONFIG,
            navigable: flybyNavigable.NAVIGABLE_TARGETS,
            origin: SITE_ORIGIN,
          };
          const lists = flybySeo.flybyListsByObject(
            { ...inputs, record: flybyRecord },
            locale
          );
          for (const [id, html] of orbitSeo.orbitInsertionListsByObject(
            { ...inputs, record: orbitRecord },
            locale
          ))
            lists.set(id, (lists.get(id) ?? '') + html);
          for (const [id, html] of perihelionSeo.perihelionListsByObject(
            { ...inputs, record: perihelionRecord },
            locale
          ))
            lists.set(id, (lists.get(id) ?? '') + html);
          for (const [id, html] of perijoveSeo.perijoveListsByObject(
            { ...inputs, record: perijoveRecord },
            locale
          ))
            lists.set(id, (lists.get(id) ?? '') + html);
          for (const [id, html] of contactSeo.surfaceContactListsByObject(
            { ...inputs, record: contactRecord },
            locale
          ))
            lists.set(id, (lists.get(id) ?? '') + html);
          return lists;
        };
        const pages = seo.bodyLandingPages(
          catalogue.CELESTIAL_CONFIG,
          SITE_ORIGIN,
          'en',
          missionsByBody,
          eventLists('en')
        );
        // Un catalogue vide, un chargeur qui rend un module vide, un renommage de champ : le
        // build produirait alors zéro page et un sitemap réduit à deux URL, SANS rien signaler
        // — et le déploiement effacerait les pages existantes. Le seuil est délibérément bas :
        // il attrape la panne, pas la suppression volontaire d'un corps.
        if (pages.length < 20)
          throw new Error(
            `génération des pages de corps : ${pages.length} page(s) seulement, catalogue non chargé ?`
          );
        /**
         * UNE PAGE PAR CORPS ET PAR LANGUE (lot 20, phase 20D).
         *
         * L'anglais garde la racine (`/jupiter/`), ses URL étant indexées depuis le 2026-09-10 ;
         * les trois autres langues vivent sous leur segment (`/es/jupiter/`). La VIGNETTE, elle,
         * reste unique par corps : `socialCard.ts` peint la texture, sans un mot de texte, donc
         * les quatre langues partagent la même image et le relevé d'empreinte garde ses 57.
         */
        const localisedBodyPages = OTHER_LOCALES.flatMap((locale) =>
          seo.bodyLandingPages(
            catalogue.CELESTIAL_CONFIG,
            SITE_ORIGIN,
            locale,
            missionsByBody,
            eventLists(locale)
          )
        );
        for (const page of [...pages, ...localisedBodyPages]) {
          const dir = resolve(dist, page.slug);
          await mkdir(dir, { recursive: true });
          await writeFile(
            resolve(dir, 'index.html'),
            seo.renderBodyPage(baseHtml, page),
            'utf-8'
          );
        }
        // Chaque langue produit le même nombre de pages : une langue qui en produirait moins
        // signifierait un corps sans page dans cette langue, et le sitemap l'annoncerait quand
        // même. Mieux vaut casser le build.
        if (localisedBodyPages.length !== pages.length * OTHER_LOCALES.length)
          throw new Error(
            `pages de corps traduites : ${localisedBodyPages.length} au lieu de ${pages.length * OTHER_LOCALES.length}`
          );
        // Vignettes de partage, une par corps — voir `src/seo/socialCard.ts` pour le POURQUOI.
        // Elles DÉRIVENT des textures déjà versionnées, donc rien de nouveau n'est committé ;
        // elles sont reconstruites à l'identique à chaque build (rendu déterministe, sans GPU).
        const socialDir = resolve(dist, 'social');
        await mkdir(socialDir, { recursive: true });
        const domain = new URL(SITE_ORIGIN).host;
        /** Décode une image en pixels bruts pour `socialCard.ts`. */
        const loadRaw = async (
          path: string,
          width?: number,
          height?: number,
          halfTurn = false
        ): Promise<import('./src/seo/socialCard').RawImage> => {
          let pipeline = sharp(resolve(__dirname, path));
          if (width && height)
            pipeline = pipeline.resize(width, height, {
              fit: 'fill',
            });
          if (halfTurn) pipeline = pipeline.rotate(180);
          const { data, info } = await pipeline
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          return {
            data,
            width: info.width,
            height: info.height,
            channels: info.channels,
          };
        };

        /**
         * Lit positions et indices du premier maillage d'un glTF binaire.
         *
         * Écrit à la main plutôt que via `GLTFLoader` : ce dernier veut un contexte navigateur
         * pour ses textures et ses matériaux, dont la vignette n'a que faire — elle ne lit que
         * la géométrie. Le conteneur GLB est un en-tête de 12 octets suivi de segments
         * longueur/type, c'est-à-dire moins de code que la mise en place du chargeur.
         */
        const loadShapeMesh = async (
          path: string
        ): Promise<import('./src/seo/socialCard').ShapeMesh> => {
          const bytes = await readFile(resolve(__dirname, path));
          const view = new DataView(
            bytes.buffer,
            bytes.byteOffset,
            bytes.byteLength
          );
          if (view.getUint32(0, true) !== 0x46546c67)
            throw new Error(`${path} : ce n'est pas un glTF binaire`);
          let offset = 12;
          let json: Record<string, never[]> | null = null;
          let bin: Uint8Array | null = null;
          while (offset + 8 <= bytes.byteLength) {
            const length = view.getUint32(offset, true);
            const type = view.getUint32(offset + 4, true);
            const start = offset + 8;
            if (type === 0x4e4f534a)
              json = JSON.parse(
                new TextDecoder().decode(bytes.subarray(start, start + length))
              ) as Record<string, never[]>;
            else if (type === 0x004e4942)
              bin = bytes.subarray(start, start + length);
            offset = start + length + ((4 - (length % 4)) % 4);
          }
          if (!json || !bin)
            throw new Error(`${path} : segments GLB manquants`);
          const gltf = json as unknown as {
            meshes: {
              primitives: {
                attributes: { POSITION: number; TEXCOORD_0?: number };
                indices: number;
              }[];
            }[];
            accessors: {
              bufferView: number;
              componentType: number;
              count: number;
              byteOffset?: number;
            }[];
            bufferViews: { byteOffset?: number; byteLength: number }[];
            materials?: {
              pbrMetallicRoughness?: { baseColorFactor?: number[] };
            }[];
          };
          const primitive = gltf.meshes?.[0]?.primitives?.[0];
          if (!primitive) throw new Error(`${path} : aucun maillage`);

          const factor =
            gltf.materials?.[0]?.pbrMetallicRoughness?.baseColorFactor;
          const read = (
            accessorIndex: number,
            width = 3
          ): ArrayLike<number> => {
            const accessor = gltf.accessors[accessorIndex]!;
            const bufferView = gltf.bufferViews[accessor.bufferView]!;
            const start =
              (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
            const at = bin!.byteOffset + start;
            // 5126 float32, 5125 uint32, 5123 uint16 — les seuls types qu'un modèle de forme
            // décimé par `scripts/decimate-shape-model.mjs` peut porter.
            if (accessor.componentType === 5126)
              return new Float32Array(bin!.buffer, at, accessor.count * width);
            if (accessor.componentType === 5125)
              return new Uint32Array(bin!.buffer, at, accessor.count);
            if (accessor.componentType === 5123)
              return new Uint16Array(bin!.buffer, at, accessor.count);
            throw new Error(
              `${path} : type de composant ${accessor.componentType} non géré`
            );
          };

          return {
            positions: Float32Array.from(
              read(primitive.attributes.POSITION) as ArrayLike<number>
            ),
            indices: Uint32Array.from(
              read(primitive.indices) as ArrayLike<number>
            ),
            // La couleur que l'application affiche sur ce modèle quand il n'a pas de texture.
            ...(factor
              ? { baseColor: [factor[0]!, factor[1]!, factor[2]!] }
              : {}),
            // Un ATLAS (67P) : la texture se lit à ces coordonnées, pas par direction.
            ...(primitive.attributes.TEXCOORD_0 !== undefined
              ? {
                  uv: Float32Array.from(
                    read(
                      primitive.attributes.TEXCOORD_0,
                      2
                    ) as ArrayLike<number>
                  ),
                }
              : {}),
          };
        };

        const withBakedGain = (
          mesh: import('./src/seo/socialCard').ShapeMesh,
          gain: number
        ): import('./src/seo/socialCard').ShapeMesh =>
          mesh.baseColor
            ? {
                ...mesh,
                baseColor: [
                  mesh.baseColor[0] * gain,
                  mesh.baseColor[1] * gain,
                  mesh.baseColor[2] * gain,
                ],
              }
            : mesh;

        for (const page of pages) {
          const visual = page.visual;
          // Le gain de luminosité de la scène (`config/displayAlbedo.ts`), sur la texture comme
          // sur la couleur cuite : la vignette montre ce que montre l'application.
          const texture = visual.surface
            ? card.withDisplayGain(
                await loadRaw(
                  visual.surface,
                  CARD_TEXTURE_WIDTH,
                  CARD_TEXTURE_HEIGHT,
                  visual.surfaceHalfTurn
                ),
                visual.displayGain
              )
            : null;
          const ring = visual.ring ? card.cardRing(visual.ring) : null;

          // Un corps à anneaux est rendu au DOUBLE puis réduit : l'ellipse de l'anneau et sa
          // découpe sur le globe sont des bords géométriques francs, très visiblement crénelés
          // sinon. Le globe seul, lui, n'a qu'un bord circulaire, déjà lissé par `coverage` —
          // d'où le rendu direct, qui garde les cinquante autres vignettes au bit près.
          //
          // Un corps porteur d'un MODÈLE DE FORME est rendu par sa géométrie, pas par une
          // sphère : sans mosaïque publiée, sa vignette sphérique n'était qu'une bille de sa
          // teinte de repli. Suréchantillonné comme l'anneau, et pour la même raison — une
          // silhouette de maillage est un bord géométrique franc, crénelé sinon.
          const span = ring ? card.RINGED_SPAN : card.SPHERE_SIZE;
          const superSample = ring || visual.model ? 2 : 1;
          const sphere = visual.model
            ? card.renderShape(
                withBakedGain(
                  await loadShapeMesh(visual.model),
                  visual.displayGain
                ),
                visual.fallback,
                span * superSample,
                // Un corps qui a une texture la garde sur sa forme, comme dans l'application.
                texture
              )
            : card.renderSphere(
                texture,
                visual.fallback,
                span * superSample,
                visual.emissive,
                ring,
                visual.figure
              );
          const target = resolve(socialDir, `${page.slug}.jpg`);
          let body = sharp(
            Buffer.from(sphere.buffer, sphere.byteOffset, sphere.byteLength),
            {
              raw: {
                width: span * superSample,
                height: span * superSample,
                channels: 4,
              },
            }
          );
          if (superSample > 1) body = body.resize(span, span);
          const bodyPng = await body.png().toBuffer();
          await sharp(Buffer.from(card.cardBackgroundSvg(page.visual.emissive)))
            .composite([
              {
                input: bodyPng,
                left: Math.round(card.SPHERE_CENTER_X - span / 2),
                top: Math.round((card.CARD_HEIGHT - span) / 2),
              },
              {
                input: Buffer.from(
                  card.cardTextSvg(
                    page.displayName,
                    page.facts.map((fact) => `${fact.label}: ${fact.value}`),
                    domain
                  )
                ),
              },
            ])
            // 4:2:0 (le défaut) délave les aplats colorés du texte sur fond sombre — un
            // liseré terne autour de chaque lettre, très visible à cette taille.
            .jpeg({ quality: 85, chromaSubsampling: '4:4:4' })
            .toFile(target);
          // Une vignette absente ou vide ne se voit NULLE PART : la page se déploie, la balise
          // pointe vers un 404, et l'aperçu de partage tombe silencieusement sur rien. Le seul
          // endroit où ça peut encore échouer bruyamment, c'est ici.
          const written = await stat(target).catch(() => null);
          if (!written || written.size === 0)
            throw new Error(`vignette de partage manquante : ${page.slug}.jpg`);
        }

        /**
         * LES QUATORZE OBJETS D'INSTRUMENT (2026-10-03) : sondes et interstellaires, chacun sa
         * page dans les quatre langues et sa vignette. Voir `src/seo/instrumentLandingPage.ts` pour
         * le pourquoi. Le générateur est PUR : l'archive du PDS et la couverture des éphémérides
         * sont lues ici et lui sont passées.
         */
        const navigable = (await loader.ssrLoadModule(
          '/src/config/navigable.ts'
        )) as typeof import('./src/config/navigable');
        const instrumentSeo = (await loader.ssrLoadModule(
          '/src/seo/instrumentLandingPage.ts'
        )) as typeof import('./src/seo/instrumentLandingPage');
        const instrumentIndex = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/config/instrumentIndex.json'),
            'utf-8'
          )
        ) as {
          retrieved: string;
          spacecraft: Record<string, unknown>;
          absent: Record<string, unknown>;
        };
        const archives = new Map<
          string,
          import('./src/seo/instrumentLandingPage').ArchiveInput
        >();
        for (const id of Object.keys(instrumentIndex.spacecraft))
          archives.set(id, {
            status: 'declared',
            archive: JSON.parse(
              await readFile(
                resolve(__dirname, `public/assets/instruments/${id}.json`),
                'utf-8'
              )
            ) as import('./src/core/instruments').SpacecraftArchive,
          });
        // Un engin que le PDS n'archive pas : la liste de son agence, à défaut l'absence dite.
        const craftPayloads = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/config/craftPayloadIndex.json'),
            'utf-8'
          )
        ) as Record<string, import('./src/core/instruments').CraftPayload>;
        const { payloadArchive } = (await loader.ssrLoadModule(
          '/src/core/instruments.ts'
        )) as typeof import('./src/core/instruments');
        for (const id of Object.keys(instrumentIndex.absent)) {
          const payload = craftPayloads[id];
          archives.set(
            id,
            payload
              ? { status: 'declared', archive: payloadArchive(payload) }
              : { status: 'absent' }
          );
        }
        // Couverture du fichier Horizons de chaque sonde : début et pas du MANIFESTE, jamais
        // recopiés. Jour julien (TDB) → jour civil ; la précision voulue est le jour.
        const ephemerisManifest = JSON.parse(
          await readFile(
            resolve(__dirname, 'public/assets/ephemerides/manifest.json'),
            'utf-8'
          )
        ) as {
          bodies: Record<
            string,
            { startJdTdb: number; stepDays: number; sampleCount: number }
          >;
        };
        const jdDay = (jd: number): string =>
          new Date((jd - 2440587.5) * 86_400_000).toISOString().slice(0, 10);
        const coverage = new Map<string, { from: string; to: string }>();
        for (const [id, cfg] of navigable.NAVIGABLE_TARGETS) {
          const entry = ephemerisManifest.bodies[id];
          if (cfg.kind !== 'spacecraft' || !entry) continue;
          coverage.set(id, {
            from: jdDay(entry.startJdTdb),
            to: jdDay(
              entry.startJdTdb + entry.stepDays * (entry.sampleCount - 1)
            ),
          });
        }
        const instrumentInputs = {
          archives,
          archiveRetrieved: instrumentIndex.retrieved,
          coverage,
          missionPages: missionSeo.missionSlugsByLid(missionCatalogue),
          events: eventLists,
        };
        const instrumentPages = instrumentSeo.instrumentLandingPages(
          navigable.NAVIGABLE_TARGETS,
          instrumentInputs,
          SITE_ORIGIN
        );
        // Un objet sans page ne se verrait nulle part : le compte doit être EXACTEMENT celui de
        // la table, dans chaque langue.
        if (instrumentPages.length !== navigable.NAVIGABLE_TARGETS.size)
          throw new Error(
            `pages d'objets d'instrument : ${instrumentPages.length} au lieu de ${navigable.NAVIGABLE_TARGETS.size}`
          );
        const localisedInstrumentPages = OTHER_LOCALES.flatMap((locale) =>
          instrumentSeo.instrumentLandingPages(
            navigable.NAVIGABLE_TARGETS,
            instrumentInputs,
            SITE_ORIGIN,
            locale
          )
        );
        for (const page of [...instrumentPages, ...localisedInstrumentPages]) {
          const dir = resolve(dist, page.slug);
          await mkdir(dir, { recursive: true });
          await writeFile(
            resolve(dir, 'index.html'),
            instrumentSeo.renderInstrumentPage(baseHtml, page),
            'utf-8'
          );
        }
        // Vignette : le fond des corps, le POINT du marqueur à la place de la sphère, et le texte.
        for (const page of instrumentPages) {
          const target = resolve(socialDir, `${page.slug}.jpg`);
          await sharp(Buffer.from(card.cardBackgroundSvg(false)))
            .composite([
              { input: Buffer.from(card.cardMarkerSvg(page.color)) },
              {
                input: Buffer.from(
                  card.cardTextSvg(
                    page.displayName,
                    page.facts.map((fact) => `${fact.label}: ${fact.value}`),
                    domain,
                    'Live position and trajectory, in 3D'
                  )
                ),
              },
            ])
            .jpeg({ quality: 85, chromaSubsampling: '4:4:4' })
            .toFile(target);
          const written = await stat(target).catch(() => null);
          if (!written || written.size === 0)
            throw new Error(`vignette de partage manquante : ${page.slug}.jpg`);
        }

        // Une page par éclipse de la fenêtre fixe 2024-2035 — voir `src/seo/eclipseLandingPage.ts`.
        // Même garde que pour les corps : la fenêtre en contient 53, et un calcul qui n'en rend
        // presque aucune est une panne, pas un choix — qui effacerait des pages déjà indexées.
        const eclipsePages = eclipseSeo.eclipseLandingPages(SITE_ORIGIN);
        if (eclipsePages.length < 40)
          throw new Error(
            `génération des pages d'éclipse : ${eclipsePages.length} page(s) seulement`
          );
        const localisedEclipsePages = OTHER_LOCALES.flatMap((locale) =>
          eclipseSeo.eclipseLandingPages(SITE_ORIGIN, locale)
        );
        for (const page of [...eclipsePages, ...localisedEclipsePages]) {
          // La vignette réutilisée doit exister : sinon la balise pointerait vers un 404.
          const cardFile = resolve(socialDir, `${page.focusBody}.jpg`);
          if (!(await stat(cardFile).catch(() => null)))
            throw new Error(
              `vignette absente pour l'éclipse ${page.slug} : ${page.focusBody}.jpg`
            );
          // Le chemin vient du module, pas d'une concaténation locale : c'est lui qui sait où
          // vit la langue (`/eclipse/…` ou `/es/eclipse/…`).
          const dir = resolve(
            dist,
            ...eclipseSeo
              .eclipsePagePath(page.event, page.locale)
              .replace(/^\/|\/$/g, '')
              .split('/')
          );
          await mkdir(dir, { recursive: true });
          await writeFile(
            resolve(dir, 'index.html'),
            eclipseSeo.renderEclipsePage(baseHtml, page),
            'utf-8'
          );
        }

        // Pages documentaires `/methodology` et `/sources`, FR et EN — voir
        // `src/seo/documentPage.ts`. Chaque fichier lu ici est la source qui fait foi ; les
        // modules purs refusent un résumé de validation partiel et une texture sans provenance.
        const docSeo = (await loader.ssrLoadModule(
          '/src/seo/documentPage.ts'
        )) as typeof import('./src/seo/documentPage');
        const methodologySeo = (await loader.ssrLoadModule(
          '/src/seo/methodologyPage.ts'
        )) as typeof import('./src/seo/methodologyPage');
        const sourcesSeo = (await loader.ssrLoadModule(
          '/src/seo/sourcesPage.ts'
        )) as typeof import('./src/seo/sourcesPage');
        // Provenance des textures : le registre `src/registry/products/` (lot 7, phase 2), qui
        // a absorbé l'ancien `scripts/texture-sources.json`. Chargé comme le reste, jamais
        // recopié.
        const productRegistry = (await loader.ssrLoadModule(
          '/src/registry/products/index.ts'
        )) as typeof import('./src/registry/products/index');
        const readJson = async <T>(path: string): Promise<T> =>
          JSON.parse(await readFile(resolve(__dirname, path), 'utf-8')) as T;
        const manifest = await readJson<
          import('./src/seo/methodologyPage').EphemerisManifest
        >('public/assets/ephemerides/manifest.json');
        const validationSummary = await readJson<
          import('./src/seo/methodologyPage').ValidationSummary
        >('src/config/horizons-validation-summary.json');
        const factSnapshot = await readJson<{
          retrieved: Record<string, string[]>;
        }>('src/config/factSources.snapshot.json');
        // Le relevé des faits ne porte plus UNE date mais, par section, les jours où ses réponses
        // ont été lues (lot 25). Ce qui date cette page est donc la plus récente de toutes, et non
        // la dernière exécution du relevé : c'est précisément la différence que ce lot corrige,
        // et `/sources` était l'endroit où l'ancienne date se PUBLIAIT.
        const factSnapshotRead = Object.values(factSnapshot.retrieved)
          .flat()
          .sort()
          .at(-1)!;
        // Date DÉTERMINISTE des données publiées. Utiliser la date du build rendrait
        // /sources différent chaque jour sans qu'aucune donnée n'ait changé, et ferait
        // échouer le fingerprint généré par construction.
        const sourcesUpdated = [
          manifest.generatedAt.slice(0, 10),
          validationSummary.generatedAt.slice(0, 10),
          factSnapshotRead,
        ]
          .sort()
          .at(-1)!;
        const packageJson = await readJson<{
          dependencies: Record<string, string>;
        }>('package.json');
        // Version et licence INSTALLÉES, pas la plage demandée dans package.json.
        const dependencies = await Promise.all(
          Object.keys(packageJson.dependencies).map(async (name) => {
            const installed = await readJson<{
              version: string;
              license?: string;
              homepage?: string;
            }>(`node_modules/${name}/package.json`);
            return {
              name,
              version: installed.version,
              license: installed.license ?? 'see package',
              homepage: installed.homepage?.startsWith('https://')
                ? installed.homepage
                : null,
            };
          })
        );
        // Instantané des petits corps livré : la page en cite la DATE et le nombre d'orbites,
        // lus dans le fichier lui-même. Il n'est plus tiré à l'exécution (cf. `core/sbdb.ts`).
        const sbdb = (await loader.ssrLoadModule(
          '/src/core/sbdb.ts'
        )) as typeof import('./src/core/sbdb');
        const smallBodyDatasetFile = await readJson<unknown>(
          'public/assets/small-bodies/dataset.json'
        );
        // Le nombre publié est celui que l'APPLICATION obtient, pas le nombre de lignes du
        // fichier : `parseSbdbRows` écarte les orbites non elliptiques et les lignes
        // incomplètes. Deux comptes pour une même chose, c'est une page qui contredit le
        // panneau — 8000 d'un côté, 6965 de l'autre.
        // Catalogue d'étoiles livré : la page cite le compte et la licence DU FICHIER.
        const skyCatalogue = await (async () => {
          const file = await readJson<{
            count: number;
            stars: unknown[];
            source: {
              name: string;
              url: string;
              license: string;
              licenseUrl: string;
              retrieved: string;
              magnitudeLimit: number;
            };
          }>('public/assets/sky/stars.json');
          if (file.stars.length !== file.count || file.count === 0)
            throw new Error("catalogue d'étoiles vide ou au compte faux");
          return {
            count: file.count,
            magnitudeLimit: file.source.magnitudeLimit,
            retrieved: file.source.retrieved,
            name: file.source.name,
            url: file.source.url,
            license: file.source.license,
            licenseUrl: file.source.licenseUrl,
          };
        })();
        // Figures des constellations livrées : la page cite le compte et la licence DU FICHIER.
        const constellationsCatalogue = await (async () => {
          const file = await readJson<{
            count: number;
            constellations: unknown[];
            source: {
              name: string;
              url: string;
              linesCommit: string;
              license: string;
              licenseUrl: string;
              maxSeparationDeg: number;
            };
          }>('public/assets/sky/constellations.json');
          if (file.constellations.length !== file.count || file.count === 0)
            throw new Error(
              'figures des constellations vides ou au compte faux'
            );
          return { count: file.count, ...file.source };
        })();
        // Ciel profond livré : la page cite le compte, le commit et la licence DU FICHIER.
        const deepskyCatalogue = await (async () => {
          const file = await readJson<{
            count: number;
            objects: (number | string | null)[][];
            source: {
              name: string;
              url: string;
              commit: string;
              license: string;
              licenseUrl: string;
              retrieved: string;
              vLimit: number;
            };
          }>('public/assets/sky/deepsky.json');
          if (file.objects.length !== file.count || file.count === 0)
            throw new Error('ciel profond vide ou au compte faux');
          return {
            count: file.count,
            messier: file.objects.filter((o) => o[1] !== null).length,
            ...file.source,
          };
        })();
        // Systèmes d'exoplanètes livrés : la page cite les comptes et la date DU FICHIER.
        const exoplanetsCatalogue = await (async () => {
          const file = await readJson<{
            count: number;
            systems: unknown[];
            source: {
              name: string;
              url: string;
              acknowledgementUrl: string;
              retrieved: string;
              planets: number;
            };
          }>('public/assets/sky/exoplanets.json');
          if (file.systems.length !== file.count || file.count === 0)
            throw new Error("systèmes d'exoplanètes vides ou au compte faux");
          return {
            count: file.count,
            planets: file.source.planets,
            retrieved: file.source.retrieved,
            name: file.source.name,
            url: file.source.url,
            acknowledgementUrl: file.source.acknowledgementUrl,
            // L'instantané DÉTAILLÉ de l'exploration d'un système (GAL-UNIVERSE-006), lu dans son premier paquet.
            systems: await (async () => {
              const detail = await readJson<{
                source: { retrieved: string; planets: number; systems: number };
              }>('public/assets/sky/systems/00.json');
              return {
                retrieved: detail.source.retrieved,
                planets: detail.source.planets,
                count: detail.source.systems,
              };
            })(),
          };
        })();
        const smallBodySnapshot = (() => {
          const dataset = sbdb.parseSmallBodyDataset(
            smallBodyDatasetFile as Parameters<
              typeof sbdb.parseSmallBodyDataset
            >[0]
          );
          if (!dataset.retrieved || dataset.bodies.length === 0)
            throw new Error('instantané des petits corps vide ou sans date');
          return { retrieved: dataset.retrieved, count: dataset.bodies.length };
        })();
        // Jeux de hauteurs livrés : la fiche du registre donne l'identité et les droits, le
        // manifeste écrit par `pnpm surface:tiles` donne les MESURES (niveaux cuits, aires
        // nommées, nombre de tuiles, poids). La page n'en recopie aucune.
        const heightfields = await Promise.all(
          productRegistry.HEIGHTFIELD_PRODUCTS.map(async (product) =>
            sourcesSeo.heightfieldProvenance(
              product,
              await readJson<HeightManifestSummary>(
                `public/${product.manifest}`
              )
            )
          )
        );
        // Calottes polaires livrées : la fiche dit l'image et les droits, le manifeste de `pnpm polar:heights` les MESURES.
        const polarSeo = (await loader.ssrLoadModule(
          '/src/seo/polarSection.ts'
        )) as typeof import('./src/seo/polarSection');
        const polarCaps = await Promise.all(
          productRegistry.POLAR_CAP_PRODUCTS.map(async (product) =>
            polarSeo.polarCapProvenance(
              product,
              await readJson<PolarManifestSummary>(
                `public/${product.relief.manifest}`
              )
            )
          )
        );
        // Jeux de bâtiments livrés : l'index dit lesquels, chaque manifeste donne les MESURES.
        const buildings = await Promise.all(
          (
            await readJson<{ sets: { manifest: string }[] }>(
              'public/assets/buildings/index.json'
            )
          ).sets.map(async (set) =>
            sourcesSeo.buildingSetProvenance(
              await readJson<BuildingManifestSummary>(`public/${set.manifest}`)
            )
          )
        );
        // Hôtes que la CSP de production autorise : la page /sources doit décrire exactement
        // ceux-là (voir `LIVE_DATA_SERVICES`).
        const connectHosts = sourcesSeo.connectHostsFromFirebase(
          await readJson('firebase.json')
        );
        const citationFile = await readFile(
          resolve(__dirname, 'CITATION.cff'),
          'utf-8'
        );
        const citationSeo = (await loader.ssrLoadModule(
          '/src/seo/citation.ts'
        )) as typeof import('./src/seo/citation');
        // Une seule lecture, un seul propriétaire : le module refuse bruyamment un fichier
        // incomplet plutôt que de publier une page « comment citer » sans DOI.
        const citation = citationSeo.parseCitation(citationFile);
        const repository = citation.repository;
        const docPages = [
          ...methodologySeo.methodologyPages({
            citation,
            summary: validationSummary,
            manifest,
            config: catalogue.CELESTIAL_CONFIG,
            origin: SITE_ORIGIN,
            polarCaps,
          }),
          ...sourcesSeo.sourcesPages({
            citation,
            config: catalogue.CELESTIAL_CONFIG,
            textures: productRegistry.shippedTextures(),
            manifest,
            dependencies,
            notices: await readFile(
              resolve(__dirname, 'THIRD_PARTY_NOTICES.md'),
              'utf-8'
            ),
            repositoryBlobUrl: `${repository}/blob/main`,
            connectHosts,
            updated: sourcesUpdated,
            origin: SITE_ORIGIN,
            smallBodies: smallBodySnapshot,
            sky: skyCatalogue,
            constellations: constellationsCatalogue,
            deepsky: deepskyCatalogue,
            exoplanets: exoplanetsCatalogue,
            heightfields,
            polarCaps,
            buildings,
          }),
        ];
        /**
         * LES PAGES DES MISSIONS : l'index et une page par mission, dans chaque langue. Les sondes
         * de Galaxy qui figurent dans une mission se lisent dans LEUR archive du PDS (lot 42),
         * jamais dans une table écrite ici.
         */
        const spacecraftByMission = new Map<string, string[]>();
        for (const [id, input] of archives) {
          if (input.status !== 'declared') continue;
          for (const investigation of input.archive.investigations) {
            const list = spacecraftByMission.get(investigation.lid) ?? [];
            list.push(id);
            spacecraftByMission.set(investigation.lid, list);
          }
        }
        const missionDocPages = [undefined, ...OTHER_LOCALES].flatMap(
          (locale) =>
            missionSeo.missionPages(
              {
                catalogue: missionCatalogue,
                config: catalogue.CELESTIAL_CONFIG,
                navigable: navigable.NAVIGABLE_TARGETS,
                spacecraftByMission,
                origin: SITE_ORIGIN,
              },
              locale ?? 'en'
            )
        );
        // L'index plus une page par mission, dans chaque langue : rien de moins.
        if (
          missionDocPages.length !==
          (missionCatalogue.missions.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des missions : ${missionDocPages.length} au lieu de ${(missionCatalogue.missions.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...missionDocPages);
        // Les survols : l'index plus une page par survol, dans chaque langue (relevé lu plus haut).
        const flybyDocPages = [undefined, ...OTHER_LOCALES].flatMap((locale) =>
          flybySeo.flybyPages(
            {
              record: flybyRecord,
              config: catalogue.CELESTIAL_CONFIG,
              navigable: navigable.NAVIGABLE_TARGETS,
              origin: SITE_ORIGIN,
            },
            locale ?? 'en'
          )
        );
        if (
          flybyDocPages.length !==
          (flybyRecord.events.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des survols : ${flybyDocPages.length} au lieu de ${(flybyRecord.events.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...flybyDocPages);
        // Les mises en orbite : l'index plus une page par mise en orbite, dans chaque langue.
        const orbitDocPages = [undefined, ...OTHER_LOCALES].flatMap((locale) =>
          orbitSeo.orbitInsertionPages(
            {
              record: orbitRecord,
              config: catalogue.CELESTIAL_CONFIG,
              navigable: navigable.NAVIGABLE_TARGETS,
              origin: SITE_ORIGIN,
            },
            locale ?? 'en'
          )
        );
        if (
          orbitDocPages.length !==
          (orbitRecord.insertions.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des mises en orbite : ${orbitDocPages.length} au lieu de ${(orbitRecord.insertions.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...orbitDocPages);
        // Les périhélies : l'index plus une page par périhélie, dans chaque langue.
        const perihelionDocPages = [undefined, ...OTHER_LOCALES].flatMap(
          (locale) =>
            perihelionSeo.perihelionPages(
              {
                record: perihelionRecord,
                config: catalogue.CELESTIAL_CONFIG,
                navigable: navigable.NAVIGABLE_TARGETS,
                origin: SITE_ORIGIN,
              },
              locale ?? 'en'
            )
        );
        if (
          perihelionDocPages.length !==
          (perihelionRecord.perihelia.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des périhélies : ${perihelionDocPages.length} au lieu de ${(perihelionRecord.perihelia.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...perihelionDocPages);
        // Les périjoves de Juno : l'index plus une page par périjove, dans chaque langue.
        const perijoveDocPages = [undefined, ...OTHER_LOCALES].flatMap(
          (locale) =>
            perijoveSeo.perijovePages(
              {
                record: perijoveRecord,
                config: catalogue.CELESTIAL_CONFIG,
                navigable: navigable.NAVIGABLE_TARGETS,
                origin: SITE_ORIGIN,
              },
              locale ?? 'en'
            )
        );
        if (
          perijoveDocPages.length !==
          (perijoveRecord.perijoves.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des périjoves : ${perijoveDocPages.length} au lieu de ${(perijoveRecord.perijoves.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...perijoveDocPages);
        // Les contacts : l'index plus une page par contact, dans chaque langue.
        const contactDocPages = [undefined, ...OTHER_LOCALES].flatMap(
          (locale) =>
            contactSeo.surfaceContactPages(
              {
                record: contactRecord,
                config: catalogue.CELESTIAL_CONFIG,
                navigable: navigable.NAVIGABLE_TARGETS,
                origin: SITE_ORIGIN,
              },
              locale ?? 'en'
            )
        );
        if (
          contactDocPages.length !==
          (contactRecord.contacts.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des contacts : ${contactDocPages.length} au lieu de ${(contactRecord.contacts.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...contactDocPages);
        /**
         * LES GRANDS LIEUX NOMMÉS (lot 55) : l'index plus une page par grande formation, dans chaque
         * langue. Le gazetteer, les termes de l'UAI et les observations de l'ODE sont lus ici, sur
         * disque ; le module (`src/seo/placePages.ts`) reste pur.
         */
        const placeSeo = (await loader.ssrLoadModule(
          '/src/seo/placePages.ts'
        )) as typeof import('./src/seo/placePages');
        const gazetteerDir = resolve(__dirname, 'public/assets/gazetteer');
        const gazetteer = new Map<
          string,
          import('./src/core/gazetteer').NamedFeature[]
        >();
        for (const file of await readdir(gazetteerDir))
          if (file.endsWith('.json'))
            gazetteer.set(
              file.slice(0, -5),
              JSON.parse(await readFile(resolve(gazetteerDir, file), 'utf-8'))
            );
        const gazetteerIndex = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/config/gazetteerIndex.json'),
            'utf-8'
          )
        ) as {
          provider: {
            publisher: string;
            title: string;
            url: string;
            accessed: string;
          };
        };
        const placeIndex = JSON.parse(
          await readFile(
            resolve(__dirname, 'src/config/placeObservationIndex.json'),
            'utf-8'
          )
        ) as {
          provider: { url: string };
          frozenAt: string;
          bodies: Record<string, { shards: number }>;
        };
        // Les noms de l'ODE arrivent avec leurs entités HTML (« Chang&apos;e ») : décodées ICI,
        // sans quoi la page les échapperait une seconde fois.
        const shardCache = new Map<string, unknown>();
        const readShard = (body: string, k: number) => {
          const key = `${body}/${k}`;
          if (!shardCache.has(key))
            shardCache.set(
              key,
              JSON.parse(
                readFileSync(
                  resolve(
                    __dirname,
                    `public/assets/place-observations/${body}/${k}.json`
                  ),
                  'utf-8'
                )
              )
            );
          return shardCache.get(key) as {
            instruments: { mission: string; instrument: string }[];
            observed: Record<
              string,
              [number, number, string, string, string][]
            >;
          };
        };
        const placeInputs = {
          config: catalogue.CELESTIAL_CONFIG,
          gazetteer,
          gazetteerProvider: gazetteerIndex.provider,
          terms: JSON.parse(
            await readFile(
              resolve(__dirname, 'src/seo/descriptorTerms.json'),
              'utf-8'
            )
          ),
          observations: (body: string, iauId: number) => {
            const cover = placeIndex.bodies[body];
            if (!cover) return null;
            const shard = readShard(body, iauId % cover.shards);
            return (shard.observed[String(iauId)] ?? []).map(
              ([inst, count, first, last, label]) => ({
                mission: placeSeo.decodeEntities(
                  shard.instruments[inst]!.mission
                ),
                instrument: placeSeo.decodeEntities(
                  shard.instruments[inst]!.instrument
                ),
                count,
                first,
                last,
                label,
              })
            );
          },
          observationProvider: {
            url: placeIndex.provider.url,
            frozenAt: placeIndex.frozenAt,
          },
          missionsByBody: missionSeo.missionsByBody(missionCatalogue),
          origin: SITE_ORIGIN,
        };
        const greatPlaceCount = placeSeo.allGreatPlaces(placeInputs).length;
        const placeDocPages = [undefined, ...OTHER_LOCALES].flatMap((locale) =>
          placeSeo.placePages(placeInputs, locale ?? 'en')
        );
        if (placeDocPages.length !== (greatPlaceCount + 1) * DOC_LOCALE_COUNT)
          throw new Error(
            `pages des grands lieux : ${placeDocPages.length} au lieu de ${(greatPlaceCount + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...placeDocPages);
        /**
         * LES ACTIVITÉS POUR LA CLASSE (lot 58) : l'index plus une fiche imprimable par activité,
         * dans chaque langue. Chaque nombre d'un corrigé est calculé ici, au build, par le code de
         * la scène (`src/core/activityValues.ts`) ; une valeur qui ne tient pas fait échouer le build.
         */
        const activitySeo = (await loader.ssrLoadModule(
          '/src/seo/activityPages.ts'
        )) as typeof import('./src/seo/activityPages');
        const activityRegistry = (await loader.ssrLoadModule(
          '/src/registry/activities/index.ts'
        )) as typeof import('./src/registry/activities/index');
        const tourScripts = (await loader.ssrLoadModule(
          '/src/config/tourScripts.ts'
        )) as typeof import('./src/config/tourScripts');
        const activityInputs = {
          activities: activityRegistry.loadActivities(
            activityRegistry.ACTIVITY_RECORDS,
            activityRegistry.ACTIVITY_ORDER,
            tourScripts.TOUR_SCRIPTS.map((tour) => tour.id)
          ),
          tours: tourScripts.TOUR_SCRIPTS,
          config: catalogue.CELESTIAL_CONFIG,
          origin: SITE_ORIGIN,
        };
        const activityDocPages = [undefined, ...OTHER_LOCALES].flatMap(
          (locale) => activitySeo.activityPages(activityInputs, locale ?? 'en')
        );
        if (
          activityDocPages.length !==
          (activityInputs.activities.length + 1) * DOC_LOCALE_COUNT
        )
          throw new Error(
            `pages des activités : ${activityDocPages.length} au lieu de ${(activityInputs.activities.length + 1) * DOC_LOCALE_COUNT}`
          );
        docPages.push(...activityDocPages);
        /**
         * LA PORTE « RECHERCHE » (lot 63, pas 3) : une page d'entrée par langue, sans nombre, qui
         * renvoie aux pages générées ci-dessus. Le dépôt vient de `CITATION.cff`, la date de /sources.
         */
        const researchSeo = (await loader.ssrLoadModule(
          '/src/seo/researchPages.ts'
        )) as typeof import('./src/seo/researchPages');
        docPages.push(
          ...[undefined, ...OTHER_LOCALES].map((locale) =>
            researchSeo.researchPage(
              {
                origin: SITE_ORIGIN,
                repository,
                updated: sourcesUpdated,
              },
              locale ?? 'en'
            )
          )
        );
        /**
         * LA PORTE D'ENTRÉE (GAL-PRODUCT-MATURITY-002) : `/explore/`. Les visites et les expériences du
         * laboratoire viennent de leurs registres, lus ici comme l'application les lit.
         */
        const exploreSeo = (await loader.ssrLoadModule(
          '/src/seo/explorePages.ts'
        )) as typeof import('./src/seo/explorePages');
        const labRegistry = (await loader.ssrLoadModule(
          '/src/ui/labExperiments.ts'
        )) as typeof import('./src/ui/labExperiments');
        docPages.push(
          ...[undefined, ...OTHER_LOCALES].map((locale) =>
            exploreSeo.explorePage(
              {
                origin: SITE_ORIGIN,
                updated: sourcesUpdated,
                tours: tourScripts.TOUR_SCRIPTS,
                experiments: labRegistry.EXPERIMENTS,
              },
              locale ?? 'en'
            )
          )
        );
        for (const page of docPages) {
          const dir = resolve(dist, new URL(page.canonical).pathname.slice(1));
          await mkdir(dir, { recursive: true });
          await writeFile(
            resolve(dir, 'index.html'),
            docSeo.renderDocPage(
              page,
              SITE_ORIGIN,
              docSeo.socialImageFromHtml(baseHtml)
            ),
            'utf-8'
          );
        }

        const today = new Date().toISOString().slice(0, 10);
        await writeFile(
          resolve(dist, 'sitemap.xml'),
          seo.renderSitemap(
            [
              ...pages,
              ...localisedBodyPages,
              ...instrumentPages,
              ...localisedInstrumentPages,
              ...eclipsePages,
              ...localisedEclipsePages,
              ...docPages,
            ],
            SITE_ORIGIN,
            today
          ),
          'utf-8'
        );
        /**
         * CHAQUE URL DU SITEMAP DOIT CORRESPONDRE À UN FICHIER ÉCRIT, et réciproquement.
         *
         * Avec 450 adresses dans quatre langues, une page écrite au mauvais chemin ne se verrait
         * pas : le sitemap l'annoncerait, Firebase répondrait par la réécriture SPA, donc un 200
         * avec le mauvais document — le piège que ce dépôt a déjà payé. La vérification est ici
         * plutôt que dans un test, parce qu'un contrôle qu'il faut penser à lancer n'est pas un
         * contrôle.
         */
        const sitemapUrls = [
          ...(await readFile(resolve(dist, 'sitemap.xml'), 'utf-8')).matchAll(
            /<loc>([^<]+)<\/loc>/g
          ),
        ].map((match) => match[1]!.replace(SITE_ORIGIN, ''));
        const orphans: string[] = [];
        for (const url of sitemapUrls) {
          const file =
            url === '/'
              ? 'index.html'
              : url.endsWith('.html')
                ? url.slice(1)
                : `${url.slice(1)}index.html`;
          if (!existsSync(resolve(dist, file))) orphans.push(url);
        }
        if (orphans.length > 0)
          throw new Error(
            `${orphans.length} adresse(s) du sitemap sans fichier : ${orphans.slice(0, 5).join(', ')}`
          );
        if (new Set(sitemapUrls).size !== sitemapUrls.length)
          throw new Error('le sitemap contient une adresse en double');

        loader.config.logger.info(
          `  ${pages.length + localisedBodyPages.length} pages de corps + ` +
            `${instrumentPages.length + localisedInstrumentPages.length} pages d'objets d'instrument + ` +
            `${eclipsePages.length + localisedEclipsePages.length} pages d'éclipse + ` +
            `${docPages.length} pages documentaires (${DOC_LOCALE_COUNT} langues) + vignettes + sitemap générés`
        );
      } finally {
        await loader.close();
      }
    },
  };
}

export default defineConfig({
  json: { stringify: true },
  // L'observateur du serveur de dev ignore les données de travail : `.cache` porte plus de
  // 140 000 fichiers depuis le lot 53 (tuiles GLO-30, cellules), `reports` les relevés.
  server: { watch: { ignored: ['**/.cache/**', '**/reports/**'] } },
  plugins: [
    stripGlslComments(),
    stripThreeIndent(),
    worldsPlugin(__dirname),
    tourPacksPlugin(__dirname),
    stripRegistryNotes(),
    registryDefaultOnly(),
    deriveRegistryText(),
    // Après `deriveRegistryText` : la règle passe sur les textes français déjà séparés des fiches.
    frenchSpacingPlugin(),
    stripProductionHtmlComments(),
    analyticsBeacon(),
    bodyLandingPages(),
    // PWA installable + hors-ligne. Pensé pour l'usage en classe (wifi d'école saturé) :
    // au 2e chargement, l'app boote sans réseau et les corps déjà visités restent
    // consultables. On ne PRÉCACHE que l'app shell (JS/CSS/HTML) — jamais les grosses
    // textures/éphémérides, sinon l'installation téléchargerait des dizaines de Mo. Ces
    // assets sont mis en cache À LA DEMANDE quand l'utilisateur les rencontre.
    VitePWA({
      registerType: 'autoUpdate',
      // Servi comme fichier statique : pas de précache, on n'auto-inclut donc pas index.html.
      // `favicon.ico` et `icon.svg` y sont déjà par `globPatterns`.
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Galaxy: 3D Solar System',
        short_name: 'Galaxy',
        description:
          'Explore the solar system in 3D with real NASA/JPL ephemeris positions. Educational and true-scale exploration modes, time travel, real distances and light-time.',
        lang: 'en-GB',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#02040a',
        theme_color: '#000000',
        categories: ['education', 'science'],
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // App shell précaché : le chunk `three` (~470 Ko) dépasse le défaut de 2 Mio ?
        // Non, mais on relève la borne par sécurité pour ne jamais exclure un chunk.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,svg,woff2}'],
        // Avant Workbox : une page HTML reçue ou gardée à l'adresse d'un fichier vaut une absence. Sans elle, un
        // visiteur passé pendant une publication gardait un site cassé (raison et mesure en tête du fichier).
        importScripts: ['/sw-guard.js'],
        // Les pages d'atterrissage (corps ET éclipses) sont des quasi-copies de `index.html` :
        // les précacher triplait le poids de l'installation pour du contenu que l'app shell
        // couvre déjà. Règles et raisons dans `src/seo/pwaRouting.ts`, testées contre toutes
        // les pages générées — la première version ignorait les pages à deux segments.
        // Les familles de mondes tardifs non plus : trois cents mondes que ce visiteur n'ouvrira pas. Une famille
        // ouverte reste sur l'appareil par la règle des morceaux, plus bas.
        globIgnores: [
          ...LANDING_PAGE_GLOB_IGNORES,
          ...ONLINE_ONLY_GLOB_IGNORES,
          'assets/late-*.js',
          // Les visites une par une : leurs réunions par thème (`tours-*`) les remplacent hors ligne.
          'assets/tour-*.js',
        ],
        // SPA : toute navigation retombe sur index.html (déjà rewrité côté Firebase).
        navigateFallback: '/index.html',
        // …sauf les pages statiques autonomes (confidentialité) : elles doivent être
        // servies telles quelles, pas remplacées par l'app WebGL.
        // Les pages d'atterrissage par corps (`/jupiter`) sont de VRAIS fichiers : sans cette
        // exclusion, un visiteur qui a déjà le service worker recevrait le `/index.html` en
        // cache et donc les balises de tête de l'accueil. L'application ouvrirait quand même le
        // bon corps (le chemin suffit, cf. `bodyFromPathname`), mais le document servi serait le
        // mauvais. Motif : un segment unique sans point — ce qui exclut `/`, `/assets/…` et les
        // fichiers. Contrepartie assumée : hors ligne, une URL d'un seul segment INCONNUE ne
        // retombe plus sur l'app ; en ligne la réécriture Firebase s'en charge comme avant.
        navigateFallbackDenylist: NAVIGATE_FALLBACK_DENYLIST,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // manifest.json n'est PAS un asset immuable : c'est le pointeur mutable vers les
            // .bin d'éphémérides (nommés avec un hash de contenu, eux). Il est régénéré en
            // place (même nom de fichier) quand des données sont corrigées — ça s'est produit
            // deux fois dans cette session (bug de manifest obsolète, puis bug de cible
            // Horizons résolvant vers un astéroïde différent). Si cette règle passait par le
            // CacheFirst générique ci-dessous, un utilisateur PWA ayant mis le manifeste en
            // cache avant une correction continuerait, jusqu'à 30 jours, à pointer vers des
            // .bin à l'ancien hash — que le déploiement suivant supprime du serveur (ancien
            // hash absent du nouveau build) : non pas des données périmées mais un vrai 404,
            // silencieux, sur l'éphéméride d'un corps. Cette règle doit précéder la règle
            // générique /assets/ (Workbox retient la première correspondance) et repasser par
            // le réseau à chaque fois que possible — cohérent avec le Cache-Control d'1h que
            // Firebase applique déjà à ce chemin précis (voir firebase.json).
            urlPattern: ({ url }) =>
              url.pathname === '/assets/ephemerides/boot/manifest.json',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ssv-ephemeris-manifest',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 1,
                maxAgeSeconds: 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Même raisonnement pour le manifeste des tuiles de hauteurs (lot 9, phase 9D) :
            // il porte un nom STABLE et pointe un répertoire nommé par le HACHAGE de son
            // contenu. Une recuisson le réécrit en place et supprime l'ancien répertoire ; un
            // manifeste servi depuis le cache pointerait donc des tuiles qui n'existent plus,
            // c'est-à-dire un relief absent sans la moindre erreur. Les tuiles elles-mêmes,
            // dont l'adresse ne désigne qu'un seul contenu possible, passent par le CacheFirst
            // générique — et c'est ce qui évite un aller-retour réseau par carreau.
            urlPattern: ({ url }) =>
              (url.pathname.startsWith('/assets/height-tiles/') ||
                url.pathname.startsWith('/assets/polar-heights/')) &&
              url.pathname.endsWith('/manifest.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ssv-height-manifest',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Textures, modèles et instantané des petits corps ont des NOMS STABLES (ex.
            // earth_surface_1k.jpg, bennu_shape_2k.glb, small-bodies/dataset.json) : une
            // release peut réécrire les mêmes URLs. Réseau d'abord pour récupérer la version
            // courante, cache en secours hors-ligne — c'est ce qui donne aux petits corps un
            // mode hors ligne qu'ils n'ont jamais eu, du temps où ils venaient de JPL.
            // Cette règle DOIT rester avant le CacheFirst générique ci-dessous.
            // Les DONNÉES générées aussi (lot 47, 2026-10-12) : noms de surface, missions,
            // instruments, découvertes, observations des lieux et index de recherche sont
            // réécrits sous le même nom à chaque régénération. Ils tombaient dans le CacheFirst
            // générique (30 jours) derrière l'`immutable` d'un an de Firebase : une régénération
            // pouvait rester invisible à un visiteur déjà passé.
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/assets/textures/') ||
              url.pathname.startsWith('/assets/models/') ||
              url.pathname.startsWith('/assets/small-bodies/') ||
              url.pathname.startsWith('/assets/gazetteer/') ||
              url.pathname.startsWith('/assets/earth-names/') ||
              url.pathname.startsWith('/assets/missions/') ||
              url.pathname.startsWith('/assets/instruments/') ||
              url.pathname.startsWith('/assets/discovery/') ||
              url.pathname.startsWith('/assets/place-observations/') ||
              url.pathname.startsWith('/assets/search/') ||
              url.pathname.startsWith('/assets/atmosphere-profiles/') ||
              // Le ciel réel (2026-11-03) : le catalogue d'étoiles, réécrit sous le même nom.
              url.pathname.startsWith('/assets/sky/') ||
              url.pathname.startsWith('/assets/tides/') ||
              url.pathname.startsWith('/assets/sun/') ||
              url.pathname.startsWith('/assets/routes/') ||
              url.pathname.startsWith('/assets/fireballs/') ||
              url.pathname.startsWith('/assets/meteorites/') ||
              url.pathname.startsWith('/assets/cyclones/') ||
              url.pathname.startsWith('/assets/craters/') ||
              url.pathname.startsWith('/assets/quakes/') ||
              url.pathname.startsWith('/assets/io-volcanoes/') ||
              url.pathname.startsWith('/assets/moon-flashes/') ||
              url.pathname.startsWith('/assets/mars-new-craters/') ||
              url.pathname.startsWith('/assets/ice-jets/') ||
              url.pathname.startsWith('/assets/lightning/') ||
              url.pathname.startsWith('/assets/eruptions/') ||
              url.pathname.startsWith('/assets/sea-level/') ||
              url.pathname.startsWith('/assets/launches/') ||
              url.pathname.startsWith('/assets/dust-devils/') ||
              url.pathname.startsWith('/assets/moon-heat/') ||
              url.pathname.startsWith('/assets/warming/') ||
              url.pathname.startsWith('/assets/sea-ice/') ||
              url.pathname.startsWith('/assets/magnetic/') ||
              url.pathname.startsWith('/assets/drift/') ||
              url.pathname.startsWith('/assets/gravity/') ||
              url.pathname.startsWith('/assets/travellers/') ||
              url.pathname.startsWith('/assets/population/') ||
              url.pathname.startsWith('/assets/rivers/') ||
              url.pathname.startsWith('/assets/ocean-floor/') ||
              url.pathname.startsWith('/assets/night-lights/') ||
              url.pathname.startsWith('/assets/orbit-crowd/') ||
              url.pathname.startsWith('/assets/ozone-hole/') ||
              url.pathname.startsWith('/assets/forest-loss/') ||
              url.pathname.startsWith('/assets/belt-gaps/') ||
              url.pathname.startsWith('/assets/tsunamis/') ||
              url.pathname.startsWith('/assets/ancient-earth/') ||
              url.pathname.startsWith('/assets/mars-sky/') ||
              url.pathname.startsWith('/assets/mars-dust/') ||
              // Lot 63 : l'index et les manifestes des bâtiments (les tuiles viennent du service
              // de données, une autre origine que ce motif ne voit pas).
              url.pathname.startsWith('/assets/buildings/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ssv-stable-visual-assets',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 7,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Assets réellement versionnés par leur nom (chunks Vite, binaires d'éphémérides
            // hashés, etc.) : cache à la demande. Les préfixes à noms stables sont interceptés
            // par les règles spécifiques ci-dessus.
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ssv-assets',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
            },
          },
          {
            // Tuiles d'imagerie planétaire (NASA Trek) : le CACHE d'abord, contrairement aux
            // données temps réel. Une adresse de tuile désigne un niveau, une ligne et une
            // colonne d'une VERSION PUBLIÉE et figée de la mosaïque (`…_303ppd_v02`) : ses
            // octets ne changent jamais, et une nouvelle version aurait une autre adresse.
            // Le « réseau d'abord » du plan de conception aurait donc payé un aller-retour, et
            // jusqu'à six secondes d'attente, par tuile et par survol, pour re-télécharger des
            // octets identiques — et aurait sollicité d'autant plus un service dont NASA Trek
            // ne publie aucune limite de débit. Cette règle doit rester AVANT la règle temps
            // réel, qui ne connaît pas cet hôte.
            urlPattern: ({ url }) => url.hostname === 'trek.nasa.gov',
            handler: 'CacheFirst',
            options: {
              cacheName: 'ssv-surface-tiles',
              expiration: {
                maxEntries: 300,
                maxAgeSeconds: 60 * 60 * 24 * 30,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Données temps réel (météo, GIBS, SBDB) : le frais d'abord, le cache en secours
            // hors-ligne. Jamais présenté comme temps réel s'il vient du cache (catégorie
            // temporelle honnête gérée côté app via core/temporal.ts).
            urlPattern: ({ url }) =>
              [
                'galaxy-data.adrianguichard.dev',
                'gibs.earthdata.nasa.gov',
                'api.open-meteo.com',
                'archive-api.open-meteo.com',
                'ssd-api.jpl.nasa.gov',
              ].includes(url.hostname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ssv-live-data',
              networkTimeoutSeconds: 6,
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 7,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: {
        // Pas de SW en dev (évite les surprises de cache pendant le HMR).
        enabled: false,
      },
    }),
  ],
  base: '/',
  publicDir: 'public',
  resolve: {
    // Alias @/ → src/ : imports absolus, résilients aux déplacements de fichiers
    alias: { '@': resolve(__dirname, 'src') },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      input: {
        SolarSystemApp: resolve(__dirname, 'index.html'),
      },
      output: {
        // Une fiche de visite est un morceau à la demande (GAL-TOUR-SCALE-001) : son nom commence
        // par `tour-`, ce qui permet à `core/startupBudget.ts` de classer la FAMILLE entière sans
        // liste recopiée. Un monde tardif aussi : `late-<monde>`, et l'étagère de sa famille : `shelf-<famille>`. Tout autre morceau garde le nom de Vite.
        chunkFileNames: (chunk: { facadeModuleId: string | null }) => {
          const id = (chunk.facadeModuleId ?? '').replace(/\\/g, '/');
          if (/\/src\/registry\/tours\/[^/]+\.json$/.test(id))
            return 'assets/tour-[name]-[hash].js';
          const pack = /virtual:tour-pack\/([^/]+)$/.exec(id)?.[1];
          if (pack) return `assets/tours-${pack}-[hash].js`;
          const [, part, name] =
            /virtual:late-(world|shelf)\/([^/]+)$/.exec(id) ?? [];
          return name
            ? `assets/${part === 'world' ? 'late' : 'shelf'}-${name}-[hash].js`
            : 'assets/[name]-[hash].js';
        },
        // Sépare les grosses libs tierces du code applicatif : elles changent
        // rarement (meilleur cache navigateur) et allègent le chunk principal
        // sous le seuil d'avertissement de Vite.
        manualChunks: {
          three: ['three'],
          astronomy: ['astronomy-engine'],
          tween: ['@tweenjs/tween.js'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Délais élargis (2026-10-18, mesuré) : au PREMIER passage à froid de
    // `pnpm verify`, l'import des tests double (113 s cumulées contre 50 à 57)
    // et ce sont les tests qui LISENT les artefacts livrés (binaires
    // d'éphémérides, modèles de forme, balayage du texte publié) qui passent
    // les 5 s par défaut, jamais les mêmes d'un jour à l'autre. Seuls, ils
    // prennent quelques centaines de ms, et les passages suivants sont verts.
    // Un blocage véritable reste borné.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
