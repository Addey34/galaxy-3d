/* global console, process, document, localStorage, window, URL, setTimeout */
/**
 * PLONGÉE SUR UNE FORMATION DES MONDES GLACÉS (GAL-ICY-WORLDS-001, 2026-12-01) : Encelade, Pluton, Charon.
 *
 * Vise un lieu du gazetteer par la recherche, comme un visiteur, descend à la molette et relève à chaque cran :
 * l'altitude de la caméra, la hauteur au-dessus du sol MESURÉ (sonde `?debug-surface`), le niveau de relief
 * servi, la ligne de traçabilité du relief (dont la couverture : mesuré, bord, sans mesure) et une capture.
 *
 * Les tuiles de hauteurs de ces trois corps ne sont servies par le service de données qu'APRÈS publication :
 * `--local-tiles` les lit dans `.cache/galaxy-data` (la sortie du cuiseur) en interceptant les requêtes vers
 * `galaxy-data.adrianguichard.dev/assets/height-tiles/`, sans rien changer au dépôt. `--no-relief` répond 404 à
 * ces requêtes : l'AVANT, sphère nue, pour la comparaison.
 *
 * Usage :
 *   node scripts/measure-icy-dive.mjs --origin http://localhost:5273 --body pluto --place "Sputnik Planitia" \
 *     --local-tiles --out reports/icy/sputnik --steps 24
 *
 * Options : `--steps --wheel --settle --min-alt --viewport --device --software --cpu --slow-net --perf --date --query`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const BODY = flag('--body', 'pluto');
const PLACE = flag('--place', 'Sputnik Planitia');
const STEPS = Number(flag('--steps', '24'));
const WHEEL = Number(flag('--wheel', '-900'));
const SETTLE = Number(flag('--settle', '2500'));
const VIEWPORT = flag('--viewport', '1280x800');
const DEVICE = flag('--device', null);
const DATE = flag('--date', '2026-11-20T16:30:00Z');
const QUERY = flag('--query', '');
const OUT = resolve(flag('--out', 'reports/icy/run'));
const SOFTWARE = args.includes('--software');
const CPU = Number(flag('--cpu', '1'));
const SLOW_NET = args.includes('--slow-net');
const PERF = args.includes('--perf');
const LOCAL_TILES = args.includes('--local-tiles');
const NO_RELIEF = args.includes('--no-relief');
const MIN_ALT = Number(flag('--min-alt', '0'));
const TILE_HOST = 'galaxy-data.adrianguichard.dev';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: [
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-renderer-backgrounding',
    ...(SOFTWARE
      ? []
      : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']),
  ],
});
const [vw, vh] = VIEWPORT.split('x').map(Number);
const context = await browser.newContext({
  ...(DEVICE ? devices[DEVICE] : { viewport: { width: vw, height: vh } }),
});
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', 'en');
});
const page = await context.newPage();
const tileLog = { served: 0, bytes: 0, refused: 0, missing: [] };
if (LOCAL_TILES || NO_RELIEF) {
  // Les hauteurs ET l'imagerie cuite par nous (la mosaïque d'Encelade de 2024 n'est pas encore sur le service).
  await context.route(
    `https://${TILE_HOST}/assets/{height-tiles,imagery}/**`,
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const isHeights = path.startsWith('/assets/height-tiles/');
      if (NO_RELIEF && isHeights) {
        tileLog.refused += 1;
        return route.fulfill({ status: 404, body: 'absent' });
      }
      const file = resolve('.cache/galaxy-data', `.${path}`);
      if (!LOCAL_TILES || !existsSync(file)) {
        if (!isHeights) return route.continue();
        tileLog.missing.push(path);
        return route.fulfill({ status: 404, body: 'absent' });
      }
      const body = readFileSync(file);
      await slowDown(body.length);
      if (isHeights) {
        tileLog.served += 1;
        tileLog.bytes += body.length;
      }
      return route.fulfill({
        status: 200,
        body,
        headers: {
          'content-type': isHeights ? 'application/octet-stream' : 'image/jpeg',
          'access-control-allow-origin': '*',
        },
      });
    }
  );
}
if (CPU > 1) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
}
// `--slow-net` : latence de 300 ms et 1,5 Mb/s sur les tuiles de relief ET d'imagerie servies ci-dessus. L'émulation
// réseau du protocole de débogage (`Network.emulateNetworkConditions`) fait planter l'onglet quand les réponses sont
// données par `route.fulfill` (« Target crashed », mesuré le 2026-12-01 sur Charon, avec ou sans relief) : le retard
// est donc mis dans le gestionnaire, le même avant et après.
const SLOW_NET_BYTES_PER_MS = (1.5 * 1024 * 1024) / 8 / 1000;
const slowDown = (bytes) =>
  SLOW_NET
    ? new Promise((done) =>
        setTimeout(done, 300 + bytes / SLOW_NET_BYTES_PER_MS)
      )
    : Promise.resolve();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => {
  if (m.type() === 'error' || /hauteurs|relief/i.test(m.text()))
    errors.push(`${m.type()}: ${m.text().slice(0, 200)}`);
});

await page.goto(
  `${ORIGIN}/?debug-surface${PERF ? '&debug-perf' : ''}${QUERY}&mode=explo&body=${BODY}&date=${DATE}`,
  { timeout: 180_000 }
);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForFunction(
  () => document.querySelector('canvas')?.dataset['texturesLoading'] === '0',
  null,
  { timeout: 120_000 }
);
await page.locator('#body-search-trigger').click();
await page.locator('#palette-input').fill(PLACE);
await page.locator('#palette-hit-0').waitFor({ timeout: 15_000 });
const hit = await page.locator('#palette-hit-0').innerText();
await page.locator('#palette-hit-0').click();
await page.waitForTimeout(8000);

const probe = () =>
  page.evaluate(() => {
    const text = (id) =>
      (document.getElementById(id)?.innerText ?? '')
        .split(/\s+/)
        .join(' ')
        .trim();
    const t = text('surface-probe');
    const badge = document.getElementById('surface-imagery');
    return {
      altKm: Number(/altitude ([-0-9.]+) km/.exec(t)?.[1] ?? NaN),
      clearanceKm: Number(
        /→ ([-0-9.]+) km au-dessus du sol/.exec(t)?.[1] ?? NaN
      ),
      fps: Number(/fps ([0-9.]+)/.exec(t)?.[1] ?? NaN),
      reliefLevel: badge?.dataset['relief'] ?? null,
      reliefM: badge?.dataset['reliefM'] ?? null,
      coverage: badge?.dataset['coverage'] ?? null,
      level: badge?.dataset['level'] ?? null,
      reliefText: badge?.querySelector('.si-relief')?.textContent ?? null,
      credit: badge?.querySelector('.si-credit')?.textContent ?? null,
    };
  });
const settle = () =>
  page
    .waitForFunction(
      () =>
        document.querySelector('canvas')?.dataset['sceneMoving'] !== '1' &&
        document.querySelector('canvas')?.dataset['texturesLoading'] === '0' &&
        (document.querySelector('canvas')?.dataset['surfaceBusy'] ?? '0') ===
          '0',
      null,
      { timeout: 30_000 }
    )
    .catch(() => {});
const perfSample = async () => {
  if (!PERF) return null;
  await page.evaluate(() => window.perfProbe?.reset());
  await page.waitForTimeout(2000);
  return page.evaluate(() => {
    const s = window.perfProbe?.snapshot();
    return s
      ? {
          p50Ms: s.frames.p50Ms,
          p95Ms: s.frames.p95Ms,
          geometryMiB: Math.round((s.geometries.bytes / 1048576) * 10) / 10,
          textureMiB: Math.round((s.textures.bytes / 1048576) * 10) / 10,
          triangles: s.triangles,
        }
      : null;
  });
};

const box = await page.locator('canvas').first().boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
const frames = [];
const capture = async (tag) => {
  const p = await probe();
  const name = `${tag}_${Number.isFinite(p.altKm) ? p.altKm.toFixed(2) : 'na'}km.png`;
  await page.screenshot({ path: resolve(OUT, name) });
  frames.push({ tag, file: name, ...p, perf: await perfSample() });
  console.log(
    `${tag}: alt ${p.altKm} km, sol ${p.clearanceKm} km, relief ${p.reliefLevel} (${p.reliefM} m), couverture ${p.coverage}`
  );
};
await settle();
await capture('s00');
for (let i = 1; i <= STEPS; i += 1) {
  const before = await probe();
  if (Number.isFinite(before.altKm) && before.altKm <= MIN_ALT + 0.001) break;
  await page.mouse.wheel(0, WHEEL);
  await page.waitForTimeout(SETTLE);
  await settle();
  await capture(`s${String(i).padStart(2, '0')}`);
}
writeFileSync(
  resolve(OUT, 'report.json'),
  JSON.stringify(
    { origin: ORIGIN, body: BODY, place: PLACE, hit, tileLog, errors, frames },
    null,
    2
  )
);
console.log(
  `${frames.length} cadres, ${tileLog.served} tuiles de relief servies (${(tileLog.bytes / 1e6).toFixed(1)} Mo), ` +
    `${tileLog.refused} refusées, ${tileLog.missing.length} absentes, ${errors.length} erreurs`
);
await browser.close();
