import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

const PANEL = '#science-lab';

/**
 * ACCESSIBILITÉ ET MISE EN PAGE, dans les quatre langues, à 390 px. axe sur chaque expérience, puis
 * un débordement mesuré ÉLÉMENT PAR ÉLÉMENT (`.sr-only` exclu, il dépasse toujours) : le panneau défile,
 * donc une mesure globale ne verrait pas un nom rogné.
 */
for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const) {
  test(`axe et débordement à 390 px en ${locale}, sur chaque expérience`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await blockExternalNetwork(page);
    await page.addInitScript((lang) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', lang);
    }, locale);
    await page.goto('/earth/');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
    await page.locator('#lab-trigger').click();
    const panel = page.locator(PANEL);
    await expect(panel.locator('.lab-card').first()).toBeVisible({
      timeout: 30_000,
    });
    const tabs = panel.getByRole('tab');
    const count = await tabs.count();
    expect(count).toBeGreaterThan(8);
    for (let index = 0; index < count; index++) {
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
      await expect(
        panel.locator('#lab-experiment').locator('> *').first()
      ).toBeVisible({ timeout: 30_000 });
      // Un calcul en cours (la meilleure date d'un voyage) : ce qu'on mesure est la page finie.
      await expect(panel.locator('[aria-busy="true"]')).toHaveCount(0, {
        timeout: 60_000,
      });
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page })
        .include(PANEL)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations,
        `${locale} / expérience ${index}: ${JSON.stringify(results.violations, null, 2)}`
      ).toEqual([]);
      const overflow = await page.evaluate(() => {
        const root = document.querySelector('#science-lab') as HTMLElement;
        const out: string[] = [];
        for (const node of root.querySelectorAll<HTMLElement>('*')) {
          if (node.closest('.sr-only') || node instanceof SVGElement) continue;
          const over = node.scrollWidth - node.clientWidth;
          if (over > 1 && getComputedStyle(node).overflowX !== 'auto')
            out.push(`${node.className} +${over}px`);
        }
        return out;
      });
      expect(overflow, `${locale} / expérience ${index}`).toEqual([]);
    }
  });
}
