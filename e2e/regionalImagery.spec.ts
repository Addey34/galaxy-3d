import { expect, test } from '@playwright/test';
import { waitForInteractiveMainThread } from './mainThread';
import { boot, prepareSurfacePage, TILE_JPEG } from './surfaceTiles';
import { openSettingsTab } from './settingsTab';

/**
 * L'ORTHOPHOTO DE L'IGN SOUS LES 10 M (lot 53, pas 4), dans un vrai navigateur.
 *
 * Ce que ce scénario prouve : on CHERCHE « Paris » (les noms de la Terre sont dans la recherche),
 * la caméra se tourne vers Paris, on descend, et les tuiles AU-DELÀ du niveau le plus fin de la
 * base partent vers le WMS de l'IGN, sur des emprises en France, demandées en EPSG:4326 sur la
 * grille de la base ; le bandeau crédite alors l'IGN. Les tuiles sont SERVIES par le test.
 */
test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

test('approaching Paris, the tiles beyond the base come from the IGN', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const tile = (route: import('@playwright/test').Route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  const ign: string[] = [];
  await page.route('**data.geopf.fr/**', (route) => {
    ign.push(decodeURIComponent(route.request().url()));
    return tile(route);
  });
  await page.route('**gibs.earthdata.nasa.gov/**', tile);
  await page.route('**tiles.maps.eox.at/**', tile);

  // La Terre est CIBLÉE dès l'arrivée : le fond du sol est un réglage de la Terre, que les Réglages
  // ne proposent plus tant qu'un autre corps (ou la vue d'ensemble) est la cible (2026-10-30).
  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2024-07-01T12:00:00Z'
  );
  // Le fond d'arrivée est Sentinel-2 depuis le 2026-10-23. Sur lui l'IGN demande 512 carreaux
  // (mesuré sur GPU réel : 458 m sans, 229 m avec), ce que le rendu logiciel de la CI ne tient pas
  // (3,6 i/s à 126 carreaux) : ce scénario tient donc la règle de la base, sur la Blue Marble.
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  await page.locator('#surface-earth-base').selectOption('mosaic');
  await page.keyboard.press('Escape');
  await expect(page.locator('#orbit-options')).toBeHidden();
  await page.locator('#body-search-trigger').click();
  const input = page.locator('#palette-input');
  await input.pressSequentially('Paris');
  const hit = page
    .locator('.palette-hit[data-kind="place"]')
    .filter({ hasText: 'Earth' })
    .first();
  await expect(hit).toContainText('Paris', { timeout: 30_000 });
  await hit.click();
  const canvas = page.locator('canvas').first();
  await expect(canvas).toHaveAttribute('data-search-focus', /^Paris\|/, {
    timeout: 60_000,
  });

  // On descend par crans jusqu'à ce que le BANDEAU crédite l'IGN : il décrit la tuile SOUS la
  // caméra, donc les premières tuiles régionales (vers le bord du champ) ne suffisent pas. La
  // position du canevas est lue UNE fois : la relire à chaque cran attendait le fil principal,
  // saturé sur le coureur par l'arrivée des tuiles (`boundingBox` dépassé, run 38981348969).
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas absent');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const credit = page.locator('#surface-imagery .si-credit');
  try {
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, -12_000);
          return (await credit.textContent()) ?? '';
        },
        { timeout: 180_000, intervals: [2000] }
      )
      .toContain('IGN, BD ORTHO®');
  } catch (error) {
    // Ce qu'il faut pour comprendre un échec du coureur sans le rejouer : où est la caméra,
    // quel niveau est servi sous elle, combien de requêtes sont parties vers l'IGN.
    const probe = (await page.locator('#surface-probe').textContent()) ?? '';
    const badge = page.locator('#surface-imagery');
    console.log(
      `[regional] ${ign.length} requêtes IGN ; niveau du bandeau ${await badge.getAttribute('data-level')} ; ` +
        probe.replace(/\s+/g, ' ').slice(0, 900)
    );
    throw error;
  }
  expect(ign.length).toBeGreaterThan(0);
  // LE PLANCHER SUIT LA SOURCE RÉGIONALE : calculé pour la base (Blue Marble), il arrêtait la
  // caméra à 46,9 km au-dessus de Paris, où la tuile du centre restait celle de la base, et
  // l'IGN n'était jamais servie sous la visée (run 38985771615, sur trois tentatives).
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        const text = (await page.locator('#surface-probe').textContent()) ?? '';
        const match = /altitude\s+(-?[\d.]+) km/.exec(text);
        return match ? Number(match[1]) : Infinity;
      },
      { timeout: 90_000, intervals: [2000] }
    )
    .toBeLessThan(30);

  // PRÈS DU SOL, LA CAMÉRA TOURNE AVEC LA TERRE : sans cela la visée glissait vers l'ouest
  // (1,95° puis 0,49° de longitude en sept minutes au-dessus de Paris, mesuré le 2026-10-17), et
  // les tuiles fines changeaient sans cesse. À vitesse réelle la Terre tourne de 0,083° en 20 s.
  const aim = async () => {
    const text = (await page.locator('#surface-probe').textContent()) ?? '';
    return Number(/visée\s+-?[\d.]+°,\s*(-?[\d.]+)°/.exec(text)?.[1] ?? NaN);
  };
  const before = await aim();
  await page.waitForTimeout(20_000);
  expect(Math.abs((await aim()) - before)).toBeLessThan(0.01);

  // « VISER LE CIEL » (GAL-EARTH-ATMOSPHERE-003, régression intégrée par GAL-EARTH-LIGHTING-001 sans démarrage de
  // plus) : près du sol la commande est là, relève la visée sans déplacer la caméra (le point sous elle ne bouge
  // pas), et « Horizon » rend le cadrage initial.
  const look = page.locator('#sky-look-range');
  await expect(look).toBeVisible({ timeout: 30_000 });
  const nadir = await aim();
  await look.focus();
  await page.keyboard.press('End');
  await expect(look).toHaveValue('90');
  await expect(look).toHaveAttribute('aria-valuetext', /90/);
  expect(Math.abs((await aim()) - nadir)).toBeLessThan(0.01);
  // Le clic est ENVOYÉ (comme dans `cloudShell.spec.ts`) : sur un coureur lent (EPYC 7763, run 46189599015),
  // `click()` était FAIT (curseur revenu à 0) puis attendait 15 s des « scheduled navigations », trois fois.
  await page.locator('#sky-look-reset').dispatchEvent('click');
  await expect(look).toHaveValue('0');

  for (const url of ign) {
    expect(url).toContain('SERVICE=WMS');
    expect(url).toContain('CRS=EPSG:4326');
    const [south, west, north, east] = /BBOX=([^&]+)/
      .exec(url)![1]!
      .split(',')
      .map(Number) as [number, number, number, number];
    // Autour de Paris, et STRICTEMENT plus fine que la base : la mosaïque Blue Marble de GIBS,
    // base par défaut, s'arrête au niveau 7 de sa grille, dont les tuiles mesurent 2,25° ; l'IGN
    // prend la main au niveau 8 (1,125°), puis 0,5625°, 0,28125°… (mesuré le 2026-10-17).
    // Le cadre : les tuiles de 2,25° de la base qui entourent Paris, bornes comprises.
    expect(south, url).toBeGreaterThanOrEqual(45);
    expect(north, url).toBeLessThanOrEqual(51.75);
    expect(west, url).toBeGreaterThanOrEqual(0);
    expect(east, url).toBeLessThanOrEqual(4.5);
    expect(east - west, url).toBeLessThanOrEqual(1.125);
  }
});

