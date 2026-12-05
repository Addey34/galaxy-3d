import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { reportFailureDiagnostics } from './failureDiagnostics';
import {
  boot,
  expectContextRestored,
  quietEnglish,
  STEP_TIMEOUT,
} from './tourExpeditionScenarios';

/**
 * LES MISSIONS SE VISITENT (GAL-MISSION-EXPLORATION-002), jouées dans Chromium sur la visite la plus courte qui
 * porte les deux nouvelles étapes, `exomars-tgo-mars` : `jumpToMissionEvent` (la capture de TGO par Mars) puis
 * `approachCraft` (le modèle posé à la position réelle par la présence existante).
 *
 * Trois scénarios, chacun une garantie que les tests unitaires ne portent pas de bout en bout :
 *  1. le chemin heureux : la date appliquée est celle de l'événement, le modèle est posé (bandeau `shown`), la
 *     légende dit l'échelle de présentation, et la fin rend le mode, la fiche et la vue (aucun modèle fantôme) ;
 *  2. l'annulation PENDANT l'approche : rien n'arrive après la fermeture (ni modèle, ni caméra), le contexte est rendu ;
 *  3. les relevés de mission illisibles : la visite s'arrête SUR l'étape, la carte dit pourquoi et ne ment pas
 *     (aucune légende de scène), et sa fermeture rend le contexte.
 *
 * Fenêtre réduite (800 x 450) : en rendu logiciel le coût d'une image est un nombre de pixels (voir
 * `craftPresence.spec.ts`, GAL-CI-CRAFT-STABILITY-001). Les pixels du modèle ne se jugent pas ici.
 */
const VIEWPORT = { width: 800, height: 450 } as const;
const ID = 'exomars-tgo-mars';

test.use({ viewport: VIEWPORT });

test.afterEach(async ({ page }, testInfo) => {
  await reportFailureDiagnostics(page, testInfo);
});

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await quietEnglish(page);
});

const chip = (page: Page) => page.locator('#craft-presence-chip');
const caption = (page: Page) => page.locator('.stour-caption');
const next = (page: Page) => page.locator('.stour-next');

/** La légende affichée contient ce texte : une étape attend ses octets, jamais une durée choisie. */
async function waitCaption(page: Page, text: string | RegExp): Promise<void> {
  await expect(caption(page)).toContainText(text, { timeout: STEP_TIMEOUT });
  await expect(next(page)).toBeEnabled({ timeout: STEP_TIMEOUT });
}

/**
 * Le bandeau de présence et la carte de visite ne se recouvrent à aucune largeur (GAL-IMMERSIVE-EXPLORATION-003) :
 * constat de GAL-MISSION-COVERAGE-003 à 1280 px. Quatre fenêtres (dont un téléphone), dont celle où le défaut se voyait ; la fenêtre
 * de départ est rendue ensuite. Un rectangle contre l'autre, jamais une capture.
 */
async function expectNoOverlap(page: Page): Promise<void> {
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1024, height: 640 },
    { width: 390, height: 844 },
    VIEWPORT,
  ]) {
    await page.setViewportSize(size);
    const gap = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const a = document
                .querySelector('#craft-presence-chip')!
                .getBoundingClientRect();
              const b = document
                .querySelector('.stour-card')!
                .getBoundingClientRect();
              // Négatif = recouvrement : la distance entre les deux rectangles, dans le sens le moins séparé.
              const dx = Math.max(a.left - b.right, b.left - a.right);
              const dy = Math.max(a.top - b.bottom, b.top - a.bottom);
              resolve(Math.max(dx, dy));
            })
          )
        )
    );
    expect(gap, `${size.width}x${size.height}`).toBeGreaterThanOrEqual(0);
  }
}

test('la capture d’ExoMars TGO : la date de l’événement, le modèle posé, puis le contexte rendu', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await boot(page, ID);
  // 1. L'événement nommé par la visite : la scène est à son instant (la légende le date, la date reste après la visite).
  await waitCaption(page, '19 October 2016, 15:16:29 UTC');
  await expect(caption(page)).toContainText('13:05 to 15:24 GMT');
  // 2. L'approche : l'engin est la cible, le bandeau de présence dit que le modèle est posé.
  await next(page).click();
  await expect(chip(page)).toHaveAttribute('data-state', 'shown', {
    timeout: STEP_TIMEOUT,
  });
  await waitCaption(page, 'presentation scale');
  await expect(caption(page)).toContainText('illustrative orientation');
  await expect(caption(page)).toContainText('Schiaparelli');
  await expectNoOverlap(page);
  // 3. La fin : la légende finale, puis la carte se retire.
  await next(page).click();
  await waitCaption(page, 'What this tour measured');
  await next(page).click();
  await expect(page.locator('.stour-card')).toBeHidden({
    timeout: STEP_TIMEOUT,
  });
  await expectContextRestored(page);
  // Le modèle a quitté la scène avec la visite (la sélection est revenue à la vue générale).
  await expect(chip(page)).toBeHidden({ timeout: 30_000 });
  // La date atteinte reste celle de la simulation (contrat de `tourDateContract.spec.ts`).
  await expect(page.locator('#date-input')).toHaveValue('2016-10-19', {
    timeout: STEP_TIMEOUT,
  });
});

test('Échap pendant l’approche : ni modèle ni caméra ne reviennent après la fermeture', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await boot(page, ID);
  await waitCaption(page, '15:16:29 UTC');
  await next(page).click();
  // L'approche est lancée (le bandeau passe par `pending`, `loading` ou `shown`) : on ferme AUSSITÔT.
  await page.keyboard.press('Escape');
  await expect(page.locator('.stour-card')).toBeHidden({ timeout: 30_000 });
  await expectContextRestored(page);
  // Une absence se prouve sur une durée bornée : le chargement qui se termine tard ne doit rien poser.
  await page.waitForTimeout(4_000);
  await expect(chip(page)).toBeHidden();
  await expect(page.locator('#body-info')).toBeHidden();
  expect(await page.locator('html[data-tour]').count()).toBe(0);
});

test('relevés de mission illisibles : la visite s’arrête sur l’étape, le dit, et sa fermeture rend le contexte', async ({
  page,
}) => {
  test.setTimeout(240_000);
  // Le morceau de l'index des événements est refusé : c'est la panne que la visite doit DIRE, pas deviner.
  await page.route('**/*mission-events*', (route) => route.abort());
  await boot(page, ID);
  await expect(caption(page)).toContainText(
    'The mission data could not be loaded',
    { timeout: STEP_TIMEOUT }
  );
  // La carte reste ouverte et n'avance pas : elle n'a rien montré, elle ne raconte rien.
  await expect(next(page)).toBeDisabled();
  await expect(caption(page)).not.toContainText('15:16:29');
  await expect(chip(page)).toBeHidden();
  // Le visiteur la ferme : le mode de départ est rendu.
  await page.keyboard.press('Escape');
  await expect(page.locator('.stour-card')).toBeHidden({ timeout: 30_000 });
  await expectContextRestored(page);
});
