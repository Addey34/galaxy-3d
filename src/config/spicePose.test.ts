import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATLAS_CHART_TOP } from '@/core/modelUv';

/**
 * La recette de l'outil de pose SPICE (`scripts/spice-pose-targets.json`, lue par
 * `scripts/spice-pose/pose.py`) confrontée à ce que l'application LIVRE. L'outil lui-même tourne
 * hors de `pnpm verify` (réseau, noyaux, minutes de calcul) ; sa garde est
 * `node scripts/spice-pose.mjs guard eros-approach`. Ce qui se vérifie sans réseau est ici :
 * qu'une cible désigne un corps qui a une fiche, une période de rotation et un modèle livré, que
 * ses témoins en ont un aussi, et que l'outil sait lire chaque niveau que le générateur produit.
 */
const ROOT = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

interface PoseTarget {
  body: string;
  naifBody: string;
  spacecraft: string;
  camera: {
    instrument: string;
    lines: number;
    samples: number;
    lineAxis: string;
    sampleAxis: string;
    pixelScaleRad?: number;
  };
  imageSuffix?: string;
  kernelBase: string;
  kernels: string[];
  imageBase: string;
  images: string[];
  imageFormat: string;
  /** Des photos lues dans la planche d'un article (Pallas) : ni caméra ni noyau, `scripts/spice-pose/plate.py`. */
  plate?: {
    url: string;
    sha256: string;
    size: [number, number];
    left: number;
    top: number[];
    tilePx: number;
    scaleMas: number;
    photos: { at: string; row: number; column: number; group: string }[];
  };
  truthFrame?: string;
  /** La place d'une lune sur les photos (Dactyle, commande `moon`) : une caméra et une recette à part, vérifiées plus bas. */
  moon?: string;
  gmKm3S2?: number;
  guard?: { witnesses: string[]; maxErrorDeg: number; maxWitnessRatio: number };
  /** Un corps qui culbute (Hypérion) : une orientation par photo, dans `scripts/tumbler-poses.json`. */
  tumbling?: {
    seeds: string[];
    enterScore: number;
    witness: { A: string[]; B: string[] };
  };
}

const recipe = JSON.parse(read('scripts/spice-pose-targets.json')) as {
  targets: Record<string, PoseTarget>;
  spins: Record<
    string,
    {
      kernels: string[];
      frame: string;
      uniform: object;
      from: string;
      to: string;
      toleranceDeg: number;
      witnesses: string[];
    }
  >;
};
const targets = Object.entries(recipe.targets);
const withCamera = targets.filter(([, t]) => !t.plate && !t.moon);
const moons = targets.flatMap(([, t]) => (t.moon ? [t] : []));
const plates = targets.flatMap(([id, t]) =>
  t.plate ? [[id, t.plate] as const] : []
);
const AXES = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'];

/** La période de rotation (heures) d'une fiche, où qu'elle soit rangée ; `pose.py` la lit pareil. */
function rotationPeriod(value: unknown): number | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const rp = (value as Record<string, unknown>).rotationPeriod as
    { value?: unknown } | undefined;
  if (rp && typeof rp.value === 'number') return rp.value;
  for (const v of Object.values(value)) {
    const found = rotationPeriod(v);
    if (found !== undefined) return found;
  }
  return undefined;
}

const shippedModels = (body: string) => {
  const dir = join(ROOT, 'public/assets/models', body);
  return existsSync(dir)
    ? readdirSync(dir).filter((f) => /_shape_\w+\.glb$/.test(f))
    : [];
};

