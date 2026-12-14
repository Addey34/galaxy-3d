/* global console, process, document, localStorage, window, fetch, Buffer */
/**
 * LA MATRICE DES SEIZE SONDES ET DE L'ISS (GAL-SPACECRAFT-EXPLORATION-001, finalisation CTO).
 *
 * Quatre colonnes DISTINCTES, jamais confondues :
 *   - `registered`  : un modèle est déclaré au registre (`src/registry/craft/models.json`) pour cette cible ;
 *   - `production`  : le fichier est servi par l'origine des gros fichiers, octets et SHA-256 identiques à ceux du
 *                     registre (`files.json`) ; le décodeur Draco, lui, est servi par l'origine de l'application (`--app`),
 *                     identique octet pour octet à celui du dépôt ;
 *   - `loaded`      : approché dans un navigateur réel, le modèle est effectivement chargé et posé (une requête de fichier) ;
 *   - `qualified`   : à 4 rayons ET au plancher de zoom, en temps réel, la gigue du centre de l'engin à l'écran
 *                     reste sous `JITTER_LIMIT_PX`, la distance garde sa valeur, et la sortie ne laisse rien
 *                     (géométries au niveau d'avant). Une sonde sans modèle est qualifiée si elle GARDE son repère et
 *                     que sa fiche le dit (note, pas de bouton).
 *
 *   node scripts/qualify-craft-matrix.mjs --origin http://localhost:5281 \
 *        --static https://galaxy-static.galaxy-3d.workers.dev --json reports/craft-journey/matrix.json
 *
 * `--only a,b` limite aux sondes nommées. La date de chaque sonde est le milieu de son intervalle de couverture.
 */
import { createHash } from 'crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5281').replace(/\/$/, '');
const APP = flag('--app', 'https://galaxy.adrianguichard.dev').replace(
  /\/$/,
  ''
);
const STATIC = flag(
  '--static',
  'https://galaxy-static.galaxy-3d.workers.dev'
).replace(/\/$/, '');
const JSON_OUT = flag('--json', null);
const ONLY = flag('--only', null)?.split(',') ?? null;
const JITTER_LIMIT_PX = 0.1;

const models = JSON.parse(
  readFileSync('src/registry/craft/models.json', 'utf8')
).models;
const files = JSON.parse(
  readFileSync('src/registry/craft/files.json', 'utf8')
).files;
const order = JSON.parse(
  readFileSync('src/registry/spacecraft/order.json', 'utf8')
).order;
const modelFor = (target) =>
  models.find((m) => m.targets.includes(target)) ?? null;

function midpoint(id) {
  const d = JSON.parse(
    readFileSync(`src/registry/spacecraft/${id}.json`, 'utf8')
  );
  const [from, to] = d.coverage.temporal.interval[0];
  const mid = new Date(
    (Date.parse(from) +
      Math.min(Date.parse(to), Date.now() + 2 * 365 * 864e5)) /
      2
  );
  return `${mid.toISOString().slice(0, 10)}T12:00:00Z`;
}

async function production(model) {
  const served = files[model.id].standalone ?? files[model.id];
  const url = `${STATIC}/assets/models/craft/${served.file ?? model.id}.glb`;
  try {
    const response = await fetch(url);
    if (!response.ok) return { served: false, status: response.status };
    const bytes = Buffer.from(await response.arrayBuffer());
    const sha = createHash('sha256').update(bytes).digest('hex');
    // La variante légère (GAL-SPACECRAFT-ASSET-EXCELLENCE-002), quand le registre en déclare une : lue à part, jamais mêlée
    // à la colonne du fichier de référence (un navigateur sans WebP ne lit que celui-ci).
    const lean = files[model.id].lean;
    let leanResult;
    if (lean) {
      try {
        const r = await fetch(`${STATIC}/assets/models/craft/${lean.file}.glb`);
        const b = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
        leanResult = {
          served: r.ok,
          status: r.status,
          shaMatch: b
            ? createHash('sha256').update(b).digest('hex') === lean.sha256
            : false,
        };
      } catch (error) {
        leanResult = { served: false, error: String(error.message ?? error) };
      }
    }
    return {
      served: true,
      bytesMatch: bytes.length === served.bytes,
      shaMatch: sha === served.sha256,
      ...(leanResult ? { lean: leanResult } : {}),
    };
  } catch (error) {
    return { served: false, error: String(error.message ?? error) };
  }
}
async function dracoServed() {
  const dir = readdirSync('public/assets/draco');
  const results = [];
  for (const d of dir) {
    for (const f of readdirSync(`public/assets/draco/${d}`)) {
      const local = readFileSync(`public/assets/draco/${d}/${f}`);
      try {
        const response = await fetch(`${APP}/assets/draco/${d}/${f}`);
        const bytes = response.ok
          ? Buffer.from(await response.arrayBuffer())
          : null;
        results.push({
          file: `${d}/${f}`,
          served: response.ok,
          identical: bytes ? Buffer.compare(bytes, local) === 0 : false,
        });
      } catch (error) {
        results.push({
          file: `${d}/${f}`,
          served: false,
          error: String(error.message ?? error),
        });
      }
    }
  }
  return results;
}

