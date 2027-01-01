/* global Buffer, console, process, fetch, AbortSignal, setTimeout */
/**
 * LES MORCEAUX D'AUTRES MONDES RAPPORTÉS SUR TERRE (`pnpm samples:generate`, lot 49) : la Lune, trois astéroïdes, une comète et
 * le vent du Soleil.
 *
 * Chaque quantité et chaque jour de retour sont déclarés dans `returned-sample-targets.json` AVEC la phrase qui les donne ; ce script lit
 * la page et refuse une phrase absente, un nombre ou un jour qu'aucune phrase ne porte, et un lieu inconnu de `landingSites.json`.
 *
 * Écrit `src/config/returnedSampleIndex.json`. `--refresh` relit les sources, `--check` compare sans écrire. Cache : `.cache/returned-samples/`.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/returned-samples');
const OUT = join(ROOT, 'src/config/returnedSampleIndex.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const json = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const { sources, samples } = json('scripts/returned-sample-targets.json');
const sites = json('src/config/landingSites.json').bodies;

/** La page, et le jour où elle a été lue : la date appartient à la réponse. */
async function read(url) {
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  const file = join(CACHE, `${key}.json`);
  if (!refresh && existsSync(file))
    return JSON.parse(readFileSync(file, 'utf8'));
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0' },
        signal: AbortSignal.timeout(180_000),
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      const pdf = bytes.subarray(0, 5).toString() === '%PDF-';
      if (url.endsWith('.pdf') && !pdf) throw new Error('pas un PDF');
      mkdirSync(CACHE, { recursive: true });
      let text = bytes.toString('utf8');
      if (pdf) {
        const book = join(CACHE, `${key}.pdf`);
        writeFileSync(book, bytes);
        text = execFileSync('pdftotext', ['-enc', 'UTF-8', book, '-'], {
          maxBuffer: 1 << 28,
        }).toString('utf8');
      }
      // Le NSSDCA sert ses pannes en 200.
      if (response.ok && !text.includes('Errors and Messages')) {
        const page = {
          url,
          retrieved: new Date().toISOString().slice(0, 10),
          text,
        };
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

const ENTITIES = { amp: '&', apos: "'", quot: '"', nbsp: ' ', plusmn: '±' };
const plain = (text) =>
  text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10))
    )
    .replace(/&(\w+);/g, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\s+/g, ' ');

/** Les façons d'écrire la quantité dans une phrase anglaise. */
const WRITTEN = {
  grams: (g) => [String(g), g.toLocaleString('en-US'), `${g / 1000} kg`],
  under: () => ['less than a milligram'],
  grains: (n) => [`more than ${n.toLocaleString('en-US')} particles`],
  pieces: (n) => [`more than ${n} samples`],
};
const saysDay = (quote, day) => {
  const [year, month, date] = day.split('-').map(Number);
  const name = new Date(`${day}T00:00:00Z`).toLocaleString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  });
  // Le titre de la page porte l'année quand la phrase n'écrit que le jour et le mois.
  return (
    new RegExp(
      `\\b(${name}|${name.slice(0, 3)}\\.?) ${date}\\b|\\b${date} ${name}\\b`
    ).test(quote) ||
    (quote.startsWith(`${date}, ${year}`) && month > 0)
  );
};

const problems = [];
const pages = {};
for (const [key, source] of Object.entries(sources)) {
  const { text, retrieved } = await read(source.url);
  pages[key] = { text: plain(text), retrieved };
}
const written = samples.map(({ proofs, ...sample }) => {
  const fail = (message) => problems.push(`${sample.id} : ${message}`);
  for (const { source, quote } of proofs)
    if (!pages[source]) fail(`source ${source} non déclarée`);
    else if (!pages[source].text.includes(quote))
      fail(`« ${quote} » absent de ${sources[source].url}`);
  const said = proofs.map((proof) => proof.quote);
  const { kind, value } = sample.amount;
  // Entier : « 101 » ne se lit pas dans « 1101 », ni « 5.4 » dans « 5.424 ».
  const whole = (quote, form) =>
    quote
      .split(form)
      .some(
        (before, i, parts) =>
          i < parts.length - 1 &&
          !/[\d.,]$/.test(before) &&
          !/^[\d]|^[.,]\d/.test(parts[i + 1])
      );
  if (!said.some((q) => WRITTEN[kind](value).some((form) => whole(q, form))))
    fail(`aucune phrase ne porte ${value} (${kind})`);
  if (!said.some((quote) => saysDay(quote, sample.returned)))
    fail(`aucune phrase ne porte le ${sample.returned}`);
  if (
    sample.site &&
    !sites[sample.world]?.some((site) => site.name === sample.site)
  )
    fail(`lieu inconnu : ${sample.site}`);
  return {
    ...sample,
    sources: [...new Set(proofs.map((proof) => proof.source))],
  };
});
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const out = `${JSON.stringify(
  {
    sources: Object.fromEntries(
      Object.entries(sources).map(([key, source]) => [
        key,
        { ...source, retrieved: pages[key].retrieved },
      ])
    ),
    samples: written,
  },
  null,
  2
)}\n`;
if (check) {
  if (readFileSync(OUT, 'utf8') !== out) {
    console.error('returnedSampleIndex.json ne correspond plus à ses sources');
    process.exit(1);
  }
} else writeFileSync(OUT, out);
console.log(
  `${written.length} retours d'échantillons de ${new Set(written.map((s) => s.world)).size} mondes${check ? ' : identique' : ''}`
);
