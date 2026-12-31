/* global console, process, fetch, AbortSignal, setTimeout */
/**
 * LES INSTRUMENTS DES ENGINS QUE LE REGISTRE DU PDS IGNORE (`pnpm payloads:generate`, lot 32).
 *
 * Le PDS n'archive que les sciences planétaires : un observatoire, une sonde du Soleil ou une mission indienne n'y figure pas. Leurs
 * instruments se lisent chez l'agence qui a fait l'engin, ou au registre SPASE de l'héliophysique. Les noms sont DÉCLARÉS dans
 * `craft-payload-targets.json` ; ce script lit chaque page et REFUSE un nom ou un sigle qui ne s'y trouve pas.
 *
 * Écrit `src/config/craftPayloadIndex.json`. `--refresh` relit les sources, `--check` compare sans écrire. Cache : `.cache/craft-payloads/`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/craft-payloads');
const OUT = join(ROOT, 'src/config/craftPayloadIndex.json');
const RECORDS =
  'https://raw.githubusercontent.com/hpde/SMWG/master/Instrument/';
const REGISTRY = {
  publisher: 'SPASE Metadata Working Group',
  title: 'SPASE registry',
  url: 'https://github.com/hpde/SMWG',
};
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const { spacecraft } = JSON.parse(
  readFileSync(join(ROOT, 'scripts/craft-payload-targets.json'), 'utf8')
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
        signal: AbortSignal.timeout(45_000),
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
    await new Promise((done) => setTimeout(done, 2_000 * (attempt + 1)));
  }
  throw new Error(`${url} : ${last}`);
}

const ENTITIES = { amp: '&', apos: "'", quot: '"', nbsp: ' ', shy: '' };
/** Le texte d'une page, sans balises, prêt à y chercher un nom. */
const plain = (text) =>
  text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10))
    )
    .replace(/&(\w+);/g, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/\u00ad/g, '')
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();

const problems = [];
async function payload(id, craft) {
  const shared = craft.registry ? undefined : await read(craft.url);
  const instruments = [];
  let retrieved = shared?.retrieved ?? '';
  for (const { name, short, record } of craft.instruments) {
    const page = shared ?? (await read(`${RECORDS}${record}.xml`));
    if (page.retrieved > retrieved) retrieved = page.retrieved;
    const text = plain(page.text);
    // L'identifiant de la fiche SPASE répète le sigle : le chercher dans les balises lues suffit.
    for (const word of [name, short])
      if (word && !text.includes(plain(word).trim()))
        problems.push(`${id} : « ${word} » absent de ${page.url}`);
    instruments.push({
      name: short ? `${name} (${short})` : name,
      ...(record ? { id: `spase://SMWG/Instrument/${record}` } : {}),
    });
  }
  const source = craft.registry
    ? REGISTRY
    : {
        publisher: craft.publisher,
        title: craft.title,
        // `link` : la page à lire, quand `url` est une version pour machine.
        url: craft.link ?? craft.url,
      };
  return [id, { source: { ...source, retrieved }, instruments }];
}

const entries = Object.entries(spacecraft);
const done = [];
// Quatre engins à la fois : des sites différents, jamais plus d'une page à la fois pour un engin.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = entries.shift(); next; next = entries.shift())
      try {
        done.push(await payload(...next));
      } catch (error) {
        problems.push(`${next[0]} : ${error.message}`);
      }
  })
);
if (problems.length > 0) {
  console.error(problems.sort().join('\n'));
  process.exit(1);
}
const out = `${JSON.stringify(
  Object.fromEntries(done.sort(([a], [b]) => a.localeCompare(b))),
  null,
  2
)}\n`;
const total = done.reduce((sum, [, p]) => sum + p.instruments.length, 0);
if (check) {
  if (readFileSync(OUT, 'utf8') !== out) {
    console.error('craftPayloadIndex.json ne correspond plus à ses sources');
    process.exit(1);
  }
} else writeFileSync(OUT, out);
console.log(
  `${done.length} engins, ${total} instruments${check ? ' : identique' : ''}`
);
