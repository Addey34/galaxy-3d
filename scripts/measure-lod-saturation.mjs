/* global console, process, document, localStorage, setTimeout */
/**
 * SATURATION DES PLACES DE LOD PAR DES REQUÊTES PÉRIMÉES (GAL-TEXTURE-CANCELLATION-001) : dérivé de
 * `measure-base-texture-race.mjs`. Les paliers lents (`--slow`, retard `--delay`) sont tenus par des
 * intentions périmées pendant que la caméra oscille (`--waypoints`), puis le temps jusqu'à la réponse 8k
 * depuis l'arrivée au sol est relevé. A/B sur le même build : `--extra texture-cancel-off`.
 *
 * (en-tête d'origine ci-dessous)
 *
 * LA COURSE DE LA TEXTURE DE BASE, DANS LE RENDU RÉEL (GAL-SURFACE-CONTINUITY-002).
 *
 * Un scénario réseau CONTRÔLÉ, pas la reproduction du défaut vu par l'utilisateur : le chargement INITIAL
 * (palier 1k de la couche de surface, lancé à la création) est retardé de `--delay` ms par Playwright,
 * la caméra descend tout de suite au sol, le LOD pose le palier fin, puis le 1k en retard arrive. Sur
 * un réseau sain l'ordre est l'inverse et rien ne se voit ; ce banc force l'ordre qui fait reculer.
 *
 * Les carreaux d'imagerie streamée sont REFUSÉS (hôtes WMTS) : sans eux la texture de base est ce qui se
 * voit au sol, et la netteté de l'image la mesure. Relevé : netteté (variance du laplacien) de la région
 * centrale AVANT l'arrivée du 1k (palier fin posé) puis plusieurs fois APRÈS, et l'horloge des requêtes
 * de la couche de surface.
 *
 * A/B sur le MÊME script, deux builds (`vite preview` sur `main` puis sur la branche) :
 *   node scripts/measure-base-texture-race.mjs --origin http://localhost:5282 --json base.json
 *   node scripts/measure-base-texture-race.mjs --origin http://localhost:5281 --json branch.json
 *
 * VRAI GPU (`--use-angle=d3d11`), fenêtre 1280 x 800, visites coupées, date fixe. PAS un chiffre de
 * téléphone.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5273').replace(/\/$/, '');
const DELAY_MS = Number(flag('--delay', '25000'));
const REPEAT = Number(flag('--repeat', '1'));
const SOFTWARE = args.includes('--software');
// Paliers retardés (`--slow 1k|2k`) : le premier palier demandé par le LOD dépend du tick, retarder les deux
// légers rend l'ordre déterministe (GAL-ENGINE-ADAPTIVE-002).
const SLOW_TIERS = flag('--slow', '1k');
// Retard commun de toutes les textures NON lentes (`--lag 700`) : reproduit le démarrage plus lent de la production,
// où le LOD voit des paliers intermédiaires pendant la descente (GAL-MOBILE-RESILIENCE-001, AC2).
const LAG_MS = Number(flag('--lag', '0'));
// Cadence de la descente (`--pace 700` : une molette toutes les 700 ms, par pas de 600 au plus) : une descente
// lente traverse les paliers intermédiaires, comme en production (GAL-MOBILE-RESILIENCE-001, AC2).
const PACE_MS = Number(flag('--pace', '120'));
const MAX_STEP = Number(flag('--max-step', '2500'));
const JSON_OUT = flag('--json', null);
// Paramètres d'URL en plus (`--extra texture-cancel-off`) : A/B sur le MÊME build (GAL-TEXTURE-CANCELLATION-001).
const EXTRA = flag('--extra', '');
// Étapes de la caméra en rayons du centre, puis arrêt au sol : l'oscillation A->B->A->B remplit les places de LOD.
const WAYPOINTS = flag('--waypoints', '4,9,4,9,4,9,1.6').split(',').map(Number);
const DWELL_MS = Number(flag('--dwell', '300'));
const DATE = '2024-07-01T12:00:00Z';
const BODY = flag('--body', 'earth');
const RADIUS_KM = { earth: 6371, pluto: 1188.3, vesta: 262.7 }[BODY] ?? 6371;
const SURFACE_RE = new RegExp(`${BODY}_surface_([0-9]+k)[.]jpg`);

async function sharpness(png) {
  const { data, info } = await sharp(png)
    .resize(320, 200, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let y = 1; y < info.height - 1; y += 1)
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const lap =
        4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      sum += lap;
      sum2 += lap * lap;
      n += 1;
    }
  return sum2 / n - (sum / n) ** 2;
}

const browser = await chromium.launch({
  args: SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});

async function oneRun() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    // Le service worker servirait des textures sans passer par les routes : l'ordre des requêtes ne se contrôlerait plus.
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  const page = await context.newPage();
  const t0 = Date.now();
  const clock = [];
  const mark = (what) => clock.push({ ms: Date.now() - t0, what });

  // Le chargement initial de la surface (1k) est retardé ; tout le reste passe.
  if (LAG_MS > 0)
    await page.route(/\/assets\/textures\//, async (route) => {
      if (
        new RegExp(`${BODY}_surface_(${SLOW_TIERS})[.]jpg`).test(
          route.request().url()
        )
      )
        return route.fallback();
      await new Promise((r) => setTimeout(r, LAG_MS));
      await route.continue().catch(() => undefined);
    });
  await page.route(
    new RegExp(`${BODY}_surface_(${SLOW_TIERS})[.]jpg`),
    async (route) => {
      mark(
        `${/_surface_([0-9]+k)/.exec(route.request().url())?.[1]} demandé (retenu)`
      );
      await new Promise((r) => setTimeout(r, DELAY_MS));
      await route.continue().catch(() => undefined);
      mark('1k rendu au navigateur');
    }
  );
  // Les carreaux d'imagerie streamée sont refusés : la base est ce qu'on voit.
  // Hôtes EXTERNES seulement : `gibs` seul coupait aussi le morceau local `gibsColormap` et le chargeur ne
  // se masquait jamais (constat de GAL-ENGINE-ADAPTIVE-002).
  await page.route(/WMTS|gibs|eox|trek|\/height-tiles\//i, (route) =>
    route.request().url().startsWith(ORIGIN) &&
    !/\/height-tiles\//i.test(route.request().url())
      ? route.continue()
      : route.abort()
  );
  page.on('request', (r) => {
    const m = SURFACE_RE.exec(r.url());
    if (m) mark(`requête ${m[1]}`);
  });
  page.on('response', (r) => {
    const m = SURFACE_RE.exec(r.url());
    if (m) mark(`réponse ${m[1]}`);
  });

  await page.goto(
    `${ORIGIN}/?debug-surface&mode=explo&body=${BODY}&date=${DATE}${EXTRA ? `&${EXTRA}` : ''}`,
    { timeout: 180_000 }
  );
  await page.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
  mark('chargeur masqué');
  await page.waitForFunction(
    () => document.querySelector('#surface-probe') !== null,
    null,
    { timeout: 60_000 }
  );

  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const clip = {
    x: box.x + box.width * 0.3,
    y: box.y + box.height * 0.3,
    width: box.width * 0.4,
    height: box.height * 0.4,
  };
  const altitudeKm = () =>
    page.evaluate(() => {
      const t = (document.getElementById('surface-probe')?.innerText ?? '')
        .split(/\s+/)
        .join(' ');
      const km = /altitude ([-0-9.]+) km/.exec(t)?.[1];
      return km === undefined ? null : Number(km);
    });
  const goTo = async (radii) => {
    const target = (radii - 1) * RADIUS_KM;
    for (let i = 0; i < 160; i += 1) {
      const alt = await altitudeKm();
      if (alt === null) {
        await page.waitForTimeout(150);
        continue;
      }
      const ratio = (alt + RADIUS_KM) / (target + RADIUS_KM);
      if (Math.abs(ratio - 1) < 0.04) break;
      const amount = Math.min(
        MAX_STEP,
        Math.max(60, Math.abs(Math.log(ratio)) * 1400)
      );
      await page.mouse.wheel(0, (ratio > 1 ? -1 : 1) * amount);
      await page.waitForTimeout(PACE_MS);
    }
  };
  let finalStart = 0;
  for (const w of WAYPOINTS) {
    if (w === WAYPOINTS.at(-1)) finalStart = Date.now() - t0;
    await goTo(w);
    mark(`étape ${w} rayons`);
    await page.waitForTimeout(DWELL_MS);
  }
  mark('caméra au sol');
  for (
    let i = 0;
    i < 160 &&
    !clock.some((c) => /réponse 8k/.test(c.what) && c.ms >= finalStart);
    i += 1
  )
    await page.waitForTimeout(250);
  const r8 = clock.find((c) => /réponse 8k/.test(c.what) && c.ms >= finalStart);
  const to8kMs = r8 ? r8.ms - finalStart : null;
  mark(
    `8k ${to8kMs === null ? 'JAMAIS' : to8kMs + ' ms après le début de la descente finale'}`
  );
  await page.waitForTimeout(3000);
  const sharp = await sharpness(await page.screenshot({ clip }));
  mark(`netteté finale : ${Math.round(sharp)}`);
  await context.close();
  return {
    to8kMs,
    sharpness: Math.round(sharp),
    requested: clock.filter((c) => /demandé/.test(c.what)).length,
    clock,
  };
}

const runs = [];
for (let r = 0; r < REPEAT; r += 1) runs.push(await oneRun());
await browser.close();
const result = { origin: ORIGIN, body: BODY, delayMs: DELAY_MS, runs };
console.log(JSON.stringify(result, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(result, null, 2));
}
