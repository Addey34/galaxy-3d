import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * AUCUNE TABLE FIGÉE DU CATALOGUE. Un monde tardif entre dans `CELESTIAL_CONFIG` et `NAVIGABLE_BODIES` après le chargement des modules :
 * une table tirée d'eux au niveau d'un module ne le verrait jamais, et sa fiche resterait muette sans erreur. Le code exécuté au
 * chargement ne parcourt donc pas le catalogue ; une table passe par `perCatalogue` (`config/worldsOnDemand.ts`), qui la refait.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = new Set(['CELESTIAL_CONFIG', 'NAVIGABLE_BODIES']);
/** Le corps d'une fonction ou d'une classe ne s'exécute pas au chargement. */
const deferred = (node: ts.Node): boolean =>
  ts.isFunctionLike(node) || ts.isClassLike(node) || ts.isTypeNode(node);

const mentionsLive = (node: ts.Node): boolean => {
  if (deferred(node)) return false;
  if (ts.isIdentifier(node) && LIVE.has(node.text)) return true;
  return ts.forEachChild(node, (child) => mentionsLive(child)) ?? false;
};

/** Les lectures du catalogue faites au chargement du module : appel, étalement, `new`, boucle. */
export function frozenReads(text: string): string[] {
  const file = ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (deferred(node) || ts.isImportDeclaration(node)) return;
    const reads =
      ts.isCallExpression(node) || ts.isNewExpression(node)
        ? [node.expression, ...(node.arguments ?? [])]
        : ts.isSpreadElement(node) ||
            ts.isSpreadAssignment(node) ||
            ts.isForOfStatement(node) ||
            ts.isForInStatement(node)
          ? [node.expression]
          : [];
    if (reads.some(mentionsLive)) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${line + 1} : ${node.getText().split('\n')[0]}`);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)
      ? [path]
      : [];
  });

describe('tables tirées du catalogue', () => {
  it('ne sont jamais figées au chargement d’un module', () => {
    const files = [
      ...['ui', 'components', 'core'].flatMap((dir) => sources(join(SRC, dir))),
      ...['SolarSystemApp.ts', 'MainSolarSystemApp.ts'].map((f) =>
        join(SRC, f)
      ),
    ];
    expect(files.length).toBeGreaterThan(200);
    const frozen = files.flatMap((path) =>
      frozenReads(readFileSync(path, 'utf8')).map(
        (read) => `${relative(SRC, path).replace(/\\/g, '/')}:${read}`
      )
    );
    expect(frozen).toEqual([]);
  });

  it.each([
    'const A = flattenBodies(CELESTIAL_CONFIG);',
    'const A = new Map(allBodies(CELESTIAL_CONFIG).map((b) => [b.name, b]));',
    'const A = [...NAVIGABLE_BODIES.keys()];',
    'const A = Object.keys(CELESTIAL_CONFIG.bodies);',
    'for (const [n] of NAVIGABLE_BODIES) add(n);',
    'export const A = { list: [...NAVIGABLE_BODIES] };',
  ])('reconnaît « %s »', (text) => {
    expect(frozenReads(text)).toHaveLength(1);
  });

  it.each([
    'const A = NAVIGABLE_BODIES;',
    'const A = perCatalogue(() => flattenBodies(CELESTIAL_CONFIG));',
    'function f() { return allBodies(CELESTIAL_CONFIG); }',
    'class B { c = [...NAVIGABLE_BODIES]; }',
  ])('laisse passer « %s »', (text) => {
    expect(frozenReads(text)).toEqual([]);
  });
});
