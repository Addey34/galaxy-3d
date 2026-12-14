/* global console, process, document, localStorage, window, setTimeout, Event */
/**
 * LE CHANGEMENT RAPIDE DE CIBLE ENTRE ENGINS, A/B/A/B (GAL-ENGINE-ADAPTIVE-001, AC2 et AC4).
 *
 * Avant le lot, un modèle appartenait à UNE session et était libéré dès que la caméra changeait de cible : revenir à
 * l'engin quitté deux secondes plus tôt retéléchargeait et redécodait son fichier. Depuis, il est RETENU (durée,
 * nombre et octets bornés, `core/craftRetention`). Ce banc le mesure dans un vrai navigateur, sur deux builds servis
 * (`--origin` : celui de la branche ; `--label` nomme la ligne), avec la même séquence :
 *
 *   engin 1 -> approcher -> engin 2 -> approcher -> engin 1 -> approcher -> engin 2 -> approcher
 *
 * Relevé à chaque approche : délai du clic à `data-state=shown`, requêtes `.glb` cumulées, registre du pilote
 * (`?debug-perf` : octets DEMANDÉS à WebGL, géométries et textures vivantes, PAS la mémoire vidéo physique) et tas JS.
 * Puis le libre : retour sur la Terre, attente de la durée de rétention, relevé final (le registre doit retomber).
 *
 *   node scripts/measure-craft-switching.mjs --origin http://localhost:5275 --label branche \
 *        [--a jwst --b juno] [--software] [--cpu 4] [--slow-kbps 1500] [--wait-ms 36000] [--json out.json]
 *
 * `--software` : rendu logiciel. `--slow-kbps` : réseau limité (CDP). Ce n'est PAS un chiffre de téléphone.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5275').replace(/\/$/, '');
const LABEL = flag('--label', 'build');
const A = flag('--a', 'jwst');
const B = flag('--b', 'juno');
const CPU = Number(flag('--cpu', '1'));
const SLOW_KBPS = Number(flag('--slow-kbps', '0'));
const SOFTWARE = args.includes('--software');
const WAIT_MS = Number(flag('--wait-ms', '36000'));
const JSON_OUT = flag('--json', null);

const browser = await chromium.launch({
  args: SOFTWARE
    ? [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ]
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  viewport: { width: 1000, height: 700 },
  serviceWorkers: 'block',
});
if (args.includes('--no-webp'))
  // Un navigateur sans WebP, ÉMULÉ (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : toute image `data:image/webp` échoue, donc le sondage
  // de l'application refuse la variante légère et lit le fichier de référence (repli PNG). Même séquence, autre fichier.
  await context.addInitScript(() => {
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
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Performance.enable');
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
if (SLOW_KBPS > 0)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: (SLOW_KBPS * 1024) / 8,
    uploadThroughput: (SLOW_KBPS * 1024) / 8,
  });
const glb = [];
page.on('request', (r) => {
  if (/\/craft\/[^/]+\.glb(\?|$)/.test(r.url())) glb.push(r.url());
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message)));
page.on('console', (m) => {
  if (
    m.type() === 'error' &&
    !/cloudflareinsights|Failed to load resource/i.test(m.text())
  )
    errors.push(m.text());
});

const heap = async () => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return Number(
    (
      (metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1048576
    ).toFixed(1)
  );
};
const ledger = () =>
  page.evaluate(() => {
    const snap = window.perfProbe?.snapshot?.();
    const d = snap?.driver;
    return snap
      ? {
          driverMiB: d ? Number((d.total / 1048576).toFixed(1)) : null,
          textures: d?.textures?.live ?? null,
          geometries: snap.geometries?.count ?? null,
        }
      : null;
  });
const retained = () =>
  page.evaluate(() => {
    const p = window.__craftPresence;
    const s = p?.snapshot?.();
    return s && 'retained' in s ? s.retained : null;
  });

const DATE = '2024-07-01T12:00:00Z';
await page.goto(
  `${ORIGIN}/?body=${A}&mode=explo&date=${encodeURIComponent(DATE)}&debug-perf`,
  { timeout: 180_000 }
);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForTimeout(3000);
const out = {
  label: LABEL,
  origin: ORIGIN,
  software: SOFTWARE,
  cpu: CPU,
  slowKbps: SLOW_KBPS,
  steps: [],
};
out.budget = await page.evaluate(
  () => window.__craftPresence?.snapshot?.()?.budget ?? null
);
out.baseline = { heapMiB: await heap(), ledger: await ledger() };

const select = (name) =>
  page.evaluate((n) => document.getElementById(`orbit-${n}`)?.click(), name);
const sequence = [A, B, A, B];
for (const [i, name] of sequence.entries()) {
  if (i > 0) {
    await select(name);
    await page.waitForTimeout(2500);
  }
  const before = glb.length;
  const approach = page.locator('#craft-approach');
  await approach.waitFor({ state: 'visible', timeout: 60_000 });
  const t0 = Date.now();
  await approach.click();
  let shown;
  try {
    await page.waitForFunction(
      () =>
        document.getElementById('craft-presence-chip')?.dataset.state ===
        'shown',
      null,
      { timeout: 120_000 }
    );
    shown = Date.now() - t0;
  } catch {
    shown = null;
  }
  await page.waitForTimeout(1500);
  out.steps.push({
    step: i + 1,
    craft: name,
    clickToShownMs: shown,
    glbUrlsThisStep: glb.slice(before).map((u) => u.split('/craft/')[1]),
    glbRequestsThisStep: glb.length - before,
    glbRequestsCumulative: glb.length,
    heapMiB: await heap(),
    ledger: await ledger(),
    retained: await retained(),
  });
}
out.distinctGlbFiles = new Set(glb).size;
// Le libre : retour sur la Terre (aucun engin ciblé), puis la durée de rétention.
await select('earth');
await page.waitForTimeout(3000);
out.afterLeave = {
  heapMiB: await heap(),
  ledger: await ledger(),
  retained: await retained(),
};
await page.waitForTimeout(WAIT_MS);
out.afterRetention = {
  heapMiB: await heap(),
  ledger: await ledger(),
  retained: await retained(),
};
out.errors = errors;
await browser.close();
console.log(JSON.stringify(out, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(out, null, 2));
}
