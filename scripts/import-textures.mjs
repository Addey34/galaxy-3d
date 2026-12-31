/* global Buffer, console, process */
/**
 * Import de textures brutes (V1) → jeux LOD propres dans public/assets/textures/.
 *
 * Lit une source TIF / JPG / PNG (sharp gère le TIFF nativement, pas de conversion
 * en amont), génère les variantes de résolution au nom attendu par l'app
 * (`{body}/{body}_{layer}_{res}.jpg`, ex. `callisto/callisto_surface_2k.jpg`), et n'agrandit
 * jamais au-delà de la largeur réelle de la source (pas de faux détail).
 *
 * Usage :
 *   node scripts/import-textures.mjs            # traite toutes les entrées IMPORTS
 *   node scripts/import-textures.mjs --dry-run  # annonce sans écrire
 *   node scripts/import-textures.mjs --only callisto   # filtre par corps
 *
 * Chaque entrée d'IMPORTS documente aussi source/licence/crédit → à recopier dans
 * src/registry/products/textures/ une fois validée.
 *
 * ⚠️ Après import, aligner `textureResolutions` dans src/config/bodies.ts sur les résos
 *    réellement générées (le LOD ne demande que les paliers déclarés).
 */
import { createRequire } from 'node:module';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { classifyDarkRegions } from './lib/dark-regions.mjs';
import { fillNeverSeen } from './lib/never-seen.mjs';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  console.error('sharp non trouvé. Installe-le avec :  pnpm add -D sharp');
  process.exit(1);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEX_DIR = resolve(ROOT, 'public/assets/textures');
// Racine des sources BRUTES (hors dépôt : ce sont des centaines de Mo de mosaïques publiées).
// `GALAXY_TEXTURE_SOURCES` la déplace — le dossier V1 historique n'existe plus sur cette machine,
// et chaque entrée ci-dessous dit d'où sa source se retélécharge.
const V1 = process.env.GALAXY_TEXTURE_SOURCES
  ? process.env.GALAXY_TEXTURE_SOURCES.replaceAll('\\', '/')
  : 'C:/Users/adria/Documents/Dev/Projets/Treejs/V1';
// Les géantes en couleur naturelle : sortie de `pnpm giants:colours`, à lancer d'abord.
const GIANTS = resolve(ROOT, '.cache/giant-colours').replaceAll('\\', '/');
// Les mosaïques que `pnpm imagery:bake` télécharge et vérifie (taille, SHA-256 au manifeste) : une seule copie sert aux
// tuiles et à la texture du globe.
const BAKED = resolve(ROOT, '.cache/imagery-bake').replaceAll('\\', '/');
// Umbriel et Obéron : sortie de `compose-albedo-texture.mjs` sur la carte de l'outil de pose.
const VOYAGER_MOONS = resolve(ROOT, '.cache/voyager-moons').replaceAll(
  '\\',
  '/'
);
// Petits corps survolés : les cartes de Stooke V3.0 et la sortie de `prepare-small-body-maps.mjs`.
const SMALL_BODY_MAPS = resolve(ROOT, '.cache/small-body-maps').replaceAll(
  '\\',
  '/'
);
// Archive publiée sous une condition : « should not be used without proper credit being given » (guide, lu le 2026-12-26).
const STOOKE_V3 = {
  source: 'https://sbn.psi.edu/pds/resource/stookemaps.html',
  license: 'public-domain',
  tier: 'free',
};

const DRY_RUN = process.argv.includes('--dry-run');
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx >= 0 ? process.argv[onlyIdx + 1] : null;

const QUALITY_WIDTH = { '1k': 1024, '2k': 2048, '4k': 4096, '8k': 8192 };

/**
 * Nommage FINAL des fichiers : snake_case complet.
 * `{body}/{body}_{layer}_{res}.jpg` — ex. callisto/callisto_surface_2k.jpg,
 * earth/earth_normal_map_8k.jpg. La couche camelCase (normalMap) devient snake (normal_map).
 */
function toSnake(s) {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}
/** Chemin de base (sans _res.jpg) d'une entrée, dérivé du corps + couche (+ édition, `catalog.texturePath`). */
function baseName(body, layer, edition) {
  return `${body}_${toSnake(layer)}${edition ? `__${edition}` : ''}`;
}

/**
 * Table d'import. Une entrée par (corps, couche).
 *  - body/layer : destination (`layer` = 'surface' | 'bump' | 'clouds' | 'atmosphere' |
 *                 'lights' | 'spec' | 'normalMap').
 *  - src        : fichier source brut (chemin absolu).
 *  - resolutions: paliers à générer (jamais > largeur source ; les trop grands sont ignorés).
 *  - fillHoles  : true = comble les zones noires (zones non imagées) par extension des bords.
 *  - neverSeen  : true = la région qu'aucune image ne couvre (nuit polaire d'un survol, au moins 1 % de la surface) prend
 *                 la teinte moyenne MESURÉE du sol vu, unie, sans détail : `scripts/lib/never-seen.mjs`. Avant `fillHoles`.
 *  - keepShadows: true = avec `fillHoles`, ne comble que les LACUNES (voisinage clair) et garde les OMBRES (zéros entourés
 *                 de pixels sombres) : `scripts/lib/dark-regions.mjs`. Opt-in : à n'activer qu'après mesure sur la source du corps.
 *  - tint       : [r,g,b] optionnel pour teinter une source N&B (ex. Callisto brun-gris).
 *  - evenTint   : la teinte garde les mêmes rapports entre canaux à toute clarté (`evenlyTinted`), pour une teinte saturée.
 *  - centerLongitude : 180 quand la source est centrée sur 180° Est (0 au bord gauche), cadrage
 *                 courant des produits OSIRIS-REx et des cartes de Stooke. L'application attend 0 au
 *                 centre (`core/modelUv.ts`) : l'image est alors roulée d'une demi-largeur. Absent =
 *                 0. Toute autre valeur est refusée. Lu dans l'étiquette de la source, jamais deviné.
 *  - edition    : version scientifique de la carte, dans le nom du fichier (`{body}_{layer}__{edition}_{res}.jpg`),
 *                 la même que `textureEditions` de la fiche du corps : une carte qui CHANGE de contenu
 *                 prend un nom neuf, l'ancienne reste servie sous le sien (publication additive).
 *  - unobserved : 'latitude-band-mean' pour une carte d'ATMOSPHÈRE dont une partie n'est pas observée (noire dans la
 *                 source). Une latitude PARTIELLEMENT observée garde ses longitudes observées ; les autres, et
 *                 `unobservedMarginDeg` degrés autour d'elles, prennent la couleur moyenne MESURÉE de cette même
 *                 latitude (moyenne zonale, légitime pour une atmosphère en bandes). Une latitude vide, ou observée
 *                 sur moins de 5 % de sa longueur, prend celle des `unobservedBandDeg` degrés observés qui la bordent :
 *                 une calotte, la couleur du bord ; une bande intérieure, le passage linéaire entre les deux bords.
 *                 Aucun détail n'est créé. Le journal donne la part de la SURFACE complétée (pondérée par le cosinus
 *                 de la latitude).
 *  - trimInclusiveGrid : la carte échantillonne les degrés ENTIERS bornes comprises (721 × 361 à 2 px par
 *                 degré : 0 et 360 de longitude, -90 et +90 de latitude) ; la dernière colonne (doublon
 *                 de la première) et la dernière ligne sont retirées, d'où 720 × 360 sans rééchantillonnage
 *                 (décalage d'un demi-pixel, 0,25 degré, assumé et écrit dans la fiche).
 *  - flipLongitude : l'Est croît vers la GAUCHE dans la source (README) : chaque ligne est retournée avant
 *                 le cadrage (`centerLongitude`).
 *  - baseTierAtSourceWidth : une source plus étroite que 1024 px donne le palier de base (`1k`, le niveau
 *                 de démarrage, toujours livré) à SA largeur, sans agrandissement ; les paliers au-dessus
 *                 sont refusés comme d'habitude.
 *  - license/credit/tier : provenance, affichée en fin d'import et recopiée dans
 *                 sa fiche src/registry/products/textures/.
 */
// Raccourcis licence.
const USGS = {
  license: 'public-domain',
  credit: 'USGS Astrogeology / NASA',
  tier: 'free',
};
const SSS = {
  license: 'CC BY 4.0',
  credit: 'Solar System Scope (solarsystemscope.com)',
  tier: 'free',
};
// Hubble OPAL (Outer Planet Atmospheres Legacy, MAST HLSP, DOI 10.17909/T9G593) : cartes globales
// DATÉES de l'atmosphère, CC BY 4.0, attribution lue dans l'en-tête FITS (`LIC_ATTR`) le 2026-11-26.
const OPAL = {
  license: 'CC BY 4.0',
  credit: 'NASA, ESA, A.A. Simon, M.H. Wong (Hubble OPAL, DOI 10.17909/T9G593)',
  tier: 'free',
};
const SSS_FICT = {
  ...SSS,
  credit: 'Solar System Scope (solarsystemscope.com)',
  illustrative: true,
};
const BM = {
  license: 'public-domain',
  credit: 'NASA Visible Earth / Blue Marble',
  tier: 'free',
};

