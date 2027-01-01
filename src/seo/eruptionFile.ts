/** LES GRANDES ÉRUPTIONS (lot 69), lues par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/eruptions/index.json';
import type { EruptionIndex } from '@/core/eruptions';

export const ERUPTION_FILE = FILE as unknown as EruptionIndex;
