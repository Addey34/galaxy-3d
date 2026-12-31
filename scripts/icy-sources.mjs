/* global Buffer */
/**
 * LES SOURCES DE RELIEF DES MONDES GLACÉS (GAL-ICY-WORLDS-001, 2026-12-01) : Encelade, Pluton, Charon.
 *
 * Ce module AJOUTE des lecteurs au cuiseur de hauteurs (`bake-surface-height-tiles.mjs`) sans toucher à
 * ceux de la Lune, de Mars, de Cérès, de la Terre, de Mercure et de Vénus. Trois choses nouvelles, une par
 * piège que les sources posent :
 *
 *  1. **Un GeoTIFF flottant dont la hauteur est rapportée à un ELLIPSOÏDE triaxial** (le MNT d'Encelade de
 *     Schenk et McKinnon 2024, USGS Astropedia). Une hauteur relative à un ellipsoïde n'est pas un rayon :
 *     le cuiseur ne place que des rayons, donc il ajoute le rayon de l'ellipsoïde dans la direction de
 *     l'échantillon (`triaxialRadiusM`). La référence n'est pas lue dans l'étiquette (elle y dit « sphère
 *     de 256,2 km », celle de la projection) mais dans l'article de la source, puis CONFRONTÉE aux octets
 *     (`pnpm surface:tiles` imprime l'ajustement : un MNT réellement relatif à cet ellipsoïde n'a aucun
 *     résidu à trois axes). Les premières ligne et colonne sont du remplissage de la grille (valeur
 *     absente) : elles sont retirées APRÈS avoir vérifié qu'elles sont entièrement absentes et que rien
 *     d'autre ne l'est.
 *
 *  2. **Le MNT de New Horizons, étiquette PDS4 et tableau brut** (Pluton, Charon : collection
 *     `nh_derived:plutosystem_geophysics`). Flottants 32 bits petit-boutistes, valeur absente 0xFF7FFFFB.
 *     L'étiquette de Pluton dit « elevations in kilometers » dans son texte ET `<unit>m</unit>` dans sa
 *     structure ; ses propres statistiques (de −4 100 à +6 491) tranchent : ce sont des MÈTRES. Le lecteur
 *     exige l'unité de la structure ET confronte les statistiques déclarées aux octets.
 *
 *  3. **Une grille globale n'est pas une couverture complète.** Le MNT de Pluton n'est mesuré que sur 45 %
 *     de sa surface (Charon : 44 %), le reste est la valeur absente. Le cuiseur ne l'invente pas : les
 *     échantillons sans mesure valent la sphère de référence (relief nul), et une zone de TRANSITION de
 *     largeur déclarée (`fadeKm`) ramène en douceur la dernière valeur mesurée vers cette sphère, pour
 *     qu'il n'y ait pas de falaise inventée au bord de la couverture. Les trois états (mesuré, transition,
 *     sans mesure) sont écrits dans un masque du manifeste (`coverageMask`) que l'application lit pour DIRE
 *     ce que le visiteur regarde.
 */

// ── Ellipsoïde triaxial ─────────────────────────────────────────────────────────────────────

/**
 * Rayon, en MÈTRES, d'un ellipsoïde triaxial de demi-axes `radiiKm` = [a, b, c] dans la direction
 * (latitude planétocentrique, longitude Est) : a vers la longitude 0, b vers 90° Est, c vers le pôle nord
 * (la convention des rayons du noyau PCK de NAIF et de `config/bodyFigure.ts`).
 */
export function triaxialRadiusM(radiiKm, latitudeDeg, longitudeDeg) {
  const [a, b, c] = radiiKm;
  const lat = (latitudeDeg * Math.PI) / 180;
  const lon = (longitudeDeg * Math.PI) / 180;
  const x = Math.cos(lat) * Math.cos(lon);
  const y = Math.cos(lat) * Math.sin(lon);
  const z = Math.sin(lat);
  return (1000 * 1) / Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
}

/**
 * Confronte une référence ellipsoïdale AUX OCTETS. Si `heightsM` (mètres) est réellement relatif à l'ellipsoïde
 * dont les demi-axes ont servi à les convertir en rayons, il n'a AUCUNE composante « ellipsoïde » : l'ajustement
 * linéaire de h sur (x², y², z²), cosinus directeurs au carré, rend trois écarts de demi-axes proches de zéro.
 * Une hauteur relative à une sphère porterait, elle, les quelque 8 km de l'aplatissement d'Encelade. Rend les
 * trois écarts (mètres) et la moyenne pondérée par l'aire. `step` allège le calcul (un échantillon sur `step`).
 */