const IMPORTS = [
  // --- Corps solides : mosaïques USGS/NASA (domaine public) ---
  {
    body: 'callisto',
    layer: 'surface',
    src: `${V1}/callisto/callisto_surface_15k.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    // Centrée sur 180° Est (étiquette ou mesure du 2026-10-04) : livrée tournée d'un demi-tour
    // jusqu'à cette date. Voir `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    ...USGS,
  },
  {
    body: 'charon',
    layer: 'surface',
    src: `${BAKED}/Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    neverSeen: true,
    edition: 'usgs_300m_flat_unseen',
    ...USGS,
  },
  {
    body: 'europa',
    layer: 'surface',
    src: `${V1}/europa/Europa_Voyager_GalileoSSI_global_mosaic_500m.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    // Centrée sur 180° Est (étiquette ou mesure du 2026-10-04) : livrée tournée d'un demi-tour
    // jusqu'à cette date. Voir `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    ...USGS,
  },
  {
    body: 'ganymede',
    layer: 'surface',
    src: `${V1}/ganymede/Ganymede_Voyager_GalileoSSI_global_mosaic_1km.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    // Centrée sur 180° Est (étiquette ou mesure du 2026-10-04) : livrée tournée d'un demi-tour
    // jusqu'à cette date. Voir `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    ...USGS,
  },
  {
    body: 'io',
    layer: 'surface',
    src: `${V1}/io/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    ...USGS,
  },
  {
    body: 'iapetus',
    layer: 'surface',
    src: `${V1}/iapetus/Iapetus_Cassini_Voyager_mosaic_global_783m.tif`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: true,
    ...USGS,
  },
  {
    body: 'pluto',
    layer: 'surface',
    src: `${BAKED}/Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    neverSeen: true,
    edition: 'usgs_300m_flat_unseen',
    // Centrée sur 180° Est (étiquette ou mesure du 2026-10-04) : livrée tournée d'un demi-tour
    // jusqu'à cette date. Voir `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    ...USGS,
  },
  {
    body: 'triton',
    layer: 'surface',
    src: `${BAKED}/Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: true,
    neverSeen: true,
    edition: 'usgs_600m_flat_unseen',
    ...USGS,
  },
  {
    body: 'phobos',
    layer: 'surface',
    src: `${V1}/phobos/Phobos_Viking_Mosaic_40ppd_DLRcontrol.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...USGS,
  },
  {
    body: 'vesta',
    layer: 'surface',
    src: `${V1}/vesta/Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...USGS,
  },
  {
    body: 'enceladus',
    layer: 'surface',
    // Mosaïque globale Cassini, 14401 px à l'étiquette PDS3 (et non l'aperçu 1024 px importé
    // jusqu'au lot 16, qui bornait Encelade à un seul palier).
    src: `${V1}/enceladus/Enceladus_Cassini_mosaic_global_110m.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    ...USGS,
  },
  {
    body: 'rhea',
    layer: 'surface',
    // 11520 px à l'étiquette. ⚠ le bouton « Download » de la page USGS pointe sur l'ANCIEN
    // produit Voyager 833 m ; c'est le `^IMAGE` de l'étiquette PDS3 qui nomme celui-ci.
    src: `${V1}/rhea/Rhea_Cassini_Voyager_mosaic_global_417m.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    ...USGS,
  },
  {
    body: 'dione',
    layer: 'surface',
    src: `${V1}/dione/Dione_Cassini_Voyager_mosaic_global_154m.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    ...USGS,
  },
  {
    body: 'tethys',
    layer: 'surface',
    src: `${V1}/tethys/Tethys_Cassini_mosaic_global_293m.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    // Les zéros de la mosaïque sont des ombres de cratères (voisinage sombre), pas des lacunes : mesuré (AC2).
    keepShadows: true,
    ...USGS,
  },
  {
    body: 'ceres',
    layer: 'surface',
    // Vraie imagerie Dawn FC : Cérès était la seule planète naine à porter une surface
    // PROCÉDURALE alors qu'une mosaïque publiée existe. 7383 px à l'étiquette, donc 4k.
    src: `${V1}/ceres/Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: true,
    // Centrée sur 180° Est (étiquette ou mesure du 2026-10-04) : livrée tournée d'un demi-tour
    // jusqu'à cette date. Voir `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    ...USGS,
  },
  {
    body: 'bennu',
    layer: 'surface',
    // Mosaïque globale OSIRIS-REx OCAMS, 31417 px à l'étiquette ISIS, 5 cm/pixel.
    src: `${V1}/bennu/Bennu_global_FB34_FB56_ShapeV28_GndControl_MinnaertPhase30_PAN_8bit.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    // Étiquette ISIS : CenterLongitude = 180.0, PositiveEast, 0 à 360. Importée sans ce
    // décalage au lot 16, la surface était tournée d'un demi-tour sur le modèle OLA.
    centerLongitude: 180,
    ...USGS,
  },

  // --- Planètes / gazeuses / Soleil / étoiles : Solar System Scope (CC BY 4.0) ---
  {
    body: 'mercury',
    layer: 'surface',
    src: `${V1}/mercury/mercury_surface_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'venus',
    layer: 'surface',
    src: `${V1}/venus/venus_surface_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'venus',
    layer: 'atmosphere',
    src: `${V1}/venus/venus_atmosphere_4k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'mars',
    layer: 'surface',
    src: `${V1}/mars/mars_surface_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    // Hubble OPAL, rotation 2025a (2025-12-11, 07:24 à 15:40 UT), filtres F631N, F502N et F395N,
    // 10 px/degré (3600 px : rien au-delà de 2k), couleur naturelle : `generate-giant-colours.mjs`.
    // Bord gauche = 0° Ouest System III, longitudes Ouest DÉCROISSANTES vers la droite (README) : l'Est
    // croît vers la droite depuis 0, d'où le demi-tour. Remplace le 2026-11-26 la carte de Solar System Scope.
    body: 'jupiter',
    layer: 'surface',
    src: `${GIANTS}/jupiter-2025a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    edition: 'opal_2025a_natural',
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2025a (2025-08-29, 05:53 à 23:47 UT, cinq mois après le passage de la Terre
    // dans le plan des anneaux), mêmes filtres, 5 px/degré (1800 px : 1k seulement), couleur naturelle.
    // Bord gauche = 360° Ouest System III, décroissant vers la droite (README) : même cadrage que Jupiter.
    body: 'saturn',
    layer: 'surface',
    src: `${GIANTS}/saturn-2025a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    edition: 'opal_2025a_natural',
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    body: 'uranus',
    layer: 'surface',
    src: `${V1}/uranus/uranus_surface_2k.jpg`,
    resolutions: ['2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'neptune',
    layer: 'surface',
    src: `${V1}/neptune/neptune_surface_2k.jpg`,
    resolutions: ['2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'sun',
    layer: 'surface',
    src: `${V1}/sun/sun_surface_8k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'stars',
    layer: 'surface',
    src: `${V1}/stars/stars_milky_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },
  {
    body: 'moon',
    layer: 'surface',
    src: `${V1}/moon/moon_surface_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...SSS,
  },

  // --- Terre : Blue Marble (domaine public) — multi-couches ---
  {
    body: 'earth',
    layer: 'surface',
    src: `${V1}/earth/earth_surface_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...BM,
  },
  {
    body: 'earth',
    layer: 'clouds',
    src: `${V1}/earth/earth_clouds_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...BM,
  },
  {
    body: 'earth',
    layer: 'lights',
    src: `${V1}/earth/earth_light_8k.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...BM,
  },
  {
    body: 'earth',
    layer: 'normalMap',
    src: `${V1}/earth/earth_normal_8k.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...BM,
  },
  {
    body: 'earth',
    layer: 'spec',
    src: `${V1}/earth/earth_specular_8k.tif`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    ...BM,
  },

  // --- Corps sans image réelle : fictif Solar System Scope (CC BY 4.0, illustratif) ---
  {
    body: 'ceres',
    layer: 'surface',
    src: `${V1}/ceres/ceres_surface_4k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS_FICT,
  },
  {
    body: 'eris',
    layer: 'surface',
    src: `${V1}/eris/eris_surface_4k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS_FICT,
  },
  {
    body: 'haumea',
    layer: 'surface',
    src: `${V1}/haumea/haumea_surface_4k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS_FICT,
  },
  {
    body: 'makemake',
    layer: 'surface',
    src: `${V1}/makemake/makemake_surface_4k.jpg`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    ...SSS_FICT,
  },

  // --- Corps solides : mosaïques USGS/NASA (domaine public), sources V1 récentes ---
  {
    body: 'titan',
    layer: 'surface',
    // Mosaïque contrôlée USGS 702 m/pixel (938 nm, 23 048 x 11 524), jeu de données
    // DOI 10.5066/P14FAEKS publié en 2026, « marked with CC0 1.0 Universal » (lu à la source le
    // 2026-10-31). Remplace la mosaïque 4005 m, qui avait des raccords visibles et des lacunes
    // aux latitudes moyennes nord. Étiquette ISIS : CenterLongitude = 180, équirectangulaire.
    // Fichier PNG 8 bits du même jeu (73 Mo), retéléchargement :
    // https://www.sciencebase.gov/catalog/item/68a5107ad4be02198e361c35
    src: `${V1}/titan/titan_controlled_global_702m.png`,
    // 2k et 1k : le 4k ne porte que 0,24 % de variance de plus que le 2k, sous le plancher de
    // 0,25 % de `textureLadder.test.ts` (mesure du 2026-10-31), et de près ce sont les tuiles
    // de la même mosaïque (`titan-cassini-iss-702m`) qui prennent la suite.
    resolutions: ['2k', '1k'],
    fillHoles: true, // 0,2 % de pixels noirs, surtout au pôle sud
    // Centrée sur 180° Est (étiquette ISIS) : livrée tournée d'un demi-tour. Voir
    // `src/config/textureOrientation.test.ts`.
    centerLongitude: 180,
    tint: null,
    source: 'https://www.sciencebase.gov/catalog/item/68a5107ad4be02198e361c35',
    license: 'public-domain',
    credit:
      'USGS Astrogeology Science Center, NASA/JPL-Caltech/SSI (Cassini ISS)',
    tier: 'free',
  },
  {
    // Mosaïque Cassini ISS de Roatsch et al. (DLR), archivée au PDS dans le jeu
    // CO-S-ISSNA/ISSWA-5-MIDR-V1.0, volume coiss_3006 (version 4, 2017-10-24). Lue telle quelle,
    // étiquette comprise, par `readPds3Image`. Elle est identique, au pixel près (corrélation
    // 1,0000), au `MI_170630_DLR_basemap_degrees.tif` que l'USGS sert en zip.
    // Retéléchargement :
    // https://planetarydata.jpl.nasa.gov/img/data/cassini/cassini_orbiter/coiss_3006/data/images/SM_1M_0_0_SIMP.IMG
    body: 'mimas',
    layer: 'surface',
    src: `${V1}/mimas/SM_1M_0_0_SIMP.IMG`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    tint: null,
    source:
      'https://planetarydata.jpl.nasa.gov/img/data/cassini/cassini_orbiter/coiss_3006/',
    license: 'public-domain',
    credit: 'NASA/JPL/SSI Cassini ISS, mosaïque DLR (Roatsch et al.), NASA PDS',
    tier: 'free',
  },
  {
    // Albédos NEAR MSI de Golish et al. (2023) à 760, 550 et 450 nm, composés en couleur par
    // `scripts/compose-albedo-texture.mjs --albedo 0.25 --chroma-blur 48` (mêmes règles que la
    // couleur que portait le modèle). Membres `data/eros_nearmsi_filter{3,1,2}.tif` du zip
    // https://asc-pds-individual-investigations.s3.us-west-2.amazonaws.com/eros_global-albedo-maps_golish_2023/eros_global-albedo-maps_golish_2023.zip
    // lus un à un par requêtes Range (2,57 Go en tout). Étiquette ISIS : PositiveEast,
    // CenterLongitude = 180.0 ; cadrage vérifié sur le cratère Psyche.
    body: 'eros',
    layer: 'surface',
    src: `${V1}/eros/eros_golish2023_rgb.png`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: true,
    tint: null,
    centerLongitude: 180,
    source: 'https://astrogeology.usgs.gov/search/map/near_msi_albedo_mosaics',
    license: 'public-domain',
    credit: 'NASA/JHU-APL NEAR MSI, USGS (Golish et al. 2023)',
    tier: 'free',
  },
  {
    // Refaite le 2026-12-31 depuis les cartes que la JAXA publie depuis février 2026 (map_product de DARTS) : l'albédo normal à 550 nm
    // (Yokota et al. 2021), multiplié par le détail de deux mosaïques de photos : `scripts/compose-ryugu-map.mjs`, puis
    // `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.045` (Sugita et al. 2019) et `--width 8192`.
    // Grille : longitude 0 au bord gauche, Est vers la droite, d'où le recentrage. Teinte : la couleur MOYENNE de 700, 550 et 480 nm
    // mesurée le 2026-10-05 sur les cubes à sept filtres (`scripts/mosaic-onc-images.mjs`, rapports 1,013 / 1 / 0,994).
    body: 'ryugu',
    layer: 'surface',
    edition: 'jaxa_2026',
    src: `${SMALL_BODY_MAPS}/ryugu_jaxa_2026.png`,
    resolutions: ['1k', '2k', '4k', '8k'],
    fillHoles: false,
    tint: [255, 254, 253],
    centerLongitude: 180,
    source: 'https://data.darts.isas.jaxa.jp/pub/hayabusa2/map_product/',
    license: 'CC BY 4.0',
    credit: 'ISAS/JAXA Hayabusa2 ONC, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-10-06 : aucune n'est publiée comme donnée. Vingt images NAC
    // d'OSIRIS (RO-A-OSINAC-4-AST2-LUTETIA-REFLECT-V2.0, PSA) reportées sur le modèle livré à la pose
    // du PCK que l'outil a confirmée à l'aveugle à 1,68° : `pnpm pose:spice map lutetia-flyby
    // --step 0.15`, puis `texture` (transfert de détail : l'albédo des treize images d'approche,
    // phase 0,3 à 18°, multiplié par le relief fin d'une photomosaïque des images de phase 26 à
    // 60°), puis `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes,
    // `--albedo 0.19` (Sierks et al. 2011) et `--width 2400`. Grille centrée sur 0, Est vers la
    // droite : aucun recentrage. Surface non vue (65 %) : gris moyen mesuré, déjà comblé.
    body: 'lutetia',
    layer: 'surface',
    src: `${V1}/lutetia/lutetia_osiris_mosaic.png`,
    resolutions: ['1k', '2k'],
    fillHoles: false,
    source:
      'https://archives.esac.esa.int/psa/ftp/INTERNATIONAL-ROSETTA-MISSION/OSINAC/RO-A-OSINAC-4-AST2-LUTETIA-REFLECT-V2.0/',
    license: 'CC BY-NC 3.0 IGO',
    credit: 'ESA/Rosetta OSIRIS (ESA, H. Sierks), données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-10-06 : aucune mosaïque de Miranda n'est publiée comme donnée.
    // Douze images NAC de Voyager 2 du 1986-01-24 (onze contribuent), calibrées et corrigées de
    // la distorsion du vidicon par le nœud Ring-Moon du PDS (VGISS_7206, GEOMED), reportées sur
    // la sphère au repère IAU_MIRANDA : `pnpm pose:spice map miranda-voyager --pose truth
    // --step 0.05`, chaque échantillon pesé aussi par l'inverse du carré de son pixel au sol
    // (`weightByResolution`), puis `scripts/compose-albedo-texture.mjs` avec le même fichier en
    // trois bandes, `--albedo 0.32` (NSSDCA) et `--width 7200`. Repère vérifié sur les noms de
    // l'UAI (Arden, Inverness, Elsinore, Verona Rupes). Hémisphère nord jamais éclairé en 1986 :
    // gris moyen mesuré, déjà comblé.
    body: 'miranda',
    layer: 'surface',
    src: `${V1}/miranda/miranda_voyager_map.png`,
    resolutions: ['1k', '2k', '4k'],
    fillHoles: false,
    source:
      'https://pds-rings.seti.org/holdings/volumes/VGISS_7xxx/VGISS_7206/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-10-07, même chaîne que Miranda : six images NAC de Voyager 2 du
    // 1986-01-24 (VGISS_7206, GEOMED), `pnpm pose:spice map ariel-voyager --pose truth --step 0.1`
    // (échelle 128 000 px/rad mesurée au limbe, pointage sur les seuls pixels valides), puis
    // `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.39`
    // (NSSDCA), `--width 3600` et `--max-saturated 1.4` : la convention d'affichage demandait une
    // luminance de 1,014, que l'écran ne porte pas (84,6 % saturé). Repère vérifié sur les noms de
    // l'UAI (Melusine, Gwyn, Agape, Mab). Hémisphère nord jamais éclairé en 1986 : gris moyen mesuré.
    body: 'ariel',
    layer: 'surface',
    src: `${V1}/ariel/ariel_voyager_map.png`,
    resolutions: ['1k', '2k'],
    fillHoles: false,
    source:
      'https://pds-rings.seti.org/holdings/volumes/VGISS_7xxx/VGISS_7206/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-10-07, même chaîne qu'Ariel : six images NAC de Voyager 2 du
    // 1986-01-24 (VGISS_7206, GEOMED), `pnpm pose:spice map titania-voyager --pose truth
    // --step 0.25`, puis `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes,
    // `--albedo 0.27` (NSSDCA) et `--width 1440`. 1k seulement : le pixel le plus fin (3,4 km) ne
    // porte que 1 458 px de circonférence. Repère vérifié sur les noms de l'UAI (Gertrude,
    // Calphurnia, Ursula, Jessica). Hémisphère nord jamais éclairé en 1986 : gris moyen mesuré.
    body: 'titania',
    layer: 'surface',
    src: `${V1}/titania/titania_voyager_map.png`,
    resolutions: ['1k'],
    fillHoles: false,
    source:
      'https://pds-rings.seti.org/holdings/volumes/VGISS_7xxx/VGISS_7206/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-25, même chaîne que Titania : six images NAC de Voyager 2 de janvier 1986
    // (VGISS_7206, GEOMED), `pnpm pose:spice map umbriel-voyager --pose truth --step 0.25`, puis
    // `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.21` (NSSDCA) et
    // `--width 720`. Palier de base à la largeur de la source : le pixel le plus fin ne porte que 712 px de
    // circonférence. Repère vérifié sur les noms de l'UAI. Région jamais vue : gris moyen mesuré, déjà comblé.
    body: 'umbriel',
    layer: 'surface',
    src: `${VOYAGER_MOONS}/umbriel_voyager_map.png`,
    edition: 'voyager2_1986',
    resolutions: ['1k'],
    baseTierAtSourceWidth: true,
    fillHoles: false,
    source:
      'https://pds-rings.seti.org/holdings/volumes/VGISS_7xxx/VGISS_7206/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-25, même chaîne que Titania : cinq images NAC de Voyager 2 de janvier 1986
    // (VGISS_7206, GEOMED), `pnpm pose:spice map oberon-voyager --pose truth --step 0.25`, puis
    // `scripts/compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.23` (NSSDCA) et
    // `--width 720`. Palier de base à la largeur de la source : le pixel le plus fin ne porte que 783 px de
    // circonférence. Repère vérifié sur les noms de l'UAI. Région jamais vue : gris moyen mesuré, déjà comblé.
    body: 'oberon',
    layer: 'surface',
    src: `${VOYAGER_MOONS}/oberon_voyager_map.png`,
    edition: 'voyager2_1986',
    resolutions: ['1k'],
    baseTierAtSourceWidth: true,
    fillHoles: false,
    source:
      'https://pds-rings.seti.org/holdings/volumes/VGISS_7xxx/VGISS_7206/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // ATLAS FABRIQUÉ le 2026-10-06 : aucune carte de 67P n'est publiée comme donnée, et aucune
    // carte équirectangulaire ne peut la porter (13,5 % de sa surface partage sa direction avec
    // une autre). Vingt-deux images NAC d'OSIRIS d'août 2014 (RO-C-OSINAC-4-PRL-67P-M06-REFLECT-
    // V2.0, PSA) reportées dans l'ATLAS du modèle livré (`scripts/unwrap-shape-model.mjs`), au
    // repère 67P/C-G_CK : `pnpm pose:spice map cg-prelanding --pose truth`, puis `texture`
    // (albédo du 3 août multiplié par le relief fin d'une photomosaïque à phase 25-60°), puis
    // `scripts/compose-albedo-texture.mjs --atlas` avec le même fichier en trois bandes,
    // `--albedo 0.065` (Fornasier et al. 2015) et `--width 2048`. Carrée : le ratio est gardé.
    // Surface non vue (36 %) : gris moyen mesuré, déjà comblé ; la bande du haut est la pastille.
    body: 'churyumov-gerasimenko',
    layer: 'surface',
    src: `${V1}/churyumov-gerasimenko/cg_osiris_atlas.png`,
    resolutions: ['1k', '2k'],
    fillHoles: false,
    source:
      'https://archives.esac.esa.int/psa/ftp/INTERNATIONAL-ROSETTA-MISSION/OSINAC/RO-C-OSINAC-4-PRL-67P-M06-REFLECT-V2.0/',
    license: 'CC BY-NC 3.0 IGO',
    credit: 'ESA/Rosetta OSIRIS (ESA, H. Sierks), données modifiées',
    tier: 'free',
  },
  {
    // Photomosaïque de Stooke (2012) : images AMICA reprojetées sur le modèle de Gaskell
    // (Stooke Small Bodies Maps V2.0, MULTI-SA-MULTI-6-STOOKEMAPS-V2.0, document/25143itokawa/
    // new-itokawa-mosaic.jpg). Domaine public, crédit requis. Grille : 0 aux bords, 180 au centre,
    // longitudes croissantes vers la droite ; recalage sur le modèle livré : pic à 1°, direct.
    body: 'itokawa',
    layer: 'surface',
    src: `${V1}/itokawa/new-itokawa-mosaic.jpg`,
    resolutions: ['8k', '4k', '2k', '1k'],
    fillHoles: false,
    tint: null,
    centerLongitude: 180,
    source:
      'https://sbnarchive.psi.edu/pds3/multi_mission/MULTI_SA_MULTI_6_STOOKEMAPS_V2_0/document/aamapdesc.html',
    license: 'public-domain',
    credit:
      'Stooke, P., Stooke Small Bodies Maps V2.0, NASA PDS (JAXA Hayabusa AMICA)',
    tier: 'free',
  },
  {
    // Photomosaïque de Stooke (2000) : images Galileo SSI reprojetées avec le contrôle de position
    // de P. Thomas (Stooke Small Bodies Maps V2.0, document/951gaspra/gabestmo.jpg, 20 px/degré).
    // Domaine public, crédit requis. Grille : longitudes OUEST, 180 aux bords, 0 au centre, donc
    // l'Est vers la droite : le cadrage de l'application, rien à rouler. Recalage par l'OMBRAGE sur
    // la grille de Thomas en longitudes Est : pic à 0°, sans miroir ni pôle retourné (2026-10-05).
    body: 'gaspra',
    layer: 'surface',
    src: `${V1}/gaspra/gabestmo.jpg`,
    // Pas de 4k : la mosaïque fait 7 200 px, mais son 4k ne porte que 0,11 % de variance de plus
    // que le 2k, sous le plancher de `textureLadder.test.ts` (les images Galileo n'ont pas ce détail).
    resolutions: ['2k', '1k'],
    fillHoles: false,
    // COULEUR MOYENNE MESURÉE (2026-10-05) : chrominance des cubes couleur Galileo SSI
    // (galileo.ast-gaspra.color_geom_cubes, PDS) à 671/559/404 nm, séries B, D, E, posée sur la
    // luminance de la mosaïque. Reproduire : scripts/measure-mean-colour.mjs --bands 2,1,0 sur
    // les six cubes (A et F n'ont pas trois bandes, C est écartée : bandes décalées d'un cran).
    tint: [255, 241, 216],
    source:
      'https://sbnarchive.psi.edu/pds3/multi_mission/MULTI_SA_MULTI_6_STOOKEMAPS_V2_0/document/aamapdesc.html',
    license: 'public-domain',
    credit: 'Stooke, P., Stooke Small Bodies Maps V2.0, NASA PDS (Galileo SSI)',
    tier: 'free',
  },
  {
    // Carte de 2015 (V3.0), qui remplace celle du 2026-10-05 : même auteur, deux fois plus fine (7 200 px), sans les coins
    // noirs laissés entre les images. Nord en haut, 0 au bord gauche, Est à droite (guide) : roulée d'un demi-tour. Le
    // recalage par l'ombrage rend 180° avant ce demi-tour, sans miroir, 7,8 écarts-types au-dessus des autres repères.
    body: 'ida',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/ida_cylindrical_rev_mosaic.jpg`,
    edition: 'stooke_v3',
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    tint: null,
    ...STOOKE_V3,
    credit: 'Stooke, P., Stooke Small Bodies Maps V3.0, NASA PDS (Galileo SSI)',
  },
  {
    // Un DESSIN (relief ombré tracé d'après les images de Voyager), pas une photo : la fiche le dit. Teinte approchée, celle de
    // la texture générée qu'il remplace. Même auteur que le modèle de forme, 0 au centre.
    body: 'amalthea',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/amalcyl.jpg`,
    edition: 'stooke_v3',
    // Le 2k n'ajoutait que 0,10 % de variance : un lavis n'a pas ce détail.
    resolutions: ['1k'],
    fillHoles: false,
    tint: [160, 70, 59],
    evenTint: true,
    ...STOOKE_V3,
    credit:
      'Stooke, P., Stooke Small Bodies Maps V3.0, NASA PDS (dessin d’après Voyager), teinte ajoutée',
  },
  {
    // Photomosaïque Viking et MRO (V3.0). Elle remplace un DESSIN au lavis (NASA 3D Resources) dont un quart était vide.
    // Même grille : Voltaire et Swift y tombent aux coordonnées de l'UAI.
    body: 'deimos',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/deimos_cyl_viking_mro.jpg`,
    edition: 'stooke_v3',
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    tint: null,
    ...STOOKE_V3,
    credit:
      'Stooke, P., Stooke Small Bodies Maps V3.0, NASA PDS (Viking Orbiter, MRO HiRISE)',
  },
  {
    // Photomosaïque de l'auteur du modèle, au repère du modèle ; éclairage du survol retiré, vide repéré
    // (`prepare-small-body-maps.mjs`).
    body: 'tempel-1',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/tempel-1_map.png`,
    resolutions: ['2k', '1k'],
    neverSeen: true,
    fillHoles: false,
    tint: null,
    source:
      'https://pdssbn.astro.umd.edu/holdings/dif-c-hriv_its_mri-5-tempel1-shape-v2.0/dataset.shtml',
    license: 'public-domain',
    credit:
      'Farnham, T.L. and Thomas, P.C., DIF-C-HRIV/ITS/MRI-5-TEMPEL1-SHAPE-V2.0, NASA PDS (Deep Impact, Stardust-NExT), données modifiées',
    tier: 'free',
  },
  {
    // Carte de l'équipe des caméras de Cassini, cadre retiré, éclairage du survol retiré, vide repéré
    // (`prepare-small-body-maps.mjs`). Grille : 0 au centre.
    body: 'phoebe',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/phoebe_map.png`,
    resolutions: ['2k', '1k'],
    neverSeen: true,
    fillHoles: false,
    tint: null,
    source: 'https://images.nasa.gov/details/PIA07775',
    license: 'public-domain',
    credit: 'NASA/JPL/Space Science Institute (PIA07775), données modifiées',
    tier: 'free',
  },
  {
    body: 'hartley-2',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/hartley-2_map.png`,
    resolutions: ['2k', '1k'],
    neverSeen: true,
    fillHoles: false,
    tint: null,
    source:
      'https://pdssbn.astro.umd.edu/holdings/dif-c-hriv_mri-5-hartley2-shape-v1.0/dataset.shtml',
    license: 'public-domain',
    credit:
      'Farnham, T.L. and Thomas, P.C., DIF-C-HRIV/MRI-5-HARTLEY2-SHAPE-V1.0, NASA PDS (EPOXI), données modifiées',
    tier: 'free',
  },
  {
    body: 'steins',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/steins_map.png`,
    resolutions: ['2k', '1k'],
    neverSeen: true,
    fillHoles: false,
    tint: null,
    ...STOOKE_V3,
    credit:
      'Stooke, P., Stooke Small Bodies Maps V3.0, NASA PDS (Rosetta OSIRIS), données modifiées',
  },

  {
    // Carte FABRIQUÉE : aucune n'est publiée. Onze images L'LORRI de Lucy (2023-11-01) posées sur le relief que `pnpm pose:spice
    // stereo dinkinesh-lucy` tire de vingt-sept d'entre elles (seconde édition ; la première les posait sur une toupie lisse) :
    // `pnpm pose:spice map dinkinesh-lucy --step 0.125`, puis `compose-albedo-texture.mjs` avec le même fichier en trois bandes,
    // `--albedo 0.27` et `--width 2880`. Grille : 0 au centre. Sol jamais vu : teinte moyenne, déjà comblée.
    body: 'dinkinesh',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/dinkinesh_lucy_relief_map.png`,
    edition: 'lucy_relief',
    resolutions: ['2k', '1k'],
    fillHoles: false,
    tint: null,
    source:
      'https://pdssbn.astro.umd.edu/holdings/pds4-lucy.llorri:data_dinkinesh_partially_processed-v1.0/',
    license: 'public-domain',
    credit:
      'NASA/Johns Hopkins APL/SwRI (Lucy L’LORRI), NASA PDS, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE : aucune n'est publiée. Dix-sept images L'LORRI de Lucy (2025-04-20) posées sur le modèle livré :
    // `pnpm pose:spice map donaldjohanson-lucy --step 0.125`, puis `compose-albedo-texture.mjs` avec le même fichier en trois
    // bandes, `--albedo 0.103` et `--width 2880`. Grille : 0 au centre. Sol jamais vu : teinte moyenne, déjà comblée.
    body: 'donaldjohanson',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/donaldjohanson_lucy_map.png`,
    resolutions: ['2k', '1k'],
    fillHoles: false,
    tint: null,
    source:
      'https://pdssbn.astro.umd.edu/holdings/pds4-lucy.llorri:data_donaldjohanson_partially_processed-v1.0/',
    license: 'public-domain',
    credit:
      'NASA/Johns Hopkins APL/SwRI (Lucy L’LORRI), NASA PDS, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-28 : aucune n'est publiée. Cinquante-deux images de Cassini (2005 à 2016) posées sur le modèle
    // livré, chacune avec sa propre orientation puisque ce corps culbute : `pnpm pose:spice align hyperion-cassini`, puis `motion`
    // (la mécanique remet ensemble les passages qui ne se voient que par leurs bords, d'où cette seconde édition), puis `map`, puis
    // `compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.3` (NSSDCA), `--width 2048` et
    // `--max-saturated 0.5`. Teinte mesurée par la même caméra le 2016-08-22 (filtres BL1, GRN et RED, phase 0,9 degré), passée par les
    // fonctions CIE 1931 de `generate-giant-colours.mjs`. Grille : 0 au centre.
    body: 'hyperion',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/hyperion_cassini_motion_map.png`,
    edition: 'cassini_iss_motion',
    resolutions: ['2k', '1k'],
    fillHoles: false,
    tint: [255, 246, 239],
    evenTint: true,
    source: 'https://opus.pds-rings.seti.org/holdings/calibrated/COISS_2xxx/',
    license: 'public-domain',
    credit:
      'NASA/JPL/Space Science Institute (Cassini ISS), PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-28 : aucune n'est publiée. Quatre images NAC de Voyager 2 d'août 1989 (VGISS_8207, GEOMED) posées sur
    // la forme de Stooke : `pnpm pose:spice map proteus-voyager --step 0.25`, puis `compose-albedo-texture.mjs` avec le même fichier en
    // trois bandes, `--albedo 0.1` (NSSDCA) et `--width 720`. Palier de base à la largeur de la source : la photo fine, lissée à 11 km,
    // ne porte qu'environ 240 px de circonférence. Grille : 0 au centre. Sol jamais vu : teinte moyenne, déjà comblée.
    body: 'proteus',
    layer: 'surface',
    src: `${VOYAGER_MOONS}/proteus_voyager_map.png`,
    edition: 'voyager2_1989',
    resolutions: ['1k'],
    baseTierAtSourceWidth: true,
    fillHoles: false,
    source:
      'https://opus.pds-rings.seti.org/holdings/volumes/VGISS_8xxx/VGISS_8207/',
    license: 'public-domain',
    credit:
      'NASA/JPL Voyager 2 ISS, PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-28 : aucune n'est publiée. Onze images L'LORRI (2015-07-13 et 14) posées sur la forme de Porter (2021) :
    // `pnpm pose:spice map nix-newhorizons --step 0.25`, puis `compose-albedo-texture.mjs` avec le même fichier en trois bandes,
    // `--albedo 0.56` (NSSDCA), `--width 1440` et `--max-saturated 0.5`. Grille : 0 au centre. Sol jamais vu : teinte moyenne, déjà comblée.
    body: 'nix',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/nix_lorri_map.png`,
    edition: 'nh_lorri',
    resolutions: ['1k'],
    fillHoles: false,
    tint: null,
    source:
      'https://opus.pds-rings.seti.org/holdings/volumes/NHxxLO_xxxx/NHPELO_2001/',
    license: 'public-domain',
    credit:
      'NASA/Johns Hopkins APL/SwRI (New Horizons LORRI), PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Carte FABRIQUÉE le 2026-12-28 : aucune n'est publiée. Six images L'LORRI (2015-07-13 et 14) posées sur la forme de Porter (2021) :
    // `pnpm pose:spice map hydra-newhorizons --step 0.25`, puis `compose-albedo-texture.mjs` avec le même fichier en trois bandes,
    // `--albedo 0.83` (NSSDCA), `--width 1440` et `--max-saturated 0.5`. Grille : 0 au centre. Sol jamais vu : teinte moyenne, déjà comblée.
    body: 'hydra',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/hydra_lorri_map.png`,
    edition: 'nh_lorri',
    resolutions: ['1k'],
    fillHoles: false,
    tint: null,
    source:
      'https://opus.pds-rings.seti.org/holdings/volumes/NHxxLO_xxxx/NHPELO_2001/',
    license: 'public-domain',
    credit:
      'NASA/Johns Hopkins APL/SwRI (New Horizons LORRI), PDS Ring-Moon Systems Node, données modifiées',
    tier: 'free',
  },
  {
    // Atlas du modèle livré (`bake-source-atlas.mjs`) : la carte d'albédo que Porter et al. publient avec leur modèle. Carré.
    body: 'arrokoth',
    layer: 'surface',
    // Couleur MOYENNE mesurée par la caméra MVIC (cube CA05, `nh_derived:arrokoth_composition`) : la réflectance monte de 26,9 %
    // par 100 nm autour de 550 nm (Grundy et al. 2020 publient 27 %). Ce spectre, sous la lumière du jour et les fonctions CIE
    // 1931 de `generate-giant-colours.mjs`, donne cette teinte.
    src: `${SMALL_BODY_MAPS}/arrokoth_atlas.png`,
    edition: 'mvic_colour',
    resolutions: ['1k'],
    fillHoles: false,
    tint: [255, 231, 198],
    evenTint: true,
    source:
      'https://pdssbn.astro.umd.edu/holdings/pds4-nh_derived:arrokoth_shapemodel_porter2024-v1.0/',
    license: 'public-domain',
    credit:
      'Porter, S. et al. 2024, Arrokoth Albedo Map, NASA PDS (New Horizons LORRI), données modifiées',
    tier: 'free',
  },

  {
    // Carte FABRIQUÉE le 2026-12-28 : aucune n'est publiée. Onze photos du VLT (SPHERE, 2017 et 2019) lues dans la figure B.2 de
    // Vernazza et al. 2021 et posées sur le modèle livré : `pnpm pose:spice fetch pallas-vlt`, puis `scale`, puis `map`, puis
    // `compose-albedo-texture.mjs` avec le même fichier en trois bandes, `--albedo 0.155` (SBDB) et `--width 720`. Palier de base à la
    // largeur de la source. Grille : 0 au centre. Bande jamais bien vue près de l'équateur : teinte moyenne, déjà comblée.
    body: 'pallas',
    layer: 'surface',
    src: `${SMALL_BODY_MAPS}/pallas_vlt_map.png`,
    edition: 'vlt_sphere',
    resolutions: ['1k'],
    baseTierAtSourceWidth: true,
    fillHoles: false,
    source:
      'https://www.eso.org/public/archives/releases/sciencepapers/eso2114/eso2114a.pdf',
    license: 'CC-BY-4.0',
    credit:
      'Vernazza et al. 2021 (A&A 654, A56), ESO VLT/SPHERE, CC BY 4.0, données modifiées',
    tier: 'free',
  },

  // --- À traiter / manquants (voir docs/private/TEXTURE_LICENSING_AUDIT.md) ---
  // halley : garder la carte Stooke actuelle (crédit Philip Stooke / NASA PDS requis).
  // hygiea : douze autres photos du VLT existent (même article, figure B.9), mais deux des dates imprimées contredisent la taille du disque,
  //   donc sa face n'est pas connue → couleur unie via fallbackColor, pas d'import.
  // --- Éditions OPAL datées (GAL-ATMOSPHERES-001), une entrée par observation ---
  {
    // Hubble OPAL, rotation 2015a (2015-01-19, README : bord gauche = 360 degrés Ouest System III, décroissant vers la droite).
    body: 'jupiter',
    layer: 'surface',
    edition: 'opal_2015a_natural',
    src: `${GIANTS}/jupiter-2015a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2020a (2020-08-24/25, même cadrage).
    body: 'jupiter',
    layer: 'surface',
    edition: 'opal_2020a_natural',
    src: `${GIANTS}/jupiter-2020a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2018a (2018-06-06, observée de -8 à +90 degrés (anneaux ouverts), même cadrage).
    body: 'saturn',
    layer: 'surface',
    edition: 'opal_2018a_natural',
    src: `${GIANTS}/saturn-2018a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2026a (2026-09-14, cycle 33), même cadrage.
    body: 'saturn',
    layer: 'surface',
    edition: 'opal_2026a_natural',
    src: `${GIANTS}/saturn-2026a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2022a (2022-09-21/22, bandes partielles au Sud (anneaux), même cadrage).
    body: 'saturn',
    layer: 'surface',
    edition: 'opal_2022a_natural',
    src: `${GIANTS}/saturn-2022a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 3,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2015a (2015-09-12, README : bord gauche = 0 degré Est, croissant vers la droite).
    body: 'uranus',
    layer: 'surface',
    edition: 'opal_2015a_natural',
    src: `${GIANTS}/uranus-2015a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2020a (2020-10-08/09, même cadrage).
    body: 'uranus',
    layer: 'surface',
    edition: 'opal_2020a_natural',
    src: `${GIANTS}/uranus-2020a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2026a (2026-10-19, README : bord DROIT = 0 degré Est, croissant vers la GAUCHE (retournée)).
    body: 'uranus',
    layer: 'surface',
    edition: 'opal_2026a_natural',
    src: `${GIANTS}/uranus-2026a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    flipLongitude: true,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2015a (2015-09-18, README : bord gauche = 180 degrés Ouest, décroissant vers la droite (déjà centrée sur 0)).
    body: 'neptune',
    layer: 'surface',
    edition: 'opal_2015a_natural',
    src: `${GIANTS}/neptune-2015a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 0,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2018a (2018-09, README : bord gauche = 360 degrés Ouest ; pannes de gyroscope, couverture partielle de certains filtres).
    body: 'neptune',
    layer: 'surface',
    edition: 'opal_2018a_natural',
    src: `${GIANTS}/neptune-2018a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
  {
    // Hubble OPAL, rotation 2026a (2026-08-31, README : bord gauche = 360 degrés Ouest).
    body: 'neptune',
    layer: 'surface',
    edition: 'opal_2026a_natural',
    src: `${GIANTS}/neptune-2026a.png`,
    resolutions: ['4k', '2k', '1k'],
    fillHoles: false,
    centerLongitude: 180,
    trimInclusiveGrid: true,
    baseTierAtSourceWidth: true,
    unobserved: 'latitude-band-mean',
    unobservedMarginDeg: 2,
    unobservedBandDeg: 2,
    ...OPAL,
  },
];

/**
 * Comble les pixels ~noirs (zones non imagées) : on part de l'image, on la floute
 * fortement pour propager les couleurs voisines, et on ne substitue QUE là où l'original
 * est quasi noir. Simple, sans faux détail inventé — juste une continuité de teinte.
 */
/**
 * Met au NOIR les pixels entièrement transparents, et à eux seuls.
 *
 * Pourquoi. Un JPEG n'a pas d'alpha : on le jetait (`removeAlpha`). Quand sharp rééchantillonne
 * vraiment, il gère l'alpha en interne et un pixel entièrement transparent ressort noir ; quand
 * la taille demandée ÉGALE celle de la source, il ne rééchantillonne pas, et le RVB « caché »
 * derrière un alpha nul — BLANC dans le PNG de l'anneau de Saturne — ressortait tel quel. Le 8k
 * portait ainsi un bord intérieur blanc opaque (l'anneau lit ce JPEG comme alphaMap), dessiné en
 * haute qualité comme une ellipse lumineuse autour de la planète ; 1k, 2k et 4k étaient justes.
 *
 * Pourquoi pas `flatten` sur le noir : il multiplie aussi la couleur des pixels SEMI-transparents
 * par leur alpha. Mesuré contre l'alpha réel du PNG, la couleur non prémultipliée des niveaux
 * livrés en est plus proche (écart moyen 0,315 contre 0,380), et c'est ce que montrent déjà les
 * qualités moyenne et basse : on reproduit donc ce comportement-là, à toutes les tailles.
 */
async function blackenTransparent(pipeline, width, height) {
  const meta = await pipeline.clone().metadata();
  if (!meta.hasAlpha) return pipeline;
  const { data, info } = await pipeline
    .clone()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  for (let i = 0; i < width * height; i++) {
    const o = i * ch;
    if (data[o + ch - 1] === 0) data[o] = data[o + 1] = data[o + 2] = 0;
  }
  return sharp(data, { raw: { width, height, channels: ch } });
}

/**
 * Roule une image équirectangulaire d'une demi-largeur : une source centrée sur 180° Est devient
 * centrée sur 0, le cadrage de l'application. Sans cela, le drapé d'un modèle de forme tourne la
 * surface d'un demi-tour sur sa forme, sans aucune erreur : c'est ce qu'a porté Bennu du lot 16
 * au 2026-10-04 (étiquette ISIS `CenterLongitude = 180.0`, recalage pente/variance à 179°).
 */
async function rollHalfTurn(pipeline, width, height) {
  const { data, info } = await pipeline
    .clone()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const out = Buffer.alloc(data.length);
  const half = Math.floor(width / 2);
  for (let y = 0; y < height; y++) {
    const row = y * width * ch;
    data.copy(out, row + (width - half) * ch, row, row + half * ch);
    data.copy(out, row, row + half * ch, row + width * ch);
  }
  return sharp(out, { raw: { width, height, channels: ch } });
}

/** Marge autour de la région jamais vue : la réduction de la mosaïque y mêle le noir au bord des images. */
const NEVER_SEEN_MARGIN_PX = 2;

/**
 * Teinte une image grise en gardant les MÊMES rapports entre canaux, en lumière linéaire, du sombre au clair : `tint` de sharp
 * ajoute une chrominance fixe, si bien qu'un rouge saturé vire au gris dans l'ombre et au rose dans le clair. L'image est
 * assombrie juste assez pour que le point le plus clair ne sature pas ; la luminosité affichée se règle sur l'albédo publié.
 */
async function evenlyTinted(pipe, tint) {
  const { data, info } = await pipe
    .greyscale()
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const linear = (v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const encoded = (v) =>
    v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  const channels = tint.map((v) => linear(v / 255));
  const scale =
    1 /
    (Math.max(...channels) *
      linear(data.reduce((m, v) => (v > m ? v : m), 1) / 255));
  const out = Buffer.alloc(data.length * 3);
  data.forEach((v, i) => {
    channels.forEach((c, k) => {
      out[i * 3 + k] = Math.round(255 * encoded(linear(v / 255) * c * scale));
    });
  });
  return sharp(out, {
    raw: { width: info.width, height: info.height, channels: 3 },
  });
}

/** La région jamais vue prend la teinte moyenne du sol vu (`scripts/lib/never-seen.mjs`) ; la part VUE est imprimée. */
async function flattenNeverSeen(pipeline, width, height) {
  const { data, info } = await pipeline
    .clone()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const done = fillNeverSeen(
    data,
    width,
    height,
    info.channels,
    NEVER_SEEN_MARGIN_PX
  );
  if (!done.tone) throw new Error('neverSeen : aucune région sans donnée');
  console.log(
    `  surface vue : ${((1 - done.share) * 100).toFixed(1)} %, le reste d'une teinte unie ${done.tone.join(' ')}`
  );
  return sharp(data, { raw: { width, height, channels: info.channels } });
}

async function fillBlackHoles(pipeline, width, height, keepShadows = false) {
  // RGB pur, sans alpha : ensureAlpha(0) rendrait tout transparent → noir au ré-encodage JPEG.
  const base = await pipeline
    .clone()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = base;
  const ch = info.channels;
  // version très floutée comme "remplissage"
  const blurred = await sharp(data, { raw: { width, height, channels: ch } })
    .blur(Math.max(8, Math.round(width / 128)))
    .raw()
    .toBuffer();
  // `keepShadows` : seules les LACUNES (voisinage clair) sont comblées, les OMBRES (voisinage sombre) restent telles
  // quelles (GAL-SURFACE-DEPTH-001, `scripts/lib/dark-regions.mjs`). Sans lui, tout pixel <= 8 est comblé (historique).
  let gapMask = null;
  if (keepShadows) {
    const lumOf = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const o = i * ch;
      lumOf[i] = ((data[o] + data[o + 1] + data[o + 2]) / 3) | 0;
    }
    const classified = classifyDarkRegions(lumOf, width, height);
    gapMask = classified.gap;
    console.log(
      `  zones sombres : ${classified.gapComponents} lacunes (${classified.gapPixels} px comblés), ${classified.shadowComponents} ombres (${classified.shadowPixels} px conservés)`
    );
  }
  for (let i = 0; i < width * height; i++) {
    const o = i * ch;
    const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
    if (gapMask ? gapMask[i] === 1 : lum <= 8) {
      data[o] = blurred[o];
      data[o + 1] = blurred[o + 1];
      data[o + 2] = blurred[o + 2];
    }
  }
  return sharp(data, { raw: { width, height, channels: ch } });
}

