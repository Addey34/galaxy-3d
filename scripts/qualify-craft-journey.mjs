/* global console, process, document, localStorage, window, URL */
/**
 * QUALIFICATION DU PARCOURS IMMERSIF D'UN ENGIN (GAL-SPACECRAFT-EXPLORATION-001, finalisation CTO).
 *
 * Pour UN engin (sonde du registre ou `iss`), dans un navigateur réel, rejoue le parcours d'un visiteur et
 * relève des CHIFFRES (jamais un jugement à l'œil) :
 *   1. approcher, modèle posé, distance d'arrivée en rayons de présentation ;
 *   2. rotation réelle autour de l'engin (la distance ne bouge pas, l'image change) ;
 *   3. zoom avant jusqu'à la limite autorisée, plancher atteint, STABILITÉ de l'image à cette limite ;
 *   4. zoom arrière vers l'environnement : continuité repère / modèle aux deux sens (jamais « ni l'un ni l'autre ») ;
 *   5. suivi pendant le déplacement (et accéléré dans le temps) : la distance à l'engin tient, l'image est calme ;
 *   6. transition Éducatif <-> Explo : l'engin reste suivi, le modèle posé ;
 *   7. changement de cible PENDANT le chargement (réseau bridé) : plus de fichier, plus de modèle, plus de chargement actif ;
 *   8. retour vers un corps planétaire : repère rendu, aucune ressource gardée ;
 *   9. rafale de changements de cible : jamais plus de chargements simultanés que la porte n'en permet.
 *
 * Les lectures de la session viennent de `window.__craftPresence.snapshot()` (publié avec `?debug-perf`),
 * l'état du repère de `#spacecraft-overlay[data-suppressed]`, les ressources de `window.perfProbe` (octets
 * DEMANDÉS à WebGL, pas la VRAM). Rien de tout cela n'existe en usage normal.
 *
 *   node scripts/qualify-craft-journey.mjs --origin http://localhost:5281 --craft voyager1 \
 *        --shots reports/craft-journey --json reports/craft-journey/voyager1.json
 *
 * `--software` rendu logiciel, `--cpu N` frein CPU, `--slow-kbps N` réseau bridé pour la scène 7 (1200 par défaut).
 * `--fixture <fichier>` : éléments de satellites servis à la place du réseau (pour `--craft iss`).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5281').replace(/\/$/, '');
const CRAFT = flag('--craft', 'voyager1');
const CPU = Number(flag('--cpu', '1'));
const SLOW_KBPS = Number(flag('--slow-kbps', '1200'));
const SOFTWARE = args.includes('--software');
const SHOTS = flag('--shots', null);
const JSON_OUT = flag('--json', null);
const FIXTURE = flag('--fixture', 'e2e/satellites.fixture.json');
const IS_ISS = CRAFT === 'iss';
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
  iss: '2026-11-02T19:00:00Z',
};
const DATE = flag('--date', DATES[CRAFT] ?? '2024-07-01T12:00:00Z');
const OTHERS = ['juno', 'jwst', 'voyager1', 'new-horizons'].filter(
  (n) => n !== CRAFT
);

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
// Service worker bloqué : ses requêtes passeraient à côté de l'interception du fichier des satellites (build de production).
const context = await browser.newContext({
  serviceWorkers: 'block',
  viewport: { width: 1280, height: 800 },
});
await context.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', 'en');
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (
    m.type() === 'error' &&
    !/cloudflareinsights|favicon|Failed to load resource/i.test(m.text())
  )
    errors.push(`console: ${m.text()}`);
});
const glb = [];
page.on('request', (r) => {
  if (/\.glb(\?|$)/.test(r.url())) glb.push(r.url());
});
if (IS_ISS) {
  const text = readFileSync(resolve(FIXTURE), 'utf8');
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: text,
    })
  );
}

// ---- lectures
const snap = () =>
  page.evaluate(() => window.__craftPresence?.snapshot?.() ?? null);
const geometries = () =>
  page.evaluate(
    () => window.perfProbe?.snapshot?.()?.geometries?.count ?? null
  );
const chip = () =>
  page.evaluate(
    () => document.getElementById('craft-presence-chip')?.dataset.state ?? null
  );
const markerSuppressed = () =>
  page.evaluate(
    () =>
      document.getElementById('spacecraft-overlay')?.dataset.suppressed ?? ''
  );
const sleep = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(resolve(SHOTS), { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${CRAFT}-${name}.png`) });
};
const waitFor = async (fn, timeout = 60_000, every = 100) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const value = await fn();
    if (value) return value;
    await sleep(every);
  }
  return null;
};
const canvasBox = () => page.locator('canvas').first().boundingBox();
/** N images de la région centrale, à intervalle fixe : écart moyen et pixels qui changent d'une prise à la suivante. */
async function stability(count = 5, every = 250) {
  const box = await canvasBox();
  const clip = {
    x: box.x + box.width * 0.3,
    y: box.y + box.height * 0.25,
    width: box.width * 0.4,
    height: box.height * 0.5,
  };
  const frames = [];
  for (let i = 0; i < count; i += 1) {
    const png = await page.screenshot({ clip });
    frames.push(await sharp(png).grayscale().raw().toBuffer());
    await sleep(every);
  }
  const diffs = [];
  for (let i = 1; i < frames.length; i += 1) {
    let moved = 0;
    for (let k = 0; k < frames[i].length; k += 1)
      if (Math.abs(frames[i][k] - frames[i - 1][k]) > 24) moved += 1;
    diffs.push(moved);
  }
  return { pixelsOver24: diffs, max: Math.max(...diffs) };
}
/**
 * La GIGUE du centre de l'engin à l'écran : N relevés à intervalle court, d'après la projection de la dernière
 * image dessinée. Une caméra qui suit exactement l'engin le garde au même pixel : l'écart maximal est la mesure
 * de stabilité, sans le mouvement légitime du fond (la Terre défile sous l'ISS).
 */
