/* global console, process, window, document, localStorage, performance */
/**
 * PLANCHER DE PERFORMANCES MOBILES ÉMULÉ (GAL-MOBILE-RESILIENCE-001, AC1). Hors `verify`, hors CI (coût d'un navigateur
 * par profil : à jouer avant et après un changement du moteur, pas à chaque commit).
 *
 *   node scripts/measure-mobile-floor.mjs --origin http://localhost:5290 [--profile pixel7|iphone15|all]
 *       [--cpu 4] [--software] [--runs 3] [--only boot,nav,descent,craft,tour,retarget] [--json reports/perf/floor.json]
 *       [--check reports/perf/floor.json [--tolerance 1.5]]
 *
 * CE QUE C'EST : Pixel 7 (Chromium, émulation d'écran et de tactile) et iPhone 15 (WebKit). Le processeur est freiné
 * par DevTools (`--cpu`, Chromium seulement ; le GPU et SwiftShader ne le sont pas). CE QUE CE N'EST PAS : un
 * téléphone. Un chiffre d'ici est un PLANCHER de régression, comparable à lui-même sur la même machine et avec le
 * même mode (`--software` ou GPU), jamais un chiffre de téléphone. Mémoire JS (`performance.memory`) : Chromium
 * seulement. Octets demandés au pilote (`driver.total`) : ce que l'application DONNE à WebGL, pas la VRAM.
 *
 * Par scénario : durée de la transition, images (médiane, p95), textures et géométries, octets demandés au pilote,
 * requêtes et octets transférés (Resource Timing, même origine). `--runs` répète et rend la médiane des durées et
 * la dispersion (un seul échantillon ne dit rien). `--check` compare à un relevé : un scénario dont la médiane de
 * durée dépasse `--tolerance` fois la référence (1,5 par défaut : la dispersion mesurée de cette émulation) échoue.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium, webkit, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const ORIGIN = flag('--origin', 'http://localhost:5290').replace(/\/$/, '');
const PROFILE = flag('--profile', 'all');
const CPU = Number(flag('--cpu', '4'));
const RUNS = Number(flag('--runs', '3'));
const ONLY = flag('--only', 'boot,nav,descent,craft,tour,retarget').split(',');
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
const CHECK = flag('--check', null);
const TOLERANCE = Number(flag('--tolerance', '1.5'));
const DATE = '2024-07-01T12:00:00Z';

const PROFILES = {
  pixel7: { name: 'Pixel 7', device: devices['Pixel 7'], engine: chromium },
  iphone15: { name: 'iPhone 15', device: devices['iPhone 15'], engine: webkit },
};

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function open(profile, url) {
  const launch = {
    args:
      profile.engine === chromium
        ? SOFTWARE
          ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
          : ['--use-angle=d3d11', '--ignore-gpu-blocklist']
        : [],
  };
  const browser = await profile.engine.launch(launch);
  const context = await browser.newContext({
    ...profile.device,
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  const page = await context.newPage();
  if (profile.engine === chromium && CPU > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  }
  const t0 = Date.now();
  await page.goto(`${ORIGIN}${url}${url.includes('?') ? '&' : '?'}debug-perf`);
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 240000 });
  return { browser, context, page, bootMs: Date.now() - t0 };
}

const calm = (page, timeout = 120000) =>
  page.waitForFunction(
    () => document.querySelector('canvas')?.dataset.sceneMoving !== '1',
    null,
    { timeout }
  );

/** Instantané : images, textures, géométries, pilote, tas JS, réseau. */
async function snap(page) {
  return page.evaluate(() => {
    const p = window.perfProbe?.snapshot();
    const res = performance.getEntriesByType('resource');
    return {
      p50: p ? Math.round(p.frames.p50Ms * 10) / 10 : null,
      p95: p ? Math.round(p.frames.p95Ms * 10) / 10 : null,
      textures: p?.textures.count ?? null,
      geometries: p?.geometries.count ?? null,
      driverMiB: p?.driver ? Math.round(p.driver.total / 1048576) : null,
      heapMiB: performance.memory
        ? Math.round(performance.memory.usedJSHeapSize / 1048576)
        : null,
      requests: res.length,
      transferKiB: Math.round(
        res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024
      ),
    };
  });
}
const reset = (page) => page.evaluate(() => window.perfProbe?.reset());

