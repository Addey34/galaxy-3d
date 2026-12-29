/**
 * AJOUTER À UN JSON SANS LE RÉÉCRIRE. Les cibles et les fiches mêlent des objets sur une ligne et d'autres étalés, et leurs nombres
 * ont une écriture choisie : un aller-retour par `JSON.parse` et `JSON.stringify` les changerait tous pour en ajouter un.
 */

/** Où finit la valeur JSON qui commence en `at` (exclu). */
function endOf(text, at) {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      for (i++; text[i] !== '"'; i++) if (text[i] === '\\') i++;
      if (depth === 0) return i + 1;
    } else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      if (depth === 0) return i;
      if (--depth === 0) return i + 1;
    } else if (c === ',' && depth === 0) return i;
  }
  throw new Error('JSON inachevé');
}

/** L'étendue `[début, fin[` de la valeur à ce chemin de clés. */
export function spanOf(text, path) {
  let at = text.search(/\S/);
  for (const key of path) {
    if (text[at] !== '{') throw new Error(`« ${key} » : pas dans un objet`);
    let i = at + 1;
    for (;;) {
      while (/[\s,]/.test(text[i])) i++;
      if (text[i] === '}') throw new Error(`clé absente : ${path.join('.')}`);
      const keyEnd = endOf(text, i);
      const name = JSON.parse(text.slice(i, keyEnd));
      i = keyEnd;
      while (/[\s:]/.test(text[i])) i++;
      if (name === key) break;
      i = endOf(text, i);
    }
    at = i;
  }
  return [at, endOf(text, at)];
}

/** Ajoute `"key": value` à la fin de l'objet à ce chemin. `value` est du texte JSON ; la clé ne doit pas y être. */
export function insertMember(text, path, key, value) {
  const [from, to] = spanOf(text, path);
  const object = JSON.parse(text.slice(from, to));
  if (key in object) throw new Error(`${path.join('.')}.${key} existe déjà`);
  const line = text.slice(text.lastIndexOf('\n', from) + 1, from);
  const indent = `${/^\s*/.exec(line)[0]}  `;
  const body = text.slice(from, to - 1).trimEnd();
  const comma = Object.keys(object).length > 0 ? ',' : '';
  return `${text.slice(0, from)}${body}${comma}\n${indent}${JSON.stringify(key)}: ${value}\n${indent.slice(2)}}${text.slice(to)}`;
}

/** Remplace la liste de chaînes à ce chemin, un élément par ligne, au même retrait. */
export function replaceList(text, path, items) {
  const [from, to] = spanOf(text, path);
  const line = text.slice(text.lastIndexOf('\n', from) + 1, from);
  const indent = /^\s*/.exec(line)[0];
  const rows = items.map((item) => `${indent}  ${JSON.stringify(item)}`);
  return `${text.slice(0, from)}[\n${rows.join(',\n')}\n${indent}]${text.slice(to)}`;
}
