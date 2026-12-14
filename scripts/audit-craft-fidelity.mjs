/* global console, process */
/**
 * AUDIT DE FIDÉLITÉ VÉRIFIABLE DES MODÈLES D'ENGINS (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, agent B). Sans GPU, sans réseau.
 *
 * Pour chaque modèle du registre : lit le fichier SERVI (octets et SHA-256 confrontés à `files.json`), calcule la boîte
 * englobante MONDE à partir des `min`/`max` des accesseurs de position (le graphe de scène est appliqué : rotations,
 * échelles, noeuds omis par `presentation.omitNodes` exclus), dresse la table des matériaux (facteur de couleur, métal,
 * rugosité, émissif, mode alpha, textures par rôle) et confronte les RAPPORTS de forme aux dimensions documentées du
 * registre quand deux dimensions orthogonales sont documentées. Une dimension seule ne se confronte à rien : la boîte du
 * fichier n'est pas une source de dimension physique (`craftModels.ts`), l'audit le DIT au lieu de conclure.
 *
 *   node scripts/audit-craft-fidelity.mjs [--json .cache/asset-001/fidelity.json]
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json')
  ? args[args.indexOf('--json') + 1]
  : null;
const models = JSON.parse(
  readFileSync('src/registry/craft/models.json', 'utf8')
).models;
const files = JSON.parse(readFileSync('src/registry/craft/files.json', 'utf8'));
const entries = files.files ?? files;
const pad4 = (n) => (n + 3) & ~3;

function parse(buf) {
  const jlen = buf.readUInt32LE(12);
  return {
    json: JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8')),
    jlen,
    pad: pad4(jlen),
  };
}
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1)
    for (let r = 0; r < 4; r += 1)
      for (let k = 0; k < 4; k += 1)
        o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const r = [
    1 - 2 * (y * y + z * z),
    2 * (x * y + z * w),
    2 * (x * z - y * w),
    0,
    2 * (x * y - z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z + x * w),
    0,
    2 * (x * z + y * w),
    2 * (y * z - x * w),
    1 - 2 * (x * x + y * y),
    0,
    0,
    0,
    0,
    1,
  ];
  return [
    r[0] * sx,
    r[1] * sx,
    r[2] * sx,
    0,
    r[4] * sy,
    r[5] * sy,
    r[6] * sy,
    0,
    r[8] * sz,
    r[9] * sz,
    r[10] * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}
const apply = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

function audit(model) {
  const entry = entries[model.id];
  const file = entry.standalone?.file ?? model.id;
  const buf = readFileSync(`public/assets/models/craft/${file}.glb`);
  const sha = createHash('sha256').update(buf).digest('hex');
  const served = entry.standalone ?? entry;
  const { json } = parse(buf);
  const omit = new Set(model.presentation?.omitNodes ?? []);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let meshesWithoutBounds = 0;
  const walk = (i, parent) => {
    const n = json.nodes[i];
    if (omit.has(n.name)) return;
    const m = mul(parent, local(n));
    if (n.mesh !== undefined)
      for (const p of json.meshes[n.mesh].primitives) {
        const acc = json.accessors[p.attributes.POSITION];
        if (!acc?.min || !acc?.max) {
          meshesWithoutBounds += 1;
          continue;
        }
        for (let c = 0; c < 8; c += 1) {
          const q = apply(m, [
            c & 1 ? acc.max[0] : acc.min[0],
            c & 2 ? acc.max[1] : acc.min[1],
            c & 4 ? acc.max[2] : acc.min[2],
          ]);
          for (let a = 0; a < 3; a += 1) {
            lo[a] = Math.min(lo[a], q[a]);
            hi[a] = Math.max(hi[a], q[a]);
          }
        }
      }
    for (const c of n.children ?? []) walk(c, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene ?? 0].nodes) walk(r, I);
  const ext = lo.map((v, a) => hi[a] - v);
  const sorted = [...ext].sort((a, b) => b - a);
  const mats = (json.materials ?? []).map((m) => {
    const pbr = m.pbrMetallicRoughness ?? {};
    const roles = [];
    if (pbr.baseColorTexture) roles.push('baseColor');
    if (pbr.metallicRoughnessTexture) roles.push('metalRough');
    if (m.normalTexture) roles.push('normal');
    if (m.emissiveTexture) roles.push('emissive');
    if (m.occlusionTexture) roles.push('occlusion');
    return {
      name: m.name ?? '',
      color: (pbr.baseColorFactor ?? [1, 1, 1, 1]).map((v) => +v.toFixed(2)),
      metal: pbr.metallicFactor ?? 1,
      rough: pbr.roughnessFactor ?? 1,
      emissive: m.emissiveFactor ?? null,
      alpha: m.alphaMode ?? 'OPAQUE',
      doubleSided: !!m.doubleSided,
      textures: roles,
      ext: Object.keys(m.extensions ?? {}),
    };
  });
  const dims = (model.dimensions ?? []).map((d) => ({
    id: d.id,
    valueM: d.valueM,
    source: d.source.name,
  }));
  // Rapport de forme : seulement quand deux dimensions DOCUMENTÉES sont orthogonales par nature (JWST : grand/petit côté
  // de pare-soleil déployé). Les autres paires (longueur/diamètre, plié/déployé) mélangent des axes ou des configurations.
  const ratios = [];
  const big =
    model.id === 'jwst-b'
      ? dims.find((d) => d.id === 'sunshieldLargerSide')
      : null;
  const small =
    model.id === 'jwst-b'
      ? dims.find((d) => d.id === 'sunshieldSmallerSide')
      : null;
  if (big && small)
    ratios.push({
      what: 'pare-soleil grand côté / petit côté',
      documented: +(big.valueM / small.valueM).toFixed(3),
      modelBox: +(sorted[0] / sorted[1]).toFixed(3),
      note: 'la boîte du fichier contient aussi le miroir et le télescope : un rapport de boîte proche suffit à écarter une erreur d échelle d axe, pas à mesurer la fidélité',
    });
  if (model.id === 'hubble-a') {
    const L = dims.find((d) => d.id === 'length')?.valueM;
    const D = dims.find((d) => d.id === 'diameter')?.valueM;
    ratios.push({
      what: 'longueur / diamètre (le plus large de la coque, panneaux exclus)',
      documented: +(L / D).toFixed(3),
      modelBox:
        'non comparable : la boîte du fichier inclut les panneaux solaires déployés (envergure) ; longueur du corps seule non extraite sans nommer les noeuds',
    });
  }
  return {
    id: model.id,
    targets: model.targets,
    file: `${file}.glb`,
    bytesMatch: buf.length === served.bytes,
    shaMatch: sha === served.sha256,
    sha256: sha,
    bytes: buf.length,
    asset: json.asset?.generator ?? json.asset?.version,
    extensionsUsed: json.extensionsUsed ?? [],
    extentsFileUnits: ext.map((v) => +v.toFixed(3)),
    longestOverMid: +(sorted[0] / sorted[1]).toFixed(2),
    longestOverShortest: +(sorted[0] / sorted[2]).toFixed(2),
    meshesWithoutBounds,
    omitted: [...omit],
    materials: mats,
    images: (json.images ?? []).length,
    documentedDimensions: dims,
    ratios,
  };
}

const report = models.map(audit);
for (const r of report) {
  const m = r.materials;
  const metals = m.filter((x) => x.metal >= 0.5).length;
  const flat = m.filter((x) => x.textures.length === 0).length;
  console.log(
    `${r.id.padEnd(20)} sha ${r.shaMatch ? 'OK' : 'DIFF'} ext ${r.extentsFileUnits.join('x').padEnd(26)} ` +
      `L/m ${String(r.longestOverMid).padEnd(5)} mats ${String(m.length).padEnd(3)} metal>=.5 ${String(metals).padEnd(3)} sansTexture ${String(flat).padEnd(3)} ` +
      `alpha ${[...new Set(m.map((x) => x.alpha))].join('/')} ext ${r.extensionsUsed.join(',') || '-'}`
  );
  for (const q of r.ratios)
    console.log(
      `    rapport ${q.what}: documenté ${q.documented}, boîte ${q.modelBox}`
    );
}
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(JSON_OUT, JSON.stringify(report, null, 2));
}