export function ellipsoidResidual(heightsM, width, height, step = 4) {
  // Équations normales 3 x 3 pondérées par cos(latitude).
  const N = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const B = [0, 0, 0];
  let sum = 0;
  let weight = 0;
  for (let row = 0; row < height; row += step) {
    const lat = ((90 - (row + 0.5) * (180 / height)) * Math.PI) / 180;
    const w = Math.cos(lat);
    const z2 = Math.sin(lat) ** 2;
    const c2 = Math.cos(lat) ** 2;
    for (let col = 0; col < width; col += step) {
      const h = heightsM[row * width + col];
      if (Number.isNaN(h)) continue;
      const lon = (((col + 0.5) * 360) / width) * (Math.PI / 180);
      const x2 = c2 * Math.cos(lon) ** 2;
      const y2 = c2 * Math.sin(lon) ** 2;
      const g = [x2, y2, z2];
      for (let i = 0; i < 3; i += 1) {
        B[i] += w * g[i] * h;
        for (let j = 0; j < 3; j += 1) N[i][j] += w * g[i] * g[j];
      }
      sum += w * h;
      weight += w;
    }
  }
  const solve = (M, v) => {
    const a = M.map((r, i) => [...r, v[i]]);
    for (let i = 0; i < 3; i += 1) {
      let p = i;
      for (let r = i + 1; r < 3; r += 1)
        if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      [a[i], a[p]] = [a[p], a[i]];
      for (let r = i + 1; r < 3; r += 1) {
        const f = a[r][i] / a[i][i];
        for (let c = i; c < 4; c += 1) a[r][c] -= f * a[i][c];
      }
    }
    const x = [0, 0, 0];
    for (let i = 2; i >= 0; i -= 1) {
      let t = a[i][3];
      for (let c = i + 1; c < 3; c += 1) t -= a[i][c] * x[c];
      x[i] = t / a[i][i];
    }
    return x;
  };
  return { deltaM: solve(N, B), meanM: sum / weight };
}

// ── GeoTIFF flottant projeté (Encelade) ─────────────────────────────────────────────────────

const TAG = {
  width: 256,
  height: 257,
  bitsPerSample: 258,
  compression: 259,
  stripOffsets: 273,
  samplesPerPixel: 277,
  rowsPerStrip: 278,
  stripByteCounts: 279,
  sampleFormat: 339,
  pixelScale: 33550,
  tiepoint: 33922,
  geoKeys: 34735,
  geoDoubles: 34736,
  noData: 42113,
};
const KEY = { rasterType: 1025, coordTrans: 3075, centerLong: 3088 };
const CT_EQUIRECTANGULAR = 17;
const RASTER_PIXEL_IS_AREA = 1;

function geoKey(tags, id) {
  const keys = tags.get(TAG.geoKeys) ?? [];
  const doubles = tags.get(TAG.geoDoubles) ?? [];
  for (let k = 4; k + 3 < keys.length; k += 4) {
    if (keys[k] !== id) continue;
    if (keys[k + 1] === 0) return keys[k + 3];
    if (keys[k + 1] === TAG.geoDoubles) return doubles[keys[k + 3]];
  }
  return undefined;
}

/**
 * La grille d'un GeoTIFF équirectangulaire projeté en mètres, FLOTTANT 32 bits sans compression, dont les
 * `padding` premières lignes et colonnes sont du remplissage. Rend la grille UTILE, traitée comme le globe
 * entier (360° x 180° : ce que fait aussi le cuiseur d'imagerie des mosaïques), et NE SUPPOSE RIEN : le
 * décalage du coin, le méridien central et la sphère de projection sont lus, et l'écart entre l'emprise
 * déclarée et celle de la grille utile est MESURÉ et rendu (`gridMismatchDeg`).
 */
