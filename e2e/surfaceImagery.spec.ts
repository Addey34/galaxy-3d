import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOON_SCENE_DATE } from './moonScene';
import { useAnimatedMotion } from './motion';
import {
  boot,
  HERE,
  prepareSurfacePage,
  serveTiles,
  zoomIn,
} from './surfaceTiles';
import { serveHeights } from './surfaceMeasureSupport';
import { openSettingsTab } from './settingsTab';

/**
 * L'IMAGERIE DE SURFACE STREAMÉE : ce qu'elle demande, quand, et ce qu'elle peint.
 *
 * Trois affirmations, et aucune n'est vérifiable ailleurs qu'ici :
 *  1. au démarrage, et tant qu'aucun corps n'est approché de près, RIEN n'est demandé ;
 *  2. en descendant sur la Lune, des carreaux sont peints, le bandeau dit ce qui est servi,
 *     et le plancher d'approche SUIT cette nouvelle finesse (1,0737 rayon sans les tuiles,
 *     environ 1,005 avec le niveau 8) ;
 *  3. le réglage éteint, aucune requête n'est émise, même en bas de la descente.
 *
 * Les tuiles sont SERVIES PAR LE TEST, pas par Trek : la mesure ne doit dépendre ni du réseau
 * ni de la disponibilité d'un service tiers, et `e2e/netBlock.ts` coupe cet hôte partout
 * ailleurs. Le gabarit des adresses, lui, est tenu par `src/core/tileUrl.test.ts` contre une
 * adresse réellement mesurée.
 *
 * Un seul démarrage par test : chacun coûte de trente à soixante secondes sur le GPU logiciel
 * de la CI (leçon du shard 4 de la phase 9B).
 *
 * La Terre a ses propres fichiers, `surfaceImageryEarth*.spec.ts` (aides communes dans
 * `surfaceTiles.ts` et `surfaceImageryEarthSupport.ts`).
 */

test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

