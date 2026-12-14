import type * as THREE from 'three';
import type {
  GLTFLoaderPlugin,
  GLTFParser,
} from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * UNE TEXTURE ILLISIBLE N'EST PAS UN MODÈLE ACCEPTABLE (GAL-SPACECRAFT-ASSET-EXCELLENCE-002, consolidation).
 *
 * Constat dans three 0.176 (`GLTFParser.loadTextureImage`, ligne 3351) : toute erreur de chargement d'une image est AVALÉE par un
 * `.catch(() => null)`. La texture manquante devient `null`, le matériau n'a pas de carte, `parseAsync` aboutit : le modèle
 * est accepté, incomplet, sans que `craftLoader` voie une exception. Le repli sur l'original, qui se déclenche sur exception,
 * ne se déclenchait donc jamais pour une image illisible (WebP corrompu, décodage refusé, mémoire).
 *
 * Ce plugin ne remplace rien : il enveloppe `loadTextureImage` de CHAQUE analyse (le parseur est créé par lecture, l'état est
 * donc propre à une lecture) et note les textures qui reviennent `null`. `craftLoader` refuse alors le modèle après l'analyse,
 * libère ce qui a été créé, et laisse son repli (ou son erreur) faire le reste.
 */
export class MissingTexturesError extends Error {
  constructor(readonly textures: readonly number[]) {
    super(
      `texture${textures.length > 1 ? 's' : ''} illisible${textures.length > 1 ? 's' : ''} : ${textures.join(', ')}`
    );
    this.name = 'MissingTexturesError';
  }
}

export interface TextureGuard {
  /** À enregistrer sur le `GLTFLoader` de CETTE lecture. */
  readonly plugin: (parser: GLTFParser) => GLTFLoaderPlugin;
  /** Indices (glTF) des textures revenues sans image, triés. */
  missing(): number[];
}

export function createTextureGuard(): TextureGuard {
  const missing = new Set<number>();
  return {
    plugin: (parser) => {
      const original = parser.loadTextureImage.bind(parser) as (
        textureIndex: number,
        sourceIndex: number,
        loader: THREE.Loader
      ) => Promise<THREE.Texture | null>;
      (
        parser as unknown as { loadTextureImage: typeof original }
      ).loadTextureImage = (textureIndex, sourceIndex, loader) =>
        original(textureIndex, sourceIndex, loader).then((texture) => {
          if (texture === null) missing.add(textureIndex);
          return texture;
        });
      return { name: 'GALAXY_texture_guard' };
    },
    missing: () => [...missing].sort((a, b) => a - b),
  };
}
