/**
 * ENVELOPPE D'ACQUISITION d'une cible dans des index d'images du PDS (GAL-SURFACE-COVERAGE-002).
 *
 * Module PUR (pas d'E/S) : `scripts/derive-acquisition-envelope.mjs` lit les fichiers et l'appelle.
 *
 * Ce que l'on mesure ici est une ENVELOPPE CONSERVATIVE : le premier et le dernier instant des
 * images CANDIDATES dont la cible est le corps, tous index confondus. Ce n'est PAS la liste des
 * images qu'une mosaïque a utilisées (l'USGS ne la publie pas) : l'intervalle d'une fiche en est
 * donc une borne extérieure, jamais une période démontrée. Ce qui est démontré, c'est
 * l'ensemble des missions que la source nomme comme entrées, que `byMission` restitue.
 */

/** Découpe une ligne CSV de table PDS (champs entre guillemets, sans guillemet imbriqué). */
export function splitPdsRow(line) {
  const out = [];
  const re = /\s*(?:"([^"]*)"|([^,]*))\s*(?:,|$)/y;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < line.length && (m = re.exec(line)) !== null) {
    out.push((m[1] ?? m[2] ?? '').trim());
    if (m[0] === '') break;
  }
  return out;
}

/** Colonnes (0-based) des index lus ; vérifiées sur les étiquettes `imgindex.lbl` le 2026-12-04. */
export const INDEX_FORMATS = {
  // vg1_vg2-j-iss-2-edr-v3.0 : SPACECRAFT_NAME, MISSION_PHASE_NAME, TARGET_NAME, ..., START_TIME, STOP_TIME
  voyager: { spacecraft: 0, target: 2, start: 5, stop: 6 },
  // go-j_jsa-ssi-2-redr-v1.0 : l'instant de l'image est UN seul champ (milieu d'exposition)
  galileo: { spacecraft: 1, target: 7, start: 8, stop: 8 },
};

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Réduit les millisecondes : la fiche écrit des secondes. Arrondi vers l'extérieur de l'enveloppe. */
function toSeconds(iso, direction) {
  const t = Date.parse(iso);
  const s = direction === 'down' ? Math.floor(t / 1000) : Math.ceil(t / 1000);
  return new Date(s * 1000).toISOString().replace('.000Z', 'Z');
}

/**
 * @param {string[]} lines lignes brutes des tables
 * @param {{spacecraft:number,target:number,start:number,stop:number}} format
 * @param {string} target nom de cible tel que le PDS l'écrit (casse ignorée)
 */
export function envelopeOf(lines, format, target) {
  const wanted = target.trim().toUpperCase();
  let min = null;
  let max = null;
  let count = 0;
  let skipped = 0;
  const byMission = {};
  for (const line of lines) {
    if (!line.trim()) continue;
    const f = splitPdsRow(line);
    if ((f[format.target] ?? '').toUpperCase() !== wanted) continue;
    const a = f[format.start];
    const b = f[format.stop];
    if (!ISO.test(a ?? '') || !ISO.test(b ?? '')) {
      skipped++;
      continue;
    }
    count++;
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    if (min === null || ta < Date.parse(min)) min = a;
    if (max === null || tb > Date.parse(max)) max = b;
    const k = f[format.spacecraft] ?? '?';
    const e = (byMission[k] ??= { count: 0, first: a, last: b });
    e.count++;
    if (ta < Date.parse(e.first)) e.first = a;
    if (tb > Date.parse(e.last)) e.last = b;
  }
  return {
    target: wanted,
    count,
    skipped,
    first: min && toSeconds(min, 'down'),
    last: max && toSeconds(max, 'up'),
    byMission,
  };
}
