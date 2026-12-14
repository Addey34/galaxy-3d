export const LEAN_IDS: readonly string[];
export const TRANSFORMATION: string;
/** Les écarts entre un original et sa variante légère (liste vide : conforme). */
export function leanProblems(
  originalBytes: Uint8Array,
  leanBytes: Uint8Array
): Promise<string[]>;
export const PENDING_DIR: string;
/** Le chemin du fichier d'une variante : `public/` une fois publiée, sinon le dossier d'attente. */
export function leanLocation(file: string): string;