test('asks for nothing at boot, nor from a distance', async ({ page }) => {
  const seen = await serveTiles(page);
  await boot(page, '?mode=explo');
  // La vue d'ensemble : aucun corps suivi, donc rien à recouvrir.
  await page.waitForTimeout(2000);
  expect(seen, 'requêtes de tuiles au démarrage').toHaveLength(0);

  // La LUNE, sélectionnée mais cadrée de loin : elle A un jeu de tuiles, et elle ne doit
  // toujours rien demander. Le cadrage par défaut la place à 7,00 rayons (mesuré), donc
  // au-dessus des 6 rayons sous lesquels le moteur travaille.
  //
  // Prendre ici un corps SANS jeu de tuiles (Jupiter, première version de ce test) ne prouvait
  // rien : il passait encore avec les deux gardes de distance grands ouverts, puisqu'il n'y
  // avait de toute façon aucune fiche à servir. Falsifié, corrigé.
  await page.goto(`/?mode=explo&body=moon&date=${MOON_SCENE_DATE}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  expect(seen, 'requêtes de tuiles sans approche').toHaveLength(0);
  await expect(page.locator('#surface-imagery')).toBeHidden();
});

test('paints tiles on the Moon, says what it serves, and lowers the floor', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveTiles(page);

  await boot(
    page,
    `?debug-surface&mode=explo&body=moon&date=${MOON_SCENE_DATE}`
  );
  const probe = page.locator('#surface-probe');
  await expect(probe).toContainText('moon', { timeout: 30_000 });

  // Première descente : elle bute sur le plancher de la texture LIVRÉE (1,0737 rayon, 128 km),
  // parce que la descente ne s'ouvre qu'une fois un carreau réellement PEINT — une fiche seule
  // ne suffit pas à promettre un sol qu'un service en panne ne servira pas.
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);

  // Toutes les adresses demandées sont celles de la couche déclarée par la fiche, au format
  // `{niveau}/{ligne}/{colonne}.jpg`. Une adresse mal formée partirait quand même : c'est
  // `core/tileUrl.ts` qui refuse, et on vérifie ici que ce refus n'a pas été contourné.
  for (const request of seen) {
    expect(request.url()).toContain(
      '/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0//default/default028mm/'
    );
    expect(request.url()).toMatch(/\/\d+\/\d+\/\d+\.jpg$/);
  }

  // Le bandeau ne s'affiche que si des carreaux sont PEINTS, et il annonce la finesse servie.
  await expect(badge).toHaveAttribute('data-painted', /[1-9]\d*/);
  await expect(badge.locator('.si-headline')).toContainText('LRO WAC Mosaic');
  await expect(badge.locator('.si-detail')).toContainText('observed');
  await expect(badge.locator('.si-credit')).toContainText('NASA');
  // Seconde descente : le plancher a été REPOSÉ d'après la finesse que la source rend
  // atteignable, une fois un carreau peint. Sans le rappel à `CameraSystem`, qui ne pose ses
  // bornes qu'à la sélection, la valeur resterait bloquée à 1,0737 — silencieusement.
  await zoomIn(page);
  await page.waitForTimeout(3000);

  // En bas de la descente, c'est le niveau maximal de la fiche qui est servi : 131 072 px sur
  // 360°, soit 83 m/px sur la Lune, seize fois la texture 8k livrée.
  await expect(badge).toHaveAttribute('data-width', '131072', {
    timeout: 30_000,
  });
  // Et il le DIT : ce niveau agrandit la mosaïque publiée à 303 px/degré.
  await expect(badge.locator('.si-detail')).toContainText('larger than');
  await expect(badge.locator('.si-headline')).toContainText('83 m/pixel');

  // Le plancher a suivi cette finesse : 1,0046 rayon, soit 8,0 km, contre 1,0737 (128 km) avec
  // la seule texture livrée.
  const text = (await probe.textContent()) ?? '';
  const radii = Number(/\(([\d.]+) R\)/.exec(text)?.[1]);
  expect(
    radii,
    'le plancher n’a pas suivi la finesse des carreaux'
  ).toBeLessThan(1.01);
  expect(radii).toBeGreaterThan(1.001);
  // Et le corps est toujours dessiné en bas : le plan proche reste derrière la surface.
  expect(text).not.toContain('COUPE LE CORPS');

  // Une fois en bas ET la file vidée, rien ne bouge : le nombre de requêtes est STABLE. La
  // première version redemandait la couverture entière à chaque image (47 tuiles par seconde,
  // mesuré). On laisse d'abord la couverture finir d'arriver — six requêtes à la fois — puis
  // on compare deux relevés espacés.
  //
  // L'ATTENTE EST UNE CONDITION, PLUS UNE PAUSE FIXE (lot 24). Deux pauses de 4 s pariaient sur
  // la vitesse de la machine : sur les huit derniers runs de `main`, ce test est passé SEPT fois
  // au réessai, sur « des tuiles sont redemandées alors que la caméra ne bouge pas » (43
  // attendues, 47 reçues) — la file n'avait pas fini d'arriver, et la première pause décidait
  // à sa place. On attend donc que le compte CESSE DE MONTER, puis on vérifie qu'il ne monte
  // plus : l'affirmation est la même, elle ne dépend plus de la montre.
  //
  // ET LE SILENCE NE SUFFIT PAS NON PLUS (2026-10-12) : sur un Xeon 8370C, deux secondes sans
  // requête ont été lues comme « couverture finie » alors que sept tuiles étaient encore dues
  // (40 attendues, 47 reçues), chaque envoi au GPU figeant la page en rendu logiciel. On attend
  // donc d'abord l'ÉTAT que le moteur publie : carreaux peints = carreaux voulus au niveau
  // courant. Ce qui suit distingue alors deux pannes : une couverture lente, et un moteur qui
  // redemande alors que plus rien n'est dû.
  await expect
    .poll(
      async () => {
        const [painted, requested] = await Promise.all([
          badge.getAttribute('data-painted'),
          badge.getAttribute('data-requested'),
        ]);
        return requested !== null && painted === requested;
      },
      {
        timeout: 90_000,
        message: 'les carreaux voulus n’ont jamais tous été peints',
      }
    )
    .toBe(true);
  let previous = -1;
  await expect
    .poll(
      () => {
        const stable = seen.length === previous;
        previous = seen.length;
        return stable;
      },
      {
        timeout: 60_000,
        intervals: [2000],
        message: 'la couverture n’a jamais fini d’arriver',
      }
    )
    .toBe(true);
  const settled = seen.length;
  await page.waitForTimeout(4000);
  expect(
    seen.length,
    'des tuiles sont redemandées alors que la caméra ne bouge pas'
  ).toBe(settled);

  // Le bandeau est du texte NOUVEAU à l'écran : il passe axe comme les autres surfaces, au
  // socle normatif habituel, et d'abord sur un écran large.
  const wide = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(wide.violations, JSON.stringify(wide.violations, null, 2)).toEqual([]);

  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * MARS, AJOUTÉE PAR UNE FICHE ET RIEN D'AUTRE (lot 9, phase 9E).
 *
 * C'est la preuve de généricité du moteur : aucun fichier de `src/components/surface/`, de
 * `src/core/tile*.ts` ni `src/ui/surfacePanel.ts` n'a changé pour ce corps. Ce que ce scénario
 * ajoute à celui de la Lune, c'est tout ce qui DIFFÈRE, parce qu'un moteur qui aurait la Lune
 * câblée quelque part s'y trahirait : une autre couche, un autre hôte de chemin, un niveau
 * maximal de 7 et non 8, et un niveau qui reste PLUS GROSSIER que la mosaïque publiée, donc un
 * bandeau qui se tait sur l'agrandissement au lieu de l'annoncer.
 */
test.describe('mouvement animé requis', () => {
  // Le plancher de Mars (1,0092 R) a été établi avec un zoom animé ; en `reduce` il reste à 1,0121 R, valeur constante (30 s de sondage). Voir `playwright.config.ts` (reducedMotion).
  useAnimatedMotion();

  test('paints Mars from a tile set record alone, with no engine change', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const seen = await serveTiles(page);

    await boot(
      page,
      `?debug-surface&mode=explo&body=mars&date=${MOON_SCENE_DATE}`
    );
    const probe = page.locator('#surface-probe');
    await expect(probe).toContainText('mars', { timeout: 30_000 });

    await zoomIn(page);
    const badge = page.locator('#surface-imagery');
    await expect(badge).toBeVisible({ timeout: 30_000 });
    expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);

    for (const request of seen) {
      expect(request.url()).toContain(
        '/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0//default/default028mm/'
      );
      expect(request.url()).toMatch(/\/\d+\/\d+\/\d+\.jpg$/);
    }

    await zoomIn(page);
    await page.waitForTimeout(3000);

    // Niveau 7, soit 65 536 px sur 360° : huit fois la texture 8k livrée, et le maximum que Trek
    // publie pour CETTE couche (le niveau 8 y répond 404, mesuré le 2026-09-21).
    await expect(badge).toHaveAttribute('data-width', '65536', {
      timeout: 30_000,
    });
    await expect(badge.locator('.si-headline')).toContainText(
      'Viking Colorized Global Mosaic'
    );
    await expect(badge.locator('.si-headline')).toContainText('325 m/pixel');
    await expect(badge.locator('.si-detail')).toContainText(
      'images from June 1976 to August 1980'
    );
    await expect(badge.locator('.si-detail')).toContainText('observed');
    // LA DIFFÉRENCE AVEC LA LUNE : 182 px/degré servis contre 256 publiés. Le bandeau ne parle
    // d'agrandissement que lorsqu'il y en a un, sans quoi il annoncerait une finesse absente.
    await expect(badge.locator('.si-detail')).not.toContainText('larger than');
    await expect(badge.locator('.si-credit')).toContainText('NASA');

    // Le plancher a suivi : 1,0092 rayon, soit 31,2 km, contre 1,0737 (249,7 km) avec la seule
    // texture livrée. La formule de 9B n'a pas changé, seule sa largeur d'entrée a changé.
    const text = (await probe.textContent()) ?? '';
    const radii = Number(/\(([\d.]+) R\)/.exec(text)?.[1]);
    expect(
      radii,
      'le plancher n’a pas suivi la finesse des carreaux'
    ).toBeLessThan(1.011);
    expect(radii).toBeGreaterThan(1.005);
    expect(text).not.toContain('COUPE LE CORPS');

    expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
  });
});

/**
 * UN TÉLÉPHONE OUVERT DIRECTEMENT À 390 PX, et pas une fenêtre de bureau rétrécie après coup.
 *
 * La première forme de cette garde redimensionnait la page de 1280 à 390 px une fois le
 * bandeau affiché : le dock s'y plaçait autrement que sur un vrai téléphone, et la garde
 * restait verte avec le défaut réintroduit (falsifié). Vu en production à 390 px d'emblée :
 * le sélecteur Éduc/Explo, empilé en colonne, cachait la ligne de crédit du bandeau.
 */
test('the provenance badge fits a phone screen and hides nothing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveTiles(page);
  await boot(
    page,
    `?debug-surface&mode=explo&body=moon&date=${MOON_SCENE_DATE}`
  );
  await expect(page.locator('#surface-probe')).toContainText('moon', {
    timeout: 30_000,
  });
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });

  // Le bandeau ne doit rien recouvrir, ni rien laisser le recouvrir. axe ne voit pas un
  // chevauchement ; seule une mesure des deux rectangles le voit.
  await expect
    .poll(async () => {
      const a = await badge.boundingBox();
      const b = await page.locator('#mode-controls').boundingBox();
      if (!a || !b) return 'rectangle absent';
      const overlap =
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height;
      return overlap ? 'chevauchement' : 'libre';
    })
    .toBe('libre');

  const narrow = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(narrow.violations, JSON.stringify(narrow.violations, null, 2)).toEqual(
    []
  );
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    ),
    'débordement horizontal à 390 px'
  ).toBe(0);
});

test('asks for nothing at all when the setting is off', async ({ page }) => {
  const seen = await serveTiles(page);
  await page.addInitScript(() =>
    localStorage.setItem('ssv-surface-imagery', '0')
  );

  await boot(
    page,
    `?debug-surface&mode=explo&body=moon&date=${MOON_SCENE_DATE}`
  );
  await expect(page.locator('#surface-probe')).toContainText('moon', {
    timeout: 30_000,
  });
  await zoomIn(page);
  await page.waitForTimeout(3000);

  expect(seen, 'une couche éteinte a demandé des tuiles').toHaveLength(0);
  await expect(page.locator('#surface-imagery')).toBeHidden();
  // La moitié inverse de l'affirmation : le réglage EXISTE et il est bien décoché, sinon ce
  // test passerait à vide le jour où la bascule disparaîtrait.
  await expect(page.locator('#surface-imagery-toggle')).not.toBeChecked();
});

/**
 * LE RELIEF MESURÉ (lot 9, phase 9D).
 *
 * Ce scénario confronte ce que l'écran montre aux OCTETS LIVRÉS : la tuile de hauteurs est
 * relue ici, dans le test, et l'altitude qu'elle porte sous le point visé doit être exactement
 * celle que l'application annonce. C'est la même forme de preuve que les quatre épicentres du
 * lot 8 : deux chemins indépendants pour une même grandeur, et non une capture d'écran.
 *
 * Les tuiles de hauteurs viennent de NOTRE origine, donc elles ne sont ni simulées ni bloquées
 * (`e2e/netBlock.ts` ne coupe que les hôtes tiers) : ce qui est mesuré est bien le fichier que
 * le dépôt livre.
 */
test('displaces the ground with measured altitudes, and says where they come from', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await serveTiles(page);
  const heightRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/height-tiles/'))
      heightRequests.push(request.url());
  });

  await boot(
    page,
    `?debug-surface&mode=explo&body=moon&date=${MOON_SCENE_DATE}`
  );
  const probe = page.locator('#surface-probe');
  await expect(probe).toContainText('moon', { timeout: 30_000 });
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  // Le relief n'est annoncé qu'une fois posé, et il nomme sa propre source, qui n'est pas
  // celle de l'imagerie.
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 30_000,
  });
  await expect(badge.locator('.si-relief')).toContainText('LOLA');
  await expect(badge.locator('.si-relief')).toContainText(
    'heights measured from'
  );
  await expect(badge.locator('.si-credit')).toContainText('PDS Geosciences');
  expect(
    heightRequests.filter((url) => url.endsWith('.hgt')).length,
    'aucune tuile de hauteurs demandée'
  ).toBeGreaterThan(0);

  // ── La confrontation : l'altitude annoncée est-elle celle du fichier livré ? ──
  await expect(probe).toContainText('au-dessus du sol', { timeout: 30_000 });
  const text = (await probe.textContent()) ?? '';
  const aim = /visée\s+(-?[\d.]+)°, (-?[\d.]+)°/.exec(text);
  const shown = /sol\s+(-?\d+) m/.exec(text);
  // Le NIVEAU de relief est LU au relevé, jamais supposé égal au socle : la Lune porte aussi
  // trois aires cuites au niveau 7-8, et une descente qui tomberait dessus lirait une autre
  // tuile que celle du socle global.
  const reliefLevel = /relief\s+niveau (\d+)/.exec(text);
  expect(aim, 'le relevé ne donne pas le point visé').toBeTruthy();
  expect(shown, 'le relevé ne donne pas l’altitude du sol').toBeTruthy();
  expect(
    reliefLevel,
    'le relevé ne donne pas le niveau de relief'
  ).toBeTruthy();

  const manifest = JSON.parse(
    readFileSync(
      resolve(HERE, '../public/assets/height-tiles/moon/manifest.json'),
      'utf-8'
    )
  ) as {
    directory: string;
    quantumMetres: number;
    offsetMetres: number;
    format: { samples: number };
  };
  const samples = manifest.format.samples;
  const level = Number(reliefLevel![1]);

  /** L'altitude que le fichier livré porte à un point donné, par la même arithmétique que le moteur. */
  const elevationAt = (latitudeDeg: number, longitudeDeg: number): number => {
    const columns = 2 * 2 ** level;
    const rows = 2 ** level;
    const column = Math.floor(((longitudeDeg + 180) / 360) * columns);
    const row = Math.floor(((90 - latitudeDeg) / 180) * rows);
    const bytes = readFileSync(
      resolve(
        HERE,
        `../public/${manifest.directory}/${level}/${row}/${column}.hgt`
      )
    );
    const west = -180 + (column * 360) / columns;
    const north = 90 - (row * 180) / rows;
    const x = Math.round(
      ((longitudeDeg - west) / (360 / columns)) * (samples - 1)
    );
    const y = Math.round(
      ((north - latitudeDeg) / (180 / rows)) * (samples - 1)
    );
    const dn = bytes.readInt16LE(32 + (y * samples + x) * 2);
    return manifest.offsetMetres + dn * manifest.quantumMetres;
  };

  /*
   * POURQUOI UN ENSEMBLE DE CANDIDATS, ET NON UN SEUL TEXEL (lot 24).
   *
   * Ce test lisait le texel sous le point visé tel qu'il est IMPRIMÉ, à trois décimales. Or
   * l'application, elle, arrondit la longitude à PLEINE précision : quand la visée passe à
   * moins de 0,0005° d'une frontière de texel, les deux arrondis tombent de part et d'autre et
   * la comparaison échoue d'un texel entier.
   *
   * MESURÉ le 2026-09-28 : visée 20,432°, 151,809° sur la Lune, soit x = 126,498 pour le
   * nombre imprimé et une frontière à 126,5 — l'intervalle compatible avec l'impression va de
   * 126,487 à 126,510. L'application annonçait 2583 m (texel 127), le test attendait 2321,5 m
   * (texel 126) : 261,5 m d'écart pour une tolérance d'un mètre, six fois sur six. Et comme la
   * visée suit la rotation de la Lune, l'échec dure des heures puis disparaît, ce qui l'avait
   * fait prendre pour un aléa.
   *
   * On compare donc à tout ce que l'impression autorise, et à rien de plus : les quatre coins
   * de la boîte d'arrondi. C'est la revendication la plus forte que l'information disponible
   * permette, et elle garde toute sa force de réfutation — une convention de longitude
   * inversée, ou une tuile lue de travers, se compte en kilomètres et ne tombe dans AUCUN
   * candidat.
   */
  /*
   * PAS DE BORNE SÉPARÉE SUR LA LARGEUR DE CETTE BOÎTE, et la falsification dit pourquoi.
   *
   * Une assertion « la boîte couvre au plus quatre texels » a été écrite puis RETIRÉE : elle
   * était vraie par construction (quatre coins donnent au plus quatre valeurs). Une seconde,
   * « la boîte est plus étroite qu'un texel », a été écrite puis retirée aussi, pour une
   * raison plus intéressante : impossible de la faire rougir SEULE. En élargissant `half`, c'est
   * l'assertion ci-dessous qui rougit d'abord, parce qu'aucun coin ne tombe plus sur le bon texel
   * (mesuré : `half` à 0,03° rend 238,5 m d'écart, `half` à deux texels rend 454 m). La
   * protection existe donc déjà, et un garde qu'on ne peut pas falsifier est une décoration —
   * c'est la règle de `docs/TESTING.md`.
   */
  const latitude = Number(aim![1]);
  const longitude = Number(aim![2]);
  const half = 0.0005;
  const candidates = new Set<number>();
  for (const dLat of [-half, half])
    for (const dLon of [-half, half])
      candidates.add(elevationAt(latitude + dLat, longitude + dLon));

  const displayed = Number(shown![1]);
  const closest = [...candidates].reduce((best, value) =>
    Math.abs(value - displayed) < Math.abs(best - displayed) ? value : best
  );
  // Un mètre de tolérance : l'application arrondit à l'entier ce que le fichier donne au
  // demi-mètre. Une convention de longitude inversée, elle, se compterait en kilomètres.
  expect(
    Math.abs(displayed - closest),
    `visée ${latitude}°, ${longitude}° au niveau ${level} : ` +
      `l'application annonce ${displayed} m, le fichier livré donne ` +
      `${[...candidates].join(' / ')} m sur la boîte d'arrondi de la visée`
  ).toBeLessThan(1);
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * VÉNUS — le premier jeu de tuiles en PNG, et la pyramide la plus profonde du catalogue.
 *
 * Ce scénario ajoute ce que ni la Lune ni Mars n'exercent, et chaque point est une façon
 * distincte dont le moteur pourrait avoir quelque chose de câblé :
 *
 *   - le format. La Lune, Mars, Mercure et Cérès servent du JPEG ; Vénus sert du PNG. Rien dans
 *     `core/tileUrl.ts` ne lit le champ `format` de la fiche, l'extension venant du gabarit :
 *     c'est donc le gabarit qu'il faut voir arriver en `.png` sur de vraies requêtes ;
 *   - la profondeur. Dix niveaux contre huit pour la Lune, soit 524 288 px sur 360° ;
 *   - le sens de l'écart. À ce niveau la pyramide sert PLUS FIN que la mosaïque publiée
 *     (1 456 contre 1 408 px/degré), là où Mars reste plus grossière que la sienne.
 */
test('paints Venus from a PNG tile set, ten levels deep', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveTiles(page);

  await boot(
    page,
    `?debug-surface&mode=explo&body=venus&date=${MOON_SCENE_DATE}`
  );
  const probe = page.locator('#surface-probe');
  await expect(probe).toContainText('venus', { timeout: 30_000 });

  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);

  for (const request of seen) {
    expect(request.url()).toContain(
      '/tiles/Venus/EQ/Venus_Magellan_LeftLook_mosaic_global_75m/1.0.0//default/default028mm/'
    );
    // LE POINT DU SCÉNARIO : des tuiles PNG, sur de vraies requêtes.
    expect(request.url()).toMatch(/\/\d+\/\d+\/\d+\.png$/);
  }

  await expect(badge.locator('.si-credit')).toContainText('NASA');
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * MERCURE ET CÉRÈS — la preuve qu'ils streament, que le lot 27 n'avait pas donnée.
 *
 * Le lot 27 a ajouté trois corps et n'en a exercé qu'un (Vénus, pour son PNG). Les deux autres
 * n'avaient AUCUNE preuve navigateur : une fiche peut être valide au schéma, citer un hôte connu
 * et ne rien peindre. Ce qu'ils ajoutent l'un par rapport à l'autre est modeste et c'est voulu :
 * ce scénario ne cherche pas une différence, il cherche l'ABSENCE de surprise, corps par corps.
 *
 * Cérès vaut plus que Mercure ici : c'est le premier PETIT CORPS du catalogue à recevoir de
 * l'imagerie streamée, et sa position vient d'un binaire Horizons, pas d'astronomy-engine.
 *
 * TITAN s'y est ajouté au lot 36, et il apporte deux choses qu'aucun des cinq autres n'avait :
 * sa mosaïque est de très loin la plus GROSSIÈRE du jeu (32 pixels par degré, contre 1 408 pour
 * Vénus et 303 pour la Lune), donc sa pyramide n'a que CINQ niveaux là où Vénus en a dix ; et
 * c'est la première dont le producteur n'est ni la NASA ni une agence, mais une équipe
 * universitaire (LPG, CNRS / Nantes), ce qui rend son crédit affiché plus intéressant à vérifier
 * que celui des autres.
 *
 * DATE FIXE, comme partout dans ce fichier depuis le 2027-01-01 : à la date du jour, la caméra est tombée sur
 * la région fine de Tyr, et Europe ne demandait plus sa carte générale (répétition du lot 49, trois échecs sur trois).
 */
for (const { body, layer, extension, optIn, urlPart } of [
  {
    body: 'mercury',
    layer: 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m',
    extension: 'jpg',
  },
  {
    body: 'ceres',
    layer: 'CE_LAMO_G_00N_180E_EQU_CLR_scale.eq',
    extension: 'jpg',
  },
  {
    // La carte de la caméra d'office (lot 21) ; les fausses couleurs, seulement une fois choisies.
    body: 'titan',
    layer: 'titan-cassini-iss-702m',
    extension: 'jpg',
    urlPart: '/assets/imagery/titan-cassini-',
  },
  {
    body: 'titan',
    layer: 'Titan_global_32ppd_ColorRatio_v2',
    extension: 'png',
    optIn: true,
  },
  {
    body: 'europa',
    layer: 'Europa_Voyager_GalileoSSI_global_mosaic_500m',
    extension: 'png',
  },
  {
    body: 'callisto',
    layer: 'Callisto_Voyager_GalileoSSI_global_mosaic_1km',
    extension: 'png',
  },
  {
    body: 'ganymede',
    layer: 'Ganymede_Voyager_GalileoSSI_global_mosaic_1km',
    extension: 'png',
  },
  {
    body: 'vesta',
    layer: 'VestaHAMOLAMOBlend.eq',
    extension: 'png',
  },
  {
    // GAL-ICY-WORLDS-001 : la mosaïque Trek (décalée de 1,6 km du MNT) est remplacée par la mosaïque de 2024 CUITE,
    // servie par le service de données : le chemin n'est plus celui d'un WMTS.
    body: 'enceladus',
    layer: 'enceladus-cassini-schenk-mosaic-100m',
    extension: 'jpg',
    urlPart:
      '/assets/imagery/enceladus-cassini-schenk-mosaic-100m/fc902f9a5592/default/galaxy-eq2x1/',
  },
  {
    body: 'dione',
    layer: 'Dione_Cassini_Voyageglobal_154m',
    extension: 'jpg',
  },
])
  test(`paints ${body} from its tile set record alone${optIn ? ' (false colours chosen)' : ''}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const seen = await serveTiles(page);

    await boot(
      page,
      `?debug-surface&mode=explo&body=${body}&date=${MOON_SCENE_DATE}`
    );
    await expect(page.locator('#surface-probe')).toContainText(body, {
      timeout: 30_000,
    });

    // Une mosaïque `optIn` (fausses couleurs) ne se pose qu'une fois choisie.
    if (optIn) {
      await page.locator('#settings-trigger').click();
      await openSettingsTab(page, 'image');
      await page.locator('#surface-body-imagery').selectOption('false-colour');
      await page.locator('#orbit-options .surface-close').click();
    }

    await zoomIn(page);
    const badge = page.locator('#surface-imagery');
    await expect(badge).toBeVisible({ timeout: 30_000 });
    expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);

    for (const request of seen) {
      expect(request.url()).toContain(
        urlPart ?? `/${layer}/1.0.0//default/default028mm/`
      );
      expect(request.url()).toMatch(
        new RegExp('/' + String.raw`\d+/\d+/\d+\.` + extension + '$')
      );
    }

    await expect(badge.locator('.si-credit')).toContainText('NASA');
    expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
  });

