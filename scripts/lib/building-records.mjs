/* global Buffer */
/**
 * Lecture des jeux officiels de bâtiments, partie PURE (lot 7, 2026-12-30) : du contenu d'une source aux
 * objets communs du cuiseur, `{ geometry, properties: { hauteur, methode } }`. Le réseau, le cache et les
 * dates de lecture restent dans `scripts/bake-building-tiles.mjs`.
 */

/** Un nombre lu dans une donnée : un texte « 468 » compte, une case vide ou absente non. */
export function numberOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Hauteur d'un objet selon la recette : `field` fois `scale`, moins `minus` (le premier de ces champs qui
 * porte un nombre : le sol, quand la source donne l'altitude du toit). Rend null si l'un des deux manque.
 */
export function heightOf(properties, { field, scale = 1, minus }) {
  const top = numberOf(properties[field]);
  if (top === null) return null;
  let base = 0;
  if (minus) {
    base = minus.map((f) => numberOf(properties[f])).find((v) => v !== null);
    if (base === undefined) return null;
  }
  const height = (top - base) * scale;
  return height > 0 ? height : null;
}

/**
 * Une hauteur multiple EXACT d'une hauteur d'étage convenue n'a pas été mesurée : c'est un compte d'étages (Buenos Aires, 2,8 m, neuf
 * immeubles sur dix, alors que la source les dit tous « Fotogrametría »).
 */
export const isStoreyCount = (height, storeyM) =>
  storeyM > 0 &&
  Math.abs(height / storeyM - Math.round(height / storeyM)) < 1e-6;

/** Vrai si l'objet passe chaque filtre déclaré : `{ champ: [valeurs gardées] }`. */
export const passes = (properties, keep) =>
  Object.entries(keep ?? {}).every(([field, values]) =>
    values.includes(properties[field] ?? null)
  );

/** Un point de l'anneau extérieur tombe-t-il dans la boîte ? Un bâtiment à cheval est gardé. */
export function touchesBox(geometry, [lon0, lat0, lon1, lat1]) {
  const rings =
    geometry?.type === 'MultiPolygon'
      ? geometry.coordinates.map((p) => p[0])
      : geometry?.type === 'Polygon'
        ? [geometry.coordinates[0]]
        : [];
  // Une géométrie sans anneau existe dans les jeux publiés (Boston) : elle ne touche rien.
  return rings.some((ring) =>
    ring?.some(
      ([lon, lat]) => lon >= lon0 && lon <= lon1 && lat >= lat0 && lat <= lat1
    )
  );
}

/** Objet GeoJSON d'une source → objet commun, ou null s'il est écarté. */
export function toRecord(feature, record, bbox) {
  const properties = feature.properties ?? {};
  if (!passes(properties, record.keep)) return null;
  if (!touchesBox(feature.geometry, bbox)) return null;
  const hauteur = heightOf(properties, record.height);
  const methode =
    hauteur === null
      ? 'none'
      : isStoreyCount(hauteur, record.height.storeyM)
        ? 'floors'
        : record.height.methodField
          ? (properties[record.height.methodField] ?? 'unknown')
          : 'measured';
  return {
    geometry: feature.geometry,
    properties: { hauteur, methode },
  };
}

/**
 * Codes de maille japonaise de troisième ordre (JIS X 0410, 30″ × 45″, environ 1 km) qui couvrent une boîte.
 * C'est le découpage des fichiers de PLATEAU.
 */
export function meshCodes([lon0, lat0, lon1, lat1]) {
  const codes = [];
  const eps = 1e-9;
  for (
    let row = Math.floor(lat0 * 120 + eps);
    row < Math.ceil(lat1 * 120 - eps);
    row++
  )
    for (
      let col = Math.floor(lon0 * 80 + eps);
      col < Math.ceil(lon1 * 80 - eps);
      col++
    ) {
      const p = Math.floor(row / 80);
      const u = Math.floor(col / 80);
      codes.push(
        `${p}${u - 100}${Math.floor((row % 80) / 10)}${Math.floor((col % 80) / 10)}${row % 10}${col % 10}`
      );
    }
  return codes;
}

/**
 * Bâtiments d'un fichier CityGML de PLATEAU. Les positions sont en latitude, longitude, altitude
 * (EPSG:6697) ; l'emprise est le contour LoD 0, la hauteur `measuredHeight`. −9999 veut dire « inconnue ».
 */
export function parsePlateau(xml) {
  const features = [];
  let withoutGround = 0;
  for (const unit of xml.split('<bldg:Building ').slice(1)) {
    const outline = unit.match(
      /<bldg:lod0(?:FootPrint|RoofEdge)>[\s\S]*?<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]*)<\/gml:posList>/
    );
    if (!outline) {
      withoutGround++;
      continue;
    }
    const values = outline[1].trim().split(/\s+/).map(Number);
    const ring = [];
    for (let i = 0; i + 2 < values.length; i += 3)
      ring.push([values[i + 1], values[i]]);
    const raw = numberOf(
      unit.match(/<bldg:measuredHeight[^>]*>([^<]*)</)?.[1]?.trim()
    );
    const hauteur = raw !== null && raw > 0 ? raw : null;
    features.push({
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { hauteur, methode: hauteur === null ? 'none' : 'measured' },
    });
  }
  return { features, withoutGround };
}

/** Rend une à une les lignes d'un flux d'octets : un fichier d'un gigaoctet ne tient pas dans une chaîne. */
export async function* linesOf(stream) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    const data = Buffer.concat([rest, Buffer.from(chunk)]);
    let from = 0;
    for (let at; (at = data.indexOf(10, from)) !== -1; from = at + 1)
      yield data.toString('utf8', from, at);
    rest = data.subarray(from);
  }
  if (rest.length) yield rest.toString('utf8');
}

/** L'objet GeoJSON d'une ligne d'un export « un objet par ligne », ou null si la ligne n'en porte pas. */
export function featureOfLine(line) {
  const text = line.trim().replace(/,$/, '');
  return /^\{\s*"type"\s*:\s*"Feature"/.test(text) ? JSON.parse(text) : null;
}
