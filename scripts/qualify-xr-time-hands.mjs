/* global window, localStorage, IWER, console, process, document */
/**
 * Qualification de la vitesse du temps et des mains dans le casque, en WebXR ÉMULÉ (lot 8, 2026-12-30).
 * Hors `verify` et hors CI : IWER (paquet npm `iwer`) n'est PAS une dépendance du dépôt.
 *
 *   IWER_DIR=<dossier où `npm i iwer` a été fait> node scripts/qualify-xr-time-hands.mjs \
 *     [--origin http://localhost:5273] [--shot <dossier>]
 *
 * Ce que cela prouve : le câblage (un geste, une action). Ce que cela ne prouve PAS : casque, manettes et mains réels,
 * confort, lisibilité, qualité du suivi.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const origin = opt('--origin', 'http://localhost:5273');
const shots = opt('--shot', null);
if (!process.env.IWER_DIR) {
  console.error('IWER_DIR manquant : dossier où `npm i iwer` a été fait.');
  process.exit(2);
}
const iwerSrc = fs.readFileSync(
  path.join(process.env.IWER_DIR, 'node_modules/iwer/build/iwer.min.js'),
  'utf8'
);

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK ' : 'KO '} ${name} ${ok ? '' : detail}`);
};

const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  locale: 'en-US',
  serviceWorkers: 'block',
});
await ctx.addInitScript(() => {
  localStorage.setItem('ssv-guided-tour-v1', '1');
  localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
});
await ctx.addInitScript(iwerSrc);
await ctx.addInitScript(() => {
  const device = new IWER.XRDevice(IWER.metaQuest3);
  device.installRuntime({ forceInstall: true });
  window.__xrdev = device;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${origin}/?debug-xr&mode=explo&body=mars`);
await page.locator('#loader').waitFor({ state: 'hidden', timeout: 120_000 });

const snap = () => page.evaluate(() => window.__xr?.snapshot());
const speed = () =>
  page.evaluate(() => document.getElementById('speed-value').textContent);
const until = (fn, arg) =>
  page.waitForFunction(fn, arg, { timeout: 30_000, polling: 100 }).then(
    () => true,
    () => false
  );
const shoot = async (name) => {
  if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
};
const stick = async (x, y) => {
  await page.evaluate(
    ([ax, ay]) =>
      window.__xrdev.controllers.right.updateAxes('thumbstick', ax, ay),
    [x, y]
  );
  await page.waitForTimeout(250);
};
const button = async (id) => {
  for (const value of [1, 0]) {
    await page.evaluate(
      ([b, v]) => window.__xrdev.controllers.right.updateButtonValue(b, v),
      [id, value]
    );
    await page.waitForTimeout(150);
  }
};

await page.locator('#webxr-btn').dispatchEvent('click');
check(
  'entrée en session émulée',
  await until(() => window.__xr?.snapshot().presenting === true)
);
await until(() => window.__xr.snapshot().timeLabel !== '');

const realTime = await speed();
const jumps = () =>
  page.evaluate(() => window.__xr.snapshot().counters.teleports);
await stick(0, -1);
const minute = await speed();
check('stick vers l’avant : un cran plus vite', minute !== realTime, minute);
await page.waitForTimeout(400);
check('stick maintenu : toujours un seul cran', (await speed()) === minute);
check('le panneau de vitesse se montre', (await snap()).timePanel);
await shoot('xr-vitesse');
await stick(0, 0);
await stick(0, -1);
await stick(0, 0);
const hour = await speed();
check('deuxième poussée : le cran suivant', hour !== minute, hour);
await stick(1, 0);
await stick(0, 0);
check('poussée latérale : la vitesse ne bouge pas', (await speed()) === hour);
// Le virage est défait : la visée des mains, plus bas, est calculée sans rotation du joueur.
await stick(-1, 0);
await stick(0, 0);
const pausedNow = () =>
  page.evaluate(
    () =>
      document.getElementById('play-pause-btn').getAttribute('aria-pressed') ===
      'true'
  );
await button('a-button');
check('A : pause, et le bouton du bureau le dit', await pausedNow());
await button('a-button');
check('A de nouveau : reprise', !(await pausedNow()));
await button('b-button');
check('B : temps réel', (await speed()) === realTime, await speed());
check(
  'le panneau s’efface de lui-même',
  await until(() => window.__xr.snapshot().timePanel === false)
);

// --- Les mains
await page.evaluate(() => {
  window.__xrdev.primaryInputMode = 'hand';
});
check(
  'deux mains suivies : cinquante articulations dessinées',
  await until(() => window.__xr.snapshot().handJoints === 50),
  String((await snap()).handJoints)
);
/** Oriente la main droite vers une direction, puis pince. */
const pinch = async () => {
  for (const value of [1, 0]) {
    await page.evaluate(
      (v) => window.__xrdev.hands.right.updatePinchValue(v),
      value
    );
    await page.waitForTimeout(200);
  }
};
const aim = async (target) => {
  await page.evaluate((t) => {
    const hand = window.__xrdev.hands.right;
    const p = [0.2, 1.3, 0];
    hand.position.set(...p);
    const d = t.map((x, k) => x - p[k]);
    const n = Math.hypot(...d);
    const v = d.map((x) => x / n);
    const q = [v[1], -v[0], 0, 1 - v[2]];
    const m = Math.hypot(...q);
    hand.quaternion.set(...q.map((x) => x / m));
  }, target);
  await page.waitForTimeout(300);
};
const row = async (name) => {
  const world = await page.evaluate((n) => window.__xr.menuRow(n), name);
  if (!world) return false;
  const { offset } = await snap();
  await aim(world.map((v, k) => v - offset[k]));
  await pinch();
  return true;
};
await aim([0.2, 6, -0.5]);
await pinch();
check(
  'pincer dans le vide ouvre le menu',
  await until(() => window.__xr.snapshot().menuVisible === true)
);
await shoot('xr-mains-menu');
check('la ligne « Le temps » est là', await row('xr:time'));
check('la page du temps s’ouvre', (await snap()).menuPage === 'time');
await row('xr:faster');
check('« Plus vite » au pincement', (await speed()) === minute, await speed());
await shoot('xr-mains-temps');
await row('xr:toggle');
check('« Pause » au pincement', await pausedNow());
await row('xr:realtime');
check(
  '« Temps réel » relance la lecture',
  !(await pausedNow()) && (await speed()) === realTime
);
await row('xr:back');
const before = await jumps();
await row('jupiter');
check(
  'une destination au pincement : un saut',
  await until(
    (b) => window.__xr.snapshot().counters.teleports === b + 1,
    before
  )
);
await page.waitForTimeout(600);
await aim([0.2, 6, -0.5]);
await pinch();
await until(() => window.__xr.snapshot().menuVisible === true);
check(
  'le retour à la place précédente est proposé',
  (await snap()).menuRows.includes('xr:return')
);
await row('xr:return');
check(
  'et il y ramène',
  await until(() => window.__xr.snapshot().counters.backs === 1)
);

await page.locator('#webxr-btn').dispatchEvent('click');
await until(() => window.__xr.snapshot().presenting === false);
await page.waitForTimeout(500);
check('sortie : plus aucune main dessinée', (await snap()).handJoints === 0);
check('aucune erreur de page', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed === 0 ? 'Tout passe.' : `${failed} échec(s).`);
process.exit(failed === 0 ? 0 : 1);