const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
async function newPage() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  const page = await context.newPage();
  const errors = [];
  const glb = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      !/cloudflareinsights|favicon|Failed to load resource/i.test(m.text())
    )
      errors.push(`console: ${m.text()}`);
  });
  page.on('request', (r) => {
    // Seuls les modèles d'ENGINS comptent : la scène voisine charge d'autres GLB (Phobos et Déimos près de Mars).
    if (/\/craft\/[^/]+\.glb(\?|$)/.test(r.url())) glb.push(r.url());
  });
  return { context, page, errors, glb };
}
const sleep = (page, ms) => page.waitForTimeout(ms);
const snap = (page) =>
  page.evaluate(() => window.__craftPresence?.snapshot?.() ?? null);
const geometries = (page) =>
  page.evaluate(
    () => window.perfProbe?.snapshot?.()?.geometries?.count ?? null
  );
const waitFor = async (page, fn, timeout = 60_000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = await fn();
    if (v) return v;
    await sleep(page, 100);
  }
  return null;
};
async function jitter(page, count = 40, every = 40) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < count; i += 1) {
    const s = await snap(page);
    if (s?.screen) {
      xs.push(s.screen.x);
      ys.push(s.screen.y);
    }
    await sleep(page, every);
  }
  const span = (a) => (a.length ? Math.max(...a) - Math.min(...a) : null);
  return Math.max(span(xs) ?? Infinity, span(ys) ?? Infinity);
}

