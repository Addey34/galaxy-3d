import { describe, expect, it } from 'vitest';
import { ProviderHealth, providerOf, slotsForSilent } from './providerHealth';

describe('l’état des fournisseurs de tuiles', () => {
  it('lit l’hôte d’un gabarit à accolades', () => {
    expect(
      providerOf('https://tiles.maps.eox.at/wmts/{TileMatrix}/{TileRow}.jpg')
    ).toBe('tiles.maps.eox.at');
    expect(providerOf('https://data.geopf.fr/wms-r?SERVICE=WMS')).toBe(
      'data.geopf.fr'
    );
    expect(providerOf('/relatif/x.jpg')).toBe('/relatif/x.jpg');
  });

  it('un hôte muet ne garde qu’un tiers des places, jamais zéro', () => {
    expect([6, 4, 2, 1].map(slotsForSilent)).toEqual([2, 1, 1, 1]);
  });

  it('une VAGUE de silences ne compte qu’une fois ; une réponse remet à zéro', () => {
    const health = new ProviderHealth();
    for (let i = 0; i < 6; i += 1) health.silent('a', 0, 8000);
    expect(health.silences('a')).toBe(1);
    expect(health.slots('a', 6)).toBe(2);
    expect(health.slots('b', 6)).toBe(6);
    health.silent('a', 8001, 24_000);
    expect(health.silences('a')).toBe(2);
    health.answered('a');
    expect(health.silences('a')).toBe(0);
    expect(health.slots('a', 6)).toBe(6);
  });

  it('un Retry-After retient jusqu’à son terme, même après une réponse', () => {
    const health = new ProviderHealth();
    health.hold('a', 5000);
    health.hold('a', 3000);
    health.answered('a');
    expect(health.held('a', 4999)).toBe(true);
    expect(health.held('a', 5000)).toBe(false);
    expect(health.held('b', 0)).toBe(false);
  });
});
