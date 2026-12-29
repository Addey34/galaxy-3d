export interface ManifestEntry {
  readonly file: string;
  readonly segmentOf?: string;
  readonly center?: string;
}
export interface EphemerisManifest {
  readonly bodies: Record<string, ManifestEntry>;
}
export const STARTUP_MANIFEST: string;
export function lateWorldIds(root?: string): Set<string>;
export function lateOwner(
  name: string,
  entry: ManifestEntry,
  late: ReadonlySet<string>
): string | null;
export function startupManifest<T extends EphemerisManifest>(
  manifest: T,
  late: ReadonlySet<string>
): T;
export function refreshStartupManifest(
  directory?: string,
  late?: ReadonlySet<string>
): void;
