/** LES BOULES DE FEU QU'UNE ACTIVITÉ PÈSE (lot 42), lues dans le relevé livré. À la construction seulement. */
import FIREBALLS from '../../public/assets/fireballs/events.json';
import type { FireballReader } from '@/core/activityValues';
import { decodeFireball, type FireballFile } from '@/core/fireballs';

export const FIREBALL_FILE = FIREBALLS as unknown as FireballFile;

export const catalogueFireballReader: FireballReader = (at) => {
  const row = FIREBALL_FILE.events.find(([s]) => s * 1000 === at.getTime());
  return row && decodeFireball(row);
};
