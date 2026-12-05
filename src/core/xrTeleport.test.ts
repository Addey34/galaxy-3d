import { describe, expect, it } from 'vitest';
import {
  FADE_DURATION_S,
  HISTORY_DEPTH,
  MIN_APPROACH_RADII,
  TeleportHistory,
  arrivalDistance,
  fadeOpacity,
  planTeleport,
  samePlace,
} from './xrTeleport';
import { wrapLines } from './xrPanelText';

describe('arrivalDistance', () => {
  it('garde le cadrage du corps quand il est assez loin', () => {
    expect(arrivalDistance(10, 2)).toBe(10);
  });
  it('relève un cadrage trop serré au plancher de rayons', () => {
    expect(arrivalDistance(1, 2)).toBe(2 * MIN_APPROACH_RADII);
  });
  it('ignore un rayon inconnu', () => {
    expect(arrivalDistance(1, NaN)).toBe(1);
    expect(arrivalDistance(1, 0)).toBe(1);
  });
});

describe('planTeleport', () => {
  it('arrive du côté où se trouve le joueur, à la distance voulue', () => {
    const p = planTeleport([10, 0, 0], 4, 1, [30, 0, 0]);
    expect(p).toEqual([14, 0, 0]);
  });
  it('ne pose jamais le joueur sous le plancher, même avec un cadrage absurde', () => {
    const p = planTeleport([0, 0, 0], 0.1, 3, [0, 5, 0]);
    expect(Math.hypot(...p)).toBeCloseTo(3 * MIN_APPROACH_RADII, 9);
  });
  it('choisit +Z quand le joueur est sur le corps', () => {
    expect(planTeleport([1, 1, 1], 2, 0.1, [1, 1, 1])).toEqual([1, 1, 3]);
  });
});

describe('fadeOpacity', () => {
  it('monte à 1 à mi-course, redescend, et finit', () => {
    expect(fadeOpacity(0)).toBe(0);
    expect(fadeOpacity(FADE_DURATION_S / 2)).toBeCloseTo(1, 9);
    expect(fadeOpacity(FADE_DURATION_S * 0.75)).toBeCloseTo(0.5, 9);
    expect(fadeOpacity(FADE_DURATION_S)).toBeNull();
  });
});

describe('TeleportHistory', () => {
  it('rend la dernière position quittée, puis la précédente', () => {
    const h = new TeleportHistory();
    h.push([1, 0, 0]);
    h.push([2, 0, 0]);
    expect(h.pop()).toEqual([2, 0, 0]);
    expect(h.pop()).toEqual([1, 0, 0]);
    expect(h.pop()).toBeNull();
  });
  it('peek lit sans retirer', () => {
    const h = new TeleportHistory();
    h.push([3, 0, 0]);
    expect(h.peek()).toEqual([3, 0, 0]);
    expect(h.size).toBe(1);
    expect(new TeleportHistory().peek()).toBeNull();
  });
  it('ignore un doublon consécutif et borne la profondeur', () => {
    const h = new TeleportHistory();
    h.push([1, 0, 0]);
    h.push([1, 0, 0]);
    expect(h.size).toBe(1);
    for (let i = 0; i < HISTORY_DEPTH + 5; i++) h.push([i + 10, 0, 0]);
    expect(h.size).toBe(HISTORY_DEPTH);
  });
  it('samePlace tolère un millième', () => {
    expect(samePlace([0, 0, 0], [0.0005, 0, 0])).toBe(true);
    expect(samePlace([0, 0, 0], [0.01, 0, 0])).toBe(false);
  });
});

describe('wrapLines', () => {
  it('coupe aux mots sans dépasser la largeur', () => {
    const lines = wrapLines('un deux trois quatre cinq', 9);
    expect(lines.every((l) => l.length <= 9)).toBe(true);
    expect(lines.join(' ')).toBe('un deux trois quatre cinq');
  });
  it('coupe un mot plus long que la ligne', () => {
    expect(wrapLines('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('garde les retours à la ligne', () => {
    expect(wrapLines('a\nb', 10)).toEqual(['a', 'b']);
  });
});