async function centerJitter(count = 50, every = 40) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < count; i += 1) {
    const s = await snap();
    if (s?.screen) {
      xs.push(s.screen.x);
      ys.push(s.screen.y);
    }
    await sleep(every);
  }
  const span = (a) => (a.length ? Math.max(...a) - Math.min(...a) : null);
  return {
    samples: xs.length,
    spanXpx: span(xs) === null ? null : Number(span(xs).toFixed(3)),
    spanYpx: span(ys) === null ? null : Number(span(ys).toFixed(3)),
  };
}
async function imageDifference(a, b) {
  let moved = 0;
  for (let k = 0; k < a.length; k += 1)
    if (Math.abs(a[k] - b[k]) > 24) moved += 1;
  return moved;
}
const grab = async () => {
  const box = await canvasBox();
  return sharp(
    await page.screenshot({
      clip: {
        x: box.x + box.width * 0.2,
        y: box.y + box.height * 0.15,
        width: box.width * 0.6,
        height: box.height * 0.7,
      },
    })
  )
    .grayscale()
    .raw()
    .toBuffer();
};

// ---- amorçage
async function openIssCard() {
  if (!(await page.locator('#satellite-search').isVisible())) {
    await page.locator('#settings-trigger').dispatchEvent('click');
    await page.locator('#settings-tab-scene').click();
  }
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await page
    .locator('#satellite-card')
    .waitFor({ state: 'visible', timeout: 8000 })
    .catch(async (error) => {
      console.error(
        'DEBUG card',
        JSON.stringify(
          await page.evaluate(() => ({
            toggle: document.getElementById('satellites-toggle')?.checked,
            markers:
              document.getElementById('satellite-overlay')?.dataset.markers,
            value: document.getElementById('satellite-search')?.value,
            options: document.getElementById('satellite-search-options')
              ?.children.length,
            rowHidden: document.getElementById('satellite-search-row')?.hidden,
            date: new URL(window.location.href).searchParams.get('date'),
            clock: document.getElementById('clock-display')?.textContent,
          }))
        )
      );
      throw error;
    });
}
async function boot() {
  const url = IS_ISS
    ? `${ORIGIN}/?debug-perf&debug-satellites&mode=explo&body=earth&date=${DATE}`
    : `${ORIGIN}/?debug-perf&mode=explo&body=${CRAFT}&date=${DATE}`;
  await page.goto(url, { timeout: 180_000 });
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  await sleep(4000);
  if (IS_ISS) {
    await page.locator('#satellites-toggle').waitFor({ state: 'attached' });
    await page.locator('#settings-trigger').dispatchEvent('click');
    await page.locator('#settings-tab-scene').click();
    await page.locator('#satellites-toggle').check();
    await waitFor(
      async () =>
        Number(
          await page.locator('#satellite-overlay').getAttribute('data-markers')
        ) > 0,
      30_000
    );
  }
}
async function approach() {
  if (IS_ISS) {
    if (!(await page.locator('#satellite-card-approach').isVisible()))
      await openIssCard();
    await page.locator('#satellite-card-approach').click();
  } else {
    await page
      .locator('#craft-approach')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#craft-approach').click();
  }
  return waitFor(async () => (await chip()) === 'shown', 90_000);
}
async function selectBody(name) {
  await page.evaluate(
    (n) => document.getElementById(`orbit-${n}`)?.click(),
    name
  );
}

