/** LA TERRE SE REMPLIT (lot 80), lue par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/population/index.json';
import type { PopulationFile } from '@/core/population';

export const POPULATION_FILE = FILE as unknown as PopulationFile;
