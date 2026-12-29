import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import hyperion from '@/registry/entities/hyperion.json';
import surface from '@/registry/products/textures/hyperion-surface.json';
import type { NamedFeature } from '@/core/gazetteer';
import poses from '../../scripts/tumbler-poses.json';
import targets from '../../scripts/spice-pose-targets.json';
// @ts-expect-error module .mjs sans déclaration de types
import { placedOnPhotos } from '../../scripts/lib/measured-places.mjs';

/**
 * HYPÉRION DESSINÉE DEPUIS SES PHOTOS (2026-12-28). Elle culbute sans période : chaque photo a sa propre orientation, mesurée. Le
 * témoin extérieur est l'UAI : des cratères nommés, relevés au pixel sur des photos que l'USGS légende, gardent leurs écarts publiés.
 */
const target = targets.targets['hyperion-cassini'];
const measured = poses['hyperion-cassini'];
const names = JSON.parse(
  readFileSync('public/assets/gazetteer/hyperion.json', 'utf8')
) as NamedFeature[];

type Vec = [number, number, number];
const unit = ({ lat, lon }: { lat: number; lon: number }): Vec => {
  const [p, l] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
};
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const apart = (a: Vec, b: Vec): number =>
  (Math.acos(Math.min(1, dot(a, b))) * 180) / Math.PI;
const named = (name: string): NamedFeature =>
  names.find((f) => f.name === name)!;

describe('Hypérion, dessinée depuis les photos de Cassini', () => {
  it('chaque photo de la carte a son orientation et se confirme sur les autres passages', () => {
    const recipe = new Set(
      target.images.map((image) => image.split('/').pop()!.split('_')[0])
    );
    const scores = Object.entries(measured.photos);
    expect(scores.length).toBeGreaterThan(50);
    for (const [photo, { pose }] of scores) {
      expect(recipe.has(photo), photo).toBe(true);
      expect(pose, photo).toHaveLength(3);
    }
    // Une photo peut ne tomber sur aucun autre passage : c'est alors la trajectoire qui la tient (`hyperionTumble.test.ts`).
    const weak = scores.filter(([, p]) => p.craters < 2);
    expect(weak.length).toBeLessThan(5);
    const sorted = scores.map(([, p]) => p.craters).sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeGreaterThan(10);
  });

  // Trois degrés : l'UAI arrondit ces coordonnées au degré et les a lues sur des images de Voyager.
  it("trois cratères de l'UAI gardent leurs écarts publiés, sans miroir", () => {
    const three = ['Bahloo', 'Jarilo', 'Meri'].map(named);
    const here = three.map(unit) as [Vec, Vec, Vec];
    const iau = three.map((f) => unit(f.published!)) as [Vec, Vec, Vec];
    for (const [i, j] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const)
      expect(
        Math.abs(apart(here[i], here[j]) - apart(iau[i], iau[j])),
        `${three[i]!.name} et ${three[j]!.name}`
      ).toBeLessThan(3);
    // Une carte retournée garderait les écarts mais pas le sens de rotation des trois points.
    const turn = (v: [Vec, Vec, Vec]) =>
      Math.sign(dot(cross(v[0], v[1]), v[2]));
    expect(turn(here)).toBe(turn(iau));
  });

  it('chaque nom livré est là où la photo le montre, et garde sa position publiée', () => {
    expect(names.map((f) => f.name).sort()).toEqual(
      Object.keys(measured.places).sort()
    );
    for (const f of names) {
      const place = measured.places[f.name as keyof typeof measured.places];
      expect({ lat: f.lat, lon: f.lon }, f.name).toEqual(place);
      expect(f.published, f.name).toBeDefined();
    }
  });

  it("un corps sans relevé n'est pas touché, un nom relevé mais absent de l'UAI est refusé", () => {
    const list = [{ name: 'Tycho', lat: -43, lon: 349 }];
    expect(placedOnPhotos('moon', list)).toBe(list);
    expect(() => placedOnPhotos('hyperion', list)).toThrow(/absents/);
  });

  it('la fiche dit que le sol est photographié et que la face d’aujourd’hui est inconnue', () => {
    expect(hyperion.config.textureEditions.surface).toBe('cassini_iss_motion');
    expect(hyperion.config.realData.description.en).toMatch(
      /Cassini photographs.*not known/
    );
    expect(surface.rights).toBe('public-domain');
    expect(surface).not.toHaveProperty('illustrative');
  });
});
