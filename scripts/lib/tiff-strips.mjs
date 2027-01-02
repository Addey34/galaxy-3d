/**
 * LECTEUR DE GEOTIFF EN BANDES LZW (lot 81), sans dépendance : un canal, petit-boutien, sans prédicteur, ce que GDAL écrit par défaut avec
 * `COMPRESS=LZW`. `sharp` ne lit pas les doubles. Tout autre fichier est refusé plutôt que lu de travers.
 */
const KINDS = {
  '8/1': Uint8Array,
  '32/2': Int32Array,
  '32/3': Float32Array,
  '64/3': Float64Array,
};

/** LZW de TIFF : codes de 9 à 12 bits, poids fort d'abord, qui grandissent un code plus tôt. */
function lzw(from, out, at) {
  const start = new Int32Array(4097);
  const size = new Int32Array(4097);
  let next = 258;
  let bits = 9;
  let held = 0;
  let count = 0;
  let to = at;
  for (const byte of from) {
    held = ((held << 8) | byte) & 0xffffff;
    count += 8;
    if (count < bits) continue;
    count -= bits;
    const code = (held >> count) & ((1 << bits) - 1);
    if (code === 257) break;
    if (code === 256) {
      next = 258;
      bits = 9;
      continue;
    }
    const begin = to;
    if (code < 256) out[to++] = code;
    else if (code < next) {
      for (let k = 0; k < size[code]; k += 1) out[to++] = out[start[code] + k];
    } else throw new Error('LZW : code inconnu');
    // Le code suivant vaut ce mot-ci et l'octet qui vient : il se lit dans la sortie.
    if (next <= 4096) {
      start[next] = begin;
      size[next] = to - begin + 1;
      next += 1;
    }
    if (next >= 1 << bits && bits < 12) bits += 1;
  }
  return to;
}

/** L'en-tête, et de quoi dérouler chaque bande. */
function open(bytes, source) {
  const fail = (why) => {
    throw new Error(`${source} : ${why}`);
  };
  if (bytes.toString('latin1', 0, 2) !== 'II' || bytes.readUInt16LE(2) !== 42)
    fail('TIFF petit-boutien attendu');
  const ifd = bytes.readUInt32LE(4);
  const tags = new Map();
  for (let i = 0; i < bytes.readUInt16LE(ifd); i += 1) {
    const at = ifd + 2 + i * 12;
    const wide = { 3: 2, 4: 4, 12: 8 }[bytes.readUInt16LE(at + 2)];
    if (!wide) continue;
    const n = bytes.readUInt32LE(at + 4);
    const from = wide * n <= 4 ? at + 8 : bytes.readUInt32LE(at + 8);
    tags.set(
      bytes.readUInt16LE(at),
      Array.from({ length: n }, (_, k) =>
        wide === 8
          ? bytes.readDoubleLE(from + 8 * k)
          : bytes.readUIntLE(from + wide * k, wide)
      )
    );
  }
  const one = (tag, otherwise) => tags.get(tag)?.[0] ?? otherwise;
  if (one(259) !== 5 || one(317, 1) !== 1 || one(277, 1) !== 1)
    fail('LZW sans prédicteur, un canal, attendu');
  const Kind = KINDS[`${one(258)}/${one(339, 1)}`] ?? fail('type non lu');
  const [columns, rows] = [one(256), one(257)];
  return {
    fail,
    Kind,
    columns,
    rows,
    strips: tags
      .get(273)
      .map((from, k) => bytes.subarray(from, from + tags.get(279)[k])),
    place: {
      west: tags.get(33922)[3],
      north: tags.get(33922)[4],
      step: tags.get(33550)[0],
    },
  };
}

export function readStrips(bytes, source = 'TIFF') {
  const { fail, Kind, columns, rows, strips, place } = open(bytes, source);
  const data = new Uint8Array(columns * rows * Kind.BYTES_PER_ELEMENT);
  let at = 0;
  for (const strip of strips) at = lzw(strip, data, at);
  if (at !== data.length) fail(`${at} octets au lieu de ${data.length}`);
  return { columns, rows, data: new Kind(data.buffer), ...place };
}

/** Une image trop grande pour tenir en mémoire, ligne à ligne : `onRow(valeurs, y)`. Une bande par ligne, sinon refus. */
export function eachRow(bytes, source, onRow) {
  const { fail, Kind, columns, rows, strips, place } = open(bytes, source);
  if (strips.length !== rows) fail('une bande par ligne attendue');
  const line = new Uint8Array(columns * Kind.BYTES_PER_ELEMENT);
  const values = new Kind(line.buffer);
  strips.forEach((strip, y) => {
    const got = lzw(strip, line, 0);
    if (got !== line.length) fail(`ligne ${y} : ${got} octets`);
    onRow(values, y);
  });
  return { columns, rows, ...place };
}

/**
 * Une image à plusieurs canaux d'un octet, rangée en carreaux (lot 87) : `onTile(octets, x, y, canaux)` pour chacun, les canaux d'un point
 * l'un après l'autre. Un carreau sans octets, ou fait d'une seule valeur, revient comme les autres.
 */
export function eachTile(bytes, source, onTile) {
  const fail = (why) => {
    throw new Error(`${source} : ${why}`);
  };
  if (bytes.toString('latin1', 0, 2) !== 'II' || bytes.readUInt16LE(2) !== 42)
    fail('TIFF petit-boutien attendu');
  const ifd = bytes.readUInt32LE(4);
  const tags = new Map();
  for (let i = 0; i < bytes.readUInt16LE(ifd); i += 1) {
    const at = ifd + 2 + i * 12;
    const wide = { 3: 2, 4: 4 }[bytes.readUInt16LE(at + 2)];
    if (!wide) continue;
    const n = bytes.readUInt32LE(at + 4);
    const from = wide * n <= 4 ? at + 8 : bytes.readUInt32LE(at + 8);
    tags.set(
      bytes.readUInt16LE(at),
      Array.from({ length: n }, (_, k) =>
        bytes.readUIntLE(from + wide * k, wide)
      )
    );
  }
  const one = (tag, otherwise) => tags.get(tag)?.[0] ?? otherwise;
  const bands = one(277, 1);
  if (one(259) !== 5 || one(317, 1) !== 1 || one(284, 1) !== 1)
    fail('LZW sans prédicteur, canaux mêlés, attendu');
  if (tags.get(258).some((bits) => bits !== 8))
    fail('canaux d’un octet attendus');
  const [columns, rows, wide, high] = [one(256), one(257), one(322), one(323)];
  const across = Math.ceil(columns / wide);
  const tile = new Uint8Array(wide * high * bands);
  tags.get(324).forEach((from, k) => {
    tile.fill(0);
    const length = tags.get(325)[k];
    if (length) {
      const got = lzw(bytes.subarray(from, from + length), tile, 0);
      if (got !== tile.length) fail(`carreau ${k} : ${got} octets`);
    }
    onTile(tile, (k % across) * wide, Math.floor(k / across) * high, bands);
  });
  return { columns, rows, wide, high };
}