export function float32EquirectangularGrid(
  tags,
  source,
  { paddingRows = 0, paddingColumns = 0 } = {}
) {
  const one = (tag, name) => {
    const value = tags.get(tag);
    if (!Array.isArray(value) || value.length === 0)
      throw new Error(`${source} : balise ${name} (${tag}) absente`);
    return value;
  };
  const width = one(TAG.width, 'ImageWidth')[0];
  const height = one(TAG.height, 'ImageLength')[0];
  const bits = one(TAG.bitsPerSample, 'BitsPerSample')[0];
  const format = (tags.get(TAG.sampleFormat) ?? [1])[0];
  const channels = (tags.get(TAG.samplesPerPixel) ?? [1])[0];
  const compression = (tags.get(TAG.compression) ?? [1])[0];
  if (channels !== 1 || bits !== 32 || format !== 3 || compression !== 1)
    throw new Error(
      `${source} : ${channels} canal(aux) de ${bits} bits au format ${format}, compression ${compression} ; ` +
        'attendu un seul canal flottant 32 bits sans compression'
    );
  if (geoKey(tags, KEY.coordTrans) !== CT_EQUIRECTANGULAR)
    throw new Error(`${source} : projection autre qu'équirectangulaire`);
  if (geoKey(tags, KEY.rasterType) !== RASTER_PIXEL_IS_AREA)
    throw new Error(`${source} : registre autre que « cellule » (PixelIsArea)`);
  // La sphère de PROJECTION : ses deux demi-axes sont les clés 2057/2058 (doubles 5 et 6 du fichier).
  const a = geoKey(tags, 2057);
  const b = geoKey(tags, 2058);
  if (!(a > 0) || a !== b)
    throw new Error(`${source} : demi-axes ${a} et ${b} m, attendu une sphère`);
  const centerLong = geoKey(tags, KEY.centerLong) ?? 0;
  const [sx, sy] = one(TAG.pixelScale, 'ModelPixelScale');
  const [i, j, , x, y] = one(TAG.tiepoint, 'ModelTiepoint');
  if (i !== 0 || j !== 0 || Math.abs(sx - sy) > 1e-9)
    throw new Error(`${source} : point d'attache ou pas inattendus`);
  const metresPerDegree = (a * Math.PI) / 180;
  const nominalPixelsPerDegree = metresPerDegree / sx;
  // Emprise DÉCLARÉE de la grille complète, puis de la grille utile (sans le remplissage).
  const nominalWest = centerLong + x / metresPerDegree;
  const nominalNorth = y / metresPerDegree;
  const usableWidth = width - paddingColumns;
  const usableHeight = height - paddingRows;
  const usableWest = nominalWest + paddingColumns / nominalPixelsPerDegree;
  const usableNorth = nominalNorth - paddingRows / nominalPixelsPerDegree;
  const usableEast = usableWest + usableWidth / nominalPixelsPerDegree;
  const usableSouth = usableNorth - usableHeight / nominalPixelsPerDegree;
  // Le globe, à moins d'un pixel : une source qui ne le couvre pas serait refusée, pas étirée.
  const slack = 1 / nominalPixelsPerDegree;
  const spanLon = usableEast - usableWest;
  const spanLat = usableNorth - usableSouth;
  if (
    Math.abs(spanLon - 360) > slack ||
    Math.abs(spanLat - 180) > slack ||
    Math.abs((usableNorth + usableSouth) / 2) > slack ||
    Math.abs((usableWest + usableEast) / 2 - centerLong) > slack
  )
    throw new Error(
      `${source} : emprise utile ${usableWest}…${usableEast}° x ${usableSouth}…${usableNorth}°, pas le globe`
    );
  const noDataText = tags.get(TAG.noData);
  // La grille utile est le globe ENTIER : 360° sur `usableWidth` colonnes, 180° sur `usableHeight` lignes.
  const pixelsPerDegree = usableWidth / 360;
  return {
    width: usableWidth,
    height: usableHeight,
    paddingRows,
    paddingColumns,
    fullWidth: width,
    fullHeight: height,
    pixelsPerDegree,
    nominalPixelsPerDegree,
    // Le plus grand écart, en degrés, entre l'emprise déclarée et le globe exact (une demi-cellule au plus).
    gridMismatchDeg: Math.max(Math.abs(spanLon - 360), Math.abs(spanLat - 180)),
    westDeg: centerLong - 180,
    eastDeg: centerLong + 180,
    northDeg: 90,
    southDeg: -90,
    centerLongDeg: centerLong,
    radiusKm: a / 1000,
    noData: typeof noDataText === 'string' ? Number(noDataText) : undefined,
    stripOffsets: one(TAG.stripOffsets, 'StripOffsets'),
    stripByteCounts: one(TAG.stripByteCounts, 'StripByteCounts'),
    rowsPerStrip: (tags.get(TAG.rowsPerStrip) ?? [height])[0],
  };
}

/**
 * La grille d'un GeoTIFF flottant EN DEGRÉS (longitude, latitude), sur une sphère déclarée : le MNT d'Io que sert NASA Trek. Rend la même
 * forme que `parsePds4Dtm`, et refuse une source qui ne couvre pas exactement le globe ou dont la sphère n'en est pas une.
 */
