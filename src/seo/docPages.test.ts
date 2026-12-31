import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { FACT_SOURCES } from '@/config/factSourceRegistry';
import {
  HTML_LANG,
  INTL_LOCALE,
  LOCALES,
  UNREVIEWED_TRANSLATIONS,
} from '@/i18n/locales';
import { ALL_FACT_FIELDS, bodyFact } from '@/core/bodyFacts';
import { NAVIGABLE_TARGETS } from '@/config/navigable';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import { parseSmallBodyDataset, type SmallBodyDatasetFile } from '@/core/sbdb';
import { SQRT_K } from '@/core/ScaleService';
import {
  MIN_SAMPLES_PER_LOCAL_TURN,
  MIN_SAMPLES_PER_ORBIT_FOR_HERMITE,
} from '@/core/HorizonsEphemerisService';
import summaryJson from '@/config/horizons-validation-summary.json';
import { TEMPORAL_CATEGORIES, temporalCategoryLabelKey } from '@/core/temporal';
import { EVENT_PROVIDERS } from '@/registry/providers/runtimeServices';
import manifestJson from '../../public/assets/ephemerides/manifest.json';
import {
  HEIGHTFIELD_PRODUCTS,
  POLAR_CAP_PRODUCTS,
  shippedTextures,
} from '@/registry/products';
import { polarCapProvenance, type PolarManifestSummary } from './polarSection';
import firebaseJson from '../../firebase.json';
import { ILLUSTRATIVE_SURFACES } from '@/config/catalog';
import { OBLIQUITY_RAD } from '@/core/frames';
import { educationalParentOrbitScale } from '@/core/educationalScale';
import {
  DOC_LOCALES,
  DOC_SLUGS,
  docPath,
  formatExact,
  formatQuantity,
  renderDocPage,
  socialImageFromHtml,
} from './documentPage';
import {
  assertPublishableSummary,
  displayNameResolver,
  isDeparture,
  methodologyPages,
  synchronousSpinDrifts,
  type EphemerisManifest,
  type ValidationSummary,
} from './methodologyPage';
import {
  connectHostsFromFirebase,
  heightfieldProvenance,
  LIVE_DATA_SERVICES,
  liveServiceMismatch,
  missingTextureProvenance,
  shippedTextureLayers,
  sourcesPages,
  type BuildingManifestSummary,
  buildingSetProvenance,
  type HeightManifestSummary,
  type SourcesInput,
  type TextureProvenance,
} from './sourcesPage';
import { renderInline, renderMarkdown } from './markdown';
import {
  bodyFigure,
  fittedRadiiKm,
  publishedRadiiKm,
} from '@/config/bodyFigure';
import { ARTICLE_SHAPES } from '@/config/articleShapes';
import {
  assertPublishableAlbedoTable,
  type DisplayAlbedoTable,
} from './brightnessSection';
import { escapeHtml } from './bodyLandingPage';
import albedoTable from '@/config/displayAlbedo.json';
import { blockLabel, cardBlockSourceRows } from './cardBlockSources';
import {
  LANDING_PAGE_GLOB_IGNORES,
  NAVIGATE_FALLBACK_DENYLIST,
} from './pwaRouting';
import { matchesGlob } from 'node:path';
import { messages } from '@/i18n/allDictionaries';

/**
 * `/methodology` et `/sources` publient des chiffres et des crédits. Ce que ces tests gardent :
 * que chaque valeur vienne de sa source (la changer change la page), que rien de ce qui est
 * livré ne manque, et que les deux langues soient deux vrais documents.
 */

const ORIGIN = 'https://example.test';
const ROOT = resolve(import.meta.dirname, '..', '..');
const summary = summaryJson as unknown as ValidationSummary;
const indexHtml = readFileSync(resolve(ROOT, 'index.html'), 'utf-8');
const socialImage = socialImageFromHtml(indexHtml);
const connectHosts = connectHostsFromFirebase(firebaseJson);
const manifest = manifestJson as unknown as EphemerisManifest;
const textures: TextureProvenance[] = shippedTextures();

/**
 * La citation passée aux pages. Volontairement une valeur EXPLICITE et non le vrai
 * `CITATION.cff` : ces tests vérifient que la page AFFICHE ce qu'on lui donne, et
 * `src/seo/citation.test.ts` vérifie séparément que le vrai fichier est lisible.
 */
const citation = {
  title: 'Galaxy: 3D Solar System',
  authors: ['Guichard, A.'],
  version: '9.9.9',
  released: '2026-01-02',
  doi: '10.5281/zenodo.9999999',
  repository: 'https://github.com/Addey34/galaxy-3d',
  url: 'https://galaxy.adrianguichard.dev/',
};

const methodology = methodologyPages({
  citation,
  summary,
  manifest,
  config: CELESTIAL_CONFIG,
  origin: ORIGIN,
  polarCaps: shippedPolarCaps(),
});

/**
 * Date et compte de l'instantané des petits corps, obtenus par la MÊME règle que
 * l'application (`parseSmallBodyDataset`) sur le fichier que le build livre : un compte de
 * lignes brutes dirait 8000 quand le panneau en affiche 6965.
 */
function exoplanetsCatalogue() {
  const file = JSON.parse(
    readFileSync(resolve(ROOT, 'public/assets/sky/exoplanets.json'), 'utf-8')
  ) as {
    count: number;
    source: {
      name: string;
      url: string;
      acknowledgementUrl: string;
      retrieved: string;
      planets: number;
    };
  };
  return {
    count: file.count,
    planets: file.source.planets,
    retrieved: file.source.retrieved,
    name: file.source.name,
    url: file.source.url,
    acknowledgementUrl: file.source.acknowledgementUrl,
    systems: (() => {
      const detail = JSON.parse(
        readFileSync(
          resolve(ROOT, 'public/assets/sky/systems/00.json'),
          'utf-8'
        )
      ) as { source: { retrieved: string; planets: number; systems: number } };
      return {
        retrieved: detail.source.retrieved,
        planets: detail.source.planets,
        count: detail.source.systems,
      };
    })(),
  };
}

function deepskyCatalogue() {
  const file = JSON.parse(
    readFileSync(resolve(ROOT, 'public/assets/sky/deepsky.json'), 'utf-8')
  ) as {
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
  };
  return {
    count: file.count,
    messier: file.objects.filter((o) => o[1] !== null).length,
    ...file.source,
  };
}

function constellationsCatalogue() {
  const file = JSON.parse(
    readFileSync(
      resolve(ROOT, 'public/assets/sky/constellations.json'),
      'utf-8'
    )
  ) as {
    count: number;
    source: {
      name: string;
      url: string;
      linesCommit: string;
      license: string;
      licenseUrl: string;
      maxSeparationDeg: number;
    };
  };
  return { count: file.count, ...file.source };
}

function skyCatalogue() {
  const file = JSON.parse(
    readFileSync(resolve(ROOT, 'public/assets/sky/stars.json'), 'utf-8')
  ) as {
    count: number;
    source: {
      name: string;
      url: string;
      license: string;
      licenseUrl: string;
      retrieved: string;
      magnitudeLimit: number;
    };
  };
  return {
    count: file.count,
    magnitudeLimit: file.source.magnitudeLimit,
    retrieved: file.source.retrieved,
    name: file.source.name,
    url: file.source.url,
    license: file.source.license,
    licenseUrl: file.source.licenseUrl,
  };
}

