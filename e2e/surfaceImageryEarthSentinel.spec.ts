import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  boot,
  HERE,
  prepareSurfacePage,
  TILE_JPEG,
  zoomIn,
  zoomInSettling,
} from './surfaceTiles';
import { openSettingsTab } from './settingsTab';
import { chooseEarthBase, flatHeightTile } from './surfaceImageryEarthSupport';

/**
 * L'IMAGERIE DE SURFACE DE LA TERRE, SENTINEL-2 SANS NUAGES D'EOX : la grille de Trek et son
 * relief, les éditions annuelles et le rideau avant/après (le reste est dans
 * `surfaceImageryEarth.spec.ts` et `surfaceImageryEarthViirs.spec.ts`).
 */

test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

/**
 * SENTINEL-2 SANS NUAGES D'EOX (lot 48) : le seul fond de la Terre servi sur la grille de TREK
 * (2 × 1 au niveau 0, tuiles de 256 px), quand tout le reste est sur celle de GIBS. Ce scénario
 * tient les deux conséquences qu'aucune capture ne montre : les tuiles demandées à EOX restent
 * dans sa grille publiée (niveaux 5 à 13), et le relief est demandé dans le jeu cuit sur CETTE
 * grille (`earth-trek`), jamais dans celui de GIBS, dont le même indice tomberait ailleurs. Et
 * l'attribution qu'EOX exige est à l'écran.
 */
test('paints Sentinel-2 on the Trek grid, with the relief baked on that grid', async ({
  page,
}) => {
  // Une descente par crans jusqu'au niveau 12 : ses propres attentes dépassent les 120 s par
  // défaut. Mesuré sur un EPYC 7763 : 1,7 min vert (run 38477193311), puis 2,0 et 2,2 min en
  // échec et 1,8 min au second réessai (run 38535537219). L'enveloppe était pleine. Puis
  // 2,1 min en échec sur un EPYC 9V74 (run 38716131843) : la caméra était DÉJÀ au plancher
  // (0,917 km au-dessus du sol), le niveau 11 servi, le 12 encore en vol à 0,7 image par
  // seconde. Le sondage de 60 s ci-dessous était trop court ; il passe à 90 s, et le test à 4 min.
  // Puis, le 2026-10-17, trois échecs au niveau 11 sur les processeurs les plus lents (EPYC 7763
  // du run 39015554287, Xeon 8370C du run 39060671525, 2,9 min chacun), quand les EPYC 9V74
  // passent en 1,4 min : le même code, une enveloppe pleine. Sondage à 150 s, test à 5 min.
  // 420 s depuis le 2026-10-25 : la Terre n'arrive plus en 8k (la table des paliers suit la taille
  // du disque), ces textures partent PENDANT la descente, et les carreaux se posent à une image
  // par image à 1,2 à 1,4 s l'image sur un processeur lent en rendu logiciel : 49 en vol, 13 une
  // minute plus tard (run 40149648877, journal de l'attente de calme). Ce n'est pas un blocage :
  // le badge attend donc 150 s au lieu de 30.
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const trek = JSON.parse(
    readFileSync(
      resolve(HERE, '../public/assets/height-tiles/earth-trek/manifest.json'),
      'utf-8'
    )
  ) as { directory: string };
  const eox: string[] = [];
  await page.route('**tiles.maps.eox.at/**', (route) => {
    eox.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  });
  const relief: string[] = [];
  await page.route('**galaxy-data.adrianguichard.dev/**/*.hgt', (route) => {
    const url = route.request().url();
    relief.push(url);
    const [level, row, column] = /\/(\d+)\/(\d+)\/(\d+)\.hgt$/
      .exec(url)!
      .slice(1)
      .map(Number) as [number, number, number];
    return route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      headers: { 'access-control-allow-origin': '*' },
      // Un sol à 5 000 m au-dessus de la sphère de référence : un plancher compté depuis elle
      // mettrait la caméra dessous, et c'est ce que la sonde doit démentir plus bas.
      body: flatHeightTile(level, row, column, 5000),
    });
  });

  // DATÉ (lot 50) : le fond Sentinel-2 montre l'édition de l'année de la scène, donc un
  // démarrage à la date du jour changerait d'édition, et d'attribution, chaque 1er janvier.
  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2024-07-01T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await chooseEarthBase(page, 'sentinel-2');
  await zoomInSettling(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 150_000,
  });
  await expect(badge.locator('.si-credit')).toContainText(
    'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)'
  );
  expect(eox.length, 'aucune tuile EOX demandée').toBeGreaterThan(0);
  for (const url of eox) {
    const [level, row, column] = /\/WGS84\/(\d+)\/(\d+)\/(\d+)\.jpg$/
      .exec(url)!
      .slice(1)
      .map(Number) as [number, number, number];
    expect(level, url).toBeGreaterThanOrEqual(5);
    expect(level, url).toBeLessThanOrEqual(13);
    expect(row, url).toBeLessThan(2 ** level);
    expect(column, url).toBeLessThan(2 * 2 ** level);
  }
  expect(relief.length, 'aucune tuile de relief demandée').toBeGreaterThan(0);
  for (const url of relief) expect(url, url).toContain(`/${trek.directory}/`);
  // LE PLANCHER SE COMPTE DEPUIS LE SOL (lot 48) : mesuré sur la vraie Terre avant correction, la
  // caméra descendait à 3,2 km SOUS le sol, l'ellipsoïde et le relief dépassant la sphère. Le
  // plancher ne descend qu'à mesure que des niveaux plus fins se peignent : on descend donc par
  // crans, jusqu'au niveau le plus fin, avant de lire la sonde.
  try {
    await expect
      .poll(
        async () => {
          await zoomIn(page);
          return Number((await badge.getAttribute('data-level')) ?? 0);
        },
        { timeout: 150_000, intervals: [1500] }
      )
      // 11 et non 12 : à 0,9 km au-dessus d'un sol à 5 000 m, le niveau servi est le 12 quand le
      // budget de carreaux le permet, et le 11 quand la caméra, tournée vers l'horizon, l'épuise :
      // 61 à 62 carreaux posés sur 64, grossissement de 4,46 px/texel, visée au-dessus de
      // l'Atlantique (sonde imprimée au run 39066233363, Xeon 8370C). En rendu logiciel le budget
      // reste 64 (`ui/surfacePanel.ts`). Ce que protège ce scénario, le plancher compté depuis le
      // SOL, se vérifie juste après (« au-dessus du sol » positif) ; sous le sol, la caméra fautive
      // atteignait le 13.
      .toBeGreaterThanOrEqual(11);
  } catch (error) {
    // Bloqué au niveau 11 sur certains coureurs, quel que soit le temps donné (2026-10-17) : ce
    // que la caméra et le moteur disaient à ce moment, pour diagnostiquer sans rejouer.
    const probe = (await page.locator('#surface-probe').textContent()) ?? '';
    console.log(`[sentinel] ${probe.replace(/\s+/g, ' ').slice(0, 1200)}`);
    throw error;
  }
  await zoomIn(page);
  await expect
    .poll(
      async () => {
        const text = (await page.locator('#surface-probe').textContent()) ?? '';
        const match = /→\s*(-?[\d.]+) km au-dessus du sol/.exec(text);
        return match ? Number(match[1]) : null;
      },
      { timeout: 30_000 }
    )
    .toBeGreaterThan(0);
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * LES ÉDITIONS ANNUELLES (lot 50) : le fond Sentinel-2 montre la mosaïque de l'ANNÉE de la scène,
 * et changer d'année change d'édition ET d'attribution exigée. Le témoin réel est le réservoir de
 * Kakhovka, en eau sur l'édition 2022 et à sec sur celle de 2023 (mesuré chez EOX) ; ici on tient
 * ce que l'application en demande et ce qu'elle affiche.
 */
