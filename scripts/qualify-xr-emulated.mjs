/* global document, window, localStorage, IWER, console, process */
/**
 * Qualification de la navigation et des visites en WebXR ÉMULÉ (GAL-IMMERSIVE-EXPLORATION-003). Hors `verify`
 * et hors CI : IWER (Immersive Web Emulator Runtime, paquet npm `iwer`) n'est PAS une dépendance du dépôt.
 * Installer ailleurs (`npm i iwer` dans un dossier à soi) puis :
 *
 *   IWER_DIR=<dossier> node scripts/qualify-xr-emulated.mjs [--origin http://localhost:5273] [--software] [--json]
 *
 * Ce que cela prouve : le câblage (sélection au rayon, saut discret avec fondu, plancher d'approche, retour,
 * légende de visite dans le casque, gestes de la main gauche, sortie de session). Ce que cela NE prouve PAS :
 * le confort, la latence, la performance d'un casque ; aucun casque ni manette réels n'ont servi.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const origin = opt('--origin', 'http://localhost:5273');
const iwerDir = process.env.IWER_DIR;
if (!iwerDir) {
  console.error('IWER_DIR manquant : dossier où `npm i iwer` a été fait.');
  process.exit(2);
}
const iwerSrc = fs.readFileSync(
  path.join(iwerDir, 'node_modules/iwer/build/iwer.min.js'),
  'utf8'
);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  if (!flag('--json')) console.log(`${ok ? 'OK ' : 'KO '} ${name} ${detail}`);
};

const browser = await chromium.launch({
  args: flag('--software')
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--ignore-gpu-blocklist'],
});

async function open(query) {
  const ctx = await browser.newContext({
    viewport: { width: 800, height: 450 },
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
  await ctx.addInitScript(iwerSrc);
  await ctx.addInitScript(() => {
    const d = new IWER.XRDevice(IWER.metaQuest3);
    d.installRuntime({ forceInstall: true });
    window.__xrdev = d;
  });
  const page = await ctx.newPage();
  const errors = [];
  if (flag('--trace')) {
    page.on('console', (m) => console.log('  [page]', m.text().slice(0, 160)));
    page.on('framenavigated', (f) => console.log('  [nav]', f.url()));
    page.on('crash', () => console.log('  [CRASH]'));
  }
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/?debug-xr&${query}`);
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 90_000 });
  return { ctx, page, errors };
}

const snap = (page) => page.evaluate(() => window.__xr?.snapshot());
const waitFor = async (
  page,
  fn,
  arg,
  timeout = flag('--software') ? 90_000 : 20_000
) => {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 150 });
    return true;
  } catch {
    return false;
  }
};
async function enterXR(page) {
  await page.locator('#webxr-btn').click();
  const entered = await waitFor(
    page,
    () => window.__xr?.snapshot().presenting === true
  );
  return entered;
}
/** Vise un point monde avec la manette `hand` (position fixe à 1,5 m), puis appuie sur le bouton. */
async function aimAt(page, hand, target) {
  await page.evaluate(
    ([h, t]) => {
      const c = window.__xrdev.controllers[h];
      const p = [0, 1.5, 0];
      const d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      const n = Math.hypot(...d);
      const v = d.map((x) => x / n);
      // quaternion qui amène (0,0,-1) sur v
      const f = [0, 0, -1];
      const dot = f[0] * v[0] + f[1] * v[1] + f[2] * v[2];
      let q;
      if (dot < -0.999999) q = [0, 1, 0, 0];
      else {
        const cx = [
          f[1] * v[2] - f[2] * v[1],
          f[2] * v[0] - f[0] * v[2],
          f[0] * v[1] - f[1] * v[0],
        ];
        q = [cx[0], cx[1], cx[2], 1 + dot];
        const m = Math.hypot(...q);
        q = q.map((x) => x / m);
      }
      c.position.set(p[0], p[1], p[2]);
      c.quaternion.set(q[0], q[1], q[2], q[3]);
    },
    [hand, target]
  );
  await page.waitForTimeout(250);
}
const press = async (page, hand, button) => {
  await page.evaluate(
    ([h, b]) => window.__xrdev.controllers[h].updateButtonValue(b, 1),
    [hand, button]
  );
  await page.waitForTimeout(120);
  await page.evaluate(
    ([h, b]) => window.__xrdev.controllers[h].updateButtonValue(b, 0),
    [hand, button]
  );
};

