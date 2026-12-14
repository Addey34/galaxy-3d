/* global console, document, window, localStorage, fetch, Buffer, setInterval, setTimeout */
/**
 * ETAPE « RENDER » de `scripts/qualify-craft-texture-variants.mjs` (GAL-SPACECRAFT-ASSET-EXCELLENCE-001).
 * Chromium headless, service worker bloque, un BUILD servi par `vite preview` : le fichier du modele est servi par
 * interception (octets de l'original ou d'une variante), tout le reste est identique d'une prise a l'autre.
 *
 * Par modele et variante :
 *   - presence (scene astronomique, date fixe) : clic « approcher », temps jusqu'a l'etat `shown`, delai ENTRE la fin
 *     de la reponse du fichier et l'etat `shown` (analyse + decodage + televersement + premiere image), cadrage
 *     d'arrivee, puis zoom molette jusqu'a la limite autorisee (stable) ;
 *   - inspecteur (camera deterministe) : cadrage initial, zoom clavier jusqu'a `MIN_DISTANCE`, puis trois azimuts a
 *     cette distance minimale ;
 *   - ressources : textures et geometries GL (`window.perfProbe`), octets demandes a WebGL (`driver.total`),
 *     octets recus du fichier.
 * Un tour « original-repeat » donne le PLANCHER DE BRUIT de la comparaison (scene animee, horloge qui avance).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const DATES = {
  'parker-solar-probe': '2024-07-01T12:00:00Z',
  'exomars-tgo': '2024-07-01T12:00:00Z',
  'new-horizons': '2024-07-01T12:00:00Z',
  rosetta: '2015-03-01T12:00:00Z',
  cassini: '2012-03-01T12:00:00Z',
  'osiris-rex': '2019-03-01T12:00:00Z',
  juno: '2024-07-01T12:00:00Z',
};
/** Id du modele -> sonde du registre qui l'ouvre. */
const PROBE = {
  'parker-solar-probe': 'parker-solar-probe',
  'exomars-tgo': 'exomars-tgo',
  'new-horizons': 'new-horizons',
  rosetta: 'rosetta',
};

