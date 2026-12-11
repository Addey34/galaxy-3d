import { expect, type Page } from '@playwright/test';
import { unfoldBodyCard } from './bodyCard';
import { clickWhenInteractive } from './mainThread';
import { blockExternalNetwork } from './netBlock';

/** Les gestes communs aux scénarios du journal de mission (`missionJournal*.spec.ts`). */
export async function prepareJournalPage(page: Page): Promise<void> {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
}

export async function boot(
  page: Page,
  query: string,
  lang = 'en'
): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('ssv-locale', l), lang);
  await page.goto(`/?${query}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

export async function openJournal(page: Page): Promise<void> {
  await unfoldBodyCard(page);
  const button = page.locator('#journal-open');
  await expect(button).toBeVisible({ timeout: 60_000 });
  await clickWhenInteractive(page, button);
  await expect(page.locator('#mission-journal')).toBeVisible({
    timeout: 60_000,
  });
}

export const detail = (page: Page) => page.locator('#journal-detail');
export const rail = (page: Page) =>
  page.locator('#mission-journal .journal-rail');
