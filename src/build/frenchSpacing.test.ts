import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  frenchSpacing,
  frenchSpacingHtml,
  frenchSpacingIn,
  frenchSpacingModule,
} from './frenchSpacing';

/** Les espaces insécables se voient dans les attentes : `~` les représente. */
const shown = (text: string): string => text.replace(/\u00a0/g, '~');

describe('frenchSpacing', () => {
  it('tient les signes doubles, les guillemets et le pour cent', () => {
    expect(shown(frenchSpacing('Où ? Ici : « Éros » ; 4 % !'))).toBe(
      'Où~? Ici~: «~Éros~»~; 4~%~!'
    );
  });

  it('tient un nombre et son unité, écrits ou à remplir', () => {
    expect(shown(frenchSpacing('à 11 638 km, 11 h 55 min, -217 °C'))).toBe(
      'à 11~638~km, 11~h 55~min, -217~°C'
    );
    expect(shown(frenchSpacing('{distance} km · {ly} al'))).toBe(
      '{distance}~km · {ly}~al'
    );
  });

  it('laisse les mots, les années et la ponctuation simple', () => {
    for (const text of [
      '3 météores en 2016 et 2025, puis 5 milliards',
      'Un point. Une virgule, un tiret - et une heure 12:30',
      '12 séries, 4 galaxies, 7 hôtes',
    ])
      expect(frenchSpacing(text)).toBe(text);
  });

  it('ne change rien à la deuxième application', () => {
    const once = frenchSpacing('« 11 638 km » : 4 %');
    expect(frenchSpacing(once)).toBe(once);
  });
});

describe('frenchSpacingHtml', () => {
  it('ne touche ni une balise, ni un attribut, ni du code', () => {
    const html =
      '<p title="a : b">Vu : <code>a ? b : c</code> 5 km</p><style>a { b : c }</style>';
    expect(shown(frenchSpacingHtml(html))).toBe(
      '<p title="a : b">Vu~: <code>a ? b : c</code> 5~km</p><style>a { b : c }</style>'
    );
  });
});

describe('frenchSpacingIn', () => {
  it('ne change que les textes rangés sous `fr`', () => {
    const record = {
      id: 'x : y',
      title: { en: 'A : 5 km', fr: 'A : 5 km' },
      steps: [{ text: { es: 'B ?', fr: ['B ?', 3, null] } }],
    };
    expect(JSON.parse(shown(JSON.stringify(frenchSpacingIn(record))))).toEqual({
      id: 'x : y',
      title: { en: 'A : 5 km', fr: 'A~: 5~km' },
      steps: [{ text: { es: 'B ?', fr: ['B~?', 3, null] } }],
    });
  });
});

describe('frenchSpacingModule', () => {
  const strings = (code: string): string[] => {
    const found: string[] = [];
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node)) found.push(node.text);
      node.forEachChild(visit);
    };
    visit(ts.createSourceFile('d.ts', code, ts.ScriptTarget.Latest));
    return found;
  };

  /**
   * La règle passe sur le SOURCE des dictionnaires : elle ne doit changer que leurs phrases. Le reste du code
   * (sans ses commentaires) est comparé après avoir retiré les chaînes, et chaque chaîne à sa propre version.
   */
  it.each(['dict-fr.ts', 'dict-card-fr.ts'])(
    '%s : les phrases, et elles seules',
    (name) => {
      const file = resolve(__dirname, '../i18n', name);
      const raw = readFileSync(file, 'utf-8');
      const out = frenchSpacingModule(raw, file)!;
      expect(strings(out)).toEqual(strings(raw).map(frenchSpacing));
      expect(strings(out)).not.toEqual(strings(raw));
      const skeleton = (code: string): string => {
        let rest = ts.transpileModule(code, {
          compilerOptions: {
            removeComments: true,
            target: ts.ScriptTarget.ESNext,
          },
        }).outputText;
        for (const text of strings(rest))
          rest = rest.replace(JSON.stringify(text).slice(1, -1), '');
        return rest.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '');
      };
      expect(skeleton(out)).toBe(skeleton(raw));
    }
  );

  it('traite une fiche, une carte de langue et un module virtuel', () => {
    const fiche = JSON.stringify({ t: { en: 'A : b', fr: 'A : b' } });
    expect(
      shown(frenchSpacingModule(fiche, '/src/registry/tours/a.json')!)
    ).toBe('{"t":{"en":"A : b","fr":"A~: b"}}');
    expect(
      shown(
        frenchSpacingModule(
          `export default ${fiche};\nexport const undated = {};`,
          '\0virtual:tour-catalogue'
        )!
      )
    ).toBe(
      'export default {"t":{"en":"A : b","fr":"A~: b"}};\nexport const undated = {};'
    );
    expect(
      shown(
        frenchSpacingModule(
          `const rows = [${fiche}];\nexport{rows as default};`,
          '\0virtual:tour-catalogue'
        )!
      )
    ).toBe(
      'const rows = [{"t":{"en":"A : b","fr":"A~: b"}}];\nexport{rows as default};'
    );
    expect(
      shown(
        frenchSpacingModule(
          'export default {"k1":"A : b"};',
          '\0virtual:registry-text/card-fr'
        )!
      )
    ).toBe('export default {"k1":"A~: b"};');
  });

  it('laisse les autres langues et le reste du code', () => {
    for (const [id, code] of [
      ['/src/i18n/dict-es.ts', "export const es = { a: 'A : b' };"],
      ['\0virtual:registry-text/card-es', 'export default {"k1":"A : b"};'],
      ['/src/ui/tourPlayer.ts', 'const a = { "fr": "A : b" };'],
      ['/public/assets/x.json', '{"fr":"A : b"}'],
    ] as const)
      expect(frenchSpacingModule(code, id)).toBeNull();
  });
});
