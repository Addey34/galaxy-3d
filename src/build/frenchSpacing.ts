/**
 * LES ESPACES INSÉCABLES DU FRANÇAIS, posées à la CONSTRUCTION du site.
 *
 * Le français met une espace devant « ; », « : », « ! », « ? », « % » et à l'intérieur des guillemets. Les textes
 * du dépôt sont écrits avec des espaces ordinaires, faciles à relire et à chercher : une ligne pouvait donc
 * COMMENCER par « : » ou « ; » sur un écran étroit, et un nombre se séparer de son unité (mesuré le 2026-12-24 :
 * plus de mille endroits, dictionnaires et fiches confondus). La règle vit ici, une fois, plutôt que dans mille
 * phrases où le caractère serait invisible à la relecture.
 *
 * Module de build (`src/buildOnly.ts`) : le visiteur ne télécharge que le résultat. `vite.config.ts` l'applique
 * aux dictionnaires français et aux fiches servies au navigateur, `src/seo/` aux pages générées. Les tests
 * Vitest passent par le rendu serveur et lisent donc les textes tels qu'ils sont écrits.
 *
 * Une seule espace, U+00A0, partout : la fine insécable (U+202F) que l'usage soigné met devant « ; ! ? » manque à
 * une partie des polices de repli, où elle s'affiche en carré.
 */
const NBSP = '\u00a0';

/** Les unités qui suivent un nombre dans nos textes, relevées dans les fiches et les dictionnaires. */
const UNITS =
  'km|m|cm|mm|µm|nm|kg|g|K|°C|°F|UA|pc|kpc|al|bars?|hPa|Pa|s|min|h|Mo|Go|px|UTC|TU|GMT';

const BEFORE_MARK = / (?=[;:!?»%])/g;
const AFTER_OPENING = /« /g;
/** Les groupes de trois chiffres d'un même nombre : « 11 638 ». */
const DIGIT_GROUPS = /\b\d{1,3}(?: \d{3})+\b/g;
/** Un nombre, ou l'emplacement d'un nombre dans un gabarit (« {distance} km »), puis son unité. */
const BEFORE_UNIT = new RegExp(
  `([\\d}]) (?=(?:${UNITS})(?![\\p{L}\\p{N}’]))`,
  'gu'
);

export function frenchSpacing(text: string): string {
  return text
    .replace(BEFORE_MARK, NBSP)
    .replace(AFTER_OPENING, `«${NBSP}`)
    .replace(DIGIT_GROUPS, (n) => n.replace(/ /g, NBSP))
    .replace(BEFORE_UNIT, `$1${NBSP}`);
}

/**
 * Le même travail sur du HTML : le texte seulement, jamais une balise, un attribut, un script, un style ni du code
 * cité (une commande recopiée avec une espace insécable ne marche plus).
 */
export function frenchSpacingHtml(html: string): string {
  return html.replace(
    /<(script|style|pre|code)\b[\s\S]*?<\/\1>|<[^>]*>|[^<]+/g,
    (part) => (part.startsWith('<') ? part : frenchSpacing(part))
  );
}

/** Les textes rangés sous une clé `fr`, à toute profondeur ; le reste est rendu tel quel. */
export function frenchSpacingIn(value: unknown, inFrench = false): unknown {
  if (typeof value === 'string') return inFrench ? frenchSpacing(value) : value;
  if (Array.isArray(value))
    return value.map((item) => frenchSpacingIn(item, inFrench));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      frenchSpacingIn(item, inFrench || key === 'fr'),
    ])
  );
}

const DICTIONARY = /[\\/]src[\\/]i18n[\\/]dict-(?:card-)?fr\.ts$/;
const FRENCH_MAP = /^\0virtual:registry-text\/(?:catalogue|card)-fr$/;
const DATA = /[\\/]src[\\/](?:registry|config)[\\/].+\.json$/;
const VIRTUAL_DATA = /^\0virtual:/;
/** Le JSON d'un module virtuel, seul sur sa ligne : exporté tel quel, ou déplié ensuite (`rows`). */
const JSON_LINE = /^(export default|const rows =) (.*);$/;

/**
 * Ce que devient un module servi au navigateur, ou `null` s'il ne porte pas de français.
 *
 * Un dictionnaire et une carte de langue sont du texte français de bout en bout : la règle passe sur le source,
 * où aucune syntaxe ne met d'espace devant ces signes (`frenchSpacing.test.ts` le vérifie sur les vrais fichiers).
 * Une fiche ou un module virtuel est du JSON à quatre langues : seules les clés `fr` changent.
 */
export function frenchSpacingModule(code: string, id: string): string | null {
  if (DICTIONARY.test(id) || FRENCH_MAP.test(id)) return frenchSpacing(code);
  if (!code.includes('"fr"')) return null;
  if (DATA.test(id)) return JSON.stringify(frenchSpacingIn(JSON.parse(code)));
  if (!VIRTUAL_DATA.test(id)) return null;
  return code
    .split('\n')
    .map((line) => {
      const [, head, json] = JSON_LINE.exec(line) ?? [];
      return json === undefined
        ? line
        : `${head} ${JSON.stringify(frenchSpacingIn(JSON.parse(json)))};`;
    })
    .join('\n');
}