export function degreeFloatGrid(tags, source) {
  const one = (tag, name) => {
    const value = tags.get(tag);
    if (!Array.isArray(value) || value.length === 0)
      throw new Error(`${source} : balise ${name} (${tag}) absente`);
    return value;
  };
  const samples = one(TAG.width, 'ImageWidth')[0];
  const lines = one(TAG.height, 'ImageLength')[0];
  const bits = one(TAG.bitsPerSample, 'BitsPerSample')[0];
  const format = (tags.get(TAG.sampleFormat) ?? [1])[0];
  if (bits !== 32 || format !== 3)
    throw new Error(`${source} : ${bits} bits au format ${format}`);
  const MODEL_TYPE = 1024;
  const GEOGRAPHIC = 2;
  if (geoKey(tags, MODEL_TYPE) !== GEOGRAPHIC)
    throw new Error(`${source} : grille autre qu'en degrés`);
  // Demi-grand axe et aplatissement inverse, sans clés 2057 à 2059 : le triplet suit le facteur d'angle dans les doubles.
  const [, a, b] = one(TAG.geoDoubles, 'GeoDoubleParams');
  if (!(a > 0) || a !== b)
    throw new Error(`${source} : demi-axes ${a} et ${b} m, attendu une sphère`);
  const [sx, sy] = one(TAG.pixelScale, 'ModelPixelScale');
  const [i, j, , west, north] = one(TAG.tiepoint, 'ModelTiepoint');
  const spanLon = samples * sx;
  const spanLat = lines * sy;
  const gridMismatchDeg = Math.max(
    Math.abs(spanLon - 360),
    Math.abs(spanLat - 180),
    Math.abs(west + 180),
    Math.abs(north - 90)
  );
  if (i !== 0 || j !== 0 || gridMismatchDeg > 1e-6)
    throw new Error(
      `${source} : emprise ${west}…${west + spanLon}° x ${north - spanLat}…${north}°, pas le globe`
    );
  return {
    samples,
    lines,
    pixelsPerDegree: samples / 360,
    gridPixelsPerDegree: samples / 360,
    radiusKm: a / 1000,
    westDeg: -180,
    eastDeg: 180,
    northDeg: 90,
    southDeg: -90,
    centerLongDeg: 0,
    gridMismatchDeg,
    declaredStatistics: null,
  };
}

/**
 * Les flottants d'un GeoTIFF, grille COMPLÈTE (remplissage compris), bande par bande. `grid` vient de
 * `float32EquirectangularGrid`. Rend un `Float32Array` de `fullWidth x fullHeight`.
 */
export function readFloat32Strips(bytes, grid, source) {
  const out = new Float32Array(grid.fullWidth * grid.fullHeight);
  const perStrip = grid.rowsPerStrip * grid.fullWidth;
  grid.stripOffsets.forEach((at, k) => {
    const count = Math.min(perStrip, out.length - k * perStrip);
    if (grid.stripByteCounts[k] !== count * 4)
      throw new Error(
        `${source} : bande ${k} de ${grid.stripByteCounts[k]} octets`
      );
    for (let n = 0; n < count; n += 1)
      out[k * perStrip + n] = bytes.readFloatLE(at + n * 4);
  });
  return out;
}

/**
 * Retire le remplissage d'une grille complète après avoir VÉRIFIÉ qu'il est entièrement absent et que rien
 * d'autre ne l'est (les premières lignes et colonnes ; une seule de chaque pour le MNT d'Encelade ; la mosaïque
 * d'Encelade a, elle, une ligne de remplissage en haut ET en bas, `paddingBottomRows`). Un remplissage
 * qui porterait des valeurs, ou des trous ailleurs, ferait échouer le cuiseur au lieu d'être ignoré.
 */
export function cropPadding(values, grid, isMissing) {
  const { fullWidth, fullHeight, paddingRows, paddingColumns } = grid;
  const paddingBottomRows = grid.paddingBottomRows ?? 0;
  let missingOutside = 0;
  let measuredInPadding = 0;
  for (let row = 0; row < fullHeight; row += 1)
    for (let col = 0; col < fullWidth; col += 1) {
      const padding =
        row < paddingRows ||
        row >= fullHeight - paddingBottomRows ||
        col < paddingColumns;
      const missing = isMissing(values[row * fullWidth + col]);
      if (padding && !missing) measuredInPadding += 1;
      if (!padding && missing) missingOutside += 1;
    }
  if (measuredInPadding > 0 || missingOutside > 0)
    throw new Error(
      `remplissage de ${paddingRows} + ${paddingBottomRows} ligne(s) et ${paddingColumns} colonne(s) : ${measuredInPadding} ` +
        `échantillons mesurés dedans, ${missingOutside} absents dehors ; la grille n'est pas celle qu'on attend`
    );
  const out = new Float32Array(grid.width * grid.height);
  for (let row = 0; row < grid.height; row += 1)
    out.set(
      values.subarray(
        (row + paddingRows) * fullWidth + paddingColumns,
        (row + paddingRows + 1) * fullWidth
      ),
      row * grid.width
    );
  return out;
}

// ── L'étiquette PDS4 du MNT de New Horizons ──────────────────────────────────────────────────

