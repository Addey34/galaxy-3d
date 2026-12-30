import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';

const DISTANCES = JSON.parse(
  readFileSync('src/registry/deep-space/distances.json', 'utf8')
) as { objects: unknown[] };

/**
 * L'ESPACE PROFOND (GAL-UNIVERSE-EXPANSION-001) : une vue à part qui place dans l'espace les objets du
 * ciel profond dont une distance est PUBLIÉE, rendue par le même renderer et la même boucle que la scène
 * solaire. Ce qu'on prouve : le chargement différé (rien au démarrage), l'entrée par les Réglages, par une
 * adresse et par la fiche du ciel profond, la fiche honnête (nature, méthode, référence), le parcours
 * guidé jusqu'au bout sans emplacement vide, le retour (date préservée, adresse nettoyée), le cadrage
 * du champ de vue d'un objet (`fovToFrameDeg`) et son rétablissement, et la mise en page à 390 px.
 */

async function boot(
  page: Page,
  path = '/?mode=explo&body=neptune&date=2026-09-15T11:00:00Z',
  locale = 'en'
): Promise<void> {
  await blockExternalNetwork(page);
  await page.addInitScript((l) => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', l);
  }, locale);
  await page.goto(path);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#deepsky-toggle')).toBeEnabled({
    timeout: 40_000,
  });
}

async function openFromSettings(page: Page): Promise<void> {
  await page.locator('#settings-trigger').dispatchEvent('click');
  await expect(page.locator('#orbit-options')).toBeVisible();
  await openSettingsTab(page, 'scene');
  await page.locator('#deep-space-open').click();
  await expect(page.locator('#deep-space-view')).toBeVisible({
    timeout: 30_000,
  });
}

async function sceneClock(page: Page): Promise<number> {
  const day = await page.locator('#date-input').inputValue();
  const clock = await page.locator('#time-input').inputValue();
  return new Date(`${day}T${clock}Z`).getTime();
}

