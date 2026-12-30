/* global console, process, window, document, localStorage, setTimeout, URL */
/**
 * RÉSILIENCE : RÉSEAU, ORDONNANCEMENT DES TEXTURES, PERTE DE CONTEXTE (GAL-DEVICE-QUALIFICATION-001, axe C).
 * Hors `verify`, hors CI.
 *
 *   node scripts/qualify-resilience.mjs --origin http://localhost:5273 [--only S1,S2,S3,S4] [--software] [--json out.json]
 *
 * Quatre scénarios, chacun dans un navigateur neuf (Chromium, vrai GPU du poste sauf `--software`), service worker
 * BLOQUÉ (il masquerait les routes) :
 *   S1  latence puis connexion normale : les textures sont retardées de 1,5 s, dix changements de cible en quelques
 *       secondes (abandon des chargements périmés), puis la latence est levée. On exige : retour au calme borné,
 *       aucune requête en vol à la fin, aucune erreur de page, des requêtes périmées effectivement ANNULÉES.
 *   S2  échec transitoire : les trois premières demandes d'une texture de Mars échouent (503), les suivantes
 *       passent. On exige que Mars finisse par la recevoir (nouvel essai) sans blocage définitif.
 *   S3  hors ligne puis retour : connexion coupée pendant des changements de cible, puis rétablie. Retour au calme
 *       borné, et les textures du corps courant arrivent.
 *   S4  perte et restauration du contexte WebGL APRÈS chargement de ressources (Terre au niveau des tuiles, puis
 *       inspection 3D d'un engin) : trois pertes successives. On exige : bannière puis disparition, images qui
 *       reprennent, même nombre de textures et de géométries qu'avant, octets demandés à WebGL du même ordre (pas
 *       de double décompte), scène non noire, navigation encore possible.
 * ÉMULATION ET INSTRUMENTS : ce que cela ne prouve PAS : un pilote réel qui perd son contexte sous pression mémoire.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');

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
const ONLY = flag('--only', 'S1,S2,S3,S4').split(',');
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
const DATE = '2026-09-15T11:00:00Z';
const RADIUS_KM = 6371;

const results = [];
const check = (scenario, name, ok, detail = '') => {
  results.push({ scenario, name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'OK ' : 'KO '} ${scenario} ${name} ${detail}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(url, { throttle = false } = {}) {
  const browser = await chromium.launch({
    args: SOFTWARE
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
    window.__ctx = { lost: 0, restored: 0 };
    window.addEventListener(
      'webglcontextlost',
      () => window.__ctx.lost++,
      true
    );
    window.addEventListener(
      'webglcontextrestored',
      () => window.__ctx.restored++,
      true
    );
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      !/ERR_FAILED|Failed to load resource|net::|aborted|503/i.test(m.text())
    )
      errors.push(`console: ${m.text()}`);
  });
  for (const pattern of OUT_OF_SCOPE_HOSTS)
    await page.route(pattern, (route) => route.abort());
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  const net = {
    started: 0,
    finished: 0,
    aborted: 0,
    failed: 0,
    inflight: new Set(),
  };
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!/\/textures\//.test(e.request.url)) return;
    net.started += 1;
    net.inflight.add(e.requestId);
  });
  cdp.on('Network.loadingFinished', (e) => {
    if (net.inflight.delete(e.requestId)) net.finished += 1;
  });
  cdp.on('Network.loadingFailed', (e) => {
    if (!net.inflight.delete(e.requestId)) return;
    if (e.canceled || /ABORTED/.test(e.errorText ?? '')) net.aborted += 1;
    else net.failed += 1;
  });
  await page.goto(`${ORIGIN}${url}`, { timeout: 180_000 });
  return { browser, context, page, cdp, net, errors };
}

const calmFn = () => {
  const c = document.querySelector('canvas');
  return (
    c?.dataset['sceneMoving'] !== '1' &&
    c?.dataset['texturesLoading'] === '0' &&
    (c?.dataset['surfaceBusy'] === '0' ||
      c?.dataset['surfaceBusy'] === undefined)
  );
};
const waitCalm = async (page, timeout) => {
  const t = Date.now();
  const ok = await page
    .waitForFunction(calmFn, null, { timeout, polling: 150 })
    .then(
      () => true,
      () => false
    );
  return { ok, ms: Date.now() - t };
};
const clickId = (page, selector) =>
  page.evaluate((s) => document.querySelector(s)?.click(), selector);

const snap = (page) =>
  page.evaluate(() => {
    const s = window.perfProbe.snapshot();
    return {
      textures: s.textures.count,
      geometries: s.geometries.count,
      driverMiB: s.driver ? s.driver.total / 1048576 : null,
      p50: s.frames.p50Ms,
      ctx: { ...window.__ctx },
    };
  });

/** Moyenne de luminance de la fenêtre : un écran « tout noir » est un défaut mesurable. */
async function luminance(page) {
  const png = await page.screenshot({ type: 'png' });
  const { channels } = await sharp(png).stats();
  return (channels[0].mean + channels[1].mean + channels[2].mean) / 3;
}

