import { describe, expect, it } from 'vitest';
import { MAJOR_BODIES } from './exploHud';
import { defaultDisplay, INSTRUMENT_KINDS } from './defaultDisplay';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { NAVIGABLE_TARGETS } from '@/config/navigable';

/**
 * CE QUE MONTRE LA PREMIÈRE VUE, SANS QUE PERSONNE N'AIT RIEN RÉGLÉ.
 *
 * Défaut signalé : « je sais pas si par défaut […] afficher tout ou restreindre et laisser les
 * gens décider, pour moi surcharger ». Il avait raison, et c'était mesurable — vingt-quatre
 * étiquettes empilées sur la vue initiale, dont Phobos, Hygie, Orcus, Bennu et Pallas. Les
 * ORBITES appliquaient déjà une retenue (planètes seules) ; les LIBELLÉS, non. Deux défauts
 * par défaut incohérents entre eux, dans le même panneau, sur la même liste de corps.
 *
 * Ce fichier fixe la retenue de départ. Il ne teste pas le DOM : la règle est dans le contenu
 * de `MAJOR_BODIES`, et c'est elle qui se dégraderait sans bruit si quelqu'un ajoutait une
 * lune « juste pour voir ». Le panneau `#orbit-options` reste la porte de sortie — rien ici
 * n'empêche d'afficher les cinquante autres.
 */
describe('affichage par défaut', () => {
  const catalogue = flattenBodies(CELESTIAL_CONFIG);

  it('ne nomme d’emblée que ce qu’un visiteur reconnaît', () => {
    expect([...MAJOR_BODIES].sort()).toEqual([
      'earth',
      'jupiter',
      'mars',
      'mercury',
      'moon',
      'neptune',
      'saturn',
      'sun',
      'uranus',
      'venus',
    ]);
  });

  it('reste une petite minorité du catalogue', () => {
    // La borne qui porte l'intention : si un jour la moitié du catalogue est nommée d'emblée,
    // le défaut d'origine est revenu, quelle que soit la liste.
    const named = [...catalogue.keys()].filter((n) => MAJOR_BODIES.has(n));
    expect(named.length).toBe(MAJOR_BODIES.size);
    expect(catalogue.size).toBeGreaterThan(40);
    expect(named.length / catalogue.size).toBeLessThan(0.25);
  });

  it('ne nomme aucun petit corps ni aucune naine', () => {
    // Ce sont eux qui saturaient la vue : Bennu, Hygie, Pallas, Vesta, Orcus, Sedna, Halley…
    // Des noms qui n'aident pas à commencer, et qui masquent ceux qui aident.
    for (const name of [
      'bennu',
      'hygiea',
      'pallas',
      'vesta',
      'halley',
      'ceres',
    ])
      expect(MAJOR_BODIES.has(name)).toBe(false);
  });

  it('ne nomme qu’une seule lune, et c’est la nôtre', () => {
    // La Lune est la seule que tout le monde nomme sans hésiter, et elle est le compagnon du
    // corps d'où l'on regarde. Phobos, Io, Titan et les autres attendent qu'on aille les voir.
    const moons = [...MAJOR_BODIES].filter(
      (name) => catalogue.get(name)?.kind === 'moon'
    );
    expect(moons).toEqual(['moon']);
  });

  it('nomme le Soleil et les huit planètes, sans en oublier une', () => {
    // L'autre moitié du risque : une retenue si forte qu'elle retire ce qu'on vient chercher.
    const planets = [...catalogue.entries()]
      .filter(([, cfg]) => cfg.kind === 'planet')
      .map(([name]) => name);
    expect(planets.length).toBe(8);
    for (const name of planets) expect(MAJOR_BODIES.has(name)).toBe(true);
    expect(MAJOR_BODIES.has('sun')).toBe(true);
  });

  it('ne nomme que des corps qui existent vraiment au catalogue', () => {
    // Un nom mal orthographié ici ne casse rien et ne se voit pas : le corps reste
    // simplement anonyme pour toujours.
    for (const name of MAJOR_BODIES) expect(catalogue.has(name)).toBe(true);
  });

  it('ne dessine ni ne nomme aucun objet d’instrument au premier chargement', () => {
    // Le défaut mesuré au 2026-09-22 : BepiColombo, OSIRIS-REx, Parker Solar Probe, Juno et
    // 3I/ATLAS nommés dès le chargement, le nom d'OSIRIS-REx sur celui de Vénus. Les sondes
    // et les objets interstellaires sont des aides de navigation, en option comme les orbites
    // des petits corps ; l'objet sélectionné, lui, reste toujours peint (cf. les overlays).
    // 17 depuis les trois sondes de l'ESA (2026-10-09), 19 depuis ses deux orbiteurs de Mars
    // (2026-10-11) ; 24 avec Lucy, DART, Psyche, Europa Clipper et Dawn (2026-12-24), 28 avec Galileo, NEAR Shoemaker,
    // Stardust et MESSENGER (même jour) : vingt-cinq sondes, trois interstellaires.
    expect(NAVIGABLE_TARGETS.size).toBe(28);
    for (const [name, cfg] of NAVIGABLE_TARGETS) {
      expect(INSTRUMENT_KINDS.has(cfg.kind)).toBe(true);
      expect(defaultDisplay(name, cfg.kind)).toEqual({
        label: false,
        object: false,
        orbit: false,
      });
    }
  });

  it('dessine tout le catalogue, et ne trace que les orbites des planètes', () => {
    for (const [name, cfg] of catalogue) {
      if (cfg.kind === 'skybox') continue;
      const d = defaultDisplay(name, cfg.kind);
      expect(d.object, name).toBe(true);
      expect(d.orbit, name).toBe(cfg.kind === 'planet');
      expect(d.label, name).toBe(MAJOR_BODIES.has(name));
    }
  });
});