for (const [label, viewport, hasTouch] of [
  ['desktop', { width: 1280, height: 720 }, false],
  ['phone', { width: 390, height: 844 }, true],
] as const) {
  test.describe(label, () => {
    test.use({ viewport, hasTouch });

    test('nothing is loaded at start; the view opens from the settings with the scale, nine objects and honest symbols', async ({
      page,
    }) => {
      const requests: string[] = [];
      page.on('request', (r) => {
        if (/deepSpaceView/.test(r.url())) requests.push(r.url());
      });
      await boot(page);
      await page.waitForTimeout(1000);
      expect(requests).toEqual([]);
      await expect(page.locator('#deep-space-view')).toHaveCount(0);

      const before = await sceneClock(page);
      await openFromSettings(page);
      const view = page.locator('#deep-space-view');
      await expect(view.locator('#deep-space-title')).toHaveText(
        'Deep space: from the sky to distances'
      );
      await expect(view.locator('#deep-space-list button')).toHaveCount(
        DISTANCES.objects.length
      );
      await expect(view.locator('#deep-space-field')).toContainText(
        'Field width'
      );
      await expect(view).toContainText('constant screen size');
      await expect(view).toContainText('neither the shape nor the true size');
      await expect(page.locator('#deep-space-view')).toHaveAttribute(
        'data-level',
        'galaxy'
      );
      expect(new URL(page.url()).searchParams.get('view')).toBe('deepspace');

      // Retour : la vue disparaît, l'adresse est nettoyée, la date n'a pas bougé.
      await view.locator('#deep-space-back').click();
      await expect(view).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get('view')).toBeNull();
      expect(Math.abs((await sceneClock(page)) - before)).toBeLessThan(120_000);
    });

    test('choosing a globular cluster writes its published distance, nature, method and reference; the address follows', async ({
      page,
    }) => {
      await boot(page);
      await openFromSettings(page);
      const view = page.locator('#deep-space-view');
      await view
        .locator('#deep-space-list button[data-slug="ngc-5139"]')
        .click();
      const card = view.locator('#deep-space-card');
      await expect(card).toContainText('NGC 5139');
      await expect(card).toContainText('kpc');
      await expect(card).toContainText('Combination of several methods');
      await expect(card).toContainText('Baumgardt');
      await expect(card).toContainText('No catalogue is redistributed');
      await expect(card).toContainText('not the true size');
      await expect(card.locator('a[href^="https://doi.org/"]')).toHaveCount(1);
      const params = new URL(page.url()).searchParams;
      expect(params.get('obj')).toBe('ngc-5139');
      expect(params.get('level')).toBe('galaxy');
    });

    test('an address opens the view on the requested object and scale; Escape returns', async ({
      page,
    }) => {
      await boot(
        page,
        '/?mode=explo&body=neptune&date=2026-09-15T11:00:00Z&view=deepspace&obj=ngc-1976&level=near'
      );
      await expect(page.locator('#deep-space-view')).toBeVisible({
        timeout: 40_000,
      });
      await expect(page.locator('#deep-space-view')).toHaveAttribute(
        'data-level',
        'near'
      );
      await expect(page.locator('#deep-space-card')).toContainText('NGC 1976');
      await page.keyboard.press('Escape');
      await expect(page.locator('#deep-space-view')).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get('view')).toBeNull();
    });

    test('an unknown object opens the view without a selection instead of a broken page', async ({
      page,
    }) => {
      await boot(
        page,
        '/?mode=explo&body=neptune&date=2026-09-15T11:00:00Z&view=deepspace&obj=ngc-99999'
      );
      await expect(page.locator('#deep-space-view')).toBeVisible({
        timeout: 40_000,
      });
      await expect(page.locator('#deep-space-card')).toContainText(
        'Choose an object'
      );
    });

    test('the guided tour runs its six steps with every number filled, then leaves and resumes', async ({
      page,
    }) => {
      await boot(page);
      await openFromSettings(page);
      const view = page.locator('#deep-space-view');
      await view.locator('#deep-space-visit-start').click();
      const box = view.locator('#deep-space-visit');
      await expect(box).toBeVisible();
      for (let n = 1; n <= 6; n++) {
        await expect(box).toContainText(`Step ${n} of 6`);
        const text = (await box.innerText()) ?? '';
        expect(text).not.toMatch(/[{}]/);
        expect(text).not.toContain('NaN');
        if (n < 6) await box.getByRole('button', { name: 'Next' }).click();
      }
      await expect(box).toContainText('Four kinds of information');
      await box.getByRole('button', { name: 'Leave the tour' }).click();
      await expect(box).toContainText('The tour is paused');
      await box.getByRole('button', { name: 'Resume the tour' }).click();
      await expect(box).toContainText('Step 6 of 6');
    });

    test('the sky card links to space and frames the object in the field of view, then restores it', async ({
      page,
    }) => {
      await boot(page);
      await page.locator('#settings-trigger').dispatchEvent('click');
      await openSettingsTab(page, 'scene');
      await page.locator('#deepsky-toggle').check();
      const search = page.locator('#deepsky-search');
      await expect(search).toBeVisible({ timeout: 20_000 });
      await search.fill('M 31');
      await search.press('Enter');
      const card = page.locator('#deepsky-card');
      await expect(card).toBeVisible();
      // La distance de M 31 vient du registre cité, et la fiche le dit.
      await expect(card).toContainText('Standard candle');
      await expect(card).toContainText('Cepheid');

      const fovBefore = await page.evaluate(
        () =>
          (
            document.querySelector(
              '#optical-zoom-range'
            ) as HTMLInputElement | null
          )?.value ?? null
      );
      await card.locator('#deepsky-frame').click();
      await expect(card.locator('#deepsky-frame')).toContainText(
        'Restore the field of view'
      );
      await card.locator('#deepsky-frame').click();
      await expect(card.locator('#deepsky-frame')).toContainText(
        'Frame in the field of view'
      );
      const fovAfter = await page.evaluate(
        () =>
          (
            document.querySelector(
              '#optical-zoom-range'
            ) as HTMLInputElement | null
          )?.value ?? null
      );
      expect(fovAfter).toBe(fovBefore);

      await card.locator('#deepsky-open-space').click();
      await expect(page.locator('#deep-space-view')).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.locator('#deep-space-card')).toContainText('M 31');
      await expect(page.locator('#deep-space-view')).toHaveAttribute(
        'data-level',
        'group'
      );

      // « Voir dans le ciel » : la vue se ferme et la fiche du même objet revient.
      await page.locator('#deep-space-to-sky').click();
      await expect(page.locator('#deep-space-view')).toHaveCount(0);
      await expect(page.locator('#deepsky-card')).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.locator('#deepsky-card-name')).toHaveText(
        'Andromeda Galaxy'
      );
    });

    test('axe finds nothing and nothing overflows at this width, in French too', async ({
      page,
    }) => {
      await boot(
        page,
        '/?mode=explo&body=neptune&date=2026-09-15T11:00:00Z',
        'fr'
      );
      await openFromSettings(page);
      const view = page.locator('#deep-space-view');
      await view
        .locator('#deep-space-list button[data-slug="ngc-224"]')
        .click();
      await expect(view.locator('#deep-space-card')).toContainText(
        'Chandelle étalon'
      );
      const results = await new AxeBuilder({ page })
        .include('#deep-space-view')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length}`)
      ).toEqual([]);
      const overflow = await view.evaluate((root) => {
        const out: string[] = [];
        for (const node of root.querySelectorAll<HTMLElement>('*')) {
          if (node.closest('.sr-only')) continue;
          if (
            node.scrollWidth - node.clientWidth > 1 &&
            getComputedStyle(node).overflowX === 'visible'
          )
            out.push(
              `${node.className}: ${node.scrollWidth - node.clientWidth}`
            );
        }
        return out;
      });
      expect(overflow).toEqual([]);
    });
  });
}
