/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LA FOULE AUTOUR DE LA TERRE (`pnpm orbitcrowd:generate`, lot 85) → `public/assets/orbit-crowd/`.
 *
 * Le catalogue GCAT de Jonathan McDowell (planet4589.org, CC BY) : tout objet suivi en orbite depuis Spoutnik, avec le jour où il y est apparu
 * (lancement, ou casse de l'objet dont il vient), celui où il l'a quittée, son périgée, son apogée et son inclinaison. `objects.bin` : six entiers
 * de 16 bits par objet (mois d'arrivée, mois de départ, périgée et apogée en dizaines de km, inclinaison en centièmes de degré, sorte et
 * groupe). `index.json` : combien il y en a à la fin de chaque mois.
 *
 * Un objet renommé, amarré ou pris en charge par un autre quitte la ligne du catalogue sans quitter l'orbite : au-dessus de 600 km, on le garde.
 * Ce qui part vers l'espace lointain s'en va. Un objet tombé dans le mois de son arrivée n'est jamais compté.
 *
 * Témoins : les morceaux des deux satellites entrés en collision en 2009 contre ceux que compte la NASA (à 10 % près), les trois casses, l'anneau
 * géostationnaire. `--refresh` relit la source, `--check` compare sans écrire. Cache : `.cache/launches/` (le même catalogue que
 * `launches:generate`).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/launches');
const OUT = join(ROOT, 'public/assets/orbit-crowd');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const SOURCE = 'https://planet4589.org/space/gcat';
const CATALOGUE = `${SOURCE}/tsv/cat/satcat.tsv`;
/** Ce que disent la fiche et la visite, cherché dans la page citée. */
const PAGES = {
  breakups: {
    url: 'https://orbitaldebris.jsc.nasa.gov/library/HOOSF_16e.pdf',
    file: 'hoosf.pdf',
    says: [
      'first accidental collision of large intact spacecraft',
      'intentional fragmentations of the fy-1c',
      'including 1648 fragments',
      'including 621 fragments',
    ],
  },
  small: {
    url: 'https://www.esa.int/Space_Safety/Space_Debris/ESA_Space_Environment_Report_2025',
    file: 'esa-2025.html',
    says: ['larger than 1 cm in size', 'over 1.2 million'],
  },
};
const FIRST_YEAR = 1957;
const DEEP_KM = 600_000;
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** Les débris d'un objet, par son lancement : 1 Fengyun-1C, 2 la collision de 2009, 3 Cosmos 1408. 4 : les Starlink. */
const GROUPS = {
  '1999-025': 1,
  '1997-051': 2,
  '1993-036': 2,
  '1982-092': 3,
};
const STARLINK = 4;

mkdirSync(CACHE, { recursive: true });
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(300_000),
    });
    if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  return file;
}
for (const { url, file, says } of Object.values(PAGES)) {
  const path = await cached(file, url);
  const text = (
    file.endsWith('.pdf')
      ? execFileSync('pdftotext', [path, '-'], {
          encoding: 'utf8',
          maxBuffer: 1 << 28,
        })
      : readFileSync(path, 'utf8').replace(/<[^>]+>/g, ' ')
  )
    .replace(/(&nbsp;|\s)+/g, ' ')
    .toLowerCase();
  for (const said of says)
    if (!text.includes(said)) throw new Error(`« ${said} » absent de ${url}`);
}
if (
  !readFileSync(await cached('licence.txt', `${SOURCE}/index.html`), 'utf8')
    // La même phrase que lit `launches:generate`.
    .includes('released under the Creative Commons CC-BY licence')
)
  throw new Error('la licence du catalogue a changé');

const lines = readFileSync(await cached('satcat.tsv', CATALOGUE), 'utf8').split(
  /\r?\n/
);
const heads = lines[0].slice(1).split('\t');
const [, year, month, day] =
  /Updated (\d{4}) (\w{3}) +(\d+)/.exec(lines[1]) ?? [];