export async function runRender({
  args,
  flag,
  IDS,
  EVIDENCE,
  MODEL_DIR,
  VARIANT_DIR,
}) {
  const ORIGIN = flag('--origin', 'http://localhost:5301').replace(/\/$/, '');
  const VARIANTS = flag(
    '--variants',
    'dedupe,lossless,webp-only,half-color,half-all'
  ).split(',');
  const SLOW_KBPS = Number(flag('--slow-kbps', '0'));
  const SOFTWARE = args.includes('--software');
  const SCENARIOS = flag('--scenarios', 'presence,inspector').split(',');
  const SHOTS = resolve(
    EVIDENCE,
    'shots',
    SLOW_KBPS ? `slow${SLOW_KBPS}` : 'fast'
  );
  mkdirSync(SHOTS, { recursive: true });

  // Le serveur est-il le bon ? Titre de la page ET octets du modele servis = octets du depot.
  const home = await (await fetch(`${ORIGIN}/`)).text();
  if (!/<title>Galaxy/.test(home))
    throw new Error(`${ORIGIN} ne sert pas Galaxy`);
  for (const id of IDS) {
    const served = Buffer.from(
      await (
        await fetch(`${ORIGIN}/assets/models/craft/${id}.glb`)
      ).arrayBuffer()
    );
    if (!served.equals(readFileSync(resolve(MODEL_DIR, `${id}.glb`))))
      throw new Error(`${id}: le build servi n'a pas les octets du depot`);
  }

  const browser = await chromium.launch({
    args: SOFTWARE
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });

  async function session(id, variantName) {
    const file =
      variantName === 'original' || variantName === 'original-repeat'
        ? resolve(MODEL_DIR, `${id}.glb`)
        : resolve(VARIANT_DIR, `${id}.${variantName}.glb`);
    if (!existsSync(file)) return null;
    const body = readFileSync(file);
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 720 },
    });
    await context.addInitScript(() => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', 'en');
      // Instants de PREMIERE apparition (horloge murale, la meme que celle du processus de mesure).
      window.__marks = { shown: null, ready: null };
      setInterval(() => {
        if (
          !window.__marks.shown &&
          document.getElementById('craft-presence-chip')?.dataset.state ===
            'shown'
        )
          window.__marks.shown = Date.now();
        if (
          !window.__marks.ready &&
          document.querySelector('.craft-view')?.dataset.craftState === 'ready'
        )
          window.__marks.ready = Date.now();
      }, 5);
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (
        m.type() === 'error' &&
        !/cloudflareinsights|favicon|Failed to load resource/i.test(m.text())
      )
        errors.push(`console: ${m.text()}`);
    });
    const timing = {
      glbRequests: 0,
      glbBytes: 0,
      glbDoneAt: null,
      firstRequestAt: null,
      requests: [],
    };
    await page.route(`**/assets/models/craft/${id}.glb*`, async (route) => {
      timing.glbRequests += 1;
      timing.firstRequestAt ??= Date.now();
      const startedAt = Date.now();
      if (SLOW_KBPS)
        await new Promise((r) =>
          setTimeout(r, 60 + (body.length * 8) / SLOW_KBPS)
        );
      timing.glbBytes += body.length;
      await route.fulfill({
        status: 200,
        body,
        headers: {
          'content-type': 'model/gltf-binary',
          'content-length': String(body.length),
          'access-control-allow-origin': '*',
          'cache-control': 'no-store',
        },
      });
      timing.glbDoneAt = Date.now();
      timing.requests.push(timing.glbDoneAt - startedAt);
    });
    return { page, context, timing, errors, bytes: body.length };
  }

  const sleep = (page, ms) => page.waitForTimeout(ms);
  const waitFor = async (page, fn, timeout = 60_000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = await fn();
      if (v) return v;
      await sleep(page, 100);
    }
    return null;
  };
  const probe = (page) =>
    page.evaluate(() => {
      const s = window.perfProbe?.snapshot?.();
      return s
        ? {
            textures: s.textures.count,
            textureBytes: s.textures.bytes,
            geometries: s.geometries.count,
            geometryBytes: s.geometries.bytes,
            driverTotal: s.driver?.total ?? null,
            drawCalls: s.drawCalls,
            triangles: s.triangles,
          }
        : null;
    });
  const crop = async (page, name, fx = 0.5, fy = 0.4, fw = 0.5, fh = 0.5) => {
    const box = await page.locator('canvas').first().boundingBox();
    const clip = {
      x: box.x + box.width * (fx - fw / 2),
      y: box.y + box.height * (fy - fh / 2),
      width: box.width * fw,
      height: box.height * fh,
    };
    const png = await page.screenshot({ clip });
    writeFileSync(name, png);
    return png;
  };

  async function presence(id, variantName) {
    const s = await session(id, variantName);
    if (!s) return null;
    const { page, timing, errors } = s;
    const date = DATES[id] ?? '2024-07-01T12:00:00Z';
    const out = { variant: variantName, bytesServed: s.bytes };
    const dir = resolve(SHOTS, id);
    mkdirSync(dir, { recursive: true });
    const tGoto = Date.now();
    await page.goto(
      `${ORIGIN}/?debug-perf&mode=explo&body=${PROBE[id]}&date=${date}`,
      { timeout: 180_000 }
    );
    await page
      .locator('#loader')
      .waitFor({ state: 'hidden', timeout: 180_000 });
    await sleep(page, 4000);
    out.before = await probe(page);
    await page
      .locator('#craft-approach')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#craft-approach').click();
    const shown = await waitFor(
      page,
      async () => page.evaluate(() => window.__marks.shown),
      120_000
    );
    out.shown = !!shown;
    // transfert (1re requete -> fin de la reponse) puis post-transfert (analyse + decodage + televersement + 1re image)
    out.transferMs = timing.requests.at(-1) ?? null;
    out.requestMs = timing.requests;
    out.glbDoneToShownMs =
      shown && timing.glbDoneAt ? shown - timing.glbDoneAt : null;
    out.pageToShownMs = shown ? shown - tGoto : null;
    out.glbRequests = timing.glbRequests;
    // cadrage stable : le rayon de presence ne bouge plus sur 6 relevés consécutifs
    {
      let prev = -1;
      let calm = 0;
      for (let i = 0; i < 200 && calm < 6; i += 1) {
        const r = await page.evaluate(
          () => window.__craftPresence?.snapshot?.()?.radii ?? null
        );
        calm =
          r !== null && Math.abs(r - prev) < 1e-4 * Math.max(1, r)
            ? calm + 1
            : 0;
        prev = r ?? -1;
        await sleep(page, 150);
      }
      await sleep(page, 1000);
    }
    out.afterArrival = await probe(page);
    const snap = await page.evaluate(
      () => window.__craftPresence?.snapshot?.() ?? null
    );
    out.arrivalRadii = snap?.radii ?? null;
    await crop(page, resolve(dir, `presence-arrival-${variantName}.png`));
    // zoom molette jusqu'a la limite, stable
    const box = await page.locator('canvas').first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    let last = snap?.radii ?? 0;
    for (let i = 0; i < 70; i += 1) {
      await page.mouse.wheel(0, -500);
      await sleep(page, 140);
      const now =
        (await page.evaluate(
          () => window.__craftPresence?.snapshot?.()?.radii ?? null
        )) ?? last;
      if (i > 4 && Math.abs(now - last) < 1e-3 * Math.max(now, 1e-9)) break;
      last = now;
    }
    await sleep(page, 2500);
    out.floorRadii =
      (await page.evaluate(
        () => window.__craftPresence?.snapshot?.()?.radii ?? null
      )) ?? null;
    await crop(page, resolve(dir, `presence-floor-${variantName}.png`));
    out.afterFloor = await probe(page);
    out.errors = errors;
    await s.context.close();
    return out;
  }

  async function inspector(id, variantName) {
    const s = await session(id, variantName);
    if (!s) return null;
    const { page, timing, errors } = s;
    const date = DATES[id] ?? '2024-07-01T12:00:00Z';
    const out = { variant: variantName, bytesServed: s.bytes };
    const dir = resolve(SHOTS, id);
    mkdirSync(dir, { recursive: true });
    await page.goto(
      `${ORIGIN}/?debug-perf&mode=explo&body=${PROBE[id]}&date=${date}`,
      { timeout: 180_000 }
    );
    await page
      .locator('#loader')
      .waitFor({ state: 'hidden', timeout: 180_000 });
    await sleep(page, 3000);
    out.before = await probe(page);
    await page
      .locator('#craft-inspect')
      .waitFor({ state: 'visible', timeout: 60_000 });
    const tClick = Date.now();
    await page.locator('#craft-inspect').click();
    const ready = await waitFor(
      page,
      async () => page.evaluate(() => window.__marks.ready),
      120_000
    );
    out.ready = !!ready;
    out.transferMs = timing.requests.at(-1) ?? null;
    out.requestMs = timing.requests;
    out.glbDoneToReadyMs =
      ready && timing.glbDoneAt ? ready - timing.glbDoneAt : null;
    out.clickToReadyMs = ready ? ready - tClick : null;
    out.glbRequests = timing.glbRequests;
    await sleep(page, 2000);
    out.afterReady = await probe(page);
    const pose = () =>
      page.evaluate(
        () => document.querySelector('.craft-view')?.dataset.craftPose ?? null
      );
    const press = async (key, n, wait = 40) => {
      for (let i = 0; i < n; i += 1) {
        await page.locator('.cv-surface').press(key);
        await sleep(page, wait);
      }
    };
    await page.locator('.cv-surface').focus();
    await sleep(page, 1200);
    out.homePose = await pose();
    await crop(
      page,
      resolve(dir, `inspector-home-${variantName}.png`),
      0.4,
      0.5,
      0.6,
      0.7
    );
    // distance minimale : zoom clavier jusqu'a ce que la pose ne bouge plus (pas de 1/1,15 : < 40 appuis)
    let prev = null;
    for (let i = 0; i < 80; i += 1) {
      await press('+', 1, 30);
      const p = await pose();
      if (p === prev) break;
      prev = p;
    }
    await sleep(page, 800);
    out.minPose = await pose();
    for (const [k, turns] of [
      ['a0', 0],
      ['a1', 7],
      ['a2', 7],
      ['a3', 7],
    ]) {
      if (turns) await press('ArrowRight', turns, 30);
      await sleep(page, 700);
      await crop(
        page,
        resolve(dir, `inspector-min-${k}-${variantName}.png`),
        0.4,
        0.5,
        0.6,
        0.7
      );
    }
    // une prise intermediaire (distance moyenne, ou les textures de panneaux se lisent)
    await press('-', 14, 30);
    await sleep(page, 800);
    out.midPose = await pose();
    await crop(
      page,
      resolve(dir, `inspector-mid-${variantName}.png`),
      0.4,
      0.5,
      0.6,
      0.7
    );
    out.afterInspect = await probe(page);
    out.errors = errors;
    await s.context.close();
    return out;
  }

  // ---- comparaison de deux captures : ecart moyen, part des pixels qui bougent, SSIM global par blocs
  async function diff(aFile, bFile) {
    const A = await sharp(aFile)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const B = await sharp(bFile)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (A.info.width !== B.info.width || A.info.height !== B.info.height)
      return { error: 'tailles differentes' };
    const n = A.data.length / 3;
    let sum = 0;
    let over8 = 0;
    let over24 = 0;
    let over64 = 0;
    for (let i = 0; i < n; i += 1) {
      const d = Math.max(
        Math.abs(A.data[i * 3] - B.data[i * 3]),
        Math.abs(A.data[i * 3 + 1] - B.data[i * 3 + 1]),
        Math.abs(A.data[i * 3 + 2] - B.data[i * 3 + 2])
      );
      sum += d;
      if (d > 8) over8 += 1;
      if (d > 24) over24 += 1;
      if (d > 64) over64 += 1;
    }
    // zone du MODELE : pixels qui ne sont pas (quasi) noirs dans l'original
    let modelPx = 0;
    let modelSum = 0;
    for (let i = 0; i < n; i += 1) {
      const lum = A.data[i * 3] + A.data[i * 3 + 1] + A.data[i * 3 + 2];
      if (lum > 60) {
        modelPx += 1;
        modelSum += Math.max(
          Math.abs(A.data[i * 3] - B.data[i * 3]),
          Math.abs(A.data[i * 3 + 1] - B.data[i * 3 + 1]),
          Math.abs(A.data[i * 3 + 2] - B.data[i * 3 + 2])
        );
      }
    }
    return {
      meanAbs: Number((sum / n).toFixed(3)),
      pctOver8: Number(((100 * over8) / n).toFixed(3)),
      pctOver24: Number(((100 * over24) / n).toFixed(3)),
      pctOver64: Number(((100 * over64) / n).toFixed(3)),
      modelPixels: modelPx,
      modelMeanAbs: modelPx ? Number((modelSum / modelPx).toFixed(3)) : null,
    };
  }

  const results = {};
  for (const id of IDS) {
    results[id] = { presence: [], inspector: [], diffs: {} };
    const order = ['original', 'original-repeat', ...VARIANTS];
    for (const sc of SCENARIOS) {
      for (const v of order) {
        const t0 = Date.now();
        const r = await (sc === 'presence' ? presence : inspector)(id, v);
        if (!r) continue;
        results[id][sc].push(r);
        console.log(
          id,
          sc,
          v,
          `${Date.now() - t0} ms`,
          JSON.stringify({
            shown: r.shown ?? r.ready,
            ms: r.transferMs,
            post: r.glbDoneToShownMs ?? r.glbDoneToReadyMs,
            errors: r.errors.length,
          })
        );
      }
    }
    // ecarts de chaque variante contre l'original, par prise ; le bruit est original-repeat contre original
    const dir = resolve(SHOTS, id);
    const shots = [
      ...(SCENARIOS.includes('presence')
        ? ['presence-arrival', 'presence-floor']
        : []),
      ...(SCENARIOS.includes('inspector')
        ? [
            'inspector-home',
            'inspector-min-a0',
            'inspector-min-a1',
            'inspector-min-a2',
            'inspector-min-a3',
            'inspector-mid',
          ]
        : []),
    ];
    for (const shot of shots)
      for (const v of ['original-repeat', ...VARIANTS]) {
        const a = resolve(dir, `${shot}-original.png`);
        const b = resolve(dir, `${shot}-${v}.png`);
        if (existsSync(a) && existsSync(b))
          (results[id].diffs[shot] ??= {})[v] = await diff(a, b);
      }
    writeFileSync(
      resolve(
        EVIDENCE,
        `qualify-render${SLOW_KBPS ? `-slow${SLOW_KBPS}` : ''}${SOFTWARE ? '-sw' : ''}.json`
      ),
      JSON.stringify(results, null, 1)
    );
  }
  await browser.close();
}
