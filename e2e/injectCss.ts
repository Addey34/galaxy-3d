import type { Page } from '@playwright/test';

/**
 * Ajoute une feuille de style à la page SANS `<style>` ni attribut : par le CSSOM (feuille construite, adoptée
 * par le document). La CSP de production (`style-src 'self'`, sans `unsafe-inline`) refuse `page.addStyleTag`,
 * qui injecte un élément `<style>` ; elle ne refuse pas une feuille construite. Un test de mise en page qui
 * doit durcir la police (espacement des lettres, cf. `docs/TESTING.md`) l'emploie donc sous la politique
 * RÉELLE comme sur le serveur de développement, qui n'en pose aucune.
 *
 * Aucun `bypassCSP`, aucun assouplissement de la politique : c'est le test qui s'adapte à elle.
 */
export async function injectCss(page: Page, css: string): Promise<void> {
  await page.evaluate((text) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, css);
}