/**
 * Lit l'étiquette PDS4 (`.lblx`) d'un MNT de la collection `nh_derived:plutosystem_geophysics`, et VÉRIFIE
 * que la grille décrite est cohérente : projection équirectangulaire planétocentrique, longitudes Est, sphère,
 * pas en mètres et en pixels par degré concordants, flottants 32 bits petit-boutistes, unité `m`, la grille
 * recouvre le globe à une cellule près.
 */
export function parsePds4Dtm(xml, source) {
  const text = (name, { all = false } = {}) => {
    const re = new RegExp(`<(?:[a-z]+:)?${name}[^>]*>([^<]*)<`, 'g');
    const found = [...xml.matchAll(re)].map((m) => m[1].trim());
    if (found.length === 0) throw new Error(`${source} : champ ${name} absent`);
    return all ? found : found[0];
  };
  const number = (name) => {
    const value = Number.parseFloat(text(name));
    if (!Number.isFinite(value))
      throw new Error(`${source} : ${name} illisible`);
    return value;
  };
  const projection = text('map_projection_name');
  if (projection !== 'Equirectangular')
    throw new Error(`${source} : projection ${projection}`);
  if (text('latitude_type') !== 'Planetocentric')
    throw new Error(`${source} : latitudes non planétocentriques`);
  if (text('longitude_direction') !== 'Positive East')
    throw new Error(`${source} : longitudes non croissantes vers l'Est`);
  const radii = ['a_axis_radius', 'b_axis_radius', 'c_axis_radius'].map(number);
  if (radii[0] !== radii[1] || radii[0] !== radii[2])
    throw new Error(`${source} : demi-axes différents, attendu une sphère`);
  if (text('data_type') !== 'IEEE754LSBSingle')
    throw new Error(`${source} : type ${text('data_type')}`);
  // L'UNITÉ DE LA STRUCTURE fait foi ; le texte libre de l'étiquette de Pluton dit « kilometers » et se
  // contredit lui-même (« une valeur de 1 est un rayon de 1 188 301 m »).
  const unit = text('unit');
  if (unit !== 'm')
    throw new Error(`${source} : unité « ${unit} », seul le mètre est lu`);
  const axes = [
    ...xml.matchAll(
      /<axis_name>(\w+)<\/axis_name>\s*<elements>(\d+)<\/elements>/g
    ),
  ];
  const lines = Number(axes.find((m) => m[1] === 'Line')?.[2]);
  const samples = Number(axes.find((m) => m[1] === 'Sample')?.[2]);
  if (!(lines > 0 && samples > 0))
    throw new Error(`${source} : dimensions de la grille illisibles`);
  const missingConstant = text('missing_constant');
  if (missingConstant.toLowerCase() !== '0xff7ffffb')
    throw new Error(`${source} : valeur absente ${missingConstant}`);
  const metresPerPixel = number('pixel_resolution_x');
  if (metresPerPixel !== number('pixel_resolution_y'))
    throw new Error(`${source} : pas différents en x et en y`);
  const pixelsPerDegree = number('pixel_scale_x');
  const radiusM = radii[0];
  if (
    Math.abs((radiusM * Math.PI) / 180 / pixelsPerDegree - metresPerPixel) >
    0.05
  )
    throw new Error(
      `${source} : pas en mètres et en pixels par degré incohérents`
    );
  const centerLongDeg = number('longitude_of_central_meridian');
  const metresPerDegree = (radiusM * Math.PI) / 180;
  const ulx = number('upperleft_corner_x');
  const uly = number('upperleft_corner_y');
  // L'emprise DÉCLARÉE, pour la mesurer contre le globe (l'écart est rendu, pas corrigé en silence).
  const declaredWest = centerLongDeg + ulx / metresPerDegree;
  const declaredNorth = uly / metresPerDegree;
  const spanLon = samples / pixelsPerDegree;
  const spanLat = lines / pixelsPerDegree;
  const slack = 2 / pixelsPerDegree;
  if (Math.abs(spanLon - 360) > slack || Math.abs(spanLat - 180) > slack)
    throw new Error(
      `${source} : la grille couvre ${spanLon}° x ${spanLat}°, pas le globe`
    );
  // Les statistiques ne sont pas déclarées par toute étiquette (celle de Charon n'en porte pas) : sans elles,
  // l'unité repose sur la structure seule (`<unit>`), et le texte libre doit la dire aussi.
  const hasStats = /<(?:[a-z]+:)?maximum[^>]*>/.test(xml);
  const stats = hasStats
    ? { maximum: Number(text('maximum')), minimum: Number(text('minimum')) }
    : null;
  return {
    lines,
    samples,
    metresPerPixel,
    pixelsPerDegree,
    // Le globe entier, comme la mosaïque d'imagerie de même grille : 360° sur `samples` colonnes.
    gridPixelsPerDegree: samples / 360,
    radiusKm: radiusM / 1000,
    centerLongDeg,
    westDeg: centerLongDeg - 180,
    eastDeg: centerLongDeg + 180,
    northDeg: 90,
    southDeg: -90,
    declaredWestDeg: declaredWest,
    declaredNorthDeg: declaredNorth,
    gridMismatchDeg: Math.max(Math.abs(spanLon - 360), Math.abs(spanLat - 180)),
    declaredStatistics: stats,
    unit,
  };
}

