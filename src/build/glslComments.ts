/**
 * LES COMMENTAIRES GLSL NE VOYAGENT PAS (ligne 45.10, 2026-10-11).
 *
 * Les shaders vivent dans des gabarits JavaScript, et le minifieur ne touche JAMAIS au contenu
 * d'une chaîne : leurs commentaires, en français et souvent longs (ils portent la mesure qui a
 * décidé chaque ligne), partaient donc tels quels chez chaque visiteur. Mesuré sur le build du
 * 2026-10-11 : 13 832 octets de commentaires et 4 475 d'indentation dans le seul morceau
 * d'entrée, alors que la marge du budget JavaScript du démarrage était de 112 octets.
 *
 * Ce module les retire du SOURCE, avant la compilation, dans les gabarits qui contiennent du
 * GLSL et dans eux seuls. Trois règles le rendent sûr :
 *   - il ne touche qu'au texte littéral d'un gabarit, jamais à une expression `${…}` ;
 *   - un commentaire qui court jusqu'à une expression (pas de fin de ligne avant `${`) est
 *     LAISSÉ : le retirer collerait la valeur de l'expression au code GLSL ;
 *   - chaque fin de ligne est GARDÉE, donc les numéros de ligne du fichier ne bougent pas (les
 *     traces de pile du serveur de dev restent justes).
 *
 * Le greffon (`vite.config.ts`, `stripGlslComments`) l'applique AUSSI en dev, pour que la suite
 * e2e compile les shaders transformés : un défaut ici se verrait dans un vrai navigateur.
 */
import ts from 'typescript';

/**
 * Ce qui fait d'un gabarit un shader : un mot que seul le GLSL emploie, une directive de
 * préprocesseur, ou une déclaration typée GLSL.
 *
 * SUPERSEDED (GAL-PRODUCT-MATURITY-002) : `#include`, `#ifdef` et `#define` étaient dans le
 * groupe précédé de `\b`, qui ne peut jamais se trouver devant un `#` : ces gabarits
 * d'injection (`.replace('#include <…>', …)`) gardaient donc tous leurs commentaires, environ
 * 4 Ko du démarrage.
 */
const GLSL_MARKER =
  /\b(uniform|varying|gl_FragColor|gl_Position|precision\s+(high|medium|low)p|vec[234]\s*\()|#(include|ifdef|ifndef|define)\b|\b(float|vec[234]|mat[34])\s+\w+\s*=/;

/** Le texte brut d'une pièce de gabarit, et sa position dans le fichier. */
interface Piece {
  readonly start: number;
  readonly raw: string;
}

function piecesOf(node: ts.Node, sf: ts.SourceFile): Piece[] | null {
  const piece = (literal: ts.TemplateLiteralLikeNode): Piece => ({
    // Après le délimiteur ouvrant : « ` » pour une tête, « } » pour un milieu ou une queue.
    start: literal.getStart(sf) + 1,
    raw: literal.rawText ?? '',
  });
  if (ts.isNoSubstitutionTemplateLiteral(node)) return [piece(node)];
  if (ts.isTemplateExpression(node))
    return [
      piece(node.head),
      ...node.templateSpans.map((s) => piece(s.literal)),
    ];
  return null;
}

/** Le texte d'une pièce, commentaires et indentation retirés, fins de ligne gardées. */
export function stripPiece(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    // `://` est une adresse, pas un commentaire : ce garde-fou protège un gabarit non GLSL
    // que le marqueur prendrait pour un shader.
    if (raw.startsWith('//', i) && raw[i - 1] !== ':') {
      const end = raw.indexOf('\n', i);
      // Le commentaire court jusqu'à l'expression suivante : on le laisse entier.
      if (end === -1) {
        out += raw.slice(i);
        break;
      }
      i = end;
      continue;
    }
    if (raw.startsWith('/*', i)) {
      const end = raw.indexOf('*/', i + 2);
      if (end === -1) {
        out += raw.slice(i);
        break;
      }
      // Les fins de ligne du bloc restent, pour la même raison que plus haut.
      out += raw.slice(i, end + 2).replace(/[^\n]/g, '');
      i = end + 2;
      continue;
    }
    out += raw[i];
    i++;
  }
  // Indentation et blancs de fin de ligne : le GLSL n'en a que faire.
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n');
}

