#!/usr/bin/env node
/* global console, process, document, localStorage, requestAnimationFrame, performance */
/**
 * LE COÛT D'UNE ACTION QUAND LE RENDU LOGICIEL SATURE LE FIL PRINCIPAL (GAL-DEVICE-QUALIFICATION-001-FIX).
 *
 * `e2e/dialogSurfacesAria.spec.ts` a dépassé ses 120 s sur un EPYC 7763 du runner (run 48165698231, shard 9) :
 * la trace montre chaque action à 2 à 8 s. Ce banc isole la CAUSE au lieu de rejouer le test, dont la durée
 * totale ne se compare pas sur un poste partagé (la même variante est allée de 19 s à 1,4 min d'un passage à
 * l'autre, d'autres processus tenant la machine). Il charge la MÊME scène que le test (Terre, Explo, couche des
 * satellites) à plusieurs valeurs de `?render-scale=` ou de fenêtre, dans l'ordre ALTERNÉ, et mesure dans la page :
 *
 *   - le coût d'une image (`requestAnimationFrame`, médiane et 95e centile) ;
 *   - la latence d'un aller-retour au fil principal (`page.evaluate`), qui ne passe PAS par une image donc ne voit rien ;
 *   - le coût de VRAIES actions de Playwright (clic des réglages et de ses onglets : attente d'actionnabilité
 *     comprise), ce que paie chaque étape du test.
 *
 * Rendu LOGICIEL imposé (SwiftShader), comme sur le runner : un vrai GPU ne montre rien de ce coût. La contrainte
 * de CPU se pose depuis l'extérieur (affinité du processus), jamais par le frein de DevTools, qui ne ralentit pas
 * SwiftShader (CLAUDE.md, GAL-CI-CRAFT-STABILITY-001).
 *
 *   node scripts/measure-dialog-surfaces-cost.mjs [--origin http://localhost:5273] [--runs 5]
 *        [--variants "off@1280x720,0.5@1280x720,off@800x450"] [--json fichier]
 *
 * Une variante s'écrit `<render-scale>@<largeur>x<hauteur>`. Le serveur doit déjà tourner (build servi ou
 * développement) ; le service worker est bloqué, comme dans le test.
 */
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
function opt(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
}

const ORIGIN = opt('origin', 'http://localhost:5273');
const RUNS = Number(opt('runs', '5'));
const VARIANTS = opt('variants', 'off@1280x720,0.5@1280x720').split(',');
const JSON_OUT = opt('json', null);
const INSIDE = '2026-11-02T19:00:00Z';
const EVALS = 20;
const FRAME_WINDOW_MS = 3000;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
function p95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)
  ];
}

async function sample(browser, variant) {
  const [scale, size] = variant.split('@');
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({
    viewport: { width, height },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  // Rien d'externe : ce banc mesure le rendu, pas le réseau (comme `blockExternalNetwork` du test).
  await page.route(
    (url) => !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => route.abort()
  );
  const query = `mode=explo&body=earth&date=${INSIDE}&debug-satellites&render-scale=${scale}`;
  await page.goto(`${ORIGIN}/?${query}`);
  await page.waitForSelector('#loader', { state: 'hidden', timeout: 90_000 });
  // Laisse passer le décodage des textures du départ : on mesure le régime établi.
  await page.waitForTimeout(4000);
  const frames = await page.evaluate(
    (windowMs) =>
      new Promise((resolve) => {
        const out = [];
        let last = performance.now();
        const stop = last + windowMs;
        const tick = () => {
          const now = performance.now();
          out.push(now - last);
          last = now;
          if (now < stop) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
    FRAME_WINDOW_MS
  );
  const trips = [];
  for (let i = 0; i < EVALS; i += 1) {
    const t = performance.now();
    await page.evaluate(() => 1);
    trips.push(performance.now() - t);
  }
  // De VRAIES actions de Playwright (attente d'actionnabilité comprise) : ce que paie chaque étape du test.
  const actions = [];
  async function timed(run) {
    const t = performance.now();
    await run();
    actions.push(performance.now() - t);
  }
  for (let i = 0; i < 3; i += 1) {
    await timed(() => page.locator('#settings-trigger').click());
    await timed(() => page.locator('#settings-tab-scene').click());
    await timed(() => page.locator('#settings-tab-image').click());
    await timed(() => page.locator('#settings-tab-scene').click());
    await timed(() => page.locator('#settings-trigger').click());
  }
  const buffer = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    return c ? `${c.width}x${c.height}` : 'n/a';
  });
  await context.close();
  return {
    variant,
    buffer,
    frameMedianMs: Math.round(median(frames)),
    frameP95Ms: Math.round(p95(frames)),
    tripMedianMs: Math.round(median(trips)),
    tripP95Ms: Math.round(p95(trips)),
    actionMedianMs: Math.round(median(actions)),
    actionP95Ms: Math.round(p95(actions)),
  };
}

const browser = await chromium.launch({
  args: [
    '--use-angle=swiftshader',
    '--use-gl=angle',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
console.log(
  `machine : ${os.cpus()[0]?.model.trim()} x${os.cpus().length} (cœurs visibles ; l'affinité du processus peut en cacher), rendu logiciel SwiftShader, ${RUNS} passages alternés`
);
const results = [];
for (let run = 1; run <= RUNS; run += 1) {
  for (const variant of VARIANTS) {
    const r = await sample(browser, variant);
    results.push({ run, ...r });
    console.log(
      `passage ${run} ${variant.padEnd(16)} tampon ${r.buffer.padEnd(9)} image ${String(r.frameMedianMs).padStart(4)} ms (p95 ${String(r.frameP95Ms).padStart(4)})  aller-retour ${String(r.tripMedianMs).padStart(4)} ms  action ${String(r.actionMedianMs).padStart(5)} ms (p95 ${String(r.actionP95Ms).padStart(5)})`
    );
  }
}
await browser.close();

console.log('\nmédianes sur les passages :');
for (const variant of VARIANTS) {
  const rows = results.filter((r) => r.variant === variant);
  console.log(
    `  ${variant.padEnd(16)} image ${median(rows.map((r) => r.frameMedianMs))} ms, aller-retour ${median(rows.map((r) => r.tripMedianMs))} ms, action Playwright ${median(rows.map((r) => r.actionMedianMs))} ms (p95 ${median(rows.map((r) => r.actionP95Ms))} ms)`
  );
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(results, null, 2));
