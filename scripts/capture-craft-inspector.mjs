/* global console, process, document, localStorage, getComputedStyle, window */
/**
 * CAPTURES DE L'INSPECTION 3D DE CHAQUE ENGIN (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, agent B).
 * Même fenêtre, même lumière (celle de la scène d'inspection), même pose de départ pour chaque engin : une vue
 * d'ensemble (`home`) puis la vue la plus proche permise (`+` jusqu'au plancher). `--variant-dir` sert, pour un
 * modèle dont une variante privée existe, le fichier de la variante à la place de l'original (interception de la
 * requête du fichier, SHA-256 rendu dans le JSON) : mêmes captures, avant et après.
 *
 *   node scripts/capture-craft-inspector.mjs --origin <url> --out <dossier> [--only iss,jwst] [--device "Pixel 7"]
 *     [--variant-dir <dossier> --variant half]   (fichiers `<modèle>.<variante>.glb`)
 *
 * Headless, aucune fenêtre, service worker bloqué, vrai GPU (ou `--software`).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'https://galaxy.adrianguichard.dev').replace(
  /\/$/,
  ''
);
const OUT = resolve(flag('--out', '.cache/asset-001/inspector'));
const DEVICE = flag('--device', '');
const SOFTWARE = args.includes('--software');
const VARIANT_DIR = flag('--variant-dir', '');
const VARIANT = flag('--variant', '');
const LIGHT = flag('--light', ''); // `soleil,ambiante,environnement` : banc d'éclairage seulement (le code lit `globalThis.__craftLight` s'il existe)
const SATELLITES = { iss: 'ISS', hubble: 'HST', terra: 'TERRA', aqua: 'AQUA' };
const FIXTURE = resolve('e2e/satellites.fixture.json');
const TARGETS = {
  iss: 'iss-b',
  jwst: 'jwst-b',
  juno: 'juno-b',
  voyager1: 'voyager-a',
  cassini: 'cassini-huygens-a',
  hubble: 'hubble-a',
  terra: 'terra',
  aqua: 'aqua-b',
  'parker-solar-probe': 'parker-solar-probe',
  rosetta: 'rosetta',
  'osiris-rex': 'osiris-rex',
  'new-horizons': 'new-horizons',
  'exomars-tgo': 'exomars-tgo',
};
const only = flag('--only', '').split(',').filter(Boolean);
const list = Object.keys(TARGETS).filter(
  (t) => !only.length || only.includes(t)
);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-gl=angle', '--use-angle=swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const report = [];
const lin = (c) =>
  (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
/** Contraste WCAG du titre de l'inspection contre ce qui est RÉELLEMENT dessiné derrière lui (médiane des pixels de sa boîte). */
async function titleContrastOf(page, shot) {
  const box = await page.evaluate(() => {
    const e = document.getElementById('craft-title');
    const r = e.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
      color: getComputedStyle(e).color,
    };
  });
  const dpr = (await page.evaluate(() => window.devicePixelRatio)) || 1;
  const { data, info } = await sharp(shot)
    .extract({
      left: Math.max(0, Math.floor(box.x * dpr)),
      top: Math.max(0, Math.floor(box.y * dpr)),
      width: Math.max(1, Math.floor(box.w * dpr)),
      height: Math.max(1, Math.floor(box.h * dpr)),
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ls = [];
  for (let i = 0; i < data.length; i += info.channels)
    ls.push([lum(data[i], data[i + 1], data[i + 2]), i]);
  ls.sort((a, b) => a[0] - b[0]);
  const bgL = ls[Math.floor(ls.length / 2)][0];
  const m = /rgba?\((\d+), (\d+), (\d+)/.exec(box.color);
  const textL = lum(+m[1], +m[2], +m[3]);
  const hi = Math.max(bgL, textL),
    lo = Math.min(bgL, textL);
  return {
    bgLuminance: +bgL.toFixed(3),
    textLuminance: +textL.toFixed(3),
    contrast: +((hi + 0.05) / (lo + 0.05)).toFixed(2),
  };
}
for (const target of list) {
  const modelId = TARGETS[target];
  const context = await browser.newContext({
    serviceWorkers: 'block',
    ...(DEVICE ? devices[DEVICE] : { viewport: { width: 1280, height: 720 } }),
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  if (LIGHT) {
    const [sun, amb, env, tm, ex] = LIGHT.split(',').map(Number);
    await context.addInitScript(
      (l) => {
        globalThis.__craftLight = l;
      },
      {
        sun,
        amb,
        env,
        ...(Number.isFinite(tm) ? { tm } : {}),
        ...(Number.isFinite(ex) ? { ex } : {}),
      }
    );
  }
  let servedSha = null;
  if (VARIANT_DIR && VARIANT) {
    const file = resolve(VARIANT_DIR, `${modelId}.${VARIANT}.glb`);
    if (existsSync(file)) {
      const bytes = readFileSync(file);
      servedSha = createHash('sha256').update(bytes).digest('hex');
      await context.route(
        new RegExp(`/${modelId}(-standalone)?\\.glb(\\?.*)?$`),
        (route) =>
          route.fulfill({
            status: 200,
            body: bytes,
            headers: {
              'content-type': 'model/gltf-binary',
              'access-control-allow-origin': '*',
            },
          })
      );
    }
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    if (SATELLITES[target])
      await page.route('**/satellites/elements.json', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: readFileSync(FIXTURE, 'utf8'),
        })
      );
    await page.goto(
      SATELLITES[target]
        ? `${ORIGIN}/?mode=explo&body=earth&date=2026-11-02T19:00:00Z&debug-satellites`
        : `${ORIGIN}/?body=${target}&mode=explo`,
      { waitUntil: 'domcontentloaded' }
    );
    await page.waitForFunction(
      () => {
        const l = document.getElementById('loader');
        return !l || getComputedStyle(l).display === 'none';
      },
      null,
      { timeout: 90000 }
    );
    if (SATELLITES[target]) {
      await page.locator('#settings-trigger').dispatchEvent('click');
      await page.locator('#settings-tab-scene').click();
      await page.locator('#satellites-toggle').check({ timeout: 40000 });
      await page
        .locator(
          target === 'iss' ? '#satellites-craft' : `#satellites-craft-${target}`
        )
        .click({ timeout: 60000 });
    } else await page.locator('#craft-inspect').click({ timeout: 60000 });
    const view = page.locator('#craft-view');
    await view.waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(
      () =>
        document
          .querySelector('#craft-view')
          ?.getAttribute('data-craft-state') === 'ready',
      null,
      { timeout: 90000 }
    );
    await page.waitForTimeout(1200);
    await page.screenshot({ path: resolve(OUT, `${target}-home.png`) });
    const surface = page.locator('#craft-surface');
    await surface.focus();
    for (let i = 0; i < 40; i += 1) await surface.press('+');
    await page.waitForTimeout(800);
    const shot = await page.screenshot({
      path: resolve(OUT, `${target}-close.png`),
    });
    const titleContrast = await titleContrastOf(page, shot);
    const pose = await view.getAttribute('data-craft-pose');
    report.push({ target, modelId, servedSha, pose, titleContrast, errors });
  } catch (e) {
    report.push({
      target,
      modelId,
      servedSha,
      error: String(e).slice(0, 200),
      errors,
    });
  }
  await context.close();
}
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(
  JSON.stringify(
    report.map((r) => ({
      t: r.target,
      ok: !r.error,
      err: r.error ?? null,
      pose: r.pose,
      titleContrast: r.titleContrast?.contrast,
      sha: r.servedSha?.slice(0, 8) ?? null,
      errors: r.errors.length,
    }))
  )
);
await browser.close();
