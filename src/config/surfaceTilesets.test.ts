import { readFileSync } from 'node:fs';
import { LOCALES } from '@/i18n/locales';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import {
  createDatedChooser,
  DATED_RECHECK_MS,
  DATED_SURFACE_CHAIN,
  DATED_SURFACE_TILESETS,
  DOMAIN_MAX_AGE_MS,
  cloudTilesetForSource,
  compareEdition,
  editionFor,
  REGIONAL_TILESETS,
  SURFACE_TILESETS,
  SURFACE_VARIANTS,
  tilesetForDay,
  tilesetProduct,
  type SurfaceTileset,
} from './surfaceTilesets';
import { CELESTIAL_CONFIG } from './bodies';
import { REALTIME_CLOUDS_SETTINGS } from './engine';
import {
  coversBounds,
  REGIONAL_SHORTFALL_TOLERANCE,
  regionalMaxLevel,
  regionalServedLevel,
} from '@/core/regionalImagery';
import { flattenBodies } from './catalog';
import { TILESET_PRODUCTS } from '@/registry/products';
import { TILE_PROVIDERS } from '@/registry/providers/runtimeServices';
import eoxProvider from '@/registry/providers/eox-cloudless.json';
import eoxEditions from './eoxEditions.json';
import eoxEditionYears from './eoxEditionYears.json';
import { tileServiceHost, tileUrl } from '@/core/tileUrl';
import {
  groundResolutionKm,
  oversamplingFactor,
  pixelsPerDegree,
  pyramidWidthPx,
  tileIndexAt,
} from '@/core/tilePyramid';
import { classifyTemporal } from '@/core/temporal';
import { resolveCloudSources } from '@/core/layerSource';
import { approachFloorRadiusFactor } from '@/core/surfaceApproach';
import { TEXTURE_QUALITY_PIXELS } from '@/components/systems/TextureSystem';

const ROOT = resolve(import.meta.dirname, '../..');

/**
 * TOUS les jeux, mosaïques ET couches datées (lot 48), clé lisible : les gardes ci-dessous
 * valent pour les deux, et une couche datée qui y échapperait serait le défaut habituel d'une
 * liste qu'on oublie d'étendre.
 */
const ALL_TILESETS: ReadonlyArray<[string, SurfaceTileset]> = [
  ...SURFACE_TILESETS.values(),
  ...[...DATED_SURFACE_CHAIN.values()].flat(),
  ...[...SURFACE_VARIANTS.values()].flatMap((variants) =>
    [...variants.values()].flat()
  ),
  ...[...REGIONAL_TILESETS.values()].flatMap((entries) =>
    entries.map((regional) => regional.tileset)
  ),
].map((tileset) => [`${tileset.body} (${tileset.id})`, tileset]);

/** Le cache de carreaux d'un serveur ArcGIS (l'USGS), en Web Mercator. */
const isArcgisCache = (template: string) =>
  template.endsWith('/MapServer/tile/{TileMatrix}/{TileRow}/{TileCol}');

/** Un gabarit WMS (lot 53, pas 4) : une emprise par requête, pas un chemin WMTS. */
const isWms = (template: string): boolean => template.includes('SERVICE=WMS');

/**
 * Finesse de la texture de surface LIVRÉE d'un corps, en pixels sur 360°, au meilleur palier
 * que le catalogue déclare. C'est la forme la plus EXIGEANTE de la comparaison : à l'exécution
 * le profil mobile plafonne à 2k (`CelestialObject.shippedSurfaceWidthPx`), donc un jeu de
 * tuiles qui bat le palier maximal bat aussi tous les autres.
 */
function shippedSurfaceWidthPx(body: string): number {
  const cfg = new Map([...flattenBodies(CELESTIAL_CONFIG)]).get(body);
  const tiers = cfg?.textureResolutions?.surface ?? [];
  return Math.max(0, ...tiers.map((tier) => TEXTURE_QUALITY_PIXELS[tier] ?? 0));
}

/**
 * LA FICHE DOIT SUFFIRE, ET ELLE DOIT ÊTRE VRAIE.
 *
 * Le moteur d'imagerie ne connaît aucun nom de corps : tout ce qu'il fait vient de ces fiches.
 * Une valeur fausse ici n'échoue donc pas, elle produit des requêtes vers le mauvais endroit
 * (ou, pour un niveau maximal trop haut, vers des adresses que Trek refuse sans en-tête CORS).
 * Ce fichier confronte chaque champ à une autorité extérieure à lui : le catalogue, le registre
 * des fournisseurs, la CSP servie.
 */
