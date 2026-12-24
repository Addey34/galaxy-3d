import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHEET_BELOW, SHORT_SCREEN } from './stellarScreen';

/** Les conditions des règles `@media` d'une feuille, sur une ligne chacune (Prettier les coupe). */
function mediaQueries(file: string): string[] {
  const css = readFileSync(new URL(file, import.meta.url), 'utf8');
  return [...css.matchAll(/@media\s+([^{]+)\{/g)].map((m) =>
    m[1]!.replace(/\s+/g, ' ').trim()
  );
}

describe('le volet des vues stellaires', () => {
  it('le style et le code le placent sur les mêmes écrans', () => {
    const neighbourhood = mediaQueries('./stellarView.css');
    expect(neighbourhood).toContain(SHEET_BELOW);
    expect(neighbourhood).toContain(SHORT_SCREEN);
    expect(mediaQueries('./systemExplorer.css')).toContain(SHEET_BELOW);
  });

  it('aucune des deux feuilles ne garde l’ancienne condition, sur la seule largeur', () => {
    for (const file of ['./stellarView.css', './systemExplorer.css'])
      expect(mediaQueries(file)).not.toContain('(max-width: 640px)');
  });
});
