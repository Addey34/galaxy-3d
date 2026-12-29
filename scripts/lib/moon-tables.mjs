/**
 * LIRE LES TABLES DE SATELLITES DU JPL ET DU NSSDCA. Pur : du HTML en entrée, des lignes en sortie.
 *
 * Partagé par le relevé des faits (`snapshot-fact-sources.mjs`) et par l'outil d'amorce (`entity-scaffold.mjs`), pour qu'une fiche
 * amorcée porte exactement les valeurs que le relevé lui trouvera.
 */
const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&omega;/g, 'ω')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

export const number = (raw) => {
  const value = Number(String(raw).replace(/,/g, '').replace(/\*$/, ''));
  if (!Number.isFinite(value)) throw new Error(`nombre illisible : ${raw}`);
  return value;
};

/** Lignes d'un tableau HTML, cellules nettoyées ; tolère les `<tr>` jamais refermés. */
export function tableRows(html) {
  return html
    .split(/<tr[^>]*>/)
    .slice(1)
    .map((chunk) =>
      [...chunk.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) =>
        decode(m[1].replace(/<[^>]*>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim()
      )
    );
}

/** « 5959.91547 0.00135 JUP365 » → valeur, incertitude (n/a → null). */
function valueCell(cell) {
  const [value, sigma] = cell.split(' ');
  // Sans GM publié, la cellule porte « n/a PLU060 » : l'étiquette d'éphéméride n'est pas une
  // incertitude.
  const parse = (s) =>
    s === undefined || !/^-?[\d.]+(e-?\d+)?$/i.test(s) ? null : number(s);
  return { value: parse(value), sigma: parse(sigma) };
}

export const JPL_PHYSICAL_URL = 'https://ssd.jpl.nasa.gov/sats/phys_par/';
export const JPL_ELEMENTS_URL = 'https://ssd.jpl.nasa.gov/sats/elem/';

/** Les paramètres physiques publiés, par nom de lune. Une lune sans taille mesurée n'y est pas. */
export function physicalParameters(html) {
  const rows = tableRows(html);
  const moons = new Map();
  for (const cells of rows) {
    // Colonnes : planète, satellite, code, GM, rayon moyen, densité.
    if (cells.length < 6 || !/^\d+$/.test(cells[2])) continue;
    const gm = valueCell(cells[3]);
    const radius = valueCell(cells[4]);
    moons.set(cells[1], {
      gmKm3s2: gm.value,
      gmSigma: gm.sigma,
      meanRadiusKm: radius.value,
      meanRadiusSigma: radius.sigma,
      ephemeris: cells[3].split(' ').pop(),
    });
  }
  return { columns: rows.find((cells) => cells.length >= 6) ?? [], moons };
}

/** Deux noms que la table des éléments écrit mal (codes 519 et 558, lus le 2026-12-29) ; ses autres tables les écrivent bien. */
const MISPRINTED = new Map([
  ['Magaclite', 'Megaclite'],
  ['Philophrosyn', 'Philophrosyne'],
]);

/** Les éléments moyens, par nom de lune. La PREMIÈRE ligne seulement : la page répète certaines lunes plus bas. */
export function meanElements(html) {
  const moons = new Map();
  for (const cells of tableRows(html)) {
    // Colonnes : ID, planète, satellite, code, éphéméride, repère, époque, a, e, ω, M, i, nœud, P.
    const name = MISPRINTED.get(cells[2]) ?? cells[2];
    if (cells.length < 14 || !/^\d+$/.test(cells[3]) || moons.has(name))
      continue;
    moons.set(name, {
      frame: cells[5],
      epoch: cells[6],
      semiMajorAxisKm: number(cells[7]),
      periodDays: number(cells[13]),
      eccentricity: number(cells[8]),
      inclinationDeg: number(cells[11]),
    });
  }
  return moons;
}

const NSSDCA = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';
export const NSSDCA_MOON_SHEETS = {
  jupiter: `${NSSDCA}joviansatfact.html`,
  saturn: `${NSSDCA}saturniansatfact.html`,
  uranus: `${NSSDCA}uraniansatfact.html`,
  neptune: `${NSSDCA}neptuniansatfact.html`,
};

/**
 * Les lunes d'une fiche de satellites du NSSDCA, par nom : la table « Bulk parameters » (masse, rayons, densité, albédo géométrique
 * visuel) puis « Orbital parameters » (demi-grand axe, en rayons de la planète, période SIDÉRALE, suffixe R si rétrograde, rotation).
 * Le nom perd sa parenthèse (« Metis (XVI, S/1979 J3) »). Rotation : `S` synchrone, `C` chaotique, un nombre de jours, ou rien.
 */
export function nssdcaMoonSheet(html) {
  const moons = new Map();
  for (const cells of tableRows(html)) {
    const name = /^(.+?) \([^()]*\)$/.exec(cells[0] ?? '')?.[1];
    if (!name) continue;
    const known = moons.get(name);
    if (!known) {
      const albedo = cells.length > 4 ? cells.at(-1) : '';
      if (albedo && !/^\d*\.\d+( \/ \d*\.\d+)?$/.test(albedo))
        throw new Error(`${name} : albédo illisible « ${albedo} »`);
      const axes = (cells[2] ?? '')
        .split(' x ')
        .filter(Boolean)
        .map((axis) => number(axis));
      moons.set(name, {
        radiiKm: axes,
        visualGeometricAlbedo: albedo
          ? { value: albedo.includes('/') ? null : number(albedo), raw: albedo }
          : null,
      });
      continue;
    }
    if (known.siderealOrbitDays !== undefined)
      throw new Error(`${name} : trois lignes dans la fiche du NSSDCA`);
    const rotation = cells[4] ?? '';
    Object.assign(known, {
      semiMajorAxisKm: Number((number(cells[1]) * 1000).toPrecision(12)),
      siderealOrbitDays: number(cells[3].replace(/R$/, '')),
      retrograde: cells[3].endsWith('R'),
      rotation: rotation === 'S' || rotation === 'C' ? rotation : null,
      ...(/^[\d.]+$/.test(rotation) ? { rotationDays: number(rotation) } : {}),
    });
  }
  return moons;
}