const out = {
  origin: ORIGIN,
  craft: CRAFT,
  date: DATE,
  software: SOFTWARE,
  cpu: CPU,
  steps: {},
};
const dates = [];
const markDate = async (label) =>
  dates.push({
    label,
    input: await page.evaluate(
      () => document.getElementById('date-input')?.value ?? null
    ),
    url: await page.evaluate(() =>
      new URL(window.location.href).searchParams.get('date')
    ),
  }) && console.error('DATE', JSON.stringify(dates.at(-1)));
await boot();
out.baselineGeometries = await geometries();

// 1. approcher
{
  const t0 = Date.now();
  const ok = await approach();
  await sleep(3000);
  const s = await snap();
  out.steps.approach = {
    shown: !!ok,
    clickToShownMs: ok ? Date.now() - t0 : null,
    radii: s?.radii ?? null,
    glbRequests: glb.length,
  };
  await shot('1-approach');
}

await markDate('before 2. rotati');
// 2. rotation
{
  const before = await snap();
  const imgA = await grab();
  const box = await canvasBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 260,
    box.y + box.height / 2 - 70,
    { steps: 14 }
  );
  await page.mouse.up();
  await sleep(900);
  const after = await snap();
  const imgB = await grab();
  out.steps.rotation = {
    radiiBefore: before?.radii ?? null,
    radiiAfter: after?.radii ?? null,
    distanceKept:
      before && after ? Math.abs(after.radii / before.radii - 1) < 0.05 : null,
    pixelsChanged: await imageDifference(imgA, imgB),
    stillShown: after?.state === 'shown',
  };
  await shot('2-orbited');
}

await markDate('before 3. zoom a');
// 3. zoom avant jusqu'à la limite
{
  const box = await canvasBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  let last = (await snap())?.radii ?? 0;
  let steps = 0;
  for (; steps < 60; steps += 1) {
    await page.mouse.wheel(0, -500);
    await sleep(140);
    const now = (await snap())?.radii ?? last;
    if (steps > 4 && Math.abs(now - last) < 1e-3 * Math.max(now, 1e-9)) break;
    last = now;
  }
  await sleep(1000);
  const s = await snap();
  out.steps.zoomInLimit = {
    wheelSteps: steps,
    minRadii: s?.radii ?? null,
    floorExpected: 1.15,
    stateAtLimit: s?.state ?? null,
    centerJitter: await centerJitter(),
    stability: await stability(6, 250),
  };
  await shot('3-zoom-limit');
}

