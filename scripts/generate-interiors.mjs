/* global console, process, fetch, AbortSignal, setTimeout */
/**
 * L'INTÉRIEUR DES MONDES (`pnpm interiors:generate`, lot 35) : les couches dessinées par la coupe de la fiche.
 *
 * Chaque couche porte la mesure telle qu'elle est PUBLIÉE (une épaisseur, un rayon ou une part du rayon) et la phrase qui la donne,
 * déclarées dans `interior-targets.json` ; ce script lit la page et REFUSE une phrase qui ne s'y trouve pas, ou un nombre qui n'est pas
 * dans la phrase. Une couche sans mesure se déduit de ses voisines, et le fichier le dit (`given` absent). Une frontière que rien ne fixe,
 * ou que deux mesures placent à deux endroits hors de leurs incertitudes, arrête le script.
 *
 * Écrit `src/config/interiorIndex.json`. `--refresh` relit les sources, `--check` compare sans écrire. Cache : `.cache/interior-pages/`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/interior-pages');
const OUT = join(ROOT, 'src/config/interiorIndex.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const targets = JSON.parse(
  readFileSync(join(ROOT, 'scripts/interior-targets.json'), 'utf8')
);

/** La page, et le jour où elle a été lue : la date appartient à la réponse. */
async function read(url) {
  const file = join(
    CACHE,
    `${createHash('sha256').update(url).digest('hex').slice(0, 16)}.json`
  );
  if (!refresh && existsSync(file))
    return JSON.parse(readFileSync(file, 'utf8'));
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0' },
        signal: AbortSignal.timeout(90_000),
      });
      const text = await response.text();
      // Le NSSDCA sert ses pannes en 200.
      if (response.ok && !text.includes('Errors and Messages')) {
        const page = {
          url,
          retrieved: new Date().toISOString().slice(0, 10),
          text,
        };
        mkdirSync(CACHE, { recursive: true });
        writeFileSync(file, JSON.stringify(page));
        return page;
      }
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = String(error);
    }
    await new Promise((done) => setTimeout(done, 3_000 * (attempt + 1)));
  }
  throw new Error(`${url} : ${last}`);
}

