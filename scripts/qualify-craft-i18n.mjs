/* global console, process, document, localStorage*/
/**
 * LE BANDEAU ET LES PHRASES DE LA PRÉSENCE, DANS LES QUATRE LANGUES, À DEUX LARGEURS (GAL-SPACECRAFT-EXPLORATION-001).
 *
 * Pour chaque langue (en, fr, es, pt-BR) et chaque largeur (1280 et 390 px) : approche Juno, relève les textes du
 * bouton et du bandeau, la boîte du bandeau, tout débordement (élément par élément, le document entier), puis en
 * Éducatif la phrase qui remplace le bouton. Les captures sont lues par l'humain ; les chiffres échouent seuls.
 *
 *   node scripts/qualify-craft-i18n.mjs --origin http://localhost:5281 --shots reports/craft-journey/i18n --json reports/craft-journey/i18n.json
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ORIGIN = flag('--origin', 'http://localhost:5281').replace(/\/$/, '');
const SHOTS = flag('--shots', null);
const JSON_OUT = flag('--json', null);
const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const rows = [];
for (const lang of ['en', 'fr', 'es', 'pt-BR']) {
  for (const width of [1280, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 800 },
    });
    await context.addInitScript((l) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', l);
    }, lang);
    const page = await context.newPage();
    const row = { lang, width };
    await page.goto(
      `${ORIGIN}/?debug-perf&mode=explo&body=juno&date=2024-07-01T12:00:00Z`,
      { timeout: 180_000 }
    );
    await page
      .locator('#loader')
      .waitFor({ state: 'hidden', timeout: 180_000 });
    await page.waitForTimeout(3500);
    const button = page.locator('#craft-approach');
    await button.waitFor({ state: 'visible', timeout: 60_000 });
    row.button = (await button.textContent())?.trim();
    await button.click();
    await page.waitForFunction(
      () =>
        document.getElementById('craft-presence-chip')?.dataset.state ===
        'shown',
      null,
      { timeout: 90_000 }
    );
    await page.waitForTimeout(2000);
    const chip = page.locator('#craft-presence-chip');
    row.chipText = (
      await page.locator('#craft-presence-text').textContent()
    )?.trim();
    row.controls = await page.evaluate(() =>
      [...document.querySelectorAll('#craft-presence-chip button')].map((b) =>
        b.textContent.trim()
      )
    );
    const box = await chip.boundingBox();
    row.chipBox = box && {
      x: Math.round(box.x),
      y: Math.round(box.y),
      w: Math.round(box.width),
      h: Math.round(box.height),
    };
    row.chipInsideViewport =
      !!box && box.x >= 0 && box.x + box.width <= width + 0.5;
    row.childOverflow = await page.evaluate(() => {
      const el = document.getElementById('craft-presence-chip');
      const right = el.getBoundingClientRect().right + 0.5;
      return [...el.children].filter(
        (c) => c.getBoundingClientRect().right > right
      ).length;
    });
    row.documentOverflowPx = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    row.hasEmDash = /—/.test(
      `${row.button}${row.chipText}${row.controls.join('')}`
    );
    if (SHOTS) {
      mkdirSync(resolve(SHOTS), { recursive: true });
      await page.screenshot({ path: resolve(SHOTS, `${lang}-${width}.png`) });
    }
    await context.close();
    // Éducatif : le bouton laisse sa place à la phrase qui dit pourquoi.
    const educ = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 800 },
    });
    await educ.addInitScript((l) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', l);
    }, lang);
    const p2 = await educ.newPage();
    await p2.goto(`${ORIGIN}/?mode=educ&body=juno&date=2024-07-01T12:00:00Z`, {
      timeout: 180_000,
    });
    await p2.locator('#loader').waitFor({ state: 'hidden', timeout: 180_000 });
    await p2.waitForTimeout(3500);
    row.educNote = (await p2
      .locator('.bi-craft-note')
      .isVisible()
      .catch(() => false))
      ? (await p2.locator('.bi-craft-note').textContent())?.trim()
      : null;
    row.educButtonVisible = await p2
      .locator('#craft-approach')
      .isVisible()
      .catch(() => false);
    if (SHOTS)
      await p2.screenshot({
        path: resolve(SHOTS, `${lang}-${width}-educ.png`),
      });
    await educ.close();
    rows.push(row);
    console.error(
      `${lang} ${width}: chip="${row.chipText?.slice(0, 50)}" overflow=${row.childOverflow}/${row.documentOverflowPx} educ="${row.educNote?.slice(0, 40)}"`
    );
  }
}
await browser.close();
console.log(JSON.stringify(rows, null, 2));
if (JSON_OUT) {
  mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true });
  writeFileSync(resolve(JSON_OUT), JSON.stringify(rows, null, 2));
}