/** Le source, débarrassé des commentaires de ses gabarits GLSL ; `null` s'il n'y en a aucun. */
export function stripGlslComments(
  code: string,
  fileName = 'module.ts'
): string | null {
  if (!code.includes('`') || !GLSL_MARKER.test(code)) return null;
  const sf = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true);
  const edits: { start: number; end: number; text: string }[] = [];
  const visit = (node: ts.Node): void => {
    const pieces = piecesOf(node, sf);
    if (pieces && pieces.some((p) => GLSL_MARKER.test(p.raw))) {
      for (const p of pieces) {
        const text = stripPiece(p.raw);
        if (text !== p.raw)
          edits.push({ start: p.start, end: p.start + p.raw.length, text });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (edits.length === 0) return null;
  let out = code;
  for (const e of edits.sort((a, b) => b.start - a.start))
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/**
 * L'INDENTATION DES SHADERS DE THREE ne voyage pas non plus (GAL-PRODUCT-MATURITY-002).
 *
 * Le build de three publie chaque chunk GLSL sur UNE ligne, `var nom = "…\n\t…";` : le minifieur
 * ne touche pas au contenu, et les tabulations partaient telles quelles (environ 4 Ko du morceau
 * `three`). Seules les tabulations qui SUIVENT une fin de ligne sont retirées, dans ces seules
 * constantes quand elles portent du GLSL : aucun jeton, aucune ligne ne change, et les
 * remplacements de chaîne de l'application visent tous des instructions en milieu de ligne.
 * Appliqué au build seul (le serveur de dev sert three prébundlé).
 */
export function stripThreeShaderIndent(code: string): string | null {
  let changed = false;
  const out = code.replace(
    /^((?:var|const) [\w$]+ = ")((?:[^"\\\n]|\\.)*)(";)$/gm,
    (line, head: string, body: string, tail: string) => {
      if (!GLSL_MARKER.test(body)) return line;
      const next = body.replace(/\\n(?:\\t)+/g, '\\n');
      if (next === body) return line;
      changed = true;
      return head + next + tail;
    }
  );
  return changed ? out : null;
}

/** Les matériaux de three que Galaxy ne crée jamais, sous le nom de leurs programmes. `glslComments.test.ts` refuse qu'on s'en serve. */
export const UNUSED_MATERIALS = {
  MeshLambertMaterial: 'lambert',
  MeshMatcapMaterial: 'matcap',
  MeshNormalMaterial: 'normal',
  MeshPhongMaterial: 'phong',
  MeshToonMaterial: 'toon',
} as const;

/**
 * LES PROGRAMMES DE CES MATÉRIAUX NE VOYAGENT PAS (lot 57).
 *
 * three range tous ses programmes dans un objet, `ShaderChunk` : l'élagage n'en retire aucun. Les constantes de ces cinq-là deviennent des
 * chaînes vides. `null` pour un fichier qui ne porte pas `ShaderChunk` ; un programme introuvable LÈVE, car une montée de version de three
 * qui les renomme rendrait le retrait muet.
 */
export function dropUnusedMaterialShaders(code: string): string | null {
  const at = code.indexOf('const ShaderChunk = {');
  if (at < 0) return null;
  const table = code.slice(at, code.indexOf('};', at));
  const names = Object.values(UNUSED_MATERIALS).flatMap((m) => [
    `mesh${m}_vert`,
    `mesh${m}_frag`,
    ...(m === 'matcap' || m === 'normal'
      ? []
      : [`lights_${m}_fragment`, `lights_${m}_pars_fragment`]),
  ]);
  let out = code;
  for (const name of [...names, 'gradientmap_pars_fragment']) {
    const constant = new RegExp(`\\b${name}: ([\\w$]+)`).exec(table)?.[1];
    const before = out;
    if (constant)
      out = out.replace(
        new RegExp(
          `^((?:var|const) ${constant.replaceAll('$', '\\$')} = ")(?:[^"\\\\\\n]|\\\\.)*(";)$`,
          'm'
        ),
        (_line, head: string, tail: string) => head + tail
      );
    if (out === before)
      throw new Error(`three : programme « ${name} » introuvable`);
  }
  return out;
}