// --- 1. Téléportation en Explo : saut discret, plancher d'approche, retour
if (!flag('--only-tour')) {
  const { ctx, page, errors } = await open('mode=explo');
  check('entrée en session émulée', await enterXR(page));
  const radius = await page.evaluate(() => window.__xr.radius('mars'));
  const before = await snap(page);
  // 1a. Mars est invisible depuis le Soleil (vraie échelle) : la voie est le menu, ouvert par la prise gauche.
  await press(page, 'left', 'squeeze');
  check(
    'la prise gauche ouvre le menu des destinations',
    await waitFor(page, () => window.__xr.snapshot().menuVisible === true)
  );
  const row = await page.evaluate(() => window.__xr.menuRow('mars'));
  check('Mars est une ligne du menu', Array.isArray(row));
  await aimAt(page, 'right', row);
  await press(page, 'right', 'trigger');
  const moved = await waitFor(page, () => window.__xr.snapshot().history === 1);
  const after = await snap(page);
  const mars = await page.evaluate(() => window.__xr.bodyWorld('mars'));
  const dist = Math.hypot(...after.offset.map((v, i) => v - mars[i]));
  check(
    'la gâchette sur la ligne téléporte devant Mars',
    moved,
    JSON.stringify(after.offset)
  );
  check('le menu se ferme après le choix', after.menuVisible === false);
  check(
    'arrivée à 1,5 rayon ou plus',
    dist >= radius * 1.5 - 1e-6,
    `distance ${dist.toFixed(5)} rayon ${radius.toFixed(5)}`
  );
  check(
    'le fondu est fini',
    await waitFor(page, () => window.__xr.snapshot().fading === false)
  );
  check(
    'le joueur a bougé',
    JSON.stringify(before.offset) !== JSON.stringify(after.offset)
  );
  // retour d'un cran : prise droite
  await press(page, 'right', 'squeeze');
  const back = await waitFor(
    page,
    (o) => JSON.stringify(window.__xr.snapshot().offset) === o,
    JSON.stringify(before.offset)
  );
  const home = await snap(page);
  check(
    'la prise revient à la position quittée',
    back && JSON.stringify(home.offset) === JSON.stringify(before.offset),
    JSON.stringify(home.offset)
  );
  // sortie de session pendant un fondu : aucune erreur, état remis
  await press(page, 'left', 'squeeze');
  await waitFor(page, () => window.__xr.snapshot().menuVisible === true);
  await aimAt(
    page,
    'right',
    await page.evaluate(() => window.__xr.menuRow('jupiter'))
  );
  await press(page, 'right', 'trigger');
  await page.evaluate(() => window.__xrdev.activeSession?.end());
  const ended = await waitFor(
    page,
    () => window.__xr.snapshot().presenting === false
  );
  const post = await snap(page);
  check(
    'sortie XR pendant le fondu',
    ended && post.fading === false && post.history === 0,
    JSON.stringify(post)
  );
  check(
    'aucune erreur de page (téléportation)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- 2. Visite en immersion : légende, suivant à la gâchette gauche, fermeture à la prise gauche
{
  const { ctx, page, errors } = await open('mode=educ&tour=kuiper');
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 60_000 });
  check('entrée en session pendant une visite', await enterXR(page));
  check(
    'la légende apparaît dans le casque',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === true,
      undefined,
      60_000
    )
  );
  // Une étape qui attend un geste : « suivant » est la gâchette gauche, pas une sélection.
  const waiting = await waitFor(
    page,
    () =>
      document.querySelector('.stour-actions .stour-next')?.disabled === false,
    undefined,
    90_000
  );
  check('une étape attend un geste', waiting);
  const first = await snap(page);
  check(
    'le vol de la visite place le joueur devant Pluton (saut discret)',
    JSON.stringify(first.offset) !== '[0,0,0]',
    JSON.stringify(first.offset)
  );
  await press(page, 'left', 'trigger');
  check(
    "la gâchette gauche passe à l'étape suivante",
    await waitFor(
      page,
      (k) => window.__xr.snapshot().captionKey !== k,
      first.captionKey,
      90_000
    )
  );
  await waitFor(
    page,
    () =>
      document.querySelector('.stour-actions .stour-next')?.disabled === false,
    undefined,
    90_000
  );
  await press(page, 'left', 'trigger');
  check(
    'le vol vers Éris déplace le joueur ailleurs',
    await waitFor(
      page,
      (o) => JSON.stringify(window.__xr.snapshot().offset) !== o,
      JSON.stringify(first.offset),
      90_000
    )
  );
  await press(page, 'left', 'squeeze');
  check(
    'la prise gauche ferme la visite',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === false,
      undefined,
      30_000
    )
  );
  check(
    'la carte DOM est fermée',
    await page.locator('.stour-card').isHidden()
  );
  await ctx.close();
  check(
    'aucune erreur de page (visite)',
    errors.length === 0,
    errors.join(' | ')
  );
}

