import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * LE GESTE DE PUBLICATION (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : `craft-lean.mjs --publish` range les variantes en attente dans
 * `public/`, lève `published` au registre et retire le dossier d'attente. Joué sur une COPIE de l'arbre (le dépôt n'est jamais
 * touché) ; un fichier altéré le refuse AVANT de rien déplacer.
 */
const REPO = process.cwd();
const PENDING = 'scripts/pending-publication/craft-lean-002';
const roots: string[] = [];
const pendingFiles = (): string[] =>
  readdirSync(join(REPO, PENDING)).filter((f) => f.endsWith('.glb'));

function tree(): string {
  const root = mkdtempSync(join(tmpdir(), 'craft-lean-'));
  roots.push(root);
  mkdirSync(join(root, 'src/registry/craft'), { recursive: true });
  cpSync(
    join(REPO, 'src/registry/craft/files.json'),
    join(root, 'src/registry/craft/files.json')
  );
  mkdirSync(join(root, 'public/assets/models/craft'), { recursive: true });
  cpSync(join(REPO, PENDING), join(root, PENDING), { recursive: true });
  // Les variantes déjà en ligne sont rangées dans `public/` : le geste les relit sans les déplacer.
  for (const f of readdirSync(join(REPO, 'public/assets/models/craft')))
    if (f.endsWith('-lean.glb'))
      cpSync(
        join(REPO, 'public/assets/models/craft', f),
        join(root, 'public/assets/models/craft', f)
      );
  return root;
}
const run = (root: string) =>
  spawnSync(
    process.execPath,
    [resolve(REPO, 'scripts/craft-lean.mjs'), '--publish'],
    { env: { ...process.env, CRAFT_LEAN_ROOT: root }, encoding: 'utf8' }
  );

afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

describe('craft-lean.mjs --publish', () => {
  it('Range les fichiers en attente dans public/, lève published, retire le dossier d’attente', () => {
    // Le test n'a d'objet que tant que la publication n'a pas eu lieu.
    if (!existsSync(join(REPO, PENDING))) return;
    const root = tree();
    const result = run(root);
    expect(result.status, result.stderr).toBe(0);
    const registry = JSON.parse(
      readFileSync(join(root, 'src/registry/craft/files.json'), 'utf8')
    ) as {
      files: Record<string, { lean?: { file: string; published: boolean } }>;
    };
    const waiting = pendingFiles();
    expect(waiting.length).toBeGreaterThan(0);
    const leans = Object.values(registry.files).filter(
      (f) => f.lean && waiting.includes(`${f.lean.file}.glb`)
    );
    expect(leans).toHaveLength(waiting.length);
    for (const f of leans) {
      expect(f.lean!.published).toBe(true);
      expect(
        existsSync(join(root, `public/assets/models/craft/${f.lean!.file}.glb`))
      ).toBe(true);
    }
    expect(existsSync(join(root, PENDING))).toBe(false);
  });

  it('Un fichier altéré : refus, rien n’est déplacé, rien n’est levé', () => {
    if (!existsSync(join(REPO, PENDING))) return;
    const root = tree();
    const waiting = pendingFiles();
    const target = join(root, PENDING, waiting.at(-1)!);
    const bytes = readFileSync(target);
    bytes[bytes.length - 50] = (bytes[bytes.length - 50]! + 1) & 0xff;
    writeFileSync(target, bytes);
    const result = run(root);
    expect(result.status).toBe(1);
    expect(existsSync(join(root, PENDING, waiting[0]!))).toBe(true);
    expect(
      readFileSync(join(root, 'src/registry/craft/files.json'), 'utf8')
    ).toBe(readFileSync(join(REPO, 'src/registry/craft/files.json'), 'utf8'));
  });
});
