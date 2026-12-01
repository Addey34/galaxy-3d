/* global console, process, document, localStorage, window, performance, URL */
/**
 * UN SAUT DE DATE SOUS CHARGE (GAL-CI-RELIABILITY-001, 2026-12-01) : combien de temps la scène attend
 * ses fenêtres d'éphémérides, et À QUOI elle l'attend. Hors `verify`, sortie sur la console et en JSON.
 *
 * Pour chaque requête d'éphémérides (`/ephemerides/`), quatre instants relevés DANS la page :
 *   - `call`  : l'appel à `fetch` ;
 *   - `net`   : la fin du transfert vu par le navigateur (Resource Timing, `responseEnd`) ;
 *   - `head`  : la promesse de `fetch` résolue côté JS (les en-têtes sont arrivés ET le fil principal a rendu la main) ;
 *   - `body`  : `arrayBuffer()` résolu côté JS.
 * On en tire trois durées qui NE DOIVENT PAS être confondues :
 *   - réseau   = `net - call` (ce que le lien a mis) ;
 *   - fil      = `head - net` + `body - head` moins le transfert (l'attente du fil principal) ;
 *   - temps occupé = union des intervalles `[call, body]`, c'est ce que compte `core/transferRate`
 *     (il begin() avant `fetch` et end() après le traitement), donc le débit qu'il rend.
 * Resource Timing : même origine ici (dev local), donc complet. Sur l'origine des données de
 * production (`galaxy-data.adrianguichard.dev`) un `Timing-Allow-Origin` absent le mettrait à zéro :
 * `transferSize`/`responseEnd` ne s'y lisent pas, et le banc ne vaut que pour le dev local.
 *
 *   node scripts/measure-date-jump.mjs --origin http://127.0.0.1:5281
 *   node scripts/measure-date-jump.mjs --origin <url> --cpu 20 --from 2026-11-02 --to 2026-11-09 --json x.json
 *   --cpu N        frein de processeur CDP appliqué APRÈS le démarrage (`--cpu-at start` : avant)
 *   --slow-net     réseau borné à 24 Kio/s, 300 ms (la panne du 2026-09-22), APRÈS le démarrage
 *   --net-kbps K   réseau borné à K Kio/s (`--latency` ms), APRÈS le démarrage
 *   --frame-ms M   fil occupé M ms par image (frein CPU sans toucher au rendu)
 *   --runs R       nombre de sauts rejoués (aller-retour entre `from` et `to`)
 *   --play S       au lieu des sauts : lecture au curseur MAXIMAL pendant S secondes, avec les années parcourues,
 *                  le libellé de vitesse et le drapeau « plafonnée » relevés toutes les 5 s
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://127.0.0.1:5281').replace(/\/$/, '');
const CPU = Number(flag('--cpu', '1'));
const CPU_AT = flag('--cpu-at', 'after');
const SLOW_NET = args.includes('--slow-net');
const NET_KBPS = Number(flag('--net-kbps', SLOW_NET ? '24' : '0'));
const FRAME_MS = Number(flag('--frame-ms', '0'));
const FROM = flag('--from', '2026-11-02');
const TO = flag('--to', '2026-11-09');
const RUNS = Number(flag('--runs', '2'));
const PLAY_S = Number(flag('--play', '0'));
const TIMEOUT_MS = Number(flag('--timeout', '240000'));
const JSON_OUT = flag('--json', null);

/** Union de la durée d'une liste d'intervalles [a, b] (millisecondes). */
function unionMs(intervals) {
  const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
  let total = 0;
  let end = -Infinity;
  let begin = 0;
  for (const [a, b] of sorted) {
    if (a > end) {
      if (end > -Infinity) total += end - begin;
      begin = a;
      end = b;
    } else if (b > end) end = b;
  }
  if (end > -Infinity) total += end - begin;
  return total;
}

function peakInFlight(intervals) {
  const events = [];
  for (const [a, b] of intervals) events.push([a, 1], [b, -1]);
  events.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let now = 0;
  let peak = 0;
  for (const [, d] of events) {
    now += d;
    peak = Math.max(peak, now);
  }
  return peak;
}

