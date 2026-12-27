/**
 * Lire un modèle de forme livré depuis le disque, pour les TESTS (jamais dans l'application) : `shapeModels.test.ts` en vérifie
 * l'orientation et le volume, `factProvenance.test.ts` y relit la taille qu'une fiche en tire.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { meshVolume, volumeEquivalentRadius } from '@/core/modelFit';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies, modelPath } from './catalog';

const PUBLIC = resolve(import.meta.dirname, '../../public');

const modelOf = (name: string) =>
  flattenBodies(CELESTIAL_CONFIG).get(name)!.model!;

/** Le fichier d'un niveau livré, édition du modèle comprise. */
export const modelFile = (name: string, quality: string): string =>
  join(PUBLIC, modelPath(name, quality, modelOf(name).edition));

/**
 * Lecteur glTF binaire minimal : la géométrie du PREMIER maillage, telle que le navigateur la
 * recevra. Suffisant pour les fichiers que produit `scripts/decimate-shape-model.mjs`
 * (positions flottantes, indices 16 ou 32 bits), et il échoue bruyamment sur le reste.
 */
export function readGlbGeometry(path: string): {
  positions: Float32Array;
  index: Uint16Array | Uint32Array;
  uv: Float32Array | null;
} {
  const bytes = readFileSync(path);
  if (bytes.toString('ascii', 0, 4) !== 'glTF')
    throw new Error(`${path} : pas un glTF binaire`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const binStart = 20 + jsonLength + 8;
  const view = (accessorIndex: number) => {
    const accessor = gltf.accessors[accessorIndex];
    const bufferView = gltf.bufferViews[accessor.bufferView];
    const offset = binStart + (bufferView.byteOffset ?? 0);
    const slice = bytes.buffer.slice(
      bytes.byteOffset + offset,
      bytes.byteOffset + offset + bufferView.byteLength
    );
    return { accessor, slice };
  };
  const primitive = gltf.meshes[0].primitives[0];
  const position = view(primitive.attributes.POSITION);
  if (position.accessor.componentType !== 5126)
    throw new Error(`${path} : positions non flottantes`);
  const indices = view(primitive.indices);
  const index =
    indices.accessor.componentType === 5125
      ? new Uint32Array(indices.slice)
      : new Uint16Array(indices.slice);
  const texcoord = primitive.attributes.TEXCOORD_0;
  return {
    positions: new Float32Array(position.slice),
    index,
    uv: texcoord === undefined ? null : new Float32Array(view(texcoord).slice),
  };
}

/** Le niveau le plus fin livré : son rayon de même volume, et ses trois dimensions, en kilomètres, de la plus grande à la plus petite. */
export function shapeModelSize(name: string): {
  radiusKm: number;
  sizesKm: [number, number, number];
} {
  const finest = [...modelOf(name).resolutions].sort(
    (a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10)
  )[0]!;
  const { positions, index } = readGlbGeometry(modelFile(name, finest));
  const size = (axis: number): number => {
    let low = Infinity;
    let high = -Infinity;
    for (let i = axis; i < positions.length; i += 3) {
      low = Math.min(low, positions[i]!);
      high = Math.max(high, positions[i]!);
    }
    return high - low;
  };
  return {
    radiusKm: volumeEquivalentRadius(meshVolume(positions, index).volume),
    sizesKm: [size(0), size(1), size(2)].sort((a, b) => b - a) as [
      number,
      number,
      number,
    ],
  };
}
