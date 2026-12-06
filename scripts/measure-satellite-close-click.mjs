/* global console, process, document, localStorage, performance, requestAnimationFrame, window */
/**
 * LA LATENCE DU CLIC « FERMER LA FICHE » PENDANT LE SUIVI DE L'ISS (GAL-ICE-GIANTS-001, durcissement CI).
 *
 * Le run `47591798628` (EPYC 7763, rendu logiciel) a vu `e2e/satelliteTracking.spec.ts` échouer deux fois sur
 * `await page.locator('#satellite-card .surface-close').click()` (15 s d'actionTimeout), vert au 3e essai. Ce banc rejoue le scénario
 * jusqu'à ce clic, en rendu logiciel sous frein CPU, et mesure : la durée d'image juste avant, la latence du clic brut, et celle du clic
 * précédé de `waitForInteractiveMainThread` (le mécanisme de `e2e/mainThread.ts`).
 *
 *   node scripts/measure-satellite-close-click.mjs --origin http://localhost:5273 --software --cpu 4 --viewport 1280x720 --runs 3
 */
import { readFileSync } from 'fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const ORIGIN = flag('--origin', 'http://localhost:5273');
const CPU = Number(flag('--cpu', '1'));
const RUNS = Number(flag('--runs', '1'));
const MODE = flag('--mode', 'raw');
const [VW, VH] = flag('--viewport', '1280x720').split('x').map(Number);
const FIXTURE = readFileSync('e2e/satellites.fixture.json', 'utf8');
const browser = await chromium.launch({
  args: args.includes('--software')
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const pct = (a, p) =>
  [...a].sort((x, y) => x - y)[
    Math.min(a.length - 1, Math.floor(a.length * p))
  ];
for (let r = 0; r < RUNS; r++) {
  const ctx = await browser.newContext({
    viewport: { width: VW, height: VH },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE,
    })
  );
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    window.__frames = [];
    let last = performance.now();
    const loop = () => {
      const t = performance.now();
      window.__frames.push(t - last);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const cdp = await ctx.newCDPSession(page);
  await page.goto(
    `${ORIGIN}/?mode=explo&body=earth&date=2026-11-02T19:00:00Z&debug-satellites`
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180000 });
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await page.waitForTimeout(8000);
  await page.waitForFunction(
    () => !document.querySelector('#satellites-toggle')?.disabled,
    null,
    { timeout: 60000 }
  );
  await page.locator('#settings-trigger').dispatchEvent('click');
  await page.locator('#settings-tab-scene').click();
  await page.locator('#satellites-toggle').check();
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector('#satellite-overlay')
          ?.getAttribute('data-markers')
      ) > 0,
    null,
    { timeout: 120000 }
  );
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await page.locator('#satellite-card').waitFor({ state: 'visible' });
  await page.locator('#satellite-card-follow').click();
  await page.waitForFunction(
    () =>
      document.querySelector('canvas')?.getAttribute('data-scene-moving') !==
      '1',
    null,
    { timeout: 120000 }
  );
  await page
    .locator('#date-readout, #time-readout')
    .first()
    .click()
    .catch(() => {});
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    window.__frames.length = 0;
  });
  await page.waitForTimeout(3000);
  const fr = await page.evaluate(() => window.__frames.slice());
  if (MODE === 'calm') {
    await page.waitForFunction(
      () => {
        const f = window.__frames.slice(-3);
        return f.length === 3 && f.every((x) => x < 1500);
      },
      null,
      { timeout: 60000, polling: 250 }
    );
  }
  const t0 = Date.now();
  let ok = true;
  try {
    await page
      .locator('#satellite-card .surface-close')
      .click({ timeout: 15000 });
  } catch {
    ok = false;
  }
  console.log(
    `run ${r + 1} mode=${MODE} cpu=${CPU} ${VW}x${VH} images p50=${pct(fr, 0.5).toFixed(0)} p95=${pct(fr, 0.95).toFixed(0)} max=${Math.max(...fr).toFixed(0)} n=${fr.length} clic=${Date.now() - t0} ms ${ok ? 'ok' : 'EXPIRÉ'}`
  );
  await ctx.close();
}
await browser.close();