function smallBodySnapshot(): { retrieved: string; count: number } {
  const dataset = parseSmallBodyDataset(
    JSON.parse(
      readFileSync(
        resolve(ROOT, 'public/assets/small-bodies/dataset.json'),
        'utf-8'
      )
    ) as SmallBodyDatasetFile
  );
  return { retrieved: dataset.retrieved!, count: dataset.bodies.length };
}

/**
 * Jeux de hauteurs livrés, lus comme le plugin Vite les lit : la fiche pour l'identité, le
 * manifeste du cuiseur pour les mesures. Rien n'est retapé ici, sinon la page serait comparée
 * à une copie d'elle-même.
 */
function shippedHeightfields() {
  return HEIGHTFIELD_PRODUCTS.map((product) =>
    heightfieldProvenance(
      product,
      JSON.parse(
        readFileSync(resolve(ROOT, 'public', product.manifest), 'utf-8')
      ) as HeightManifestSummary
    )
  );
}

/** Calottes polaires livrées, lues comme le plugin Vite les lit. */
function shippedPolarCaps() {
  return POLAR_CAP_PRODUCTS.map((product) =>
    polarCapProvenance(
      product,
      JSON.parse(
        readFileSync(resolve(ROOT, 'public', product.relief.manifest), 'utf-8')
      ) as PolarManifestSummary
    )
  );
}

/** Jeux de bâtiments livrés, lus comme le plugin Vite les lit (l'index puis chaque manifeste). */
function shippedBuildings() {
  const read = <T>(path: string): T =>
    JSON.parse(readFileSync(resolve(ROOT, 'public', path), 'utf-8')) as T;
  return read<{ sets: { manifest: string }[] }>(
    'assets/buildings/index.json'
  ).sets.map((set) =>
    buildingSetProvenance(read<BuildingManifestSummary>(set.manifest))
  );
}

