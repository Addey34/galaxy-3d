/* global console, process, window */
/**
 * BANC DETERMINISTE DES MODELES D'ENGINS, HORS APPLICATION (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, AC1 a AC3).
 *
 * Pourquoi un banc a part : l'application ne sert pas tous les engins de la meme facon (sondes de la scene
 * astronomique, satellites suivis par elements orbitaux), et sa scene bouge. Ici, un petit serveur local donne a
 * Chromium (headless, GPU ou `--software`) une page qui charge un GLB avec le MEME `GLTFLoader` et le MEME
 * `DRACOLoader` que l'application (three du depot), pose le modele dans la scene de l'inspection (rayon 1, fov 38,
 * soleil + ambiance + `RoomEnvironment`, comme `CraftScene`), et le rend a pose FIGEE : cadrage initial, distance
 * minimale de l'inspecteur (0,35), trois azimuts, une distance moyenne. Aucune animation, aucune horloge.
 *
 * Releves par fichier : decodage (analyse + images + Draco, mediane de N), premiere image, textures et geometries GL,
 * images decodees distinctes, octets decodes estimes, et les captures. `compare` donne l'ecart d'une variante a
 * l'original, pixel par pixel, sur la zone du modele.
 *
 *   node scripts/qualify-craft-glb-harness.mjs --ids hubble-a,aqua-b --variants lossless,webp-only,half-color [--runs 7] [--software]
 *
 * Sortie : `.cache/asset-001/qualify-harness.json` et `.cache/asset-001/shots/harness/<id>/`.
 */
import { createServer } from 'node:http';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const IDS = flag('--ids', 'hubble-a,aqua-b,cassini-huygens-a,rosetta').split(
  ','
);
const VARIANTS = flag('--variants', 'lossless,webp-only,half-color').split(',');
const RUNS = Number(flag('--runs', '7'));
const SOFTWARE = args.includes('--software');
const PORT = Number(flag('--port', '5311'));
const EVIDENCE = resolve('.cache/asset-001');
const SHOTS = resolve(EVIDENCE, 'shots', 'harness');
const MODEL_DIR = resolve('public/assets/models/craft');
const VARIANT_DIR = resolve(EVIDENCE, 'variants');
const THREE = resolve('node_modules/three');

const MIME = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html',
};