/**
 * GANYMÈDE : LE BANDEAU DIT LA NATURE DES DATES ET DE LA RÉSOLUTION (GAL-SURFACE-COVERAGE-002).
 *
 * L'intervalle de la fiche est l'enveloppe des images CANDIDATES des index du PDS, pas la liste des images de
 * la mosaïque ; la finesse affichée est celle de la grille, pas celle des observations. Le bandeau doit le
 * dire en toutes lettres ; Callisto déclare l'enveloppe mais pas la résolution variable (GAL-REGIONAL-EXPLORATION-001).
 */
test('Ganymede badge says candidate images and sampling, Callisto says candidate images only', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await serveTiles(page);

  await boot(
    page,
    `?debug-surface&mode=explo&body=ganymede&date=${MOON_SCENE_DATE}`
  );
  await expect(page.locator('#surface-probe')).toContainText('ganymede', {
    timeout: 30_000,
  });
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  await expect(badge).toHaveAttribute(
    'data-acquired-basis',
    'candidate-envelope'
  );
  await expect(badge).toHaveAttribute(
    'data-effective-resolution',
    'varies-gap-filled'
  );
  const detail = badge.locator('.si-detail');
  await expect(detail).toContainText('candidate images in the PDS indexes');
  await expect(detail).toContainText('not the exact dates');
  await expect(detail).toContainText('sampling grid, not the detail');
  await expect(detail).not.toContainText('images from');

  // 390 px : la phrase est plus longue que les autres, elle ne doit rien faire déborder (élément par élément).
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(badge).toBeVisible();
  const overflow = await badge.evaluate((root) =>
    [root, ...root.querySelectorAll<HTMLElement>('*')]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => ({
        tag: el.className || el.tagName,
        over: (el as HTMLElement).scrollWidth - (el as HTMLElement).clientWidth,
        right: el.getBoundingClientRect().right,
      }))
      .filter((m) => m.over > 1 || m.right > window.innerWidth + 1)
  );
  expect(overflow, 'débordement du bandeau à 390 px').toEqual([]);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);

  await boot(
    page,
    `?debug-surface&mode=explo&body=callisto&date=${MOON_SCENE_DATE}`
  );
  await expect(page.locator('#surface-probe')).toContainText('callisto', {
    timeout: 30_000,
  });
  await zoomIn(page);
  await expect(badge).toBeVisible({ timeout: 30_000 });
  // Callisto déclare aussi une enveloppe d'images candidates (GAL-REGIONAL-EXPLORATION-001, index PDS de
  // Voyager et de Galileo SSI), mais PAS une résolution effective variable : aucune preuve écrite.
  await expect(badge).toHaveAttribute(
    'data-acquired-basis',
    'candidate-envelope'
  );
  await expect(badge).not.toHaveAttribute('data-effective-resolution', /.+/);
  await expect(detail).toContainText('candidate images in the PDS indexes');
  await expect(detail).not.toContainText('sampling grid');
  await expect(detail).not.toContainText('images from');
});

