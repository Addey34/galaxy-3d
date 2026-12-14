/* global console, process, document, localStorage, getComputedStyle, setTimeout, URL, location */
/**
 * UNE VISITE JOUÉE COMME UN VISITEUR (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, réserve « juno-jupiter »).
 *
 * Joue une visite guidée de sa première à sa dernière étape, au bouton « Suivant », et ouvre/ferme l'inspection 3D
 * d'un engin quand l'étape `inspectCraft` l'ouvre (Échap, comme `e2e/tourExpeditionScenarios.ts::playToEnd`). Rend un
 * JSON : étapes vues, inspections, fin, erreurs. `--no-inspect` rejoue le comportement du banc de fumée du lot
 * précédent (qui ne refermait pas l'inspection) pour MONTRER où il restait bloqué.
 *
 *   node scripts/qualify-tour-journey.mjs --origin https://galaxy.adrianguichard.dev --tour juno-jupiter
 *     [--device "Pixel 7"] [--no-inspect] [--software] [--locale en]
 *
 * Headless, aucune fenêtre. Réseau réel : à viser sur un `vite preview` ou la production, jamais sur le serveur de dev.
 */
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'https://galaxy.adrianguichard.dev');
const TOUR = flag('--tour', 'juno-jupiter');
const DEVICE = flag('--device', '');
const LOCALE = flag('--locale', 'en');
const INSPECT = !args.includes('--no-inspect');
const SOFTWARE = args.includes('--software');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-gl=angle', '--use-angle=swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  serviceWorkers: 'block',
  ...(DEVICE ? devices[DEVICE] : { viewport: { width: 1280, height: 720 } }),
});
await context.addInitScript((locale) => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  localStorage.setItem('ssv-locale', locale);
}, LOCALE);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (
    m.type() === 'error' &&
    !/cloudflareinsights|favicon|Failed to load resource/i.test(m.text())
  )
    errors.push(m.text().slice(0, 200));
});
await page.goto(`${ORIGIN}/?tour=${TOUR}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(
  () => {
    const l = document.getElementById('loader');
    return !l || getComputedStyle(l).display === 'none';
  },
  null,
  { timeout: 90000 }
);
await page.waitForSelector('.stour-card', { state: 'visible', timeout: 60000 });

const t0 = Date.now();
const captions = [];
let inspections = 0;
let stuck = null;
let steps = 0;
for (; steps < 60; steps += 1) {
  const state = await page
    .waitForFunction(
      () => {
        if (document.querySelector('#craft-view')) return 'inspection';
        if (!document.querySelector('html[data-tour]')) return 'finished';
        const next = document.querySelector('.stour-next');
        const card = document.querySelector('.stour-card');
        return card && !card.hidden && next && !next.disabled
          ? 'caption'
          : false;
      },
      null,
      { timeout: 60000, polling: 500 }
    )
    .then((h) => h.jsonValue())
    .catch(() => 'timeout');
  if (state === 'finished') break;
  if (state === 'timeout') {
    stuck = await page.evaluate(() => ({
      tour: document.documentElement.dataset.tour ?? null,
      craftView: !!document.querySelector('#craft-view'),
      cardHidden: document.querySelector('.stour-card')?.hidden ?? null,
      nextDisabled: document.querySelector('.stour-next')?.disabled ?? null,
      caption: (
        document.querySelector('.stour-caption')?.textContent ?? ''
      ).slice(0, 80),
    }));
    break;
  }
  if (state === 'inspection') {
    if (!INSPECT) {
      await sleep(15000);
      stuck = await page.evaluate(() => ({
        tour: document.documentElement.dataset.tour ?? null,
        craftView: !!document.querySelector('#craft-view'),
        cardHidden: document.querySelector('.stour-card')?.hidden ?? null,
        note: 'inspection ouverte, jamais refermée (banc de fumée sans Échap)',
      }));
      break;
    }
    inspections += 1;
    await sleep(1500);
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.querySelector('#craft-view'),
      null,
      {
        timeout: 15000,
      }
    );
    continue;
  }
  captions.push(
    (await page.locator('.stour-caption').textContent())?.slice(0, 48) ?? ''
  );
  await page.locator('.stour-next').click({ timeout: 8000 });
}
const end = await page.evaluate(() => ({
  tourAttr: document.documentElement.dataset.tour ?? null,
  mode:
    document
      .querySelector('#mode-controls .is-active')
      ?.getAttribute('data-mode') ?? null,
  urlTour: new URL(location.href).searchParams.get('tour'),
  craftView: !!document.querySelector('#craft-view'),
  hiddenLeft: document.querySelectorAll('[data-craft-hidden]').length,
}));
console.log(
  JSON.stringify(
    {
      origin: ORIGIN,
      tour: TOUR,
      device: DEVICE || 'desktop 1280x720',
      inspect: INSPECT,
      finished: stuck === null && end.tourAttr === null,
      steps,
      captions: captions.length,
      inspections,
      seconds: Math.round((Date.now() - t0) / 1000),
      stuck,
      end,
      errors,
    },
    null,
    2
  )
);
await browser.close();
