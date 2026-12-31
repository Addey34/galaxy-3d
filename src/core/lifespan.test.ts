import { expect, it } from 'vitest';

import { lifespanOf, livesAt } from './lifespan';

it('un monde sans bornes existe toujours', () => {
  expect(livesAt({}, new Date('0500-01-01T00:00:00Z'))).toBe(true);
});

it('un monde tombé existe jusqu’à sa chute, et plus après', () => {
  const lifespan = lifespanOf({ to: '2008-10-07T02:46:00Z' });
  expect(livesAt({ lifespan }, new Date('1900-01-01T00:00:00Z'))).toBe(true);
  expect(livesAt({ lifespan }, new Date('2008-10-07T02:46:00Z'))).toBe(true);
  expect(livesAt({ lifespan }, new Date('2008-10-07T02:46:01Z'))).toBe(false);
});

it('un fragment n’existe pas avant la rupture qui l’a fait', () => {
  const lifespan = lifespanOf({ from: '1992-07-08T00:00:00Z' });
  expect(livesAt({ lifespan }, new Date('1992-07-07T00:00:00Z'))).toBe(false);
  expect(livesAt({ lifespan }, new Date('2030-01-01T00:00:00Z'))).toBe(true);
});