describe('fiches de jeux de tuiles', () => {
  it('expose exactement les fiches du registre, une mosaïque et une CHAÎNE de couches datées par corps', () => {
    expect(ALL_TILESETS.length).toBe(TILESET_PRODUCTS.length);
    expect(SURFACE_TILESETS.size).toBeGreaterThan(0);
    for (const product of TILESET_PRODUCTS) {
      const found = product.regional
        ? REGIONAL_TILESETS.get(product.body)?.find(
            (entry) => entry.tileset.id === product.id
          )?.tileset
        : product.variant
          ? SURFACE_VARIANTS.get(product.body)
              ?.get(product.variant)
              ?.find((t) => t.edition === product.edition)
          : product.service.time
            ? DATED_SURFACE_CHAIN.get(product.body)?.find(
                (t) => t.id === product.id
              )
            : SURFACE_TILESETS.get(product.body);
      // Deux fiches au même rôle sur un corps s'écraseraient en silence : une seule gagne.
      expect(found?.id, product.id).toBe(product.id);
    }
    // Plusieurs fiches au même fond ne se départagent que par leur ÉDITION (lot 50) : deux
    // fiches sans année, ou à la même année, s'écraseraient.
    for (const variants of SURFACE_VARIANTS.values())
      for (const [variant, editions] of variants) {
        if (editions.length === 1) continue;
        const years = editions.map((t) => t.edition);
        expect(years.every(Number.isInteger), variant).toBe(true);
        expect(new Set(years).size, variant).toBe(years.length);
      }
    // Un fond de rechange se choisit À LA PLACE de la mosaïque : sans elle, rien à remplacer.
    for (const body of SURFACE_VARIANTS.keys())
      expect(SURFACE_TILESETS.has(body), body).toBe(true);
    // Une couche datée retombe sur la MOSAÏQUE de son corps pour tout jour non publié : sans
    // mosaïque, ce repli n'existerait pas.
    for (const body of DATED_SURFACE_TILESETS.keys())
      expect(SURFACE_TILESETS.has(body), body).toBe(true);
  });

  it('ne recouvre que des corps du catalogue, dont le rayon est publié', () => {
    const radii = new Map(
      [...flattenBodies(CELESTIAL_CONFIG)].map(([name, cfg]) => [
        name,
        cfg.realData?.radiusKm,
      ])
    );
    for (const [, { body }] of ALL_TILESETS) {
      expect(radii.has(body), `${body} absent du catalogue`).toBe(true);
      // Sans rayon publié, le moteur ne saurait convertir ni altitude ni résolution au sol.
      expect(radii.get(body), `${body} sans rayon publié`).toBeGreaterThan(0);
    }
  });

  it('sert, à son niveau maximal, plus fin que la texture livrée du corps', () => {
    // LA RAISON D'ÊTRE D'UNE FICHE, et elle se vérifie ici plutôt qu'à l'écran. Le moteur
    // refuse de peindre un niveau plus grossier que la texture du catalogue (défaut 3 de la
    // phase 9C, mesuré à 1 541 km sur la Lune) : une fiche dont le niveau MAXIMAL n'améliore
    // rien ne peindrait donc jamais rien, sans erreur et sans un mot. C'est exactement le
    // piège qu'un corps ajouté par une fiche seule doit rencontrer ici, et pas en production.
    for (const [label, tileset] of ALL_TILESETS) {
      const body = tileset.body;
      const shippedPx = shippedSurfaceWidthPx(body);
      expect(
        shippedPx,
        `${body} sans texture de surface livrée`
      ).toBeGreaterThan(0);
      expect(
        pyramidWidthPx(tileset.maxLevel, tileset.matrix),
        `${label} : le niveau maximal n’améliore pas la texture livrée`
      ).toBeGreaterThan(shippedPx);
    }
  });

  it('cite un fournisseur du registre, dont l’hôte est bien celui du gabarit', () => {
    for (const [body, tileset] of ALL_TILESETS) {
      const provider = (TILE_PROVIDERS as Record<string, { host: string }>)[
        tileset.providerId
      ];
      expect(
        provider,
        `${body} : fournisseur ${tileset.providerId}`
      ).toBeTruthy();
      expect(tileServiceHost(tileset.service)).toBe(provider!.host);
    }
  });

  it('déclare le même format que l’extension de son gabarit', () => {
    // DEUX SOURCES POUR LA MÊME CHOSE, donc un croisement. Le champ `format` de la fiche n'est
    // consommé NULLE PART : ce qui décide vraiment du type servi est l'extension du gabarit, que
    // `core/tileUrl.ts` recopie telle quelle. Une fiche qui annoncerait `image/jpeg` avec un
    // gabarit en `.png` fonctionnerait donc parfaitement tout en mentant dans sa provenance.
    //
    // Ce n'est pas théorique : les couches de Trek mêlent les deux (la Lune, Mars, Mercure et
    // Cérès servent du JPEG, Vénus du PNG), et l'adresse composée à la main en `.jpg` pour une
    // couche PNG a réellement rendu 404 au lot 27.
    // GIBS écrit `.jpeg` là où Trek écrit `.jpg` (capabilities lues le 2026-10-12) : les deux
    // désignent du JPEG, et le gabarit se RECOPIE, il ne se normalise pas.
    const EXTENSIONS: Record<string, string[]> = {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    };
    expect(TILESET_PRODUCTS.length).toBeGreaterThan(0);
    for (const product of TILESET_PRODUCTS) {
      const expected = EXTENSIONS[product.service.format];
      expect(expected, `${product.id} : format inconnu`).toBeDefined();
      // Un cache ArcGIS n'écrit pas d'extension : JPEG dans la couverture, PNG vide en dehors.
      if (isArcgisCache(product.service.template)) {
        expect(product.service.webMercator, product.id).toBeDefined();
        continue;
      }
      // Un WMS déclare son format dans `FORMAT=`, pas dans une extension.
      if (isWms(product.service.template)) {
        expect(product.service.template, product.id).toContain(
          `FORMAT=${product.service.format}`
        );
        continue;
      }
      expect(
        expected!.some((ext) => product.service.template.endsWith(ext)),
        `${product.id} déclare ${product.service.format} mais son gabarit finit par ` +
          `« ${product.service.template.slice(-4)} »`
      ).toBe(true);
    }
  });

  it('ordonne les jetons du gabarit comme WMTS les publie', () => {
    // Trouvé en falsifiant : intervertir `{TileRow}` et `{TileCol}` dans la fiche passait tous
    // les autres tests. L'application émettrait alors des adresses VALIDES montrant un autre
    // endroit du corps, ce que ni une erreur ni un 404 ne signaleraient. Le gabarit se recopie
    // des capacités, et cet ordre — niveau, LIGNE, colonne — est celui du RESTful WMTS.
    for (const [body, tileset] of ALL_TILESETS) {
      // Un WMS se demande par EMPRISE, en EPSG:4326 et dans l'ordre latitude puis longitude
      // qu'impose WMS 1.3.0 pour ce système : intervertir montrerait un autre endroit, sans
      // erreur ni 404, exactement comme des lignes et colonnes interverties.
      if (isWms(tileset.service.template)) {
        expect(tileset.service.template, body).toContain('VERSION=1.3.0');
        expect(tileset.service.template, body).toContain('CRS=EPSG:4326');
        expect(tileset.service.template, body).toContain(
          'BBOX={South},{West},{North},{East}'
        );
        continue;
      }
      expect(tileset.service.template, body).toContain(
        '{TileMatrix}/{TileRow}/{TileCol}'
      );
      // Un cache ArcGIS n'a ni style ni jeu de matrices dans son adresse. Son WMTS en a, mais il répond 400 SANS
      // CORS hors couverture (lu le 2026-12-30), que le navigateur prend pour une panne ; `/tile/` rend un vrai 404.
      if (isArcgisCache(tileset.service.template)) continue;
      // Trek publie un jeton `{Style}` ; GIBS écrit son style (`default`) en dur dans le chemin.
      // Les deux sont recopiés des capacités : ce qui compte est que le style DÉCLARÉ soit
      // celui que l'adresse emploie.
      const template = tileset.service.template;
      expect(
        template.includes('{Style}') ||
          template.includes(`/${tileset.service.style}/`),
        `${body} : ni jeton {Style}, ni style « ${tileset.service.style} » dans le chemin`
      ).toBe(true);
      expect(tileset.service.template, body).toContain('{TileMatrixSet}');
    }
  });

  it('affiche le crédit que les conditions de son fournisseur exigent', () => {
    // NASA : « NASA should be acknowledged as the source of the material », lu à la source le
    // 2026-09-21. EOX (lot 48) : son attribution EXACTE, « displayed legibly and in proximity
    // to the usage », lue le 2026-10-13 ; c'est le crédit du bandeau qui la porte à l'écran.
    // Un crédit vide ou tronqué rendrait l'usage non conforme, en silence.
    for (const [body, tileset] of ALL_TILESETS) {
      expect(tileset.credit.length, body).toBeGreaterThan(0);
      const provider =
        TILE_PROVIDERS[tileset.providerId as keyof typeof TILE_PROVIDERS];
      if (provider.publisher.includes('NASA'))
        expect(tileset.credit, body).toMatch(/NASA/);
      else expect(tileset.credit, body).toContain(provider.attribution);
    }
  });

  it('décrit une campagne passée, bornée et ordonnée', () => {
    const now = Date.now();
    for (const [body, tileset] of SURFACE_TILESETS) {
      expect(Number.isFinite(tileset.acquired.from), body).toBe(true);
      expect(Number.isFinite(tileset.acquired.to), body).toBe(true);
      expect(tileset.acquired.from, body).toBeLessThan(tileset.acquired.to);
      expect(tileset.acquired.to, body).toBeLessThan(now);
    }
  });

  it('une couche datée commence dans le passé, et la chaîne d’un corps finit sur une couche EN COURS', () => {
    // STAC : une fin `null` veut dire « en cours ». La fiche ne recopie pas le dernier jour
    // publié, qui change chaque jour : il se lit à l'exécution (`core/timeDomain.ts`). Une couche dont
    // la source s'est ARRÊTÉE (Suomi NPP, le 2026-11-02) a une fin ; la chaîne, elle, ne peut pas s'arrêter.
    for (const [body, chain] of DATED_SURFACE_CHAIN) {
      for (const tileset of chain)
        expect(tileset.acquired.from, tileset.id).toBeLessThan(Date.now());
      expect(chain.at(-1)!.acquired.to, body).toBe(Number.POSITIVE_INFINITY);
      expect(
        chain.some((t) => t.acquired.to === Number.POSITIVE_INFINITY),
        body
      ).toBe(true);
    }
    // Suomi NPP : la NOAA a cessé de le distribuer le 2026-11-02, la fiche le dit.
    const snpp = DATED_SURFACE_CHAIN.get('earth')!.find((t) =>
      t.id.includes('snpp')
    )!;
    expect(new Date(snpp.acquired.to).toISOString().slice(0, 10)).toBe(
      '2026-11-02'
    );
  });
});