const rows = [];
const dracoCheck = await dracoServed();
for (const id of order) {
  if (ONLY && !ONLY.includes(id)) continue;
  const model = modelFor(id);
  const row = { id, date: midpoint(id), registered: model?.id ?? null };
  if (model) row.production = await production(model);
  const { context, page, errors, glb } = await newPage();
  try {
    await page.goto(
      `${ORIGIN}/?debug-perf&mode=explo&body=${id}&date=${row.date}`,
      { timeout: 180_000 }
    );
    await page
      .locator('#loader')
      .waitFor({ state: 'hidden', timeout: 180_000 });
    await sleep(page, 3500);
    const baseline = await geometries(page);
    const button = page.locator('#craft-approach');
    const note = page.locator('.bi-craft-note');
    row.cardButtonVisible = await button.isVisible().catch(() => false);
    row.cardNote = (await note.isVisible().catch(() => false))
      ? (await note.textContent())?.trim()
      : null;
    if (!model) {
      // Sans modèle : le repère reste, la fiche le dit, aucune session.
      await sleep(page, 1500);
      row.markerKept =
        (await page.evaluate(
          () =>
            document.getElementById('spacecraft-overlay')?.dataset.suppressed ??
            ''
        )) === '';
      row.chip = await page.evaluate(
        () =>
          document.getElementById('craft-presence-chip')?.dataset.state ?? null
      );
      row.qualified =
        !row.cardButtonVisible &&
        !!row.cardNote &&
        row.markerKept &&
        (row.chip === null || row.chip === 'idle');
    } else {
      const t0 = Date.now();
      await button.click({ timeout: 60_000 });
      const shown = await waitFor(
        page,
        async () =>
          (await page.evaluate(
            () => document.getElementById('craft-presence-chip')?.dataset.state
          )) === 'shown',
        90_000
      );
      row.glbRequests = glb.length;
      row.glbUrls = [...glb];
      row.loaded = !!shown && glb.length === 1;
      row.clickToShownMs = shown ? Date.now() - t0 : null;
      await sleep(page, 2500);
      const at4 = await snap(page);
      row.radiiAtArrival = at4?.radii ?? null;
      row.jitterAt4Px = Number((await jitter(page)).toFixed(4));
      // Plancher de zoom.
      const box = await page.locator('canvas').first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = 0; i < 12; i += 1) {
        await page.mouse.wheel(0, -500);
        await sleep(page, 120);
      }
      await sleep(page, 900);
      const floor = await snap(page);
      row.radiiAtFloor = floor?.radii ?? null;
      row.jitterAtFloorPx = Number((await jitter(page)).toFixed(4));
      // Sortie : retour à la vue générale, rien ne reste.
      await page.evaluate(() =>
        document.getElementById('orbit-overview')?.click()
      );
      await sleep(page, 2500);
      row.chipAfterLeave = await page.evaluate(
        () =>
          document.getElementById('craft-presence-chip')?.dataset.state ?? null
      );
      row.geometriesBefore = baseline;
      // Le registre se vide à la sortie ; une image de plus ou de moins venue d'autre chose que de l'engin
      // (une tuile de la vue générale) passe : on attend, au plus huit secondes, qu'il soit revenu.
      row.geometriesAfter = await geometries(page);
      for (let i = 0; i < 16 && row.geometriesAfter > baseline; i += 1) {
        await sleep(page, 500);
        row.geometriesAfter = await geometries(page);
      }
      // Une géométrie de plus que la mesure du départ ne vient pas forcément de l'engin (la scène voisine charge ses
      // propres maillages quand la caméra s'en approche). TÉMOIN : le même parcours SANS « Approcher » ; si le témoin
      // laisse le même compte, l'engin ne retient rien.
      if (row.geometriesAfter > baseline) {
        const control = await newPage();
        await control.page.goto(
          `${ORIGIN}/?debug-perf&mode=explo&body=${id}&date=${row.date}`,
          {
            timeout: 180_000,
          }
        );
        await control.page
          .locator('#loader')
          .waitFor({ state: 'hidden', timeout: 180_000 });
        await sleep(control.page, 3500);
        const cbox = await control.page.locator('canvas').first().boundingBox();
        await control.page.mouse.move(
          cbox.x + cbox.width / 2,
          cbox.y + cbox.height / 2
        );
        for (let i = 0; i < 12; i += 1) {
          await control.page.mouse.wheel(0, -500);
          await sleep(control.page, 120);
        }
        await sleep(control.page, 1500);
        await control.page.evaluate(() =>
          document.getElementById('orbit-overview')?.click()
        );
        await sleep(control.page, 10_500);
        row.geometriesControlWithoutApproach = await geometries(control.page);
        await control.context.close();
      }
      // Tolérance d'UNE géométrie : la ligne de base elle-même varie de 1 d'un lancement à l'autre sans « Approcher »
      // (176 puis 177 mesurés sur ExoMars TGO, mêmes réglages) ; un modèle en pose une trentaine, donc 1 n'est jamais lui.
      const leftByCraft =
        row.geometriesAfter > baseline + 1 &&
        row.geometriesAfter >
          (row.geometriesControlWithoutApproach ?? baseline) + 1;
      row.qualified =
        row.loaded &&
        row.production?.shaMatch === true &&
        row.jitterAt4Px <= JITTER_LIMIT_PX &&
        row.jitterAtFloorPx <= JITTER_LIMIT_PX &&
        Math.abs(row.radiiAtArrival - 4) < 0.05 &&
        row.radiiAtFloor >= 1.1 &&
        row.chipAfterLeave === 'idle' &&
        !leftByCraft;
    }
  } catch (error) {
    row.error = String(error.message ?? error).split('\n')[0];
    row.qualified = false;
  }
  row.errors = errors;
  rows.push(row);
  console.error(
    `${id}: qualified=${row.qualified} loaded=${row.loaded ?? '-'} jitter4=${row.jitterAt4Px ?? '-'} floor=${row.jitterAtFloorPx ?? '-'}`
  );
  await context.close();
}
await browser.close();
const out = {
  origin: ORIGIN,
  static: STATIC,
  jitterLimitPx: JITTER_LIMIT_PX,
  draco: dracoCheck,
  rows,
};
console.log(JSON.stringify(out, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(out, null, 2));
}
