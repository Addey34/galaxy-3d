/* global document, window, localStorage, IWER, console, process */
/**
 * Qualification de l'ENTRÉE d'une visite guidée depuis le casque, en WebXR ÉMULÉ (GAL-XR-TOUR-ENTRY-001).
 * Hors `verify` et hors CI : IWER (paquet npm `iwer`) n'est PAS une dépendance du dépôt.
 *
 *   IWER_DIR=<dossier où `npm i iwer` a été fait> node scripts/qualify-xr-tour-entry.mjs \
 *     [--origin http://localhost:5284] [--software] [--json]
 *
 * Ce que cela prouve : le câblage (menu des visites paginé, démarrage par la gâchette, légende, suivant, fermeture,
 * changement de visite, fin de session pendant une visite, un geste = une action, bureau inchangé).
 * Ce que cela NE prouve PAS : casque, manettes, mains, stéréo, confort, latence, lisibilité réelle du panneau.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const origin = opt('--origin', 'http://localhost:5284');
const iwerDir = process.env.IWER_DIR;
if (!iwerDir) {
  console.error('IWER_DIR manquant : dossier où `npm i iwer` a été fait.');
  process.exit(2);
}
const iwerSrc = fs.readFileSync(
  path.join(iwerDir, 'node_modules/iwer/build/iwer.min.js'),
  'utf8'
);
const slow = flag('--software') ? 90_000 : 30_000;

// La compatibilité est relue ICI dans les fiches (même règle que `tourXRLimits`) : ni liste ni titre recopiés.
const tourDir = path.join(process.cwd(), 'src/registry/tours');
const order = JSON.parse(
  fs.readFileSync(path.join(tourDir, 'order.json'), 'utf8')
).order;
const limitsOf = (id) => {
  const steps = JSON.parse(
    fs.readFileSync(path.join(tourDir, `${id}.json`), 'utf8')
  ).steps;
  return steps.some(
    (s) =>
      s.kind === 'approachCraft' ||
      s.kind === 'inspectCraft' ||
      s.kind === 'diveTo' ||
      (s.kind === 'flyTo' && (s.from || s.side))
  );
};
const COMPATIBLE = 'kuiper';
const PARTIAL = 'eclipse';
const SECOND = 'galileans';
const PER_PAGE = 6;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  if (!flag('--json')) console.log(`${ok ? 'OK ' : 'KO '} ${name} ${detail}`);
};
check(
  `fiches : ${COMPATIBLE} complète, ${PARTIAL} partielle (lu dans les étapes)`,
  !limitsOf(COMPATIBLE) && limitsOf(PARTIAL)
);

const browser = await chromium.launch({
  args: flag('--software')
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--ignore-gpu-blocklist'],
});

async function open(query, withXR = true) {
  return open_at('', query, withXR);
}
async function open_at(pathPrefix, query, withXR = true) {
  const ctx = await browser.newContext({
    viewport: { width: 800, height: 450 },
    locale: 'en-US',
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
  if (withXR) {
    await ctx.addInitScript(iwerSrc);
    await ctx.addInitScript(() => {
      const d = new IWER.XRDevice(IWER.metaQuest3);
      d.installRuntime({ forceInstall: true });
      window.__xrdev = d;
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/${pathPrefix}?debug-xr&${query}`);
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 120_000 });
  return { ctx, page, errors };
}

const snap = (page) => page.evaluate(() => window.__xr?.snapshot());
const waitFor = async (page, fn, arg, timeout = slow) => {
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
  await page.waitForTimeout(500);
  return entered;
}
async function aimAt(page, hand, target) {
  await page.evaluate(
    ([h, t]) => {
      const c = window.__xrdev.controllers[h];
      const p = [0, 1.5, 0];
      const d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      const n = Math.hypot(...d);
      const v = d.map((x) => x / n);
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
/** Vise la ligne `name` du menu avec la main droite et tire la gâchette. */
async function pickRow(page, name) {
  const world = await page.evaluate((n) => window.__xr.menuRow(n), name);
  if (!Array.isArray(world)) return false;
  const off = await page.evaluate(() => window.__xr.snapshot().offset);
  await aimAt(
    page,
    'right',
    world.map((v, k) => v - off[k])
  );
  await press(page, 'right', 'trigger');
  return true;
}
async function openMenu(page) {
  await press(page, 'left', 'squeeze');
  return waitFor(page, () => window.__xr.snapshot().menuVisible === true);
}
/** Ouvre la liste des visites et tourne les pages jusqu'à la ligne de la visite. */
async function reachTour(page, id) {
  const rows = (await snap(page)).menuRows;
  if (!rows.includes('xr:tours')) return false;
  await pickRow(page, 'xr:tours');
  await waitFor(page, () => window.__xr.snapshot().menuPage === 0);
  for (let i = 0; i < 6; i++) {
    const { menuRows } = await snap(page);
    if (menuRows.includes(`tour:${id}`)) return true;
    const before = (await snap(page)).menuPage;
    await pickRow(page, 'xr:next');
    await waitFor(page, (b) => window.__xr.snapshot().menuPage !== b, before);
  }
  return false;
}
const cardVisible = (page) => page.locator('.stour-card').isVisible();
const cardTitleKey = (page) =>
  page.evaluate(() => window.__xr.snapshot().captionKey.split('|')[0]);

