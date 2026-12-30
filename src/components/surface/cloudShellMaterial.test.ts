import { afterEach, describe, expect, it } from 'vitest';
import { cloudDim } from '@/config/layerConfig';
import { REALTIME_CLOUDS_SETTINGS } from '@/config/engine';
import {
  regionalCloudOpacity,
  setRegionalCloudDim,
} from './cloudShellMaterial';

describe('nuages régionaux sous une carte du sol', () => {
  afterEach(() => {
    cloudDim.value = 1;
    setRegionalCloudDim(1000, 80);
  });
  const full = REALTIME_CLOUDS_SETTINGS.opacity;

  it('gardent leur force quand aucune carte ne les estompe', () => {
    for (const km of [5, 80, 5000]) {
      setRegionalCloudDim(km, 80);
      expect(regionalCloudOpacity()).toBeCloseTo(full, 9);
    }
  });

  it('pâlissent de haut, et la retrouvent sous la sphère de la carte', () => {
    cloudDim.value = 0.35;
    setRegionalCloudDim(5000, 80);
    expect(regionalCloudOpacity()).toBeCloseTo(full * 0.35, 9);
    setRegionalCloudDim(120, 80);
    expect(regionalCloudOpacity()).toBeCloseTo(full * 0.675, 9);
    setRegionalCloudDim(80, 80);
    expect(regionalCloudOpacity()).toBeCloseTo(full, 9);
  });
});