/**
 * MARS — le relief mesuré au-delà de la Lune, prouvé dans un navigateur.
 *
 * Le lot 33 a cuit un socle MOLA pour Mars, et un champ de hauteurs qu'aucun navigateur
 * n'exerce est un champ dont personne ne sait s'il se pose : c'est la leçon du lot 27, où trois
 * corps ont reçu de l'imagerie et un seul un scénario.
 *
 * Ce que ce scénario ajoute à celui de la Lune, et qui est précisément ce qui DIFFÈRE :
 *
 *   - une autre source, MOLA et non LOLA, nommée par le bandeau ;
 *   - une source GROS-BOUTISTE, là où LOLA est petit-boutiste. C'est le défaut que ce lot a
 *     corrigé : lu dans l'ordre de la machine, le socle martien sortait avec un pôle nord à
 *     22 496 m et des altitudes saturées, c'est-à-dire du bruit plausible. Une altitude servie
 *     qui retombe dans la plage publiée de MOLA est donc une vérification de l'ordre des octets,
 *     pas seulement de la présence du relief.
 */
test('displaces Mars with MOLA altitudes, in the published range', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await serveTiles(page);
  const heightRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/height-tiles/'))
      heightRequests.push(request.url());
  });

  await boot(
    page,
    `?debug-surface&mode=explo&body=mars&date=${MOON_SCENE_DATE}`
  );
  const probe = page.locator('#surface-probe');
  await expect(probe).toContainText('mars', { timeout: 30_000 });
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 30_000,
  });
  await expect(badge.locator('.si-relief')).toContainText('MOLA');
  await expect(badge.locator('.si-relief')).toContainText(
    'heights measured from'
  );

  expect(
    heightRequests.length,
    'aucune tuile de hauteurs demandée en approche'
  ).toBeGreaterThan(0);
  for (const url of heightRequests)
    expect(url).toContain('/height-tiles/mars/');

  // L'ALTITUDE SERVIE RETOMBE DANS LA PLAGE QUE LE CUISEUR A MESURÉE, lue au manifeste servi et
  // non recopiée ici : les bornes écrites à la main étaient celles de MEGT (−8 183 à +21 178 m,
  // rapportées à l'aréoïde) et seraient devenues fausses au passage au rayon MEGR (ligne 45.3).
  // Des octets inversés donnaient ±32 768, hors de toute plage.
  await expectAltitudeInManifestRange(page, probe, 'mars');

  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/** L'altitude affichée par la sonde tombe dans la plage MESURÉE du manifeste livré du corps. */
