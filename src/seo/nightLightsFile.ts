/** LES LUMIÈRES DE LA NUIT (lot 84), lues par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/night-lights/index.json';
import type { NightLightsFile } from '@/core/nightLights';

export const NIGHT_LIGHTS_FILE = FILE as unknown as NightLightsFile;
