/* global console, process, document, localStorage, window, getComputedStyle, setTimeout */
/**
 * QUALIFICATION DU CIBLAGE D'UN ENGIN (GAL-SPACECRAFT-TARGET-EXCELLENCE-001).
 *
 * Le propriétaire disait : « quand je cible un engin, je ne le vois pas ». Ce banc rejoue ce que fait un visiteur,
 * SANS toucher à la caméra : il choisit l'engin (liste de la palette, recherche, adresse), attend que la scène se
 * calme, puis relève des CHIFFRES, jamais un jugement à l'œil :
 *   - la cible est-elle l'engin demandé, sa position est-elle disponible ;
 *   - l'état de la présence (`pending`, `loading`, `shown`, `suspended`, `no-model`, `failed`, `unavailable`) et ce que
 *     le bandeau DIT (état, texte, boutons proposés) ;
 *   - la distance caméra-engin en rayons de présentation ;
 *   - la TAILLE PROJETÉE du modèle posé (boîte en pixels, part de la hauteur et de la largeur de la fenêtre, tient
 *     dans la fenêtre), lue sur la sonde `?debug-perf` (`window.__craftPresence.snapshot().projected`) ;
 *   - le marqueur est-il peint, le modèle chargé, combien de fichiers `.glb` demandés.
 * En Éducatif, il relève le bandeau puis CLIQUE sur son bouton « Passer en Exploration » (le geste du visiteur) et
 * relève de nouveau.
 *
 * Chaque ligne porte un VERDICT parmi : `model-visible` (modèle posé, lisible, dans la fenêtre), `marker-only-honest`
 * (repère seul ET le bandeau le dit : pas de modèle fiable, ou Éducatif avec la voie pour le voir), `position-unavailable`
 * (hors couverture, dit), `DEFECT:<raison>` (le visiteur ne voit rien et rien ne le lui explique).
 *
 *   node scripts/qualify-craft-targeting.mjs --origin http://127.0.0.1:5290 --out reports/craft-targeting \
 *        [--crafts voyager1,juno] [--modes educ,explo] [--routes list,search,url,path] [--viewport 1280x720] \
 *        [--device mobile] [--software] [--locale en]
 *
 * Écrit `matrix.json` et une capture PNG par ligne dans `--out`. Navigateur HEADLESS, rien d'ouvert sur le bureau.
 * Sert un BUILD (`vite preview`), pas un serveur de développement (qui surveille les worktrees).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://127.0.0.1:5290').replace(/\/$/, '');
const OUT = resolve(flag('--out', 'reports/craft-targeting'));
const SOFTWARE = args.includes('--software');
const LOCALE = flag('--locale', 'en');
const MODES = flag('--modes', 'educ,explo').split(',');
const ROUTES = flag('--routes', 'list').split(',');
const [VW, VH] = flag('--viewport', '1280x720').split('x').map(Number);
const MOBILE = flag('--device', '') === 'mobile';
const DATE_OVERRIDE = flag('--date', null);
/** `--satellites` : les quatre satellites à modèle de la couche (ISS, Hubble, Terra, Aqua), éléments de la fixture e2e. */
const SATELLITES = args.includes('--satellites');
const FIXTURE = flag('--fixture', 'e2e/satellites.fixture.json');

const ONLY = flag('--crafts', '') ? flag('--crafts', '').split(',') : null;

const SATELLITE_TARGETS = [
  ['iss', 'ISS (ZARYA)'],
  ['hubble', 'HST'],
  ['terra', 'TERRA'],
  ['aqua', 'AQUA'],
].filter(([name]) => !ONLY || ONLY.includes(name));

