/** LES CRATÈRES D'IMPACT DE LA TERRE (lot 51), lus par la page des sources. À la construction seulement. */
import EARTH from '../../public/assets/craters/earth.json';
import type { CraterFile } from '@/core/impactCraters';

export const CRATER_FILE = EARTH as unknown as CraterFile & {
  source: { licenceUrl: string };
};
