import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EPHEMERIDES_DIR, horizonsManifest } from '@/core/horizonsTestFixture';
import { KM_PER_AU } from '@/core/ScaleService';
import {
  gravitationalParameter,
  propagateTwoBody,
} from '@/core/twoBodyPropagation';
import { bodyDynamics } from './gravity';

/**
 * LA MASSE QUI FAIT TOURNER DIMORPHOS (2026-12-27). Entre deux échantillons d'un jour, la scène propage la petite lune sur deux tours
 * complets : une masse fausse de 2 % la décale d'un demi-kilomètre, sur une orbite de rayon 1,2. La fiche de Didymos porte donc la
 * masse que l'orbite publiée de sa lune impose.
 */
describe('la masse qui fait tourner Dimorphos', () => {
  const entry = horizonsManifest.bodies.dimorphos as unknown as {
    file: string;
    sampleCount: number;
    startJdTdb: number;
    impulses: number[];
  };
  const bytes = readFileSync(EPHEMERIDES_DIR + entry.file);
  const samples = new Float64Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  );
  const state = (i: number): [THREE.Vector3, THREE.Vector3] => [
    new THREE.Vector3().fromArray(samples, i * 6),
    new THREE.Vector3().fromArray(samples, i * 6 + 3),
  ];
  const impact = Math.floor(entry.impulses[0]! - entry.startJdTdb);

  /** Écart moyen, en mètres, à mi-chemin entre deux échantillons propagés l'un vers l'autre. */
  const gapM = (mu: number, from: number, to: number): number => {
    let sum = 0;
    let count = 0;
    for (let i = from; i < to; i += 37) {
      const [p, v] = state(i);
      const [q, w] = state(i + 1);
      sum += propagateTwoBody(p, v, 0.5, mu)!.distanceTo(
        propagateTwoBody(q, w, -0.5, mu)!
      );
      count++;
    }
    return (sum / count) * KM_PER_AU * 1000;
  };

  const { mu } = bodyDynamics()['dimorphos']!;

  it('relie les échantillons à quelques mètres', () => {
    expect(gapM(mu, 10, impact - 5)).toBeLessThan(10);
    // Après l'impact l'orbite est ovale et tourne : l'écart est plus grand, et aucune masse ne le supprime.
    expect(gapM(mu, impact + 3, entry.sampleCount - 3)).toBeLessThan(200);
  });

  it('serait cent fois moins juste avec la masse que la table arrondit', () => {
    const rounded = gravitationalParameter(5.3e11);
    expect(gapM(rounded, 10, impact - 5)).toBeGreaterThan(400);
  });
});
