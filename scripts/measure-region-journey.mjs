/* global console, process, document, localStorage, performance, requestAnimationFrame, setTimeout */
/**
 * LES PARCOURS D'UNE RÉGION CUITE, AVEC LES VRAIS OCTETS (GAL-REGIONAL-EXPLORATION-001).
 *
 * Contrairement aux specs e2e (tuiles de test), ce banc sert les tuiles RÉELLEMENT cuites de
 * `.cache/galaxy-data/` à l'adresse de l'origine de production (interception, aucune publication) et
 * laisse la base (Trek) venir du réseau. Parcours, chacun avec ses relevés :
 *   approche   : descente par crans vers un repère nommé de la région ; niveau, résolution annoncée,
 *                carreaux voulus/posés, requêtes de région (nombre, octets), images/s, tas JS
 *   latéral    : glissement à basse altitude : nouvelles tuiles, retour de la base hors emprise
 *   changement : changement de cible rapide (recherche d'un autre lieu, ici le repère `--other`)
 *   remontée   : remontée jusqu'à la base : la région n'est plus annoncée, plus aucune requête
 *   sans-service : la région répond 404 (état « avant ») : mêmes pose et capture, pour comparer
 * Options : --only <id> --place <nom> --other <nom> --device "Pixel 7" --cpu 4 --kbps 800 --out <dossier>
 *           --mode serve|absent --software.
 * Résultat : JSON sur la sortie standard et captures PNG dans `--out` (reports/region-journey/…).
 * Pas un chiffre de téléphone : PC, un tirage ; lancer plusieurs fois pour la dispersion.
 * Prérequis : un serveur de l'application (vite dev ou preview) sur `--origin` (5273 par défaut).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, devices } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ROOT = resolve(import.meta.dirname, '..');
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const ID = flag('--only', null);
const PLACE = flag('--place', null);
const OTHER = flag('--other', null);
const DEVICE = flag('--device', null);
const CPU = Number(flag('--cpu', '1'));
const KBPS = Number(flag('--kbps', '0'));
const MODE = flag('--mode', 'serve');
const STEPS = Number(flag('--steps', '14'));
const SOFTWARE = args.includes('--software');
const OUT = resolve(ROOT, flag('--out', `reports/region-journey/${ID}`));
const DATE = flag('--date', '2026-09-24T12:00:00Z');
const SHOTS_ONLY = args.includes('--shots-only');
const SCAN = args.includes('--scan');
if (!ID || !PLACE) {
  console.error(
    'usage : --only <id> --place <nom du gazetteer dans la région>'
  );
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const fiche = JSON.parse(
  readFileSync(join(ROOT, `src/registry/products/tilesets/${ID}.json`), 'utf8')
);
const hash = /\/imagery\/[^/]+\/([0-9a-f]{12})\//.exec(
  fiche.service.template
)[1];
const body = fiche.body;
const LOCAL = join(ROOT, '.cache/galaxy-data/assets/imagery', ID, hash);

async function main() {
  const browser = await chromium.launch({
    args: SOFTWARE
      ? ['--use-gl=swiftshader', '--ignore-gpu-blocklist']
      : [
          '--use-angle=d3d11',
          '--ignore-gpu-blocklist',
          '--enable-gpu-rasterization',
        ],
  });
  const context = await browser.newContext(
    DEVICE ? { ...devices[DEVICE] } : { viewport: { width: 1280, height: 800 } }
  );
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

  const region = { requests: 0, bytes: 0, missing: 0, byLevel: {} };
  await page.route(
    `**/galaxy-data.adrianguichard.dev/assets/imagery/${ID}/**`,
    async (route) => {
      const m = /\/imagery\/[^/]+\/([0-9a-f]+)\/(.*)$/.exec(
        route.request().url()
      );
      if (KBPS > 0) await new Promise((r) => setTimeout(r, 250));
      const file = m && m[1] === hash ? join(LOCAL, m[2]) : null;
      if (MODE !== 'serve' || !file || !existsSync(file)) {
        region.missing += 1;
        return route.fulfill({
          status: 404,
          headers: { 'access-control-allow-origin': '*' },
          body: '',
        });
      }
      const bytes = readFileSync(file);
      if (KBPS > 0)
        await new Promise((r) => setTimeout(r, (bytes.length * 8) / KBPS));
      region.requests += 1;
      region.bytes += bytes.length;
      const level = /\/galaxy-eq2x1\/(\d+)\//.exec(m[2])?.[1];
      region.byLevel[level] = (region.byLevel[level] ?? 0) + 1;
      return route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        headers: {
          'access-control-allow-origin': '*',
          'cache-control': 'public, max-age=31536000, immutable',
        },
        body: bytes,
      });
    }
  );

  const state = () =>
    page.evaluate(() => {
      const badge = document.getElementById('surface-imagery');
      return {
        visible: !!badge && !badge.hidden,
        level: badge?.dataset.level ?? null,
        requested: badge?.dataset.requested ?? null,
        painted: badge?.dataset.painted ?? null,
        headline:
          document.querySelector('#surface-imagery .si-headline')
            ?.textContent ?? null,
        credit:
          document.querySelector('#surface-imagery .si-credit')?.textContent ??
          null,
      };
    });
  /** Images par seconde sur ~1,5 s (rAF) et tas JS (Mio). */
  const fps = async () => {
    const f = await page.evaluate(
      () =>
        new Promise((resolveFps) => {
          let n = 0;
          const t0 = performance.now();
          const tick = () => {
            n += 1;
            if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
            else resolveFps((n * 1000) / (performance.now() - t0));
          };
          requestAnimationFrame(tick);
        })
    );
    const metrics = (await cdp.send('Performance.getMetrics')).metrics;
    const heap = metrics.find((x) => x.name === 'JSHeapUsedSize')?.value ?? 0;
    return {
      fps: Math.round(f * 10) / 10,
      heapMiB: Math.round(heap / 1048576),
    };
  };
  const shot = async (name) => {
    // Les surcouches de débogage et la fiche masquées (par le CSSOM) : la comparaison montre le sol.
    await page.evaluate(() => {
      for (const id of ['surface-probe', 'info-panel', 'body-info'])
        document.getElementById(id)?.style.setProperty('visibility', 'hidden');
      for (const el of document.querySelectorAll(
        '[class*="info-card"], .body-info'
      ))
        el.style.setProperty('visibility', 'hidden');
    });
    await page.screenshot({ path: join(OUT, `${name}.png`) });
  };
  const wheel = async (dy, times, settle = 700) => {
    for (let i = 0; i < times; i += 1) {
      await page.mouse.wheel(0, dy);
      await page.waitForTimeout(settle);
    }
  };
  const quiet = () =>
    page.waitForFunction(
      () =>
        document.querySelector('canvas')?.dataset.sceneMoving !== '1' &&
        document.querySelector('canvas')?.dataset.texturesLoading === '0',
      null,
      { timeout: 120_000 }
    );

  const out = {
    id: ID,
    place: PLACE,
    mode: MODE,
    device: DEVICE,
    cpu: CPU,
    kbps: KBPS,
    software: SOFTWARE,
  };
  const t0 = Date.now();
  await page.goto(
    `${ORIGIN}/?debug-surface&mode=explo&body=${body}&place=${encodeURIComponent(PLACE)}&date=${DATE}`,
    { timeout: 180_000 }
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  await page.waitForFunction(
    (p) => document.querySelector('canvas')?.dataset.searchFocus?.startsWith(p),
    PLACE,
    { timeout: 120_000 }
  );
  await quiet();
  out.bootMs = Date.now() - t0;
  if (SCAN) {
    // Cherche, sur un jour de la planète, l'instant où le sol de la région est éclairé : luminosité moyenne.
    const base = Date.parse(DATE);
    let best = { lum: -1, date: DATE };
    for (let k = 0; k < Number(flag('--scan-steps', '12')); k += 1) {
      const date = new Date(
        base + k * Number(flag('--scan-hours', '2.5')) * 3_600_000
      )
        .toISOString()
        .replace('.000Z', 'Z');
      await page.goto(
        `${ORIGIN}/?debug-surface&mode=explo&body=${body}&place=${encodeURIComponent(PLACE)}&date=${date}`
      );
      await page
        .locator('#loader')
        .waitFor({ state: 'hidden', timeout: 120_000 });
      await quiet().catch(() => {});
      for (let i = 0; i < 10; i += 1) await wheel(-1500, 1, 300);
      await quiet().catch(() => {});
      const { data } = await sharp(await page.screenshot())
        .resize(64, 40)
        .grayscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const lum = data.reduce((a, b) => a + b, 0) / data.length;
      if (lum > best.lum) best = { lum, date };
    }
    console.log(
      JSON.stringify({
        id: ID,
        bestDate: best.date,
        luminance: Math.round(best.lum),
      })
    );
    await browser.close();
    return;
  }
  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

  // APPROCHE
  const approach = [];
  for (let step = 0; step < STEPS; step += 1) {
    await wheel(-1500, 1, 900);
    await quiet().catch(() => {});
    const s = await state();
    approach.push({
      step,
      ...s,
      regionRequests: region.requests,
      regionBytes: region.bytes,
      ...(step % 3 === 2 ? await fps() : {}),
    });
  }
  await shot('approach-deep');
  out.approach = approach;
  const reached = approach.filter((a) => a.credit && a.credit.length).at(-1);
  out.deepest = reached
    ? {
        level: reached.level,
        headline: reached.headline,
        credit: reached.credit,
      }
    : null;
  out.afterApproach = { ...region, perf: await fps() };

  if (SHOTS_ONLY) {
    out.deepest = approach.at(-1);
    writeFileSync(join(OUT, 'journey.json'), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out.deepest));
    await browser.close();
    return;
  }

  // LATÉRAL : un glissement, puis un autre, jusqu'à sortir de l'emprise si possible
  const lateral = [];
  for (let k = 0; k < 6; k += 1) {
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, {
      steps: 12,
    });
    await page.mouse.up();
    await quiet().catch(() => {});
    const s = await state();
    lateral.push({
      k,
      headline: s.headline,
      painted: s.painted,
      requested: s.requested,
      regionRequests: region.requests,
    });
  }
  await shot('lateral-end');
  out.lateral = lateral;

  // REMONTÉE
  const ascent = [];
  for (let step = 0; step < 24; step += 1) {
    await wheel(1800, 1, 500);
    const s = await state();
    ascent.push({
      step,
      visible: s.visible,
      level: s.level,
      headline: s.headline,
    });
    if (!s.visible) break;
  }
  out.ascent = ascent;
  const mark = region.requests;
  await page.waitForTimeout(3000);
  out.requestsAfterAscent = region.requests - mark;
  // RE-DESCENTE : mêmes crans ; les requêtes de région qui s'ajoutent disent ce qui n'a PAS été retenu
  const beforeRe = { requests: region.requests, bytes: region.bytes };
  const reApproach = [];
  for (let step = 0; step < STEPS; step += 1) {
    await wheel(-1500, 1, 900);
    await quiet().catch(() => {});
    const s = await state();
    reApproach.push({
      step,
      level: s.level,
      painted: s.painted,
      requested: s.requested,
    });
  }
  out.reApproach = {
    newRegionRequests: region.requests - beforeRe.requests,
    newRegionBytes: region.bytes - beforeRe.bytes,
    last: reApproach.at(-1),
  };

  // CHANGEMENT DE CIBLE RAPIDE
  if (OTHER) {
    const before = region.requests;
    const t1 = Date.now();
    await page.locator('#body-search-trigger').click();
    await page.locator('#palette-input').fill(OTHER);
    await page
      .locator('#palette-hit-0')
      .filter({ hasText: OTHER })
      .waitFor({ timeout: 15_000 });
    await page.locator('#palette-hit-0').click();
    await page.waitForFunction(
      (p) =>
        document.querySelector('canvas')?.dataset.searchFocus?.startsWith(p),
      OTHER,
      { timeout: 120_000 }
    );
    await quiet().catch(() => {});
    out.targetChange = {
      ms: Date.now() - t1,
      newRegionRequests: region.requests - before,
      ...(await state()),
    };
    await shot('after-target-change');
  }

  out.total = { ...region, finalPerf: await fps() };
  writeFileSync(join(OUT, 'journey.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out));
  await browser.close();
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