async function expectAltitudeInManifestRange(
  page: import('@playwright/test').Page,
  probe: import('@playwright/test').Locator,
  body: string
): Promise<void> {
  const manifest = (await (
    await page.request.get(`/assets/height-tiles/${body}/manifest.json`)
  ).json()) as { elevationMetres: { minimum: number; maximum: number } };
  const text = (await probe.textContent()) ?? '';
  const altitude = Number(/([-\d.]+)\s*m\b/.exec(text)?.[1]);
  if (Number.isFinite(altitude)) {
    expect(altitude).toBeGreaterThanOrEqual(manifest.elevationMetres.minimum);
    expect(altitude).toBeLessThanOrEqual(manifest.elevationMetres.maximum);
  }
}

/**
 * CÉRÈS — un relief de STÉRÉOPHOTOGRAMMÉTRIE posé sur un globe APLATI (ligne 45.3, lot 2).
 *
 * Ce qui diffère de la Lune et de Mars, et que seul un navigateur montre : une source attachée à
 * son étiquette (Dawn, `^IMAGE = 4`), un globe dont l'ellipsoïde est ajusté au relief lui-même, et
 * une enveloppe abaissée de 1,5 % au lieu des 8 % de l'ancienne règle. Le bandeau nomme Dawn, les
 * tuiles demandées sont celles de Cérès, et l'altitude tombe dans la plage du manifeste.
 */
