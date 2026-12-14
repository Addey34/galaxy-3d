import { resolveObjectURL } from 'node:buffer';
import { vi } from 'vitest';

/**
 * DE VRAIS GLB TEXTURÉS POUR LE VRAI `GLTFLoader` (GAL-SPACECRAFT-ASSET-EXCELLENCE-002, consolidation). Pas de parseur simulé :
 * three analyse le fichier, crée ses matériaux, appelle `loadTextureImage` (qui AVALE les erreurs) et son `TextureLoader`.
 * Seul l'élément `<img>` est remplacé (Node n'en a pas) : il décide du sort d'une image d'après ses premiers octets.
 *
 *   GWEB  une image WebP lisible        GPNG  une image PNG lisible        BAD!  une image illisible
 */
export type Mark = 'GWEB' | 'GPNG' | 'BAD!';

/** Un glTF binaire : un triangle, un matériau à DEUX textures (couleur, émissive). */
export function texturedGlb(options: {
  /** `original` : WebP avec repli PNG, sans extension requise ; `lean` : WebP seul, extension requise. */
  kind: 'original' | 'lean';
  /** Octets de chaque image, dans l'ordre des textures (couleur, émissive). */
  webp: [Mark, Mark];
  png?: [Mark, Mark];
}): ArrayBuffer {
  const marks: Mark[] =
    options.kind === 'original'
      ? [options.png![0], options.webp[0], options.png![1], options.webp[1]]
      : [options.webp[0], options.webp[1]];
  const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 0, 1]);
  const parts: Uint8Array[] = [
    new Uint8Array(triangle.buffer),
    new Uint8Array(uv.buffer),
    ...marks.map((m) => new TextEncoder().encode(`${m}....`)),
  ];
  const offsets: number[] = [];
  let at = 0;
  for (const p of parts) {
    offsets.push(at);
    at += p.byteLength;
  }
  const bin = new Uint8Array(at);
  parts.forEach((p, i) => bin.set(p, offsets[i]));
  const images = marks.map((m, i) => ({
    bufferView: 2 + i,
    mimeType:
      options.kind === 'original' && i % 2 === 0 ? 'image/png' : 'image/webp',
  }));
  const textures =
    options.kind === 'original'
      ? [
          { source: 0, extensions: { EXT_texture_webp: { source: 1 } } },
          { source: 2, extensions: { EXT_texture_webp: { source: 3 } } },
        ]
      : [
          { extensions: { EXT_texture_webp: { source: 0 } } },
          { extensions: { EXT_texture_webp: { source: 1 } } },
        ];
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['EXT_texture_webp'],
    ...(options.kind === 'lean'
      ? { extensionsRequired: ['EXT_texture_webp'] }
      : {}),
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 },
        ],
      },
    ],
    materials: [
      {
        pbrMetallicRoughness: { baseColorTexture: { index: 0 } },
        emissiveTexture: { index: 1 },
      },
    ],
    textures,
    images,
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: offsets[0], byteLength: parts[0]!.byteLength },
      { buffer: 0, byteOffset: offsets[1], byteLength: parts[1]!.byteLength },
      ...marks.map((_, i) => ({
        buffer: 0,
        byteOffset: offsets[2 + i],
        byteLength: parts[2 + i]!.byteLength,
      })),
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = (jsonBytes.length + 3) & ~3;
  const binLength = (bin.byteLength + 3) & ~3;
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(jsonBytes, 20);
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true);
  bytes.set(bin, 28 + jsonLength);
  return out;
}

export interface FakeImage {
  mark: Mark | null;
  closed: boolean;
}
export interface ImageWorld {
  /** Toutes les images créées par les `TextureLoader`, dans l'ordre. */
  images: FakeImage[];
  /** Marques réellement DÉCODÉES avec succès (donc lues par three), dans l'ordre. */
  decoded: Mark[];
  /** Retient les décodages jusqu'à `release()` (annulation pendant le décodage). */
  hold(): void;
  release(): void;
}

/** Remplace `document.createElementNS('img')` : une image qui se décide d'après ses octets. */
export function stubImageElements(): ImageWorld {
  const world: ImageWorld = {
    images: [],
    decoded: [],
    hold: () => {
      held = true;
    },
    release: () => {
      held = false;
      for (const run of pending.splice(0)) run();
    },
  };
  let held = false;
  const pending: Array<() => void> = [];
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('document', {
    createElementNS: () => {
      const listeners: Record<string, Array<() => void>> = {};
      const record: FakeImage = { mark: null, closed: false };
      world.images.push(record);
      const image = {
        width: 1,
        height: 1,
        addEventListener: (type: string, fn: () => void) => {
          (listeners[type] ??= []).push(fn);
        },
        removeEventListener: () => undefined,
        close: () => {
          record.closed = true;
        },
        set src(url: string) {
          const blob = resolveObjectURL(url);
          void blob?.arrayBuffer().then((buffer) => {
            const mark = new TextDecoder().decode(
              new Uint8Array(buffer).subarray(0, 4)
            ) as Mark;
            record.mark = mark;
            const settle = (): void => {
              if (mark === 'BAD!')
                listeners['error']?.forEach((f) => f.call(image));
              else {
                world.decoded.push(mark);
                listeners['load']?.forEach((f) => f.call(image));
              }
            };
            if (held) pending.push(settle);
            else settle();
          });
        },
      };
      return image;
    },
  });
  return world;
}
