/* global console, process, document, localStorage, getComputedStyle, setTimeout, Buffer, Event, window */
/**
 * LES VARIANTES LÉGÈRES DANS L'APPLICATION RÉELLE (GAL-SPACECRAFT-ASSET-EXCELLENCE-002, AC2 à AC5).
 *
 * Pour chaque modèle à variante, scène (« Approcher dans la scène ») ET inspection 3D, dans un navigateur réel, sur une
 * application servie par `vite` ou `vite preview` (le dossier `public/` local sert les deux fichiers). Quatre BRANCHES :
 *   lean      le navigateur décode le WebP : la variante légère doit être le seul fichier demandé ;
 *   no-webp   un navigateur qui ne décode pas le WebP, ÉMULÉ en faisant échouer toute image `data:image/webp` (le sondage de
 *             l'application ET celui de three) : le fichier de référence doit être le seul demandé. Émulation, pas un vrai
 *             navigateur sans WebP ;
 *   corrupt   la variante est servie illisible : repli unique sur la référence ;
 *   missing   la variante est absente de l'origine (404) : repli unique sur la référence ;
 *   bad-texture  la variante est STRUCTURELLEMENT valide mais une de ses images WebP est illisible (three avale l'erreur) :
 *             le garde de `craftLoader` doit la refuser, repli unique sur la référence, modèle complet.
 * `--scenarios cycles --cycles N [--abort-ms M]` : N ouvertures/fermetures de l'inspection, le registre du pilote (`?debug-perf`)
 * relevé avant et après chacune ; `--abort-ms` ferme M ms après le clic (pendant le chargement ou le décodage).
 * Rend, par modèle : fichiers demandés (ordre, octets, durée), délai jusqu'à `ready` / `shown`, captures `home` et `close`
 * de l'inspection (comparables d'une branche à l'autre), erreurs de page. `--engine webkit` : le WebKit de Playwright, qui
 * n'est PAS un Safari 14.
 *
 *   node scripts/qualify-craft-lean.mjs --origin http://127.0.0.1:5361 --out .cache/asset-002/run --branch lean
 *     [--engine chromium|webkit] [--device "Pixel 7"] [--software] [--kbps 1500] [--only rosetta,aqua] [--scenarios scene,inspector]
 *
 * Headless, aucune fenêtre. Écrit sous `--out` seulement.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, devices, webkit } from 'playwright';
import { readGlb, writeGlb } from './glb-dependencies.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://127.0.0.1:5361').replace(/\/$/, '');
const OUT = resolve(flag('--out', '.cache/asset-002/run'));
const BRANCH = flag('--branch', 'lean');
const ENGINE = flag('--engine', 'chromium');
const DEVICE = flag('--device', '');
const SOFTWARE = args.includes('--software');
const POISON = args.includes('--poison-webp');
const CYCLES = Number(flag('--cycles', '0'));
const ABORT_MS = Number(flag('--abort-ms', '0'));
const KBPS = Number(flag('--kbps', '0'));
const SCENARIOS = flag('--scenarios', 'scene,inspector').split(',');
const FIXTURE = resolve('e2e/satellites.fixture.json');
/** id du modèle -> façon de l'ouvrir. */
const MODELS = {
  'exomars-tgo': { probe: 'exomars-tgo', date: '2024-07-01T12:00:00Z' },
  'new-horizons': { probe: 'new-horizons', date: '2024-07-01T12:00:00Z' },
  'cassini-huygens-a': { probe: 'cassini', date: '2012-03-01T12:00:00Z' },
  rosetta: { probe: 'rosetta', date: '2015-03-01T12:00:00Z' },
  'parker-solar-probe': {
    probe: 'parker-solar-probe',
    date: '2024-07-01T12:00:00Z',
  },
  'aqua-b': { satellite: 'AQUA', button: 'aqua' },
  'hubble-a': { satellite: 'HST', button: 'hubble' },
};
const only = flag('--only', '').split(',').filter(Boolean);
const ids = Object.keys(MODELS).filter((m) => !only.length || only.includes(m));
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const launchArgs = SOFTWARE
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=d3d11', '--ignore-gpu-blocklist'];
const browser =
  ENGINE === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ args: launchArgs });