const median = (xs) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
});
const page = await context.newPage();
await page.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  window.__eph = [];
  window.__frames = [];
  performance.setResourceTimingBufferSize(20000);
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url =
      typeof input === 'string' ? input : (input.url ?? String(input));
    if (!url.includes('/ephemerides/')) return origFetch(input, init);
    const rec = { url, call: performance.now(), head: null, body: null };
    window.__eph.push(rec);
    return origFetch(input, init).then((res) => {
      rec.head = performance.now();
      const origBuf = res.arrayBuffer.bind(res);
      res.arrayBuffer = () =>
        origBuf().then((buf) => {
          rec.body = performance.now();
          rec.bytes = buf.byteLength;
          return buf;
        });
      return res;
    });
  };
  // Les images : l'écart entre deux rAF (le fil principal rend-il la main ?).
  let last = performance.now();
  const tick = () => {
    const t = performance.now();
    window.__frames.push(t - last);
    last = t;
    if (window.__frameMs > 0) {
      const end = performance.now() + window.__frameMs;
      while (performance.now() < end) {
        /* fil occupé */
      }
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
});

const cdp = await context.newCDPSession(page);
if (CPU > 1 && CPU_AT === 'start')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

await page.goto(`${ORIGIN}/?mode=explo&body=earth&date=${FROM}T19:00:00Z`);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
await page.waitForTimeout(2_000);
// Le réseau est freiné APRÈS le démarrage : un démarrage à 24 Kio/s dure des minutes, et le cas
// qui nous intéresse est celui d'un lien qui se dégrade après un démarrage rapide (mesuré le 2026-10-09).
if (NET_KBPS > 0) {
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: Number(flag('--latency', '300')),
    downloadThroughput: (NET_KBPS * 1024) / 1,
    uploadThroughput: (NET_KBPS * 1024) / 1,
  });
}
if (CPU > 1 && CPU_AT !== 'start')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

// Le fil occupé par image ne commence qu'APRÈS le démarrage (un démarrage à 1,5 s par image dure des minutes).
await page.evaluate((ms) => {
  window.__frameMs = ms;
}, FRAME_MS);
const bootRequests = await page.evaluate(() => window.__eph.length);

async function openPanel() {
  const readout = page.locator('#time-readout');
  if ((await readout.getAttribute('aria-expanded')) !== 'true')
    await readout.dispatchEvent('click');
  await page.locator('#date-input').waitFor({ state: 'visible' });
}

/**
 * La date que l'adresse décrit : `ui/permalink` la réécrit à `onDateSettled`, et seulement quand
 * plus aucun saut n'attend ses octets (`pendingJumpDate === null`). C'est donc l'instant où la
 * scène a APPLIQUÉ le saut. (Le compteur du panneau ne montre que l'heure, il bouge toutes les secondes.)
 */
async function sceneDay() {
  return page.evaluate(
    () => new URL(window.location.href).searchParams.get('date') ?? ''
  );
}

