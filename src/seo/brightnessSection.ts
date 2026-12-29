/**
 * `/methodology`, section « La luminosité des surfaces » : la règle de `core/displayAlbedo.ts`
 * et la table que `pnpm textures:albedo` en dérive (`config/displayAlbedo.json`), LUES au build.
 *
 * Aucun nombre ni aucune liste de corps n'est écrit ici : le facteur, les albédos, les gains et
 * les corps hors règle viennent de la table, la raison d'un corps hors règle de son CODE
 * (`DISPLAY_ALBEDO_EXCLUSIONS`), traduit ci-dessous. Une raison nouvelle sans traduction fait
 * échouer le build, au lieu de publier un corps sans explication.
 *
 * Module PUR : données en entrée, HTML en sortie.
 */
import type { CelestialConfig } from '@/types';
import { flattenBodies } from '@/config/catalog';
import {
  DISPLAY_ALBEDO_EXCLUSIONS,
  type DisplayAlbedoExclusionKind,
} from '@/core/displayAlbedo';
import { escapeHtml } from './bodyLandingPage';
import {
  type DocLocale,
  type DocText,
  docSection,
  docTable,
  formatExact,
  formatQuantity,
} from './documentPage';

interface DisplayAlbedoRow {
  body: string;
  /** `texture`, `baked`, `plain` ou `excluded` : lu dans un JSON, donc vérifié à l'entrée. */
  rule: string;
  albedo?: number;
  source?: { path: string; url: string };
  /** L'autre corps du couple, quand la source a mesuré les deux ensemble. */
  measuredWith?: string;
  /** L'article qui publie la couleur (B-V, V-R) dont vient la teinte unie, s'il y en a un. */
  colourSource?: { path: string; url: string };
  gain?: number;
  exclusion?: string;
  /** Les deux albédos publiés d'un corps `twoAlbedos`, et le contraste mesuré sur sa carte. */
  albedos?: number[];
  textureFaceContrast?: number;
}

export interface DisplayAlbedoTable {
  luminancePerAlbedo: number;
  rows: readonly DisplayAlbedoRow[];
}

/** Le nom de la source d'un albédo, d'après la section du relevé où il est lu. */
const SOURCE_NAMES: Record<string, string> = {
  nssdca: 'NASA NSSDCA',
  nssdcaSatellites: 'NASA NSSDCA',
  sbdb: 'JPL SBDB',
};

/**
 * Le libellé d'une source : le nom de sa section du relevé, ou, pour un article, son
 * identifiant arXiv LU dans son adresse. `null` pour une source que la page ne sait pas nommer.
 */
function sourceName(source: { path: string; url: string }): string | null {
  const section = source.path.split('.')[0]!;
  if (section === 'articles') {
    // Un article d'avant 2007 porte son domaine : « astro-ph/0005050 ».
    const arxiv = source.url.match(
      /^https:\/\/arxiv\.org\/abs\/([\d.]+|[a-z-]+\/\d{7})$/
    )?.[1];
    const pmc = pubMedCentralId(source.url);
    if (arxiv) return `arXiv:${arxiv}`;
    // Une page de l'éditeur (IOP) porte le DOI dans son adresse.
    const doi = source.url.match(/\/article\/(10\.\d{4,}\/.+)$/)?.[1];
    return doi ? `doi:${doi}` : pmc && `PubMed Central ${pmc}`;
  }
  return SOURCE_NAMES[section] ?? null;
}

/** L'article que le relevé lit par l'interface du NCBI : son identifiant, que porte aussi sa page lisible. */
const pubMedCentralId = (url: string): string | null => {
  const id = url.match(/\/efetch\.fcgi\?db=pmc&id=(\d+)&/)?.[1];
  return id ? `PMC${id}` : null;
};

