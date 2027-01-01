/** LE CATALOGUE DES MÉTÉORITES (lot 50), lu par les pages publiées et les activités pour la classe. À la construction seulement. */
import CATALOGUE from '../../public/assets/meteorites/catalogue.json';
import type { MeteoriteFile } from '@/core/meteorites';

export const METEORITE_FILE = CATALOGUE as unknown as MeteoriteFile & {
  source: { licenceUrl: string };
};
