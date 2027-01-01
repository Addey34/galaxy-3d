/** LA POUSSIÈRE DE MARS (lot 52), lue par la page des sources. À la construction seulement. */
import DUST from '../../public/assets/mars-dust/dust.json';
import { decodeMeans, type DustFile } from '@/core/marsDust';

const FILE = DUST as unknown as DustFile & { licence: string };
const days = FILE.unobserved.reduce((n, [from, to]) => n + to - from + 1, 0);

export const DUST_FILE = {
  source: FILE.source,
  licence: FILE.licence,
  asOf: FILE.asOf,
  first: FILE.first.slice(0, 10),
  last: FILE.last.slice(0, 10),
  days: FILE.sols,
  unobservedDays: days,
  calm: FILE.calm,
  worst: Math.max(...decodeMeans(FILE)),
};