test('displaces Ceres with the Dawn terrain model, on its fitted ellipsoid', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await serveTiles(page);
  const heightRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/height-tiles/'))
      heightRequests.push(request.url());
  });

  await boot(
    page,
    `?debug-surface&mode=explo&body=ceres&date=${MOON_SCENE_DATE}`
  );
  const probe = page.locator('#surface-probe');
  await expect(probe).toContainText('ceres', { timeout: 30_000 });
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 30_000,
  });
  await expect(badge.locator('.si-relief')).toContainText('Dawn');
  await expect(badge.locator('.si-relief')).toContainText(
    'heights measured from'
  );

  expect(
    heightRequests.length,
    'aucune tuile de hauteurs demandée en approche'
  ).toBeGreaterThan(0);
  for (const url of heightRequests)
    expect(url).toContain('/height-tiles/ceres/');

  await expectAltitudeInManifestRange(page, probe, 'ceres');
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * PLUTON, CHARON, TRITON (lots 66 et 67) : leurs tuiles ne viennent pas d'un Trek mais du service de
 * données de Galaxy, cuites depuis les mosaïques de l'USGS. L'adresse porte le HACHAGE de la
 * cuisson, donc une adresse ne change jamais d'octets (cache immuable) ; le test lit ce hachage
 * dans le manifeste livré, et non dans la fiche, pour que les deux soient croisés ici comme dans
 * `imageryManifest.test.ts`.
 */