describe('outil de pose SPICE : la recette contre ce qui est livré', () => {
  it('déclare la garde Éros, avec un repère de vérité et deux témoins', () => {
    const eros = recipe.targets['eros-approach'];
    expect(eros?.truthFrame).toBe('EROS_FIXED');
    expect(eros?.guard?.witnesses.length).toBeGreaterThanOrEqual(2);
    expect(eros?.guard?.maxErrorDeg).toBeLessThanOrEqual(2);
    expect(eros?.guard?.maxWitnessRatio).toBeLessThan(1);
  });

  it.each(targets)(
    '%s : le corps a une fiche, une période et un modèle livré',
    (_, t) => {
      const fiche = JSON.parse(read(`src/registry/entities/${t.body}.json`));
      // Rotation synchrone (les lunes d'Uranus) : la période est celle de l'orbite, comme le lit
      // `rotation_rate` de `pose.py`.
      const synchronous =
        fiche.facts?.rotationPeriod?.detail === 'synchronousRotation'
          ? fiche.facts.orbitPeriodDays?.value * 24
          : undefined;
      // Une lune comme Nix écrit sa période dans `rotationSpeed`, en heures ou en jours.
      const turn = fiche.config?.rotationSpeed?.$rotationHours;
      const written = turn?.$days ? turn.$days * 24 : turn;
      if (t.tumbling) expect(fiche.facts.rotationPeriod.published).toBe(false);
      else
        expect(rotationPeriod(fiche) ?? synchronous ?? written).toBeGreaterThan(
          0
        );
      // Un corps SANS modèle déclaré est une sphère au rayon de sa fiche (`posekit.load_model`) ;
      // un modèle déclaré doit, lui, être livré.
      if (fiche.elements?.model ?? fiche.config?.model)
        expect(shippedModels(t.body).length).toBeGreaterThan(0);
      else {
        const radius = fiche.facts?.radiusKm?.value;
        expect(radius?.$diameterKm ?? radius).toBeGreaterThan(0);
      }
      for (const w of t.guard?.witnesses ?? []) {
        expect(w).not.toBe(t.body);
        expect(shippedModels(w).length, `témoin ${w}`).toBeGreaterThan(0);
      }
    }
  );

  it.each(plates)('%s : la planche, ses cases et ses dates', (_, p) => {
    expect(p.url).toMatch(/^https:\/\//);
    expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(p.scaleMas).toBeGreaterThan(0);
    for (const { at, row, column } of p.photos) {
      expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
      expect(p.left + (column + 1) * p.tilePx, at).toBeLessThanOrEqual(
        p.size[0]
      );
      expect(p.top[row]! + p.tilePx, at).toBeLessThanOrEqual(p.size[1]);
    }
    const places = p.photos.map(({ row, column }) => `${row}/${column}`);
    expect(new Set(places).size).toBe(places.length);
    expect(p.photos.map(({ at }) => at)).toEqual(
      p.photos.map(({ at }) => at).toSorted()
    );
    // Chaque lot se coupe en deux pour le témoin : il lui faut au moins deux photos de chaque côté.
    for (const group of new Set(p.photos.map((x) => x.group)))
      expect(
        p.photos.filter((x) => x.group === group).length,
        group
      ).toBeGreaterThanOrEqual(4);
  });

  it.each(withCamera)('%s : caméra, noyaux et images bien formés', (_, t) => {
    expect(AXES).toContain(t.camera.lineAxis);
    expect(AXES).toContain(t.camera.sampleAxis);
    expect(t.camera.lineAxis.slice(1)).not.toBe(t.camera.sampleAxis.slice(1));
    expect(Number.isInteger(Number(t.camera.instrument))).toBe(true);
    expect(t.kernelBase).toMatch(/^https:\/\//);
    expect(t.imageBase).toMatch(/^https:\/\//);
    expect(['fits', 'fits-header', 'pds3', 'pds3-detached']).toContain(
      t.imageFormat
    );
    // Deux noyaux de même nom s'écraseraient dans le cache, qui les range à plat.
    const names = t.kernels.map((k) => k.split('/').pop());
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(t.images).size).toBe(t.images.length);
  });

  it('la place mesurée d’une lune est celle que la recette demande', () => {
    const measured = JSON.parse(read('scripts/moon-sightings.json')) as Record<
      string,
      { gmKm3S2: number; elements: { epoch: string } }
    >;
    expect(Object.keys(measured)).toEqual(moons.map((t) => t.moon));
    for (const t of moons) {
      const names = t.kernels.map((k) => k.split('/').pop());
      expect(new Set(names).size).toBe(names.length);
      expect(measured[t.moon!]!.gmKm3S2).toBe(t.gmKm3S2);
      const fiche = JSON.parse(read(`src/registry/entities/${t.body}.json`));
      expect(fiche.elements.satellites).toContain(t.moon);
    }
  });

  it('la rotation mesurée livrée est celle que la recette demande', () => {
    const measured = JSON.parse(read('scripts/measured-spin.json')) as Record<
      string,
      {
        attitude: Record<string, string>;
        frame: string;
        uniform: object;
        from: string;
        to: string;
        toleranceDeg: number;
        knots: number[][];
        witnesses: { at: string }[];
      }
    >;
    expect(Object.keys(measured)).toEqual(Object.keys(recipe.spins));
    for (const [body, spin] of Object.entries(recipe.spins)) {
      const out = measured[body]!;
      expect(Object.keys(out.attitude)).toEqual(
        spin.kernels.filter((k) => k.endsWith('.BC'))
      );
      expect(out.frame).toBe(spin.frame);
      expect(out.uniform).toEqual(spin.uniform);
      expect([out.from, out.to]).toEqual([`${spin.from}Z`, `${spin.to}Z`]);
      expect(out.toleranceDeg).toBe(spin.toleranceDeg);
      expect(out.witnesses.map((w) => w.at)).toEqual(
        spin.witnesses.map((at) => `${at}Z`)
      );
      const days = out.knots.map((k) => k[0]!);
      expect(days).toEqual([...days].sort((a, b) => a - b));
    }
  });

  it("l'outil lit chaque niveau que le générateur de modèles produit", () => {
    const budgets = Object.keys(
      JSON.parse(read('scripts/shape-model-targets.json')).budgets
    );
    const order = read('scripts/spice-pose/posekit.py').match(
      /order = \[([^\]]+)\]/
    );
    expect(order).not.toBeNull();
    const read_ = order![1].match(/"(\w+)"/g)!.map((q) => q.slice(1, -1));
    for (const q of budgets) expect(read_).toContain(q);
  });

  it('les dépendances Python sont figées, et Python ne lit rien du dossier courant', () => {
    const lines = read('scripts/spice-pose/requirements.txt')
      .split(/\r?\n/)
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l).toMatch(/^[\w-]+==[\d.]+$/);
    expect(read('scripts/spice-pose.mjs')).toMatch(/\['-I'/);
  });

  it('une même caméra, au même produit d’image, a une seule échelle', () => {
    // 2026-10-07 : Miranda gardait 133 000 px/rad quand Ariel et Titania, même caméra et mêmes
    // images corrigées, en avaient MESURÉ 128 000 au limbe (`pose:spice limb`). Deux nombres pour
    // une caméra, c'est au moins un faux, et rien ne le voyait.
    const scales = new Map<string, Set<number>>();
    for (const [, t] of withCamera) {
      if (t.camera.pixelScaleRad === undefined) continue;
      const key = `${t.camera.instrument} ${t.camera.lines}x${t.camera.samples} ${t.imageFormat} ${t.imageSuffix ?? ''}`;
      if (!scales.has(key)) scales.set(key, new Set());
      scales.get(key)!.add(t.camera.pixelScaleRad);
    }
    for (const [key, set] of scales) expect([...set], key).toHaveLength(1);
    expect(
      withCamera.filter(([, t]) => t.camera.instrument === '-32101').length
    ).toBeGreaterThanOrEqual(3);
  });

  it('la bande de pastille de l’atlas est la même pour la cuisson et pour l’application', () => {
    // 2026-10-06 : la cuisson remplit la bande au-dessus de ATLAS_CHART_TOP à la moyenne, et la
    // sphère de repli d'un corps à atlas y lit sa couleur. Deux constantes, une seule valeur.
    const kit = readFileSync(
      join(ROOT, 'scripts/spice-pose/posekit.py'),
      'utf8'
    );
    expect(Number(/^ATLAS_CHART_TOP = ([\d.]+)/m.exec(kit)?.[1])).toBe(
      ATLAS_CHART_TOP
    );
  });
});
