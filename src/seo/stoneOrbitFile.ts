/** LES ORBITES DES PIERRES FILMÉES (lot 53), lues par la page des sources. À la construction seulement. */
import ORBITS from '../../public/assets/meteorites/orbits.json';
import { reachesBelt, type StoneOrbitFile } from '@/core/stoneOrbits';

export const STONE_FILE = ORBITS as unknown as StoneOrbitFile;
export const STONES_TO_BELT = STONE_FILE.stones.filter((stone) =>
  reachesBelt(stone, STONE_FILE.belt)
).length;