/**
 * Lit une image PDS3 à étiquette ATTACHÉE (`.IMG`, comme les mosaïques Cassini ISS du volume
 * `coiss_3006`) et la rend comme entrée brute de sharp. Tout se LIT dans l'étiquette, et tout ce
 * que ce lecteur ne sait pas traiter est REFUSÉ : un octet de 16 bits lu comme 8, ou une carte
 * dont le bord gauche n'est pas l'antiméridien, rendrait une texture plausible et fausse.
 *
 * Le seul cadrage accepté est celui des autres textures : cylindrique simple, centrée sur 0,
 * de -180° à +180° Est de gauche à droite. Une étiquette en longitudes OUEST avec
 * `WESTERNMOST_LONGITUDE = 180` à gauche décrit exactement ce cadrage (Mimas, vérifié le
 * 2026-10-04 sur le cratère Herschel, à sa longitude du gazetteer et non à son miroir).
 */
function readPds3Image(path) {
  const buffer = readFileSync(path);
  const head = buffer.subarray(0, 64 * 1024).toString('latin1');
  const label = head.slice(0, head.search(/^END\s*$/m));
  const value = (key) => {
    const match = new RegExp(`^\\s*${key}\\s*=\\s*"?([^"\\r\\n<]+)`, 'm').exec(
      label
    );
    if (!match) throw new Error(`${path} : ${key} absent de l'étiquette`);
    return match[1].trim();
  };
  const recordBytes = Number(value('RECORD_BYTES'));
  const imageRecord = Number(value('\\^IMAGE'));
  const width = Number(value('LINE_SAMPLES'));
  const height = Number(value('LINES'));
  const refuse = (why) => {
    throw new Error(`${path} : ${why}, non pris en charge`);
  };
  if (value('SAMPLE_BITS') !== '8')
    refuse(`SAMPLE_BITS ${value('SAMPLE_BITS')}`);
  if (value('MAP_PROJECTION_TYPE') !== 'SIMPLE CYLINDRICAL')
    refuse(`projection ${value('MAP_PROJECTION_TYPE')}`);
  // Le bord GAUCHE est la longitude la plus à l'Ouest dans les deux conventions : 180 en
  // longitudes Ouest, -180 en longitudes Est. Les deux décrivent l'antiméridien.
  const leftEdge = Number(value('WESTERNMOST_LONGITUDE'));
  if (Number(value('CENTER_LONGITUDE')) !== 0 || Math.abs(leftEdge) !== 180)
    refuse(
      `cadrage centré sur ${value('CENTER_LONGITUDE')}, bord gauche ${leftEdge}`
    );
  const offset = (imageRecord - 1) * recordBytes;
  const pixels = buffer.subarray(offset, offset + width * height);
  if (pixels.length !== width * height) refuse('fichier tronqué');
  return { input: pixels, options: { raw: { width, height, channels: 1 } } };
}

