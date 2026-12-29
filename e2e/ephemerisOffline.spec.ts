import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';

/**
 * LA VISITE DE RETOUR NE REPAYE PLUS, ET LE HORS-LIGNE EXISTE À NOUVEAU (lot 17, phase 17E).
 *
 * Deux faits MESURÉS le 2026-09-24 contre le build livré de 17D, octets comptés côté serveur,
 * service worker actif, trois chargements successifs dans le même navigateur :
 *
 *   - la deuxième visite coûtait **987 168 octets en 62 requêtes, et RIEN d'autre** : 100 % de
 *     la visite de retour était de l'éphéméride, tout le reste venant du service worker ;
 *   - le cache `ssv-assets` ne contenait **aucun `.bin`** (il n'était même pas créé) alors
 *     qu'il en tenait 64 avant 17C : une réponse 206 n'est mise en cache ni par le navigateur
 *     ni par le service worker, donc les éphémérides n'étaient plus disponibles hors ligne.
 *
 * Ce scénario vérifie les deux dans un VRAI navigateur, avec le VRAI `Cache` : ce qui compte
 * n'est pas qu'un cache existe, c'est qu'aucune requête ne parte.
 */

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

/** Les requêtes de binaires d'éphémérides, quelles qu'elles soient. */
function countBinaries(page: Page): { requests: number } {
  const traffic = { requests: 0 };
  page.on('request', (request) => {
    if (/\/assets\/ephemerides\/.*\.bin$/.test(request.url()))
      traffic.requests++;
  });
  return traffic;
}

/**
 * Le nombre de fichiers, LU au manifeste du démarrage (un monde tardif ne compte qu'une fois ouvert, `lateWorlds.spec.ts`) : il était écrit « 64 » ici, et l'ajout de 23 corps
 * au catalogue (2026-10-04) l'a rendu faux sans que le produit change de comportement.
 */
async function shippedFiles(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const response = await fetch('/assets/ephemerides/startup/manifest.json');
    const manifest = (await response.json()) as { bodies: object };
    return Object.keys(manifest.bodies).length;
  });
}

/** Ouvre la surface de réglages et sa section « Utilisation hors ligne ». */
async function openOfflineSection(page: Page): Promise<void> {
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'data');
  await expect(page.locator('#orbit-options')).toBeVisible();
  await page.locator('#settings-section-offline').scrollIntoViewIfNeeded();
}

test('la visite de RETOUR ne demande plus un seul octet d’éphéméride', async ({
  page,
}) => {
  test.setTimeout(180_000);

  const first = countBinaries(page);
  await page.goto('/?body=mercury');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  expect(first.requests).toBeGreaterThan(0);

  // Le chargement ne dépend PAS des écritures du magasin (`HorizonsEphemerisService._store`,
  // volontairement hors de son chemin) : le chargeur disparaît AVANT qu'elles soient rangées, et
  // un rechargement immédiat redemande les fenêtres que la file n'a pas encore atteintes. Mesuré :
  // 94 requêtes sur 97 avec un magasin ralenti, 12 sur un EPYC 7763 de la CI (run 48901862986,
  // vert seulement au réessai). `offlineState()` attend `whenStored()` : la section hors ligne
  // n'écrit « holds N of M files » qu'une fois tout rangé. C'est le signal du produit, pas un
  // délai ; l'assertion de zéro requête reste stricte.
  await openOfflineSection(page);
  await expect(page.locator('#offline-status')).toContainText(
    /holds \d+ of \d+ files/,
    { timeout: 60_000 }
  );

  // Deuxième visite, même navigateur, même origine : c'est exactement ce qui coûtait
  // 987 168 octets avant cette phase.
  const second = countBinaries(page);
  const before = second.requests;
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.waitForTimeout(3_000);
  expect(second.requests - before).toBe(0);

  // Et ce n'est pas une scène dégradée : la position vient toujours du binaire Horizons.
  await expect(page.locator('.bi-position-source')).toContainText(
    'JPL Horizons',
    { timeout: 30_000 }
  );
  await expect(page.locator('#ephemeris-notice')).toHaveCount(0);
});

/**
 * « Presque aucun fichier tenu entier » : au plus 5 % des fichiers, jamais « exactement 0 ». Le
 * fichier `hera--didymos-2026-11-02.bin` ne compte que 4 échantillons et commence le 2 novembre :
 * dès que cette date approche, la fenêtre du démarrage le couvre EN ENTIER et le compteur affiche
 * 1 (échec du 2026-10-31 sur `main`, reproduit en local, trois essais identiques ; la veille le
 * même code passait). Un fichier minuscule daté ne doit pas casser un test sur ce que l'appareil tient.
 */
async function expectFewHeld(status: Locator, files: number): Promise<void> {
  await expect
    .poll(
      async () => {
        const text = (await status.textContent()) ?? '';
        const held = /holds (\d+) of (\d+) files/.exec(text);
        return held && Number(held[2]) === files ? Number(held[1]) : -1;
      },
      { timeout: 60_000 }
    )
    .toBeGreaterThanOrEqual(0);
  const text = (await status.textContent()) ?? '';
  const held = Number(/holds (\d+) of/.exec(text)![1]);
  expect(held, 'fichiers tenus entiers au départ').toBeLessThanOrEqual(
    Math.floor(files * 0.05)
  );
}

test('la section hors ligne DIT ce que l’appareil tient, et le prépare', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto('/?body=mercury');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  await openOfflineSection(page);
  const status = page.locator('#offline-status');
  const files = await shippedFiles(page);
  // Au départ, presque aucun fichier n'est tenu ENTIER : seules les fenêtres du démarrage sont là.
  await expectFewHeld(status, files);

  await page.locator('#offline-prepare').click();
  // L'état final est LU dans le magasin, pas déduit du téléchargement.
  await expect(status).toContainText(/All \d+ files are on this device/, {
    timeout: 240_000,
  });
  await expect(page.locator('#offline-prepare')).toBeDisabled();

  // Et la place se rend : le bouton nomme ce qu'il libère.
  const forget = page.locator('#offline-forget');
  await expect(forget).toBeVisible();
  await forget.click();
  await expectFewHeld(status, files);
});

test('une fois préparé, l’appareil place les corps SANS réseau', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto('/?body=mercury');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  await openOfflineSection(page);
  await page.locator('#offline-prepare').click();
  await expect(page.locator('#offline-status')).toContainText(
    /All \d+ files are on this device/,
    { timeout: 240_000 }
  );

  // Plus rien ne répond, ni le manifeste ni les binaires : c'est l'appareil emporté en
  // classe. Sans la copie du manifeste, il afficherait « aucune éphéméride précise » alors
  // que ses fichiers sont là — son cache de service worker expire au bout d'une heure.
  await page.route('**/assets/ephemerides/**', (route: Route) => route.abort());

  await page.goto('/?body=mercury&date=2080-03-01T00%3A00%3A00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#date-input')).toHaveValue('2080-03-01');
  await expect(page.locator('.bi-position-source')).toContainText(
    'JPL Horizons',
    { timeout: 30_000 }
  );
  await expect(page.locator('#ephemeris-notice')).toHaveCount(0);
});
