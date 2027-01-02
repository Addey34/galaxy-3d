/** LA TEMPÉRATURE DU SOL DE LA LUNE (lot 73), lue par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/moon-heat/index.json';
import type { MoonHeatFile } from '@/core/moonHeat';

export const MOON_HEAT_FILE = FILE as unknown as MoonHeatFile;
