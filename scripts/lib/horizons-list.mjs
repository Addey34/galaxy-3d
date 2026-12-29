/**
 * LA LISTE DES CORPS D'HORIZONS (`COMMAND='MB'`), et ce qui y est sans être dans Galaxy. Pur : le texte est lu par l'appelant.
 *
 * `inventory:gaps` disait ce qui manque aux mondes PRÉSENTS, jamais lesquels sont ABSENTS : Phœbé, Janus et Puck ont ainsi manqué
 * pendant des mois sans qu'aucun outil ne le dise.
 */

export const HORIZONS_LIST_URL =
  "https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='MB'";

const PLANETS = {
  3: 'earth',
  4: 'mars',
  5: 'jupiter',
  6: 'saturn',
  7: 'uranus',
  8: 'neptune',
  9: 'pluto',
};

/**
 * Les lignes de la table : `{ code, name, designation }`. Les colonnes sont à largeur fixe, un nom long touche la suivante. La réponse
 * annonce leur nombre : une ligne que ce lecteur ne reconnaît pas échoue, elle ne disparaît pas.
 */
export function horizonsRows(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const code = /^ *(-?\d+)(?= {2})/.exec(line)?.[1];
    if (code === undefined) continue;
    rows.push({
      code: Number(code),
      // « (spacecraft) », souvent coupé par la largeur de la colonne.
      name: line
        .slice(11, 46)
        .replace(/ *\([sS][a-z ]*\)? *$/, '')
        .trim(),
      designation: line.slice(46, 59).trim(),
    });
  }
  const announced = Number(/Number of matches = *(\d+)/.exec(text)?.[1]);
  if (rows.length !== announced)
    throw new Error(
      `liste d'Horizons : ${rows.length} lignes lues, ${announced} annoncées`
    );
  return rows;
}

/** Les lunes de planètes : trois chiffres (506, sixième de Jupiter), ou cinq pour celles que l'UAI n'a pas numérotées (55501). */
export function horizonsMoons(rows) {
  return rows.flatMap(({ code, name, designation }) => {
    const digits = String(code);
    const planet = PLANETS[digits[0]];
    const numbered = /^\d{3}$/.test(digits) && !digits.endsWith('99');
    const provisional = /^[5-9]5\d{3}$/.test(digits);
    if (!planet || !(numbered || provisional)) return [];
    // « S2003_J18 » dans la colonne des noms est encore une désignation provisoire.
    const named = name !== '' && !/^S\d{4}_/.test(name);
    return [
      {
        code,
        planet,
        name: named ? name : null,
        designation: named ? designation : designation || name,
      },
    ];
  });
}

/** Les engins : un code négatif. Les étages, impacteurs et capsules y sont aussi, chacun sous son code. */
export const horizonsCraft = (rows) => rows.filter(({ code }) => code < 0);

/** Ce que la liste contient et que `known` (des codes Horizons) n'a pas. */
export function absentFrom(rows, known) {
  const absent = (list) => list.filter(({ code }) => !known.has(code));
  return {
    moons: absent(horizonsMoons(rows)),
    craft: absent(horizonsCraft(rows)),
  };
}
