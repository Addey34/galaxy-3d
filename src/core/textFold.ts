/**
 * Casse et accents pliés, apostrophes et tirets unifiés : « Ōkina », « ʻOumuamua » ou « Rhéa »
 * se trouvent comme on les tape sur un clavier sans accents, et « Phœbé » par « phoebe ».
 */
export function fold(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/œ/gi, 'oe')
      .replace(/æ/gi, 'ae')
      .replace(/ł/gi, 'l')
      .replace(/[\u0300-\u036f]/g, '')
      // Les clics des langues khoïsan (Gǃkúnǁʼhòmdímà) ne sont sur aucun clavier d'ici ; « ! » et « | » sont leur transcription courante.
      .replace(/[ʻʼ’'`´ǀǁǂǃ!|]/g, '')
      // Un point ou une parenthèse : « T. Mayer » se tape « t mayer », « Nöther (Noether) » « noether ».
      .replace(/[-‐‑–_/.()]/g, ' ')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  );
}