/** Engin, date où il a une position, nom cherché. */
const PROBES = [
  ['voyager1', '2024-07-01T12:00:00Z', 'Voyager 1'],
  ['voyager2', '2024-07-01T12:00:00Z', 'Voyager 2'],
  ['parker-solar-probe', '2024-07-01T12:00:00Z', 'Parker'],
  ['jwst', '2024-07-01T12:00:00Z', 'James Webb'],
  ['new-horizons', '2024-07-01T12:00:00Z', 'New Horizons'],
  ['cassini', '2012-03-01T12:00:00Z', 'Cassini'],
  ['juno', '2024-07-01T12:00:00Z', 'Juno'],
  ['rosetta', '2015-03-01T12:00:00Z', 'Rosetta'],
  ['bepicolombo', '2024-07-01T12:00:00Z', 'BepiColombo'],
  ['osiris-rex', '2019-03-01T12:00:00Z', 'OSIRIS-REx'],
  ['hayabusa2', '2019-03-01T12:00:00Z', 'Hayabusa2'],
  ['solar-orbiter', '2024-07-01T12:00:00Z', 'Solar Orbiter'],
  ['juice', '2024-07-01T12:00:00Z', 'JUICE'],
  ['hera', '2025-06-01T12:00:00Z', 'Hera'],
  ['mars-express', '2024-07-01T12:00:00Z', 'Mars Express'],
  ['exomars-tgo', '2024-07-01T12:00:00Z', 'ExoMars'],
].filter(([name]) => !ONLY || ONLY.includes(name));

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = [];

async function openScene() {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: VW, height: VH },
    ...(MOBILE ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  });
  await context.addInitScript((locale) => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', locale);
  }, LOCALE);
  const page = await context.newPage();
  const errors = [];
  const glb = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      !/cloudflareinsights|favicon|Failed to load resource/i.test(m.text())
    )
      errors.push(m.text());
  });
  page.on('request', (r) => {
    if (/craft\/.*\.glb(\?|$)/.test(r.url()))
      glb.push(r.url().split('/').pop());
  });
  return { context, page, errors, glb };
}

async function waitBooted(page) {
  await page.waitForFunction(
    () => {
      const l = document.getElementById('loader');
      return !l || getComputedStyle(l).display === 'none';
    },
    null,
    { timeout: 90_000 }
  );
  await page.waitForTimeout(4000);
}

async function read(page, name) {
  return page.evaluate((craft) => {
    const snap = window.__craftPresence?.snapshot?.() ?? null;
    const chip = document.getElementById('craft-presence-chip');
    const visible = (id) => {
      const b = document.getElementById(id);
      return !!b && !b.hidden && b.getClientRects().length > 0;
    };
    return {
      selected: document.title,
      snap,
      chip: chip
        ? {
            hidden: chip.hidden || chip.getClientRects().length === 0,
            state: chip.dataset.state,
            text:
              document.getElementById('craft-presence-text')?.textContent ?? '',
            buttons: {
              approach: visible('craft-presence-approach'),
              explo: visible('craft-presence-explo'),
              toggle: visible('craft-presence-toggle'),
            },
          }
        : null,
      markerSuppressed:
        document.getElementById('spacecraft-overlay')?.dataset.suppressed ?? '',
      markers:
        document.getElementById('spacecraft-overlay')?.dataset.markers ?? '',
      craft,
    };
  }, name);
}

/** Attend que l'état de la présence cesse de changer (modèle posé, ou état d'attente stable) : 25 s au plus. */
async function settle(page) {
  const t0 = Date.now();
  let last = '';
  let stableSince = Date.now();
  let shownAt = null;
  while (Date.now() - t0 < 25_000) {
    const s = await page.evaluate(() => {
      const snap = window.__craftPresence?.snapshot?.() ?? null;
      const chip = document.getElementById('craft-presence-chip');
      return JSON.stringify([
        snap?.state ?? null,
        snap ? Math.round(snap.radii) : null,
        chip?.dataset.state ?? null,
      ]);
    });
    if (shownAt === null && s.startsWith('["shown"')) shownAt = Date.now() - t0;
    if (s !== last) {
      last = s;
      stableSince = Date.now();
    } else if (Date.now() - stableSince > 3500) break;
    await sleep(250);
  }
  return { shownAtMs: shownAt };
}

