import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * GAL-SPACECRAFT-ASSET-EXCELLENCE-001 : le titre de l'inspection d'un engin est posé directement sur l'image du modèle.
 * Sans fond propre, un modèle clair vu de près (OSIRIS-REx, JWST, Hubble, Rosetta) le rendait illisible : contraste de
 * 1,01 à 2,2 mesuré dans un navigateur (`scripts/capture-craft-inspector.mjs`), 3 exigé par WCAG 1.4.3. La mesure réelle
 * est faite à la main par ce script ; ce test garde la CAUSE : la règle `.cv-title` déclare un fond, comme les notes.
 */
const css = readFileSync(new URL('./craftView.css', import.meta.url), 'utf8');

function rule(selector: string): string {
  const start = css.search(
    new RegExp(`(^|\\n)${selector.replace('.', '\\.')}\\s*\\{`)
  );
  expect(start, `règle ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

describe('titre de l’inspection d’un engin', () => {
  it('porte un fond propre, le même que les notes posées sur le modèle', () => {
    expect(rule('.cv-title')).toMatch(/background:\s*var\(--surface\)/);
    expect(rule('.cv-scale,\n.cv-status')).toMatch(
      /background:\s*var\(--surface\)/
    );
  });
});
