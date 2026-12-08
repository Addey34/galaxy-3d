import { describe, expect, it } from 'vitest';
import { toursForWorlds } from './labLinks';

const catalogue = [
  { id: 'a', bodies: ['earth', 'moon'] },
  { id: 'b', bodies: ['jupiter', 'io', 'europa', 'ganymede'] },
  { id: 'c', bodies: ['io'] },
  { id: 'd', bodies: ['pluto'] },
];

describe('toursForWorlds', () => {
  it('classe par recouvrement puis par ordre du catalogue', () => {
    expect(toursForWorlds(catalogue, ['jupiter', 'io', 'europa'])).toEqual([
      'b',
      'c',
    ]);
  });
  it('ne propose rien sans recouvrement', () => {
    expect(toursForWorlds(catalogue, ['mercury'])).toEqual([]);
  });
  it('respecte le plafond', () => {
    expect(toursForWorlds(catalogue, ['earth', 'io'], 1)).toEqual(['a']);
  });
});