const sourcesInput: SourcesInput = {
  citation,
  config: CELESTIAL_CONFIG,
  textures,
  manifest,
  dependencies: [
    { name: 'three', version: '0.176.0', license: 'MIT', homepage: null },
  ],
  notices: readFileSync(resolve(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf-8'),
  repositoryBlobUrl: 'https://github.com/example/repo/blob/main',
  updated: '2026-09-17',
  origin: ORIGIN,
  connectHosts,
  // Lu dans le fichier livré, comme le fait le plugin Vite : la page cite sa date, et une
  // valeur retapée ici ne prouverait rien de ce qui est publié.
  smallBodies: smallBodySnapshot(),
  sky: skyCatalogue(),
  constellations: constellationsCatalogue(),
  deepsky: deepskyCatalogue(),
  exoplanets: exoplanetsCatalogue(),
  heightfields: shippedHeightfields(),
  polarCaps: shippedPolarCaps(),
  buildings: shippedBuildings(),
};
const sources = sourcesPages(sourcesInput);
const allPages = [...methodology, ...sources];

/** Copie profonde modifiable du résumé, pour falsifier une valeur. */
const cloneSummary = (): ValidationSummary =>
  JSON.parse(JSON.stringify(summary)) as ValidationSummary;

describe('résumé de validation publié', () => {
  it('est une mesure complète, publiable', () => {
    expect(() => assertPublishableSummary(summary)).not.toThrow();
  });

  it('couvre chaque corps positionné du catalogue', () => {
    // Un corps ajouté sans relancer `pnpm ephemeris:validate` disparaîtrait du tableau de
    // précision sans que la page le dise. Le Soleil est l'origine, la skybox n'a pas de position.
    const measured = new Set(
      summary.rows.filter((r) => r.provider === 'production').map((r) => r.body)
    );
    const expected = [...flattenBodies(CELESTIAL_CONFIG).entries()]
      // Les lunes des planètes naines : Horizons ne les sert pas, la page donne leur écart à l'article qui les place (test suivant).
      .filter(
        ([, cfg]) =>
          cfg.kind !== 'skybox' && cfg.kind !== 'star' && !cfg.publishedOrbit
      )
      .map(([name]) => name);
    expect(expected.filter((name) => !measured.has(name))).toEqual([]);
  });

  it.each(['en', 'fr', 'es', 'pt-BR'] as const)(
    'dit en %s l’écart des lunes placées d’après un article, et d’où viennent leurs positions',
    (locale) => {
      const { body: html } = methodology.find((p) => p.locale === locale)!;
      const served = [...flattenBodies(CELESTIAL_CONFIG).values()].filter(
        (cfg) => cfg.publishedOrbit
      );
      expect(served).toHaveLength(24);
      for (const cfg of served) {
        const { article, meanKm, eclipses, photos } = cfg.publishedOrbit!;
        const km = meanKm.toLocaleString(locale === 'pt-BR' ? 'pt-BR' : locale);
        const named = `${cfg.displayName![locale]} (${km} km)`;
        // Selam n'a pas de positions publiées : sa marge est dans sa propre phrase, pas parmi les écarts moyens.
        if (photos) {
          // Dactyle non plus : le nombre de photos et la marge sont dans sa phrase.
          expect(html).not.toContain(named);
          expect(html).toMatch(
            new RegExp(`${photos}\\s[^.]*Galileo[^.]*\\. [^.]* ${km}\\s?km`)
          );
        } else if (eclipses) {
          expect(html).not.toContain(named);
          expect(html).toMatch(new RegExp(`2024\\)\\. [^.,]* ${km}\\s?km`));
        } else expect(html).toContain(named);
        expect(html).toContain(article);
      }
    }
  );

  it('refuse un résumé vide ou partiel', () => {
    const partial = cloneSummary();
    partial.rows = partial.rows.filter((r) => r.provider !== 'production');
    expect(() => assertPublishableSummary(partial)).toThrow(/production/);
    const unmeasured = cloneSummary();
    const row = unmeasured.rows.find((r) => r.provider === 'production')!;
    row.n = 0;
    expect(() => assertPublishableSummary(unmeasured)).toThrow(row.body);
  });
});

describe('bloc « comment citer » des deux pages', () => {
  /**
   * POURQUOI cette garde. Le DOI est LU dans `CITATION.cff` et affiché par les deux pages. Retirer
   * l'appel qui rend la section ne casserait rien : le build resterait vert, et les pages
   * perdraient silencieusement la seule chose qui rend ce travail citable. C'est exactement la
   * forme de défaut que ce dépôt attrape par un test plutôt que par une relecture.
   *
   * Les quatre documents sont vérifiés, parce qu'une seule langue verte ne dit rien de l'autre.
   */
  const pages = [...methodology, ...sourcesPages(sourcesInput)];

  it('couvre bien les huit documents', () => {
    // Deux sujets par langue, et quatre langues depuis le lot 20.
    expect(pages.length).toBe(DOC_SLUGS.length * DOC_LOCALES.length);
    expect(pages.length).toBe(8);
  });

  it.each(
    DOC_SLUGS.flatMap((slug) => DOC_LOCALES.map((locale) => [slug, locale]))
  )('%s/%s affiche le DOI qu’on lui donne, résolvable', (slug, locale) => {
    const page = pages.find((p) => p.slug === slug && p.locale === locale)!;
    expect(page, `${slug}/${locale} absente`).toBeDefined();
    // La valeur de la fixture, pas celle du dépôt : la page AFFICHE ce qu'on lui passe.
    expect(page.body).toContain(citation.doi);
    expect(page.body).toContain(`https://doi.org/${citation.doi}`);
    // Et la référence d'une ligne, celle qu'un lecteur copie.
    expect(page.body).toContain(`(version ${citation.version})`);
  });

  it('titre la section dans la langue de la page', () => {
    const fr = pages.find((p) => p.slug === 'sources' && p.locale === 'fr')!;
    const en = pages.find((p) => p.slug === 'sources' && p.locale === 'en')!;
    expect(fr.body).toContain('Comment citer');
    expect(en.body).toContain('How to cite');
    expect(fr.body).not.toContain('How to cite');
  });

  it('dit que le DOI de concept désigne la dernière version', () => {
    // La distinction qui compte pour un lecteur : ce DOI ne se périme pas.
    const fr = pages.find(
      (p) => p.slug === 'methodology' && p.locale === 'fr'
    )!;
    expect(fr.body).toContain('DOI de concept');
    const en = pages.find(
      (p) => p.slug === 'methodology' && p.locale === 'en'
    )!;
    expect(en.body).toContain('concept DOI');
  });
});

describe('page /methodology', () => {
  it('publie chaque chiffre du résumé : le changer change la page', () => {
    const mutated = cloneSummary();
    const titan = mutated.rows.find(
      (r) => r.provider === 'production' && r.body === 'titan'
    )!;
    titan.km!.mean = 123456;
    const [en] = methodologyPages({
      citation,
      summary: mutated,
      manifest,
      config: CELESTIAL_CONFIG,
      origin: ORIGIN,
      polarCaps: [],
    });
    expect(methodology[0]!.body).not.toContain('123,456');
    expect(en!.body).toContain('123,456');
  });

  it('lit le pas des binaires dans le manifest et les constantes dans le code', () => {
    const mutated: EphemerisManifest = JSON.parse(JSON.stringify(manifest));
    for (const entry of Object.values(mutated.bodies)) entry.stepDays = 7;
    const [en] = methodologyPages({
      citation,
      summary,
      manifest: mutated,
      config: CELESTIAL_CONFIG,
      origin: ORIGIN,
      polarCaps: [],
    });
    expect(en!.body).toContain('every 7 days depending on the body, between');
    expect(methodology[0]!.body).not.toContain('every 7 days');
    // Les pas réels, lus dans le manifeste et joints comme une phrase (lot 11 : quatre pas).
    const spacecraft = new Set(
      summary.rows
        .filter((r) => r.provider === 'horizons-binary' && r.radiusKm === null)
        .map((r) => r.body)
    );
    const steps = [
      ...new Set(
        Object.entries(manifest.bodies)
          // Un segment prolonge une sonde : ni un corps naturel, ni un pas de plus.
          .filter(([name, e]) => !spacecraft.has(name) && !e.segmentOf)
          .map(([, e]) => e.stepDays)
      ),
    ].sort((a, b) => a - b);
    expect(steps.length).toBeGreaterThan(2);
    expect(methodology[0]!.body).toContain(
      `every ${steps.slice(0, -1).join(', ')} or ${steps.at(-1)} days depending on the body`
    );
    expect(en!.body).toContain(`K = ${SQRT_K}`);
    expect(en!.body).toContain('TT − UTC = 69.184 s');
    expect(en!.body).toContain(
      `From ${MIN_SAMPLES_PER_ORBIT_FOR_HERMITE} samples per orbit upwards`
    );
    expect(en!.body).toContain(
      `would span fewer than ${MIN_SAMPLES_PER_LOCAL_TURN} samples`
    );
  });

  it('montre l’erreur de production de chaque corps, en km et en rayons', () => {
    const [en] = methodology;
    for (const row of summary.rows.filter((r) => r.provider === 'production'))
      expect(en!.body).toContain(formatQuantity(row.km!.mean, 'en'));
  });

  it('ne publie pas le SPK comme actif quand il ne l’est pas', () => {
    const [en, fr] = methodology;
    expect(summary.spk.enabledInProduction).toBe(false);
    expect(en!.body).toContain('<strong>not enabled</strong>');
    expect(fr!.body).toContain('<strong>pas activé</strong>');
  });
});

describe('page /sources', () => {
  it('liste chaque source primaire des données physiques et compte depuis le catalogue', () => {
    for (const page of sources) {
      for (const source of Object.values(FACT_SOURCES))
        expect(page.body, `${page.locale} : ${source.url}`).toContain(
          `href="${source.url}"`
        );
      // Le nombre publié est celui que la règle d'affichage produit, pas une constante. Les
      // objets d'instrument comptent : ils ont une fiche, donc des faits affichés.
      let shown = 0;
      for (const [, cfg] of [
        ...flattenBodies(CELESTIAL_CONFIG),
        ...NAVIGABLE_TARGETS,
      ])
        for (const field of ALL_FACT_FIELDS)
          if (cfg.kind !== 'skybox' && bodyFact(cfg, field).status === 'value')
            shown++;
      // Le mot qui suit le nombre change de langue, mais le NOMBRE est le meme partout : c'est
      // lui que cette garde tient. Un ternaire fr/en aurait cherche la phrase anglaise dans la
      // page espagnole, et rougi pour la mauvaise raison.
      const NOUN: Record<string, string> = {
        en: 'values',
        fr: 'valeurs',
        es: 'valores',
        'pt-BR': 'valores',
      };
      expect(page.body).toContain(`${shown} ${NOUN[page.locale]}`);
    }
  });

  it('cite la source de chaque bloc de fiche, lue dans les index livrés (ligne 44.1)', () => {
    const rows = cardBlockSourceRows();
    for (const page of sources) {
      const section = page.body.split('id="card-blocks"')[1]?.split('<h2')[0];
      expect(section, page.locale).toBeDefined();
      for (const row of rows) {
        expect(section, `${page.locale} : ${row.url}`).toContain(
          `href="${row.url}"`
        );
        expect(section).toContain(row.asOf);
      }
      for (const key of new Set(rows.flatMap((r) => r.usedBy)))
        expect(section).toContain(blockLabel(key, page.locale));
    }
  });

  it('trouve une provenance pour CHAQUE couche de texture livrée', () => {
    expect(shippedTextureLayers(CELESTIAL_CONFIG).length).toBeGreaterThan(40);
    expect(missingTextureProvenance(CELESTIAL_CONFIG, textures)).toEqual([]);
  });

  it('refuse de publier si une couche livrée perd sa provenance', () => {
    const withoutMars = textures.filter(
      (t) => !(t.body === 'mars' && t.layer === 'surface')
    );
    expect(() =>
      sourcesPages({ ...sourcesInput, textures: withoutMars })
    ).toThrow('mars/surface');
  });

  it('cite le crédit de chaque modèle de forme du catalogue', () => {
    const [en] = sources;
    const models = [...flattenBodies(CELESTIAL_CONFIG).values()].filter(
      (cfg) => cfg.model
    );
    expect(models.length).toBeGreaterThanOrEqual(5);
    const [, fr] = sources;
    for (const cfg of models) {
      // Chaque langue affiche SON crédit : la page anglaise ne cite pas le texte français.
      const escape = (text: string): string =>
        text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      expect(en!.body).toContain(escape(cfg.model!.credit.en));
      expect(fr!.body).toContain(escape(cfg.model!.credit.fr));
      if (cfg.model!.credit.en !== cfg.model!.credit.fr)
        expect(en!.body).not.toContain(escape(cfg.model!.credit.fr));
    }
  });

  it('liste chaque fichier d’éphémérides avec sa cible Horizons', () => {
    const [en] = sources;
    for (const entry of Object.values(manifest.bodies))
      expect(en!.body).toContain(`<code>${entry.target}</code>`);
  });

  it('cite la solution qui remplace la cible sur un intervalle, dans chaque langue', () => {
    // Sans elle, qui redemande la cible publiée obtient d'autres vecteurs que le fichier : 67P
    // s'en écarte de 1 318 km en 2014-2016 (2026-10-06). Lu dans le manifeste, jamais retapé.
    const withPrimary = Object.values(manifest.bodies).filter((e) => e.primary);
    expect(withPrimary.length).toBeGreaterThanOrEqual(3);
    for (const page of sources)
      for (const entry of withPrimary)
        expect(page.body).toContain(`<code>${entry.primary!.target}</code>`);
  });

  it('nomme un segment par sa sonde et dit ses manœuvres, dans chaque langue', () => {
    // 2026-10-06 : la clé de fichier « bepicolombo-mercury » s'affichait comme un nom de corps.
    // Les segments de SURVOL (ligne 45.10) ont leur propre table, cf. le cas suivant.
    // Les DÉTAILS (ligne 45.10, 2026-10-11) ont aussi leur propre table, cf. plus bas.
    const segments = Object.entries(manifest.bodies).filter(
      ([, e]) => e.segmentOf && !e.flyby && !e.detail && !e.approach
    );
    expect(segments.length).toBeGreaterThanOrEqual(1);
    // Une seule manœuvre (la mise en orbite de Juno, 2026-10-11) s'écrit au singulier.
    const words = ['manoeuvre', 'manœuvre', 'maniobra', 'manobra'];
    const unseparated = [
      'not separated',
      'non séparées',
      'no separadas',
      'não separadas',
    ];
    const counted = (n: number, i: number) =>
      `${n} ${words[i]}${n === 1 ? '' : 's'}`;
    sources.forEach((page, i) => {
      for (const [key, entry] of segments) {
        expect(page.body).not.toMatch(new RegExp(`>${key}<`, 'i'));
        // Sans poussée déclarée (Europa Clipper), « 0 manœuvre » serait faux : elles ne sont pas séparées.
        expect(page.body).toContain(
          entry.impulses
            ? `segment${i < 2 ? '' : 'o'}, ${counted(entry.impulses.length, i)}`
            : `segment${i < 2 ? '' : 'o'}, ${words[i]}s ${unseparated[i]}`
        );
      }
    });
    const methodWords = [
      (n: number) => `the ${n} manoeuvre${n === 1 ? '' : 's'}`,
      (n: number) => (n === 1 ? 'la manœuvre' : `les ${n} manœuvres`),
      (n: number) => (n === 1 ? 'la maniobra' : `las ${n} maniobras`),
      (n: number) => (n === 1 ? 'a manobra' : `as ${n} manobras`),
    ];
    const unseparatedMethod = [
      'without separating the manoeuvres',
      'sans séparer les manœuvres',
      'sin separar las maniobras',
      'sem separar as manobras',
    ];
    // Autour d'un PETIT CORPS, les phases sont dites en une phrase, avec le TOTAL de leurs
    // manœuvres (lues à 10 min ; les détails ont les leurs) : une phrase par phase en aurait
    // fait une douzaine.
    const catalogue = flattenBodies(CELESTIAL_CONFIG);
    const aroundSmallBody = (center?: string) =>
      center !== undefined &&
      ['asteroid', 'comet', 'dwarf'].includes(
        catalogue.get(center)?.kind ?? ''
      );
    // Autour d'une planète ou de la Lune, de même depuis le 2026-12-30 : vingt-deux phases, une phrase.
    const total = (small: boolean) =>
      Object.values(manifest.bodies)
        .filter(
          (e) =>
            e.segmentOf &&
            !e.flyby &&
            !e.detail &&
            !e.approach &&
            aroundSmallBody(e.center) === small
        )
        .reduce((n, e) => n + (e.impulses?.length ?? 0), 0);
    expect(total(true)).toBeGreaterThan(0);
    expect(total(false)).toBeGreaterThan(0);
    methodology.forEach((page, i) => {
      for (const small of [true, false])
        expect(page.body.toLowerCase()).toContain(
          methodWords[i]!(total(small))
        );
      expect(page.body).toContain(unseparatedMethod[i]!);
      for (const [, entry] of segments)
        if (!aroundSmallBody(entry.center))
          expect(page.body).toContain(
            SPACECRAFT_MISSIONS.find((m) => m.name === entry.segmentOf)!
              .displayName[LOCALES[i]!]
          );
    });
  });

  it('dit le passage d’un astéroïde près d’une planète, sans le faire tourner autour, dans chaque langue', () => {
    // 2026-12-25 : Apophis et la Terre, avril 2029. Sans ce cas, la méthode dirait « Pendant qu'Apophis tourne
    // autour de Terre, avec ses manœuvres non séparées », deux fois faux.
    const approaches = Object.entries(manifest.bodies).filter(
      ([, e]) => e.approach
    );
    expect(approaches.map(([key]) => key)).toContain('apophis-earth');
    expect(approaches.length).toBeGreaterThan(5);
    const rows = [
      'segment, close approach',
      'segment, passage rapproché',
      'segmento, paso cercano',
      'segmento, passagem próxima',
    ];
    sources.forEach((page, i) => {
      expect(page.body.split(rows[i]!).length - 1).toBe(approaches.length);
      expect(page.body).not.toMatch(/>apophis-earth</i);
    });
    methodology.forEach((page) => {
      expect(page.body).toMatch(
        /Apo(?:phis|fis)[^.]*2029-04-09[^.]*2029-04-19/
      );
      expect(page.body).not.toMatch(/Apo(?:phis|fis) (?:orbits|tourne|orbita)/);
      // Shoemaker-Levy 9 et Jupiter, jusqu'au jour de sa chute.
      expect(page.body).toMatch(/Shoemaker-Levy 9 \([^)]*1994-07-18/);
    });
  });

  it('liste chaque segment de détail à part, dans chaque langue', () => {
    const details = Object.values(manifest.bodies).filter((e) => e.detail);
    expect(details.length).toBeGreaterThan(0);
    const captions = [
      'Detail segments',
      'Segments de détail',
      'Segmentos de detalle',
      'Segmentos de detalhe',
    ];
    sources.forEach((page, i) => {
      expect(page.body).toContain(captions[i]!);
      expect(page.body).toContain(`(${details.length} `);
    });
    // La méthode les dit avec leur phase : ceux des petits corps ensemble, ceux d'une phase
    // autour d'une PLANÈTE (Mars Express, ExoMars TGO, 2026-10-11) dans la phrase de sa phase.
    const catalogue = flattenBodies(CELESTIAL_CONFIG);
    const nearSmall = details.filter((e) =>
      ['asteroid', 'comet', 'dwarf'].includes(
        catalogue.get(e.center)?.kind ?? ''
      )
    );
    expect(nearSmall.length).toBeGreaterThan(0);
    expect(details.length).toBeGreaterThan(nearSmall.length);
    methodology.forEach((page) =>
      expect(page.body).toContain(` ${nearSmall.length} `)
    );
  });

  it('liste chaque segment de survol à part et les dit dans la méthode, dans chaque langue', () => {
    // 2026-10-11 (ligne 45.10) : 65 segments décrits « pendant que la sonde tourne autour de… »
    // auraient été 65 phrases fausses.
    const flybys = Object.values(manifest.bodies).filter((e) => e.flyby);
    expect(flybys.length).toBeGreaterThan(0);
    const captions = [
      'Flyby and departure segments',
      'Segments de survol et de départ',
      'Segmentos de sobrevuelo y de salida',
      'Segmentos de sobrevoo e de partida',
    ];
    sources.forEach((page, i) => {
      const table =
        page.body
          .split(`<caption>${captions[i]!}</caption>`)[1]
          ?.split('</table>')[0] ?? '';
      expect(table.match(/<tr>/g)?.length, captions[i]).toBe(flybys.length + 1);
    });
    // 13 des 65 sont des DÉPARTS de la Terre au lancement, pas des survols (2026-10-11).
    const departures = flybys.filter((e) =>
      isDeparture(e, manifest.bodies)
    ).length;
    expect(departures).toBeGreaterThan(0);
    const n = flybys.length - departures;
    const words = [
      `${n} flybys of a planet or the Moon and ${departures} departures from the Earth`,
      `${n} survols de planètes ou de la Lune et ${departures} départs de la Terre`,
      `${n} sobrevuelos de planetas o de la Luna y ${departures} salidas desde la Tierra`,
      `${n} sobrevoos de planetas ou da Lua e ${departures} partidas da Terra`,
    ];
    methodology.forEach((page, i) => {
      expect(page.body).toContain(words[i]);
    });
  });

  it('rend le texte juridique complet, titres compris', () => {
    const [en] = sources;
    const headings = sourcesInput.notices.match(/^##\s+.+$/gm) ?? [];
    expect(headings.length).toBeGreaterThan(2);
    expect(en!.body.match(/<h3>/g)?.length).toBe(headings.length);
    // Le titre de premier niveau du fichier est retiré (il doublerait celui de la section), y
    // compris en fins de ligne CRLF, celles d'un checkout Windows.
    const crlf = sourcesPages({
      ...sourcesInput,
      notices: sourcesInput.notices.replace(/\r?\n/g, '\r\n'),
    })[0]!;
    for (const page of [en!, crlf])
      expect(page.body).not.toContain('<h2>Third-party notices</h2>');
    expect(crlf.body.match(/<h3>/g)?.length).toBe(headings.length);
    expect(en!.body).toContain(
      'href="https://github.com/example/repo/blob/main/LICENSE.md"'
    );
  });
});

describe('rendu Markdown', () => {
  const options = {
    repositoryBlobUrl: 'https://repo.test/blob/main',
    headingShift: 1,
  };

  it('échappe le HTML au lieu de l’interpréter', () => {
    expect(renderInline('<img src=x onerror=alert(1)>', options)).toBe(
      '&lt;img src=x onerror=alert(1)&gt;'
    );
    // Un schéma non http n'est jamais un lien actif : il est rattaché au dépôt comme un chemin.
    expect(renderInline('[x](javascript:alert(1))', options)).not.toContain(
      'href="javascript:'
    );
  });

  it('garde le code intact et rattache les liens relatifs au dépôt', () => {
    expect(renderInline('`a_*b*_` and **bold**', options)).toBe(
      '<code>a_*b*_</code> and <strong>bold</strong>'
    );
    expect(renderInline('see [`LICENSE.md`](LICENSE.md)', options)).toBe(
      'see <a href="https://repo.test/blob/main/LICENSE.md" rel="noopener noreferrer"><code>LICENSE.md</code></a>'
    );
    expect(renderInline('<https://svs.gsfc.nasa.gov/5069>', options)).toContain(
      'href="https://svs.gsfc.nasa.gov/5069"'
    );
  });

  it('prolonge un élément de liste par ses lignes indentées', () => {
    const html = renderMarkdown(
      '## T\n\n1. **One** first\n   continued.\n\n2. Two\n\nAfter.',
      options
    );
    expect(html).toBe(
      '<h3>T</h3>\n<ol><li><strong>One</strong> first continued.</li><li>Two</li></ol>\n<p>After.</p>'
    );
  });
});

describe('documents et routage', () => {
  it('produit une page par sujet et par langue, reliées entre elles', () => {
    // Huit chemins depuis le lot 20 : deux sujets par langue, l'anglais a la racine et les
    // trois autres sous leur segment, le bresilien en minuscules.
    expect(allPages.map((p) => new URL(p.canonical).pathname).sort()).toEqual([
      '/es/methodology/',
      '/es/sources/',
      '/fr/methodology/',
      '/fr/sources/',
      '/methodology/',
      '/pt-br/methodology/',
      '/pt-br/sources/',
      '/sources/',
    ]);
    for (const page of allPages) {
      const html = renderDocPage(page, ORIGIN, socialImage);
      // Image de partage : celle du site, lue dans index.html, jamais recopiée.
      expect(html).toContain(
        `<meta property="og:image" content="${socialImage.url}" />`
      );
      expect(html).toContain(
        '<meta name="twitter:card" content="summary_large_image" />'
      );
      expect(html).toContain(`<html lang="${HTML_LANG[page.locale]}">`);
      expect(html).toContain(
        `<link rel="canonical" href="${page.canonical}" />`
      );
      for (const locale of DOC_LOCALES)
        expect(html).toContain(
          `hreflang="${locale}" href="${ORIGIN}${docPath(page.slug, locale)}"`
        );
      // Aucun script exécutable : la CSP l'interdirait, et une page de lecture n'en a pas besoin.
      expect(html.match(/<script(?![^>]*application\/ld\+json)/g)).toBeNull();
      expect(() =>
        JSON.parse(
          /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1]!
        )
      ).not.toThrow();
    }
  });

  it('écrit deux vraies versions, pas une page doublée', () => {
    for (const slug of DOC_SLUGS) {
      const [en, fr] = allPages.filter((p) => p.slug === slug);
      expect(en!.title).not.toBe(fr!.title);
      expect(en!.description).not.toBe(fr!.description);
    }
  });

  it('ne fait entrer aucun tiret cadratin dans le texte rédigé', () => {
    // Les crédits CITÉS (fichier de provenance, catalogue, mentions) en contiennent et restent
    // tels quels ; la prose de la page, elle, n'en emploie pas.
    const [en, fr] = methodology;
    expect(en!.body).not.toContain('—');
    expect(fr!.body).not.toContain('—');
  });

  it('est la cible exacte des liens de l’aide, dans chaque langue', () => {
    for (const locale of ['en', 'fr'] as const)
      for (const slug of DOC_SLUGS)
        expect(messages[locale][`credits.${slug}.href`]).toBe(
          docPath(slug, locale)
        );
  });

  it('n’entre en collision avec aucun corps', () => {
    const slugs = new Set(
      [...flattenBodies(CELESTIAL_CONFIG).keys()].map((n) => n.toLowerCase())
    );
    for (const reserved of [...DOC_SLUGS, 'fr'])
      expect(slugs.has(reserved), reserved).toBe(false);
  });

  it('n’est ni précachée ni remplacée par l’app shell', () => {
    for (const page of allPages) {
      const { pathname } = new URL(page.canonical);
      expect(
        LANDING_PAGE_GLOB_IGNORES.some((glob) =>
          matchesGlob(`${pathname.slice(1)}index.html`, glob)
        ),
        pathname
      ).toBe(true);
      for (const path of [pathname, pathname.replace(/\/$/, '')])
        expect(
          NAVIGATE_FALLBACK_DENYLIST.some((rule) => rule.test(path)),
          path
        ).toBe(true);
    }
  });
});

describe('affirmations de /methodology confrontées au code', () => {
  const [en, fr] = methodology;

  it('met le SPK AVANT les fichiers Horizons, comme la production', () => {
    // La première version de la page disait l'inverse. L'ordre réel est celui des arguments de
    // `FallbackPreciseEphemerisProvider(primaire, repli)` dans `SolarSystemApp.ts`.
    const app = readFileSync(resolve(ROOT, 'src/SolarSystemApp.ts'), 'utf-8');
    expect(app).toMatch(
      /new FallbackPreciseEphemerisProvider\(\s*this\._spkProvider,\s*this\._horizonsEphemeris/
    );
    for (const page of [en!, fr!]) {
      const list = /<ol class="doc-list">(.*?)<\/ol>/s.exec(page.body)![1]!;
      const items = list.split('<li>').slice(1);
      expect(items[0]).toMatch(/SPK/);
      expect(items[1]).toMatch(/Horizons/);
    }
  });

  it('publie exactement les catégories temporelles que l’application affiche', () => {
    // La page et la fiche lisent le MÊME dictionnaire : une catégorie ajoutée au modèle
    // temporel sans libellé (ou décrite ici avec un autre mot) casse ce test.
    for (const [page, locale] of [
      [en!, 'en'],
      [fr!, 'fr'],
    ] as const) {
      const section = /id="temporal"[\s\S]*?<\/ul>/.exec(page.body)?.[0];
      expect(section).toBeDefined();
      for (const category of TEMPORAL_CATEGORIES) {
        // Un libellé manquant se replierait sur la clé brute : la page publierait
        // « time.category.predicted ». La fiche lit le même dictionnaire.
        const label = messages[locale][temporalCategoryLabelKey(category)];
        expect(label, `${locale}/${category}`).toBeDefined();
        expect(label).not.toContain('time.category.');
        expect(section).toContain(`<strong>${label}</strong>`);
      }
      // Aucune catégorie de plus, aucune de moins.
      expect(section!.split('<li>').length - 1).toBe(
        TEMPORAL_CATEGORIES.length
      );
    }
  });

  it('publie l’obliquité qui définit l’écliptique d’Horizons', () => {
    expect((OBLIQUITY_RAD * 180 * 3600) / Math.PI).toBeCloseTo(84381.448, 6);
    expect(en!.body).toContain('84381.448″');
    expect(fr!.body).toContain('84381,448″');
  });

  it('ne dit pas que le mode Éducatif conserve les tailles', () => {
    expect(en!.body).toContain('enlarged teaching sizes');
    expect(fr!.body).toContain('tailles pédagogiques agrandies');
  });

  it('nomme les planètes dont les lunes sont écartées en Éducatif', () => {
    // Lu dans `educationalParentOrbitScale`, le module qui l'applique : une planète dont les
    // lunes sont écartées doit être nommée, une qui ne l'est pas ne doit pas l'être.
    const scaled = Object.entries(CELESTIAL_CONFIG.bodies).filter(
      ([, cfg]) => educationalParentOrbitScale(cfg) > 1
    );
    expect(scaled.length).toBeGreaterThan(0);
    const sentence = /Around (.*?), the moons’ distances/.exec(en!.body)![1]!;
    for (const [name, cfg] of Object.entries(CELESTIAL_CONFIG.bodies)) {
      const label =
        cfg.displayName?.en ?? name.charAt(0).toUpperCase() + name.slice(1);
      expect(sentence.includes(label), name).toBe(
        educationalParentOrbitScale(cfg) > 1
      );
    }
  });

  it('calcule la dérive de rotation des lunes presque synchrones', () => {
    const drifts = synchronousSpinDrifts(CELESTIAL_CONFIG);
    const names = drifts.map((d) => d.body);
    // Les lunes verrouillées exactement (bodies.test.ts) n'y sont pas ; celles qui dérivent, si.
    expect(names).toContain('io');
    expect(names).not.toContain('titan');
    for (const drift of drifts) {
      expect(drift.degreesPerYear).toBeGreaterThan(0);
      expect(en!.body).toContain(formatQuantity(drift.degreesPerYear, 'en'));
    }
  });

  it('ne publie la liste des corps képlériens seuls que si le résumé en contient', () => {
    // Lot 11 : chaque corps du catalogue a désormais un fichier Horizons sur la période de
    // production. Écrite pour une liste non vide, la phrase aurait publié « () ».
    const keplerOnly = summary.rows.filter(
      (r) =>
        r.provider === 'production' &&
        Object.keys(r.sources).length === 1 &&
        r.sources.kepler
    );
    expect(keplerOnly).toEqual([]);
    for (const page of [en!, fr!]) {
      expect(page.body).not.toMatch(/\(\s*\)/);
      expect(page.body).not.toMatch(
        /Keplerian bodies close to|Corps képlériens près/
      );
    }
    expect(en!.body).toContain(
      'No body in the production table (1900–2100) is positioned by them alone'
    );
    expect(fr!.body).toContain(
      'Aucun corps du tableau de production (1900–2100) n’est positionné par eux seuls'
    );

    // Un corps qui perdrait son fichier y reviendrait, nommé.
    const mutated = cloneSummary();
    const vesta = mutated.rows.find(
      (r) => r.provider === 'production' && r.body === 'vesta'
    )!;
    vesta.sources = { kepler: vesta.n };
    const [enMutated] = methodologyPages({
      citation,
      summary: mutated,
      manifest,
      config: CELESTIAL_CONFIG,
      origin: ORIGIN,
      polarCaps: [],
    });
    expect(enMutated!.body).toContain(
      'Bodies positioned by Keplerian elements alone (Vesta)'
    );
    expect(enMutated!.body).toContain('Keplerian bodies close to');
  });

  it('dit que la Terre est au barycentre Terre-Lune, comme le catalogue', () => {
    const earth = flattenBodies(CELESTIAL_CONFIG).get('earth')!;
    expect(earth.positionBody).toBeDefined();
    expect(en!.body).toContain('Earth-Moon barycentre');
  });

  it('publie TOUTES les lignes du rapport dans les tableaux détaillés', () => {
    const details = [...en!.body.matchAll(/<details[^>]*>(.*?)<\/details>/gs)]
      .map((m) => m[1]!.match(/<tr><th scope="row">/g)?.length ?? 0)
      .reduce((a, b) => a + b, 0);
    const spacecraft = new Set(
      summary.rows
        .filter((r) => r.provider === 'horizons-binary' && r.radiusKm === null)
        .map((r) => r.body)
    );
    const expected = summary.rows.filter(
      (r) =>
        r.provider !== 'production' &&
        !(r.provider === 'spk' && r.n === 0) &&
        !(r.provider === 'horizons-binary' && spacecraft.has(r.body))
    ).length;
    expect(expected).toBeGreaterThan(100);
    // Plus le tableau du témoin ΔT des époques profondes (ligne 22.10), une ligne par tranche.
    const deltaT =
      (summary.deep as { deltaT?: unknown[] } | undefined)?.deltaT?.length ?? 0;
    expect(deltaT).toBeGreaterThan(0);
    expect(details).toBe(expected + deltaT);
  });
});

describe('cohérence des sources publiées', () => {
  it('décrit exactement les hôtes que la CSP autorise', () => {
    expect(connectHosts.length).toBeGreaterThanOrEqual(4);
    expect(liveServiceMismatch(connectHosts)).toEqual({
      undescribed: [],
      unused: [],
    });
    expect(() =>
      sourcesPages({
        ...sourcesInput,
        connectHosts: [...connectHosts, 'new.example'],
      })
    ).toThrow('new.example');
    expect(
      LIVE_DATA_SERVICES.some((s) => s.name.startsWith('Open-Meteo'))
    ).toBe(true);
  });

  it('publie les fournisseurs d’événements depuis leur fiche, pas depuis une copie', () => {
    // La ligne de `/sources` est DÉRIVÉE de `src/registry/providers/` : la fiche porte l'hôte
    // déclaré dans la CSP, le texte bilingue et la date de lecture des conditions. Une copie
    // à la main dans `sourcesPage.ts` aurait fini par diverger de la fiche, sur une page
    // publiée dans deux langues.
    for (const provider of Object.values(EVENT_PROVIDERS)) {
      expect(connectHosts, provider.id).toContain(provider.host);
      // Un hôte peut servir deux produits : les aurores et les taches du Soleil viennent du même.
      const service = LIVE_DATA_SERVICES.find(
        (s) => s.host === provider.host && s.use === provider.use
      );
      expect(service, provider.id).toBeDefined();
      expect(service!.use).toBe(provider.use);
      expect(service!.terms).toBe(provider.terms);
      // La date de lecture est DANS le texte publié : une condition non datée ne se vérifie pas.
      for (const locale of ['en', 'fr'] as const)
        expect(service!.terms[locale], provider.id).toContain(
          provider.accessed
        );
      // `other` sans lien de licence voudrait dire « aucun droit accordé » (STAC 1.1.0).
      if (provider.license === 'other')
        expect(provider.licenseUrl, provider.id).toMatch(/^https:\/\//);
    }

    // Et les deux fiches arrivent bien jusqu'au texte rendu, dans les deux langues.
    for (const page of sourcesPages(sourcesInput)) {
      for (const provider of Object.values(EVENT_PROVIDERS))
        expect(page.body, `${provider.id} en ${page.locale}`).toContain(
          provider.host
        );
    }
  });

  it('range chaque corps des mentions sous la licence de son entrée de provenance', () => {
    // THIRD_PARTY_NOTICES.md (prose) et le registre products/ (données) décrivent les mêmes
    // textures : un corps déplacé d'une licence à l'autre dans l'un doit l'être dans l'autre.
    const notices = sourcesInput.notices.replace(/\r/g, '');
    const groups = notices
      .split(/\n(?=\d\. \*\*)/)
      .filter((block) => /^\d\. \*\*/.test(block))
      .map((block) => block.split(/\n\n/)[0]!);
    expect(groups.length).toBe(4);
    const surface = (body: string): TextureProvenance | undefined =>
      textures.find((t) => t.body === body && t.layer === 'surface');
    const expectations: ((t: TextureProvenance) => boolean)[] = [
      (t) => t.license === 'public-domain' && !t.illustrative,
      (t) => t.license === 'CC BY 4.0' && !t.illustrative,
      (t) => t.illustrative === true && t.license !== 'generated',
      (t) => t.license === 'generated' && t.illustrative === true,
    ];
    groups.forEach((group, index) => {
      const bodies = [...group.matchAll(/`([a-z]+)`/g)].map((m) => m[1]!);
      // Trois surfaces générées seulement depuis que Pallas a sa carte (2026-12-28).
      expect(bodies.length).toBeGreaterThanOrEqual(3);
      for (const body of bodies) {
        // Le groupe 2 cite `earth` pour dire qu'elle n'en fait PAS partie.
        if (index === 1 && body === 'earth') continue;
        const entry = surface(body);
        expect(entry, `${body} sans provenance`).toBeDefined();
        expect(
          expectations[index]!(entry!),
          `${body} dans le groupe ${index + 1}`
        ).toBe(true);
      }
    });
  });

  it('marque illustratives exactement les surfaces que l’application signale', () => {
    const illustrative = textures
      .filter((t) => t.layer === 'surface' && t.illustrative && !t.onRequest)
      .map((t) => t.body)
      .sort();
    expect(illustrative).toEqual([...ILLUSTRATIVE_SURFACES.keys()].sort());
  });

  it('ne lie que des fichiers qui existent dans le dépôt', () => {
    const targets = [
      ...sourcesInput.notices.matchAll(/\]\((?!https?:)([^)]+)\)/g),
    ].map((m) => m[1]!);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets)
      expect(existsSync(resolve(ROOT, target)), target).toBe(true);
  });

  it('lit l’image de partage dans index.html et refuse son absence', () => {
    expect(socialImage.url).toMatch(/^https:\/\//);
    expect(() =>
      socialImageFromHtml(
        indexHtml.replace('property="og:image"', 'property="x"')
      )
    ).toThrow('og:image');
  });
});

/**
 * LA RÈGLE DE LUMINOSITÉ, PUBLIÉE (2026-10-07) : la section `brightness` de `/methodology`
 * confrontée à `config/displayAlbedo.json`, la table que l'application lit. Chaque corps qui suit
 * la règle a sa ligne avec SON albédo et SON gain, chaque corps hors règle est rangé sous SA
 * raison, et rien d'autre n'y figure.
 */
describe('/methodology : la luminosité des surfaces suit la table des gains', () => {
  const nameOf = displayNameResolver(CELESTIAL_CONFIG);
  const sectionOf = (body: string): string => {
    const start = body.indexOf('id="brightness"');
    expect(start).toBeGreaterThan(-1);
    const end = body.indexOf('<h2', start);
    return body.slice(start, end === -1 ? undefined : end);
  };
  const following = albedoTable.rows.filter((r) => r.rule !== 'excluded');
  const bodies = flattenBodies(CELESTIAL_CONFIG);
  const excluded = albedoTable.rows.filter(
    (r) => r.rule === 'excluded' && bodies.get(r.body)?.kind !== 'skybox'
  );

  it.each(methodology.map((p) => [p.locale, p] as const))(
    '%s : une ligne par corps qui suit la règle, avec son albédo et son gain',
    (locale, page) => {
      const section = sectionOf(page.body);
      expect(section).toContain(
        `${formatExact(albedoTable.luminancePerAlbedo, locale)} `
      );
      const tableRows = [
        ...section.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g),
      ].flatMap((m) => m[1]!.match(/<tr>[\s\S]*?<\/tr>/g) ?? []);
      expect(tableRows).toHaveLength(following.length);
      following.forEach((r, i) => {
        const cells = [
          ...tableRows[i]!.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g),
        ].map((m) => m[1]);
        expect(cells[0]).toBe(escapeHtml(nameOf(r.body, locale)));
        expect(cells[3]).toBe(formatExact(r.albedo!, locale));
        expect(cells[4]).toBe(formatQuantity(r.gain!, locale));
      });
      expect(section).not.toContain('—');
    }
  );

  it.each(methodology.map((p) => [p.locale, p] as const))(
    '%s : chaque corps hors règle sous sa raison, une fois',
    (locale, page) => {
      const items = new Map(
        [
          ...sectionOf(page.body).matchAll(
            /<li data-exclusion="(\w+)">([\s\S]*?)<\/li>/g
          ),
        ].map((m) => [m[1]!, m[2]!])
      );
      for (const r of excluded)
        expect(items.get(r.exclusion!), r.body).toContain(
          escapeHtml(nameOf(r.body, locale))
        );
      // Les noms précèdent la raison (`<strong>`), séparés par des virgules.
      // Un corps à deux albédos porte ses deux nombres : le rapport publié, le contraste mesuré.
      for (const r of excluded.filter((x) => x.exclusion === 'twoAlbedos')) {
        const [a, b] = r.albedos!;
        const li = items.get('twoAlbedos')!;
        expect(li).toContain(
          formatQuantity(Math.max(a!, b!) / Math.min(a!, b!), locale)
        );
        expect(li).toContain(formatQuantity(r.textureFaceContrast!, locale));
      }
      const listed = [...items.values()]
        .map((li) => li.split('</strong>')[0]!.split(',').length)
        .reduce((a, b) => a + b, 0);
      expect(listed).toBe(excluded.length);
    }
  );

  it('refuse une raison sans traduction, une règle ou une source inconnues', () => {
    const base = JSON.parse(JSON.stringify(albedoTable)) as DisplayAlbedoTable;
    const withRow = (row: DisplayAlbedoTable['rows'][number]) => ({
      ...base,
      rows: [...base.rows, row],
    });
    expect(() =>
      assertPublishableAlbedoTable(
        withRow({ body: 'x', rule: 'excluded', exclusion: 'nouvelle' })
      )
    ).toThrow('code de raison');
    expect(() =>
      assertPublishableAlbedoTable(
        withRow({ body: 'x', rule: 'drapé', gain: 1 })
      )
    ).toThrow('règle inconnue');
    expect(() =>
      assertPublishableAlbedoTable(
        withRow({
          body: 'x',
          rule: 'texture',
          albedo: 0.1,
          gain: 1,
          source: { path: 'wikipedia.x', url: 'https://example.org' },
        })
      )
    ).toThrow('sans nom publiable');
    expect(() => assertPublishableAlbedoTable(base)).not.toThrow();
  });
});

