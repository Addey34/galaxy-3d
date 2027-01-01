/** LES BASES DE LANCEMENT (lot 71), lues par la page des sources. À la construction seulement. */
import FILE from '../../public/assets/launches/sites.json';
import type { LaunchFile } from '@/core/launchSites';

export const LAUNCH_FILE = FILE as unknown as LaunchFile;
