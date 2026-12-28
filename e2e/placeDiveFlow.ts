import { expect, type Page } from '@playwright/test';
import { approachUntilNamed } from './approachNames';
import { waitForCalmMainThread } from './mainThread';
import { MOON_SCENE_DATE } from './moonScene';

/** Le parcours commun de la plongée : approcher la Lune, viser un nom écrit, le toucher. */
export async function diveByTapping(
  page: Page,
  tap: (x: number, y: number) => Promise<void>
): Promise<string> {
  await page.goto(`/?body=moon&date=${MOON_SCENE_DATE}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 30_000 });
  await waitForCalmMainThread(page);
  await approachUntilNamed(page);

  const overlay = page.locator('#gazetteer-overlay');
  const canvas = page.locator('canvas').first();
  await expect
    .poll(async () => (await overlay.getAttribute('data-places')) ?? '')
    .not.toBe('');
  const first = ((await overlay.getAttribute('data-places')) ?? '').split(
    '|'
  )[0]!;
  const match = /^(.*)@(-?\d+),(-?\d+)$/.exec(first);
  if (!match) throw new Error(`nom illisible : ${first}`);
  const [, name, x, y] = match;

  await tap(Number(x), Number(y));
  await expect(canvas).toHaveAttribute('data-place-dive', /\|/, {
    timeout: 30_000,
  });
  const dive = (await canvas.getAttribute('data-place-dive')) ?? '';
  expect(dive.startsWith(`${name}|`)).toBe(true);
  // Les noms sont sur un canevas : la plongée doit être dite à un lecteur d'écran.
  await expect(page.locator('[role="status"].sr-only').first()).toContainText(
    `Diving to ${name}`
  );
  return name!;
}