/* S1 ---------------------------------------------------------------------------------------------------------- */
async function s1() {
  const S = 'S1';
  const delay = { ms: 1500 };
  const s = await open(`/?debug-perf&mode=explo&body=earth&date=${DATE}`);
  // La latence se pose AVANT le premier chargement des textures : route avec retard dans le gestionnaire.
  // (L'émulation réseau de CDP fait planter l'onglet avec `route.fulfill` : le retard est dans le gestionnaire.)
  // La route est posée après le goto ; les textures de départ passent normalement, les suivantes sont retardées.
  await s.page
    .locator('#loader')
    .waitFor({ state: 'hidden', timeout: 180_000 });
  await waitCalm(s.page, 120_000);
  const base = await snap(s.page);
  await s.page.route('**/textures/**', async (route) => {
    if (delay.ms > 0) await sleep(delay.ms);
    await route.continue().catch(() => undefined);
  });
  s.net.started = s.net.finished = s.net.aborted = s.net.failed = 0;
  const bodies = [
    'mars',
    'jupiter',
    'saturn',
    'venus',
    'mercury',
    'neptune',
    'uranus',
    'mars',
    'jupiter',
    'earth',
  ];
  const t0 = Date.now();
  for (const b of bodies) {
    await clickId(s.page, `#orbit-${b}`);
    await sleep(250);
  }
  const stormMs = Date.now() - t0;
  const peak = s.net.inflight.size;
  check(
    S,
    'dix cibles changées sous 1,5 s de latence, sans erreur de page',
    s.errors.length === 0,
    `${stormMs} ms, ${s.errors.length} erreur(s)`
  );
  // Oscillation de zoom sur la Terre sous latence : l'intention de palier change plus vite que le réseau ne répond,
  // ce qui laisse des requêtes périmées en vol (les clics ci-dessus quittent la cible avant d'y arriver).
  await clickId(s.page, '#orbit-earth');
  await sleep(4000);
  for (let i = 0; i < 6; i += 1) {
    await s.page.mouse.move(640, 360);
    await s.page.mouse.wheel(0, i % 2 === 0 ? -900 : 900);
    await sleep(900);
  }
  delay.ms = 0; // retour à une connexion normale
  const back = await waitCalm(s.page, 90_000);
  check(
    S,
    'retour au calme borné après la levée de la latence',
    back.ok,
    `${back.ms} ms`
  );
  check(
    S,
    'plus aucune requête de texture en vol',
    s.net.inflight.size === 0,
    `en vol: ${s.net.inflight.size} (pic au retour de la tempête: ${peak})`
  );
  check(
    S,
    'des requêtes périmées sont annulées (transport annulable)',
    s.net.aborted > 0,
    `lancées ${s.net.started}, terminées ${s.net.finished}, annulées ${s.net.aborted}, échouées ${s.net.failed}`
  );
  const after = await snap(s.page);
  check(
    S,
    'textures et géométries bornées (corps final = Terre)',
    after.textures <= base.textures * 2 + 20 &&
      after.geometries <= base.geometries + 40,
    `textures ${base.textures} -> ${after.textures}, géométries ${base.geometries} -> ${after.geometries}, pilote ${base.driverMiB?.toFixed(0)} -> ${after.driverMiB?.toFixed(0)} Mio`
  );
  check(S, 'scène allumée', (await luminance(s.page)) > 2, '');
  await s.browser.close();
}