if (PLAY_S > 0) {
  await openPanel();
  const read = () =>
    page.evaluate(() => {
      const range = document.getElementById('speed-range');
      return {
        date: document.getElementById('date-input').value,
        label: document.getElementById('speed-value').textContent.trim(),
        capped: range.dataset.capped !== undefined,
        slider: Number(range.value),
        requests: window.__eph.length,
      };
    });
  await page.evaluate(() => {
    const range = document.getElementById('speed-range');
    range.value = range.max;
    range.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  const samples = [];
  const began = Date.now();
  while (Date.now() - began < PLAY_S * 1000) {
    await page.waitForTimeout(5_000);
    samples.push({
      s: Math.round((Date.now() - began) / 1000),
      ...(await read()),
    });
  }
  const frames = await page.evaluate(() => window.__frames.slice(-200));
  console.log(
    JSON.stringify(
      {
        origin: ORIGIN,
        cpu: CPU,
        netKBps: NET_KBPS,
        frameMs: FRAME_MS,
        samples,
        frameMedianMs: median(frames.map(Math.round)),
      },
      null,
      2
    )
  );
  if (JSON_OUT) {
    const target = resolve(JSON_OUT);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify({ samples }, null, 2));
  }
  await browser.close();
  process.exit(0);
}

const jumps = [];
let state = 'from';
await openPanel();
for (let run = 0; run < RUNS; run += 1) {
  const day = state === 'from' ? TO : FROM;
  const before = await sceneDay();
  const mark = await page.evaluate(() => ({
    n: window.__eph.length,
    t: performance.now(),
    frames: window.__frames.length,
  }));
  await page.evaluate((d) => {
    const input = document.getElementById('date-input');
    input.value = d;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    input.blur();
  }, day);
  const started = Date.now();
  // Le saut est appliqué quand le texte du compteur change (la date de la scène).
  let applied = null;
  while (Date.now() - started < TIMEOUT_MS) {
    const now = await sceneDay();
    if (now.startsWith(day) && now !== before) {
      applied = Date.now() - started;
      break;
    }
    await page.waitForTimeout(250);
  }
  // Laisse les requêtes de la même vague finir (lignes d'orbite).
  await page.waitForTimeout(3_000);
  const data = await page.evaluate((m) => {
    const resources = performance
      .getEntriesByType('resource')
      .filter((e) => e.name.includes('/ephemerides/'));
    const rts = new Map(resources.map((e) => [e.name, []]));
    for (const e of resources) rts.get(e.name).push(e);
    const used = new Map();
    const reqs = window.__eph.slice(m.n).map((r) => {
      const list = rts.get(r.url) ?? [];
      const k = used.get(r.url) ?? 0;
      const candidates = list.filter((e) => e.startTime >= r.call - 5);
      const e = candidates[k] ?? null;
      used.set(r.url, k + 1);
      return {
        call: r.call - m.t,
        head: r.head === null ? null : r.head - m.t,
        body: r.body === null ? null : r.body - m.t,
        bytes: r.bytes ?? null,
        rtStart: e ? e.startTime - m.t : null,
        rtEnd: e ? e.responseEnd - m.t : null,
        rtBytes: e ? e.encodedBodySize : null,
        rtRespStart: e ? e.responseStart - m.t : null,
      };
    });
    const frames = window.__frames.slice(m.frames);
    return { reqs, frames };
  }, mark);
  const done = data.reqs.filter((r) => r.body !== null);
  const app = done.map((r) => [r.call, r.body]);
  const net = done
    .filter((r) => r.rtEnd !== null && r.rtStart !== null)
    .map((r) => [r.rtStart, r.rtEnd]);
  const bytes = done.reduce((s, r) => s + (r.bytes ?? 0), 0);
  const busyApp = unionMs(app);
  const busyNet = unionMs(net);
  const frames = data.frames;
  const lastBody = done.reduce((m, r) => Math.max(m, r.body), 0);
  jumps.push({
    run: run + 1,
    to: day,
    appliedMs: applied,
    requests: data.reqs.length,
    answered: done.length,
    bytes,
    peakInFlight: peakInFlight(app),
    lastBodyMs: Math.round(lastBody),
    busyAppMs: Math.round(busyApp),
    busyNetMs: Math.round(busyNet),
    rateAppKBs: busyApp > 0 ? Math.round(bytes / busyApp) : null,
    rateNetKBs: busyNet > 0 ? Math.round(bytes / busyNet) : null,
    medianNetMs: median(
      done
        .filter((r) => r.rtEnd !== null)
        .map((r) => Math.round(r.rtEnd - r.call))
    ),
    medianHeadMs: median(
      done
        .filter((r) => r.head !== null)
        .map((r) => Math.round(r.head - r.call))
    ),
    medianBodyMs: median(done.map((r) => Math.round(r.body - r.call))),
    medianWaitAfterNetMs: median(
      done
        .filter((r) => r.rtEnd !== null)
        .map((r) => Math.round(r.body - r.rtEnd))
    ),
    frames: frames.length,
    frameMedianMs: median(frames.map(Math.round)),
    frameMaxMs: Math.round(Math.max(0, ...frames)),
  });
  state = state === 'from' ? 'to' : 'from';
}
console.log(
  JSON.stringify(
    {
      origin: ORIGIN,
      cpu: CPU,
      cpuAt: CPU_AT,
      netKBps: NET_KBPS,
      frameMs: FRAME_MS,
      bootRequests,
      jumps,
    },
    null,
    2
  )
);
if (JSON_OUT) {
  const target = resolve(JSON_OUT);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(
    target,
    JSON.stringify(
      { cpu: CPU, netKBps: NET_KBPS, frameMs: FRAME_MS, jumps },
      null,
      2
    )
  );
}
await browser.close();
