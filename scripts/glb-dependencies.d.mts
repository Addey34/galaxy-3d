export interface GlbJson {
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  textures?: { source?: number; sampler?: number }[];
  samplers?: unknown[];
  buffers?: { uri?: string; byteLength: number }[];
  materials: Record<string, unknown>[];
  [key: string]: unknown;
}
export interface GlbExternalDependency {
  kind: 'image' | 'buffer';
  index: number;
  uri: string;
}
export function readGlb(input: Uint8Array): {
  json: GlbJson;
  bin: Buffer;
};
export function writeGlb(
  json: Record<string, unknown>,
  bin: Uint8Array | null
): Buffer;
export function glbDependencies(input: Uint8Array): {
  selfContained: boolean;
  external: GlbExternalDependency[];
  texturesAffected: number[];
  images: number;
  textures: number;
};
export function dropExternalTextures(input: Uint8Array): {
  bytes: Buffer;
  removed: { images: string[]; textures: number; references: number } | null;
};
