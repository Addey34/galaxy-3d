/* global URL */
/**
 * LES LUNES DES PLANÈTES (ET DE PLUTON) QUE GALAXY CONNAÎT, LUES DANS LEURS FICHES.
 *
 * Les outils qui interrogent les tables du JPL et du NSSDCA partent d'ici : une lune ajoutée au registre est relevée au passage
 * suivant, sans liste à compléter. Le nom anglais de la fiche est celui de l'UAI, donc celui que ces tables écrivent.
 */
import { readFileSync } from 'node:fs';

const ENTITIES = new URL('../../src/registry/entities/', import.meta.url);
/** Les corps dont le JPL publie les lunes dans ses tables de satellites. */
export const MOON_SYSTEMS = [
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];

const record = (id) =>
  JSON.parse(readFileSync(new URL(`${id}.json`, ENTITIES), 'utf8'));

/** `[{ id, parent, name }]`, dans l'ordre des planètes puis de leurs listes. */
export function planetMoons() {
  return MOON_SYSTEMS.flatMap((parent) => {
    const planet = record(parent);
    return ((planet.config ?? planet.elements).satellites ?? []).map((id) => {
      const moon = record(id);
      const { displayName } = moon.config ?? moon.elements;
      return {
        id,
        parent,
        name: displayName?.en ?? id[0].toUpperCase() + id.slice(1),
      };
    });
  });
}
