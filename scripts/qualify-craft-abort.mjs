/* global console, process, localStorage, window, performance, setTimeout */
/**
 * L'ANNULATION PENDANT LE DÉCODAGE DRACO, DANS UN VRAI NAVIGATEUR AVEC LE three INSTALLÉ (GAL-SPACECRAFT-EXPLORATION-001).
 *
 * Risque examiné : `DRACOLoader.dispose()` termine les workers sans régler les promesses des tâches en cours ;
 * `parseAsync` resterait alors suspendu et la place prise dans `core/loadGate` ne serait jamais rendue. Deux
 * annulations pendant un décodage saturaient les deux places, et plus aucun modèle ne se chargeait.
 *
 * Méthode : `Worker.postMessage` est enveloppé pour détecter l'ENVOI d'un décodage (`type: 'decode'`) ; le
 * chargement est annulé à cet instant précis, deux fois, puis un troisième modèle est demandé et doit se charger.
 * Sortie : places occupées après chaque annulation, file, résultat du troisième chargement, rejets non traités.
 *
 *   node scripts/qualify-craft-abort.mjs --origin http://localhost:5273 [--json reports/craft-journey/abort.json]
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const JSON_OUT = flag('--json', null);
const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  viewport: { width: 1000, height: 700 },
});
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  window.__decodeHook = null;
  window.__workers = { created: 0, terminated: 0 };
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(...a) {
      super(...a);
      window.__workers.created += 1;
    }
    postMessage(message, ...rest) {
      if (message && message.type === 'decode' && window.__decodeHook) {
        const hook = window.__decodeHook;
        window.__decodeHook = null;
        setTimeout(hook, 0);
      }
      return super.postMessage(message, ...rest);
    }
    terminate() {
      window.__workers.terminated += 1;
      return super.terminate();
    }
  };
});
const page = await context.newPage();
const rejections = [];
page.on('pageerror', (e) => rejections.push(String(e.message)));
page.on('console', (m) => {
  if (
    m.type() === 'error' &&
    !/cloudflareinsights|Failed to load resource/i.test(m.text())
  )
    rejections.push(m.text());
});
await page.goto(`${ORIGIN}/?mode=explo&body=jupiter`, { timeout: 180_000 });
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForTimeout(2000);

const result = await page.evaluate(async () => {
  const loader = await import('/src/components/craft/craftLoader.ts');
  const gate = await import('/src/core/loadGate.ts');
  const unhandled = [];
  window.addEventListener('unhandledrejection', (e) =>
    unhandled.push(String(e.reason?.message ?? e.reason))
  );
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const state = () => ({
    active: gate.activeLoadCount(),
    queued: gate.queuedLoadCount(),
    workers: { ...window.__workers },
  });
  const steps = [];
  for (const [i, file] of ['juno-b', 'jwst-b'].entries()) {
    const load = loader.loadCraftModel(`/assets/models/craft/${file}.glb`);
    let outcome = 'pending';
    load.promise.then(
      () => (outcome = 'resolved'),
      (e) => (outcome = e?.name ?? 'error')
    );
    // Annule à l'envoi du décodage Draco.
    await new Promise((resolve) => {
      window.__decodeHook = () => {
        load.abort();
        resolve();
      };
      setTimeout(resolve, 20_000);
    });
    await sleep(3000);
    steps.push({ cancel: i + 1, file, outcome, ...state() });
  }
  // Troisième : doit se charger.
  const t0 = performance.now();
  const third = loader.loadCraftModel('/assets/models/craft/voyager-a.glb');
  let thirdOutcome = 'timeout';
  try {
    await Promise.race([
      third.promise.then((o) => {
        thirdOutcome = 'resolved';
        loader.disposeCraftObject(o);
      }),
      sleep(30_000),
    ]);
  } catch (e) {
    thirdOutcome = e?.name ?? 'error';
  }
  const thirdMs = Math.round(performance.now() - t0);
  if (thirdOutcome === 'timeout') third.abort();
  await sleep(1500);
  return {
    steps,
    third: { outcome: thirdOutcome, ms: thirdMs },
    final: state(),
    unhandled,
  };
});
result.pageErrors = rejections;
console.log(JSON.stringify(result, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(result, null, 2));
}
await browser.close();
