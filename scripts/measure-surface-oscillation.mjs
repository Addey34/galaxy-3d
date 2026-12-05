/* global console, process, document, localStorage, URL */
/**
 * LA CONTINUITÉ D'UNE SURFACE PENDANT UN VA-ET-VIENT DE LA CAMÉRA (GAL-SURFACE-CONTINUITY-002).
 *
 * Un corps, une date fixe, des cycles « reculer jusqu'à D_loin, revenir à D_près » à la molette. Relevé,
 * dans un vrai navigateur, par cycle :
 *   - les requêtes redemandées : même URL demandée une seconde fois après la première (texture de base
 *     libérée puis retéléchargée, carreaux détruits puis redemandés) ; c'est ce que la retenue supprime ;
 *   - les requêtes annulées et échouées (hôtes autres que l'origine) ;
 *   - la netteté de l'image PEINTE (variance du laplacien) à la station « près », rapportée à la première
 *     station : un retour de texture lointaine la fait chuter, ce qu'aucun compteur ne montre ;
 *   - le temps de retour à une scène posée à la station « près » (plus rien en vol).
 *
 * Deux régimes : `--mode boundary` oscille de part et d'autre de la frontière du palier de texture
 * (2,5 rayons, jitter de la molette), `--mode far` va et vient entre l'intérieur du moteur de tuiles
 * et bien au-delà de sa frontière de sortie.
 *
 * Conditions : VRAI GPU (`--use-angle=d3d11`, `--software` pour s'en passer), fenêtre 1280 × 800, visites
 * coupées, date fixe. Un tirage par exécution : `--repeat 3` pour la dispersion. PAS un chiffre de
 * téléphone. L'A/B se fait sur le MÊME script et deux serveurs (`vite --port`), l'un sur `main`, l'autre
 * sur la branche, lancés l'un après l'autre.
 *
 *   node scripts/measure-surface-oscillation.mjs --origin http://localhost:5273 --body earth --place Rome
 *   node scripts/measure-surface-oscillation.mjs --origin <url> --body moon --mode far --cycles 4 --json x.json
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
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const BODY = flag('--body', 'earth');
const PLACE = flag('--place', null);
const MODE = flag('--mode', 'boundary');
const CYCLES = Number(flag('--cycles', '4'));
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
// Palier de qualité forcé (`--quality low|medium|high`) : les budgets de carreaux et de rétention en dépendent.
const QUALITY = flag('--quality', null);
const DATE = '2024-07-01T12:00:00Z';
const RADIUS_KM =
  { earth: 6371, moon: 1737.4, mars: 3389.5, ganymede: 2631.2 }[BODY] ?? 6371;
const ORIGIN_HOST = new URL(ORIGIN).host;

// Distances en RAYONS depuis le centre ; l'altitude lue dans la sonde est en km au-dessus de la surface.
const STATIONS =
  MODE === 'far'
    ? { near: 1.15, far: 11 }
    : { near: 2.3, far: 3.1, jitter: [2.4, 2.75] };

async function sharpness(png) {
  const { data, info } = await sharp(png)
    .resize(320, 200, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const lap =
        4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      sum += lap;
      sum2 += lap * lap;
      n += 1;
    }
  }
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
await context.addInitScript((QUALITY) => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', 'en');
  if (QUALITY) localStorage.setItem('ssv-quality', QUALITY);
}, QUALITY);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');

/** Toutes les requêtes utiles : textures, tuiles, hauteurs. Les autres (code, balise) ne comptent pas. */
let net = { urls: new Map(), aborted: 0, failed: 0, fromCache: 0 };
/** Toute URL déjà demandée depuis la station de référence : une seconde demande dans un autre cycle est un RETÉLÉCHARGEMENT. */
const seen = new Set();
const kindOf = (url) => {
  const u = new URL(url);
  return `${u.host}${u.pathname.split('/').slice(0, 3).join('/')}`;
};
const fresh = () => ({ urls: new Map(), aborted: 0, failed: 0, fromCache: 0 });
const interesting = (url) =>
  /\/textures\/|\.(jpg|jpeg|png|hgt)(\?|$)|WMTS|gibs|trek|eox|height-tiles/i.test(
    url
  ) && !url.includes('cloudflareinsights');
page.on('request', (request) => {
  const url = request.url();
  if (!interesting(url)) return;
  net.urls.set(url, (net.urls.get(url) ?? 0) + 1);
});
page.on('requestfailed', (request) => {
  const url = request.url();
  if (!interesting(url)) return;
  if ((request.failure()?.errorText ?? '').includes('ABORTED'))
    net.aborted += 1;
  else net.failed += 1;
});
cdp.on('Network.requestServedFromCache', () => {
  net.fromCache += 1;
});

await page.goto(
  `${ORIGIN}/?debug-surface&mode=explo&body=${BODY}&date=${DATE}`,
  { timeout: 180_000 }
);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForFunction(
  () => document.querySelector('#surface-probe') !== null,
  null,
  { timeout: 60_000 }
);
await page.waitForFunction(
  () =>
    document.querySelector('canvas')?.dataset['sceneMoving'] !== '1' &&
    document.querySelector('canvas')?.dataset['texturesLoading'] === '0',
  null,
  { timeout: 120_000 }
);

