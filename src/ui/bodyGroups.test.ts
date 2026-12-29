import { describe, expect, it } from 'vitest';
import type { BodyKind } from '@/types';
import { groupWorlds, type ListedWorld } from './bodyGroups';

const world = (
  name: string,
  kind: BodyKind,
  parent: string | null = null
): ListedWorld => ({ name, kind, parent });
const shape = (worlds: ListedWorld[]) =>
  groupWorlds(worlds).map(({ id, rows }) => [id, rows.map((r) => r.name)]);

describe('groupWorlds', () => {
  it('range les lunes par planète, même quand elle n’en a qu’une', () => {
    expect(
      shape([
        world('earth', 'planet'),
        world('jupiter', 'planet'),
        world('moon', 'moon', 'earth'),
        world('io', 'moon', 'jupiter'),
        world('himalia', 'moon', 'jupiter'),
      ])
    ).toEqual([
      ['nav.group.planet', ['earth', 'jupiter']],
      ['nav.group.moon.earth', ['moon']],
      ['nav.group.moon.jupiter', ['io', 'himalia']],
    ]);
  });

  it('donne leur groupe à trois lunes d’un même petit monde, et réunit les autres', () => {
    const pluto = ['charon', 'nix', 'hydra'].map((n) =>
      world(n, 'moon', 'pluto')
    );
    const groups = groupWorlds([
      world('pluto', 'dwarf'),
      ...pluto,
      world('dysnomia', 'moon', 'eris'),
      world('dactyl', 'moon', 'ida'),
    ]);
    const moons = groups.filter(({ id }) => id.startsWith('nav.group.moon'));
    expect(moons.map(({ id, parent, rows }) => [id, parent, rows.length]))
      // Le dernier groupe n'a pas de parent : ses lunes en ont plusieurs.
      .toEqual([
        ['nav.group.moon.pluto', 'pluto', 3],
        ['nav.group.moonOther', undefined, 2],
      ]);
  });

  it('ne perd aucun monde et n’en montre aucun deux fois, à trois cents', () => {
    const worlds = [
      ...['jupiter', 'saturn'].map((n) => world(n, 'planet')),
      ...Array.from({ length: 300 }, (_, i) =>
        world(`m${i}`, 'moon', i % 2 ? 'jupiter' : 'saturn')
      ),
    ];
    const names = groupWorlds(worlds).flatMap(({ rows }) =>
      rows.map((r) => r.name)
    );
    expect(names.sort()).toEqual(worlds.map((w) => w.name).sort());
  });
});
