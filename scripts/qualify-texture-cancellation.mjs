/* global console, process, document, localStorage */
/**
 * QUALIFICATION DU TRANSPORT DE TEXTURE ANNULABLE, SUR LES PIXELS (GAL-TEXTURE-CANCELLATION-001).
 *
 * Même vue de Pluton au sol avec le transport annulable (défaut) et sans (`?texture-cancel-off`, l'ancien
 * chargement) : le LOD pose la texture fine par `getLODTexture`, seul chemin qui porte un signal. Une
 * orientation (flipY), un espace de couleur ou des mipmaps différents changeraient l'image ; relevés :
 *  - écart moyen par canal entre les deux images (couleur) ;
 *  - corrélation des niveaux de gris, à comparer à celle du TÉMOIN retourné (une image à l'envers doit
 *    corréler bien moins : le contrôle prouve que la mesure discrimine) ;
 *  - netteté (variance du laplacien), que de mauvais mipmaps ou un flou de filtrage feraient bouger.
 *
 *   node scripts/qualify-texture-cancellation.mjs --origin http://localhost:5282 --profile gpu|software|pixel7
 *
 * Service worker bloqué, imagerie streamée refusée (la base est ce qu'on voit), visites coupées.
 */
import { chromium, devices } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5282').replace(/\/$/, '');
const PROFILE = flag('--profile', 'gpu');
const BODY = 'pluto';
const RADIUS_KM = 1188.3;
const TARGET_RADII = 1.8;

const launchArgs =
  PROFILE === 'gpu'
    ? ['--use-angle=d3d11', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: launchArgs });

async function gray(png, w, h, flip = false) {
  let img = sharp(png).resize(w, h, { fit: 'fill' }).grayscale();
  if (flip) img = img.flip();
  return img.raw().toBuffer();
}
async function means(png) {
  const { channels } = await sharp(png).stats();
  return channels.slice(0, 3).map((c) => c.mean);
}
function correlation(a, b) {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i += 1) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i += 1) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}
async function sharpness(png) {
  const { data, info } = await sharp(png)
    .resize(320, 200, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let y = 1; y < info.height - 1; y += 1)
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const lap =
        4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      sum += lap;
      sum2 += lap * lap;
      n += 1;
    }
  return sum2 / n - (sum / n) ** 2;
}

async function capture(extra) {
  const context = await browser.newContext(
    PROFILE === 'pixel7'
      ? { ...devices['Pixel 7'], serviceWorkers: 'block' }
      : { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }
  );
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let aborted = 0;
  page.on('requestfailed', (r) => {
    if (/\/assets\/textures\//.test(r.url())) aborted += 1;
  });
  const surface = [];
  let chunk = 0;
  page.on('request', (r) => {
    if (/textureCancellation/.test(r.url())) chunk += 1;
  });
  page.on('response', (r) => {
    const m = /pluto_surface_([0-9]+k)[.]jpg/.exec(r.url());
    if (m) surface.push(m[1]);
  });
  await page.route(/WMTS|gibs|eox|trek|\/height-tiles\//i, (route) =>
    route.request().url().startsWith(ORIGIN) &&
    !/\/height-tiles\//i.test(route.request().url())
      ? route.continue()
      : route.abort()
  );
  await page.goto(
    `${ORIGIN}/?debug-surface&mode=explo&body=${BODY}&date=2024-07-01T12:00:00Z${extra ? `&${extra}` : ''}`,
    { timeout: 180_000 }
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  await page.waitForFunction(
    () => document.querySelector('#surface-probe') !== null,
    null,
    { timeout: 60_000 }
  );
  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const altitudeKm = () =>
    page.evaluate(() => {
      const t = (document.getElementById('surface-probe')?.innerText ?? '')
        .split(/\s+/)
        .join(' ');
      const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
      return km === undefined ? null : Number(km);
    });
  const target = (TARGET_RADII - 1) * RADIUS_KM;
  for (let i = 0; i < 200; i += 1) {
    const alt = await altitudeKm();
    if (alt === null) {
      await page.waitForTimeout(200);
      continue;
    }
    const ratio = (alt + RADIUS_KM) / (target + RADIUS_KM);
    if (Math.abs(ratio - 1) < 0.03) break;
    await page.mouse.wheel(
      0,
      (ratio > 1 ? -1 : 1) *
        Math.min(500, Math.max(60, Math.abs(Math.log(ratio)) * 1400))
    );
    await page.waitForTimeout(500);
  }
  // Le palier fin posé (8k, ou 2k sur mobile : plafond du profil) : attendre sa réponse puis laisser le LOD l'appliquer.
  for (
    let i = 0;
    i < 120 && !surface.includes(PROFILE === 'pixel7' ? '2k' : '8k');
    i += 1
  )
    await page.waitForTimeout(250);
  await page.waitForTimeout(6000);
  const clip = {
    x: box.x + box.width * 0.3,
    y: box.y + box.height * 0.3,
    width: box.width * 0.4,
    height: box.height * 0.4,
  };
  const png = await page.screenshot({ clip });
  await context.close();
  return { png, surface: [...new Set(surface)], errors, aborted, chunk };
}

const on = await capture('');
const off = await capture('texture-cancel-off');
const W = 96;
const H = 60;
const gOn = await gray(on.png, W, H);
const gOff = await gray(off.png, W, H);
const gOffFlip = await gray(off.png, W, H, true);
const mOn = await means(on.png);
const mOff = await means(off.png);
const result = {
  profile: PROFILE,
  tiersOn: on.surface,
  tiersOff: off.surface,
  transportChunkLoaded: { on: on.chunk, off: off.chunk },
  meanRgbOn: mOn.map((v) => Number(v.toFixed(1))),
  meanRgbOff: mOff.map((v) => Number(v.toFixed(1))),
  maxMeanDiff: Number(
    Math.max(...mOn.map((v, i) => Math.abs(v - mOff[i]))).toFixed(2)
  ),
  correlation: Number(correlation(gOn, gOff).toFixed(4)),
  correlationFlippedControl: Number(correlation(gOn, gOffFlip).toFixed(4)),
  sharpnessOn: Math.round(await sharpness(on.png)),
  sharpnessOff: Math.round(await sharpness(off.png)),
  pageErrors: [...on.errors, ...off.errors],
};
console.log(JSON.stringify(result, null, 2));
await browser.close();
const ok =
  result.correlation > 0.97 &&
  result.correlation - result.correlationFlippedControl > 0.1 &&
  result.maxMeanDiff < 3 &&
  result.pageErrors.length === 0 &&
  on.surface.length >= 2 &&
  [...on.surface].sort().join() === [...off.surface].sort().join() &&
  on.chunk > 0;
console.log(ok ? 'QUALIFIÉ' : 'ÉCHEC');
process.exit(ok ? 0 : 1);