if (!day) throw new Error('le catalogue ne dit plus son jour');
const retrieved = `${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
/** Le nombre de mois finis, depuis janvier 1957. */
const months = (Number(year) - FIRST_YEAR) * 12 + MONTHS.indexOf(month);

/** Le mois d'une date du catalogue, depuis janvier 1957 ; sans mois écrit, le milieu de l'année. */
function monthOf(text) {
  const [, y, m] = /^(\d{4})(?: (\w{3}))?/.exec(text) ?? [];
  if (!y) return null;
  // Une poignée de mois y sont écrits sans majuscule.
  const index = m ? MONTHS.indexOf(m[0].toUpperCase() + m.slice(1)) : 6;
  if (index < 0) throw new Error(`date illisible : ${text}`);
  return (Number(y) - FIRST_YEAR) * 12 + index;
}

const objects = [];
const fragments = { iridium: 0, cosmos: 0 };
for (const line of lines) {
  if (!line || line.startsWith('#')) continue;
  const cells = line.split('\t');
  const row = Object.fromEntries(
    heads.map((head, i) => [head, (cells[i] ?? '').trim()])
  );
  const status = row.Status.replace('?', '');
  const [low, high, tilt] = [row.Perigee, row.Apogee, row.Inc].map(Number);
  if (status === 'ERR' || ![low, high, tilt].every(Number.isFinite)) continue;
  if (high > DEEP_KM) continue;
  const born = monthOf(row.SDate);
  if (born === null) continue;
  const stays =
    ['N', 'DK', 'ATT', 'GRP', 'TFR', 'C', 'REL'].includes(status) && low > 600;
  const gone = stays ? null : monthOf(row.DDate);
  const debris = row.Type.startsWith('D');
  const launch = row.Launch_Tag;
  if (debris && launch === '1997-051') fragments.iridium++;
  if (debris && launch === '1993-036') fragments.cosmos++;
  const kind = debris ? 2 : row.Type.startsWith('P') ? 0 : 1;
  const group =
    kind === 0 && /starlink/i.test(row.PLName)
      ? STARLINK
      : debris
        ? (GROUPS[launch] ?? 0)
        : 0;
  if (gone !== null && gone <= born) continue;
  objects.push([
    born,
    gone ?? 0xffff,
    Math.max(0, Math.round(low / 10)),
    Math.max(0, Math.round(high / 10)),
    Math.round(tilt * 100),
    kind + 4 * group,
  ]);
}
objects.sort((a, b) => a[0] - b[0]);

const counts = [0, 1, 2].map(() => Array(months).fill(0));
const starlink = Array(months).fill(0);
for (const [born, gone, , , , code] of objects)
  for (let m = born; m < Math.min(gone, months); m++) {
    counts[code % 4][m]++;
    if (code >> 2 === STARLINK) starlink[m]++;
  }

const near = (found, said) => Math.abs(found / said - 1) < 0.1;
if (!near(fragments.iridium, 621) || !near(fragments.cosmos, 1648))
  throw new Error('témoin : la collision de 2009');
const at = (y, m) => (y - FIRST_YEAR) * 12 + m - 1;
const jump = (y, m) => counts[2][at(y, m)] - counts[2][at(y, m) - 1];
if (!(jump(2007, 1) > 2500 && jump(2009, 2) > 1500 && jump(2021, 11) > 1000))
  throw new Error('témoin : les trois casses');
const ring = objects.filter(
  ([, gone, low, high, tilt]) =>
    gone === 0xffff && low > 3500 && high < 3660 && tilt < 1600
).length;
if (!(ring > 900 && ring < 2500)) throw new Error(`témoin : anneau, ${ring}`);
if (counts[0][at(1957, 10)] !== 1) throw new Error('témoin : Spoutnik');

const flat = new Uint16Array(objects.flat());
const index = {
  retrieved,
  source: SOURCE,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([key, { url }]) => [key, url])
  ),
  firstYear: FIRST_YEAR,
  months,
  objects: objects.length,
  counts,
  starlink: starlink.at(-1),
  ring,
};
const outputs = {
  'objects.bin': Buffer.from(flat.buffer),
  'index.json': Buffer.from(JSON.stringify(index)),
};
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(outputs)) {
  const path = join(OUT, name);
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(bytes))
      throw new Error(`${name} ne correspond plus à sa source`);
  } else writeFileSync(path, bytes);
}
const now = counts.map((list) => list.at(-1));
console.log(
  `${objects.length} objets, édition du ${retrieved} ; en orbite : ${now.join(' + ')} ; ${index.starlink} Starlink, ${ring} dans l'anneau ; morceaux de 2009 : ${fragments.iridium} et ${fragments.cosmos} ; ${flat.byteLength} et ${outputs['index.json'].length} o`
);
