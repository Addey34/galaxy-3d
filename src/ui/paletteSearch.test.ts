import tourCatalogue from 'virtual:tour-catalogue';
import { describe, expect, it } from 'vitest';
import { EXPERIMENTS } from './labExperiments';
import { buildGuides } from './paletteSearch';

describe('buildGuides (GAL-PRODUCT-COHERENCE-001)', () => {
  const guides = buildGuides();

  it('porte chaque visite du catalogue et chaque expérience du laboratoire, sans liste à part', () => {
    const tours = guides.filter((g) => g.kind === 'tour');
    expect(tours.map((g) => g.id)).toEqual(tourCatalogue.map((e) => e.id));
    const labs = guides.filter((g) => g.kind === 'lab');
    expect(labs.map((g) => g.experiment)).toEqual(EXPERIMENTS.map((e) => e.id));
  });

  it('offre la vue du voisinage solaire une seule fois', () => {
    expect(guides.filter((g) => g.kind === 'view')).toHaveLength(1);
  });
});
