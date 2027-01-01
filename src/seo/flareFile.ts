/** LES ÉRUPTIONS DU SOLEIL (lot 60), lues par la page des sources. À la construction seulement. */
import FLARES from '../../public/assets/sun/flares.json';
import type { FlareFile } from '@/core/sunFlares';

export const FLARE_FILE = FLARES as unknown as FlareFile;
