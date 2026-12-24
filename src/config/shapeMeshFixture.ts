import { readFileSync } from 'node:fs';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
} from 'three';

/** Le modèle de forme LIVRÉ d'un corps, en km, comme un maillage que `Raycaster` sait couper. Pour les tests seulement. */
export function shapeMesh(path: string): Mesh {
  const bytes = readFileSync(path);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const read = (accessorIndex: number) => {
    const accessor = gltf.accessors[accessorIndex];
    const view = gltf.bufferViews[accessor.bufferView];
    const start =
      bytes.byteOffset + 20 + jsonLength + 8 + (view.byteOffset ?? 0);
    return {
      type: accessor.componentType as number,
      slice: bytes.buffer.slice(start, start + view.byteLength) as ArrayBuffer,
    };
  };
  const primitive = gltf.meshes[0].primitives[0];
  const position = read(primitive.attributes.POSITION);
  const index = read(primitive.indices);
  if (position.type !== 5126)
    throw new Error(`${path} : positions non flottantes`);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(position.slice), 3)
  );
  geometry.setIndex(
    new BufferAttribute(
      index.type === 5125
        ? new Uint32Array(index.slice)
        : new Uint16Array(index.slice),
      1
    )
  );
  return new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
}
