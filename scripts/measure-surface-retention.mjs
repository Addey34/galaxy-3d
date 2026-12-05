/* global console, process, document, localStorage, URL, window */
/**
 * LA RÉTENTION DES CARREAUX DANS UN VRAI NAVIGATEUR (GAL-SURFACE-CONTINUITY-002, AC5).
 *
 * Plusieurs cycles sur un corps (Terre, Rome par défaut), chacun à trois stations :
 *   - `band` : entre la frontière de sortie du moteur (7,2 rayons) et celle où le panneau le détache
 *     (8 rayons, `SURFACE_PANEL_LOAD_RADII`) : le moteur suspend et RETIENT les carreaux ;
 *   - `band-expired` : toujours dans la bande, après `RETAIN_MS` (45 s) : ils doivent être libérés ;
 *   - `detached` : au-delà de 8 rayons, le panneau détache le moteur : tout est libéré tout de suite.
 * Un aller-retour court dans la bande (`short`) mesure aussi ce que la rétention évite : les requêtes
 * du retour.
 *
 * Trois sources, jamais confondues :
 *   - ESTIMATION du cache : `window.__surfaceRetained` (`?debug-surface`), nombre de carreaux retenus
 *     et octets estimés (RGBA + mipmaps) ;
 *   - PILOTE : le registre d'allocations de `?debug-perf` (`core/gpuLedger.ts`), les octets que
 *     l'application a DEMANDÉS à WebGL et n'a pas libérés, textures vivantes comprises. Ce n'est PAS la
 *     mémoire vidéo physique (le navigateur n'en donne pas par page) ;
 *   - TAS JS : `Runtime.getHeapUsage` après un ramasse-miettes forcé.
 *
 *   node scripts/measure-surface-retention.mjs --origin http://localhost:5273 --body earth --place Rome --cycles 3 --json x.json
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const BODY = flag('--body', 'earth');
const PLACE = flag('--place', null);
const CYCLES = Number(flag('--cycles', '3'));
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
// Palier de qualité forcé (`--quality low|medium|high`) : les budgets de carreaux et de rétention en dépendent.
const QUALITY = flag('--quality', null);
const DATE = '2024-07-01T12:00:00Z';
const RADIUS_KM = { earth: 6371, moon: 1737.4, mars: 3389.5 }[BODY] ?? 6371;
const ORIGIN_HOST = new URL(ORIGIN).host;
/** RETAIN_MS de `PlanetarySurfaceEngine`, plus une marge : l'expiration se juge à une passe de mise à jour. */
const WAIT_EXPIRY_MS = 50_000;
const STATIONS = { near: 1.15, band: 7.6, beyond: 10 };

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
  `${ORIGIN}/?debug-surface&debug-perf&mode=explo&body=${BODY}&date=${DATE}`,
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

async function sample(label) {
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = await cdp.send('Runtime.getHeapUsage');
  const data = await page.evaluate(() => {
    const snap = window.perfProbe?.snapshot?.();
    const retained = window.__surfaceRetained ?? null;
    const reasons = {};
    for (const e of window.__tileLog ?? [])
      reasons[e.reason] = (reasons[e.reason] ?? 0) + 1;
    return {
      reasons,
      retained,
      driverTotal: snap?.driver?.total ?? null,
      driverTextures: snap?.driver?.textures ?? null,
      sceneTextures: snap?.textures ?? null,
    };
  });
  return {
    label,
    retainedTiles: Object.values(data.retained ?? {}).reduce(
      (n, e) => n + e.count,
      0
    ),
    retainedByEngine: Object.fromEntries(
      Object.values(data.retained ?? {})
        .filter((e) => e.count > 0)
        .map((e) => [e.tileset ?? '(détaché)', e.count])
    ),
    retainedEstimatedMiB: Number(
      (
        Object.values(data.retained ?? {}).reduce(
          (n, e) => n + e.estimatedBytes,
          0
        ) / 1048576
      ).toFixed(2)
    ),
    driverTextureLive: data.driverTextures?.live ?? null,
    driverTextureMiB:
      data.driverTextures === null
        ? null
        : Number((data.driverTextures.bytes / 1048576).toFixed(1)),
    driverTotalMiB:
      data.driverTotal === null
        ? null
        : Number((data.driverTotal / 1048576).toFixed(1)),
    jsHeapMiB: Number((heap.usedSize / 1048576).toFixed(1)),
    releases: data.reasons,
  };
}

await goTo(STATIONS.near);
const first = await calm();
const baseline = await sample('near-reference');
net = fresh();

const cycles = [];
for (let c = 0; c < CYCLES; c += 1) {
  const steps = {};
  // 1. Un aller-retour COURT dans la bande : ce que la rétention évite.
  net = fresh();
  await goTo(STATIONS.band);
  await page.waitForTimeout(1500);
  steps.band = await sample('band');
  await goTo(STATIONS.near);
  const shortBack = await calm();
  steps.shortReturn = {
    ...(await sample('short-return')),
    requests: net.urls.size,
    settleMs: shortBack.ms,
  };

  // 2. Rester dans la bande au-delà de la rétention : libération par EXPIRATION.
  await goTo(STATIONS.band);
  await page.waitForTimeout(1500);
  steps.bandBefore = await sample('band-before-expiry');
  await page.waitForTimeout(WAIT_EXPIRY_MS);
  steps.bandExpired = await sample('band-expired');
  net = fresh();
  await goTo(STATIONS.near);
  const afterExpiry = await calm();
  steps.returnAfterExpiry = {
    ...(await sample('return-after-expiry')),
    requests: net.urls.size,
    settleMs: afterExpiry.ms,
  };

  // 3. Au-delà de 8 rayons : le panneau détache le moteur, tout est libéré tout de suite. Depuis la bande,
  // tuiles retenues : la libération se lit sur le pilote entre les deux stations.
  await goTo(STATIONS.near);
  await calm();
  await goTo(STATIONS.band);
  await page.waitForTimeout(3000);
  steps.bandHeld = await sample('band-held-before-detach');
  await goTo(STATIONS.beyond);
  await page.waitForTimeout(2500);
  steps.detached = await sample('detached');
  net = fresh();
  await goTo(STATIONS.near);
  const afterDetach = await calm();
  steps.returnAfterDetach = {
    ...(await sample('return-after-detach')),
    requests: net.urls.size,
    settleMs: afterDetach.ms,
  };
  cycles.push({ cycle: c + 1, ...steps });
}

const result = {
  origin: ORIGIN,
  body: BODY,
  place: PLACE,
  date: DATE,
  retentionMs: 45_000,
  waitedForExpiryMs: WAIT_EXPIRY_MS,
  firstSettle: first,
  baseline,
  cycles,
};
console.log(JSON.stringify(result, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(result, null, 2));
}
await browser.close();
void ORIGIN_HOST;
