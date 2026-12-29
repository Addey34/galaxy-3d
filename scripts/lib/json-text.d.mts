/** Déclarations de `scripts/lib/json-text.mjs`, pour `src/config/entityScaffold.test.ts`. */
export function spanOf(text: string, path: readonly string[]): [number, number];
export function insertMember(
  text: string,
  path: readonly string[],
  key: string,
  value: string
): string;
export function replaceList(
  text: string,
  path: readonly string[],
  items: readonly string[]
): string;