/** L'adresse à donner au lecteur : la page de l'article, jamais l'interface pour machines. */
function sourceHref(source: { url: string }): string {
  const pmc = pubMedCentralId(source.url);
  return pmc ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmc}/` : source.url;
}

const EXCLUSION_TEXT: Record<DisplayAlbedoExclusionKind, DocText> = {
  notLit: {
    en: 'not a lit surface',
    fr: 'pas une surface éclairée',
    es: 'no es una superficie iluminada',
    'pt-BR': 'não é uma superfície iluminada',
  },
  atmosphere: {
    en: 'an atmosphere, whose published albedo is that of the whole disc, clouds and haze included, not that of the surface the texture shows',
    fr: 'une atmosphère, dont l’albédo publié est celui du disque entier, nuages et brumes compris, pas celui de la surface que montre la texture',
    es: 'una atmósfera, cuyo albedo publicado es el del disco entero, nubes y brumas incluidas, no el de la superficie que muestra la textura',
    'pt-BR':
      'uma atmosfera, cujo albedo publicado é o do disco inteiro, nuvens e névoas incluídas, não o da superfície que a textura mostra',
  },
  twoAlbedos: {
    en: 'the source publishes two albedos, and no single number describes the body',
    fr: 'la source publie deux albédos, et aucun nombre unique ne décrit le corps',
    es: 'la fuente publica dos albedos, y ningún número único describe el cuerpo',
    'pt-BR':
      'a fonte publica dois albedos, e nenhum número único descreve o corpo',
  },
  noAlbedo: {
    en: 'no geometric albedo in the sources Galaxy reads yet, so the body keeps the brightness of its map',
    fr: 'aucun albédo géométrique dans les sources que Galaxy lit encore, donc le corps garde la luminosité de sa carte',
    es: 'ningún albedo geométrico en las fuentes que Galaxy lee todavía, así que el cuerpo conserva el brillo de su mapa',
    'pt-BR':
      'nenhum albedo geométrico nas fontes que a Galaxy lê ainda, então o corpo mantém o brilho do seu mapa',
  },
  noColour: {
    en: 'neither a map nor a geometric albedo in the sources Galaxy reads, so the body is drawn in the plain tint of its record',
    fr: 'ni carte ni albédo géométrique dans les sources que Galaxy lit, donc le corps est dessiné dans la teinte unie de sa fiche',
    es: 'ni mapa ni albedo geométrico en las fuentes que Galaxy lee, así que el cuerpo se dibuja con el tono uniforme de su ficha',
    'pt-BR':
      'nem mapa nem albedo geométrico nas fontes que a Galaxy lê, então o corpo é desenhado no tom uniforme da sua ficha',
  },
};

const isExclusion = (kind: unknown): kind is DisplayAlbedoExclusionKind =>
  (DISPLAY_ALBEDO_EXCLUSIONS as readonly unknown[]).includes(kind);

/** Refuse une table que la page ne saurait pas publier en entier. */
export function assertPublishableAlbedoTable(table: DisplayAlbedoTable): void {
  for (const row of table.rows) {
    if (!['texture', 'baked', 'plain', 'excluded'].includes(row.rule))
      throw new Error(`luminosité : ${row.body}, règle inconnue (${row.rule})`);
    if (row.rule === 'excluded' && !isExclusion(row.exclusion))
      throw new Error(
        `luminosité : ${row.body} hors règle sans code de raison connu (${String(row.exclusion)})`
      );
    if (
      row.exclusion === 'twoAlbedos' &&
      (row.albedos?.length !== 2 || row.textureFaceContrast === undefined)
    )
      throw new Error(`luminosité : ${row.body} sans ses deux albédos mesurés`);
    if (row.rule !== 'excluded' && row.gain === undefined)
      throw new Error(`luminosité : ${row.body} sans gain`);
    if ((row.rule === 'texture' || row.rule === 'plain') && !row.source)
      throw new Error(`luminosité : ${row.body} sans source d'albédo`);
    if (row.colourSource && sourceName(row.colourSource) === null)
      throw new Error(
        `luminosité : source de couleur sans nom publiable (${row.colourSource.path})`
      );
    if (row.source && sourceName(row.source) === null)
      throw new Error(
        `luminosité : source d'albédo sans nom publiable (${row.source.path})`
      );
  }
}