/**
 * Lit un tableau brut de flottants 32 bits petit-boutistes (`.img`), et rend les valeurs avec la valeur
 * absente (0xFF7FFFFB, soit −3,4028227e38) passée à `NaN`. La taille du fichier doit être EXACTEMENT celle
 * que l'étiquette décrit : un tableau tronqué par un téléchargement interrompu est refusé.
 */
export function readFloat32Raw(bytes, label, source) {
  const expected = label.lines * label.samples * 4;
  if (bytes.length !== expected)
    throw new Error(
      `${source} : ${bytes.length} octets, l'étiquette en décrit ${expected} (${label.samples} x ${label.lines} flottants)`
    );
  // `Float32Array` sur un tampon de Node : l'ordre des octets est celui de la machine (petit-boutiste sur
  // tout poste visé ici). Le contrôle ci-dessous refuse un poste grand-boutiste au lieu de lire de travers.
  const probe = new Uint8Array(new Uint32Array([1]).buffer);
  if (probe[0] !== 1)
    throw new Error('machine grand-boutiste non prise en charge');
  const count = label.lines * label.samples;
  // En place quand le tampon est aligné : une grille de 300 millions d'échantillons ne se recopie pas.
  const out =
    bytes.byteOffset % 4 === 0
      ? new Float32Array(bytes.buffer, bytes.byteOffset, count)
      : new Float32Array(
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + count * 4)
        );
  let measuredMax = Number.NEGATIVE_INFINITY;
  let measuredMin = Number.POSITIVE_INFINITY;
  for (let k = 0; k < count; k += 1) {
    const v = out[k];
    if (v < -1e30) out[k] = Number.NaN;
    else {
      if (v > measuredMax) measuredMax = v;
      if (v < measuredMin) measuredMin = v;
    }
  }
  // Les statistiques déclarées par l'étiquette (quand elle en porte) sont CONFRONTÉES aux octets (au mètre près).
  const declared = label.declaredStatistics;
  if (
    declared &&
    (Math.abs(measuredMax - declared.maximum) > 1 ||
      Math.abs(measuredMin - declared.minimum) > 1)
  )
    throw new Error(
      `${source} : extrêmes lus ${measuredMin}…${measuredMax} m, l'étiquette déclare ` +
        `${declared.minimum}…${declared.maximum} m (unité ou fichier faux)`
    );
  return { values: out, minimum: measuredMin, maximum: measuredMax };
}

// ── Couverture : trois états, une transition déclarée ─────────────────────────────────────────

/** États d'un échantillon ou d'une cellule. */
export const COVERAGE = { measured: 0, edge: 1, none: 2 };

/**
 * Comble `values` aux échantillons non mesurés (`measured[k] === 0`) par une pyramide « push-pull » qui
 * tend une surface LISSE entre les bords mesurés (aucun détail ajouté). Même résultat que
 * `height-sources.fillHoles`, mais en mémoire proportionnée à une grille de 300 millions d'échantillons :
 * la grille fine n'est pas recopiée et ses masques sont des octets. Les longitudes s'enroulent.
 */
