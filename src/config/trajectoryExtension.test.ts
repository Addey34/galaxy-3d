import { describe, expect, it } from 'vitest';
import {
  compareTrajectories,
  findJumps,
  lastNodeMs,
  replaceStop,
  stopText,
  unsettledSegments,
} from '../../scripts/extend-trajectories.mjs';

/** L'OUTIL QUI PROLONGE UNE TRAJECTOIRE (`pnpm ephemeris:extend`, 2026-12-31) : ses règles pures. */
describe('prolonger une trajectoire', () => {
  it('s’arrête au dernier nœud de la grille que la source couvre encore', () => {
    const start = Date.parse('2026-08-31T00:00:00Z');
    const served = Date.parse('2028-12-27T13:01:00Z');
    expect(stopText(lastNodeMs(start, 1, served))).toBe('2028-12-27');
    // Une grille qui part à midi garde midi ; une source qui finit sur le nœud même ne le couvre pas.
    const noon = Date.parse('1994-11-02T12:00:00Z');
    expect(
      stopText(lastNodeMs(noon, 1, Date.parse('2027-03-01T00:01:00Z')))
    ).toBe('2027-02-28 12:00');
    expect(
      stopText(lastNodeMs(start, 1, Date.parse('2027-01-18T00:01:00Z')))
    ).toBe('2027-01-17');
  });

  it('ne change que la borne de la sonde nommée, dans les deux formes de déclaration', () => {
    const json =
      '    "ace": { "target": "-92", "stopTime": "2027-03-02", "stepDays": 1 },\n    "dscovr": { "stopTime": "2027-01-11" }';
    expect(replaceStop(json, 'dscovr', '2027-01-17')).toBe(
      json.replace('2027-01-11', '2027-01-17')
    );
    const code =
      "  {\n    name: 'hera',\n    stopTime: '2027-01-12',\n  },\n  {\n    name: 'lucy',\n    stopTime: '2033-03-13',\n  },";
    expect(replaceStop(code, 'hera', '2027-02-01')).toBe(
      code.replace('2027-01-12', '2027-02-01')
    );
    expect(replaceStop(json, 'absente', '2027-01-17')).toBeNull();
    // Une déclaration sans borne ne doit pas prendre celle de la suivante.
    expect(() =>
      replaceStop(
        code.replace("    stopTime: '2027-01-12',\n", ''),
        'hera',
        'x'
      )
    ).toThrow(/introuvable/);
  });

  it('trouve un raccord qui saute, et se tait sur une route continue', () => {
    const file = (jumpAt: number) => {
      const bytes = Buffer.alloc(40 * 48);
      for (let k = 0; k < 40; k++) {
        const angle = k / 58;
        const state = [
          Math.cos(angle),
          Math.sin(angle),
          k > jumpAt ? 0.001 : 0,
        ];
        const speed = [-Math.sin(angle) / 58, Math.cos(angle) / 58, 0];
        [...state, ...speed].forEach((x, c) =>
          bytes.writeDoubleLE(x, (k * 6 + c) * 8)
        );
      }
      return { startJdTdb: 2461000.5, stepDays: 1, sampleCount: 40, bytes };
    };
    expect(findJumps(file(99))).toEqual([]);
    const [jump, ...others] = findJumps(file(20));
    expect(others).toEqual([]);
    expect(jump!.km).toBeCloseTo(149_598, -2);
    expect(jump!.day).toBe('2025-12-11');
  });

  it('voit un segment du plan que le fichier livré n’a pas au bon pas', () => {
    const plan = [
      {
        segment: {
          name: 'a--mars',
          stepMinutes: 720,
          details: [{ name: 'a--mars-x', stepMinutes: 5 }],
        },
      },
      { segment: null },
    ];
    const both = {
      'a--mars': { stepDays: 0.5 },
      'a--mars-x': { stepDays: 5 / 1440 },
    };
    expect(unsettledSegments(plan, both)).toEqual([]);
    expect(
      unsettledSegments(plan, { ...both, 'a--mars': { stepDays: 0.125 } })
    ).toEqual(['a--mars']);
    expect(unsettledSegments(plan, { 'a--mars': { stepDays: 0.5 } })).toEqual([
      'a--mars-x',
    ]);
  });

  it('sépare le passé, qui ne doit pas bouger, de la prédiction, qui peut changer', () => {
    const file = (startJdTdb: number, xs: number[]) => {
      const bytes = Buffer.alloc(xs.length * 48);
      xs.forEach((x, k) => bytes.writeDoubleLE(x, k * 48));
      return { startJdTdb, stepDays: 1, sampleCount: xs.length, bytes };
    };
    const now = (2461000.5 + 1.5 - 2440587.5) * 86_400_000;
    const d = compareTrajectories(
      file(2461000.5, [1, 2, 3, 4]),
      file(2461000.5, [1, 2, 3.0001, 4, 5]),
      now
    );
    expect(d.common).toBe(4);
    expect(d.past).toBe(0);
    expect(d.future).toBeCloseTo(14_959.8, 0);
  });
});