/**
 * Une carte d'atmosphère préparée (`unobserved: 'latitude-band-mean'`, cf. en-tête) : grille
 * inclusive retirée, longitude retournée si la source l'exige, latitudes partielles complétées par leur
 * moyenne zonale, latitudes vides par la moyenne des bords. Rend une entrée brute de sharp.
 */
async function prepareAtmosphereMap(entry) {
  const raw = await sharp(entry.src, { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let W = raw.info.width;
  let H = raw.info.height;
  const srcW = W;
  if (entry.trimInclusiveGrid) {
    W -= 1;
    H -= 1;
  }
  const C = 3;
  const data = Buffer.alloc(W * H * C);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sx = entry.flipLongitude ? W - 1 - x : x;
      const i = (y * srcW + sx) * 4;
      const o = (y * W + x) * C;
      // Un pixel transparent est non observé : il compte comme noir.
      const a = raw.data[i + 3];
      data[o] = a ? raw.data[i] : 0;
      data[o + 1] = a ? raw.data[i + 1] : 0;
      data[o + 2] = a ? raw.data[i + 2] : 0;
    }
  const black = (o) => Math.max(data[o], data[o + 1], data[o + 2]) < 6;
  const rowsPerDeg = H / 180;
  const marginRows = Math.round((entry.unobservedMarginDeg ?? 0) * rowsPerDeg);
  const marginCols = Math.round(((entry.unobservedMarginDeg ?? 0) * W) / 360);
  // 1. Lignes vides (ou presque) ; marge en latitude autour d'elles.
  const empty = new Array(H).fill(false);
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (black((y * W + x) * C)) n++;
    empty[y] = n >= W * 0.95;
  }
  const emptyCore = empty.slice();
  for (let y = 0; y < H; y++)
    if (emptyCore[y])
      for (let d = -marginRows; d <= marginRows; d++)
        if (y + d >= 0 && y + d < H) empty[y + d] = true;
  // 2. Masque des pixels manquants, DILATÉ en latitude ET en longitude (les franges du bord de la
  // couverture sont des pointes verticales : une marge en longitude seule les laissait), puis les lignes
  // partielles complétées par leur moyenne zonale.
  const raw0 = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (empty[y] || black((y * W + x) * C)) raw0[y * W + x] = 1;
  const horiz = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (raw0[y * W + x])
        for (let d = -marginCols; d <= marginCols; d++)
          horiz[y * W + ((x + d + W) % W)] = 1;
  const missing = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (horiz[y * W + x])
        for (let d = -marginRows; d <= marginRows; d++)
          if (y + d >= 0 && y + d < H) missing[(y + d) * W + x] = 1;
  const replacedPixel = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    if (empty[y]) continue;
    const sum = [0, 0, 0];
    let n = 0;
    for (let x = 0; x < W; x++)
      if (!missing[y * W + x]) {
        const o = (y * W + x) * C;
        sum[0] += data[o];
        sum[1] += data[o + 1];
        sum[2] += data[o + 2];
        n++;
      }
    if (n === W) continue;
    if (n < W * 0.05) {
      empty[y] = true;
      continue;
    }
    for (let x = 0; x < W; x++)
      if (missing[y * W + x]) {
        const o = (y * W + x) * C;
        data[o] = Math.round(sum[0] / n);
        data[o + 1] = Math.round(sum[1] / n);
        data[o + 2] = Math.round(sum[2] / n);
        replacedPixel[y * W + x] = 1;
      }
  }
  // 3. Lignes vides : moyenne mesurée des bords observés (calotte) ou passage linéaire (bande).
  const band = Math.max(
    1,
    Math.round((entry.unobservedBandDeg ?? 2) * rowsPerDeg)
  );
  const bandMean = (from, step) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = from, k = 0; y >= 0 && y < H && k < band; y += step) {
      if (empty[y]) break;
      k++;
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * C;
        sum[0] += data[o];
        sum[1] += data[o + 1];
        sum[2] += data[o + 2];
        n++;
      }
    }
    return n ? sum.map((v) => v / n) : null;
  };
  for (let y = 0; y < H;) {
    if (!empty[y]) {
      y++;
      continue;
    }
    let end = y;
    while (end < H && empty[end]) end++;
    const above = y > 0 ? bandMean(y - 1, -1) : null;
    const below = end < H ? bandMean(end, 1) : null;
    if (!above && !below)
      throw new Error(`${entry.src} : aucune latitude observée`);
    for (let r = y; r < end; r++) {
      const t = above && below ? (r - y + 1) / (end - y + 1) : 0;
      const colour =
        above && below
          ? above.map((a, i) => a + (below[i] - a) * t)
          : (above ?? below);
      for (let x = 0; x < W; x++) {
        const o = (r * W + x) * C;
        data[o] = Math.round(colour[0]);
        data[o + 1] = Math.round(colour[1]);
        data[o + 2] = Math.round(colour[2]);
        replacedPixel[r * W + x] = 1;
      }
    }
    y = end;
  }
  // 4. Part de la SURFACE complétée (aire : cosinus de la latitude du centre de la ligne).
  let area = 0;
  let filled = 0;
  for (let y = 0; y < H; y++) {
    const weight = Math.cos(((90 - (y + 0.5) / rowsPerDeg) * Math.PI) / 180);
    for (let x = 0; x < W; x++) {
      area += weight;
      if (replacedPixel[y * W + x]) filled += weight;
    }
  }
  console.log(
    `  surface complétée : ${((filled / area) * 100).toFixed(1)} % (latitudes partielles par leur moyenne zonale, vides par la moyenne des bords) ; carte ${W}×${H}`
  );
  return {
    input: data,
    options: { raw: { width: W, height: H, channels: C } },
  };
}

