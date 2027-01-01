/** LE NIVEAU DE LA MER (lot 70), lu par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/sea-level/index.json';
import type { SeaLevelFile } from '@/core/seaLevel';

export const SEA_LEVEL_FILE = FILE as unknown as SeaLevelFile;
