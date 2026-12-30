/**
 * `/methodology`, section « Les pôles » : pourquoi le sol y change de grille, et ce que la calotte montre. Les distances et les finesses sont
 * lues dans les fiches (`registry/products/polarcaps/`) et dans les manifestes du cuiseur. Module PUR.
 */
import {
  type DocLocale,
  type DocText,
  docSection,
  formatExact,
} from './documentPage';

/** Ce que les pages lisent d'une calotte : sa fiche, et les mesures de son manifeste. */
export interface PolarCapProvenance {
  id: string;
  body: string;
  pole: 'north' | 'south';
  imageTitle: string;
  imageUrl: string;
  imageMetres: number;
  reliefTitle: string;
  reliefUrl: string;
  reliefMetres: number;
  /** Jusqu'où va ce relief le plus fin, en km du pôle. */
  finestWithinKm: number;
  fadeFromKm: number;
  fadeToKm: number;
  tiles: number;
  bytes: number;
  servedBy: string;
}

export interface PolarManifestSummary {
  tileOrigin: string;
  grid: { pole: 'north' | 'south'; rootSpanKm: number };
  levels: { level: number; withinKm: number; stepM: number }[];
  tiles: number;
  bytes: number;
}

export function polarCapProvenance(
  product: {
    id: string;
    body: string;
    innerRadiusKm: number;
    outerRadiusKm: number;
    imagery: { title: string; tileSizePx: number; maxLevel: number };
    relief: { title: string };
    links: readonly { rel: string; href: string }[];
  },
  manifest: PolarManifestSummary
): PolarCapProvenance {
  const finest = manifest.levels.reduce((a, b) => (b.stepM < a.stepM ? b : a));
  return {
    id: product.id,
    body: product.body,
    pole: manifest.grid.pole,
    imageTitle: product.imagery.title,
    imageUrl: product.links.find((l) => l.rel === 'describedby')!.href,
    imageMetres:
      (manifest.grid.rootSpanKm * 1000) /
      2 ** product.imagery.maxLevel /
      product.imagery.tileSizePx,
    reliefTitle: product.relief.title,
    reliefUrl: product.links.find((l) => l.rel === 'via')!.href,
    reliefMetres: finest.stepM,
    finestWithinKm: finest.withinKm,
    fadeFromKm: product.innerRadiusKm,
    fadeToKm: product.outerRadiusKm,
    tiles: manifest.tiles,
    bytes: manifest.bytes,
    servedBy: new URL(manifest.tileOrigin).host,
  };
}

export function polarSection(
  caps: readonly PolarCapProvenance[],
  locale: DocLocale
): string {
  if (caps.length === 0) return '';
  const L = (text: DocText): string => text[locale];
  const n = (value: number): string => formatExact(value, locale);
  const from = n(Math.min(...caps.map((cap) => cap.fadeFromKm)));
  const to = n(Math.max(...caps.map((cap) => cap.fadeToKm)));
  const image = n(Math.round(Math.max(...caps.map((cap) => cap.imageMetres))));
  const relief = n(
    Math.round(Math.max(...caps.map((cap) => cap.reliefMetres)))
  );
  const within = n(Math.min(...caps.map((cap) => cap.finestWithinKm)));

  return docSection(
    'polar-caps',
    L({
      en: 'The poles of the Moon',
      fr: 'Les pôles de la Lune',
      es: 'Los polos de la Luna',
      'pt-BR': 'Os polos da Lua',
    }),
    `<p>${L({
      en: `Maps of a whole globe are cut along meridians, and the meridians meet at the poles: close to a pole, each tile becomes a sliver and the ground turns into streaks. Within ${to} km of a pole of the Moon, Galaxy therefore changes maps. It uses the mosaics and the measured heights that are published in polar projection, seen from above the pole, whose tiles stay square. Between ${from} and ${to} km from the pole, this map fades out over that of the globe.`,
      fr: `Les cartes d’un globe entier se découpent le long des méridiens, et les méridiens se rejoignent aux pôles : tout près, chaque carreau devient une lamelle et le sol se change en stries. À moins de ${to} km d’un pôle de la Lune, Galaxy change donc de carte. Elle prend les mosaïques et les altitudes mesurées publiées en projection polaire, vues d’au-dessus du pôle, dont les carreaux restent carrés. Entre ${from} et ${to} km du pôle, cette carte s’efface sur celle du globe.`,
      es: `Los mapas de un globo entero se cortan a lo largo de los meridianos, y los meridianos se juntan en los polos: muy cerca, cada tesela se vuelve una lámina y el suelo se convierte en estrías. A menos de ${to} km de un polo de la Luna, Galaxy cambia por eso de mapa. Usa los mosaicos y las altitudes medidas publicados en proyección polar, vistos desde encima del polo, cuyas teselas siguen siendo cuadradas. Entre ${from} y ${to} km del polo, este mapa se desvanece sobre el del globo.`,
      'pt-BR': `Os mapas de um globo inteiro são cortados ao longo dos meridianos, e os meridianos se encontram nos polos: bem perto, cada bloco vira uma lâmina e o solo se transforma em estrias. A menos de ${to} km de um polo da Lua, a Galaxy troca então de mapa. Ela usa os mosaicos e as altitudes medidas publicados em projeção polar, vistos de cima do polo, cujos blocos continuam quadrados. Entre ${from} e ${to} km do polo, esse mapa se desfaz sobre o do globo.`,
    })}</p><p>${L({
      en: `The image goes down to ${image} m per pixel, and the relief to ${relief} m between two heights within ${within} km of the pole. The image is an average of many photographs taken under different suns, so its own shadows are softened, but crater floors that never see the Sun stay dark in it. Its overall brightness is raised to that of the globe's map, and near the edge it is matched to it place by place, so that the join does not show. The shadows on screen are computed for the date of the scene.`,
      fr: `L’image descend à ${image} m par pixel, et le relief à ${relief} m entre deux altitudes à moins de ${within} km du pôle. L’image est la moyenne de nombreuses photos prises sous des soleils différents : ses propres ombres y sont adoucies, mais les fonds de cratères qui ne voient jamais le Soleil y restent sombres. Sa luminosité d’ensemble est relevée à celle de la carte du globe, et près du bord elle s’y accorde lieu par lieu, pour que le raccord ne se voie pas. Les ombres à l’écran sont calculées pour la date de la scène.`,
      es: `La imagen llega a ${image} m por píxel, y el relieve a ${relief} m entre dos altitudes a menos de ${within} km del polo. La imagen es el promedio de muchas fotos tomadas bajo soles distintos: sus propias sombras quedan suavizadas, pero los fondos de cráteres que nunca ven el Sol siguen oscuros. Su brillo general se eleva al del mapa del globo, y cerca del borde se ajusta a él lugar por lugar, para que la unión no se note. Las sombras en pantalla se calculan para la fecha de la escena.`,
      'pt-BR': `A imagem chega a ${image} m por pixel, e o relevo a ${relief} m entre duas altitudes a menos de ${within} km do polo. A imagem é a média de muitas fotos feitas sob sóis diferentes: as suas próprias sombras ficam suavizadas, mas os fundos de crateras que nunca veem o Sol continuam escuros. O seu brilho geral é elevado ao do mapa do globo, e perto da borda ele se ajusta lugar por lugar, para que a emenda não apareça. As sombras na tela são calculadas para a data da cena.`,
    })}</p>`
  );
}
