#!/usr/bin/env node
/* global console, process */
/**
 * LA LUMINOSITÉ AFFICHÉE DE CHAQUE SURFACE, DÉRIVÉE DE SON ALBÉDO PUBLIÉ (2026-10-07).
 *
 *   node scripts/measure-display-albedo.mjs           relevé imprimé, rien d'écrit
 *   node scripts/measure-display-albedo.mjs --write   écrit src/config/displayAlbedo.json
 *   node scripts/measure-display-albedo.mjs --check   code 1 si le fichier livré a dérivé
 *
 * Pour chaque corps du catalogue : l'albédo géométrique du RELEVÉ des sources
 * (`src/config/factSources.snapshot.json`, jamais une valeur saisie), la luminance linéaire
 * moyenne MESURÉE de sa plus petite texture de surface livrée, et le gain qui ramène l'une à
 * l'autre. La règle, la constante et la mesure vivent dans `src/core/displayAlbedo.ts`, chargé
 * par Vite comme le fait `compute-reflex-factor.mjs` : rien n'est recopié ici.
 *
 * Ordre des sources d'albédo : fiche de satellites du NSSDCA (albédo géométrique VISUEL), fiche
 * de corps du NSSDCA, puis la SBDB du JPL. Un corps dont la source donne DEUX valeurs (Japet,
 * « 0.05 / 0.5 ») ne reçoit aucun gain : aucun nombre unique ne le décrit, et la raison citée est
 * celle de la source.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DISPLAY_PER_ALBEDO as BAKED_PER_ALBEDO } from './display-albedo.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/config/displayAlbedo.json');
const RELIEF_OUT = join(ROOT, 'src/config/imaginedRelief.json');
const write = process.argv.includes('--write');
const check = process.argv.includes('--check');

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': join(ROOT, 'src') } },
});
const load = (path) => loader.ssrLoadModule(path);
const { CELESTIAL_CONFIG } = await load('/src/config/bodies.ts');
const { allBodies, texturePath, imaginedReliefPath, IMAGINED_RELIEF_QUALITY } =
  await load('/src/config/catalog.ts');
const rule = await load('/src/core/displayAlbedo.ts');
const { measuredTint } = await load('/src/core/measuredColour.ts');
await loader.close();

const snapshot = JSON.parse(
  readFileSync(join(ROOT, 'src/config/factSources.snapshot.json'), 'utf8')
);

/**
 * Un corps mesuré AVEC un autre, sous le nom de l'autre. La SBDB donne à 617 Patrocle 140 km de diamètre, plus que Patrocle
 * seul : c'est la surface des deux corps du couple, vus ensemble en infrarouge, donc l'albédo vaut pour les deux. Dinkinesh a
 * été mesuré de même, avant qu'on sache Selam à côté.
 */
const MEASURED_WITH = {
  menoetius: 'patroclus',
  selam: 'dinkinesh',
  // Personne n'a mesuré l'albédo de Queta ; l'article qui estime sa taille lui suppose celui d'Eurybate.
  queta: 'eurybates',
  // Veverka et al. (1996) mesurent 0,20 pour Dactyle et 0,21 pour Ida : le même sol, à la mesure près.
  dactyl: 'ida',
};

/** L'albédo publié d'un corps et l'endroit exact du relevé où il est lu. */
function publishedAlbedo(body) {
  const name = MEASURED_WITH[body] ?? body;
  const sat = snapshot.nssdcaSatellites?.[name]?.visualGeometricAlbedo;
  if (sat)
    return {
      value: sat.value,
      raw: sat.raw,
      path: `nssdcaSatellites.${name}.visualGeometricAlbedo`,
      url: snapshot.nssdcaSatellites[name].url,
    };
  const sheet = snapshot.nssdca?.bodies?.[name];
  if (sheet?.geometricAlbedo !== undefined)
    return {
      value: sheet.geometricAlbedo,
      raw: String(sheet.geometricAlbedo),
      path: `nssdca.bodies.${name}.geometricAlbedo`,
      url: sheet.url,
    };
  const moon = snapshot.nssdca?.plutoSmallMoons?.bodies?.[name];
  if (moon?.geometricAlbedo !== undefined)
    return {
      value: moon.geometricAlbedo,
      raw: String(moon.geometricAlbedo),
      path: `nssdca.plutoSmallMoons.bodies.${name}.geometricAlbedo`,
      url: snapshot.nssdca.plutoSmallMoons.url,
    };
  // Un article dont une citation VÉRIFIÉE donne l'albédo (2026-10-07) : SBDB n'en publie aucun
  // pour les planètes naines, Itokawa ni 67P.
  for (const [id, article] of Object.entries(snapshot.articles ?? {})) {
    const at = (article.albedoOf ?? []).findIndex((a) => a.body === name);
    if (at >= 0)
      return {
        value: article.albedoOf[at].value,
        raw: article.albedoOf[at].quote,
        path: `articles.${id}.albedoOf.${at}.value`,
        url: article.url,
      };
  }
  const small = snapshot.sbdb?.[name];
  if (small?.albedo)
    return {
      value: small.albedo.value,
      raw: String(small.albedo.value),
      path: `sbdb.${name}.albedo`,
      url: small.url,
    };
  return null;
}

