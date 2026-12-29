/* global URL */
/** Le fichier de configuration que `createServer` prend dans tous les outils du dépôt (`vite.registry.config.ts`). */
import { fileURLToPath } from 'node:url';

export const REGISTRY_CONFIG = fileURLToPath(
  new URL('../../vite.registry.config.ts', import.meta.url)
);
