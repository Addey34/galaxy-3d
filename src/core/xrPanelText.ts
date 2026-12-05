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