/** La couleur publiée d'un corps (B-V, V-R) et son article, ou `null`. */
function publishedColour(name) {
  for (const [id, article] of Object.entries(snapshot.articles ?? {})) {
    const at = (article.colourOf ?? []).findIndex((c) => c.body === name);
    if (at >= 0)
      return {
        ...article.colourOf[at],
        source: { path: `articles.${id}.colourOf.${at}`, url: article.url },
      };
  }
  return null;
}

/** La preuve d'une atmosphère, citée, ou `undefined`. */
function atmosphereEvidence(name, config, layers) {
  if (config.atmosphereColor !== undefined || layers.includes('atmosphere'))
    return 'déclarée par le catalogue';
  if (layers.includes('clouds')) return 'nuages déclarés par le catalogue';
  const pressure = snapshot.nssdca?.bodies?.[name]?.surfacePressure;
  if (pressure && pressure.bar >= rule.ATMOSPHERE_MIN_SURFACE_PRESSURE_BAR)
    return `pression de surface « ${pressure.raw} », NSSDCA`;
  const quoted = Object.values(snapshot.articles ?? {}).find(
    (a) => a.atmosphereOf === name
  );
  if (quoted) return `« ${quoted.verifiedQuotes[0]} », ${quoted.url}`;
  return undefined;
}

/** Luminance linéaire moyenne de chaque relief imaginé : `components/celestial/imaginedRelief.ts` la ramène à la teinte mesurée. */
const relief = {};
for (const { name, config } of allBodies(CELESTIAL_CONFIG)) {
  if (!config.imaginedRelief) continue;
  const file = `public/assets/textures/${imaginedReliefPath(name)}_${IMAGINED_RELIEF_QUALITY}.jpg`;
  const { data, info } = await sharp(join(ROOT, file))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  relief[name] = round(
    rule.meanLinearLuminance(
      data,
      info.width,
      info.height,
      info.channels,
      false
    )
  );
}
const reliefText = `${JSON.stringify(relief, null, 2)}\n`;

