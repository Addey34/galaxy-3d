import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  altitudeWeight,
  CENTRE_TOLERANCE,
  CLEAR_SKY_DIFFUSE,
  frameIsStale,
  GROUND_SHADOW_GLSL,
  halfExtentKm,
  MARS_SKY_DIFFUSE,
  MAX_HALF_EXTENT_KM,
  MAX_SHADOW_ALTITUDE_KM,
  MIN_HALF_EXTENT_KM,
  shadowCentre,
  shadowStrength,
  skyDiffuseOf,
  SUN_TOLERANCE_RAD,
  type ShadowFrame,
} from './groundShadow';

const length = (v: readonly number[]): number => Math.hypot(...v);

describe('la lumière du ciel dans une ombre', () => {
  it('vient des tables publiées : un dixième sur Terre, la moitié sur Mars, rien sans air', () => {
    expect(CLEAR_SKY_DIFFUSE).toBeCloseTo(0.118, 3);
    // À la main, table I(a) : 0,489 au zénith et 0,506 à 40 degrés.
    expect(MARS_SKY_DIFFUSE).toBeCloseTo((0.489 + 0.506) / 2, 3);
    expect(skyDiffuseOf('earth')).toBe(CLEAR_SKY_DIFFUSE);
    expect(skyDiffuseOf('mars')).toBe(MARS_SKY_DIFFUSE);
    expect(skyDiffuseOf('moon')).toBe(0);
    expect(skyDiffuseOf('venus')).toBeNull();
    expect(skyDiffuseOf('titan')).toBeNull();
  });

  it('se pose sur des noms qui existent dans le shader de Three.js', () => {
    const shader = THREE.ShaderLib.standard.fragmentShader;
    expect(shader).toContain('#include <lights_fragment_end>');
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain(
      'IncidentLight directLight;'
    );
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain('geometryNormal');
    expect(THREE.ShaderChunk.normal_fragment_begin).toContain(
      'nonPerturbedNormal'
    );
    for (const name of ['directDiffuse', 'directSpecular', 'indirectDiffuse'])
      expect(GROUND_SHADOW_GLSL).toContain(`reflectedLight.${name}`);
  });
});

describe('le cadrage de la carte', () => {
  it('suit l’altitude par paliers, entre ses bornes', () => {
    expect(halfExtentKm(0)).toBe(MIN_HALF_EXTENT_KM);
    expect(halfExtentKm(1000)).toBeCloseTo(MAX_HALF_EXTENT_KM, 6);
    let previous = 0;
    for (let altitude = 0.1; altitude < 40; altitude *= 1.05) {
      const half = halfExtentKm(altitude);
      expect(half).toBeGreaterThanOrEqual(previous);
      if (altitude < 30)
        expect(half).toBeGreaterThanOrEqual(3 * altitude - 1e-9);
      previous = half;
    }
    // À altitude presque égale, la même carte : elle n'est pas redessinée à chaque image.
    expect(halfExtentKm(10)).toBe(halfExtentKm(10.2));
  });

  it('entoure le point visé, au sol, sans partir à l’horizon', () => {
    const under = shadowCentre([0, 1.01, 0], [0, -1, 0], 1, 0.05);
    expect(under[1]).toBeCloseTo(1, 9);
    const s = Math.SQRT1_2;
    const ahead = shadowCentre([0, 1.01, 0], [s, -s, 0], 1, 0.05);
    expect(length(ahead)).toBeCloseTo(1, 9);
    expect(ahead[0]).toBeCloseTo(0.01, 4);
    const horizon = shadowCentre([0, 1.01, 0], [1, 0, 0], 1, 0.05);
    expect(horizon[0]).toBeCloseTo(0.05, 3);
  });

  it('ne se redessine que si la visée, l’échelle ou le Soleil ont assez bougé', () => {
    const drawn: ShadowFrame = {
      centre: [0, 1, 0],
      sun: [1, 0, 0],
      halfExtent: 0.1,
    };
    const turned = (rad: number): ShadowFrame => ({
      ...drawn,
      sun: [Math.cos(rad), Math.sin(rad), 0],
    });
    expect(frameIsStale(null, drawn)).toBe(true);
    expect(frameIsStale(drawn, drawn)).toBe(false);
    expect(frameIsStale(drawn, { ...drawn, halfExtent: 0.2 })).toBe(true);
    const step = CENTRE_TOLERANCE * drawn.halfExtent;
    expect(frameIsStale(drawn, { ...drawn, centre: [step * 0.9, 1, 0] })).toBe(
      false
    );
    expect(frameIsStale(drawn, { ...drawn, centre: [step * 1.1, 1, 0] })).toBe(
      true
    );
    expect(frameIsStale(drawn, turned(SUN_TOLERANCE_RAD * 0.9))).toBe(false);
    expect(frameIsStale(drawn, turned(SUN_TOLERANCE_RAD * 1.1))).toBe(true);
    // L'opposé a le même produit vectoriel nul que l'identique.
    expect(frameIsStale(drawn, turned(Math.PI))).toBe(true);
  });

  it('s’efface à l’horizon et en altitude, sans saut', () => {
    expect(shadowStrength(-0.1)).toBe(0);
    expect(shadowStrength(0)).toBe(0);
    expect(shadowStrength(0.5)).toBe(1);
    expect(altitudeWeight(1)).toBe(1);
    expect(altitudeWeight(MAX_SHADOW_ALTITUDE_KM)).toBe(0);
    expect(altitudeWeight(MAX_SHADOW_ALTITUDE_KM * 0.9)).toBeGreaterThan(0);
  });
});