const report = [];
for (const id of ids) {
  const spec = MODELS[id];
  const context = await browser.newContext({
    serviceWorkers: 'block',
    ...(DEVICE ? devices[DEVICE] : { viewport: { width: 1280, height: 720 } }),
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  if (BRANCH === 'no-webp')
    await context.addInitScript(() => {
      // Un navigateur sans WebP : toute image `data:image/webp` échoue (sondage de l'application, détection de three).
      const Native = globalThis.Image;
      globalThis.Image = class extends Native {
        set src(v) {
          if (typeof v === 'string' && v.startsWith('data:image/webp')) {
            setTimeout(() => this.onerror?.(new Event('error')), 0);
            return;
          }
          super.src = v;
        }
        get src() {
          return super.src;
        }
      };
    });
  const row = {
    id,
    branch: BRANCH,
    engine: ENGINE,
    device: DEVICE || 'desktop',
  };
  if (BRANCH === 'no-webp' && POISON) {
    // PREUVE que le repli PNG est réellement lu : l'original est servi avec les octets de ses images WebP REMPLACÉS par des
    // zéros (même taille). Qui lirait encore le WebP échouerait ; seul le repli PNG, intact, peut produire un modèle texturé.
    const original = readGlb(
      readFileSync(`public/assets/models/craft/${id}.glb`)
    );
    const bin = Buffer.from(original.bin);
    let poisoned = 0;
    for (const tex of original.json.textures ?? []) {
      const w = tex.extensions?.EXT_texture_webp?.source;
      if (w === undefined || tex.source === undefined) continue;
      const v = original.json.bufferViews[original.json.images[w].bufferView];
      bin.fill(0, v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
      poisoned += 1;
    }
    row.poisonedWebpImages = poisoned;
    const body = writeGlb(original.json, bin);
    await context.route(new RegExp(`/${id}\\.glb(\\?.*)?$`), (route) =>
      route.fulfill({
        status: 200,
        body,
        headers: { 'content-type': 'model/gltf-binary' },
      })
    );
  }
  if (BRANCH === 'bad-texture') {
    // Une variante STRUCTURELLEMENT VALIDE dont une image WebP est illisible (octets remplacés, même taille) : three avale l'erreur,
    // c'est le garde de `craftLoader` qui doit la refuser et déclencher le repli unique sur l'original.
    const lean = readFileSync(`public/assets/models/craft/${id}-lean.glb`);
    const glb = readGlb(lean);
    const bin = Buffer.from(glb.bin);
    const imageIndex = glb.json.images.findIndex(
      (i) => i.mimeType === 'image/webp'
    );
    const view = glb.json.bufferViews[glb.json.images[imageIndex].bufferView];
    for (let i = 8; i < view.byteLength; i += 1)
      bin[(view.byteOffset ?? 0) + i] = 0xa5;
    const body = writeGlb(glb.json, bin);
    await context.route(/-lean\.glb(\?.*)?$/, (route) =>
      route.fulfill({
        status: 200,
        body,
        headers: { 'content-type': 'model/gltf-binary' },
      })
    );
  }
  if (BRANCH === 'corrupt')
    await context.route(/-lean\.glb(\?.*)?$/, (route) =>
      route.fulfill({
        status: 200,
        body: Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]),
        headers: { 'content-type': 'model/gltf-binary' },
      })
    );
  if (BRANCH === 'missing')
    await context.route(/-lean\.glb(\?.*)?$/, (route) =>
      route.fulfill({ status: 404, body: 'absent' })
    );
  const page = await context.newPage();
  if (spec.satellite)
    await page.route('**/satellites/elements.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: readFileSync(FIXTURE, 'utf8'),
      })
    );
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  const requests = [];
  page.on('request', (r) => {
    if (/\/models\/craft\/[^/]+\.glb(\?|$)/.test(r.url()))
      requests.push({ file: r.url().split('/').pop(), at: Date.now() });
  });
  page.on('response', (r) => {
    const q = requests.find((x) => r.url().endsWith(x.file) && !x.status);
    if (q) q.status = r.status();
  });
  if (KBPS > 0 && ENGINE === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: (KBPS * 1024) / 8,
      uploadThroughput: (KBPS * 1024) / 8,
    });
  }
  const waitLoader = async () => {
    await page.waitForFunction(
      () => {
        const l = document.getElementById('loader');
        return !l || getComputedStyle(l).display === 'none';
      },
      null,
      { timeout: 180000 }
    );
  };
  const openSatellite = async () => {
    await page.goto(
      `${ORIGIN}/?mode=explo&body=earth&date=2026-11-02T19:00:00Z&debug-satellites&debug-perf`,
      { waitUntil: 'domcontentloaded', timeout: 180000 }
    );
    await waitLoader();
    await page.locator('#settings-trigger').dispatchEvent('click');
    await page.locator('#settings-tab-scene').click();
    await page.locator('#satellites-toggle').check({ timeout: 40000 });
  };
  try {
    if (SCENARIOS.includes('cycles')) {
      // Ressources : un registre du pilote (`?debug-perf`) avant, puis après CHAQUE ouverture/fermeture de l'inspection ; avec
      // `--abort-ms N` la fermeture a lieu N ms après le clic, pendant le chargement ou le décodage.
      const ledger = () =>
        page.evaluate(() => {
          const snap = window.perfProbe?.snapshot?.();
          const d = snap?.driver;
          return d
            ? {
                driverMiB: Number((d.total / 1048576).toFixed(1)),
                textures: d.textures?.live ?? null,
                geometries: snap.geometries?.count ?? null,
              }
            : null;
        });
      await page.goto(
        `${ORIGIN}/?body=${spec.probe ?? 'earth'}&mode=explo&debug-perf`,
        {
          waitUntil: 'domcontentloaded',
          timeout: 180000,
        }
      );
      await waitLoader();
      await sleep(4000);
      row.ledger = { before: await ledger(), cycles: [] };
      for (let c = 0; c < CYCLES; c += 1) {
        await page.locator('#craft-inspect').dispatchEvent('click');
        if (ABORT_MS > 0) await sleep(ABORT_MS);
        else
          await page.waitForFunction(
            () =>
              document
                .querySelector('#craft-view')
                ?.getAttribute('data-craft-state') === 'ready',
            null,
            { timeout: 180000 }
          );
        await page.keyboard.press('Escape');
        await sleep(2500);
        row.ledger.cycles.push(await ledger());
      }
      row.ledger.requests = requests.map((r) => `${r.file} ${r.status ?? '?'}`);
    }
    if (SCENARIOS.includes('inspector')) {
      const before = requests.length;
      if (spec.satellite) {
        await openSatellite();
        const t0 = Date.now();
        await page
          .locator(
            spec.button === 'hubble'
              ? '#satellites-craft-hubble'
              : '#satellites-craft-aqua'
          )
          .click({ timeout: 60000 });
        await page.waitForFunction(
          () =>
            document
              .querySelector('#craft-view')
              ?.getAttribute('data-craft-state') === 'ready',
          null,
          { timeout: 180000 }
        );
        row.inspector = { readyMs: Date.now() - t0 };
      } else {
        await page.goto(`${ORIGIN}/?body=${spec.probe}&mode=explo&debug-perf`, {
          waitUntil: 'domcontentloaded',
          timeout: 180000,
        });
        await waitLoader();
        const t0 = Date.now();
        await page.locator('#craft-inspect').click({ timeout: 60000 });
        await page.waitForFunction(
          () =>
            document
              .querySelector('#craft-view')
              ?.getAttribute('data-craft-state') === 'ready',
          null,
          { timeout: 180000 }
        );
        row.inspector = { readyMs: Date.now() - t0 };
      }
      await sleep(1200);
      await page.screenshot({ path: resolve(OUT, `${id}-inspector-home.png`) });
      const surface = page.locator('#craft-surface');
      await surface.focus();
      for (let i = 0; i < 40; i += 1) await surface.press('+');
      await sleep(800);
      await page.screenshot({
        path: resolve(OUT, `${id}-inspector-close.png`),
      });
      row.inspector.requests = requests
        .slice(before)
        .map((r) => `${r.file} ${r.status ?? '?'}`);
      await page.keyboard.press('Escape');
      await sleep(600);
    }
    if (SCENARIOS.includes('scene')) {
      const before = requests.length;
      if (spec.satellite) {
        await openSatellite();
        await page.locator('#satellite-search').fill(spec.satellite);
        await page.locator('#satellite-search').press('Enter');
        await page
          .locator('#satellite-card')
          .waitFor({ state: 'visible', timeout: 30000 });
      } else {
        await page.goto(
          `${ORIGIN}/?debug-perf&mode=explo&body=${spec.probe}&date=${spec.date}`,
          { waitUntil: 'domcontentloaded', timeout: 180000 }
        );
        await waitLoader();
        await sleep(3000);
      }
      const approach = page.locator(
        spec.satellite ? '#satellite-card-approach' : '#craft-approach'
      );
      await approach.waitFor({ state: 'visible', timeout: 60000 });
      const t0 = Date.now();
      await approach.dispatchEvent('click');
      let shown = null;
      for (let i = 0; i < 1800 && shown === null; i += 1) {
        const state = await page.evaluate(
          () =>
            document.getElementById('craft-presence-chip')?.dataset.state ??
            null
        );
        if (state === 'shown') shown = Date.now() - t0;
        else await sleep(100);
      }
      await sleep(2500);
      await page.screenshot({ path: resolve(OUT, `${id}-scene.png`) });
      row.scene = {
        shownMs: shown,
        requests: requests
          .slice(before)
          .map((r) => `${r.file} ${r.status ?? '?'}`),
      };
    }
  } catch (e) {
    row.error = String(e).slice(0, 240);
  }
  row.errors = errors;
  row.allRequests = requests.map((r) => `${r.file} ${r.status ?? '?'}`);
  report.push(row);
  console.log(
    JSON.stringify({
      id,
      branch: BRANCH,
      inspector: row.inspector,
      scene: row.scene,
      ledger: row.ledger,
      error: row.error ?? null,
      errors: errors.length,
    })
  );
  await context.close();
}
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