export function fillMissingLean(values, measured, width, height) {
  const levels = [{ w: width, h: height, v: values, m: measured, base: true }];
  while (levels.at(-1).w > 1 && levels.at(-1).h > 1) {
    const p = levels.at(-1);
    const w = Math.ceil(p.w / 2);
    const h = Math.ceil(p.h / 2);
    const v = new Float32Array(w * h);
    const m = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        let s = 0;
        let n = 0;
        for (let dy = 0; dy < 2; dy += 1)
          for (let dx = 0; dx < 2; dx += 1) {
            const yy = Math.min(p.h - 1, 2 * y + dy);
            const xx = (2 * x + dx) % p.w;
            const k = yy * p.w + xx;
            if (p.m[k]) {
              s += p.v[k];
              n += 1;
            }
          }
        v[y * w + x] = n > 0 ? s / n : 0;
        m[y * w + x] = n > 0 ? 1 : 0;
      }
    levels.push({ w, h, v, m });
  }
  for (let i = levels.length - 2; i >= 0; i -= 1) {
    const fine = levels[i];
    const coarse = levels[i + 1];
    for (let y = 0; y < fine.h; y += 1)
      for (let x = 0; x < fine.w; x += 1) {
        const k = y * fine.w + x;
        if (fine.m[k]) continue;
        const cx = (x + 0.5) / 2 - 0.5;
        const cy = Math.min(coarse.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.floor(cx);
        const y0 = Math.floor(cy);
        const fx = cx - x0;
        const fy = cy - y0;
        const at = (xx, yy) =>
          coarse.v[
            Math.min(coarse.h - 1, yy) * coarse.w +
              (((xx % coarse.w) + coarse.w) % coarse.w)
          ];
        fine.v[k] =
          (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
          (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
        // Aux niveaux intermédiaires, la valeur tirée devient disponible pour le niveau plus fin ;
        // au niveau de base, `measured` reste la vérité (il sert encore à classer).
        if (!fine.base) fine.m[k] = 1;
      }
  }
}

/**
 * Distance, en MÈTRES au sol, de chaque échantillon à l'échantillon mesuré le plus proche : transformée en
 * distance par chanfrein à deux passes, où un pas vers l'est ou l'ouest vaut `cos(latitude)` fois un pas
 * vers le nord (la grille est équirectangulaire : près des pôles, les colonnes se resserrent).
 */
export function distanceToMeasuredM(
  measured,
  width,
  height,
  metresPerRow,
  latitudeOf = (row) => 90 - (row + 0.5) * (180 / height)
) {
  const INF = 1e30;
  const d = new Float32Array(width * height);
  for (let k = 0; k < d.length; k += 1) d[k] = measured[k] ? 0 : INF;
  const cosOf = (row) =>
    Math.max(0, Math.cos((latitudeOf(row) * Math.PI) / 180));
  const forward = (row) => {
    const hx = metresPerRow * cosOf(row);
    const diag = Math.hypot(hx, metresPerRow);
    for (let x = 0; x < width; x += 1) {
      const k = row * width + x;
      let best = d[k];
      if (x > 0) best = Math.min(best, d[k - 1] + hx);
      if (row > 0) {
        const up = k - width;
        best = Math.min(best, d[up] + metresPerRow);
        if (x > 0) best = Math.min(best, d[up - 1] + diag);
        if (x < width - 1) best = Math.min(best, d[up + 1] + diag);
      }
      d[k] = best;
    }
  };
  const backward = (row) => {
    const hx = metresPerRow * cosOf(row);
    const diag = Math.hypot(hx, metresPerRow);
    for (let x = width - 1; x >= 0; x -= 1) {
      const k = row * width + x;
      let best = d[k];
      if (x < width - 1) best = Math.min(best, d[k + 1] + hx);
      if (row < height - 1) {
        const down = k + width;
        best = Math.min(best, d[down] + metresPerRow);
        if (x > 0) best = Math.min(best, d[down - 1] + diag);
        if (x < width - 1) best = Math.min(best, d[down + 1] + diag);
      }
      d[k] = best;
    }
  };
  for (let row = 0; row < height; row += 1) forward(row);
  for (let row = height - 1; row >= 0; row -= 1) backward(row);
  return d;
}

/**
 * LA TRANSITION VERS « SANS MESURE ». `values` (mètres au-dessus de la sphère de référence) vaut, aux
 * échantillons mesurés, la mesure ; ailleurs, la surface lisse tendue depuis les bords mesurés
 * (`fillMissingLean`) multipliée par `0,5 (1 + cos(π d / L))`, où d est la distance au bord mesuré et
 * L = `fadeKm`. Au-delà de L, la valeur est ZÉRO : la sphère de référence, une absence de relief, jamais une
 * altitude. Modifie `values` en place et rend les états (`COVERAGE`) et leurs parts, pondérées par l'aire.
 */
export function transitionToReference(
  values,
  width,
  height,
  { radiusKm, fadeKm, local = null }
) {
  const total = width * height;
  const measured = new Uint8Array(total);
  for (let k = 0; k < total; k += 1)
    if (!Number.isNaN(values[k])) measured[k] = 1;
    else values[k] = 0;
  // Une grille LOCALE (`local` : latitude du bord nord et pixels par degré) ; sans elle, la grille est le globe.
  const latitudeOf = local
    ? (row) => local.northDeg - (row + 0.5) / local.pixelsPerDegree
    : (row) => 90 - (row + 0.5) * (180 / height);
  const metresPerRow = local
    ? (radiusKm * 1000 * Math.PI) / 180 / local.pixelsPerDegree
    : (radiusKm * 1000 * Math.PI) / height;
  const fadeM = fadeKm * 1000;
  const d = distanceToMeasuredM(
    measured,
    width,
    height,
    metresPerRow,
    latitudeOf
  );
  fillMissingLean(values, measured, width, height);
  const state = new Uint8Array(total);
  const area = { measured: 0, edge: 0, none: 0 };
  for (let row = 0; row < height; row += 1) {
    const w = Math.cos((latitudeOf(row) * Math.PI) / 180);
    for (let col = 0; col < width; col += 1) {
      const k = row * width + col;
      if (measured[k]) {
        state[k] = COVERAGE.measured;
        area.measured += w;
      } else if (d[k] < fadeM) {
        values[k] *= 0.5 * (1 + Math.cos((Math.PI * d[k]) / fadeM));
        state[k] = COVERAGE.edge;
        area.edge += w;
      } else {
        values[k] = 0;
        state[k] = COVERAGE.none;
        area.none += w;
      }
    }
  }
  const sum = area.measured + area.edge + area.none;
  // L'aire d'une cellule, en km² à l'équateur : elle rapporte les parts d'une grille locale à celles du globe.
  const cellKm2 = (metresPerRow / 1000) ** 2;
  return {
    state,
    areaKm2: { measured: area.measured * cellKm2, edge: area.edge * cellKm2 },
    fractions: {
      measured: area.measured / sum,
      edge: area.edge / sum,
      none: area.none / sum,
    },
  };
}

/** États en base64, 2 bits par cellule : l'écriture commune du masque du globe et des masques locaux. */
function packStates(cells) {
  const packed = Buffer.alloc(Math.ceil(cells.length / 4));
  for (let k = 0; k < cells.length; k += 1)
    packed[k >> 2] |= cells[k] << ((k & 3) * 2);
  return packed.toString('base64');
}

/**
 * LE MASQUE D'UNE AIRE LOCALE (lot 20, Europe) : une aire de treize kilomètres tient dans une cellule d'un degré, qui ne serait jamais
 * « mesurée ». Même règle que `buildCoverageMask`, sur des blocs de `factor` échantillons de la grille de l'aire.
 */
export function buildLocalMask(state, width, height, { factor, ...grid }) {
  const columns = Math.ceil(width / factor);
  const rows = Math.ceil(height / factor);
  const cells = new Uint8Array(columns * rows);
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < columns; c += 1) {
      const seen = [0, 0, 0];
      for (let y = r * factor; y < Math.min(height, (r + 1) * factor); y += 1)
        for (let x = c * factor; x < Math.min(width, (c + 1) * factor); x += 1)
          seen[state[y * width + x]] += 1;
      cells[r * columns + c] =
        seen[1] === 0 && seen[2] === 0
          ? COVERAGE.measured
          : seen[0] === 0 && seen[1] === 0
            ? COVERAGE.none
            : COVERAGE.edge;
    }
  return {
    cellDeg: factor / grid.pixelsPerDegree,
    westDeg: grid.westDeg,
    northDeg: grid.northDeg,
    columns,
    rows,
    data: packStates(cells),
  };
}

/**
 * LE MASQUE DE COUVERTURE, par cellules de `cellDeg` degrés, 2 bits par cellule, rangées du nord au sud, de
 * l'ouest (−180°) à l'est. Une cellule est « mesurée » seulement si TOUS ses échantillons le sont, « sans
 * mesure » seulement si AUCUN ne l'est ni ne touche la transition ; sinon c'est un bord. Conservateur dans
 * les deux sens : le visiteur n'est jamais dit sur une mesure quand une partie de la cellule n'en a pas.
 * `west` est la longitude Est de la première colonne de la source.
 */
export function buildCoverageMask(state, width, height, { cellDeg, westDeg }) {
  const columns = Math.round(360 / cellDeg);
  const rows = Math.round(180 / cellDeg);
  const counts = new Uint32Array(columns * rows * 3);
  for (let row = 0; row < height; row += 1) {
    const cellRow = Math.min(
      rows - 1,
      Math.floor(((row + 0.5) * rows) / height)
    );
    for (let col = 0; col < width; col += 1) {
      const lon = westDeg + ((col + 0.5) * 360) / width;
      const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
      const cellCol = Math.min(
        columns - 1,
        Math.floor((wrapped + 180) / cellDeg)
      );
      counts[(cellRow * columns + cellCol) * 3 + state[row * width + col]] += 1;
    }
  }
  const cells = new Uint8Array(columns * rows);
  for (let k = 0; k < cells.length; k += 1) {
    const m = counts[k * 3];
    const e = counts[k * 3 + 1];
    const n = counts[k * 3 + 2];
    cells[k] =
      e === 0 && n === 0
        ? COVERAGE.measured
        : m === 0 && e === 0
          ? COVERAGE.none
          : COVERAGE.edge;
  }
  return {
    cellDeg,
    westDeg: -180,
    northDeg: 90,
    columns,
    rows,
    encoding:
      'base64, 2 bits par cellule (0 mesuré, 1 bord, 2 sans mesure), lignes du nord au sud, ouest à est',
    data: packStates(cells),
    cells,
  };
}
