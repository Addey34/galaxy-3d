import type { Texture } from 'three';
import type {
  GLTFLoaderPlugin,
  GLTFParser,
} from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * LA TEXTURE WEBP D'UN MODÈLE D'ENGIN, SELON CE QUE LE NAVIGATEUR DÉCODE (GAL-SPACECRAFT-ASSET-EXCELLENCE-002).
 *
 * Constat dans three 0.176 : `GLTFTextureWebPExtension` ne sonde plus le navigateur. Quand une texture porte
 * `EXT_texture_webp`, il charge TOUJOURS l'image WebP et ignore le repli PNG (`texture.source`) que la NASA a écrit à côté.
 * Les cinq originaux à repli (Cassini, Hubble, Aqua, Parker, Rosetta) n'étaient donc « compatibles » qu'en apparence : sans
 * décodeur WebP, la texture n'aurait pas chargé. Ce plugin REMPLACE l'extension de three (même nom, le dernier enregistré gagne) :
 *   - le navigateur décode le WebP (verdict de `core/webpSupport`) : comme three, l'image WebP ;
 *   - sinon : le repli PNG de l'original. Une variante légère, qui n'en porte pas, échoue ici explicitement : le chargeur
 *     de modèles ne la demande jamais à un tel navigateur (`craftLoader`), et retombe sur l'original si elle l'était quand même.
 */
export function webpTexturePlugin(
  webpDecodes: boolean
): (parser: GLTFParser) => GLTFLoaderPlugin {
  return (parser) => ({
    name: 'EXT_texture_webp',
    loadTexture(textureIndex: number): Promise<Texture> | null {
      const definition = parser.json.textures?.[textureIndex];
      const extension = definition?.extensions?.['EXT_texture_webp'] as
        { source: number } | undefined;
      if (!extension) return null;
      if (webpDecodes)
        return parser.loadTextureImage(
          textureIndex,
          extension.source,
          parser.textureLoader
        );
      if (definition?.source === undefined)
        return Promise.reject(
          new Error(
            `texture ${textureIndex} : WebP sans repli PNG et navigateur sans décodeur WebP`
          )
        );
      return parser.loadTextureImage(
        textureIndex,
        definition.source,
        parser.textureLoader
      );
    },
  });
}