const PAGE = `<!doctype html><meta charset=utf-8><title>craft harness</title>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<canvas id=c width=800 height=600 style="display:block"></canvas>
<script type=module>
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(800, 600, false);
renderer.setClearColor(0x05070d, 1);
const pmrem = new THREE.PMREMGenerator(renderer);
const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
const draco = new DRACOLoader().setDecoderPath('/three/examples/jsm/libs/draco/gltf/');
draco.preload();
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function loadOnce(url) {
  const buf = await (await fetch(url, { cache: 'no-store' })).arrayBuffer();
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const t0 = performance.now();
  const gltf = await loader.parseAsync(buf, '');
  return { gltf, parseMs: performance.now() - t0 };
}
window.measure = async (url, runs) => {
  const parse = [];
  for (let i = 0; i < runs; i += 1) {
    const { gltf } = await (async () => { const r = await loadOnce(url); parse.push(r.parseMs); return r; })();
    gltf.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach((m) => { for (const v of Object.values(m)) if (v && v.isTexture) { v.image?.close?.(); v.dispose(); } m.dispose(); }); } });
  }
  const { gltf, parseMs } = await loadOnce(url);
  const scene = new THREE.Scene();
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 2, 4);
  scene.add(sun, new THREE.AmbientLight(0x8899bb, 0.35));
  const holder = new THREE.Group(); holder.add(gltf.scene); scene.add(holder);
  const box = new THREE.Box3().setFromObject(gltf.scene); const sphere = box.getBoundingSphere(new THREE.Sphere());
  gltf.scene.position.sub(sphere.center); holder.scale.setScalar(1 / Math.max(sphere.radius, 1e-9));
  const camera = new THREE.PerspectiveCamera(38, 800 / 600, 0.01, 100);
  window.__ctx = { scene, camera, holder, renderer, gltf };
  const images = new Set(); let texBytes = 0; const roles = {};
  gltf.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const [k, v] of Object.entries(m)) if (v && v.isTexture && v.image) { if (!images.has(v.source)) { images.add(v.source); texBytes += v.image.width * v.image.height * 4 * 4 / 3; } roles[k] = (roles[k] ?? 0) + 1; } });
  const t1 = performance.now(); camera.position.set(0, 0, 3); renderer.render(scene, camera); renderer.getContext().finish(); const firstFrameMs = performance.now() - t1;
  let tris = 0; gltf.scene.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { parseMsMedian: median(parse), parseMsAll: parse, firstParse: parseMs, firstFrameMs, glTextures: renderer.info.memory.textures, glGeometries: renderer.info.memory.geometries, distinctImages: images.size, decodedBytes: Math.round(texBytes), roles, triangles: tris };
};
window.view = (azimuth, polar, distance) => {
  const { scene, camera, renderer } = window.__ctx;
  const s = Math.sin(polar);
  camera.position.set(distance * s * Math.sin(azimuth), distance * Math.cos(polar), distance * s * Math.cos(azimuth));
  camera.lookAt(0, 0, 0); renderer.render(scene, camera); return true;
};
window.viewAt = (pos, target) => {
  const { scene, camera, renderer } = window.__ctx;
  camera.position.set(...pos); camera.lookAt(...target); renderer.render(scene, camera); return true;
};
/** Gros plans de CONTRAINTE : devant le centre des n maillages texturés les plus grands, a \`dist\` du centre du maillage. */
window.closeups = (n, dist) => {
  const { holder, scene } = window.__ctx;
  scene.updateMatrixWorld(true);
  const best = new Map(); // texture (source) -> maillage le plus grand qui la porte
  holder.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3()).length();
    if (size < 0.1) return;
    for (const m of [].concat(o.material))
      for (const [slot, v] of Object.entries(m))
        if (v && v.isTexture && v.image && ['map', 'emissiveMap'].includes(slot)) {
          const area = v.image.width * v.image.height;
          const prev = best.get(v.source);
          if (!prev || size > prev.size) best.set(v.source, { o, b, size, area, slot });
        }
  });
  const out = [];
  for (const { o, b, size, area } of [...best.values()].sort((x, y) => y.area - x.area || y.size - x.size).slice(0, n)) {
    const c = b.getCenter(new THREE.Vector3());
    // on regarde le maillage de face : le long de son axe le plus mince, du cote le plus proche de la lumiere (3, 2, 4)
    const sz = b.getSize(new THREE.Vector3()).toArray();
    const k = sz.indexOf(Math.min(...sz));
    const dir = new THREE.Vector3(); dir.setComponent(k, [3, 2, 4][k] >= 0 ? 1 : -1);
    out.push({ name: o.name, tex: area, size, center: c.toArray(), pos: c.clone().add(dir.multiplyScalar(dist)).toArray() });
  }
  return out;
};
/** Grille 4 x 4 de prises de vue tres proches (a \`dist\` du plan) sur le maillage qui porte la plus grande texture de couleur. */
window.gridViews = (dist) => {
  const { holder, scene } = window.__ctx;
  scene.updateMatrixWorld(true);
  let best = null;
  holder.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3()).length();
    if (size < 0.1) return;
    for (const m of [].concat(o.material)) if (m.map?.image) { const area = m.map.image.width * m.map.image.height; if (!best || area > best.area || (area === best.area && size > best.size)) best = { o, b, area, size }; }
  });
  if (!best) return [];
  const sz = best.b.getSize(new THREE.Vector3()).toArray();
  const k = sz.indexOf(Math.min(...sz));
  const [u, v] = [0, 1, 2].filter((i) => i !== k);
  const out = [];
  for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) {
    const c = best.b.getCenter(new THREE.Vector3());
    c.setComponent(u, best.b.min.getComponent(u) + sz[u] * (0.125 + 0.25 * i));
    c.setComponent(v, best.b.min.getComponent(v) + sz[v] * (0.125 + 0.25 * j));
    const pos = c.clone(); pos.setComponent(k, best.b.max.getComponent(k) + dist);
    out.push({ name: best.o.name, center: c.toArray(), pos: pos.toArray() });
  }
  return out;
};
window.ready = true;
</script>`;

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = null;
  if (url === '/') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(PAGE);
    return;
  }
  if (url.startsWith('/three/')) file = resolve(THREE, url.slice(7));
  else if (url.startsWith('/glb/')) {
    const name = url.slice(5);
    file = existsSync(resolve(VARIANT_DIR, name))
      ? resolve(VARIANT_DIR, name)
      : resolve(MODEL_DIR, name);
  }
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const page = await (
  await browser.newContext({
    viewport: { width: 800, height: 600 },
    serviceWorkers: 'block',
  })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning')
    errors.push(`${m.type()}: ${m.text()}`);
});
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.waitForFunction(() => window.ready === true, null, {
  timeout: 30_000,
});

const VIEWS = {
  home: [0.6, 1.2, 2.6],
  mid: [0.6, 1.2, 1.0],
};
// balayage de la sphere a la distance MINIMALE de l'inspecteur (0,35) et a 1,0 : 8 azimuts x 3 pôles
for (const [pi, polar] of [
  [0, 0.7],
  [1, 1.57],
  [2, 2.4],
])
  for (let a = 0; a < 8; a += 1) {
    VIEWS[`min-p${pi}a${a}`] = [(a * Math.PI) / 4, polar, 0.35];
    VIEWS[`mid-p${pi}a${a}`] = [(a * Math.PI) / 4 + 0.39, polar, 1.0];
  }