/**
 * La fiche du FOURNISSEUR déclare la couverture temporelle du SERVICE, celle du PRODUIT la
 * campagne d'une mosaïque : deux choses différentes qui coïncident tant qu'un service ne sert
 * qu'un jeu. Recopier l'une dans l'autre serait la divergence habituelle, donc on vérifie que
 * la première ENVELOPPE bien les secondes — même règle que `horizons-binary` face au manifeste.
 */
describe('couverture déclarée par le fournisseur', () => {
  it('déclare EXACTEMENT l’union des campagnes qu’il sert, ni plus ni moins', () => {
    // Le contrôle ne portait que dans UN sens : une fiche hors bornes rougissait, une borne
    // devenue trop large ne disait rien. La valeur était donc maintenue à la main, et elle l'a
    // été : le lot 27 a dû l'étendre pour Cérès. Une valeur qu'on entretient est une valeur qui
    // dérive, alors elle est désormais DÉRIVÉE et vérifiée des deux côtés.
    for (const [id, provider] of Object.entries(TILE_PROVIDERS)) {
      const [from, to] = provider.extent.temporal.interval[0]!;
      const own = ALL_TILESETS.map(([, t]) => t).filter(
        (t) => t.providerId === id
      );
      expect(own.length, `${id} ne sert aucun jeu de tuiles`).toBeGreaterThan(
        0
      );

      const union = {
        from: Math.min(...own.map((t) => t.acquired.from)),
        to: Math.max(...own.map((t) => t.acquired.to)),
      };
      expect(
        from === null ? -Infinity : Date.parse(from),
        `${id} : début déclaré ${from}, union des campagnes ` +
          `${new Date(union.from).toISOString()}`
      ).toBe(union.from);
      expect(
        to === null ? Infinity : Date.parse(to),
        `${id} : fin déclarée ${to}, union des campagnes ` +
          // Infini : une couche datée en cours, que seule une fin `null` décrit.
          `${Number.isFinite(union.to) ? new Date(union.to).toISOString() : 'en cours'}`
      ).toBe(union.to);
    }
  });
});

describe('ce que la fiche fait produire au moteur', () => {
  const moon = SURFACE_TILESETS.get('moon');

  it('adresse une tuile réelle au niveau maximal déclaré', () => {
    expect(moon).toBeTruthy();
    const index = tileIndexAt(moon!.maxLevel, 0, 0, moon!.matrix);
    expect(() => tileUrl(moon!.service, index)).not.toThrow();
    expect(tileUrl(moon!.service, index)).toContain(`/${moon!.maxLevel}/`);
  });

  it('sert 83 m/px au niveau maximal, et le déclare sur-échantillonné', () => {
    const radiusKm = 1737.4;
    expect(
      groundResolutionKm(moon!.maxLevel, radiusKm, moon!.matrix) * 1000
    ).toBeCloseTo(83.286, 3);
    // Ce que le bandeau doit dire : la mosaïque est publiée à 303 px/degré, le niveau 8
    // l'agrandit de 1,20. Se taire afficherait une finesse que la source n'a pas.
    expect(
      oversamplingFactor(
        moon!.maxLevel,
        moon!.publishedPixelsPerDegree,
        moon!.matrix
      )
    ).toBeGreaterThan(1);
  });

  it('se classe « observé » quelle que soit la date de la scène', () => {
    // Une mosaïque ne décrit pas la date de la scène mais la surface : elle reste une mesure,
    // passée, y compris pour une scène en 2050 ou en 1610.
    const product = tilesetProduct(moon!);
    const now = new Date('2026-09-21T00:00:00Z');
    for (const iso of ['1610-01-07', '2026-09-21', '2050-01-01']) {
      expect(
        classifyTemporal(product, new Date(`${iso}T00:00:00Z`), now).category,
        iso
      ).toBe('observed');
    }
  });
});

/**
 * MARS : LA PREUVE DE GÉNÉRICITÉ (lot 9, phase 9E).
 *
 * Ce corps a été ajouté par une FICHE et rien d'autre : aucun fichier de
 * `src/components/surface/`, de `src/core/tile*.ts` ni `src/ui/surfacePanel.ts` n'a changé. Ce
 * bloc confronte donc la fiche aux chiffres que le moteur en dérivera, et il dit surtout ce qui
 * DIFFÈRE de la Lune, parce que c'est là qu'un moteur trop accommodant se serait trahi :
 * la matrice s'arrête au niveau 7 et non 8, et le niveau servi reste PLUS GROSSIER que la
 * mosaïque publiée, là où la Lune l'agrandit de 1,20.
 */
describe('ce que la fiche de Mars fait produire au moteur', () => {
  const mars = SURFACE_TILESETS.get('mars');
  /** Rayon PUBLIÉ lu dans le catalogue, comme `ui/surfacePanel.ts` le lit pour le moteur. */
  const radiusKm = new Map([...flattenBodies(CELESTIAL_CONFIG)]).get('mars')!
    .realData!.radiusKm!;

  it('sert 325 m/px au niveau maximal, contre 2,6 km/px pour la texture livrée', () => {
    expect(mars).toBeTruthy();
    expect(mars!.maxLevel).toBe(7);
    const servedM = groundResolutionKm(mars!.maxLevel, radiusKm, mars!.matrix) * 1000; // prettier-ignore
    expect(servedM).toBeCloseTo(324.96, 2);
    // La texture 8k du catalogue, par la même identité `2πr / W`.
    const shippedM = ((2 * Math.PI * radiusKm) / 8192) * 1000;
    expect(shippedM).toBeCloseTo(2599.7, 1);
    expect(shippedM / servedM).toBeCloseTo(8, 2);
  });

  it('ne sur-échantillonne PAS la mosaïque publiée, contrairement à la Lune', () => {
    // 182,04 px/degré servis au niveau 7 contre 256 publiés : le niveau maximal de Trek reste
    // en deçà de la source. Le bandeau se tait alors, et c'est le comportement attendu — il ne
    // parle d'agrandissement que lorsqu'il y en a un (`ui/surfacePanel.ts`, `oversampling > 1`).
    const factor = oversamplingFactor(
      mars!.maxLevel,
      mars!.publishedPixelsPerDegree,
      mars!.matrix
    );
    expect(factor).toBeCloseTo(0.711, 3);
    expect(factor).toBeLessThan(1);
    expect(
      oversamplingFactor(
        SURFACE_TILESETS.get('moon')!.maxLevel,
        SURFACE_TILESETS.get('moon')!.publishedPixelsPerDegree,
        SURFACE_TILESETS.get('moon')!.matrix
      ),
      'la Lune, elle, agrandit sa mosaïque'
    ).toBeGreaterThan(1);
  });

  it('fait tomber le plancher d’approche de 249,7 à 31,2 km', () => {
    // Même formule qu'en 9B, inchangée : `1 + budget × 2π / largeur`. La fiche ne fait que lui
    // donner une largeur huit fois plus grande, et c'est tout ce que 9E ajoute au moteur.
    const withTexture = approachFloorRadiusFactor(8192);
    const withTiles = approachFloorRadiusFactor(
      pyramidWidthPx(mars!.maxLevel, mars!.matrix)
    );
    expect(radiusKm * (withTexture - 1)).toBeCloseTo(249.7, 1);
    expect(radiusKm * (withTiles - 1)).toBeCloseTo(31.2, 1);
  });

  it('ne peint qu’à partir du niveau 5, le 4 valant exactement la texture livrée', () => {
    // Le refus du moteur est `largeur <= texture livrée`, donc une ÉGALITÉ est refusée : au
    // niveau 4 la mosaïque vaut 8 192 px comme la texture 8k, et la recouvrir n'apporterait
    // rien. C'est la borne basse réelle de cette fiche, mesurable sans lancer le moteur.
    expect(pyramidWidthPx(4, mars!.matrix)).toBe(8192);
    expect(pyramidWidthPx(5, mars!.matrix)).toBe(16384);
    expect(groundResolutionKm(5, radiusKm, mars!.matrix)).toBeCloseTo(1.3, 3);
  });

  it('adresse une tuile réelle au niveau maximal, et refuse la ligne d’après', () => {
    // La matrice du niveau 7 a 128 lignes (Trek en publie 256 pour la Lune, qui va au 8) :
    // la ligne 128 répond 404 SANS en-tête CORS, donc `tileUrl` doit refuser avant d'émettre.
    expect(() =>
      tileUrl(mars!.service, { level: 7, row: 127, column: 255 })
    ).not.toThrow();
    expect(() =>
      tileUrl(mars!.service, { level: 7, row: 128, column: 0 })
    ).toThrow(/hors matrice/);
  });
});

