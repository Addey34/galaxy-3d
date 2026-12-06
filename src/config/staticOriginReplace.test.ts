import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import publication from '../../scripts/static-origin-publication.json';
import bundle from '../../scripts/pending-publication/tethys-base-001/bundle.json';
import {
  classifyReplace,
  replaceEntryProblems,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/lib/replace-state.mjs';

/**
 * LE REMPLACEMENT DÉCLARÉ D'UN FICHIER EN LIGNE (GAL-SURFACE-DEPTH-001) : trois états seulement (à remplacer, déjà
 * publié, refus), l'arbre porte la nouvelle version, l'ancienne se relit au commit de sauvegarde, le périmètre est
 * celui du paquet de Téthys et rien d'autre.
 */
type Version = { bytes: number; sha256: string };
type Entry = { path: string; old: Version; new: Version; commit?: string };
const sha = (b: Buffer): string => createHash('sha256').update(b).digest('hex');
const H = (c: string): string => c.repeat(64);
const entry: Entry = {
  path: 'assets/textures/x/x_1k.jpg',
  old: { bytes: 10, sha256: H('a') },
  new: { bytes: 12, sha256: H('b') },
};
const localNew = { bytes: 12, sha256: H('b') };
const at = (v: Version) => ({ status: 200, size: v.bytes, sha: v.sha256 });

describe('décision de remplacement', () => {
  it('origine = ancienne version : à remplacer', () => {
    const r = classifyReplace(entry, localNew, at(entry.old));
    expect(r.state).toBe('pending');
    expect(r.problems).toEqual([]);
  });

  it('origine = nouvelle version : déjà publié (réexécution acceptée)', () => {
    const r = classifyReplace(entry, localNew, at(entry.new));
    expect(r.state).toBe('published');
    expect(r.problems).toEqual([]);
  });

  it('contenu distant inconnu : refus, même à taille égale (empreinte fausse)', () => {
    const r = classifyReplace(entry, localNew, {
      status: 200,
      size: entry.old.bytes,
      sha: H('c'),
    });
    expect(r.state).toBe('refused');
    expect(r.problems.join(' ')).toMatch(/INCONNU/);
  });

  it("absent en ligne, illisible ou en erreur : refus (ce n'est pas un remplacement)", () => {
    expect(
      classifyReplace(entry, localNew, { status: 404, size: NaN, sha: '' })
        .state
    ).toBe('refused');
    expect(classifyReplace(entry, localNew, null).state).toBe('refused');
  });

  it("l'arbre ne porte pas la nouvelle version, ou n'a pas le fichier : refus", () => {
    expect(
      classifyReplace(entry, { bytes: 10, sha256: H('a') }, at(entry.old)).state
    ).toBe('refused');
    expect(classifyReplace(entry, null, at(entry.old)).state).toBe('refused');
  });

  it('une entrée mal formée est refusée avant toute lecture', () => {
    const same: Entry = { ...entry, new: entry.old };
    expect(replaceEntryProblems(same).join(' ')).toMatch(/identiques/);
    expect(
      replaceEntryProblems({ ...entry, path: 'assets/models/a.glb' }).join(' ')
    ).toMatch(/assets\/textures/);
    expect(
      replaceEntryProblems({ ...entry, old: { bytes: 1, sha256: 'zz' } }).length
    ).toBeGreaterThan(0);
  });
});

describe('le bloc replace du dépôt', () => {
  const rep = (publication as unknown as { replace: Entry[] }).replace;
  const PUBLIC = resolve(process.cwd(), 'public');

  it("exactement les quatre textures de Téthys du paquet, rien d'autre", () => {
    expect(rep.map((f) => f.path).sort()).toEqual(
      bundle.files.map((f) => f.path).sort()
    );
    expect(rep).toHaveLength(4);
    for (const f of rep) {
      expect(f.path).toMatch(
        /^assets\/textures\/tethys\/tethys_surface_(1k|2k|4k|8k)\.jpg$/
      );
      const b = bundle.files.find((x) => x.path === f.path)!;
      expect(f.old).toEqual(b.current);
      expect(f.new).toEqual(b.candidate);
    }
    expect(rep.reduce((n, f) => n + f.new.bytes, 0)).toBe(8_456_031);
  });

  it("l'arbre porte la nouvelle version à l'octet près", () => {
    for (const f of rep) {
      const bytes = readFileSync(join(PUBLIC, f.path));
      expect(bytes.length, f.path).toBe(f.new.bytes);
      expect(sha(bytes), f.path).toBe(f.new.sha256);
    }
  });

  it("l'ancienne version se relit au commit de sauvegarde (retour arrière opérationnel)", () => {
    for (const f of rep) {
      const old = execFileSync(
        'git',
        ['show', `${f.commit}:public/${f.path}`],
        {
          maxBuffer: 64 * 1024 * 1024,
        }
      );
      expect(old.length, f.path).toBe(f.old.bytes);
      expect(sha(old), f.path).toBe(f.old.sha256);
    }
  });

  it("aucun chemin n'est à la fois remplacé, neuf ou gardé", () => {
    const others = new Set([
      ...publication.add.map((f) => f.path),
      ...publication.retain.map((f) => f.path),
    ]);
    for (const f of rep) expect(others.has(f.path), f.path).toBe(false);
  });
});
