/** LES TSUNAMIS (lot 67), lus par la page des sources. À la construction seulement. */
import DATA from '../../public/assets/tsunamis/index.json';
import type { TsunamiIndex } from '@/core/tsunamis';

export const TSUNAMI_FILE = DATA as unknown as TsunamiIndex;