/**
 * L'hôte est déclaré en QUATRE endroits (CSP `connect-src` et `img-src`, `LIVE_DATA_SERVICES`,
 * fiche de fournisseur, `privacy.html` dans CHAQUE langue). Les deux premiers et la fiche
 * sont croisés par `core/gibsLegend.test.ts` et `seo/docPages.test.ts` ; la page de
 * confidentialité l'est par `config/privacyDisclosure.test.ts`, mais par suffixe et sur la seule
 * CSP. On ajoute ici le lien direct fiche → page, dans CHAQUE langue.
 *
 * LE NOMBRE ÉTAIT ÉCRIT « 2 » À LA MAIN, et le lot 35 l'a fait tomber en portant la page de
 * deux langues à quatre. C'est précisément ce que ce lot corrige ailleurs : un nombre qu'on
 * entretient n'est pas une garde. Il se DÉRIVE désormais de `LOCALES`.
 */
describe('divulgation de l’hôte des tuiles', () => {
  const privacy = readFileSync(resolve(ROOT, 'public/privacy.html'), 'utf8');

  it('nomme l’hôte dans la page de confidentialité, une fois par langue', () => {
    for (const provider of Object.values(TILE_PROVIDERS)) {
      const occurrences = privacy.split(provider.host).length - 1;
      expect(occurrences, `${provider.host} dans privacy.html`).toBe(
        LOCALES.length
      );
    }
  });
});

/**
 * LA COUCHE DATÉE DE LA TERRE (lot 48) : VIIRS SNPP True Color, un jour par image.
 *
 * Trois choses que ni une capture ni une erreur ne montreraient : le jour est bien écrit dans
 * l'adresse, un gabarit dont le jour n'a PAS été résolu est refusé avant d'émettre (GIBS rend
 * alors 404 sans CORS), et la réponse DescribeDomains interrogée est celle de la MÊME couche,
 * au même jeu de matrices, que les tuiles.
 */
describe('la couche datée de la Terre', () => {
  const viirs = DATED_SURFACE_TILESETS.get('earth');

  it('existe, et va plus loin que la mosaïque Blue Marble', () => {
    expect(viirs).toBeTruthy();
    expect(viirs!.maxLevel).toBe(8);
    expect(pyramidWidthPx(viirs!.maxLevel, viirs!.matrix)).toBeGreaterThan(
      pyramidWidthPx(
        SURFACE_TILESETS.get('earth')!.maxLevel,
        SURFACE_TILESETS.get('earth')!.matrix
      )
    );
  });

  it('écrit le jour figé dans l’adresse, et ne décrit plus que ce jour', () => {
    const day = tilesetForDay(viirs!, '2026-10-11');
    const url = tileUrl(day.service, { level: 8, row: 40, column: 150 });
    expect(url).toBe(
      'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/2026-10-11/250m/8/40/150.jpeg'
    );
    expect(day.day).toBe('2026-10-11');
    expect(new Date(day.acquired.from).toISOString()).toBe(
      '2026-10-11T00:00:00.000Z'
    );
    expect(new Date(day.acquired.to).toISOString()).toBe(
      '2026-10-11T23:59:59.000Z'
    );
    // Le jour du produit est celui de l'image : à la scène du même jour, c'est une mesure.
    expect(
      classifyTemporal(
        tilesetProduct(day),
        new Date('2026-10-11T12:00:00Z'),
        new Date('2026-10-12T12:00:00Z')
      ).category
    ).toBe('observed');
  });

  it('refuse d’émettre tant que le jour n’est pas résolu', () => {
    expect(() =>
      tileUrl(viirs!.service, { level: 3, row: 1, column: 4 })
    ).toThrow(/\{Time\}/);
  });

  it('interroge les jours publiés de la MÊME couche, au même jeu de matrices', () => {
    const layer = /\/best\/([^/]+)\/default\//.exec(
      viirs!.service.template
    )![1];
    expect(viirs!.domainsUrl).toBe(
      `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/1.0.0/${layer}/default/${viirs!.service.tileMatrixSet}/all/all.xml`
    );
  });

  it('déclare la finesse du CAPTEUR, 375 m, et non celle de la pyramide', () => {
    // « The sensor resolution is 750 m and 375 m (M Bands are 750 m, I Bands are 375 m),
    // imagery resolution is 250 m » (description de la couche, lue le 2026-10-12). La bande
    // rouge I1 est à 375 m : c'est la finesse publiée, convertie au rayon du catalogue. Le
    // bandeau dira donc qu'au niveau 8 la pyramide l'agrandit.
    const radiusKm = new Map([...flattenBodies(CELESTIAL_CONFIG)]).get('earth')!
      .realData!.radiusKm!;
    const kmPerDegree = (2 * Math.PI * radiusKm) / 360;
    expect(viirs!.publishedPixelsPerDegree).toBeCloseTo(kmPerDegree / 0.375, 1);
    expect(
      oversamplingFactor(
        viirs!.maxLevel,
        viirs!.publishedPixelsPerDegree,
        viirs!.matrix
      )
    ).toBeGreaterThan(1);
  });
});

/**
 * LE CHOIX, IMAGE APRÈS IMAGE (lot 48) : mosaïque ou couche datée, et jamais un jour non lu.
 * Doublures injectées : horloge, date de la scène et réseau.
 */
const NOAA21 = DATED_SURFACE_CHAIN.get('earth')!.find((t) =>
  t.id.includes('noaa21')
)!;