describe('/methodology : la dette de relecture des traductions est DITE (ligne 22.9)', () => {
  const limitsOf = (body: string): string => {
    const start = body.indexOf('id="limits"');
    expect(start).toBeGreaterThan(-1);
    const end = body.indexOf('<h2', start);
    return body.slice(start, end === -1 ? undefined : end);
  };

  it.each(methodology.map((p) => [p.locale, p] as const))(
    '%s : chaque langue sans relecture native est nommée dans la langue de la page',
    (locale, page) => {
      expect(UNREVIEWED_TRANSLATIONS.length).toBeGreaterThan(0);
      const names = new Intl.DisplayNames([INTL_LOCALE[locale]], {
        type: 'language',
      });
      const section = limitsOf(page.body);
      for (const code of UNREVIEWED_TRANSLATIONS)
        expect(section).toContain(escapeHtml(names.of(code)!));
      expect(section).toContain('Claude');
      expect(section).not.toContain('—');
    }
  );

  it('ne déclare que des langues livrées', () => {
    for (const code of UNREVIEWED_TRANSLATIONS) expect(LOCALES).toContain(code);
  });
});

describe('/methodology : les globes sont les ellipsoïdes publiés (ligne 45.3)', () => {
  const bodies = flattenBodies(CELESTIAL_CONFIG);
  const flattened = [...bodies].filter(
    // Un corps à modèle de forme montre son MAILLAGE : l'ellipsoïde n'est que sa sphère de repli. Une forme tirée d'un article
    // n'est pas du noyau NAIF, que la phrase nomme.
    ([name, cfg]) =>
      !cfg.model &&
      !ARTICLE_SHAPES.has(name) &&
      bodyFigure(name, cfg.realData?.radiusKm) !== null
  ).length;
  const [a, , c] = publishedRadiiKm('saturn')!;
  const bodiesWord = {
    en: 'bodies',
    fr: 'corps',
    es: 'cuerpos',
    'pt-BR': 'corpos',
  };

  it.each(methodology.map((p) => [p.locale, p] as const))(
    '%s : le nombre de corps et l’aplatissement de Saturne sont ceux du code',
    (locale, page) => {
      expect(flattened).toBeGreaterThan(10);
      // Avec son mot : un nombre seul se trouve toujours ailleurs dans la page.
      expect(page.body).toContain(
        ` ${flattened} ${bodiesWord[locale as keyof typeof bodiesWord]} `
      );
      // « 9.80% » en anglais, « 9,80 % » ailleurs : l'usage typographique de chaque langue.
      const value = formatQuantity((100 * (a - c)) / a, locale);
      expect(page.body).toContain(locale === 'en' ? `${value}%` : `${value} %`);
    }
  );
});

