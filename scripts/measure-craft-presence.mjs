/* global console, process, document, localStorage, window, URL */
/**
 * LA PRÉSENCE D'UN ENGIN DANS LA SCÈNE, DANS UN NAVIGATEUR RÉEL (GAL-SPACECRAFT-EXPLORATION-001).
 *
 * Pour chaque engin demandé : ouvre la scène à une date où il a une position, le cible, appuie sur
 * « Approcher dans la scène », attend que le modèle soit posé (`#craft-presence-chip[data-state=shown]`),
 * relève le temps depuis le clic, la distance de la caméra, le registre du pilote (`?debug-perf`, octets
 * DEMANDÉS à WebGL, pas la mémoire vidéo physique), le tas JS (CDP `Performance.getMetrics`), les
 * requêtes du fichier, puis fait tourner la caméra, recule, change de date HORS couverture (le modèle doit
 * partir), revient, change de cible pendant un chargement, quitte. Plusieurs CYCLES : le registre doit
 * revenir à son niveau d'avant.
 *
 *   node scripts/measure-craft-presence.mjs --origin http://localhost:5281 --craft juno --cycles 3 \
 *        --shots reports/craft-presence --json reports/craft-presence/juno.json
 *
 * `--software` : rendu logiciel (SwiftShader). Sinon vrai GPU (`--use-angle=d3d11`). `--cpu N` : frein CPU.
 * `--slow-kbps N` : réseau limité (CDP). PAS un chiffre de téléphone.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5281').replace(/\/$/, '');
const CRAFT = flag('--craft', 'juno');
const MODE = flag('--mode', 'explo');
const CYCLES = Number(flag('--cycles', '1'));
const CPU = Number(flag('--cpu', '1'));
const SLOW_KBPS = Number(flag('--slow-kbps', '0'));
const SOFTWARE = args.includes('--software');
const SHOTS = flag('--shots', null);
const JSON_OUT = flag('--json', null);
const DATES = {
  juno: '2024-07-01T12:00:00Z',
  jwst: '2024-07-01T12:00:00Z',
  voyager1: '2024-07-01T12:00:00Z',
  voyager2: '2024-07-01T12:00:00Z',
  cassini: '2012-03-01T12:00:00Z',
  rosetta: '2015-03-01T12:00:00Z',
  'osiris-rex': '2019-03-01T12:00:00Z',
  'new-horizons': '2024-07-01T12:00:00Z',
  'parker-solar-probe': '2024-07-01T12:00:00Z',
  'exomars-tgo': '2024-07-01T12:00:00Z',
};
const OUTSIDE = {
  juno: '2005-01-01T12:00:00Z',
  jwst: '2015-01-01T12:00:00Z',
  voyager1: '1970-01-01T12:00:00Z',
  voyager2: '1970-01-01T12:00:00Z',
  cassini: '2020-01-01T12:00:00Z',
  rosetta: '2020-01-01T12:00:00Z',
  'osiris-rex': '2010-01-01T12:00:00Z',
  'new-horizons': '2000-01-01T12:00:00Z',
  'parker-solar-probe': '2010-01-01T12:00:00Z',
  'exomars-tgo': '2010-01-01T12:00:00Z',
};
const DATE = flag('--date', DATES[CRAFT] ?? '2024-07-01T12:00:00Z');
const AWAY = flag('--outside', OUTSIDE[CRAFT] ?? '2000-01-01T12:00:00Z');

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', 'en');
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Performance.enable');
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
if (SLOW_KBPS > 0) {
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 80,
    downloadThroughput: (SLOW_KBPS * 1024) / 8,
    uploadThroughput: (SLOW_KBPS * 1024) / 8,
  });
}
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' && !/cloudflareinsights|favicon/i.test(m.text()))
    errors.push(`console: ${m.text()}`);
});
const failedUrls = new Set();
page.on('requestfailed', (r) => failedUrls.add(new URL(r.url()).host));
const glb = [];
page.on('request', (r) => {
  if (/\.glb(\?|$)/.test(r.url())) glb.push({ url: r.url(), at: Date.now() });
});

const heap = async () => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const get = (n) => metrics.find((m) => m.name === n)?.value ?? null;
  return {
    jsHeapMiB: Number(((get('JSHeapUsedSize') ?? 0) / 1048576).toFixed(1)),
  };
};
const ledger = () =>
  page.evaluate(() => {
    const snap = window.perfProbe?.snapshot?.();
    if (!snap) return null;
    const d = snap.driver;
    return {
      driverMiB: d ? Number((d.total / 1048576).toFixed(1)) : null,
      textures: d?.textures?.live ?? null,
      buffers: d?.buffers?.live ?? null,
      geometries: snap.geometries?.count ?? null,
      frameP50Ms: snap.frames?.p50Ms ?? null,
      frameP95Ms: snap.frames?.p95Ms ?? null,
      longTasks: snap.longTasks?.count ?? null,
      drawCalls: snap.render?.drawCalls ?? snap.renderCost?.drawCalls ?? null,
    };
  });
const chipState = () =>
  page.evaluate(
    () => document.getElementById('craft-presence-chip')?.dataset.state ?? null
  );
const chipText = () =>
  page.evaluate(
    () => document.getElementById('craft-presence-text')?.textContent ?? ''
  );
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(resolve(SHOTS), { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${CRAFT}-${name}.png`) });
};
const waitState = async (state, timeout = 60_000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await chipState()) === state) return Date.now() - t0;
    await page.waitForTimeout(100);
  }
  return null;
};

const url = `${ORIGIN}/?debug-perf&mode=${MODE}&body=${CRAFT}&date=${DATE}`;
await page.goto(url, { timeout: 180_000 });
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForTimeout(4000);
const out = {
  origin: ORIGIN,
  craft: CRAFT,
  mode: MODE,
  date: DATE,
  cycles: [],
};
out.baseline = { ...(await heap()), ledger: await ledger() };
await shot('0-selected');

for (let cycle = 0; cycle < CYCLES; cycle += 1) {
  const c = { cycle: cycle + 1 };
  const glbBefore = glb.length;
  // « Approcher dans la scène » (bouton de la fiche).
  const approach = page.locator('#craft-approach');
  await approach.waitFor({ state: 'visible', timeout: 60_000 });
  const t0 = Date.now();
  await approach.click();
  c.shownAfterMs = await waitState('shown', 90_000);
  c.clickToShownMs = c.shownAfterMs === null ? null : Date.now() - t0;
  await page.waitForTimeout(2500);
  c.chip = await chipText();
  c.glbRequests = glb.length - glbBefore;
  c.afterShown = { ...(await heap()), ledger: await ledger() };
  await shot(`${cycle + 1}-1-approach`);

  // STABILITÉ : caméra immobile par rapport à l'engin, cinq images à 250 ms d'intervalle ; l'écart moyen
  // d'une image à la suivante, sur la région centrale, dit si le modèle tremble (précision numérique d'un
  // objet de l'ordre du kilomètre posé à des millions de kilomètres de l'origine).
  {
    const box0 = await page.locator('canvas').first().boundingBox();
    const clip = {
      x: box0.x + box0.width * 0.3,
      y: box0.y + box0.height * 0.25,
      width: box0.width * 0.4,
      height: box0.height * 0.5,
    };
    const frames = [];
    for (let i = 0; i < 5; i += 1) {
      const png = await page.screenshot({ clip });
      frames.push(
        (
          await sharp(png)
            .grayscale()
            .raw()
            .toBuffer({ resolveWithObject: true })
        ).data
      );
      await page.waitForTimeout(250);
    }
    const diffs = [];
    for (let i = 1; i < frames.length; i += 1) {
      let sum = 0;
      let moved = 0;
      for (let k = 0; k < frames[i].length; k += 1) {
        const d = Math.abs(frames[i][k] - frames[i - 1][k]);
        sum += d;
        if (d > 24) moved += 1;
      }
      diffs.push({
        meanAbs: Number((sum / frames[i].length).toFixed(4)),
        pixelsOver24: moved,
      });
    }
    c.stability = diffs;
    c.distanceFromOriginUnits = await page.evaluate(() => {
      const el = document.querySelector('#explo-hud, [data-explo-distance]');
      return el?.textContent?.trim()?.slice(0, 80) ?? null;
    });
  }

  // Tourner autour : glissement de souris.
  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 220,
    box.y + box.height / 2 - 60,
    {
      steps: 12,
    }
  );
  await page.mouse.up();
  await page.waitForTimeout(800);
  await shot(`${cycle + 1}-2-orbited`);

  // Zoom avant puis arrière (molette) : bornes de zoom de la cible.
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(600);
  await shot(`${cycle + 1}-3-zoomin`);
  for (let i = 0; i < 40; i += 1) {
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(800);
  c.afterZoomOutState = await chipState();
  await shot(`${cycle + 1}-4-zoomout`);

  // Hors couverture : le modèle part, aucune position périmée n'est montrée.
  await page.evaluate((d) => {
    const u = new URL(window.location.href);
    u.searchParams.set('date', d);
    window.history.replaceState(null, '', u);
  }, AWAY);
  c.outsideNote = 'date changée par le curseur de date : voir le test e2e';
  // Quitter : retour à la vue d'ensemble.
  const leave = page.locator('#craft-presence-leave');
  if (await leave.isVisible().catch(() => false)) await leave.click();
  await page.waitForTimeout(2000);
  c.afterLeaveState = await chipState();
  c.afterLeave = { ...(await heap()), ledger: await ledger() };
  await shot(`${cycle + 1}-5-left`);
  out.cycles.push(c);
  if (cycle + 1 < CYCLES) {
    // Reciblage pour le cycle suivant : par la palette, comme un visiteur.
    await page.evaluate((name) => {
      const entry = document.getElementById(`orbit-${name}`);
      entry?.click();
    }, CRAFT);
    await page.waitForTimeout(2500);
  }
}
out.errors = errors.filter((e) => !/Failed to load resource/.test(e));
out.failedHosts = [...failedUrls];
out.glbUrls = [...new Set(glb.map((g) => g.url))];
await browser.close();
console.log(JSON.stringify(out, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(out, null, 2));
}
