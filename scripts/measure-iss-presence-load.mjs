/* global console, process, document, localStorage, performance, requestAnimationFrame */
/**
 * LE COÛT D'IMAGE ET LA LATENCE D'ACTION AUTOUR DE L'ISS, EN RENDU LOGICIEL SOUS FREIN CPU (GAL-CI-CRAFT-STABILITY-001).
 *
 * Le run `47178225311` (EPYC 7763, rendu logiciel) a vu les deux scénarios ISS de `e2e/craftPresence.spec.ts` échouer : chaque
 * action Playwright y durait plusieurs secondes DÈS LE DÉPART, avant tout modèle. Question : le modèle ajoute-t-il un coût
 * d'image permanent, ou la scène était-elle déjà lente ? Ce banc mesure, aux mêmes conditions et dans l'ordre :
 *   P0 la Terre au démarrage (sans satellites),
 *   P1 la couche des satellites allumée, ISS suivie, fiche ouverte (SANS modèle),
 *   P2 le modèle de l'ISS posé (présence « shown »),
 *   P3 après avoir arrêté le suivi (le modèle est retiré).
 * Pour chaque phase : durée d'image (p50, p95, max, nombre d'images) sur une fenêtre de 6 s, et le temps d'un clic Playwright
 * d'un survol de deux boutons (mêmes contrôles qu'un clic, sans changement d'état) comme mesure de latence d'action.
 *
 *   node scripts/measure-iss-presence-load.mjs --origin http://localhost:5273 --software --cpu 4 --runs 2 --json reports/perf/iss-load.json
 *
 * Ce n'est PAS un EPYC 7763 : c'est un plancher de comparaison avant/pendant sur la même machine.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const CPU = Number(flag('--cpu', '1'));
const RUNS = Number(flag('--runs', '1'));
const SOFTWARE = args.includes('--software');
const [VW, VH] = flag('--viewport', '1280x720').split('x').map(Number);
const JSON_OUT = flag('--json', null);
const FIXTURE = readFileSync('e2e/satellites.fixture.json', 'utf8');
const DATE = '2026-11-02T19:00:00Z';

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});

async function frames(page, ms = 6000) {
  return page.evaluate(
    (window_ms) =>
      new Promise((resolve) => {
        const gaps = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now) => {
          gaps.push(now - last);
          last = now;
          if (now - t0 < window_ms) requestAnimationFrame(tick);
          else {
            const s = [...gaps].sort((a, b) => a - b);
            const q = (p) =>
              s[Math.min(s.length - 1, Math.floor(p * s.length))];
            resolve({
              n: s.length,
              p50: Math.round(q(0.5)),
              p95: Math.round(q(0.95)),
              max: Math.round(s[s.length - 1]),
            });
          }
        };
        requestAnimationFrame(tick);
      }),
    ms
  );
}
async function actionLatency(page) {
  // Survol (mêmes contrôles de visibilité et de stabilité qu'un clic, aucun changement d'état : un clic sur le panneau
  // d'information fermerait la fiche du satellite, une seule surface contextuelle à la fois).
  const t0 = Date.now();
  await page.locator('#settings-trigger').hover({ timeout: 60_000 });
  await page.locator('#info-trigger').hover({ timeout: 60_000 });
  return Date.now() - t0;
}

const results = [];
for (let run = 0; run < RUNS; run += 1) {
  const context = await browser.newContext({
    viewport: { width: VW, height: VH },
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
  const page = await context.newPage();
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE,
    })
  );
  const cdp = await context.newCDPSession(page);
  const row = { run, software: SOFTWARE, cpu: CPU, viewport: `${VW}x${VH}` };
  await page.goto(
    `${ORIGIN}/?mode=explo&body=earth&date=${DATE}&debug-satellites&debug-perf`,
    { timeout: 180_000 }
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await page.waitForTimeout(8000); // le démarrage de la Terre finit de se peindre
  row.P0 = { ...(await frames(page)), actionMs: await actionLatency(page) };

  await page.locator('#settings-trigger').dispatchEvent('click');
  await page.locator('#settings-tab-scene').click({ timeout: 90_000 });
  await page.locator('#satellites-toggle').check({ timeout: 90_000 });
  await page.waitForFunction(
    () =>
      Number(document.getElementById('satellite-overlay')?.dataset.markers) > 0,
    null,
    { timeout: 90_000 }
  );
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await page
    .locator('#satellite-card-approach')
    .waitFor({ state: 'visible', timeout: 90_000 });
  await page.waitForTimeout(6000);
  row.P1 = { ...(await frames(page)), actionMs: await actionLatency(page) };

  const t0 = Date.now();
  await page.locator('#satellite-card-approach').click({ timeout: 90_000 });
  await page.waitForFunction(
    () =>
      document.getElementById('craft-presence-chip')?.dataset.state === 'shown',
    null,
    { timeout: 180_000, polling: 250 }
  );
  row.approachToShownMs = Date.now() - t0;
  await page.waitForTimeout(4000);
  row.P2 = { ...(await frames(page)), actionMs: await actionLatency(page) };

  const t1 = Date.now();
  await page.locator('#satellite-card-follow').click({ timeout: 120_000 });
  row.stopFollowClickMs = Date.now() - t1;
  await page
    .locator('#craft-presence-chip')
    .waitFor({ state: 'hidden', timeout: 120_000 });
  await page.waitForTimeout(4000);
  row.P3 = { ...(await frames(page)), actionMs: await actionLatency(page) };
  results.push(row);
  console.error(
    `run ${run}: P0 p50 ${row.P0.p50} act ${row.P0.actionMs} | P1 p50 ${row.P1.p50} act ${row.P1.actionMs} | P2 p50 ${row.P2.p50} act ${row.P2.actionMs} | P3 p50 ${row.P3.p50} act ${row.P3.actionMs} | approach->shown ${row.approachToShownMs} stopFollow ${row.stopFollowClickMs}`
  );
  await context.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(results, null, 2));
}