function verdict(row) {
  const { snap, chip } = row.after;
  const state = snap?.state ?? null;
  if (state === 'unavailable')
    return chip && !chip.hidden
      ? 'position-unavailable'
      : 'DEFECT:unavailable-not-said';
  if (state === 'no-model')
    return chip && !chip.hidden
      ? 'marker-only-honest'
      : 'DEFECT:no-model-not-said';
  if (state === 'suspended')
    return chip && !chip.hidden && chip.buttons.explo
      ? 'marker-only-honest'
      : 'DEFECT:educ-without-way-out';
  if (state === 'shown') {
    const p = snap.projected;
    if (!p) return 'DEFECT:shown-without-projection';
    if (p.fractionOfHeight < 0.12 && p.fractionOfWidth < 0.12)
      return 'DEFECT:model-too-small';
    if (!p.inView) return 'DEFECT:model-cropped';
    return 'model-visible';
  }
  if (state === 'failed')
    return chip && !chip.hidden && chip.buttons.approach
      ? 'failed-with-retry'
      : 'DEFECT:failed-silent';
  if (state === 'pending' || state === 'loading')
    return `DEFECT:${state}-after-selection`;
  return snap === null ? 'DEFECT:no-session' : `DEFECT:${state}`;
}

if (SATELLITES) {
  const fixture = readFileSync(resolve(FIXTURE), 'utf8');
  const SAT_DATE = DATE_OVERRIDE ?? '2026-11-02T19:00:00Z';
  for (const mode of MODES) {
    for (const [name, label] of SATELLITE_TARGETS) {
      const { context, page, errors, glb } = await openScene();
      await page.route('**/satellites/elements.json', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: fixture,
        })
      );
      const row = {
        craft: name,
        mode,
        route: 'satellite-search',
        date: SAT_DATE,
        viewport: `${VW}x${VH}`,
      };
      try {
        await page.goto(
          `${ORIGIN}/?mode=${mode}&body=earth&date=${SAT_DATE}&debug-satellites&debug-perf`,
          { waitUntil: 'domcontentloaded' }
        );
        await waitBooted(page);
        await page.locator('#settings-trigger').dispatchEvent('click');
        await page.locator('#settings-tab-scene').click();
        await page.locator('#satellites-toggle').check();
        await page.waitForFunction(
          () =>
            Number(
              document.getElementById('satellite-overlay')?.dataset.markers
            ) > 0,
          null,
          { timeout: 30_000 }
        );
        await page.fill('#satellite-search', label);
        await page.keyboard.press('Enter');
        row.timing = await settle(page);
        row.after = await read(page, name);
        row.after.card = await page.evaluate(() => ({
          open: !document.getElementById('satellite-card')?.hidden,
          name: document.getElementById('satellite-card-name')?.textContent,
          following:
            document.getElementById('satellite-overlay')?.dataset.following ??
            '',
        }));
        await page.screenshot({
          path: resolve(OUT, `sat-${name}-${mode}.png`),
        });
        // Éducatif : la fiche du satellite propose le passage en Exploration (geste du visiteur) ; le chemin d'un
        // satellite est la fiche, pas le bandeau (la présence n'existe qu'une fois suivi).
        row.after.card.approachLabel = await page.evaluate(() => {
          const b = document.getElementById('satellite-card-approach');
          return b && !b.hidden && b.getClientRects().length > 0
            ? b.textContent
            : null;
        });
        row.verdict =
          mode === 'educ' && !row.after.snap
            ? /Explor/i.test(row.after.card.approachLabel ?? '')
              ? 'marker-only-honest'
              : 'DEFECT:educ-without-way-out'
            : verdict(row);
        if (mode === 'educ' && row.verdict === 'marker-only-honest') {
          await page.click('#satellite-card-approach');
          row.timing = await settle(page);
          row.afterExplo = await read(page, name);
          await page.screenshot({
            path: resolve(OUT, `sat-${name}-${mode}-explo.png`),
          });
          row.verdictAfterExplo = verdict({ after: row.afterExplo });
        }
      } catch (e) {
        row.error = String(e.message ?? e);
        row.verdict = 'DEFECT:script-error';
      }
      row.glb = glb;
      row.errors = errors;
      rows.push(row);
      const p = row.after?.snap?.projected;
      console.log(
        JSON.stringify({
          craft: name,
          mode,
          verdict: row.verdict,
          state: row.after?.snap?.state ?? row.after?.chip?.state ?? null,
          modelTarget: row.after?.snap?.modelTarget ?? null,
          radii: row.after?.snap
            ? Math.round(row.after.snap.radii * 10) / 10
            : null,
          h: p ? Math.round(p.fractionOfHeight * 100) : null,
          w: p ? Math.round(p.fractionOfWidth * 100) : null,
          afterExplo: row.verdictAfterExplo ?? null,
          following: row.after?.card?.following ?? null,
          glb: glb.length,
          errors: errors.length,
          err: row.error ?? null,
        })
      );
      await context.close();
    }
  }
}

