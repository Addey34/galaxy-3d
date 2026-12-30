/* global console, process, window, document, localStorage, performance, URL */
/**
 * ENDURANCE : UNE SESSION PROLONGÉE, CYCLE APRÈS CYCLE (GAL-DEVICE-QUALIFICATION-001, axe B). Hors `verify`, hors CI.
 *
 *   node scripts/measure-endurance.mjs --origin http://localhost:5273 [--profile desktop|pixel7] [--cycles 6]
 *       [--cpu 1] [--software] [--json reports/device-qual/endurance.json]
 *
 * UN CYCLE traverse cinq familles, puis revient à un état comparable (Terre, rien d'ouvert) :
 *   A. la Terre et ses surfaces détaillées (descente jusqu'aux tuiles, remontée au-delà du détachement) ;
 *   B. corps planétaires (Mars, Jupiter, Saturne) et un engin (inspection 3D de Parker) ;
 *   C. le voisinage stellaire (ouverture, une étoile, retour) ;
 *   D. un système exoplanétaire (fiche, exploration d'une planète, retour) ;
 *   E. le laboratoire (deux expériences) et une visite guidée (ouverture, fermeture).
 * Après chaque cycle, état calme, ramasse-miettes forcé, puis un relevé. Le cycle 1 est l'ÉCHAUFFEMENT (modules
 * chargés, caches remplis) : la croissance se juge du cycle 2 au dernier. Quatre grandeurs, JAMAIS confondues :
 *   - tas JavaScript (`Runtime.getHeapUsage` après `HeapProfiler.collectGarbage`) ;
 *   - mémoire ESTIMÉE par l'application (textures et géométries que la scène atteint, `window.perfProbe`) ;
 *   - octets DEMANDÉS à WebGL (`driver.total` du registre du pilote : ce n'est PAS la VRAM) ;
 *   - réseau : requêtes et octets reçus (événements CDP `Network.*`, sans plafond de Resource Timing).
 * ÉMULATION : un plancher de régression, jamais un chiffre de téléphone. La VRAM n'est pas mesurée.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const PROFILE = flag('--profile', 'desktop');
const CYCLES = Number(flag('--cycles', '6'));
const CPU = Number(flag('--cpu', '1'));
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
// `--families A,B,C,D,E` : ne rejouer que certaines familles (dichotomie d'une croissance, cf. la doc d'architecture).
const FAMILIES = flag('--families', 'A,B,C,D,E').split(',');
// Hôtes hors périmètre de la session, coupés comme `netBlock`. Le service de données de Galaxy
// (`galaxy-data.adrianguichard.dev`) n'en fait partie que pour une cible LOCALE : en production c'est l'origine des
// éphémérides et des tuiles cuites, la couper empêche l'inspection 3D et la surface de s'exercer (qualification
// du 2026-12-09 : l'inspection de Parker expirait, la surface n'était pas exercée).
const PRODUCTION_TARGET = /(^|\.)adrianguichard\.dev$/.test(
  new URL(ORIGIN).hostname
);
const OUT_OF_SCOPE_HOSTS = [
  '**open-meteo.com/**',
  '**earthquake.usgs.gov/**',
  '**eonet.gsfc.nasa.gov/**',
  '**services.swpc.noaa.gov/**',
  ...(PRODUCTION_TARGET ? [] : ['**galaxy-data.adrianguichard.dev/**']),
  '**gibs.earthdata.nasa.gov/**',
  '**earthdata.nasa.gov/**',
];
const DATE = '2026-09-15T11:00:00Z';
const RADIUS_KM = 6371;
const STATIONS = { near: 1.15, mid: 3, beyond: 10 };

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  ...(PROFILE === 'pixel7'
    ? devices['Pixel 7']
    : { viewport: { width: 1280, height: 720 } }),
  serviceWorkers: 'block',
});
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', 'en');
  window.__ctx = { lost: 0, restored: 0 };
  window.addEventListener('webglcontextlost', () => window.__ctx.lost++, true);
  window.addEventListener(
    'webglcontextrestored',
    () => window.__ctx.restored++,
    true
  );
});
const page = await context.newPage();
for (const pattern of OUT_OF_SCOPE_HOSTS)
  await page.route(pattern, (route) => route.abort());
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (
    m.type() === 'error' &&
    !/ERR_FAILED|Failed to load resource|net::|aborted/i.test(m.text())
  )
    errors.push(`console: ${m.text()}`);
});
page.on('crash', () => errors.push('PAGE CRASH'));
const cdp = await context.newCDPSession(page);
await cdp.send('HeapProfiler.enable');
await cdp.send('Network.enable');
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

const net = { requests: 0, bytes: 0, aborted: 0, failed: 0 };
cdp.on('Network.requestWillBeSent', () => (net.requests += 1));
cdp.on('Network.loadingFinished', (e) => (net.bytes += e.encodedDataLength));
cdp.on('Network.loadingFailed', (e) => {
  if (e.canceled || /ABORTED/.test(e.errorText ?? '')) net.aborted += 1;
  else net.failed += 1;
});

const steps = [];
async function step(cycle, name, fn) {
  if (!FAMILIES.includes(name[0]) && name[0] !== 'F') return;
  const t = Date.now();
  try {
    await fn();
    // Textures vivantes du pilote après l'étape : localise une croissance (une étape qui en laisse une par cycle).
    const drv = await page.evaluate(
      () => window.perfProbe.snapshot().driver?.textures.live ?? null
    );
    steps.push({ cycle, name, ok: true, ms: Date.now() - t, drv });
  } catch (e) {
    steps.push({
      cycle,
      name,
      ok: false,
      ms: Date.now() - t,
      error: String(e.message ?? e).split('\n')[0],
    });
    // Un échec ne doit pas laisser une surface ouverte qui fausserait la suite : on referme ce qu'on peut.
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Escape');
  }
}

const calm = (timeout = 120_000) =>
  page
    .waitForFunction(
      () => {
        const c = document.querySelector('canvas');
        return (
          c?.dataset['sceneMoving'] !== '1' &&
          c?.dataset['texturesLoading'] === '0' &&
          (c?.dataset['surfaceBusy'] === '0' ||
            c?.dataset['surfaceBusy'] === undefined)
        );
      },
      null,
      { timeout, polling: 200 }
    )
    .then(() => page.waitForTimeout(500));

const altitudeKm = () =>
  page.evaluate(() => {
    const t = (document.getElementById('surface-probe')?.innerText ?? '')
      .split(/\s+/)
      .join(' ');
    const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
    return km === undefined ? null : Number(km);
  });

async function goTo(radii) {
  const target = (radii - 1) * RADIUS_KM;
  for (let i = 0; i < 80; i += 1) {
    const alt = await altitudeKm();
    if (alt === null) throw new Error('sonde de surface absente');
    const ratio = (alt + RADIUS_KM) / (target + RADIUS_KM);
    if (Math.abs(ratio - 1) < 0.03) return;
    const sign = ratio > 1 ? -1 : 1;
    const amount = Math.min(
      2000,
      Math.max(60, Math.abs(Math.log(ratio)) * 1200)
    );
    await page.mouse.wheel(0, sign * amount);
    await page.waitForTimeout(120);
  }
  throw new Error(`altitude ${radii} rayons non atteinte`);
}

const clickId = (selector) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`absent: ${s}`);
    el.click();
  }, selector);

async function openScene() {
  await page.locator('#settings-trigger').dispatchEvent('click');
  await page.locator('#orbit-options').waitFor({ state: 'visible' });
  await page.locator('#settings-tab-scene').click();
}

async function sample(label) {
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = await cdp.send('Runtime.getHeapUsage');
  await page.evaluate(() => window.perfProbe.reset());
  await page.waitForTimeout(3000);
  const p = await page.evaluate(() => {
    const s = window.perfProbe.snapshot();
    return {
      frames: s.frames,
      textures: s.textures.count,
      textureMiB: s.textures.bytes / 1048576,
      geometries: s.geometries.count,
      geometryMiB: s.geometries.bytes / 1048576,
      programs: s.programs,
      driverMiB: s.driver ? s.driver.total / 1048576 : null,
      driverTextures: s.driver ? s.driver.textures.live : null,
      ctx: { ...window.__ctx },
      retained: window.__surfaceRetained ?? null,
    };
  });
  const row = {
    label,
    heapMiB: +(heap.usedSize / 1048576).toFixed(1),
    textures: p.textures,
    textureMiB: +p.textureMiB.toFixed(1),
    geometries: p.geometries,
    geometryMiB: +p.geometryMiB.toFixed(2),
    programs: p.programs,
    driverMiB: p.driverMiB === null ? null : +p.driverMiB.toFixed(1),
    driverTextures: p.driverTextures,
    frameP50: +p.frames.p50Ms.toFixed(1),
    frameP95: +p.frames.p95Ms.toFixed(1),
    requests: net.requests,
    netMiB: +(net.bytes / 1048576).toFixed(1),
    aborted: net.aborted,
    failed: net.failed,
    ctxLost: p.ctx.lost,
    ctxRestored: p.ctx.restored,
    retained: p.retained,
    errors: errors.length,
  };
  console.log(JSON.stringify(row));
  return row;
}

console.log(
  `# endurance ${PROFILE} cpu x${CPU} ${SOFTWARE ? 'LOGICIEL' : 'GPU du poste'} ${new Date().toISOString()}`
);
await page.goto(
  `${ORIGIN}/?debug-perf&debug-surface&mode=explo&body=earth&date=${DATE}`,
  { timeout: 180_000 }
);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForFunction(
  () => document.querySelector('#surface-probe') !== null,
  null,
  { timeout: 60_000 }
);
await calm();
const rows = [await sample('départ')];
const box = await page.locator('canvas').first().boundingBox();

for (let c = 1; c <= CYCLES; c += 1) {
  console.log(`# cycle ${c}`);
  await step(c, 'A terre: descente et remontée', async () => {
    await clickId('#orbit-earth');
    await calm();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await goTo(STATIONS.near);
    await calm();
    await page.waitForTimeout(1500);
    await goTo(STATIONS.beyond);
    await page.waitForTimeout(1500);
    await goTo(STATIONS.mid);
    await calm();
  });
  await step(c, 'B corps planétaires', async () => {
    for (const body of ['mars', 'jupiter', 'saturn']) {
      await clickId(`#orbit-${body}`);
      await calm();
    }
  });
  await step(c, 'B engin: inspection 3D', async () => {
    await clickId('#orbit-parker-solar-probe');
    await calm();
    if (!(await page.locator('#body-info').isVisible()))
      await page.locator('#info-trigger').dispatchEvent('click');
    await page.locator('#craft-inspect').dispatchEvent('click');
    await page
      .locator('#craft-view[data-craft-state="ready"]')
      .waitFor({ timeout: 120_000 });
    await page.waitForTimeout(1000);
    await page.locator('#craft-close').dispatchEvent('click');
    await page.locator('#craft-view').waitFor({ state: 'hidden' });
  });
  await step(c, 'C voisinage stellaire', async () => {
    await clickId('#orbit-earth');
    await calm();
    await openScene();
    await page.locator('#stellar-open').click();
    await page.locator('#stellar-view').waitFor({ state: 'visible' });
    await page.waitForTimeout(1500);
    await page.locator('#stellar-list button').nth(2).dispatchEvent('click');
    await page.waitForTimeout(1500);
    await page.locator('#stellar-back').dispatchEvent('click');
    await page.locator('#stellar-view').waitFor({ state: 'hidden' });
    await calm();
  });
  await step(c, 'D système exoplanétaire', async () => {
    await openScene();
    await page.locator('#exoplanets-toggle').check();
    const search = page.locator('#exoplanets-search');
    await search.waitFor({ state: 'visible' });
    await search.fill('TRAPPIST');
    await search.press('Enter');
    await page.locator('#exoplanet-card .exo-view-planet').first().waitFor();
    await page
      .locator('#exoplanet-card .exo-view-planet')
      .first()
      .dispatchEvent('click');
    await page.locator('#system-explorer').waitFor({ state: 'visible' });
    await page.waitForTimeout(2000);
    await page.locator('#system-back').dispatchEvent('click');
    await page.locator('#system-explorer').waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await calm();
  });
  await step(c, 'E laboratoire', async () => {
    await page.locator('#lab-trigger').dispatchEvent('click');
    await page
      .locator('#lab-experiment > *')
      .first()
      .waitFor({ timeout: 60_000 });
    await page.waitForTimeout(800);
    await page.locator('#lab-tab-orbit').dispatchEvent('click');
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.locator('#lab-experiment').waitFor({ state: 'hidden' });
  });
  await step(c, 'E visite guidée', async () => {
    await page.locator('#body-search-trigger').dispatchEvent('click');
    await page.locator('#palette-input').pressSequentially('Titan');
    await page.locator('.palette-hit[data-kind="tour"]').first().click();
    await page.locator('.stour-card').waitFor({ timeout: 60_000 });
    await page.locator('.stour-caption').waitFor({ timeout: 60_000 });
    await page.waitForTimeout(2500);
    await page.locator('.stour-close').dispatchEvent('click');
    await page.locator('.stour-card').waitFor({ state: 'hidden' });
  });
  await step(c, 'F retour à la Terre', async () => {
    await clickId('#orbit-earth');
    await calm();
  });
  rows.push(await sample(`après le cycle ${c}`));
}

const failures = steps.filter((s) => !s.ok);
const out = {
  profile: PROFILE,
  cpu: CPU,
  software: SOFTWARE,
  cycles: CYCLES,
  rows,
  steps,
  errors,
};
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(out, null, 2));
}
console.table(rows.map(({ retained, ...r }) => r));
if (args.includes('--per-step'))
  console.log(
    'textures du pilote après chaque étape:' +
      steps.map((x) => `\nc${x.cycle} ${x.name}: ${x.drv}`).join('')
  );
console.log(
  `étapes en échec: ${failures.length}/${steps.length}`,
  failures.map((f) => `c${f.cycle} ${f.name}: ${f.error}`)
);
console.log('erreurs de page:', errors.length ? errors : 'aucune');
await browser.close();