await markDate('before 4. zoom a');
// 4. zoom arrière : continuité repère / modèle, dans les deux sens
{
  const samples = [];
  const sample = async () => {
    const s = await snap();
    if (!s) return;
    const suppressed = (await markerSuppressed()) !== '';
    samples.push({
      radii: Number(s.radii.toFixed(1)),
      modelShown: s.modelShown,
      markerSuppressed: suppressed,
      neither: suppressed && !s.modelShown,
      chip: await chip(),
    });
  };
  const box = await canvasBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 70; i += 1) {
    await page.mouse.wheel(0, 700);
    await sleep(90);
    await sample();
  }
  const outer = await snap();
  await shot('4-zoom-out');
  for (let i = 0; i < 70; i += 1) {
    await page.mouse.wheel(0, -700);
    await sleep(90);
    await sample();
  }
  out.steps.zoomOutAndBack = {
    maxRadii: Math.max(...samples.map((x) => x.radii)),
    radiiAtOuter: outer?.radii ?? null,
    samples: samples.length,
    neitherCount: samples.filter((x) => x.neither).length,
    markerAndModelHandover: samples
      .filter(
        (x, i) =>
          i > 0 && x.markerSuppressed !== samples[i - 1].markerSuppressed
      )
      .map((x) => ({ radii: x.radii, markerSuppressed: x.markerSuppressed })),
    modelHiddenAtOuter: outer ? !outer.modelShown : null,
    loadedAtOuter: outer?.loaded ?? null,
  };
}

