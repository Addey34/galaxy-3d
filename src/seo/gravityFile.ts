/** LA PESANTEUR DE LA LUNE ET DE MARS (lot 78), lue par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/gravity/index.json';
import type { GravityFile } from '@/core/gravityMap';

export const GRAVITY_FILE = FILE as unknown as GravityFile;
