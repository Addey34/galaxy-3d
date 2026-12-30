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
import { escapeHtml } from './bodyLandingPage';

/** Ce que les pages lisent d'une calotte : sa fiche, et les mesures de son manifeste. */
export interface PolarCapProvenance {
  id: string;
  body: string;
  pole: 'north' | 'south';
  imageTitle: string;
  imageUrl: string;
  imageMetres: number;
  /** Publiée en projection polaire, ou redécoupée par le cuiseur dans la mosaïque du globe. */
  imageFrom: 'published' | 'globe';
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
  images?: { tiles: number; bytes: number };
}

export function polarCapProvenance(
  product: {
    id: string;
    body: string;
    innerRadiusKm: number;
    outerRadiusKm: number;
    imagery: {
      title: string;
      tileSizePx: number;
      maxLevel: number;
      fromTileset?: string | undefined;
    };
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
    imageFrom: product.imagery.fromTileset ? 'globe' : 'published',
    reliefTitle: product.relief.title,
    reliefUrl: product.links.find((l) => l.rel === 'via')!.href,
    reliefMetres: finest.stepM,
    finestWithinKm: finest.withinKm,
    fadeFromKm: product.innerRadiusKm,
    fadeToKm: product.outerRadiusKm,
    tiles: manifest.tiles + (manifest.images?.tiles ?? 0),
    bytes: manifest.bytes + (manifest.images?.bytes ?? 0),
    servedBy: new URL(manifest.tileOrigin).host,
  };
}

