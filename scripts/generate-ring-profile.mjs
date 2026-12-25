/* global Buffer, console, process */
/**
 * PROFIL MESURÉ DES ANNEAUX DE SATURNE : `pnpm rings:generate` (`--check` : relit le cache, code 1 si le fichier livré
 * n'est plus ce que le cache donne ; `--refresh` : retélécharge).
 *
 * Source : occultation de l'étoile delta Scorpii par les anneaux, vue par le photopolarimètre de Voyager 2 le
 * 1981-08-26, volume VG_2801 du Nœud Anneaux du PDS, profil rééchantillonné à 10 km. Une seule coupe, à une longitude et
 * à une date : les bords excentriques (Maxwell, bord externe de B) y sont là où ils étaient ce jour-là.
 *
 * Ce qui est livré : la TRANSMISSION en incidence normale, exp(-tau), sur un octet par pas de 10 km, en base64. Un pas
 * dont la borne basse publiée (1 sigma) est nulle ou négative n'a pas d'opacité mesurée : il vaut 1 (vide). Un pas
 * marqué opaque (99) prend sa borne basse, ou le plafond `OPAQUE_TAU` si elle l'est aussi.
 *
 * Témoins : les bords publiés par la table du Nœud Anneaux (Colwell 2009, French 2016 et 2017, Nicholson 2014) doivent
 * être retrouvés dans le profil, sinon rien n'est écrit.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPatiently } from './lib/patient-fetch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = resolve(ROOT, '.cache/ring-profile/PS1P01-KM010.TAB');
const OUTPUT = resolve(ROOT, 'src/config/ringProfileSaturn.json');
const URL =
  'https://pds-rings.seti.org/holdings/volumes/VG_28xx/VG_2801/EASYDATA/KM010/PS1P01.TAB';

const STEP_KM = 10;
/** Du vide sous l'anneau C au vide au-delà de l'anneau F. */
const FIRST_KM = 74_400;
const LAST_KM = 141_000;
const OPAQUE_TAU = 5;
const FLAG = 99;

/**
 * Bords FRANCS publiés (km) : [nom, rayon, sens] ; `+` = l'anneau commence, `-` = il finit, en s'éloignant de Saturne. Le
 * bord interne de B (91 975 km) n'en est pas un : l'opacité y monte sur une centaine de kilomètres.
 */
const EDGES = [
  ['bord externe de B (lacune de Huygens)', 117_500, '-'],
  ['bord interne de la lacune d’Encke', 133_423, '-'],
  ['bord externe de la lacune d’Encke', 133_745, '+'],
  ['bord interne de la lacune de Keeler', 136_487, '-'],
  ['bord externe de A', 136_770, '-'],
];
const EDGE_TOLERANCE_KM = 15;

const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

async function readTable() {
  if (existsSync(CACHE) && !refresh) return readFileSync(CACHE, 'utf8');
  const { ok, status, body } = await fetchPatiently(URL);
  if (!ok || !/^\s*72000\.00,/.test(body))
    throw new Error(`profil illisible (HTTP ${status}) : ${URL}`);
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, body, 'utf8');
  return body;
}

function opticalDepth(row) {
  const [, , , median, low] = row;
  if (low <= 0) return 0;
  const tau = median >= FLAG ? low : median;
  return Math.min(tau >= FLAG ? OPAQUE_TAU : tau, OPAQUE_TAU);
}

/** Le passage à mi-hauteur le plus proche du rayon publié, dans le sens attendu. */
function edgeNear(profile, radius, direction) {
  const at = (km) =>
    profile[Math.round((km - FIRST_KM) / STEP_KM)] ?? Number.NaN;
  const start = Math.round(radius / STEP_KM) * STEP_KM;
  // Mi-hauteur du côté plein : l'autre côté est vide.
  const full = direction === '+' ? 1 : -1;
  let half = 0;
  for (let i = 2; i <= 5; i++) half += at(start + full * i * STEP_KM) / 8;
  let best = Infinity;
  for (let km = start - 60; km < start + 60; km += STEP_KM) {
    const a = at(km) - half;
    const b = at(km + STEP_KM) - half;
    const rising = a < 0 && b >= 0;
    const falling = a > 0 && b <= 0;
    // En OPACITÉ : `+` monte, `-` descend.
    if ((direction === '+' && rising) || (direction === '-' && falling)) {
      const found = km + (STEP_KM * a) / (a - b);
      if (Math.abs(found - radius) < Math.abs(best - radius)) best = found;
    }
  }
  return best;
}

const table = await readTable();
const rows = table
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => line.split(',').map(Number));
if (rows.some((row) => row.length !== 6 || row.some(Number.isNaN)))
  throw new Error('profil illisible : une ligne n’a pas ses six nombres');

const kept = rows.filter(([km]) => km >= FIRST_KM && km <= LAST_KM);
const expected = (LAST_KM - FIRST_KM) / STEP_KM + 1;
if (
  kept.length !== expected ||
  kept.some(([km], i) => km !== FIRST_KM + i * STEP_KM)
)
  throw new Error(`profil troué : ${kept.length} pas sur ${expected}`);

const opacity = kept.map((row) => 1 - Math.exp(-opticalDepth(row)));
for (const [name, radius, direction] of EDGES) {
  const found = edgeNear(opacity, radius, direction);
  const gap = found - radius;
  console.log(
    `  ${name} : ${found.toFixed(0)} km (publié ${radius}, écart ${gap.toFixed(0)} km)`
  );
  if (!(Math.abs(gap) <= EDGE_TOLERANCE_KM))
    throw new Error(`témoin manqué : ${name}`);
}

const bytes = Buffer.from(opacity.map((a) => Math.round(255 * (1 - a))));
const json = `${JSON.stringify(
  {
    $comment:
      'Écrit par `pnpm rings:generate` depuis le profil d’occultation de Voyager 2 (PDS Ring-Moon Systems Node). Ne pas éditer à la main.',
    source: {
      url: URL,
      sha256: createHash('sha256').update(table).digest('hex'),
      observation: 'S/OCC/VG2/PPS/1981-08-25/DELTA_SCO',
      wavelengthMicrons: 0.264,
    },
    firstKm: FIRST_KM,
    stepKm: STEP_KM,
    samples: bytes.length,
    transmission: bytes.toString('base64'),
  },
  null,
  2
)}\n`;

if (check) {
  if (!existsSync(OUTPUT) || readFileSync(OUTPUT, 'utf8') !== json) {
    console.error('ringProfileSaturn.json : périmé, lancer rings:generate');
    process.exit(1);
  }
  console.log('ringProfileSaturn.json : à jour');
} else {
  writeFileSync(OUTPUT, json, 'utf8');
  console.log(`${bytes.length} pas de ${STEP_KM} km → ${OUTPUT}`);
}