/**
 * SORTIE DE COUVERTURE PAR NAVIGATION (GAL-IMMERSION-003B-UNBLOCK, lot D) : on descend sur Paris
 * jusqu'à ce que le bandeau crédite l'IGN, puis on cherche Londres (hors de la France). La caméra
 * y est menée par la recherche, un déplacement commandé et non un glissement imprécis ; le bandeau
 * doit cesser de créditer l'IGN, et rien d'une région absente ne doit être demandé autour de Londres.
 */
test('leaving the IGN coverage by navigating to London: the credit moves off the IGN', async ({
  page,
}) => {
  test.setTimeout(420_000);
  // Le coût d'une image en rendu logiciel suit le nombre de pixels : mesuré sur ce scénario, 300 ms
  // à 1280x720 contre 118 ms à 800x480 (SwiftShader). Le coureur GitHub tenait 1,7 s l'image à
  // 1280x720 (run `44975785836`) : on réduit la CAUSE, pas un seuil. 800x480 reste au-dessus des
  // seuils d'adaptation de l'interface (768 px de large, 460 px de haut). Avant le démarrage.
  await page.setViewportSize({ width: 800, height: 480 });
  const tile = (route: import('@playwright/test').Route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  const ign: string[] = [];
  await page.route('**data.geopf.fr/**', (route) => {
    ign.push(decodeURIComponent(route.request().url()));
    return tile(route);
  });
  await page.route('**gibs.earthdata.nasa.gov/**', tile);
  await page.route('**tiles.maps.eox.at/**', tile);
  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2024-07-01T12:00:00Z'
  );
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  await page.locator('#surface-earth-base').selectOption('mosaic');
  await page.keyboard.press('Escape');
  await expect(page.locator('#orbit-options')).toBeHidden();
  const goTo = async (name: string) => {
    // Après une descente au sol (tuiles qui se décodent), le fil principal rend la main par à-coups
    // de plusieurs secondes sur le coureur : la trace du run 44854202668 montre chaque action de
    // Playwright à 2-6 s dès le début du scénario, le clic sur la recherche à 15,4 s et la frappe de
    // « London » à 16,2 s (le champ affichait « Londo »). Deux protections, aucune durée allongée :
    // on attend le signal du fil, et on remplit le champ en UNE action (`fill`, comme `places.spec`),
    // car six touches successives payaient six fois cette latence pour un test qui ne vérifie pas
    // la frappe (celle de la recherche l'est par `search.spec`).
    await waitForInteractiveMainThread(page);
    await page.locator('#body-search-trigger').click();
    await page.locator('#palette-input').fill(name);
    const hit = page
      .locator('.palette-hit[data-kind="place"]')
      .filter({ hasText: 'Earth' })
      .first();
    await expect(hit).toContainText(name, { timeout: 30_000 });
    await hit.click();
    await expect(page.locator('canvas').first()).toHaveAttribute(
      'data-search-focus',
      new RegExp('^' + name + '[|]'),
      { timeout: 60_000 }
    );
  };
  await goTo('Paris');
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas absent');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const credit = page.locator('#surface-imagery .si-credit');
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        return (await credit.textContent()) ?? '';
      },
      { timeout: 180_000, intervals: [2000] }
    )
    .toContain('IGN, BD ORTHO®');
  const before = ign.length;
  await goTo('London');
  // La recherche ramène la caméra à une distance d'orbite : le bandeau est masqué tant qu'elle
  // est au-dessus de la surface streamée. On redescend sur Londres, par crans, jusqu'à ce que le
  // bandeau soit de nouveau visible : il doit alors citer la base, pas l'IGN.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const badge = page.locator('#surface-imagery');
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        if (!(await badge.isVisible())) return 'hors surface';
        return (await credit.textContent()) ?? '';
      },
      { timeout: 240_000, intervals: [2000] }
    )
    .toMatch(/^(?!hors surface).+/);
  expect((await credit.textContent()) ?? '').not.toContain('IGN, BD ORTHO®');
  await expect(badge).toBeVisible();
  // Londres est à plus de 2° de toute tuile française servie : aucune nouvelle requête IGN ne
  // peut viser le nord de 51,75°.
  for (const url of ign.slice(before)) {
    const north = Number(/BBOX=([^&]+)/.exec(url)![1]!.split(',')[2]);
    expect(north, url).toBeLessThanOrEqual(51.75);
  }
});