const ORDER = ['1k', '2k', '4k', '8k'];
const rows = [];
for (const { name, config } of allBodies(CELESTIAL_CONFIG)) {
  const surface = config.textureResolutions?.surface ?? [];
  const level = ORDER.find((r) => surface.includes(r));
  const layers = Object.keys(config.textureResolutions ?? {});
  const candidate = {
    kind: config.kind,
    atmosphereEvidence: atmosphereEvidence(name, config, layers),
    hasSurfaceTexture: level !== undefined,
    ...(config.model?.albedo !== undefined
      ? { bakedAlbedo: config.model.albedo }
      : {}),
    hasPlainAlbedo:
      config.fallbackColor !== undefined && publishedAlbedo(name)?.value > 0,
  };
  const excluded = rule.displayAlbedoExclusion(candidate);
  if (excluded) {
    rows.push({
      body: name,
      rule: 'excluded',
      exclusion: excluded.kind,
      reason: excluded.reason,
    });
    continue;
  }
  if (!candidate.hasSurfaceTexture && candidate.bakedAlbedo === undefined) {
    // Une teinte unie : la même règle, sur une « texture » d'un seul pixel.
    const { value, path, url } = publishedAlbedo(name);
    const c = config.fallbackColor;
    const colour = publishedColour(name);
    if (colour) {
      const tint = measuredTint(colour, publishedColour('sun'), value);
      if (tint !== c)
        throw new Error(
          `${name} : sa couleur mesurée donne fallbackColor 0x${tint.toString(16).padStart(6, '0')}, la fiche dit 0x${c.toString(16).padStart(6, '0')}`
        );
    }
    const mean = rule.meanLinearLuminance(
      [(c >> 16) & 255, (c >> 8) & 255, c & 255],
      1,
      1,
      3,
      true
    );
    rows.push({
      body: name,
      rule: 'plain',
      albedo: value,
      source: { path, url },
      ...(MEASURED_WITH[name] ? { measuredWith: MEASURED_WITH[name] } : {}),
      ...(colour ? { colourSource: colour.source } : {}),
      tintLuminance: round(mean),
      gain: round(rule.displayGain(value, mean)),
    });
    continue;
  }
  if (!candidate.hasSurfaceTexture) {
    // Couleur cuite à l'albédo du modèle (sa propre référence, `albedoSource`).
    rows.push({
      body: name,
      rule: 'baked',
      albedo: config.model.albedo,
      gain: round(rule.bakedGain(BAKED_PER_ALBEDO)),
    });
    continue;
  }
  const albedo = publishedAlbedo(name);
  if (!albedo) {
    rows.push({
      body: name,
      rule: 'excluded',
      exclusion: 'noAlbedo',
      reason: 'aucun albédo géométrique dans les sources du relevé',
    });
    continue;
  }
  if (albedo.value === null) {
    // Deux albédos (Japet, « 0.05 / 0.5 ») : le rapport qu'il faudrait reproduire, LU, et celui
    // que la carte livrée porte, MESURÉ. Tant que le second est loin du premier, aucun gain
    // unique ne donne à chaque face son albédo (2026-10-07).
    const albedos = albedo.raw.split('/').map((v) => Number(v.trim()));
    if (albedos.length !== 2 || albedos.some((v) => !(v > 0)))
      throw new Error(`${name} : deux albédos illisibles, « ${albedo.raw} »`);
    const file = `public/assets/textures/${texturePath(name, 'surface', config.textureEditions?.surface)}_${level}.jpg`;
    const { data, info } = await sharp(join(ROOT, file))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const contrast = round(
      rule.faceContrast(data, info.width, info.height, info.channels)
    );
    const published = round(Math.max(...albedos) / Math.min(...albedos));
    rows.push({
      body: name,
      rule: 'excluded',
      exclusion: 'twoAlbedos',
      reason: `la source publie deux albédos, « ${albedo.raw} », soit un rapport de ${published} entre ses faces, et sa carte n'en porte que ${contrast} : aucun gain unique ne donne à chaque face son albédo`,
      source: { path: albedo.path, url: albedo.url },
      albedos,
      texture: file,
      textureFaceContrast: contrast,
    });
    continue;
  }
  const file = `public/assets/textures/${texturePath(name, 'surface', config.textureEditions?.surface)}_${level}.jpg`;
  if (!existsSync(join(ROOT, file))) throw new Error(`${file} absent`);
  const { data, info } = await sharp(join(ROOT, file))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mean = rule.meanLinearLuminance(
    data,
    info.width,
    info.height,
    info.channels,
    Boolean(config.model?.atlas)
  );
  rows.push({
    body: name,
    rule: 'texture',
    albedo: albedo.value,
    source: { path: albedo.path, url: albedo.url },
    texture: file,
    textureMeanLuminance: round(mean),
    gain: round(rule.displayGain(albedo.value, mean)),
  });
}

function round(x) {
  return Math.round(x * 1e5) / 1e5;
}

const table = {
  $comment:
    'Écrit par `node scripts/measure-display-albedo.mjs --write`. Ne pas éditer à la main. Règle : `src/core/displayAlbedo.ts`.',
  luminancePerAlbedo: rule.DISPLAY_LUMINANCE_PER_ALBEDO,
  // Ce que l'application lit, SEUL (import nommé : Vite écarte `rows` du bundle). Les corps
  // absents gardent un gain de 1, donc leur luminosité d'avant la règle.
  gains: Object.fromEntries(
    rows.filter((r) => r.gain !== undefined).map((r) => [r.body, r.gain])
  ),
  // L'albédo PUBLIÉ de chaque corps réglé par la règle : ce que lit l'exposition adaptative
  // (`core/adaptiveExposure.ts`), qui n'a pas besoin des sources ni des textures.
  albedos: Object.fromEntries(
    rows.filter((r) => r.albedo !== undefined).map((r) => [r.body, r.albedo])
  ),
  rows,
};
const text = `${JSON.stringify(table, null, 2)}\n`;

for (const r of rows)
  console.log(
    r.body.padEnd(24),
    r.rule.padEnd(9),
    r.rule === 'texture'
      ? `albédo ${r.albedo}  moyenne ${r.textureMeanLuminance}  gain ${r.gain}`
      : r.rule === 'baked' || r.rule === 'plain'
        ? `albédo ${r.albedo}  gain ${r.gain}`
        : r.reason
  );

if (check) {
  const shipped = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const shippedRelief = existsSync(RELIEF_OUT)
    ? readFileSync(RELIEF_OUT, 'utf8')
    : '';
  if (shipped !== text || shippedRelief !== reliefText) {
    console.error(
      '\nsrc/config/displayAlbedo.json ou imaginedRelief.json a DÉRIVÉ : relancer avec --write'
    );
    process.exit(1);
  }
  console.log('\ntable à jour');
} else if (write) {
  writeFileSync(OUT, text);
  writeFileSync(RELIEF_OUT, reliefText);
  console.log(
    `\nécrit : ${rows.length} corps dans src/config/displayAlbedo.json`
  );
}