// --- A. Le menu liste les visites, par pages, et revient aux destinations
{
  const { ctx, page, errors } = await open('mode=educ');
  check('entrée en session émulée', await enterXR(page));
  check('la prise gauche ouvre le menu', await openMenu(page));
  const first = await snap(page);
  check(
    'page « destinations » : une ligne Visites guidées',
    first.menuPage === 'destinations' && first.menuRows.includes('xr:tours'),
    JSON.stringify(first.menuRows)
  );
  await pickRow(page, 'xr:tours');
  check(
    'la gâchette sur « Visites guidées » ouvre la page 0',
    await waitFor(page, () => window.__xr.snapshot().menuPage === 0)
  );
  const p0 = await snap(page);
  const tourRows = p0.menuRows.filter((r) => r.startsWith('tour:'));
  check(
    `page 0 : ${PER_PAGE} visites dans l'ordre de order.json, suivant, retour`,
    JSON.stringify(tourRows) ===
      JSON.stringify(order.slice(0, PER_PAGE).map((i) => `tour:${i}`)) &&
      p0.menuRows.includes('xr:next') &&
      p0.menuRows.includes('xr:back') &&
      !p0.menuRows.includes('xr:prev'),
    JSON.stringify(p0.menuRows)
  );
  await pickRow(page, 'xr:next');
  await waitFor(page, () => window.__xr.snapshot().menuPage === 1);
  const p1 = await snap(page);
  check(
    'page 1 : visites suivantes et page précédente proposée',
    p1.menuRows.includes(`tour:${order[PER_PAGE]}`) &&
      p1.menuRows.includes('xr:prev')
  );
  await pickRow(page, 'xr:prev');
  check(
    'page précédente',
    await waitFor(page, () => window.__xr.snapshot().menuPage === 0)
  );
  await pickRow(page, 'xr:back');
  check(
    'retour aux destinations',
    await waitFor(
      page,
      () => window.__xr.snapshot().menuPage === 'destinations'
    )
  );
  check(
    'aucun démarrage de visite par la navigation du menu',
    !(await cardVisible(page))
  );
  check(
    'aucune erreur de page (menu)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- B. Démarrer une visite complète : légende, suivant, fermeture ; puis changer de visite
{
  const { ctx, page, errors } = await open('mode=educ');
  await enterXR(page);
  await openMenu(page);
  check(`le menu atteint ${COMPATIBLE}`, await reachTour(page, COMPATIBLE));
  await pickRow(page, `tour:${COMPATIBLE}`);
  check(
    'la carte de la visite s’ouvre',
    await waitFor(
      page,
      () =>
        !!document.querySelector('.stour-card') &&
        !document.querySelector('.stour-card').hidden
    )
  );
  check('le menu se ferme au choix', (await snap(page)).menuVisible === false);
  check(
    'la légende apparaît dans le casque',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === true,
      undefined,
      120_000
    )
  );
  const k1 = (await snap(page)).captionKey;
  await waitFor(
    page,
    () =>
      document.querySelector('.stour-actions .stour-next')?.disabled === false,
    undefined,
    120_000
  );
  await press(page, 'left', 'trigger');
  check(
    'la gâchette gauche passe à l’étape suivante',
    await waitFor(
      page,
      (k) => window.__xr.snapshot().captionKey !== k,
      k1,
      120_000
    )
  );
  const mid = await snap(page);
  check(
    'un geste = un « suivant » (compteur)',
    mid.counters.nexts >= 1 && mid.listeners === 1,
    JSON.stringify(mid.counters)
  );
  await press(page, 'left', 'squeeze');
  check(
    'la prise gauche ferme la visite',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === false,
      undefined,
      60_000
    )
  );
  check(
    'la carte DOM est fermée',
    await waitFor(
      page,
      () => document.querySelector('.stour-card')?.hidden === true
    )
  );
  // Changer de visite : le menu se rouvre à la page des destinations ; on choisit une AUTRE visite.
  check('le menu se rouvre après la fermeture', await openMenu(page));
  check(
    '… à la page des destinations',
    (await snap(page)).menuPage === 'destinations'
  );
  check(`le menu atteint ${SECOND}`, await reachTour(page, SECOND));
  await pickRow(page, `tour:${SECOND}`);
  check(
    'la seconde visite démarre',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === true,
      undefined,
      120_000
    )
  );
  const second = await cardTitleKey(page);
  check(
    'c’est une autre visite que la première',
    second && second !== k1.split('|')[0],
    second
  );
  check(
    'un seul abonné à la vue (aucune fuite)',
    (await snap(page)).listeners === 1
  );
  check(
    'aucune erreur de page (visites)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- C. Visite partielle : proposée, démarre, et la limite est DITE dans le casque
{
  const { ctx, page, errors } = await open('mode=educ');
  await enterXR(page);
  await openMenu(page);
  check(`le menu atteint ${PARTIAL}`, await reachTour(page, PARTIAL));
  await pickRow(page, `tour:${PARTIAL}`);
  check(
    'la visite partielle démarre',
    await waitFor(
      page,
      () => window.__xr.snapshot().captionVisible === true,
      undefined,
      120_000
    )
  );
  let said = false;
  for (let round = 0; round < 4 && !said; round++) {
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
      () =>
        window.__xr.snapshot().captionLines.some((l) => /viewpoint/i.test(l)),
      undefined,
      8_000
    );
    if (!said) {
      const k = (await snap(page)).captionKey;
      await press(page, 'left', 'trigger');
      await waitFor(
        page,
        (key) => window.__xr.snapshot().captionKey !== key,
        k,
        120_000
      );
    }
  }
  check(
    'la limite (point de vue non reproduit) est dite sur le panneau',
    said,
    JSON.stringify((await snap(page)).captionLines.slice(-4))
  );
  check(
    'aucune erreur de page (partielle)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- D. Fin de session pendant une visite lancée depuis le casque ; une session neuve repart de zéro
{
  const { ctx, page, errors } = await open('mode=educ');
  let ok = true;
  const detail = [];
  for (let i = 1; i <= 3; i++) {
    await enterXR(page);
    const before = await snap(page);
    await openMenu(page);
    await press(page, 'left', 'squeeze'); // referme le menu : 2 bascules
    await waitFor(page, () => window.__xr.snapshot().menuVisible === false);
    const mid = await snap(page);
    const d = mid.counters.menuToggles - before.counters.menuToggles;
    detail.push(`s${i}: ${d} bascules`);
    if (d !== 2 || mid.squeezeHandles !== 2) ok = false;
    if (i === 3) {
      await openMenu(page);
      await reachTour(page, COMPATIBLE);
      await pickRow(page, `tour:${COMPATIBLE}`);
      await waitFor(
        page,
        () => window.__xr.snapshot().captionVisible === true,
        undefined,
        120_000
      );
    }
    await page.evaluate(() => window.__xrdev.activeSession?.end());
    await waitFor(page, () => window.__xr.snapshot().presenting === false);
    const after = await snap(page);
    if (
      after.squeezeHandles !== 0 ||
      after.listeners !== 0 ||
      after.captionVisible ||
      after.menuVisible
    )
      ok = false;
  }
  check(
    '3 sessions dont la dernière finie en pleine visite : un geste = une action, aucun écouteur résiduel',
    ok,
    detail.join(' ; ')
  );
  check(
    'la visite lancée depuis le casque continue sur le bureau (carte ouverte)',
    await cardVisible(page)
  );
  await page.locator('.stour-close').dispatchEvent('click');
  check(
    '… et se ferme au bureau',
    await waitFor(
      page,
      () => document.querySelector('.stour-card')?.hidden === true,
      undefined,
      60_000
    )
  );
  check(
    'aucune erreur de page (fin de session)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- F. Pages de hauteurs différentes : texture recréée, ressources GPU stables, aucune erreur WebGL
{
  const { ctx, page, errors } = await open('mode=educ&debug-perf');
  const gl = [];
  page.on('console', (m) => {
    if (
      (m.type() === 'error' || m.type() === 'warning') &&
      /webgl|gl_invalid|invalid_|texture/i.test(m.text())
    )
      gl.push(m.text().slice(0, 160));
  });
  const gpu = () =>
    page.evaluate(() => {
      const s = window.perfProbe?.snapshot?.();
      return s ? `${s.textures.count}/${s.geometries.count}` : null;
    });
  await enterXR(page);
  await openMenu(page);
  const sizes = new Set([(await snap(page)).menuRows.length]);
  let interactions = true;
  const cycle = async () => {
    await pickRow(page, 'xr:tours');
    if (!(await waitFor(page, () => window.__xr.snapshot().menuPage === 0)))
      interactions = false;
    let s = await snap(page);
    sizes.add(s.menuRows.length);
    while (s.menuRows.includes('xr:next')) {
      const b = s.menuPage;
      await pickRow(page, 'xr:next');
      if (
        !(await waitFor(page, (n) => window.__xr.snapshot().menuPage !== n, b))
      )
        interactions = false;
      s = await snap(page);
      sizes.add(s.menuRows.length);
    }
    await pickRow(page, 'xr:back');
    if (
      !(await waitFor(
        page,
        () => window.__xr.snapshot().menuPage === 'destinations'
      ))
    )
      interactions = false;
    sizes.add((await snap(page)).menuRows.length);
  };
  await cycle();
  await page.waitForTimeout(800);
  const afterOne = await gpu();
  await cycle();
  await cycle();
  await page.waitForTimeout(800);
  const afterThree = await gpu();
  check(
    'pages de tailles différentes (destinations, pages pleines, dernière page)',
    sizes.size >= 3,
    JSON.stringify([...sizes])
  );
  check(
    'chaque changement de page reste visée et cliquable (3 allers-retours)',
    interactions
  );
  check(
    'le retour aux destinations garde le menu visible et ses lignes visables',
    (await snap(page)).menuVisible === true &&
      Array.isArray(await page.evaluate(() => window.__xr.menuRow('xr:tours')))
  );
  check(
    'ressources GPU stables (textures/géométries) après 1 puis 3 cycles',
    afterOne !== null && afterOne === afterThree,
    `${afterOne} -> ${afterThree}`
  );
  check(
    'aucune erreur ni avertissement WebGL',
    gl.length === 0,
    gl.join(' | ')
  );
  check(
    'aucune erreur de page (tailles de pages)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- G. Remise à zéro du menu entre deux sessions ; module des visites indisponible
{
  const { ctx, page, errors } = await open('mode=educ');
  await enterXR(page);
  await openMenu(page);
  await pickRow(page, 'xr:tours');
  await waitFor(page, () => window.__xr.snapshot().menuPage === 0);
  const onTours = (await snap(page)).menuRows.some((r) =>
    r.startsWith('tour:')
  );
  await page.evaluate(() => window.__xrdev.activeSession?.end());
  await waitFor(page, () => window.__xr.snapshot().presenting === false);
  const ended = await snap(page);
  check(
    'session close sur une page de visites : le menu revient aux destinations, sans ligne de visite',
    onTours &&
      ended.menuPage === 'destinations' &&
      !ended.menuRows.some((r) => r.startsWith('tour:') || r.startsWith('xr:')),
    JSON.stringify(ended.menuRows)
  );
  check(
    'aucune erreur de page (retombée)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}
{
  // Le morceau des visites est refusé dès le départ : le menu reste celui des destinations, sans erreur.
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
  await ctx.route(/webxrTourMenu/, (route) => route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/?debug-xr&mode=educ`);
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 120_000 });
  let ok = true;
  const detail = [];
  for (let i = 1; i <= 2; i++) {
    await enterXR(page);
    await openMenu(page);
    const s = await snap(page);
    const dest =
      s.menuPage === 'destinations' && !s.menuRows.some((r) => r.includes(':'));
    detail.push(`s${i}: ${s.menuRows.length} lignes`);
    if (!dest || s.menuRows.length < 9) ok = false;
    await page.evaluate(() => window.__xrdev.activeSession?.end());
    await waitFor(page, () => window.__xr.snapshot().presenting === false);
  }
  check(
    'module des visites indisponible : deux sessions, menu des destinations seul, retombée propre',
    ok,
    detail.join(' ; ')
  );
  check(
    'aucune erreur de page (module refusé)',
    errors.length === 0,
    errors.join(' | ')
  );
  await ctx.close();
}

// --- H. Le panneau dans les quatre langues : phrases traduites, tenant dans la largeur du panneau
{
  const fontStack = fs
    .readFileSync(path.join(process.cwd(), 'src/ui/webxrMenu.ts'), 'utf8')
    .match(/const FONT_STACK =\s*("[^"]+"|'[^']+')/)?.[1]
    .slice(1, -1);
  const ROOM = 640 - 72;
  const prefix = { en: '', fr: 'fr/', es: 'es/', 'pt-BR': 'pt-br/' };
  const seenTitles = {};
  for (const locale of ['en', 'fr', 'es', 'pt-BR']) {
    const { ctx, page, errors } = await open_at(
      `${prefix[locale]}`,
      'mode=educ'
    );
    await enterXR(page);
    await openMenu(page);
    await waitFor(
      page,
      () => window.__xr.snapshot().menuRows.includes('xr:tours'),
      undefined,
      30_000
    );
    const dest = (await snap(page)).menuLabels;
    await pickRow(page, 'xr:tours');
    await waitFor(page, () => window.__xr.snapshot().menuPage === 0);
    const tours = (await snap(page)).menuLabels;
    seenTitles[locale] = tours.title;
    const widths = await page.evaluate(
      ([stack, texts]) => {
        const c = document.createElement('canvas').getContext('2d');
        c.font = `400 32px ${stack}`;
        return texts.map((t) => c.measureText(t).width);
      },
      [fontStack, [...dest.labels, ...tours.labels]]
    );
    const keyLike = [
      dest.title,
      dest.hint,
      tours.title,
      tours.hint,
      ...dest.labels,
      ...tours.labels,
    ].filter((t) => /^webxr\./.test(t) || t === '');
    const fiches = JSON.parse(
      fs.readFileSync(path.join(tourDir, `${order[0]}.json`), 'utf8')
    ).title[locale];
    // Le libellé est le titre rogné (30 caractères avec la marque « partiel ») : on compare ce qui reste du titre.
    const first = (tours.labels[0] ?? '')
      .replace(/\s\([^)]*\)$/u, '')
      .replace(/…$/u, '');
    check(
      `${locale} : panneau lisible (pas de clé brute, tout tient dans ${ROOM}px, 1re visite = titre de la fiche)`,
      keyLike.length === 0 &&
        widths.every((w) => w <= ROOM) &&
        first.length > 8 &&
        fiches.startsWith(first),
      `${tours.title} | ${tours.labels[0]} | max ${Math.round(Math.max(...widths))}px | ${keyLike.join(',')}`
    );
    check(
      `${locale} : aucune erreur de page (panneau)`,
      errors.length === 0,
      errors.join(' | ')
    );
    await ctx.close();
  }
  check(
    'les titres du panneau en fr, es et pt-BR diffèrent de l’anglais (es et pt-BR peuvent coïncider)',
    seenTitles.fr !== seenTitles.en &&
      seenTitles.es !== seenTitles.en &&
      seenTitles['pt-BR'] !== seenTitles.en,
    JSON.stringify(seenTitles)
  );
}

// --- E. Bureau inchangé : sans session, le lecteur démarre par ?tour= et par le sélecteur, comme avant
{
  const { ctx, page, errors } = await open(
    'mode=educ&tour=' + COMPATIBLE,
    false
  );
  await page
    .locator('.stour-card')
    .waitFor({ state: 'visible', timeout: 120_000 });
  check('bureau : ?tour= ouvre la carte', true);
  await page.locator('.stour-close').dispatchEvent('click');
  check(
    'bureau : la carte se ferme',
    await waitFor(
      page,
      () => document.querySelector('.stour-card')?.hidden === true,
      undefined,
      60_000
    )
  );
  check(
    'bureau : aucune erreur de page',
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