export function brightnessSection(
  table: DisplayAlbedoTable,
  config: CelestialConfig,
  locale: DocLocale,
  name: (body: string, locale: DocLocale) => string
): string {
  assertPublishableAlbedoTable(table);
  const L = (text: DocText): string => text[locale];
  const bodies = flattenBodies(config);
  const n = (value: number): string => formatQuantity(value, locale);
  const factor = formatExact(table.luminancePerAlbedo, locale);
  const following = table.rows.filter((r) => r.rule !== 'excluded');
  const baked = following.filter((r) => r.rule === 'baked');

  const methodLabel = (r: DisplayAlbedoRow): string =>
    r.rule === 'texture'
      ? L({
          en: 'texture measured',
          fr: 'texture mesurée',
          es: 'textura medida',
          'pt-BR': 'textura medida',
        })
      : r.rule === 'plain' && r.colourSource
        ? `${L({
            en: 'one flat tone, colour measured from Earth',
            fr: 'teinte unie, couleur mesurée depuis la Terre',
            es: 'tono uniforme, color medido desde la Tierra',
            'pt-BR': 'tom uniforme, cor medida a partir da Terra',
          })} (<a href="${escapeHtml(sourceHref(r.colourSource))}">${escapeHtml(sourceName(r.colourSource)!)}</a>)`
        : r.rule === 'plain'
          ? L({
              en: 'plain grey, no map',
              fr: 'gris uni, sans carte',
              es: 'gris uniforme, sin mapa',
              'pt-BR': 'cinza uniforme, sem mapa',
            })
          : L({
              en: 'colour baked into the shape model',
              fr: 'couleur cuite dans le modèle de forme',
              es: 'color horneado en el modelo de forma',
              'pt-BR': 'cor gravada no modelo de forma',
            });
  const sourceCell = (r: DisplayAlbedoRow): string => {
    if (r.source) {
      const link = `<a href="${escapeHtml(sourceHref(r.source))}">${escapeHtml(sourceName(r.source)!)}</a>`;
      if (!r.measuredWith) return link;
      const other = escapeHtml(name(r.measuredWith, locale));
      return `${link} (${L({
        en: `measured together with ${other}`,
        fr: `mesuré avec ${other}`,
        es: `medido junto con ${other}`,
        'pt-BR': `medido junto com ${other}`,
      })})`;
    }
    return escapeHtml(bodies.get(r.body)?.model?.albedoSource ?? '');
  };

  const rows = following.map((r) => [
    escapeHtml(name(r.body, locale)),
    methodLabel(r),
    sourceCell(r),
    formatExact(r.albedo!, locale),
    n(r.gain!),
  ]);

  // La voûte étoilée est une ligne de la table, pas un corps qu'un lecteur chercherait ici.
  /** Pour un corps à deux albédos : le rapport publié et celui que porte sa carte, MESURÉ. */
  const faceMeasure = (r: DisplayAlbedoRow): string => {
    const [a, b] = r.albedos!;
    const low = formatExact(Math.min(a!, b!), locale);
    const high = formatExact(Math.max(a!, b!), locale);
    const ratio = n(Math.max(a!, b!) / Math.min(a!, b!));
    const measured = n(r.textureFaceContrast!);
    const who = escapeHtml(name(r.body, locale));
    return ` ${L({
      en: `For ${who}, ${low} and ${high}, a ratio of ${ratio} between its faces, while its shipped map, measured between its brightest and darkest 60° of longitude, carries only ${measured}: a single gain cannot give each face its albedo, and no global map found so far publishes that contrast as albedo.`,
      fr: `Pour ${who}, ${low} et ${high}, soit un rapport de ${ratio} entre ses faces, alors que sa carte livrée, mesurée entre ses 60° de longitude les plus clairs et les plus sombres, n’en porte que ${measured} : un gain unique ne peut pas donner à chaque face son albédo, et aucune carte globale trouvée à ce jour ne publie ce contraste comme un albédo.`,
      es: `Para ${who}, ${low} y ${high}, una razón de ${ratio} entre sus caras, mientras que su mapa entregado, medido entre sus 60° de longitud más claros y más oscuros, solo tiene ${measured}: una ganancia única no puede dar a cada cara su albedo, y ningún mapa global encontrado hasta ahora publica ese contraste como albedo.`,
      'pt-BR': `Para ${who}, ${low} e ${high}, uma razão de ${ratio} entre as suas faces, enquanto o seu mapa entregue, medido entre os seus 60° de longitude mais claros e mais escuros, tem apenas ${measured}: um ganho único não pode dar a cada face o seu albedo, e nenhum mapa global encontrado até agora publica esse contraste como albedo.`,
    })}`;
  };

  const excluded = DISPLAY_ALBEDO_EXCLUSIONS.map((kind) => {
    const members = table.rows.filter(
      (r) =>
        r.rule === 'excluded' &&
        r.exclusion === kind &&
        bodies.get(r.body)?.kind !== 'skybox'
    );
    const names = members.map((r) => escapeHtml(name(r.body, locale)));
    const measures =
      kind === 'twoAlbedos' ? members.map(faceMeasure).join('') : '';
    return names.length === 0
      ? ''
      : `<li data-exclusion="${kind}"><strong>${names.join(', ')}</strong>${L({ en: ':', fr: ' :', es: ':', 'pt-BR': ':' })} ${L(EXCLUSION_TEXT[kind])}.${measures}</li>`;
  }).join('');

  return docSection(
    'brightness',
    L({
      en: 'Surface brightness',
      fr: 'La luminosité des surfaces',
      es: 'El brillo de las superficies',
      'pt-BR': 'O brilho das superfícies',
    }),
    `<p>${L({
      en: `A surface is shown as bright as its published geometric albedo: the mean linear luminance of the rendered surface, texture times a gain, is ${factor} times that albedo. Without this rule each map would keep the brightness its publisher chose, and a bright icy moon could look darker than a dark one. The gain is applied when rendering, not to the files: no texture is re-encoded, and the brightest highlights are compressed by the tone mapping rather than clipped. The share images of the body pages use the same gain, except for a body drawn in plain grey, whose image keeps the tint of its record.`,
      fr: `Une surface est affichée aussi claire que son albédo géométrique publié : la luminance linéaire moyenne de la surface rendue, texture multipliée par un gain, vaut ${factor} fois cet albédo. Sans cette règle, chaque carte garderait la luminosité choisie par son éditeur, et une lune de glace très claire pourrait paraître plus sombre qu’une lune sombre. Le gain s’applique au rendu, pas aux fichiers : aucune texture n’est réencodée, et les plus hautes lumières sont comprimées par le mappage des tons plutôt qu’écrêtées. Les vignettes de partage des pages de corps appliquent le même gain, sauf pour un corps dessiné en gris uni, dont la vignette garde la teinte de sa fiche.`,
      es: `Una superficie se muestra tan clara como su albedo geométrico publicado: la luminancia lineal media de la superficie renderizada, textura multiplicada por una ganancia, vale ${factor} veces ese albedo. Sin esta regla, cada mapa conservaría el brillo que eligió su editor, y una luna de hielo muy clara podría parecer más oscura que una luna oscura. La ganancia se aplica al renderizar, no a los archivos: ninguna textura se recodifica, y las luces más altas se comprimen con el mapeo de tonos en lugar de recortarse. Las imágenes para compartir de las páginas de cuerpos aplican la misma ganancia, salvo para un cuerpo dibujado en gris uniforme, cuya imagen conserva el tono de su ficha.`,
      'pt-BR': `Uma superfície é mostrada tão clara quanto o seu albedo geométrico publicado: a luminância linear média da superfície renderizada, textura multiplicada por um ganho, vale ${factor} vezes esse albedo. Sem essa regra, cada mapa manteria o brilho escolhido pelo seu editor, e uma lua de gelo muito clara poderia parecer mais escura que uma lua escura. O ganho é aplicado na renderização, não nos arquivos: nenhuma textura é recodificada, e as luzes mais altas são comprimidas pelo mapeamento de tons em vez de cortadas. As imagens de compartilhamento das páginas de corpos aplicam o mesmo ganho, exceto para um corpo desenhado em cinza uniforme, cuja imagem mantém o tom da sua ficha.`,
    })}</p><p>${L({
      en: `For a textured body the gain is the published albedo times ${factor}, divided by the mean luminance measured on its shipped texture, weighted by area. ${baked.length} bodies drawn from a shape model without a texture carry a colour already baked at their own published albedo, so they share one gain. A check re-measures every shipped texture against this table.`,
      fr: `Pour un corps texturé, le gain est l’albédo publié multiplié par ${factor}, divisé par la luminance moyenne mesurée sur sa texture livrée, pondérée par l’aire. ${baked.length} corps dessinés par un modèle de forme sans texture portent une couleur déjà cuite à leur propre albédo publié, et partagent donc un même gain. Une vérification remesure chaque texture livrée contre cette table.`,
      es: `Para un cuerpo con textura, la ganancia es el albedo publicado multiplicado por ${factor}, dividido por la luminancia media medida en su textura entregada, ponderada por el área. ${baked.length} cuerpos dibujados con un modelo de forma sin textura llevan un color ya horneado a su propio albedo publicado, y comparten por tanto una misma ganancia. Una comprobación vuelve a medir cada textura entregada contra esta tabla.`,
      'pt-BR': `Para um corpo com textura, o ganho é o albedo publicado multiplicado por ${factor}, dividido pela luminância média medida na sua textura entregue, ponderada pela área. ${baked.length} corpos desenhados por um modelo de forma sem textura carregam uma cor já gravada no seu próprio albedo publicado, e compartilham portanto um mesmo ganho. Uma verificação mede de novo cada textura entregue contra esta tabela.`,
    })}</p>${docTable(
      L({
        en: 'Bodies that follow the rule',
        fr: 'Corps qui suivent la règle',
        es: 'Cuerpos que siguen la regla',
        'pt-BR': 'Corpos que seguem a regra',
      }),
      [
        L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
        L({ en: 'Method', fr: 'Méthode', es: 'Método', 'pt-BR': 'Método' }),
        L({
          en: 'Albedo source',
          fr: 'Source de l’albédo',
          es: 'Fuente del albedo',
          'pt-BR': 'Fonte do albedo',
        }),
        L({
          en: 'Geometric albedo',
          fr: 'Albédo géométrique',
          es: 'Albedo geométrico',
          'pt-BR': 'Albedo geométrico',
        }),
        L({ en: 'Gain', fr: 'Gain', es: 'Ganancia', 'pt-BR': 'Ganho' }),
      ],
      rows,
      3
    )}<p>${L({
      en: 'The other bodies are not adjusted, for the reason written next to them:',
      fr: 'Les autres corps ne sont pas ajustés, pour la raison écrite à côté d’eux :',
      es: 'Los demás cuerpos no se ajustan, por la razón escrita a su lado:',
      'pt-BR':
        'Os outros corpos não são ajustados, pela razão escrita ao lado deles:',
    })}</p><ul class="doc-list">${excluded}</ul>`
  );
}
