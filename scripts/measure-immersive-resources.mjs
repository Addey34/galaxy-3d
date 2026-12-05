/* global window, localStorage, IWER, console, process */
/**
 * Ressources et fluidité des parcours immersifs (GAL-IMMERSIVE-EXPLORATION-003), en WebXR ÉMULÉ. Hors `verify`.
 *
 *   IWER_DIR=<dossier où `npm i iwer`> node scripts/measure-immersive-resources.mjs [--origin URL] [--cycles 3] [--software] [--json]
 *
 * Trois grandeurs, JAMAIS confondues :
 *  - tas JavaScript : `Runtime.getHeapUsage` du protocole DevTools, après un ramasse-miettes forcé ;
 *  - mémoire ESTIMÉE : octets des textures/géométries que la scène atteint (`window.perfProbe`, `?debug-perf`) ;
 *  - octets DEMANDÉS à WebGL : le registre du pilote (`driver.total`). Ce n'est PAS la VRAM : aucune VRAM
 *    réellement mesurée n'est disponible dans Chromium sans l'outil du fabricant du GPU.
 * Le rythme d'image est celui de l'émulateur (un poste, pas un casque) : un plancher de régression.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const origin = opt('--origin', 'http://localhost:5273');
const cycles = Number(opt('--cycles', '3'));
const iwerDir = process.env.IWER_DIR;
if (!iwerDir) {
  console.error('IWER_DIR manquant.');
  process.exit(2);
}
const iwerSrc = fs.readFileSync(
  path.join(iwerDir, 'node_modules/iwer/build/iwer.min.js'),
  'utf8'
);
const browser = await chromium.launch({
  args: flag('--software')
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
await ctx.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
});
await ctx.addInitScript(iwerSrc);
await ctx.addInitScript(() => {
  const d = new IWER.XRDevice(IWER.metaQuest3);
  d.installRuntime({ forceInstall: true });
  window.__xrdev = d;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('crash', () => console.log('PAGE CRASH', new Date().toISOString()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('HeapProfiler.enable');

const waitFor = async (fn, arg, timeout = 30_000) => {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 150 });
    return true;
  } catch {
    return false;
  }
};
const aim = (hand, target) =>
  page.evaluate(
    ([h, t]) => {
      const c = window.__xrdev.controllers[h];
      const p = [0, 1.5, 0];
      const v = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      const n = Math.hypot(...v);
      const u = v.map((x) => x / n);
      const dot = -u[2];
      let q;
      if (dot < -0.999999) q = [0, 1, 0, 0];
      else {
        q = [u[1] * 1 - 0, -u[0], 0, 1 + dot];
        // (0,0,-1) x u = (0*u2 - (-1)*u1, (-1)*u0 - 0*u2, 0) = (u1, -u0, 0)
        const m = Math.hypot(...q);
        q = q.map((x) => x / m);
      }
      c.position.set(p[0], p[1], p[2]);
      c.quaternion.set(q[0], q[1], q[2], q[3]);
    },
    [hand, target]
  );
const press = async (hand, button) => {
  await page.evaluate(
    ([h, b]) => window.__xrdev.controllers[h].updateButtonValue(b, 1),
    [hand, button]
  );
  await page.waitForTimeout(120);
  await page.evaluate(
    ([h, b]) => window.__xrdev.controllers[h].updateButtonValue(b, 0),
    [hand, button]
  );
};
async function sample(label) {
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const p = await page.evaluate(() => {
    const s = window.perfProbe.snapshot();
    return {
      textures: s.textures.count,
      textureMB: s.textures.bytes / 1e6,
      geometries: s.geometries.count,
      driverMB: s.driver ? s.driver.total / 1e6 : null,
    };
  });
  return { label, heapMB: +(heap / 1e6).toFixed(1), ...p };
}
const frameWindow = async (ms) => {
  await page.evaluate(() => window.perfProbe.reset());
  await page.waitForTimeout(ms);
  return page.evaluate(() => window.perfProbe.snapshot().frames);
};

await page.goto(`${origin}/?debug-xr&debug-perf&mode=explo`);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 90_000 });
await page.waitForTimeout(4000);
const rows = [await sample('départ (bureau)')];
const desktopFrames = await frameWindow(3000);
const transitions = [];
for (let i = 1; i <= cycles; i++) {
  if (!flag('--json')) console.log(`cycle ${i}`);
  const t0 = Date.now();
  await page.locator('#webxr-btn').click();
  await waitFor(() => window.__xr?.snapshot().presenting === true);
  transitions.push({ cycle: i, enterMs: Date.now() - t0 });
  await page.waitForTimeout(600);
  await press('left', 'squeeze');
  await waitFor(() => window.__xr.snapshot().menuVisible === true);
  const target = i % 2 ? 'mars' : 'jupiter';
  // Le menu est en coordonnées MONDE ; la manette émulée vit dans l'espace de référence : on retire le décalage du joueur.
  const world = await page.evaluate((n) => window.__xr.menuRow(n), target);
  const off = await page.evaluate(() => window.__xr.snapshot().offset);
  await aim(
    'right',
    world.map((v, k) => v - off[k])
  );
  await page.waitForTimeout(250);
  const t1 = Date.now();
  await press('right', 'trigger');
  await waitFor(() => window.__xr.snapshot().history >= 1);
  await waitFor(() => window.__xr.snapshot().fading === false);
  transitions.push({ cycle: i, jumpMs: Date.now() - t1, target });
  const inXr = await frameWindow(3000);
  await press('right', 'squeeze'); // retour
  await waitFor(() => window.__xr.snapshot().history === 0);
  await waitFor(() => window.__xr.snapshot().fading === false);
  const t2 = Date.now();
  await page.evaluate(() => window.__xrdev.activeSession?.end());
  await waitFor(() => window.__xr.snapshot().presenting === false);
  transitions.push({
    cycle: i,
    exitMs: Date.now() - t2,
    inXrFrameP50: inXr.p50Ms,
    inXrFrameP95: inXr.p95Ms,
  });
  await page.waitForTimeout(1500);
  rows.push(await sample(`après le cycle ${i}`));
}
const out = { origin, cycles, desktopFrames, transitions, rows, errors };
if (flag('--json')) console.log(JSON.stringify(out, null, 2));
else {
  console.log(
    'desktop image p50/p95',
    desktopFrames.p50Ms,
    desktopFrames.p95Ms
  );
  for (const t of transitions) console.log(JSON.stringify(t));
  console.table(rows);
  console.log('erreurs de page:', errors.length ? errors : 'aucune');
}
await browser.close();