for (const { body, id } of [
  { body: 'pluto', id: 'pluto-newhorizons-global-300m' },
  { body: 'charon', id: 'charon-newhorizons-global-300m' },
  { body: 'triton', id: 'triton-voyager2-global-600m' },
]) {
  test(`paints ${body} from the baked tiles of the Galaxy data service`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const seen = await serveTiles(page);
    const manifest = JSON.parse(
      readFileSync(
        resolve(HERE, `../public/assets/imagery/${id}/manifest.json`),
        'utf8'
      )
    ) as { hash: string };

    await boot(
      page,
      `?debug-surface&mode=explo&body=${body}&date=${MOON_SCENE_DATE}`
    );
    await expect(page.locator('#surface-probe')).toContainText(body, {
      timeout: 30_000,
    });
    await zoomIn(page);
    const badge = page.locator('#surface-imagery');
    await expect(badge).toBeVisible({ timeout: 30_000 });
    expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);
    for (const request of seen) {
      expect(request.url()).toContain(
        `https://galaxy-data.adrianguichard.dev/assets/imagery/${id}/${manifest.hash}/default/galaxy-eq2x1/`
      );
      expect(request.url()).toMatch(/\/\d+\/\d+\/\d+\.jpg$/);
    }
    await expect(badge.locator('.si-credit')).toContainText('NASA');
    expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
  });
}

/**
 * Charon (enveloppe d'images candidates des index PDS de New Horizons, juillet 2015) : l'intervalle
 * tient dans UN mois, mais ce n'est pas une période d'images démontrée : le bandeau le dit comme
 * enveloppe et jamais « images from July 2015 » (GAL-REGIONAL-EXPLORATION-001). Le cas « un mois
 * nommé une fois » d'une période démontrée est tenu par `regionalExplorationMoon.spec.ts` (Apollo 17,
 * mai 2012) et par `imageryProvenance.test.ts` (choix pur de la phrase).
 */
test('says a one-month candidate envelope as candidates, not as observed images', async ({
  page,
}) => {
  await serveTiles(page);
  await serveHeights(page);
  await boot(
    page,
    '?debug-surface&mode=explo&body=charon&date=2015-07-14T12:00:00Z'
  );
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  await expect(badge).toHaveAttribute(
    'data-acquired-basis',
    'candidate-envelope'
  );
  await expect(badge).toContainText('candidate images in the PDS indexes');
  await expect(badge).toContainText('July 2015');
  await expect(badge).not.toContainText('images from July 2015');
  // Le relief de Charon porte la même nature (GAL-PRODUCT-MATURITY-002) : jamais « hauteurs mesurées ».
  await expect(badge).toHaveAttribute(
    'data-relief-basis',
    'candidate-envelope',
    { timeout: 60_000 }
  );
  await expect(badge.locator('.si-relief')).toContainText(
    'heights from candidate images'
  );
  await expect(badge).not.toContainText('heights measured');
});

/**
 * Encelade : la source ne date pas ses images. Les bornes sont la phase orbitale de Cassini, pour la
 * mosaïque comme pour le relief, et le bandeau le dit au lieu d'« images de » et « hauteurs mesurées ».
 */