if (PLACE) {
  for (let pick = 1; pick <= 3; pick += 1) {
    await page.locator('#body-search-trigger').click();
    await page.locator('#palette-input').fill(PLACE);
    await page
      .locator('#palette-hit-0')
      .filter({ hasText: PLACE })
      .waitFor({ timeout: 15_000 });
    await page.locator('#palette-hit-0').click();
    await page.bringToFront();
    const ok = await page
      .waitForFunction(
        () => {
          const t = (document.getElementById('surface-probe')?.innerText ?? '')
            .split(/\s+/)
            .join(' ');
          const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
          return km !== undefined && Number(km) < 200_000;
        },
        null,
        { timeout: 12_000 }
      )
      .then(
        () => true,
        () => false
      );
    if (ok) break;
  }
}

const box = await page.locator('canvas').first().boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
const clip = {
  x: box.x + box.width * 0.25,
  y: box.y + box.height * 0.25,
  width: box.width * 0.5,
  height: box.height * 0.5,
};

const altitudeKm = () =>
  page.evaluate(() => {
    const t = (document.getElementById('surface-probe')?.innerText ?? '')
      .split(/\s+/)
      .join(' ');
    const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
    return km === undefined ? null : Number(km);
  });

/** Amène la caméra à `radii` rayons du centre : molette proportionnelle à l'écart, jamais plus de 80 crans. */
async function goTo(radii) {
  const target = (radii - 1) * RADIUS_KM;
  for (let i = 0; i < 80; i += 1) {
    const alt = await altitudeKm();
    if (alt === null) break;
    const ratio = (alt + RADIUS_KM) / (target + RADIUS_KM);
    if (Math.abs(ratio - 1) < 0.03) return;
    // Un cran de molette change la distance d'environ 15 % : on le dose sur l'écart.
    const sign = ratio > 1 ? -1 : 1;
    const amount = Math.min(
      2000,
      Math.max(60, Math.abs(Math.log(ratio)) * 1200)
    );
    await page.mouse.wheel(0, sign * amount);
    await page.waitForTimeout(120);
  }
}

async function calm(timeoutMs = 30_000) {
  const started = Date.now();
  const ok = await page
    .waitForFunction(
      () => {
        const c = document.querySelector('canvas');
        return c?.dataset['surfaceBusy'] === '0' ||
          c?.dataset['surfaceBusy'] === undefined
          ? c?.dataset['texturesLoading'] === '0'
          : false;
      },
      null,
      { timeout: timeoutMs, polling: 150 }
    )
    .then(
      () => true,
      () => false
    );
  await page.waitForTimeout(400);
  return { calm: ok, ms: Date.now() - started };
}

const stationSharpness = async () => sharpness(await page.screenshot({ clip }));

// Station de référence : on descend une fois, on laisse tout se poser, on mesure.
await goTo(STATIONS.near);
const first = await calm();
const reference = await stationSharpness();
for (const url of net.urls.keys()) seen.add(url);
net = fresh();

const cycles = [];
for (let c = 0; c < CYCLES; c += 1) {
  net = fresh();
  if (MODE === 'far') {
    await goTo(STATIONS.far);
    await page.waitForTimeout(800);
  } else {
    // Le jitter d'une molette : plusieurs allers-retours courts autour de la frontière du palier.
    for (let j = 0; j < 4; j += 1) {
      await goTo(STATIONS.jitter[1]);
      await page.waitForTimeout(500);
      await goTo(STATIONS.jitter[0]);
      await page.waitForTimeout(500);
    }
    await goTo(STATIONS.far);
    await page.waitForTimeout(800);
  }
  await goTo(STATIONS.near);
  const back = await calm();
  const sharp = await stationSharpness();
  let total = 0;
  let repeated = 0;
  for (const count of net.urls.values()) {
    total += count;
    repeated += Math.max(0, count - 1);
  }
  let reRequested = 0;
  const kinds = {};
  for (const url of net.urls.keys()) {
    if (seen.has(url)) reRequested += 1;
    seen.add(url);
    kinds[kindOf(url)] = (kinds[kindOf(url)] ?? 0) + 1;
  }
  cycles.push({
    cycle: c + 1,
    reRequestedFromEarlier: reRequested,
    kinds,
    requests: total,
    uniqueUrls: net.urls.size,
    repeatedRequests: repeated,
    aborted: net.aborted,
    failed: net.failed,
    fromCache: net.fromCache,
    settleMs: back.ms,
    calm: back.calm,
    sharpnessRatio: Number((sharp / reference).toFixed(3)),
  });
}

const result = {
  origin: ORIGIN,
  body: BODY,
  mode: MODE,
  place: PLACE,
  date: DATE,
  firstSettle: first,
  referenceSharpness: Math.round(reference),
  cycles,
  totals: {
    requests: cycles.reduce((s, x) => s + x.requests, 0),
    repeatedRequests: cycles.reduce((s, x) => s + x.repeatedRequests, 0),
    reRequestedFromEarlier: cycles.reduce(
      (s, x) => s + x.reRequestedFromEarlier,
      0
    ),
    aborted: cycles.reduce((s, x) => s + x.aborted, 0),
    failed: cycles.reduce((s, x) => s + x.failed, 0),
    minSharpnessRatio: Math.min(...cycles.map((x) => x.sharpnessRatio)),
    maxSettleMs: Math.max(...cycles.map((x) => x.settleMs)),
  },
};
console.log(JSON.stringify(result, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(result, null, 2));
}
await browser.close();
void ORIGIN_HOST;