for (const [name, date, label] of SATELLITES ? [] : PROBES) {
  for (const mode of MODES) {
    for (const route of ROUTES) {
      const { context, page, errors, glb } = await openScene();
      const sceneDate = DATE_OVERRIDE ?? date;
      const row = {
        craft: name,
        mode,
        route,
        date: sceneDate,
        viewport: `${VW}x${VH}`,
      };
      const t0 = Date.now();
      try {
        const base = `${ORIGIN}/?mode=${mode}&date=${sceneDate}&debug-perf`;
        // `url` : le paramètre `?body=` ; `path` : la page de la sonde, qui porte l'engin dans son CHEMIN (`/juno/`).
        const target =
          route === 'url'
            ? `${base}&body=${name}`
            : route === 'path'
              ? `${ORIGIN}/${name}/?mode=${mode}&date=${sceneDate}&debug-perf`
              : base;
        await page.goto(target, { waitUntil: 'domcontentloaded' });
        await waitBooted(page);
        if (route === 'list') {
          await page.evaluate(() =>
            document.querySelector('[aria-controls="body-palette"]')?.click()
          );
          await page.waitForTimeout(400);
          const item = page.locator(`#orbit-${name}`);
          row.listed = (await item.count()) > 0;
          if (row.listed) await item.click({ timeout: 8000 });
        } else if (route === 'search') {
          await page.evaluate(() =>
            document.querySelector('[aria-controls="body-palette"]')?.click()
          );
          await page.waitForTimeout(400);
          await page.fill('#palette-input', label);
          await page.waitForTimeout(500);
          await page.keyboard.press('Enter');
        }
        row.timing = await settle(page);
        row.settledMs = Date.now() - t0;
        row.after = await read(page, name);
        await page.screenshot({
          path: resolve(OUT, `${name}-${mode}-${route}.png`),
        });
        row.verdict = verdict(row);
        // Éducatif : le geste du visiteur « Passer en Exploration » puis la mesure de ce qu'il obtient.
        if (mode === 'educ' && row.after.chip?.buttons.explo) {
          await page.click('#craft-presence-explo');
          await settle(page);
          row.afterExplo = await read(page, name);
          await page.screenshot({
            path: resolve(OUT, `${name}-${mode}-${route}-explo.png`),
          });
          row.verdictAfterExplo = verdict({ after: row.afterExplo });
        }
      } catch (e) {
        row.error = String(e.message ?? e);
        row.verdict = 'DEFECT:script-error';
      }
      row.glb = glb;
      row.errors = errors;
      rows.push(row);
      const p = row.after?.snap?.projected;
      console.log(
        JSON.stringify({
          craft: name,
          mode,
          route,
          verdict: row.verdict,
          state: row.after?.snap?.state ?? row.after?.chip?.state ?? null,
          radii: row.after?.snap
            ? Math.round(row.after.snap.radii * 10) / 10
            : null,
          h: p ? Math.round(p.fractionOfHeight * 100) : null,
          w: p ? Math.round(p.fractionOfWidth * 100) : null,
          afterExplo: row.verdictAfterExplo ?? null,
          shownAtMs: row.timing?.shownAtMs ?? null,
          glb: glb.length,
          errors: errors.length,
        })
      );
      await context.close();
    }
  }
}
writeFileSync(resolve(OUT, 'matrix.json'), JSON.stringify(rows, null, 2));
const defects = rows.filter((r) => String(r.verdict).startsWith('DEFECT'));
console.log(`\n${rows.length} lignes, ${defects.length} défauts`);
await browser.close();
process.exit(defects.length ? 1 : 0);
