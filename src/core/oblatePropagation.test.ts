import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { propagateOblate, type Oblateness } from './oblatePropagation';
import { gravitationalParameter, propagateTwoBody } from './twoBodyPropagation';

const KM = 1 / 1.495_978_707e8;
const DAY = 86_400;
/** Jupiter, ordres de grandeur seulement : ces tests portent sur la PHYSIQUE, pas sur la donnée. */
const MU = gravitationalParameter(1.898e27);
const R = 71_492 * KM;
const POLE = { x: 0, y: 0, z: 1 };

describe('propagateOblate', () => {
  it('rend la conique quand J2 est nul', () => {
    const ob: Oblateness = { j2: 0, radiusAU: R, pole: POLE };
    const position = new THREE.Vector3(400_000 * KM, 0, 50_000 * KM);
    const velocity = new THREE.Vector3(0, 20 * KM * DAY, 3 * KM * DAY);
    for (const dt of [0.1, -0.7, 3]) {
      const oblate = propagateOblate(position, velocity, dt, MU, ob)!;
      const conic = propagateTwoBody(position, velocity, dt, MU)!;
      expect(oblate.distanceTo(conic) / KM).toBeLessThan(0.5);
    }
  });

  it('revient à son point de départ après un aller-retour au ras de la planète', () => {
    const ob: Oblateness = { j2: 0.0147, radiusAU: R, pole: POLE };
    // Un périapse à 1,05 rayon, comme les périjoves de Juno.
    const position = new THREE.Vector3(1.05 * R, 0, 0.02 * R);
    const velocity = new THREE.Vector3(0, 58 * KM * DAY, 10 * KM * DAY);
    const step = 1e-6;
    const there = propagateOblate(position, velocity, 0.25, MU, ob)!;
    const v = propagateOblate(position, velocity, 0.25 + step, MU, ob)!
      .sub(propagateOblate(position, velocity, 0.25 - step, MU, ob)!)
      .divideScalar(2 * step);
    const back = propagateOblate(there, v, -0.25, MU, ob)!;
    expect(back.distanceTo(position) / KM).toBeLessThan(0.1);
  });

  /**
   * Témoin INDÉPENDANT : la régression secondaire des nœuds d'une orbite circulaire inclinée,
   * dΩ/dt = −(3/2) n J2 (R/a)² cos i, la loi analytique du premier ordre. Une accélération J2
   * de signe ou de facteur faux la manque d'un facteur entier.
   */
  it('fait régresser les nœuds au rythme de la loi analytique', () => {
    const j2 = 0.0147;
    const ob: Oblateness = { j2, radiusAU: R, pole: POLE };
    const a = 3 * R;
    const inc = (40 * Math.PI) / 180;
    const vCirc = Math.sqrt(MU / a);
    const position = new THREE.Vector3(a, 0, 0);
    const velocity = new THREE.Vector3(
      0,
      vCirc * Math.cos(inc),
      vCirc * Math.sin(inc)
    );
    const n = Math.sqrt(MU / (a * a * a));
    const period = (2 * Math.PI) / n;
    const span = 20 * period;
    // Moment cinétique en fin d'arc, par différence centrée.
    const step = period * 1e-5;
    const p = propagateOblate(position, velocity, span, MU, ob)!;
    const v = propagateOblate(position, velocity, span + step, MU, ob)!
      .sub(propagateOblate(position, velocity, span - step, MU, ob)!)
      .divideScalar(2 * step);
    const h = new THREE.Vector3().crossVectors(p, v);
    const node = Math.atan2(h.x, -h.y); // longitude du nœud ascendant
    const expected = -1.5 * n * j2 * (R / a) ** 2 * Math.cos(inc) * span;
    expect(node / expected).toBeGreaterThan(0.95);
    expect(node / expected).toBeLessThan(1.05);
  });

  /**
   * Témoin INDÉPENDANT du J4 comme du J2 : la force est le gradient du potentiel U = μ/r (1 − Σ Jₙ (R/r)ⁿ Pₙ(sin φ)), dérivé ici
   * numériquement. Un coefficient de Legendre faux dans l'accélération écrite à la main ne peut pas s'y accorder.
   */
  it('accélère comme le gradient du potentiel, J4 compris', () => {
    const tilted = new THREE.Vector3(0.3, -0.5, 0.8).normalize();
    const ob: Oblateness = { j2: 0.0163, j4: -0.05, radiusAU: R, pole: tilted };
    const potential = (p: THREE.Vector3): number => {
      const r = p.length();
      const s = p.dot(tilted) / r;
      const p2 = (3 * s * s - 1) / 2;
      const p4 = (35 * s ** 4 - 30 * s * s + 3) / 8;
      const q = (R / r) ** 2;
      return (MU / r) * (1 - ob.j2 * q * p2 - ob.j4! * q * q * p4);
    };
    for (const [x, y, z] of [
      [1.4, 0.3, 0.9],
      [-0.8, 1.7, -0.4],
      [0.2, -0.6, 2.1],
    ]) {
      const at = new THREE.Vector3(x, y, z).multiplyScalar(R);
      const d = 1e-4 * R;
      const gradient = new THREE.Vector3(
        ...(['x', 'y', 'z'] as const).map((axis) => {
          const up = at.clone();
          const down = at.clone();
          up[axis] += d;
          down[axis] -= d;
          return (potential(up) - potential(down)) / (2 * d);
        })
      );
      // Parti du repos, le corps parcourt a·t²/2.
      const t = 1e-3 * Math.sqrt(at.length() ** 3 / MU);
      const acceleration = propagateOblate(at, new THREE.Vector3(), t, MU, ob)!
        .sub(at)
        .multiplyScalar(2 / (t * t));
      expect(
        acceleration.distanceTo(gradient) / gradient.length()
      ).toBeLessThan(1e-5);
    }
  });

  it('rend la même position au bit près avec les pas gardés, dans n’importe quel ordre', () => {
    const ob: Oblateness = { j2: 0.0147, j4: -6e-4, radiusAU: R, pole: POLE };
    const position = new THREE.Vector3(2.5 * R, 0, 0.1 * R);
    const velocity = new THREE.Vector3(0, 26 * KM * DAY, 2 * KM * DAY);
    const track: number[] = [];
    for (const dt of [0.4, 1.9, 0.05, 1.1, 3.7, 3.6999, 0]) {
      const kept = propagateOblate(
        position,
        velocity,
        -dt,
        MU,
        ob,
        new THREE.Vector3(),
        track
      )!;
      const fresh = propagateOblate(position, velocity, -dt, MU, ob)!;
      expect(kept.toArray(), `${dt} jours`).toEqual(fresh.toArray());
    }
    expect(track.length).toBeGreaterThan(7 * 100);
  });

  it('refuse un μ nul plutôt que d’inventer une position', () => {
    const ob: Oblateness = { j2: 0.0147, radiusAU: R, pole: POLE };
    expect(
      propagateOblate(
        new THREE.Vector3(R * 2, 0, 0),
        new THREE.Vector3(),
        1,
        0,
        ob
      )
    ).toBeNull();
  });
});