describe('/methodology : un ellipsoïde AJUSTÉ est dit, avec ses demi-axes (ligne 45.3)', () => {
  it.each(methodology.map((p) => [p.locale, p] as const))(
    '%s : Cérès nommée avec les demi-axes de fittedFigures.json',
    (locale, page) => {
      const radii = fittedRadiiKm('ceres');
      expect(radii).not.toBeNull();
      const nameOf = displayNameResolver(CELESTIAL_CONFIG);
      expect(page.body).toContain(escapeHtml(nameOf('ceres', locale)));
      for (const r of radii!)
        expect(page.body).toContain(formatExact(r, locale));
    }
  );
});

describe('/sources : le relief dit la finesse de la SOURCE quand la grille est plus fine', () => {
  /**
   * `Olympus Mons (325 m)` se lisait comme une mesure à 325 m : c'est le pas de la grille servie
   * au niveau 7, alors que MOLA est à 128 pixels par degré, soit 462 m. La page ajoute le pas de
   * la source quand il est plus GROSSIER que celui de la grille, et se tait sinon (Tycho : la
   * source à 1024 pixels par degré est plus fine que la grille, rien à dire).
   */
  const word = { en: 'source', fr: 'source', es: 'fuente', 'pt-BR': 'fonte' };
  const marsRadiusKm =
    flattenBodies(CELESTIAL_CONFIG).get('mars')!.realData!.radiusKm!;
  const mars = JSON.parse(
    readFileSync(
      resolve(ROOT, 'public/assets/height-tiles/mars/manifest.json'),
      'utf-8'
    )
  ) as HeightManifestSummary;
  const sourcePpd = mars.coverage.find((e) => e.area)!.sourcePixelsPerDegree!;
  const sourceMetres = Math.round(
    ((2 * Math.PI * marsRadiusKm) / 360 / sourcePpd) * 1000
  );

  it.each(sources.map((p) => [p.locale, p] as const))(
    '%s : Mars dit son pas de source, la Lune se tait',
    (locale, page) => {
      const label = word[locale as keyof typeof word];
      expect(page.body).toContain(
        `Olympus Mons (325 m, ${label} ${sourceMetres} m)`
      );
      expect(page.body).toContain('Tycho (83 m)');
      expect(page.body).not.toContain(`Tycho (83 m, ${label}`);
    }
  );
});

describe('/sources : les jeux de bâtiments livrés et la méthode de l’ODbL', () => {
  /**
   * Chaque jeu de l'index livré a sa ligne (titre, licence, lecture), et la page dit que la
   * méthode est accessible (ODbL 4.6) avec la version d'Overture lue. Les jeux viennent de
   * l'index, jamais d'une liste retapée ici : un jeu ajouté sans ligne rendrait ce test rouge.
   */
  const sets = shippedBuildings();

  it('livre au moins un jeu sous ODbL, sinon la garde ne mord sur rien', () => {
    expect(sets.some((set) => set.license.includes('Open Database'))).toBe(
      true
    );
  });

  it.each(sources.map((p) => [p.locale, p] as const))(
    '%s : une ligne par jeu, sa licence, sa date de lecture et la phrase 4.6',
    (_locale, page) => {
      expect(page.body).toContain('id="buildings"');
      for (const set of sets) {
        expect(page.body).toContain(set.title);
        expect(page.body).toContain(set.licenseUrl);
        expect(page.body).toContain(set.read);
        if (set.release) expect(page.body).toContain(set.release);
      }
      expect(page.body).toContain('4.6');
    }
  );
});
