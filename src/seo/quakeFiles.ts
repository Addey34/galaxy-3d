/** LES SÉISMES DE LA LUNE ET DE MARS (lot 54), lus par la page des sources. À la construction seulement. */
import MARS from '../../public/assets/quakes/mars.json';
import MOON from '../../public/assets/quakes/moon.json';
import type { MarsQuakeFile, MoonQuakeFile } from '@/core/quakes';

export const MOON_QUAKES = MOON as unknown as MoonQuakeFile;
export const MARS_QUAKES = MARS as unknown as MarsQuakeFile;
