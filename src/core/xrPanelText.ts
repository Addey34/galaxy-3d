/**
 * Coupure d'un texte en lignes pour le panneau flottant de la VR (texture de canvas : pas de CSS pour
 * couper). Pure : la largeur est un nombre de caractères, le dessin mesure ensuite ses propres lignes.
 * Un mot plus long qu'une ligne est coupé net plutôt que de déborder.
 */
export function wrapLines(text: string, maxChars: number): string[] {
  const width = Math.max(1, Math.floor(maxChars));
  const out: string[] = [];
  for (const paragraph of text.split(/\n/)) {
    let line = '';
    for (const rawWord of paragraph.split(/\s+/).filter(Boolean)) {
      let word = rawWord;
      while (word.length > width) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, width));
        word = word.slice(width);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += ` ${word}`;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  while (out.length > 1 && out[out.length - 1] === '') out.pop();
  return out;
}

/** Colonnes d'une ligne du panneau de légende (marge pour les lettres larges et les accents). */
export const PANEL_WRAP_CHARS = 46;
/** Lignes que le panneau de légende peut porter (titre à part), pied compris. */
export const PANEL_CAPACITY_LINES = 12;
/** Plancher du corps d'une page : au moins trois lignes de légende, quel que soit le pied. */
export const MIN_BODY_LINES = 3;

/** Les lignes d'un pied (notes de limites, indication de geste), coupées comme le corps. */
export function footerLines(notes: readonly string[]): string[] {
  return notes.flatMap((n) => wrapLines(n, PANEL_WRAP_CHARS));
}

/**
 * Pages d'une légende : le corps est coupé en pages qui, avec la ligne vide et le pied, tiennent dans le
 * panneau. RIEN n'est jamais tronqué : toutes les lignes du corps sont dans exactement une page.
 */
export function paginateCaption(
  caption: string,
  footer: readonly string[]
): string[][] {
  const lines = wrapLines(caption, PANEL_WRAP_CHARS);
  const perPage = Math.max(
    MIN_BODY_LINES,
    PANEL_CAPACITY_LINES - footer.length - (footer.length ? 1 : 0)
  );
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage)
    pages.push(lines.slice(i, i + perPage));
  return pages.length ? pages : [[]];
}