const ENTITIES = {
  amp: '&',
  apos: "'",
  quot: '"',
  nbsp: ' ',
  plusmn: '±',
  lt: '<',
  gt: '>',
};
const plain = (text) =>
  text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    // Le LaTeX qui double chaque formule des articles de PMC.
    .replace(/<tex-math[\s\S]*?<\/tex-math>/gi, ' ')
    // Les formules de PMC : un nombre y est coupé en plusieurs balises.
    .replace(/<\/?mml:[^>]+>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10))
    )
    .replace(/&(\w+);/g, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/[\u00ad\u200b\u2060\u2061]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();

const radiusOf = (id) => {
  const { value } = JSON.parse(
    readFileSync(join(ROOT, `src/registry/entities/${id}.json`), 'utf8')
  ).facts.radiusKm;
  return typeof value === 'number' ? value : value.$diameterKm / 2;
};
const round = (km) => Math.round(km * 10) / 10;

async function interior(id, world) {
  const fail = (message) => {
    throw new Error(`${id} : ${message}`);
  };
  const pages = {};
  for (const [key, url] of Object.entries(world.sources))
    pages[key] = {
      ...(targets.sources[key] ?? fail(`source ${key} non déclarée`)),
      page: await read(url),
    };
  const radiusKm = radiusOf(id);
  const used = [];
  const cite = (source, quote) => {
    const { page } = pages[source] ?? fail(`source ${source} absente`);
    const said = plain(quote).trim();
    if (!plain(page.text).includes(said))
      fail(`« ${quote} » absent de ${page.url}`);
    if (!used.includes(source)) used.push(source);
    return said;
  };
  /** `middle` : la valeur à dessiner ; `low` et `high` : ce que la publication admet. */
  const measure = ({ kind, value, minus, plus, from, to, source, quote }) => {
    const said = cite(source, quote);
    for (const n of [value, minus, plus, from, to])
      if (
        n !== undefined &&
        !said.replaceAll(',', '').includes(String(n)) &&
        !(kind === 'percent' && said.includes(String(+(n / 100).toFixed(6))))
      )
        fail(`${n} n'est pas dans « ${quote} »`);
    const scale = kind === 'percent' ? radiusKm / 100 : 1;
    const middle = value ?? (from + to) / 2;
    return {
      middle: middle * scale,
      low: (from ?? middle - (minus ?? 0)) * scale,
      high: (to ?? middle + (plus ?? minus ?? 0)) * scale,
    };
  };
  const layers = [];
  let top = { middle: radiusKm, low: radiusKm, high: radiusKm };
  for (const [index, layer] of world.layers.entries()) {
    const given = layer.given ? measure(layer.given) : undefined;
    const kind = layer.given?.kind;
    const next = world.layers[index + 1];
    layers.push({
      name: layer.name,
      topKm: round(top.middle),
      ...(top.high - top.low > 0.05
        ? { topRangeKm: [round(top.low), round(top.high)] }
        : {}),
      ...(layer.diffuse ? { diffuse: true } : {}),
      ...(layer.given
        ? {
            given: {
              kind,
              ...Object.fromEntries(
                ['value', 'minus', 'plus', 'from', 'to']
                  .filter((k) => layer.given[k] !== undefined)
                  .map((k) => [k, layer.given[k]])
              ),
              ...(layer.given.bound ? { bound: layer.given.bound } : {}),
            },
          }
        : {}),
    });
    if (!next) break;
    const after = world.layers[index + 2];
    let below;
    if (next.given && next.given.kind !== 'thickness')
      below = measure(next.given);
    // Une couche épaisse posée sur une couche dont on a le rayon (Mars) : la première se place par le bas.
    else if (next.given && kind !== 'thickness' && after?.given) {
      const [on, thick] = [measure(after.given), measure(next.given)];
      below = {
        middle: on.middle + thick.middle,
        low: on.low + thick.low,
        high: on.high + thick.high,
      };
    }
    const under =
      kind === 'thickness'
        ? {
            middle: top.middle - given.middle,
            low: top.middle - given.high,
            high: top.middle - given.low,
          }
        : undefined;
    if (!below && !under) fail(`rien ne fixe le bas de « ${layer.name} »`);
    if (below && under) {
      const slack = top.high - top.low;
      if (below.high < under.low - slack || below.low > under.high + slack)
        fail(`deux mesures se contredisent sous « ${layer.name} »`);
    }
    const bottom = below ?? under;
    if (bottom.middle >= top.middle || bottom.middle <= 0)
      fail(`« ${layer.name} » n'a pas d'épaisseur`);
    top = bottom;
  }
  for (const { source, quote } of world.noteQuotes ?? []) cite(source, quote);
  return {
    basis: world.basis,
    ...(world.note ? { note: world.note } : {}),
    radiusKm,
    layers,
    sources: used.map((key) => ({
      publisher: pages[key].publisher,
      title: pages[key].title,
      url: pages[key].url,
      retrieved: pages[key].page.retrieved,
    })),
  };
}

const problems = [];
const worlds = {};
for (const [id, world] of Object.entries(targets.worlds))
  try {
    worlds[id] = await interior(id, world);
  } catch (error) {
    problems.push(error.message);
  }
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const out = `${JSON.stringify({ worlds, unmeasured: targets.unmeasured }, null, 2)}\n`;
if (check) {
  if (readFileSync(OUT, 'utf8') !== out) {
    console.error('interiorIndex.json ne correspond plus à ses sources');
    process.exit(1);
  }
} else writeFileSync(OUT, out);
console.log(
  `${Object.keys(worlds).length} mondes en coupe, ${targets.unmeasured.length} sans mesure${check ? ' : identique' : ''}`
);