/* S2 ---------------------------------------------------------------------------------------------------------- */
async function s2() {
  const S = 'S2';
  const s = await open(`/?debug-perf&mode=explo&body=earth&date=${DATE}`);
  await s.page
    .locator('#loader')
    .waitFor({ state: 'hidden', timeout: 180_000 });
  await waitCalm(s.page, 120_000);
  const log = { failedOnce: 0, ok: 0 };
  await s.page.route(/\/textures\/mars\/[^?]*\.jpg/, async (route) => {
    if (log.failedOnce < 3) {
      log.failedOnce += 1;
      await route.fulfill({ status: 503, body: 'indisponible' });
      return;
    }
    log.ok += 1;
    await route.continue().catch(() => undefined);
  });
  await clickId(s.page, '#orbit-mars');
  const t = Date.now();
  // Le nouvel essai est cadencé (8 s doublés jusqu'à 60 s) : on laisse jusqu'à 150 s.
  // `texturesLoading` vaut 0 dès l'échec (la demande est retombée, le nouvel essai n'est pas encore lancé) : on
  // attend donc la RÉUSSITE effective d'une requête, puis le retour au calme.
  const got = await (async () => {
    while (log.ok === 0 && Date.now() - t < 150_000) await sleep(250);
    return log.ok > 0;
  })();
  await sleep(1000);
  check(
    S,
    'trois échecs 503 simulés, Mars reçoit finalement sa texture',
    log.ok > 0 && got,
    `échecs ${log.failedOnce}, réussites ${log.ok}, ${Date.now() - t} ms`
  );
  const calm = await waitCalm(s.page, 30_000);
  check(S, 'retour au calme sans blocage définitif', calm.ok, `${calm.ms} ms`);
  // Le corps suivant n'est pas retenu par l'échec précédent.
  await clickId(s.page, '#orbit-jupiter');
  const next = await waitCalm(s.page, 60_000);
  check(
    S,
    'le corps suivant se charge normalement après un échec',
    next.ok,
    `${next.ms} ms`
  );
  check(
    S,
    'aucune erreur de page',
    s.errors.length === 0,
    s.errors.join(' | ').slice(0, 200)
  );
  await s.browser.close();
}

/* S3 ---------------------------------------------------------------------------------------------------------- */
async function s3() {
  const S = 'S3';
  const s = await open(`/?debug-perf&mode=explo&body=earth&date=${DATE}`);
  await s.page
    .locator('#loader')
    .waitFor({ state: 'hidden', timeout: 180_000 });
  await waitCalm(s.page, 120_000);
  await s.context.setOffline(true);
  for (const b of ['mars', 'jupiter', 'saturn']) {
    await clickId(s.page, `#orbit-${b}`);
    await sleep(1200);
  }
  await sleep(6000); // un temps hors ligne assez long pour que les nouveaux essais échouent aussi
  check(
    S,
    'hors ligne: la page reste vivante, aucune erreur fatale',
    s.errors.length === 0 && (await s.page.locator('canvas').count()) > 0,
    s.errors.join(' | ').slice(0, 200)
  );
  await s.context.setOffline(false);
  const t = Date.now();
  const calm = await waitCalm(s.page, 150_000);
  check(
    S,
    'connexion rétablie: retour au calme borné (Saturne, nouvel essai cadencé)',
    calm.ok,
    `${Date.now() - t} ms`
  );
  const after = await snap(s.page);
  check(
    S,
    'scène allumée après le retour',
    (await luminance(s.page)) > 2,
    `${after.textures} textures`
  );
  check(
    S,
    'plus aucune requête de texture en vol',
    s.net.inflight.size === 0,
    `en vol: ${s.net.inflight.size}`
  );
  await s.browser.close();
}

