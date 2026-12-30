import { describe, expect, it } from 'vitest';
import { XR_SPEEDS, nextXRSpeed, stepSpeedStick } from './xrTime';
import {
  MAX_SIMULATION_SCALE,
  scaleFromSlider,
  sliderFromScale,
} from '@/ui/speedSlider';

describe('les crans de vitesse du casque', () => {
  it('vont d’un bord à l’autre du curseur, un cran à la fois, et s’y arrêtent', () => {
    let speed = 1;
    const seen = [speed];
    for (let i = 0; i < 10; i += 1) seen.push((speed = nextXRSpeed(speed, 1)));
    expect(speed).toBe(MAX_SIMULATION_SCALE);
    expect(new Set(seen).size).toBe(XR_SPEEDS.filter((s) => s >= 1).length);
    for (let i = 0; i < 20; i += 1) speed = nextXRSpeed(speed, -1);
    expect(speed).toBe(-MAX_SIMULATION_SCALE);
  });

  it('rejoignent le cran voisin depuis une vitesse quelconque', () => {
    expect(nextXRSpeed(5_000, 1)).toBe(86_400);
    expect(nextXRSpeed(5_000, -1)).toBe(3_600);
    expect(nextXRSpeed(-5_000, 1)).toBe(-3_600);
    expect(nextXRSpeed(-5_000, -1)).toBe(-86_400);
  });

  it('ne restent pas sur place quand le curseur arrondit la vitesse', () => {
    // La vitesse passe par la position du curseur : ce qui revient peut différer d'une unité.
    for (const s of XR_SPEEDS.slice(0, -1)) {
      const back = scaleFromSlider(sliderFromScale(s));
      expect(Math.abs(back - s)).toBeLessThanOrEqual(1);
      expect(nextXRSpeed(back, 1)).toBe(XR_SPEEDS[XR_SPEEDS.indexOf(s) + 1]);
    }
  });
});

describe('le stick de vitesse', () => {
  it('donne un seul cran par poussée, et se réarme au relâcher', () => {
    let s = stepSpeedStick(0, -1, true);
    expect(s).toEqual({ direction: 1, armed: false });
    s = stepSpeedStick(0, -1, s.armed);
    expect(s.direction).toBe(0);
    s = stepSpeedStick(0, 0.1, s.armed);
    expect(s).toEqual({ direction: 0, armed: true });
    expect(stepSpeedStick(0, 0.9, s.armed).direction).toBe(-1);
  });

  it('laisse au virage une poussée latérale, même un peu de travers', () => {
    expect(stepSpeedStick(1, -0.75, true)).toEqual({
      direction: 0,
      armed: true,
    });
    expect(stepSpeedStick(0.4, -0.5, true).direction).toBe(0);
  });
});