export function polarSection(
  caps: readonly PolarCapProvenance[],
  locale: DocLocale,
  nameOf: (id: string, locale: DocLocale) => string
): string {
  if (caps.length === 0) return '';
  const L = (text: DocText): string => text[locale];
  const n = (value: number): string => formatExact(value, locale);
  const list = (of: readonly PolarCapProvenance[]): string =>
    new Intl.ListFormat(locale, { type: 'conjunction' }).format(
      [...new Set(of.map((cap) => cap.body))].map((body) =>
        escapeHtml(nameOf(body, locale))
      )
    );
  // La Lune a ses mosaïques et ses grilles polaires à elle ; les autres mondes reprennent la mosaïque de leur globe.
  const moon = caps.filter((cap) => cap.body === 'moon');
  const published = caps.filter(
    (cap) => cap.body !== 'moon' && cap.imageFrom === 'published'
  );
  const recut = caps.filter((cap) => cap.imageFrom === 'globe');
  const northOnly = recut.filter(
    (cap) =>
      !recut.some((other) => other.body === cap.body && other.pole === 'south')
  );
  const metres = (of: readonly PolarCapProvenance[]): string =>
    n(Math.round(Math.max(...of.map((cap) => cap.imageMetres))));
  const paragraphs = [
    L({
      en: `Maps of a whole globe are cut along meridians, and the meridians meet at the poles: close to a pole, each tile becomes a sliver and the ground turns into streaks. Near the poles of these worlds, Galaxy therefore changes maps: ${list(caps)}. The ground is cut in polar projection, seen from above the pole, where the tiles stay square. Near its edge, this map fades out over that of the globe.`,
      fr: `Les cartes d’un globe entier se découpent le long des méridiens, et les méridiens se rejoignent aux pôles : tout près, chaque carreau devient une lamelle et le sol se change en stries. Près des pôles de ces mondes, Galaxy change donc de carte : ${list(caps)}. Le sol y est découpé en projection polaire, vu d’au-dessus du pôle, où les carreaux restent carrés. Près de son bord, cette carte s’efface sur celle du globe.`,
      es: `Los mapas de un globo entero se cortan a lo largo de los meridianos, y los meridianos se juntan en los polos: muy cerca, cada tesela se vuelve una lámina y el suelo se convierte en estrías. Cerca de los polos de estos mundos, Galaxy cambia por eso de mapa: ${list(caps)}. El suelo se corta en proyección polar, visto desde encima del polo, donde las teselas siguen siendo cuadradas. Cerca de su borde, este mapa se desvanece sobre el del globo.`,
      'pt-BR': `Os mapas de um globo inteiro são cortados ao longo dos meridianos, e os meridianos se encontram nos polos: bem perto, cada bloco vira uma lâmina e o solo se transforma em estrias. Perto dos polos destes mundos, a Galaxy troca então de mapa: ${list(caps)}. O solo é cortado em projeção polar, visto de cima do polo, onde os blocos continuam quadrados. Perto da sua borda, esse mapa se desfaz sobre o do globo.`,
    }),
  ];
  if (moon.length > 0) {
    const from = n(Math.min(...moon.map((cap) => cap.fadeFromKm)));
    const to = n(Math.max(...moon.map((cap) => cap.fadeToKm)));
    const image = metres(moon);
    const relief = n(
      Math.round(Math.max(...moon.map((cap) => cap.reliefMetres)))
    );
    const within = n(Math.min(...moon.map((cap) => cap.finestWithinKm)));
    paragraphs.push(
      L({
        en: `For the Moon, mosaics and measured heights are published in that projection. They serve within ${to} km of a pole and fade out from ${from} km. The image goes down to ${image} m per pixel, and the relief to ${relief} m between two heights within ${within} km of the pole. The image is an average of many photographs taken under different suns, so its own shadows are softened, but crater floors that never see the Sun stay dark in it. Its overall brightness is raised to that of the globe's map, and near the edge it is matched to it place by place, so that the join does not show. The shadows on screen are computed for the date of the scene.`,
        fr: `Pour la Lune, des mosaïques et des altitudes mesurées sont publiées dans cette projection. Elles servent à moins de ${to} km d’un pôle et s’effacent à partir de ${from} km. L’image descend à ${image} m par pixel, et le relief à ${relief} m entre deux altitudes à moins de ${within} km du pôle. L’image est la moyenne de nombreuses photos prises sous des soleils différents : ses propres ombres y sont adoucies, mais les fonds de cratères qui ne voient jamais le Soleil y restent sombres. Sa luminosité d’ensemble est relevée à celle de la carte du globe, et près du bord elle s’y accorde lieu par lieu, pour que le raccord ne se voie pas. Les ombres à l’écran sont calculées pour la date de la scène.`,
        es: `Para la Luna, hay mosaicos y altitudes medidas publicados en esa proyección. Sirven a menos de ${to} km de un polo y se desvanecen a partir de ${from} km. La imagen llega a ${image} m por píxel, y el relieve a ${relief} m entre dos altitudes a menos de ${within} km del polo. La imagen es el promedio de muchas fotos tomadas bajo soles distintos: sus propias sombras quedan suavizadas, pero los fondos de cráteres que nunca ven el Sol siguen oscuros. Su brillo general se eleva al del mapa del globo, y cerca del borde se ajusta a él lugar por lugar, para que la unión no se note. Las sombras en pantalla se calculan para la fecha de la escena.`,
        'pt-BR': `Para a Lua, há mosaicos e altitudes medidas publicados nessa projeção. Eles servem a menos de ${to} km de um polo e se desfazem a partir de ${from} km. A imagem chega a ${image} m por pixel, e o relevo a ${relief} m entre duas altitudes a menos de ${within} km do polo. A imagem é a média de muitas fotos feitas sob sóis diferentes: as suas próprias sombras ficam suavizadas, mas os fundos de crateras que nunca veem o Sol continuam escuros. O seu brilho geral é elevado ao do mapa do globo, e perto da borda ele se ajusta lugar por lugar, para que a emenda não apareça. As sombras na tela são calculadas para a data da cena.`,
      })
    );
  }
  if (published.length > 0)
    paragraphs.push(
      L({
        en: `${list(published)}: the publisher also offers the mosaic of the globe in polar projection. It is the same picture, read here at ${metres(published)} m per pixel.`,
        fr: `${list(published)} : l’éditeur propose aussi la mosaïque du globe en projection polaire. C’est la même image, lue ici à ${metres(published)} m par pixel.`,
        es: `${list(published)}: el editor ofrece también el mosaico del globo en proyección polar. Es la misma imagen, leída aquí a ${metres(published)} m por píxel.`,
        'pt-BR': `${list(published)}: quem publica oferece também o mosaico do globo em projeção polar. É a mesma imagem, lida aqui a ${metres(published)} m por pixel.`,
      })
    );
  if (recut.length > 0)
    paragraphs.push(
      L({
        en: `${list(recut)}: Galaxy cuts the mosaic and the heights of the globe again in polar projection, ahead of time. The pixels are neither finer nor newer: the same ground is shown without the streaks. On Mars, the ice therefore keeps the look it has in this mosaic, whatever the season of the scene.`,
        fr: `${list(recut)} : Galaxy redécoupe à l’avance la mosaïque et les altitudes du globe en projection polaire. Les pixels ne sont ni plus fins ni plus récents : c’est le même sol, sans les stries. Sur Mars, la glace garde donc l’aspect qu’elle a dans cette mosaïque, quelle que soit la saison de la scène.`,
        es: `${list(recut)}: Galaxy vuelve a cortar de antemano el mosaico y las altitudes del globo en proyección polar. Los píxeles no son ni más finos ni más recientes: es el mismo suelo, sin las estrías. En Marte, el hielo conserva por eso el aspecto que tiene en ese mosaico, sea cual sea la estación de la escena.`,
        'pt-BR': `${list(recut)}: a Galaxy recorta com antecedência o mosaico e as altitudes do globo em projeção polar. Os pixels não são nem mais finos nem mais recentes: é o mesmo solo, sem as estrias. Em Marte, o gelo conserva por isso o aspecto que tem nesse mosaico, qualquer que seja a estação da cena.`,
      })
    );
  if (northOnly.length > 0)
    paragraphs.push(
      L({
        en: `${list(northOnly)}: only the north pole changes maps. The south pole was in darkness when New Horizons flew past in 2015, and no image shows it.`,
        fr: `${list(northOnly)} : seul le pôle Nord change de carte. Le pôle Sud était dans la nuit au passage de New Horizons en 2015, et aucune image ne le montre.`,
        es: `${list(northOnly)}: solo el polo norte cambia de mapa. El polo sur estaba a oscuras cuando New Horizons pasó en 2015, y ninguna imagen lo muestra.`,
        'pt-BR': `${list(northOnly)}: só o polo norte troca de mapa. O polo sul estava na escuridão quando a New Horizons passou em 2015, e nenhuma imagem o mostra.`,
      })
    );

  return docSection(
    'polar-caps',
    L({
      en: 'The poles',
      fr: 'Les pôles',
      es: 'Los polos',
      'pt-BR': 'Os polos',
    }),
    paragraphs.map((text) => `<p>${text}</p>`).join('')
  );
}
