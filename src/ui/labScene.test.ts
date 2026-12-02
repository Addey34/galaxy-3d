import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * LE LABORATOIRE NE COMMANDE PAS LA SCÈNE (GAL-SCIENCE-LAB-001).
 *
 * Il lit la date et les positions (`LabContext.om`, un `Pick` de lecture) et ne commande la scène que par
 * la sélection partagée. Ce test lit le code des fichiers `ui/lab*.ts`, sans leurs commentaires, et refuse
 * tout appel qui écrirait l'horloge (date, vitesse), les déplacements de caméra ou le mode. Le type de
 * `LabContext` l'interdit déjà à la compilation ; cette garde protège le jour où quelqu'un l'élargit.
 * Elle est falsifiée plus bas : une copie fautive du code doit la faire échouer.
 */
const UI = resolve(dirname(fileURLToPath(import.meta.url)));
const WRITES =
  /\b(addTimeOffset|addTimeOffsetHours|jumpToDate|setSimulationSpeed|resetTimeOffset|setTimeScale|setMode|flyTo|setTarget|requestOpen\('(?!lab'))/;

function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const files = readdirSync(UI).filter(
  (f) => /^lab.*\.ts$/.test(f) && !/\.test\.ts$/.test(f)
);

describe('le laboratoire ne commande pas la scène', () => {
  it('trouve bien les fichiers du laboratoire', () => {
    expect(files.length).toBeGreaterThanOrEqual(8);
  });

  for (const file of files)
    it(`${file} n'écrit ni l'horloge ni la caméra ni le mode`, () => {
      const source = code(readFileSync(join(UI, file), 'utf8'));
      expect(source.match(WRITES)).toBeNull();
    });

  it('attrape vraiment un appel qui écrit l’horloge', () => {
    expect(code('om.addTimeOffset(1);').match(WRITES)).not.toBeNull();
    expect(code('om.setSimulationSpeed(2);').match(WRITES)).not.toBeNull();
    expect(code('// om.addTimeOffset(1);').match(WRITES)).toBeNull();
    expect(
      code("coordinator.requestOpen('events');").match(WRITES)
    ).not.toBeNull();
    expect(code("coordinator.requestOpen('lab');").match(WRITES)).toBeNull();
  });
});