const SCENARIOS = {
  async boot(profile) {
    const s = await open(profile, `/?body=earth&date=${DATE}`);
    await calm(s.page);
    const r = { ms: s.bootMs, ...(await snap(s.page)) };
    await s.browser.close();
    return r;
  },
  async nav(profile) {
    const s = await open(profile, `/?body=earth&date=${DATE}`);
    await calm(s.page);
    await reset(s.page);
    const times = [];
    for (const body of ['mars', 'jupiter', 'saturn', 'earth']) {
      const t = Date.now();
      await s.page.evaluate(
        (b) => document.querySelector(`#orbit-${b}`)?.click(),
        body
      );
      await s.page.waitForTimeout(300);
      await calm(s.page);
      times.push(Date.now() - t);
    }
    const r = {
      ms: times.reduce((a, b) => a + b, 0),
      perHopMs: times,
      ...(await snap(s.page)),
    };
    await s.browser.close();
    return r;
  },
  async descent(profile) {
    if (profile.engine !== chromium)
      return { skipped: 'WebKit mobile : pas de mouse.wheel' };
    const s = await open(profile, `/?body=moon&date=${DATE}`);
    await calm(s.page);
    await reset(s.page);
    const t = Date.now();
    for (let i = 0; i < 14; i += 1) {
      await s.page.mouse.move(200, 400);
      await s.page.mouse.wheel(0, -900);
      await s.page.waitForTimeout(150);
    }
    await calm(s.page);
    for (let i = 0; i < 14; i += 1) {
      await s.page.mouse.wheel(0, 900);
      await s.page.waitForTimeout(150);
    }
    await calm(s.page);
    const r = { ms: Date.now() - t, ...(await snap(s.page)) };
    await s.browser.close();
    return r;
  },
  async craft(profile) {
    const s = await open(profile, `/?body=parker-solar-probe&mode=explo`);
    await calm(s.page);
    await reset(s.page);
    if (!(await s.page.locator('#body-info').isVisible()))
      await s.page.locator('#info-trigger').tap();
    const t = Date.now();
    await s.page.locator('#craft-inspect').tap({ timeout: 60000 });
    await s.page
      .locator('#craft-view[data-craft-state="ready"]')
      .waitFor({ timeout: 240000 });
    const ms = Date.now() - t;
    const r = { ms, ...(await snap(s.page)) };
    await s.page.locator('#craft-close').tap();
    await s.browser.close();
    return r;
  },
  async tour(profile) {
    const t = Date.now();
    const s = await open(profile, `/?tour=exomars-tgo-mars`);
    await s.page.locator('.stour-card').waitFor({ timeout: 120000 });
    await s.page.locator('.stour-caption').waitFor({ timeout: 120000 });
    await calm(s.page);
    const r = { ms: Date.now() - t, ...(await snap(s.page)) };
    await s.browser.close();
    return r;
  },
  async retarget(profile) {
    const s = await open(profile, `/?body=earth&date=${DATE}`);
    await calm(s.page);
    await reset(s.page);
    const before = await snap(s.page);
    const t = Date.now();
    for (const body of [
      'mars',
      'jupiter',
      'saturn',
      'neptune',
      'venus',
      'mercury',
      'jupiter',
      'earth',
    ]) {
      await s.page.evaluate(
        (b) => document.querySelector(`#orbit-${b}`)?.click(),
        body
      );
      await s.page.waitForTimeout(150);
    }
    await calm(s.page);
    const r = { ms: Date.now() - t, ...(await snap(s.page)) };
    r.extraRequests = r.requests - before.requests;
    await s.browser.close();
    return r;
  },
};

const profiles = (PROFILE === 'all' ? Object.keys(PROFILES) : [PROFILE]).map(
  (k) => PROFILES[k]
);
const report = {
  origin: ORIGIN,
  date: new Date().toISOString(),
  cpu: CPU,
  software: SOFTWARE,
  runs: RUNS,
  results: {},
};
for (const profile of profiles) {
  for (const name of ONLY) {
    const samples = [];
    for (let i = 0; i < RUNS; i += 1) {
      try {
        samples.push(await SCENARIOS[name](profile));
      } catch (error) {
        samples.push({ error: String(error).slice(0, 160) });
      }
    }
    const ok = samples.filter((s) => s.ms !== undefined);
    const entry = ok.length
      ? {
          medianMs: median(ok.map((s) => s.ms)),
          minMs: Math.min(...ok.map((s) => s.ms)),
          maxMs: Math.max(...ok.map((s) => s.ms)),
          last: ok[ok.length - 1],
          failures: samples.length - ok.length,
        }
      : {
          skipped: samples[0]?.skipped ?? null,
          error: samples[0]?.error ?? null,
        };
    report.results[`${profile.name}/${name}`] = entry;
    console.log(
      `${profile.name.padEnd(9)} ${name.padEnd(9)} ` +
        (entry.medianMs !== undefined
          ? `${entry.medianMs} ms [${entry.minMs}..${entry.maxMs}]  p50 ${entry.last.p50} p95 ${entry.last.p95}  tex ${entry.last.textures} geo ${entry.last.geometries} pilote ${entry.last.driverMiB} Mio  tas ${entry.last.heapMiB} Mio  req ${entry.last.requests} ${entry.last.transferKiB} Kio` +
            (entry.failures ? `  ECHECS ${entry.failures}` : '')
          : `${entry.skipped ?? entry.error}`)
    );
  }
}
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(report, null, 2));
}
if (CHECK) {
  const ref = JSON.parse(readFileSync(resolve(CHECK), 'utf8'));
  let bad = 0;
  for (const [k, v] of Object.entries(report.results)) {
    const base = ref.results[k];
    if (!base?.medianMs || v.medianMs === undefined) continue;
    const ratio = v.medianMs / base.medianMs;
    if (ratio > TOLERANCE) {
      bad += 1;
      console.log(
        `RÉGRESSION ${k} : ${v.medianMs} ms contre ${base.medianMs} (x${ratio.toFixed(2)} > ${TOLERANCE})`
      );
    }
  }
  process.exit(bad ? 1 : 0);
}
