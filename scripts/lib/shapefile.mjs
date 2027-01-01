/**
 * LIRE UN FICHIER DE FORMES (shapefile) DANS SON ARCHIVE ZIP : la table dBase III et les points, sans dépendance. Sert aux routes des rovers
 * (`generate-rover-routes.mjs`) et aux pas d'Apollo (`generate-moon-walks.mjs`). Un tableau XLSX est lui aussi une archive ZIP : sa feuille
 * se lit ici de la même façon.
 */
import { inflateRawSync } from 'node:zlib';

/** Le fichier de l'archive ZIP dont le nom finit ainsi, lu par le répertoire central. */
export function unzip(bytes, suffix) {
  let end = bytes.length - 22;
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end -= 1;
  let at = bytes.readUInt32LE(end + 16);
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n -= 1) {
    const [name, extra, note] = [28, 30, 32].map((o) =>
      bytes.readUInt16LE(at + o)
    );
    if (bytes.toString('latin1', at + 46, at + 46 + name).endsWith(suffix)) {
      const local = bytes.readUInt32LE(at + 42);
      const start =
        local +
        30 +
        bytes.readUInt16LE(local + 26) +
        bytes.readUInt16LE(local + 28);
      const data = bytes.subarray(start, start + bytes.readUInt32LE(at + 20));
      return bytes.readUInt16LE(at + 10) === 0 ? data : inflateRawSync(data);
    }
    at += 46 + name + extra + note;
  }
  throw new Error(`aucun ${suffix} dans l'archive`);
}

/** Une table dBase III : un objet de textes par ligne. */
export function readDbf(bytes) {
  const [rows, header, width] = [
    bytes.readUInt32LE(4),
    bytes.readUInt16LE(8),
    bytes.readUInt16LE(10),
  ];
  const fields = [];
  let from = 1;
  for (let at = 32; bytes[at] !== 0x0d; at += 32) {
    const size = bytes[at + 16];
    fields.push({
      name: bytes.toString('latin1', at, at + 11).split('\0')[0],
      from,
      size,
    });
    from += size;
  }
  return Array.from({ length: rows }, (_, i) => {
    const row = header + i * width;
    return Object.fromEntries(
      fields.map((f) => [
        f.name,
        bytes.toString('latin1', row + f.from, row + f.from + f.size).trim(),
      ])
    );
  });
}

/** Les points d'un fichier de formes, `[x, y]` dans l'ordre des lignes de la table. */
export function readPoints(bytes) {
  const points = [];
  for (let at = 100; at < bytes.length;) {
    const size = bytes.readInt32BE(at + 4) * 2;
    const type = bytes.readInt32LE(at + 8);
    if (type % 10 !== 1) throw new Error(`forme ${type}, un point attendu`);
    points.push([bytes.readDoubleLE(at + 12), bytes.readDoubleLE(at + 20)]);
    at += 8 + size;
  }
  return points;
}

/** Les lignes d'une feuille XLSX : une liste de textes par ligne, les cellules vides comprises. */
export function readSheet(bytes, number = 1) {
  const shared = [
    ...unzip(bytes, 'xl/sharedStrings.xml')
      .toString('utf8')
      .matchAll(/<si>(.*?)<\/si>/gs),
  ].map(([, cell]) =>
    [...cell.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join('')
  );
  const sheet = unzip(bytes, `xl/worksheets/sheet${number}.xml`).toString(
    'utf8'
  );
  return [...sheet.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) =>
    [...row.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map(
      ([, attributes, content]) => {
        const value = /<v>([^<]*)<\/v>/.exec(content ?? '')?.[1] ?? '';
        return attributes.includes('t="s"') && value !== ''
          ? shared[Number(value)]
          : value;
      }
    )
  );
}