async function diff(aFile, bFile) {
  const A = await sharp(aFile).removeAlpha().raw().toBuffer();
  const B = await sharp(bFile).removeAlpha().raw().toBuffer();
  const n = A.length / 3;
  let sum = 0,
    over8 = 0,
    over24 = 0,
    mp = 0,
    ms = 0;
  for (let i = 0; i < n; i += 1) {
    const d = Math.max(
      Math.abs(A[i * 3] - B[i * 3]),
      Math.abs(A[i * 3 + 1] - B[i * 3 + 1]),
      Math.abs(A[i * 3 + 2] - B[i * 3 + 2])
    );
    sum += d;
    if (d > 8) over8 += 1;
    if (d > 24) over24 += 1;
    if (A[i * 3] + A[i * 3 + 1] + A[i * 3 + 2] > 60) {
      mp += 1;
      ms += d;
    }
  }
  return {
    meanAbs: Number((sum / n).toFixed(4)),
    pctOver8: Number(((100 * over8) / n).toFixed(4)),
    pctOver24: Number(((100 * over24) / n).toFixed(4)),
    modelPixels: mp,
    modelMeanAbs: mp ? Number((ms / mp).toFixed(4)) : null,
    identical: sum === 0,
  };
}

const results = {};
let fixedCloseups = [];
let fixedGrid = [];
for (const id of IDS) {
  results[id] = {};
  const dir = resolve(SHOTS, id);
  mkdirSync(dir, { recursive: true });
  for (const v of ['original', ...VARIANTS]) {
    const name = v === 'original' ? `${id}.glb` : `${id}.${v}.glb`;
    if (v !== 'original' && !existsSync(resolve(VARIANT_DIR, name))) continue;
    const bytes = statSync(
      v === 'original' ? resolve(MODEL_DIR, name) : resolve(VARIANT_DIR, name)
    ).size;
    const errBefore = errors.length;
    const m = await page.evaluate(
      ([u, n]) => window.measure(u, n),
      [`/glb/${name}`, RUNS]
    );
    for (const [k, [az, po, di]] of Object.entries(VIEWS)) {
      await page.evaluate(([a, p, d]) => window.view(a, p, d), [az, po, di]);
      await page.waitForTimeout(60);
      await page
        .locator('#c')
        .screenshot({ path: resolve(dir, `${k}-${v}.png`) });
    }
    // gros plans de CONTRAINTE (plus pres que ce que le produit autorise : borne du pire cas)
    // positions choisies SUR L'ORIGINAL et reutilisees : une variante dont les textures changent de taille ne doit pas changer de vue
    if (v === 'original')
      fixedCloseups = await page.evaluate(() => window.closeups(5, 0.35));
    const closeups = fixedCloseups;
    if (v === 'original')
      fixedGrid = await page.evaluate(() => window.gridViews(0.25));
    for (const [i, c] of fixedGrid.entries()) {
      await page.evaluate(
        ([pos, target]) => window.viewAt(pos, target),
        [c.pos, c.center]
      );
      await page.waitForTimeout(40);
      await page
        .locator('#c')
        .screenshot({ path: resolve(dir, `grid-${i}-${v}.png`) });
    }
    for (const [i, c] of closeups.entries()) {
      await page.evaluate(
        ([pos, target]) => window.viewAt(pos, target),
        [c.pos, c.center]
      );
      await page.waitForTimeout(60);
      await page
        .locator('#c')
        .screenshot({ path: resolve(dir, `stress-${i}-${v}.png`) });
    }
    results[id][v] = {
      bytes,
      ...m,
      closeups: closeups.map((c) => c.name),
      errors: errors.slice(errBefore),
    };
    console.log(
      id,
      v,
      bytes,
      'parse',
      m.parseMsMedian.toFixed(1),
      'frame',
      m.firstFrameMs.toFixed(1),
      'tex',
      m.glTextures,
      'img',
      m.distinctImages,
      'MB',
      (m.decodedBytes / 1e6).toFixed(1),
      results[id][v].errors.length ? JSON.stringify(results[id][v].errors) : ''
    );
  }
  for (const v of VARIANTS) {
    if (!results[id][v]) continue;
    results[id][v].diffs = {};
    const keys = [
      ...Object.keys(VIEWS),
      ...results[id].original.closeups.map((_, i) => `stress-${i}`),
      ...fixedGrid.map((_, i) => `grid-${i}`),
    ];
    for (const k of keys)
      results[id][v].diffs[k] = await diff(
        resolve(dir, `${k}-original.png`),
        resolve(dir, `${k}-${v}.png`)
      );
    const dd = Object.entries(results[id][v].diffs);
    const worst = (re) =>
      Math.max(
        0,
        ...dd.filter(([k]) => re.test(k)).map(([, d]) => d.modelMeanAbs ?? 0)
      );
    results[id][v].summary = {
      allIdentical: dd.every(([, d]) => d.identical),
      worstProductView: worst(/^(home|mid|min)/),
      worstMin: worst(/^min/),
      worstStress: worst(/^stress/),
      worstGrid: worst(/^grid/),
      worstPct24: Math.max(0, ...dd.map(([, d]) => d.pctOver24)),
    };
    console.log(id, v, JSON.stringify(results[id][v].summary));
  }
}
writeFileSync(
  resolve(
    EVIDENCE,
    `qualify-harness${flag('--tag', '')}${SOFTWARE ? '-sw' : ''}.json`
  ),
  JSON.stringify(results, null, 1)
);
await browser.close();
server.close();
