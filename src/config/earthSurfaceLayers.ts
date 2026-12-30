/**
 * RÉGLAGES DES COUCHES DU SOL ET DES MERS : végétation, neige, banquise, feux (lot 7, 2026-12-30).
 * À part de `config/engine.ts`, qui part au démarrage : ces couches ne se chargent qu'au premier clic.
 *
 * Octets mesurés le 2026-12-30 sur les images réelles, à la taille demandée : végétation 653 ko, neige
 * 95 à 154 ko, banquise 103 à 114 ko, feux 260 à 404 ko ; une date sans donnée rend 8 221 octets
 * (530 pour les feux). Chaque seuil se tient loin des deux.
 */
import { BOOT_QUALITY_TIER } from './engine';

export const VEGETATION_LAYER = {
  resolution: 2048,
  latency: 1,
  stepBack: 3,
  minTileBytes: 50_000,
  opacity: 0.9,
} as const;

export const SNOW_LAYER = {
  resolution: 2048,
  latency: 1,
  stepBack: 3,
  minTileBytes: 20_000,
  opacity: 0.95,
  /** Blanc neutre : la part de neige fait l'opacité. */
  tint: [255, 255, 255],
} as const;

export const SEA_ICE_LAYER = {
  resolution: 2048,
  // Le jour J paraît vers J+2 : capacités lues le 30 décembre, dernier jour le 28.
  latency: 2,
  stepBack: 3,
  minTileBytes: 20_000,
  opacity: 0.95,
  /** Bleu glacier : la banquise se distingue de la neige quand les deux couches sont allumées. */
  tint: [168, 220, 255],
} as const;

export const FIRE_LAYER = {
  // Le service dessine chaque détection en un point de 5 pixels, quelle que soit la taille de l'image :
  // à 4 096 il couvre deux fois moins de terrain qu'à 2 048, et les feux voisins se séparent.
  resolution: BOOT_QUALITY_TIER === 'low' ? 2048 : 4096,
  latency: 1,
  stepBack: 2,
  minTileBytes: 20_000,
  opacity: 1,
} as const;

/** Images gardées par couche : 8 Mo de mémoire graphique à 2 048 pixels, 32 à 4 096. */
export const SURFACE_LAYER_CACHE = 3;
