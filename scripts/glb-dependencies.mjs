/* global Buffer */
/**
 * LES DÉPENDANCES D'UN GLB (GAL-ENGINE-ADAPTIVE-001, AC3). Pur : des octets entrent, un constat sort, aucune E/S.
 *
 * Pourquoi un module générique : le GLB de Terra publié par la NASA (`Terra.glb`, octet pour octet celui du dépôt
 * `nasa/NASA-3D-Resources` ET de `science.nasa.gov`) référence deux textures EXTERNES, `..\Terra.fbm\*.tga`, que
 * personne ne publie : le navigateur les demandait au Worker (404) et la console portait
 * `GLTFLoader: Couldn't load texture`. Rien ne le détectait avant la production, parce qu'aucun contrôle ne
 * regardait ce que le fichier réclame en dehors de lui-même.
 *
 * Un GLB AUTONOME ne réclame rien : toute image est dans le bloc binaire (`bufferView`) ou en `data:`, tout tampon
 * est le bloc binaire. Une dépendance EXTERNE est une image ou un tampon dont l'`uri` n'est pas `data:`.
 *
 * `dropExternalTextures` ne FABRIQUE aucune texture : il retire les références qui ne peuvent pas être résolues
 * (l'image, la texture qui la portait, et ce qu'en faisaient les matériaux), le reste des octets est recopié. Le
 * matériau garde alors ce que le fichier déclare (`baseColorFactor`, `emissiveFactor`…), sans le motif manquant.
 */

const MAGIC = 0x46546c67; // « glTF »
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

/** Lit l'en-tête et les deux blocs d'un GLB (version 2). Lève sur tout autre contenu. */
export function readGlb(input) {
  const bytes = Buffer.from(input);
  if (bytes.length < 20 || bytes.readUInt32LE(0) !== MAGIC)
    throw new Error('pas un GLB (signature « glTF » absente)');
  if (bytes.readUInt32LE(4) !== 2)
    throw new Error('GLB : seule la version 2 est lue');
  const total = bytes.readUInt32LE(8);
  if (total !== bytes.length)
    throw new Error(`GLB : longueur déclarée ${total}, reçue ${bytes.length}`);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === CHUNK_JSON && json === null)
      json = JSON.parse(body.toString('utf8'));
    else if (type === CHUNK_BIN && bin === null) bin = body;
    offset += 8 + length;
  }
  if (json === null) throw new Error('GLB : bloc JSON absent');
  return { json, bin };
}

/** Réécrit un GLB à partir de son JSON et de son bloc binaire (rembourrage : espaces pour le JSON, zéros pour le binaire). */
export function writeGlb(json, bin) {
  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)]);
  const chunks = [chunk(CHUNK_JSON, jsonBytes)];
  if (bin) {
    const binPad = (4 - (bin.length % 4)) % 4;
    chunks.push(chunk(CHUNK_BIN, Buffer.concat([bin, Buffer.alloc(binPad)])));
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(body.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, body]);
}

const isEmbeddedUri = (uri) =>
  typeof uri === 'string' && uri.startsWith('data:');

/**
 * Ce que le fichier réclame hors de lui-même. `external` : images et tampons à `uri` non `data:` ;
 * `texturesAffected` : les textures qui en dépendent (celles qu'un matériau peut référencer).
 */
export function glbDependencies(input) {
  const { json } = readGlb(input);
  const external = [];
  (json.images ?? []).forEach((image, index) => {
    if (image.uri !== undefined && !isEmbeddedUri(image.uri))
      external.push({ kind: 'image', index, uri: image.uri });
  });
  (json.buffers ?? []).forEach((buffer, index) => {
    if (buffer.uri !== undefined && !isEmbeddedUri(buffer.uri))
      external.push({ kind: 'buffer', index, uri: buffer.uri });
  });
  const externalImages = new Set(
    external.filter((d) => d.kind === 'image').map((d) => d.index)
  );
  const texturesAffected = [];
  (json.textures ?? []).forEach((texture, index) => {
    if (textureSources(texture).some((source) => externalImages.has(source)))
      texturesAffected.push(index);
  });
  return {
    selfContained: external.length === 0,
    external,
    texturesAffected,
    images: json.images?.length ?? 0,
    textures: json.textures?.length ?? 0,
  };
}

/** Les sources d'une texture : `source` et celles des extensions de format (EXT_texture_webp, KHR_texture_basisu…). */
function textureSources(texture) {
  const sources = [];
  if (typeof texture.source === 'number') sources.push(texture.source);
  for (const ext of Object.values(texture.extensions ?? {}))
    if (typeof ext?.source === 'number') sources.push(ext.source);
  return sources;
}

/**
 * Retire les images externes, les textures qui n'avaient QUE ces images pour source, et les références des
 * matériaux à ces textures. Un fichier déjà autonome revient inchangé (mêmes octets). Les tampons externes ne se
 * réparent pas : le fichier est alors refusé (`throw`), on ne fabrique rien.
 */
export function dropExternalTextures(input) {
  const deps = glbDependencies(input);
  if (deps.selfContained) return { bytes: Buffer.from(input), removed: null };
  if (deps.external.some((d) => d.kind === 'buffer'))
    throw new Error(
      `tampon externe (${deps.external.find((d) => d.kind === 'buffer').uri}) : un GLB à tampon externe ne se rend pas autonome sans ses octets`
    );
  const { json, bin } = readGlb(input);
  const dropImages = new Set(deps.external.map((d) => d.index));
  const keepImages = [];
  const imageMap = new Map();
  (json.images ?? []).forEach((image, i) => {
    if (dropImages.has(i)) return;
    imageMap.set(i, keepImages.length);
    keepImages.push(image);
  });
  const dropTextures = new Set();
  const keepTextures = [];
  const textureMap = new Map();
  (json.textures ?? []).forEach((texture, i) => {
    const sources = textureSources(texture);
    if (sources.length > 0 && sources.every((s) => dropImages.has(s))) {
      dropTextures.add(i);
      return;
    }
    const next = { ...texture };
    if (typeof next.source === 'number')
      next.source = imageMap.get(next.source);
    if (next.extensions) {
      next.extensions = Object.fromEntries(
        Object.entries(next.extensions).map(([k, v]) => [
          k,
          typeof v?.source === 'number'
            ? { ...v, source: imageMap.get(v.source) }
            : v,
        ])
      );
    }
    textureMap.set(i, keepTextures.length);
    keepTextures.push(next);
  });
  let references = 0;
  const fix = (node) => {
    if (Array.isArray(node)) {
      node.forEach(fix);
      return;
    }
    if (node === null || typeof node !== 'object') return;
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (
        key.endsWith('Texture') &&
        value &&
        typeof value === 'object' &&
        typeof value.index === 'number'
      ) {
        if (dropTextures.has(value.index)) {
          delete node[key];
          references++;
        } else value.index = textureMap.get(value.index);
      } else fix(value);
    }
  };
  fix(json.materials ?? []);
  if (keepImages.length > 0) json.images = keepImages;
  else delete json.images;
  if (keepTextures.length > 0) json.textures = keepTextures;
  else delete json.textures;
  if (keepTextures.length === 0) delete json.samplers;
  return {
    bytes: writeGlb(json, bin),
    removed: {
      images: deps.external.map((d) => d.uri),
      textures: dropTextures.size,
      references,
    },
  };
}