await markDate('before 5. suivi ');
// 5. suivi pendant le déplacement, accéléré dans le temps
{
  // Revenir près de l'engin (le zoom arrière a pu l'écarter) par la commande « Approcher ».
  if (IS_ISS)
    await page
      .locator('#satellite-card-approach')
      .click()
      .catch(() => undefined);
  else
    await page
      .locator('#craft-approach')
      .click()
      .catch(() => undefined);
  await waitFor(async () => (await snap())?.radii < 12, 30_000);
  await sleep(1200);
  const radiiAtRest = (await snap())?.radii ?? null;
  const calm = await stability(4, 250);
  const calmCenter = await centerJitter();
  // Vitesse : curseur exponentiel, 70 sur 100, soit environ x1000 (dix-sept minutes par seconde) ; 50 est le temps réel ; l'engin avance, la caméra le suit.
  await page.evaluate(() => {
    const r = document.getElementById('speed-range');
    r.value = '70';
    r.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await sleep(800);
  const permalinkDate = () =>
    page.evaluate(() => new URL(window.location.href).searchParams.get('date'));
  const dateA = await permalinkDate();
  const radiiSamples = [];
  for (let i = 0; i < 12; i += 1) {
    radiiSamples.push((await snap())?.radii ?? null);
    await sleep(250);
  }
  const moving = await stability(4, 250);
  const movingCenter = await centerJitter();
  const stateMoving = await chip();
  const dateB = await permalinkDate();
  await page.evaluate(() => {
    const r = document.getElementById('speed-range');
    r.value = '50';
    r.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await sleep(600);
  out.steps.followWhileMoving = {
    radiiAtRest,
    clockBefore: dateA,
    clockAfter: dateB,
    radiiMin: Math.min(...radiiSamples.filter((x) => x !== null)),
    radiiMax: Math.max(...radiiSamples.filter((x) => x !== null)),
    calmImage: calm,
    calmCenterJitter: calmCenter,
    movingImage: moving,
    movingCenterJitter: movingCenter,
    chipWhileMoving: stateMoving,
  };
  await shot('5-moving');
}

await markDate('before 6. Éducat');
// 6. Éducatif <-> Explo
{
  const before = await snap();
  await page.locator('.mode-btn[data-mode="educ"]').click();
  await sleep(5000);
  const educ = await snap();
  const educChip = await chip();
  await shot('6-educ');
  await page.locator('.mode-btn[data-mode="explo"]').click();
  await sleep(5000);
  const back = await snap();
  // En Éducatif le bouton « Approcher » laisse sa place à la phrase qui dit pourquoi ; en Explo on peut approcher de nouveau.
  const educButtonHidden = IS_ISS
    ? null
    : await page.evaluate(
        () => document.getElementById('craft-approach')?.hidden ?? null
      );
  await sleep(600);
  const reApproached = await approach();
  await sleep(1500);
  const again = await snap();
  out.steps.modeSwitch = {
    exploRadii: before?.radii ?? null,
    educRadii: educ?.radii ?? null,
    educState: educ?.state ?? null,
    educModelShown: educ?.modelShown ?? null,
    educMarkerSuppressed: educ?.markerSuppressed ?? null,
    educChip,
    educApproachButtonHidden: educButtonHidden,
    backRadii: back?.radii ?? null,
    backState: back?.state ?? null,
    reApproachedShown: !!reApproached,
    reApproachedRadii: again?.radii ?? null,
  };
  await shot('6-explo-back');
}

await markDate('before 7. change');
// 7. changement de cible PENDANT le chargement
{
  // Retour à la vue générale, fichier libéré par un départ : on repart d'une session propre.
  await selectBody('earth');
  await waitFor(
    async () => (await chip()) === 'idle' || (await chip()) === null,
    15_000
  );
  await sleep(1500);
  const geometriesBefore = await geometries();
  const glbBefore = glb.length;
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 120,
    downloadThroughput: (SLOW_KBPS * 1024) / 8,
    uploadThroughput: (SLOW_KBPS * 1024) / 8,
  });
  if (IS_ISS) {
    await openIssCard();
    await page.locator('#satellite-card-approach').click();
  } else {
    await selectBody(CRAFT);
    await page
      .locator('#craft-approach')
      .waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#craft-approach').click();
  }
  await waitFor(async () => (await snap())?.loading === true, 20_000, 50);
  const loadingSeen = (await snap())?.loading === true;
  const activeDuring = (await snap())?.activeLoads ?? null;
  // Le visiteur choisit autre chose AVANT l'arrivée du fichier.
  await selectBody('earth');
  await sleep(300);
  const right = await snap();
  await sleep(4000);
  const later = await snap();
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await sleep(1500);
  out.steps.targetChangeDuringLoad = {
    loadingSeen,
    activeLoadsDuring: activeDuring,
    sessionAfterChange:
      later === null || later.key === undefined ? null : later.key,
    chipAfter: await chip(),
    activeLoadsAfter: (await snap())?.activeLoads ?? 0,
    modelAfter: later?.loaded ?? false,
    glbRequests: glb.length - glbBefore,
    geometriesBefore,
    geometriesAfter: await geometries(),
    markerSuppressedAfter: await markerSuppressed(),
    immediate:
      right === null ? null : { loading: right.loading, loaded: right.loaded },
  };
}

// 8. retour vers un corps planétaire
{
  await selectBody('jupiter');
  await sleep(4000);
  out.steps.backToPlanet = {
    chip: await chip(),
    markerSuppressed: await markerSuppressed(),
    activeLoads: (await snap())?.activeLoads ?? 0,
    geometries: await geometries(),
    baselineGeometries: out.baselineGeometries,
    session: (await snap())?.key ?? null,
  };
  await shot('8-planet');
}

// 9. rafale de changements de cible : jamais plus de chargements simultanés que la porte
if (!IS_ISS) {
  const names = [CRAFT, ...OTHERS];
  let maxActive = 0;
  let maxQueued = 0;
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 200,
    downloadThroughput: (SLOW_KBPS * 1024) / 8,
    uploadThroughput: (SLOW_KBPS * 1024) / 8,
  });
  for (let round = 0; round < 3; round += 1) {
    for (const name of names) {
      await selectBody(name);
      await page
        .locator('#craft-approach')
        .click({ timeout: 4000 })
        .catch(() => undefined);
      await sleep(200);
      const s = await snap();
      maxActive = Math.max(maxActive, s?.activeLoads ?? 0);
      maxQueued = Math.max(maxQueued, s?.queuedLoads ?? 0);
    }
  }
  await selectBody('jupiter');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await sleep(6000);
  const end = await snap();
  out.steps.burst = {
    switches: names.length * 3,
    maxActiveLoads: maxActive,
    maxQueuedLoads: maxQueued,
    activeLoadsAtEnd: end?.activeLoads ?? 0,
    chipAtEnd: await chip(),
    geometriesAtEnd: await geometries(),
    baselineGeometries: out.baselineGeometries,
  };
}

out.dates = dates;
out.errors = errors;
out.glbUrls = [...new Set(glb)];
await browser.close();
console.log(JSON.stringify(out, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(out, null, 2));
}