// --- 3. L'entrée en VR arrive devant le corps que le bureau suivait (pas dans le Soleil)
if (!flag('--only-tour')) {
  const { ctx, page, errors } = await open('mode=explo&body=jupiter');
  await page.waitForTimeout(4000);
  check('entrée en session avec Jupiter suivi', await enterXR(page));
  const jup = await page.evaluate(() => window.__xr.bodyWorld('jupiter'));
  const at = await snap(page);
  const d = Math.hypot(...at.offset.map((v, i) => v - jup[i]));
  check(
    'le joueur arrive près de Jupiter, pas a l origine',
    JSON.stringify(at.offset) !== '[0,0,0]' && d < 1,
    `distance ${d.toFixed(4)}`
  );
  check(
    'aucune erreur de page (entrée)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- 4. Une étape d'engin n'est pas proposée en immersion : la visite continue et le dit
{
  const { ctx, page, errors } = await open('mode=educ&tour=exomars-tgo-mars');
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 60_000 });
  check('entrée en session pendant la visite ExoMars', await enterXR(page));
  await waitFor(
    page,
    () =>
      document.querySelector('.stour-actions .stour-next')?.disabled === false,
    undefined,
    120_000
  );
  await press(page, 'left', 'trigger'); // passe l'événement, arrive à l'approche de l'engin
  const said = await waitFor(
    page,
    () => window.__xr.snapshot().captionLines.some((l) => /VR|RV/.test(l)),
    undefined,
    120_000
  );
  check(
    "la visite dit que l'approche n'est pas proposée en VR",
    said,
    JSON.stringify((await snap(page)).captionLines.slice(-3))
  );
  const chipState = await page
    .locator('#craft-presence-chip')
    .getAttribute('data-state')
    .catch(() => null);
  check(
    "aucun modèle d'engin n'a été posé en immersion",
    chipState !== 'shown',
    String(chipState)
  );
  await press(page, 'left', 'squeeze');
  check(
    'la prise gauche ferme la visite',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === false,
      undefined,
      30_000
    )
  );
  check(
    'aucune erreur de page (engin)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
if (flag('--json')) console.log(JSON.stringify({ origin, results }, null, 2));
else
  console.log(
    `\n${results.length - failed.length}/${results.length} contrôles`
  );
process.exit(failed.length ? 1 : 0);
