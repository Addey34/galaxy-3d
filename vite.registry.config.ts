/**
 * LE CHARGEUR DES OUTILS : les scripts qui lisent le registre par `ssrLoadModule` prennent cette configuration, pas celle de
 * l'application. Elle ne porte que ce qu'il faut pour que les fiches se résolvent (`virtual:entity-records`). Chaque script y ajoute
 * ses propres réglages de serveur. Chemin : `scripts/lib/registry-config.mjs`.
 */
import { defineConfig } from 'vite';
import { worldsPlugin } from './src/build/worldsPlugin';

export default defineConfig({ plugins: [worldsPlugin(__dirname)] });
