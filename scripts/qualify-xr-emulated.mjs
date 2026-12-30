/* global document, window, localStorage, IWER, console, process, setTimeout */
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

async function open(query, setup) {
  const ctx = await browser.newContext({
    viewport: { width: 800, height: 450 },
    locale: 'en-US',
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
  if (setup) await setup(ctx);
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
  await page.locator('#webxr-btn').dispatchEvent('click');
  const entered = await waitFor(
    page,
    () => window.__xr?.snapshot().presenting === true
  );
  // Les manettes se déclarent juste après le début de session (IWER) : un geste plus tôt serait perdu.
  await page.waitForTimeout(500);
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

// --- 0. Légende réellement publiée, paginée dans le casque (`--real-caption <id>`, GAL-ENGINE-ADAPTIVE-002) :
// aucune interception, aucun contenu modifié (ni de la production ni du banc) : la visite telle que servie.
const realTour = opt('--real-caption', null);
if (realTour) {
  const tour = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), `src/registry/tours/${realTour}.json`),
      'utf8'
    )
  );
  const expected = tour.steps
    .filter((st) => st.kind === 'caption')
    .map((st) => st.text.en);
  const wc = (t) => t.split(/\s+/).filter(Boolean).length;
  const { ctx, page, errors } = await open(`mode=educ&tour=${realTour}`);
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 120_000 });
  await enterXR(page);
  const seen = [];
  const readCaption = async () => {
    const first = await snap(page);
    const parts = [];
    const read = (st) => {
      const blank = st.captionLines.indexOf('');
      parts.push(
        (blank < 0 ? st.captionLines : st.captionLines.slice(0, blank)).join(
          ' '
        )
      );
    };
    read(first);
    for (let i = 1; i < first.captionPages; i++) {
      await press(page, 'left', 'trigger');
      await waitFor(page, (n) => window.__xr.snapshot().captionPage === n, i);
      read(await snap(page));
    }
    return {
      pages: first.captionPages,
      text: parts.join(' '),
      key: first.captionKey,
    };
  };
  for (let step = 0; step < 3; step++) {
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === true,
      undefined,
      120_000
    );
    await page.waitForTimeout(800);
    const c = await readCaption();
    seen.push(c);
    const match = expected.find(
      (e) =>
        wc(e) === wc(c.text) &&
        c.text.startsWith(e.split(/\s+/).slice(0, 4).join(' '))
    );
    check(
      `étape ${step + 1} : ${c.pages} page(s), ${wc(c.text)} mots, texte identique à la fiche publiée`,
      Boolean(match),
      c.text.slice(0, 80)
    );
    // passer à l'étape suivante (dernière page : la gâchette avance)
    await press(page, 'left', 'trigger');
    await waitFor(
      page,
      (k) => window.__xr.snapshot().captionKey !== k,
      c.key,
      120_000
    );
  }
  check(
    'au moins une légende réelle tient sur plusieurs pages',
    seen.some((c) => c.pages > 1),
    seen.map((c) => c.pages).join(',')
  );
  check(
    'aucune erreur de page (légende réelle)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
  await browser.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length - bad}/${results.length} contrôles`);
  process.exit(bad ? 1 : 0);
}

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

// --- 5. Sessions successives : un geste produit EXACTEMENT une action (aucun écouteur ne survit à sa session)
if (!flag('--only-tour')) {
  const { ctx, page, errors } = await open('mode=explo');
  let ok = true;
  const detail = [];
  for (let i = 1; i <= 4; i++) {
    await enterXR(page);
    const before = await snap(page);
    await press(page, 'left', 'squeeze');
    await waitFor(page, () => window.__xr.snapshot().menuVisible === true);
    await press(page, 'left', 'squeeze');
    await waitFor(page, () => window.__xr.snapshot().menuVisible === false);
    const mid = await snap(page);
    const dToggles = mid.counters.menuToggles - before.counters.menuToggles;
    if (dToggles !== 2 || mid.squeezeHandles !== 2) ok = false;
    detail.push(`s${i}: ${dToggles} bascules, ${mid.squeezeHandles} écouteurs`);
    await page.evaluate(() => window.__xrdev.activeSession?.end());
    await waitFor(page, () => window.__xr.snapshot().presenting === false);
    const after = await snap(page);
    if (after.squeezeHandles !== 0 || after.listeners !== 0) ok = false;
  }
  check(
    '4 sessions : chaque geste produit exactement une action, aucun écouteur résiduel',
    ok,
    detail.join(' ; ')
  );

  // gestes rapprochés : l'historique n'est jamais dépilé pour un retour que le fondu refuse
  await enterXR(page);
  const jump = async (name) => {
    await press(page, 'left', 'squeeze');
    await waitFor(page, () => window.__xr.snapshot().menuVisible === true);
    const world = await page.evaluate((n) => window.__xr.menuRow(n), name);
    const off = await page.evaluate(() => window.__xr.snapshot().offset);
    await aimAt(
      page,
      'right',
      world.map((v, k) => v - off[k])
    );
    const h = (await snap(page)).history;
    await press(page, 'right', 'trigger');
    await waitFor(page, (n) => window.__xr.snapshot().history === n + 1, h);
    await waitFor(page, () => window.__xr.snapshot().fading === false);
    return (await snap(page)).offset;
  };
  const offA = await jump('mars');
  await jump('jupiter');
  const b0 = (await snap(page)).counters.backs;
  // Trois retours à 30 ms d'écart : le premier lance le fondu (280 ms), les deux autres arrivent PENDANT.
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() =>
      window.__xrdev.controllers.right.updateButtonValue('squeeze', 1)
    );
    await page.waitForTimeout(15);
    await page.evaluate(() =>
      window.__xrdev.controllers.right.updateButtonValue('squeeze', 0)
    );
    await page.waitForTimeout(15);
  }
  await waitFor(page, () => window.__xr.snapshot().fading === false);
  const rap = await snap(page);
  check(
    "3 retours en rafale : un seul accepté, l'historique garde la place suivante",
    rap.counters.backs - b0 === 1 &&
      rap.history === 1 &&
      JSON.stringify(rap.offset) === JSON.stringify(offA),
    `retours ${rap.counters.backs - b0}, historique ${rap.history}`
  );
  // une demande d'une visite close ou remplacée est jetée ; une demande courante est appliquée
  const o1 = (await snap(page)).offset;
  await page.evaluate(() => window.__xr.focus('saturn', -1));
  await page.waitForTimeout(900);
  const stale = await snap(page);
  check(
    'une demande de visite périmée est jetée (aucun saut, rien en attente)',
    JSON.stringify(stale.offset) === JSON.stringify(o1) &&
      stale.settling === false &&
      stale.fading === false
  );
  await page.evaluate(() => window.__xr.focus('saturn', 0));
  check(
    'une demande courante est appliquée',
    await waitFor(
      page,
      (o) => JSON.stringify(window.__xr.snapshot().offset) !== o,
      JSON.stringify(o1)
    )
  );
  check(
    'aucune erreur de page (sessions)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- 6. Fermeture pendant le chargement des phrases : aucun abonnement ne naît après la sortie
if (!flag('--only-tour')) {
  const { ctx, page, errors } = await open('mode=explo', async (c) => {
    await c.route(/dict-card-[a-zA-Z-]+(\.[a-z]+)?(\?.*)?$/, async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.continue();
    });
  });
  await page.locator('#webxr-btn').dispatchEvent('click');
  await waitFor(page, () => window.__xr?.snapshot().presenting === true);
  await page.evaluate(() => window.__xrdev.activeSession?.end());
  await waitFor(page, () => window.__xr.snapshot().presenting === false);
  await page.waitForTimeout(7000); // le chargement retardé se termine APRÈS la sortie
  const late = await snap(page);
  check(
    'sortie pendant le chargement des phrases : aucun abonnement tardif',
    late.listeners === 0,
    `abonnés ${late.listeners}`
  );
  // et la session suivante, normale, fonctionne
  check('la session suivante fonctionne', await enterXR(page));
  await press(page, 'left', 'squeeze');
  check(
    "le menu s'ouvre à la session suivante",
    await waitFor(page, () => window.__xr.snapshot().menuVisible === true)
  );
  check(
    'aucune erreur de page (chargement)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- 7. Légende longue : pagination complète, jamais affichée avant le saut qui la précède
{
  const { readFileSync } = fs;
  const tourPath = path.join(process.cwd(), 'src/registry/tours/kuiper.json');
  const tour = JSON.parse(readFileSync(tourPath, 'utf8'));
  const long = Array.from({ length: 150 }, (_, i) => `mot${i}`).join(' ');
  const words = long.split(' ').length;
  const firstCaption = tour.steps.findIndex((st) => st.kind === 'caption');
  tour.steps.unshift({ kind: 'wait', ms: 9000 }); // le temps d'entrer en immersion AVANT le premier lieu
  const firstCaptionIdx = firstCaption + 1;
  tour.steps[firstCaptionIdx].text.en = long;
  // Une sonde n'a AUCUN corps dans la scène : le joueur ne peut pas s'y rendre. (Un nom inventé ne convient plus :
  // depuis les mondes à la demande, le lecteur refuse une visite dont un monde est inconnu.)
  tour.steps.find((st) => st.kind === 'flyTo').body = '';
  const { ctx, page, errors } = await open(
    'mode=educ&tour=kuiper',
    async (c) => {
      await c.route(/\/registry\/tours\/kuiper\.json/, (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `export default ${JSON.stringify(tour)};`,
        })
      );
    }
  );
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await enterXR(page);
  await waitFor(
    page,
    () => window.__xr.snapshot().captionVisible === true,
    undefined,
    90_000
  );
  await waitFor(
    page,
    () =>
      document.querySelector('.stour-actions .stour-next')?.disabled === false,
    undefined,
    90_000
  );
  const seen = [];
  const readPage = async () => {
    const st = await snap(page);
    const blank = st.captionLines.indexOf('');
    seen.push(
      (blank < 0 ? st.captionLines : st.captionLines.slice(0, blank)).join(' ')
    );
    return st;
  };
  await page.waitForTimeout(800); // les limites de la scène arrivent avec la légende : la pagination se stabilise
  let st = await readPage();
  const pages = st.captionPages;
  check(
    'une légende de 150 mots tient sur plusieurs pages',
    pages > 1,
    `${pages} pages`
  );
  for (let i = 1; i < pages; i++) {
    await press(page, 'left', 'trigger');
    await waitFor(page, (n) => window.__xr.snapshot().captionPage === n, i);
    st = await readPage();
  }
  const got = seen.join(' ').split(/\s+/).filter(Boolean).length;
  check(
    'toutes les pages réunies portent les 150 mots (rien de tronqué)',
    got === words,
    `${got} mots sur ${words}`
  );
  check(
    'la gâchette a tourné chaque page une fois',
    st.counters.pages === pages - 1 && st.counters.nexts === 0,
    JSON.stringify(st.counters)
  );
  check(
    'un lieu sans corps dans la scène : la légende dit que le joueur ne peut pas s y rendre',
    (await snap(page)).captionLines.some((l) => /not reachable/i.test(l)),
    JSON.stringify((await snap(page)).captionLines.slice(-4))
  );
  await press(page, 'left', 'trigger'); // dernière page : « suivant » passe à l'étape
  check(
    "après la dernière page, la gâchette passe à l'étape suivante",
    await waitFor(
      page,
      (k) => window.__xr.snapshot().captionKey !== k,
      st.captionKey,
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
  // 2e légende -> vol vers Éris : on échantillonne pendant le saut (30 ms), la légende ne doit jamais être visible saut en cours
  const k2 = (await snap(page)).captionKey;
  await press(page, 'left', 'trigger');
  await waitFor(
    page,
    (k) => window.__xr.snapshot().captionKey !== k,
    k2,
    90_000
  );
  await waitFor(
    page,
    () =>
      window.__xr.snapshot().settling === false &&
      window.__xr.snapshot().captionVisible === true,
    undefined,
    30_000
  );
  const trace = (await snap(page)).trace;
  // L'ordre MESURÉ par la session : entre « saut demandé » et « saut terminé », aucune légende n'est montrée.
  let inside = false;
  let shownInside = 0;
  let jumps = 0;
  for (const e of trace) {
    if (e === 'settle-start') {
      inside = true;
      jumps++;
    } else if (e === 'settle-end') inside = false;
    else if (inside && e.startsWith('shown:')) shownInside++;
  }
  check(
    "aucune légende n'est montrée entre la demande d'un saut et son application",
    shownInside === 0 && jumps >= 1,
    `${jumps} sauts, ${shownInside} légendes montrées pendant un saut`
  );
  const lastApplied = trace.lastIndexOf('applied');
  check(
    "la légende de l'étape suivante est montrée APRÈS le saut appliqué",
    lastApplied >= 0 &&
      trace.slice(lastApplied).some((e) => e.startsWith('shown:')),
    trace.slice(-5).join(' > ')
  );
  check(
    'aucune erreur de page (légende longue)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- 8. Ce que l'immersion ne reproduit pas est DIT : point de vue (from/side), plongée, objet sans corps
for (const [tourId, needle, label, clicks] of [
  ['eclipse', /viewpoint/i, 'point de vue (from)', 1],
  ['mars-valles-olympus', /Dive to a place/i, 'plongée', 0],
]) {
  const { ctx, page, errors } = await open(`mode=educ&tour=${tourId}`);
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 90_000 });
  await enterXR(page);
  let said = false;
  for (let round = 0; round <= clicks && !said; round++) {
    await waitFor(
      page,
      () =>
        document.querySelector('.stour-actions .stour-next')?.disabled ===
        false,
      undefined,
      120_000
    );
    said = await waitFor(
      page,
      (src) =>
        window.__xr
          .snapshot()
          .captionLines.some((l) => new RegExp(src, 'i').test(l)),
      needle.source,
      15_000
    );
    if (!said && round < clicks) {
      const k = (await snap(page)).captionKey;
      await press(page, 'left', 'trigger');
      await waitFor(
        page,
        (key) => window.__xr.snapshot().captionKey !== key,
        k,
        90_000
      );
    }
  }
  check(
    `limite dite en immersion : ${label}`,
    said,
    JSON.stringify((await snap(page)).captionLines.slice(-4))
  );
  check(
    `la visite continue (${tourId}) : une étape attend un geste`,
    await page.evaluate(
      () =>
        document.querySelector('.stour-actions .stour-next')?.disabled === false
    )
  );
  check(
    `aucune erreur de page (${tourId})`,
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