/* S4 ---------------------------------------------------------------------------------------------------------- */
async function loseAndRestore(page) {
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    window.__loseCtx = ext;
    ext.loseContext();
    return true;
  });
  if (!lost) return { supported: false };
  const bannerShown = await page
    .locator('#context-recovery-banner')
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(
      () => true,
      () => false
    );
  await sleep(1000);
  await page.evaluate(() => window.__loseCtx.restoreContext());
  const bannerGone = await page
    .locator('#context-recovery-banner')
    .waitFor({ state: 'hidden', timeout: 10_000 })
    .then(
      () => true,
      () => false
    );
  return { supported: true, bannerShown, bannerGone };
}

async function s4() {
  const S = 'S4';
  const s = await open(
    `/?debug-perf&debug-surface&mode=explo&body=earth&date=${DATE}`
  );
  const { page } = s;
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  await page.waitForFunction(
    () => document.querySelector('#surface-probe') !== null,
    null,
    { timeout: 60_000 }
  );
  await waitCalm(page, 120_000);
  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const alt = () =>
    page.evaluate(() => {
      const t = (document.getElementById('surface-probe')?.innerText ?? '')
        .split(/\s+/)
        .join(' ');
      const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
      return km === undefined ? null : Number(km);
    });
  // Descente jusqu'au niveau des tuiles.
  const target = 0.15 * RADIUS_KM;
  for (let i = 0; i < 80; i += 1) {
    const a = await alt();
    const ratio = (a + RADIUS_KM) / (target + RADIUS_KM);
    if (Math.abs(ratio - 1) < 0.03) break;
    await page.mouse.wheel(
      0,
      Math.min(2000, Math.max(60, Math.abs(Math.log(ratio)) * 1200)) *
        (ratio > 1 ? -1 : 1)
    );
    await sleep(120);
  }
  await waitCalm(page, 60_000);
  await sleep(1500);
  // Cadence AVANT la perte, sur la même fenêtre que celle d'après : en rendu logiciel elle vaut déjà ~300 ms.
  await page.evaluate(() => window.perfProbe.reset());
  await sleep(3000);
  const before = await snap(page);
  check(
    S,
    'ressources chargées avant la perte (tuiles de la Terre)',
    before.textures > 20,
    `${before.textures} textures, ${before.geometries} géométries, pilote ${before.driverMiB?.toFixed(0)} Mio`
  );

  for (let i = 1; i <= 3; i += 1) {
    const r = await loseAndRestore(page);
    if (!r.supported) {
      check(S, 'WEBGL_lose_context disponible', false, 'extension absente');
      break;
    }
    check(
      S,
      `perte ${i}: bannière puis disparition`,
      r.bannerShown && r.bannerGone,
      JSON.stringify(r)
    );
    const calm = await waitCalm(page, 90_000);
    await sleep(2500);
    await page.evaluate(() => window.perfProbe.reset());
    await sleep(3000);
    const a = await snap(page);
    check(
      S,
      `perte ${i}: pas plus de textures ni de géométries qu'avant`,
      a.textures <= before.textures && a.geometries <= before.geometries,
      `textures ${before.textures} -> ${a.textures}, géométries ${before.geometries} -> ${a.geometries}`
    );
    check(
      S,
      `perte ${i}: octets demandés à WebGL du même ordre (pas de double décompte)`,
      a.driverMiB !== null &&
        before.driverMiB !== null &&
        a.driverMiB <= before.driverMiB * 1.25 + 5,
      `${before.driverMiB?.toFixed(0)} -> ${a.driverMiB?.toFixed(0)} Mio (registre du pilote : octets DEMANDÉS, pas la VRAM)`
    );
    check(
      S,
      `perte ${i}: les images reprennent`,
      a.p50 > 0 && a.p50 < Math.max(200, before.p50 * 2),
      `p50 ${before.p50.toFixed(1)} -> ${a.p50.toFixed(1)} ms, calme ${calm.ok}`
    );
    check(S, `perte ${i}: scène non noire`, (await luminance(page)) > 2, '');
    check(
      S,
      `perte ${i}: compteurs perdu/restauré cohérents`,
      a.ctx.lost === i && a.ctx.restored === i,
      JSON.stringify(a.ctx)
    );
  }

  // Navigation encore possible après trois pertes : un autre corps, puis retour.
  await clickId(page, '#orbit-mars');
  const nav = await waitCalm(page, 90_000);
  check(S, 'navigation après les pertes (Mars)', nav.ok, `${nav.ms} ms`);
  check(S, 'Mars allumée', (await luminance(page)) > 2, '');
  await clickId(page, '#orbit-earth');
  await waitCalm(page, 90_000);

  // Perte PENDANT l'inspection 3D d'un engin.
  // Une sonde à modèle (JWST) s'ouvre par son adresse : elle n'a pas toujours son bouton dans la palette.
  await page.goto(`${ORIGIN}/?debug-perf&mode=explo&body=jwst&date=${DATE}`, {
    timeout: 180_000,
  });
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  await waitCalm(page, 90_000);
  await page.locator('#craft-inspect').waitFor({ timeout: 60_000 });
  await page.locator('#craft-inspect').dispatchEvent('click');
  const ready = await page
    .locator('#craft-view[data-craft-state="ready"]')
    .waitFor({ timeout: 120_000 })
    .then(
      () => true,
      () => false
    );
  check(S, 'inspection 3D prête avant la perte', ready, '');
  if (ready) {
    const r = await loseAndRestore(page);
    check(
      S,
      'inspection 3D: bannière puis disparition',
      r.bannerShown && r.bannerGone,
      JSON.stringify(r)
    );
    await sleep(3000);
    const state = await page
      .locator('#craft-view')
      .getAttribute('data-craft-state');
    check(
      S,
      'inspection 3D encore prête après la restauration',
      state === 'ready',
      `état ${state}`
    );
    check(S, 'inspection 3D non noire', (await luminance(page)) > 2, '');
    await page.locator('#craft-close').dispatchEvent('click');
    await page
      .locator('#craft-view')
      .waitFor({ state: 'hidden', timeout: 15_000 })
      .then(
        () => check(S, 'fermeture de l’inspection après la perte', true),
        () => check(S, 'fermeture de l’inspection après la perte', false)
      );
  }
  check(
    S,
    'aucune erreur de page sur tout le scénario',
    s.errors.length === 0,
    s.errors.join(' | ').slice(0, 300)
  );
  await s.browser.close();
}

console.log(
  `# résilience ${SOFTWARE ? 'LOGICIEL' : 'GPU du poste'} ${new Date().toISOString()}`
);
const table = { S1: s1, S2: s2, S3: s3, S4: s4 };
for (const name of ONLY) {
  try {
    await table[name]();
  } catch (e) {
    check(
      name,
      'scénario terminé sans exception',
      false,
      String(e.message ?? e).split('\n')[0]
    );
  }
}
const failed = results.filter((r) => !r.ok);
console.log(
  `\n${results.length - failed.length}/${results.length} vérifications`
);
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(
    resolve(JSON_OUT),
    JSON.stringify({ software: SOFTWARE, results }, null, 2)
  );
}
process.exit(failed.length ? 1 : 0);
