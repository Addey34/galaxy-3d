/** LA FOUDRE (lot 68), lue par la page des sources. À la construction seulement. */
import EARTH from '../../public/assets/lightning/earth.json';
import JUPITER from '../../public/assets/lightning/jupiter.json';
import type { EarthLightning, JupiterLightning } from '@/core/lightning';

export const EARTH_LIGHTNING = EARTH as unknown as EarthLightning;
export const JUPITER_LIGHTNING = JUPITER as unknown as JupiterLightning;