test('follows the scene’s year from one Sentinel-2 edition to the next', async ({
  page,
}) => {
  // BUDGETS (GAL-RELEASE-RELIABILITY-001) : démarrage 60 s + descente et 1re attribution 30 s + saisie de la date
  // 60 s + 2e attribution CREDIT_FOLLOW_MS + fin 30 s ; la somme, pas un nombre posé à côté (campagne 47944109057,
  // EPYC 7763 : l'attribution de 2023 n'arrivait pas en 30 s, trois fois, le test finissait à son délai de 180 s).
  const CREDIT_FOLLOW_MS = 90_000;
  test.setTimeout(60_000 + 30_000 + 60_000 + CREDIT_FOLLOW_MS + 30_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const eox: string[] = [];
  await page.route('**tiles.maps.eox.at/**', (route) => {
    eox.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  });

  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2022-07-01T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await chooseEarthBase(page, 'sentinel-2');
  await zoomIn(page);
  const credit = page.locator('#surface-imagery .si-credit');
  await expect(credit).toHaveText(
    'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2022)',
    { timeout: 30_000 }
  );
  expect(eox.length, 'aucune tuile EOX demandée').toBeGreaterThan(0);
  for (const url of eox) expect(url).toContain('/s2cloudless-2022/');

  const before = eox.length;
  const input = page.locator('#date-input');
  // 60 s et non les 15 s par défaut : sur un runner lent (EPYC 7763, Xeon 8370C) le fil principal
  // reste pris par les tuiles de la descente, et `fill` attend « visible, enabled and editable »
  // jusqu'au bout (run 40794950849 : 15 s dépassées, vert au réessai ; réessai aussi le 2026-10-28
  // et le 2026-10-29 sur Xeon 8370C).
  await input.fill('2023-07-01', { timeout: 60_000 });
  await input.dispatchEvent('change');
  await expect(credit).toHaveText(
    'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2023)',
    { timeout: CREDIT_FOLLOW_MS }
  );
  // Des tuiles de 2022 peuvent encore partir juste après le saut : la date n'est relue qu'à sa
  // cadence (`DATED_RECHECK_MS`) et l'ancienne génération reste peinte jusqu'à la relève. Une
  // fois l'attribution de 2023 à l'écran, en revanche, plus rien ne se demande à 2022.
  expect(
    eox.slice(before).some((url) => url.includes('/s2cloudless-2023/')),
    'aucune tuile 2023 demandée'
  ).toBe(true);
  const settled = eox.length;
  await zoomIn(page);
  await expect
    .poll(() => eox.length, { timeout: 30_000 })
    .toBeGreaterThan(settled);
  for (const url of eox.slice(settled))
    expect(url).toContain('/s2cloudless-2023/');
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * LE RIDEAU AVANT/APRÈS (lot 50, pas 2) : une année comparée à celle de la scène, chaque carreau
 * portant les deux images. Ce scénario tient ce qu'aucune capture ne prouve : les DEUX éditions
 * sont demandées pour les mêmes tuiles, les DEUX attributions exigées sont à l'écran, et la
 * poignée se règle au clavier, dit les deux années et reste entière à l'écran.
 */
test('compares two Sentinel-2 editions across a curtain, with both attributions', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // FENÊTRE 800 x 450 (GAL-SURFACE-SCIENCE-001, finalisation de la CI) : en rendu logiciel le coût
  // d'une image est un nombre de PIXELS, et ce scénario durait ~3,0 min sur un EPYC 7763 pour un
  // plafond de 180 s (run 48302239017 : deux expirations puis vert au 3e essai, shard arrêté à
  // 30 min ; run 48308318833 : vert à 2,9 min ; avant eux run 47997283484, enveloppe dépassée).
  // La trace de l'expiration montre chaque action à 4-20 s. Mesuré en rendu logiciel (SwiftShader)
  // sur 4 coeurs, quatre passages alternés, démarrage chaud : 18-19 s à 1280 x 720 contre 8-10 s
  // à 800 x 450 (et à 960 x 540, indiscernable), 90e centile d'une image 1,2-1,6 s contre
  // 0,13-0,18 s ; sur un seul coeur 1,1-3,0 s contre 0,17-0,47 s. La disposition du rideau ne
  // change pas : poignée centrée à 0,500 de la largeur, 117 x 29 px, rideau plein cadre, ligne à
  // 0,250 de la hauteur, mêmes valeurs aux trois tailles. Les assertions sont inchangées ; la
  // poignée entière aux deux bouts se juge contre la largeur de CETTE fenêtre.
  await page.setViewportSize({ width: 800, height: 450 });
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const eox: string[] = [];
  await page.route('**tiles.maps.eox.at/**', (route) => {
    eox.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  });

  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2023-07-01T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  // Le choix d'année n'existe qu'avec le fond Sentinel-2, la seule série d'éditions : il est là
  // d'emblée puisque c'est le fond d'arrivée, et disparaît avec la Blue Marble.
  await expect(page.locator('#surface-earth-compare')).toBeVisible();
  await page.locator('#surface-earth-base').selectOption('mosaic');
  await expect(page.locator('#surface-earth-compare')).toBeHidden();
  await page.locator('#surface-earth-base').selectOption('sentinel-2');
  await page.locator('#surface-earth-compare').selectOption('2022');
  await page.keyboard.press('Escape');
  await expect(page.locator('#orbit-options')).toBeHidden();
  await zoomIn(page);

  const handle = page.locator('#surface-compare .sc-handle');
  await expect(handle).toBeVisible({ timeout: 30_000 });
  await expect(handle).toHaveAttribute('aria-valuetext', /2022.*2023/);
  const credit = page.locator('#surface-imagery .si-credit');
  await expect(credit).toContainText('Copernicus Sentinel data 2023)');
  await expect(credit).toContainText('Copernicus Sentinel data 2022)');
  await expect(page.locator('#surface-imagery .si-compare')).toContainText(
    'cloudless 2022'
  );
  // Les MÊMES tuiles, demandées aux deux éditions.
  const tiles = (year: number) =>
    new Set(
      eox
        .filter((url) => url.includes(`/s2cloudless-${year}/`))
        .map((url) => /\/WGS84\/(.*)\.jpg$/.exec(url)![1])
    );
  const before = tiles(2022);
  expect(before.size).toBeGreaterThan(0);
  for (const tile of before) expect(tiles(2023).has(tile), tile).toBe(true);

  await handle.focus();
  await expect(handle).toHaveAttribute('aria-valuenow', '50');
  await page.keyboard.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '45');
  await page.keyboard.press('End');
  await expect(handle).toHaveAttribute('aria-valuenow', '100');
  // La poignée reste ENTIÈRE à l'écran au bout de sa course (elle sortait de moitié).
  const viewport = page.viewportSize()!;
  const end = (await handle.boundingBox())!;
  expect(end.x + end.width).toBeLessThanOrEqual(viewport.width);
  await page.keyboard.press('Home');
  const start = (await handle.boundingBox())!;
  expect(start.x).toBeGreaterThanOrEqual(0);

  const audit = await new AxeBuilder({ page })
    .include('#surface-compare')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual(
    []
  );

  // Retirer la comparaison n'est PAS rejoué ici : rouvrir les réglages au-dessus de carreaux
  // portant deux images figeait le thread du coureur au clic (« performing click action »,
  // run 38708567048, EPYC 7763), et la relève sans rideau est tenue par le test du moteur
  // (« retirer la comparaison ouvre une génération sans rideau »).
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});
