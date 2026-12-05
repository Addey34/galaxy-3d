/* global console, process, document, localStorage, requestAnimationFrame, performance */
/**
 * RÉSOLUTION ADAPTATIVE : GAIN ET STABILITÉ (GAL-MOBILE-RESILIENCE-001, AC3). Hors `verify`, hors CI.
 *
 *   node scripts/measure-render-scale.mjs --origin http://localhost:5290 [--software] [--device "Pixel 7"]
 *       [--body earth] [--seconds 14] [--modes off,0.75,0.5,auto] [--json out.json]
 *
 * Pour chaque mode (`?render-scale=` : `off` = pleine résolution, un nombre = échelle fixée, `auto` = le gouverneur),
 * ouvre la scène datée, laisse le chargement se calmer, puis relève la durée de chaque image (rAF) pendant
 * `--seconds` : médiane, p95, largeur du tampon de rendu en fin de relevé et nombre de changements d'échelle vus
 * (le tampon change de largeur). C'est de l'ÉMULATION (rendu logiciel ou GPU du poste) : un plancher de régression,
 * pas un chiffre de téléphone.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const ORIGIN = flag('--origin', 'http://localhost:5290').replace(/\/$/, '');
const BODY = flag('--body', 'earth');
const SECONDS = Number(flag('--seconds', '14'));
const MODES = flag('--modes', 'off,0.75,0.5,auto').split(',');
const DEVICE = flag('--device', null);
const SOFTWARE = args.includes('--software');
const JSON_OUT = flag('--json', null);
const QUALITY = flag('--quality', 'auto');

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const results = [];
for (const mode of MODES) {
  const context = await browser.newContext({
    ...(DEVICE ? devices[DEVICE] : { viewport: { width: 1280, height: 720 } }),
    serviceWorkers: 'block',
  });
  await context.addInitScript((q) => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
    if (q !== 'auto') localStorage.setItem('ssv-quality', q);
  }, QUALITY);
  const page = await context.newPage();
  await page.goto(
    `${ORIGIN}/?body=${BODY}&date=2024-07-01T12:00:00Z&render-scale=${mode}`.replace(
      'render-scale=auto',
      'x=1'
    )
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180000 });
  await page.waitForTimeout(3000);
  const r = await page.evaluate(
    (seconds) =>
      new Promise((done) => {
        const frames = [];
        const widths = [];
        let last = performance.now();
        const end = last + seconds * 1000;
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          const w = document.querySelector('canvas')?.width ?? 0;
          if (widths[widths.length - 1] !== w) widths.push(w);
          if (now < end) requestAnimationFrame(tick);
          else {
            const s = [...frames].sort((a, b) => a - b);
            done({
              frames: frames.length,
              median: s[Math.floor(s.length * 0.5)],
              p95: s[Math.floor(s.length * 0.95)],
              widths,
            });
          }
        };
        requestAnimationFrame(tick);
      }),
    SECONDS
  );
  const row = {
    mode,
    ...r,
    median: +r.median.toFixed(1),
    p95: +r.p95.toFixed(1),
  };
  results.push(row);
  console.log(
    `${mode.padEnd(5)} médiane ${row.median} ms  p95 ${row.p95} ms  images ${row.frames}  tampon ${row.widths.join('>')}`
  );
  await context.close();
}
await browser.close();
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(
    resolve(JSON_OUT),
    JSON.stringify(
      {
        origin: ORIGIN,
        body: BODY,
        software: SOFTWARE,
        device: DEVICE,
        results,
      },
      null,
      2
    )
  );
}
