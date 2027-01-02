/** LE PÔLE MAGNÉTIQUE ET LES BOUSSOLES (lot 76), lus par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/magnetic/field.json';
import type { MagneticFile } from '@/core/magneticPole';

export const MAGNETIC_FILE = FILE as unknown as MagneticFile;