describe('choix entre la mosaïque et la couche datée', () => {
  const DOMAINS =
    '<Domain>2015-11-24/2022-07-27/P1D,2022-08-10/2026-10-12/P1D</Domain>';

  function setup(fetchText: (url: string) => Promise<string>) {
    let t = 0;
    let date = new Date('2026-10-11T12:00:00Z');
    const warnings: string[] = [];
    const choose = createDatedChooser({
      date: () => date,
      now: () => t,
      fetchText,
      warn: (m) => warnings.push(m),
      // Une couche seule (NOAA-21, sans dernière journée) : ces cas décrivent le choix d'UNE couche ; la
      // chaîne de plusieurs couches a ses propres cas plus bas.
      chain: new Map([['earth', [NOAA21]]]),
    });
    return {
      choose,
      warnings,
      advance: (ms: number) => (t += ms),
      setDate: (iso: string) => (date = new Date(iso)),
    };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const blueMarble = SURFACE_TILESETS.get('earth')!;

  it('réglage éteint : la mosaïque, et rien n’est demandé', () => {
    const fetchText = vi.fn(async () => DOMAINS);
    const { choose } = setup(fetchText);
    expect(choose('earth', 'mosaic')).toBe(blueMarble);
    expect(fetchText).not.toHaveBeenCalled();
    // Un corps sans couche datée reste sur sa mosaïque, réglage allumé ou non.
    expect(choose('moon', 'daily')).toBe(SURFACE_TILESETS.get('moon'));
  });

  it('la mosaïque tant que les jours ne sont pas lus, puis le jour de la scène, même objet', async () => {
    const fetchText = vi.fn(async () => DOMAINS);
    const { choose, advance } = setup(fetchText);
    expect(choose('earth', 'daily')).toBe(blueMarble);
    await flush();
    const first = choose('earth', 'daily');
    expect(first?.day).toBe('2026-10-11');
    advance(DATED_RECHECK_MS + 1);
    // Le moteur compare par IDENTITÉ : un objet neuf à chaque image changerait de génération.
    expect(choose('earth', 'daily')).toBe(first);
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it('un jour dans un TROU rend la mosaïque, jamais un jour voisin', async () => {
    const { choose, advance, setDate } = setup(async () => DOMAINS);
    choose('earth', 'daily');
    await flush();
    setDate('2022-08-01T12:00:00Z');
    advance(DATED_RECHECK_MS + 1);
    expect(choose('earth', 'daily')).toBe(blueMarble);
  });

  it('ne relit la date qu’à sa cadence, puis suit le jour', async () => {
    const { choose, advance, setDate } = setup(async () => DOMAINS);
    choose('earth', 'daily');
    await flush();
    expect(choose('earth', 'daily')?.day).toBe('2026-10-11');
    setDate('2026-10-10T12:00:00Z');
    advance(DATED_RECHECK_MS - 1);
    expect(choose('earth', 'daily')?.day).toBe('2026-10-11');
    advance(2);
    expect(choose('earth', 'daily')?.day).toBe('2026-10-10');
  });

  it('une lecture ratée laisse la mosaïque, le dit, et se retente une heure plus tard', async () => {
    const fetchText = vi
      .fn<(url: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue(DOMAINS);
    const { choose, warnings, advance } = setup(fetchText);
    choose('earth', 'daily');
    await flush();
    expect(choose('earth', 'daily')).toBe(blueMarble);
    expect(warnings).toHaveLength(1);
    advance(DOMAIN_MAX_AGE_MS - 1);
    choose('earth', 'daily');
    expect(fetchText).toHaveBeenCalledTimes(1);
    advance(2);
    choose('earth', 'daily');
    expect(fetchText).toHaveBeenCalledTimes(2);
    await flush();
    advance(DATED_RECHECK_MS + 1);
    expect(choose('earth', 'daily')?.day).toBe('2026-10-11');
  });
});

/**
 * LA CHAÎNE DES COUCHES DATÉES DE LA TERRE (GAL-EARTH-DETAIL-001) : Suomi NPP jusqu'à son dernier jour SAIN, puis
 * NOAA-21, puis NOAA-20. Les dimensions publiées sont celles que GIBS a rendues le 2026-11-24.
 */
describe('la chaîne VIIRS du jour de la Terre', () => {
  const SNPP =
    '<Domain>2015-11-24/2022-07-27/P1D,2022-08-10/2026-11-02/P1D</Domain>';
  const N21 =
    '<Domain>2023-02-10/2023-02-23/P1D,2023-02-25/2026-11-24/P1D</Domain>';
  const N20 = '<Domain>2018-01-05/2026-11-24/P1D</Domain>';
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const blueMarble = SURFACE_TILESETS.get('earth')!;

  function setup(
    day: string,
    answers: Record<string, string | Promise<string>> = {}
  ) {
    let t = 0;
    let date = new Date(`${day}T12:00:00Z`);
    const choose = createDatedChooser({
      date: () => date,
      now: () => t,
      fetchText: async (url) => {
        const key = url.includes('NOAA21')
          ? 'n21'
          : url.includes('NOAA20')
            ? 'n20'
            : 'snpp';
        const fixed = { snpp: SNPP, n21: N21, n20: N20 }[key];
        return answers[key] ?? fixed;
      },
    });
    return {
      choose,
      setDate: (iso: string) => (date = new Date(`${iso}T12:00:00Z`)),
      advance: (ms: number) => (t += ms),
    };
  }

  it('NOAA-21 prend le relais de Suomi NPP après son arrêt : la Terre du jour ne retombe plus sur Blue Marble', async () => {
    const { choose } = setup('2026-11-20');
    expect(choose('earth', 'daily')).toBe(blueMarble);
    await flush();
    const picked = choose('earth', 'daily');
    expect(picked?.id).toBe(
      'earth-gibs-viirs-noaa21-truecolor-250m@2026-11-20'
    );
    expect(picked?.service.template).toContain('VIIRS_NOAA21_');
    expect(picked?.service.template).toContain('/2026-11-20/');
  });

  it('Suomi NPP reste la source des jours sains (jusqu’au 2026-10-02), NOAA-21 au-delà même si SNPP publie encore', async () => {
    const early = setup('2026-10-02');
    early.choose('earth', 'daily');
    await flush();
    expect(early.choose('earth', 'daily')?.id).toBe(
      'earth-gibs-viirs-snpp-truecolor-250m@2026-10-02'
    );
    // Le 2026-10-11 SNPP publie encore, mais dégradé : la chaîne l'écarte.
    const late = setup('2026-10-11');
    late.choose('earth', 'daily');
    await flush();
    expect(late.choose('earth', 'daily')?.id).toBe(
      'earth-gibs-viirs-noaa21-truecolor-250m@2026-10-11'
    );
  });

  it('NOAA-20 couvre ce que NOAA-21 ne publie pas (avant 2023-02-10, ou un trou)', async () => {
    const { choose, setDate, advance } = setup('2020-06-15');
    choose('earth', 'daily');
    await flush();
    // 2020 : SNPP publie (jour sain), c'est lui.
    expect(choose('earth', 'daily')?.id).toContain('snpp');
    // Un trou de SNPP (2022-08-01) avant NOAA-21 : NOAA-20 le comble.
    setDate('2022-08-01');
    advance(1000);
    expect(choose('earth', 'daily')?.id).toBe(
      'earth-gibs-viirs-noaa20-truecolor-250m@2022-08-01'
    );
    // Un jour publié par personne : la mosaïque, jamais un jour voisin.
    setDate('2016-01-01');
    advance(1000);
    expect(choose('earth', 'daily')?.id).toContain('snpp');
    setDate('2010-01-01');
    advance(1000);
    expect(choose('earth', 'daily')).toBe(blueMarble);
  });

  it('une couche encore en lecture arrête le choix : jamais une image moins bonne qui change à l’arrivée de la meilleure', async () => {
    let release!: (xml: string) => void;
    const slowSnpp = new Promise<string>((resolve) => (release = resolve));
    const { choose, advance } = setup('2026-09-20', { snpp: slowSnpp });
    choose('earth', 'daily');
    await flush();
    // NOAA-21 et NOAA-20 sont lus, SNPP (prioritaire) non : la mosaïque, pas NOAA-21.
    expect(choose('earth', 'daily')).toBe(blueMarble);
    release(SNPP);
    await flush();
    advance(1000);
    expect(choose('earth', 'daily')?.id).toContain('snpp');
  });

  it('une lecture ratée de la couche prioritaire est sautée : la suivante sert', async () => {
    let t = 0;
    const choose = createDatedChooser({
      date: () => new Date('2026-11-20T12:00:00Z'),
      now: () => t,
      warn: () => undefined,
      fetchText: async (url) => {
        if (url.includes('SNPP')) throw new Error('réseau');
        return url.includes('NOAA21') ? N21 : N20;
      },
    });
    choose('earth', 'daily');
    await flush();
    t += 1000;
    expect(choose('earth', 'daily')?.id).toContain('noaa21');
  });

  it('chaque couche de la chaîne dit son satellite sur le bandeau, sur la même grille de 250 m', () => {
    const chain = DATED_SURFACE_CHAIN.get('earth')!;
    expect(chain.map((t) => t.mission)).toEqual([
      'Suomi NPP',
      'NOAA-21',
      'NOAA-20',
    ]);
    for (const tileset of chain) {
      expect(tileset.service.tileMatrixSet).toBe('250m');
      expect(tileset.maxLevel).toBe(8);
      expect(tileset.domainsUrl).toContain(
        tileset.service.template.match(
          /VIIRS_\w+_CorrectedReflectance_TrueColor/
        )![0]
      );
    }
  });
});

describe('le fond de loin : la dernière journée finie', () => {
  const NOW = new Date('2026-12-23T10:15:00Z');

  /** Chaque couche publie le jour en cours, comme GIBS le fait dès la première orbite. */
  async function chooserAt(scene: Date) {
    let t = 0;
    const choose = createDatedChooser({
      date: () => scene,
      today: () => NOW,
      now: () => t,
      fetchText: async () => '<Domain>2023-02-10/2026-12-23/P1D</Domain>',
    });
    choose('earth', 'latest');
    await new Promise((resolve) => setTimeout(resolve, 0));
    t += DATED_RECHECK_MS + 1;
    return choose;
  }

  it('ne peint pas le jour en cours, que la couche publie pourtant ; le choix du visiteur, lui, le garde', async () => {
    const choose = await chooserAt(NOW);
    expect(choose('earth', 'latest')?.day).toBe('2026-12-21');
    // Sans attendre la prochaine relecture : les deux choix ne partagent pas leur réponse.
    expect(choose('earth', 'daily')?.day).toBe('2026-12-23');
    expect(choose('earth', 'latest')?.day).toBe('2026-12-21');
  });

  it('montre la journée ET le satellite des nuages à l’écran', async () => {
    const clouds = resolveCloudSources(NOW, NOW, {
      latencyDays: REALTIME_CLOUDS_SETTINGS.latencyDays,
    })[0]!;
    const ground = (await chooserAt(NOW))('earth', 'latest')!;
    expect(ground.id).toBe(cloudTilesetForSource('earth', clouds.id)!.id);
  });

  it('une journée finie est la même pour les deux choix, et le MÊME objet', async () => {
    const choose = await chooserAt(new Date('2026-11-20T12:00:00Z'));
    const far = choose('earth', 'latest')!;
    expect(far.day).toBe('2026-11-20');
    // Le moteur compare par identité : passer de l'un à l'autre ne recharge rien.
    expect(choose('earth', 'daily')).toBe(far);
  });

  it('n’a pas de rideau, et retombe sur la mosaïque d’un corps sans couche datée', async () => {
    const choose = await chooserAt(NOW);
    expect(choose('moon', 'latest')).toBe(SURFACE_TILESETS.get('moon'));
    expect(
      compareEdition('earth', 'latest', 2022, choose('earth', 'latest'))
    ).toBeNull();
  });
});

describe('les fonds de rechange de la Terre (lot 48)', () => {
  const blueMarble = SURFACE_TILESETS.get('earth')!;
  const choose = createDatedChooser({
    date: () => new Date('2026-10-11T12:00:00Z'),
    fetchText: async () => {
      throw new Error('aucun réseau pour un fond de rechange');
    },
  });

  it('proposent exactement les variantes que le panneau sait nommer', async () => {
    // Le panneau vit au démarrage et ne lit pas les fiches : il porte la liste et ses libellés.
    // Une variante ajoutée sans libellé, ou un libellé sans fiche, rougit ici.
    const { SURFACE_CHOICES } = await import('@/ui/surfaceChoices');
    const offered = SURFACE_CHOICES.filter(
      (choice) => choice !== 'mosaic' && choice !== 'daily'
    );
    expect([...SURFACE_VARIANTS.get('earth')!.keys()].sort()).toEqual(
      [...offered].sort()
    );
  });

  it.each([
    ['shaded-relief', 'BlueMarble_ShadedRelief_Bathymetry'],
    ['night-lights', 'VIIRS_Black_Marble'],
  ] as const)(
    '%s : sa couche GIBS, sur la grille de la mosaïque',
    (choice, layer) => {
      const tileset = choose('earth', choice)!;
      expect(tileset.service.template).toContain(`/${layer}/`);
      expect(tileset.matrix).toEqual(blueMarble.matrix);
      // Une couche statique : aucun jeton de temps ne reste à résoudre.
      expect(tileset.service.template).not.toContain('{Time}');
    }
  );

  it('arrive sur Sentinel-2, l’édition de l’année de la scène, et non sur la Blue Marble', async () => {
    // Mesuré le 2026-10-23 : la Blue Marble (500 m par texel) arrête la descente à 47 km au Mont
    // Blanc, Sentinel-2 (10 m) à 0,9 km. Le fond d'arrivée est donc un choix de produit, tenu ici.
    const { DEFAULT_SURFACE_CHOICE, SURFACE_CHOICES } =
      await import('@/ui/surfaceChoices');
    expect(SURFACE_CHOICES).toContain(DEFAULT_SURFACE_CHOICE);
    const shown = choose('earth', DEFAULT_SURFACE_CHOICE)!;
    expect(shown).not.toBe(blueMarble);
    expect(shown.service.template).toContain('eox.at');
    expect(shown.edition).toBe(2025);
  });

  it('retombe sur la mosaïque d’un corps qui n’a pas ce fond', () => {
    expect(choose('moon', 'night-lights')).toBe(SURFACE_TILESETS.get('moon'));
    expect(choose('earth', 'mosaic')).toBe(blueMarble);
  });

  it('fige Black Marble sur une année PUBLIÉE, et la décrit', () => {
    // La dimension publiée ne porte que 2012 et 2016 ; une autre année rend 404 sans CORS.
    const night = choose('earth', 'night-lights')!;
    expect(night.service.template).toContain('/2016-01-01/');
    expect(new Date(night.acquired.from).getUTCFullYear()).toBe(2016);
    expect(new Date(night.acquired.to).getUTCFullYear()).toBe(2016);
  });
});

/**
 * LES ÉDITIONS ANNUELLES DE SENTINEL-2 (lot 50), confrontées à ce que `pnpm surface:editions` a
 * lu chez EOX : la page de licence fait foi, une couche qu'elle ne nomme pas est écartée.
 */
describe('les éditions annuelles de Sentinel-2 (lot 50)', () => {
  const editions = SURFACE_VARIANTS.get('earth')!.get('sentinel-2')!;
  const at = (iso: string) => editionFor(editions, new Date(iso))?.edition;

  it('une fiche par édition que la page de licence nomme, et aucune autre', () => {
    expect(editions.map((t) => t.edition)).toEqual(eoxEditions.editions);
    for (const excluded of eoxEditions.excluded)
      expect(editions.map((t) => t.edition)).not.toContain(excluded.year);
  });

  it('chaque édition affiche son attribution, et ses données finissent dans son année', () => {
    for (const edition of editions) {
      expect(edition.credit).toMatch(
        new RegExp(
          String.raw`^EOxCloudless https://cloudless\.eox\.at by EOX IT Services GmbH \(Contains modified Copernicus Sentinel data (\d{4} & )?${edition.edition}( & \d{4})?\)$`
        )
      );
      // Le NOM de l'édition choisit, l'intervalle de ses données se publie : ils doivent se
      // recouvrir, sinon « l'édition de l'année de la scène » ne voudrait rien dire.
      const from = new Date(edition.acquired.from).getUTCFullYear();
      const to = new Date(edition.acquired.to).getUTCFullYear();
      expect(from).toBeLessThanOrEqual(edition.edition!);
      expect(to).toBeGreaterThanOrEqual(edition.edition!);
    }
  });

  it('montre l’édition de l’année de la scène, la précédente dans un trou, une borne au-delà', () => {
    expect(at('2023-06-30T00:00:00Z')).toBe(2023);
    expect(at('2023-01-01T00:00:00Z')).toBe(2023);
    expect(at('2022-12-31T23:59:59Z')).toBe(2022);
    // 2017 n'a pas d'édition : celle de 2016, dont les données portent 2017.
    expect(at('2017-07-01T00:00:00Z')).toBe(2016);
    expect(at('1990-01-01T00:00:00Z')).toBe(editions[0]!.edition);
    expect(at('2040-01-01T00:00:00Z')).toBe(editions.at(-1)!.edition);
    const choose = createDatedChooser({
      date: () => new Date('2021-05-01T00:00:00Z'),
      fetchText: async () => {
        throw new Error('aucun réseau pour une édition');
      },
    });
    const chosen = choose('earth', 'sentinel-2');
    expect(chosen?.edition).toBe(2021);
    // Le moteur compare les jeux par IDENTITÉ : la même année rend le même objet.
    expect(choose('earth', 'sentinel-2')).toBe(chosen);
  });

  it('le réglage du rideau propose exactement les années des fiches', () => {
    // Le réglage vit au démarrage et ne lit pas les fiches : sa liste doit être la leur.
    expect(eoxEditionYears).toEqual(editions.map((t) => t.edition));
  });

  it('compare une autre édition de la série, jamais celle qu’on montre déjà', () => {
    const shown = editionFor(editions, new Date('2023-07-01T00:00:00Z'))!;
    expect(compareEdition('earth', 'sentinel-2', 2022, shown)?.edition).toBe(
      2022
    );
    expect(compareEdition('earth', 'sentinel-2', 2023, shown)).toBeNull();
    expect(compareEdition('earth', 'sentinel-2', null, shown)).toBeNull();
    // 2017 n'a pas d'édition, et un fond qui n'est pas une série n'a pas de rideau.
    expect(compareEdition('earth', 'sentinel-2', 2017, shown)).toBeNull();
    expect(compareEdition('earth', 'mosaic', 2022, shown)).toBeNull();
    expect(compareEdition('earth', 'night-lights', 2016, shown)).toBeNull();
  });

  it('les phrases publiées nomment les éditions et l’écartée que le relevé décrit', () => {
    const years = eoxEditions.editions;
    for (const locale of LOCALES) {
      const use = eoxProvider.use[locale];
      expect(use, locale).toContain(String(years[0]));
      expect(use, locale).toContain(String(years.at(-1)));
      for (const excluded of eoxEditions.excluded)
        expect(eoxProvider.terms[locale], locale).toContain(
          String(excluded.year)
        );
    }
    // « 2016 et 2018 à 2025 » : une suite contiguë après la première, que la prose résume.
    const rest = years.slice(1);
    expect(rest).toEqual(rest.map((_, i) => rest[0]! + i));
  });
});

describe('imageries régionales (lot 53, pas 4)', () => {
  it('ne sont jamais une base, et prennent la suite de la base la plus fine de leur grille', () => {
    expect(REGIONAL_TILESETS.size).toBeGreaterThan(0);
    for (const [body, entries] of REGIONAL_TILESETS)
      for (const { tileset } of entries) {
        expect(SURFACE_TILESETS.get(body)?.id).not.toBe(tileset.id);
        // Les niveaux de la fiche sont ceux qu'elle prendrait sur sa propre matrice : jusqu'à sa
        // finesse publiée, et à partir du niveau suivant la base la plus fine de même grille
        // (la mosaïque par défaut du corps, ou l'un de ses fonds de rechange).
        // Le niveau dérivé, ou UN niveau de moins quand celui-ci porte déjà 95 % de la finesse publiée
        // (`regionalServedLevel`, GAL-REGIONAL-EXPLORATION-001) : jamais au-delà, jamais en deçà.
        const derived = regionalMaxLevel(
          tileset.matrix,
          tileset.publishedPixelsPerDegree
        );
        expect(tileset.maxLevel, tileset.id).toBeLessThanOrEqual(derived);
        expect(tileset.maxLevel, tileset.id).toBeGreaterThanOrEqual(
          derived - 1
        );
        expect(
          pixelsPerDegree(tileset.maxLevel, tileset.matrix) /
            tileset.publishedPixelsPerDegree,
          tileset.id
        ).toBeGreaterThanOrEqual(REGIONAL_SHORTFALL_TOLERANCE);
        expect(
          regionalServedLevel(
            tileset.matrix,
            tileset.publishedPixelsPerDegree,
            tileset.maxLevel
          ),
          tileset.id
        ).toBe(tileset.maxLevel);
        const sameGrid = [
          ...(SURFACE_TILESETS.has(body) ? [SURFACE_TILESETS.get(body)!] : []),
          ...[...(SURFACE_VARIANTS.get(body)?.values() ?? [])].flat(),
        ].filter(
          (t) =>
            t.matrix.columnsAtLevelZero === tileset.matrix.columnsAtLevelZero &&
            t.matrix.tileSizePx === tileset.matrix.tileSizePx
        );
        expect(sameGrid.length, tileset.id).toBeGreaterThan(0);
        // Jamais sous le niveau qui suit la base ; un jeu CUIT commence plus haut, à son premier niveau écrit
        // (`region.levels` du manifeste, garde ci-dessous), sinon il demanderait des tuiles qui n'existent pas.
        expect(tileset.minLevel, tileset.id).toBeGreaterThanOrEqual(
          Math.max(...sameGrid.map((t) => t.maxLevel)) + 1
        );
      }
  });

  it('seuls les jeux CUITS par Galaxy ne servent la région qu’à partir de leur premier niveau écrit (l’IGN, en WMS, sert dès la base)', () => {
    let baked = 0;
    let wms = 0;
    for (const entries of REGIONAL_TILESETS.values())
      for (const { tileset, source } of entries) {
        const own = tileset.service.template.startsWith(
          'https://galaxy-data.adrianguichard.dev/assets/imagery/'
        );
        if (own) {
          baked += 1;
          expect(source.firstLevel, tileset.id).toBe(tileset.minLevel);
        } else {
          wms += 1;
          expect(source.firstLevel, tileset.id).toBeUndefined();
        }
      }
    expect(baked).toBeGreaterThanOrEqual(10);
    expect(wms).toBeGreaterThan(0);
  });

  /** Les images posées dans une région plus large, qui complète leurs bords : lues dans les recettes du cuiseur. */
  const NESTED = new Set(
    Object.entries(
      (
        JSON.parse(
          readFileSync('scripts/imagery-tile-targets.json', 'utf8')
        ) as {
          targets: Record<string, { fillFromBase?: { region?: string } }>;
        }
      ).targets
    )
      .filter(([, target]) => target.fillFromBase?.region)
      .map(([id]) => id)
  );

  it('deux couvertures d’un même corps sont séparées, ou emboîtées sur la grille de la plus large', () => {
    let nested = 0;
    for (const [body, entries] of REGIONAL_TILESETS)
      for (const [i, fine] of entries.entries())
        for (const wide of entries.slice(i + 1)) {
          const [cf, cw] = [fine.source.coverage, wide.source.coverage];
          if (!('bbox' in cf) || !('bbox' in cw)) continue;
          const [f, c] = [cf.bbox, cw.bbox];
          if (f[2] <= c[0] || c[2] <= f[0] || f[3] <= c[1] || c[3] <= f[1])
            continue;
          const pair = `${body} : ${fine.tileset.id} dans ${wide.tileset.id}`;
          nested += 1;
          // Rangées de la plus fine à la plus large : c'est l'ordre que lit le moteur.
          expect(fine.source.publishedPixelsPerDegree, pair).toBeGreaterThan(
            wide.source.publishedPixelsPerDegree
          );
          expect(
            f[0] >= c[0] && f[1] >= c[1] && f[2] <= c[2] && f[3] <= c[3],
            pair
          ).toBe(true);
          // Elle prend le relais au niveau qui suit, sur des carreaux entiers de la plus large.
          expect(fine.source.firstLevel, pair).toBe(wide.tileset.maxLevel + 1);
          const tileDeg = 180 / 2 ** wide.tileset.maxLevel;
          for (const edge of [f[0] + 180, f[1] + 90, f[2] + 180, f[3] + 90])
            expect(
              Math.abs(edge / tileDeg - Math.round(edge / tileDeg)),
              pair
            ).toBeLessThan(1e-5);
        }
    expect(nested).toBe(NESTED.size);
  });

  it('une image posée dans une région a TOUTES ses tuiles : aucune demande ne tombe dans le vide', () => {
    for (const entries of REGIONAL_TILESETS.values())
      for (const { tileset, source } of entries) {
        if (!NESTED.has(tileset.id)) continue;
        const { region } = JSON.parse(
          readFileSync(
            `public/assets/imagery/${tileset.id}/manifest.json`,
            'utf8'
          )
        ) as {
          region: { tilesPerLevel: Record<string, { written: number }> };
        };
        const [west, south, east, north] = (
          source.coverage as { bbox: readonly number[] }
        ).bbox as [number, number, number, number];
        for (const [level, { written }] of Object.entries(
          region.tilesPerLevel
        )) {
          const deg = 180 / 2 ** Number(level);
          expect(written, `${tileset.id}, niveau ${level}`).toBe(
            Math.round((east - west) / deg) * Math.round((north - south) / deg)
          );
        }
      }
  });

  it('une imagerie à emprise déclarée est SERVIE sur la grille de la base, en PNG, sans WMS', () => {
    const declared = [...REGIONAL_TILESETS.values()]
      .flat()
      .filter((entry) => 'bbox' in entry.source.coverage);
    // Aucune imagerie à emprise n'est livrée à ce jour (GAL-IMMERSION-003B-UNBLOCK : droits non
    // établis) ; la garde vaut pour celles qui viendront, la fiche fictive de la couverture
    // régionale étant testée dans `regionalImagery.bbox.test.ts`.
    for (const { tileset, source } of declared) {
      expect(isWms(tileset.service.template), tileset.id).toBe(false);
      const base = SURFACE_TILESETS.get(tileset.body)!;
      // Même grille que la base : la tuile demandée à la région est celle de la base.
      expect(tileset.matrix, tileset.id).toEqual(base.matrix);
      // Le NOM de la matrice peut différer (une région cuite par nous : `galaxy-eq2x1`) ; seule la
      // GRILLE (ci-dessus) compte.
      const bbox = 'bbox' in source.coverage ? source.coverage.bbox : null;
      expect(bbox![0] < bbox![2] && bbox![1] < bbox![3], tileset.id).toBe(true);
    }
  });

  it('couvre la France et pas ses voisins (témoins nommés)', () => {
    const ign = REGIONAL_TILESETS.get('earth')![0]!.source.coverage;
    const around = (lat: number, lon: number) => ({
      west: lon - 0.001,
      east: lon + 0.001,
      south: lat - 0.001,
      north: lat + 0.001,
    });
    for (const [name, lat, lon] of [
      ['Paris', 48.8566, 2.3522],
      ['Marseille', 43.2951, 5.374],
      ['Saint-Denis de la Réunion', -20.8789, 55.4481],
    ] as const)
      expect(coversBounds(around(lat, lon), ign), name).toBe(true);
    for (const [name, lat, lon] of [
      ['Genève', 46.2044, 6.1432],
      ['Bâle', 47.5596, 7.5886],
      ['Monaco', 43.7384, 7.4246],
      ['Londres', 51.507, -0.128],
    ] as const)
      expect(coversBounds(around(lat, lon), ign), name).toBe(false);
  });

  it('couvre les États-Unis jusqu’au bord de l’eau, sans l’Alaska ni ses voisins', () => {
    const usgs = REGIONAL_TILESETS.get('earth')!.find(
      (entry) => entry.tileset.id === 'earth-usgs-imagery'
    )!.source.coverage;
    const around = (lat: number, lon: number) => ({
      west: lon - 0.001,
      east: lon + 0.001,
      south: lat - 0.001,
      north: lat + 0.001,
    });
    for (const [name, lat, lon] of [
      ['Manhattan', 40.73, -73.99],
      // Le centre de sa boîte est dans la baie de Biscayne : écarté tant que seul le centre comptait.
      ['centre de Miami', 25.7743, -80.1937],
      ['Honolulu', 21.31, -157.86],
      ['San Juan', 18.46, -66.1],
    ] as const)
      expect(coversBounds(around(lat, lon), usgs), name).toBe(true);
    for (const [name, lat, lon] of [
      ['Anchorage', 61.2, -149.9],
      ['Vancouver', 49.25, -123.1],
      ['Tijuana', 32.45, -117.03],
      ['Windsor', 42.3, -83.03],
      ['La Havane', 23.13, -82.36],
      ['large de New York', 40.2, -73.3],
    ] as const)
      expect(coversBounds(around(lat, lon), usgs), name).toBe(false);
  });
});

describe('fondu de la frontière de couverture (GAL-EARTH-VISUAL-COHERENCE-001)', () => {
  it('le sol VIIRS le demande ; la couche régionale des nuages, tirée de la même fiche, jamais', () => {
    const ground = (DATED_SURFACE_CHAIN.get('earth') ?? []).find((t) =>
      t.service.template.includes(
        '/VIIRS_NOAA21_CorrectedReflectance_TrueColor/'
      )
    );
    expect(ground?.coverageFeather).toBe(true);
    const clouds = cloudTilesetForSource(
      'earth',
      'VIIRS_NOAA21_CorrectedReflectance_TrueColor:2026-11-20'
    );
    expect(clouds).toBeDefined();
    expect(clouds!.coverageFeather).toBeUndefined();
  });

  it('le noir des trois VIIRS du jour est une absence, pour le sol seulement, et pour aucun autre jeu', () => {
    const dated = DATED_SURFACE_CHAIN.get('earth') ?? [];
    expect(dated.length).toBe(3);
    for (const t of dated) expect(t.noData, t.id).toBe('black');
    expect(
      cloudTilesetForSource(
        'earth',
        'VIIRS_NOAA21_CorrectedReflectance_TrueColor:2026-11-20'
      )!.noData
    ).toBeUndefined();
    for (const [body, variants] of SURFACE_VARIANTS)
      for (const t of [...variants.values()].flat())
        expect(t.noData, `${body} ${t.id}`).toBeUndefined();
  });

  it('les neuf éditions Sentinel-2 le demandent', () => {
    const editions = [...(SURFACE_VARIANTS.get('earth')?.values() ?? [])]
      .flat()
      .filter((t) => t.id.startsWith('earth-eox-s2cloudless-'));
    expect(editions.length).toBe(9);
    for (const t of editions) expect(t.coverageFeather, t.id).toBe(true);
  });
});
