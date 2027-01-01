/** CE QUE TROIS ROVERS ONT MESURÉ DE L'AIR DE MARS (lot 55), lu par la page des sources. À la construction seulement. */
import DATA from '../../public/assets/mars-sky/rovers.json';
import { skyDays, type MarsSkyFile } from '@/core/marsSky';

export const MARS_SKY_FILE = DATA as unknown as MarsSkyFile;
/** Les jours martiens mesurés, les trois rovers ensemble. */
export const MARS_SKY_DAYS = MARS_SKY_FILE.rovers.reduce(
  (n, { id }) =>
    n + skyDays(MARS_SKY_FILE, id).filter((d) => !d.announced).length,
  0
);