test('says the bounds of a mission phase as such, for the mosaic and the relief', async ({
  page,
}) => {
  await serveTiles(page);
  await serveHeights(page);
  await boot(
    page,
    `?debug-surface&mode=explo&body=enceladus&date=${MOON_SCENE_DATE}`
  );
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-relief-basis', 'mission-phase', {
    timeout: 60_000,
  });
  await expect(badge).toHaveAttribute('data-acquired-basis', 'mission-phase');
  await expect(badge.getByText(/bounds of the mission phase/)).toHaveCount(2);
  await expect(badge).not.toContainText('images from');
  await expect(badge).not.toContainText('heights measured');
});

test('hides the imagery of one body only, and offers the choice only where a mosaic exists', async ({
  page,
}) => {
  await prepareSurfacePage(page);
  const requests = await serveTiles(page);
  await boot(page, `?mode=explo&body=mercury&date=${MOON_SCENE_DATE}`);
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  const select = page.locator('#surface-body-imagery');
  await expect(select).toBeVisible();
  await expect(select).toHaveValue('auto');
  // Le fond et la météo portent « de la Terre » dans leur libellé : visibles même pour Mercure.
  await expect(page.locator('#surface-earth-base-wrapper')).toBeVisible();
  await expect(page.locator('#layers-weather-link')).toBeVisible();

  await select.selectOption('off');
  await page.locator('#orbit-options .surface-close').click();
  await zoomIn(page);
  await page.waitForTimeout(3000);
  expect(requests.filter((r) => r.url().includes('trek.nasa.gov'))).toEqual([]);

  // Un corps sans mosaïque n'a pas le choix.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#orbit-overview')?.click();
  });
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  await expect(page.locator('#surface-body-imagery-wrapper')).toBeHidden();
});

test('shows Titan as the camera saw it, and its false colours only once chosen', async ({
  page,
}) => {
  await prepareSurfacePage(page);
  const requests = await serveTiles(page);
  const asked = (part: string) =>
    requests.filter((r) => r.url().includes(part)).length;
  await boot(page, `?mode=explo&body=titan&date=${MOON_SCENE_DATE}`);
  await zoomIn(page);
  await expect
    .poll(() => asked('/assets/imagery/titan-cassini-iss'), { timeout: 30_000 })
    .toBeGreaterThan(0);
  expect(asked('trek.nasa.gov')).toBe(0);

  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  const select = page.locator('#surface-body-imagery');
  await expect(select).toHaveValue('auto');
  await select.selectOption('false-colour');
  await page.locator('#orbit-options .surface-close').click();
  await expect
    .poll(() => asked('Titan_global_32ppd_ColorRatio_v2'), { timeout: 30_000 })
    .toBeGreaterThan(0);

  // Un monde sans fausses couleurs ne propose pas ce choix.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#orbit-mercury')?.click();
  });
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  await expect(select).toHaveValue('auto');
  expect(
    await select
      .locator('option[value="false-colour"]')
      .evaluate((option: HTMLOptionElement) => option.hidden)
  ).toBe(true);
});

/**
 * Le bandeau de provenance couvrait 28 % d'un écran de 390 x 844 (mesuré en production le
 * 2026-10-31). Les lignes descriptives se replient (d'office sur téléphone) ; la ligne de CRÉDIT,
 * exigée par les licences, reste visible dans les deux états.
 */
for (const [label, width, height, foldedAtStart] of [
  ['phone', 390, 844, true],
  ['desktop', 1280, 720, false],
] as const) {
  test(`folds the imagery details on a ${label} and never the credit`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await prepareSurfacePage(page);
    await serveTiles(page);
    await boot(
      page,
      '?debug-surface&mode=explo&body=charon&date=2015-07-14T12:00:00Z'
    );
    await zoomIn(page);
    const badge = page.locator('#surface-imagery');
    await expect(badge).toBeVisible({ timeout: 30_000 });
    const detail = badge.locator('.si-detail');
    const credit = badge.locator('.si-credit');
    const toggle = badge.locator('.si-toggle');
    await expect(credit).toBeVisible();
    await expect(toggle).toHaveAttribute(
      'aria-expanded',
      String(!foldedAtStart)
    );
    if (foldedAtStart) await expect(detail).toBeHidden();
    else await expect(detail).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute(
      'aria-expanded',
      String(foldedAtStart)
    );
    if (foldedAtStart) await expect(detail).toBeVisible();
    else await expect(detail).toBeHidden();
    await expect(credit).toBeVisible();
  });
}

/**
 * La fiche du corps, ancrée à droite, recouvrait le bandeau de crédit de l'imagerie (z-index 80
 * contre 5) : mesuré en production le 2026-10-31, 320 px de ses 376 masqués à 1280 x 720 et à
 * 1024 x 768. Le bandeau recule maintenant à gauche de la fiche.
 */
for (const [width, height] of [
  [1280, 720],
  [1024, 768],
]) {
  test(`keeps the imagery credit clear of the body panel at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: width!, height: height! });
    await prepareSurfacePage(page);
    await serveTiles(page);
    await boot(
      page,
      '?debug-surface&mode=explo&body=charon&date=2015-07-14T12:00:00Z'
    );
    await zoomIn(page);
    const badge = page.locator('#surface-imagery');
    await expect(badge).toBeVisible({ timeout: 30_000 });
    const panel = page.locator('#body-info');
    await expect(panel).toBeVisible();
    await expect
      .poll(
        async () => {
          const a = await badge.boundingBox();
          const b = await panel.boundingBox();
          if (!a || !b) return 'absent';
          const overlap =
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y;
          return overlap ? 'overlap' : 'clear';
        },
        { timeout: 15_000 }
      )
      .toBe('clear');
  });
}