const prepared = new Map();

/** La source d'une entrée, ouverte par sharp ; une image PDS3 passe par son étiquette. */
function openSource(entry) {
  if (prepared.has(entry)) {
    const { input, options } = prepared.get(entry);
    return sharp(input, { ...options, limitInputPixels: false });
  }
  if (/\.img$/i.test(entry.src)) {
    const { input, options } = readPds3Image(entry.src);
    return sharp(input, { ...options, limitInputPixels: false });
  }
  return sharp(entry.src, { limitInputPixels: false });
}

async function importOne(entry) {
  if (ONLY && entry.body !== ONLY) return;
  if (!existsSync(entry.src)) {
    console.warn(`⚠  Source introuvable : ${entry.src}`);
    return;
  }

  if (entry.unobserved !== undefined && !prepared.has(entry)) {
    if (entry.unobserved !== 'latitude-band-mean')
      throw new Error(
        `${entry.body} : unobserved ${entry.unobserved} non pris en charge`
      );
    prepared.set(entry, await prepareAtmosphereMap(entry));
  }
  const meta = await openSource(entry).metadata();
  const srcWidth = meta.width ?? 0;
  const srcHeight = meta.height ?? 0;
  const outDir = join(TEX_DIR, entry.body);

  // Un anneau (ou toute source non 2:1) garde son ratio d'origine : on ne downscale que la
  // largeur, la hauteur suit le ratio source. Forcer 2:1 déformerait la bande radiale.
  const isEqui = Math.abs(srcWidth / srcHeight - 2) < 0.05;
  const heightFor = (w) =>
    isEqui ? Math.round(w / 2) : Math.round((w * srcHeight) / srcWidth);

  const base = baseName(entry.body, entry.layer, entry.edition);
  console.log(
    `\n${entry.body}/${base}  (source ${srcWidth}×${srcHeight} ${meta.format}${isEqui ? '' : ' — ratio préservé'})`
  );

  // Cibles réellement générables (pas d'upscale au-delà de la source).
  // Le palier de base à la largeur de la source quand elle est plus étroite (`baseTierAtSourceWidth`).
  const baseAtSource =
    entry.baseTierAtSourceWidth && srcWidth < QUALITY_WIDTH['1k'];
  const widthOf = (q) =>
    baseAtSource && q === '1k' ? srcWidth : QUALITY_WIDTH[q];
  const targets = entry.resolutions.filter((q) => widthOf(q) <= srcWidth);
  const dropped = entry.resolutions.filter((q) => widthOf(q) > srcWidth);
  if (dropped.length) {
    console.log(
      `  (ignoré, > source : ${dropped.join(', ')} — la source ne fait que ${srcWidth}px)`
    );
  }

  for (const q of targets) {
    const width = widthOf(q);
    const height = heightFor(width);
    const dst = join(outDir, `${base}_${q}.jpg`);
    const label = `${entry.body}/${base}_${q} (${width}×${height})`;

    if (DRY_RUN) {
      console.log(`  · ${label}${entry.fillHoles ? ' +fill' : ''}`);
      continue;
    }

    mkdirSync(outDir, { recursive: true });
    let pipe = openSource(entry)
      .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
      .toColourspace('srgb');
    // N&B → RGB (+ teinte optionnelle). Les pixels ENTIÈREMENT transparents passent d'abord au
    // noir : cf. `blackenTransparent`.
    pipe = (await blackenTransparent(pipe, width, height)).removeAlpha();
    if (entry.tint && entry.evenTint) {
      pipe = await evenlyTinted(pipe, entry.tint);
    } else if (entry.tint) {
      pipe = pipe.tint({
        r: entry.tint[0],
        g: entry.tint[1],
        b: entry.tint[2],
      });
    }
    if (entry.neverSeen) pipe = await flattenNeverSeen(pipe, width, height);
    if (entry.fillHoles) {
      pipe = await fillBlackHoles(
        pipe,
        width,
        height,
        entry.keepShadows === true
      );
    }
    if (entry.centerLongitude === 180) {
      pipe = await rollHalfTurn(pipe, width, height);
    } else if (
      entry.centerLongitude !== undefined &&
      entry.centerLongitude !== 0
    ) {
      throw new Error(
        `${entry.body} : centerLongitude ${entry.centerLongitude} non pris en charge (0 ou 180)`
      );
    }
    process.stdout.write(`  → ${label} … `);
    await pipe.jpeg({ quality: 88, progressive: true }).toFile(dst);
    console.log('OK');
  }

  console.log(
    `  provenance : ${entry.license} · ${entry.credit} · tier=${entry.tier}`
  );
}

for (const entry of IMPORTS) {
  await importOne(entry);
}

console.log(
  DRY_RUN
    ? '\nDry-run terminé.'
    : '\nImport terminé. Aligne `textureResolutions` (bodies.ts) et recopie la provenance dans sa fiche src/registry/products/textures/.'
);
