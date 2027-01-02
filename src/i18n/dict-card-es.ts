/** Les phrases des blocs hors démarrage, cf. `./dict-card-en.ts` (lot 52, piste C). */
import type { CardMessageKey } from './dict-card-en';

export const cardEs: Record<CardMessageKey, string> = {
  // ── Les taches du Soleil (lot 29, 2026-12-31) ──
  // ── L’intérieur des mondes (lot 35) ──
  'frontiers.centre': 'El Sol y todos sus planetas',
  'frontiers.close': 'Cerrar',
  'frontiers.ask': 'Elija lo que quiere ver.',
  'frontiers.shock': 'Choque de terminación, hacia {au} UA',
  'frontiers.heliopause': 'Heliopausa, hacia {au} UA',
  'frontiers.oortInner': 'Borde interior supuesto, {au} UA',
  'frontiers.oortOuter': 'Nube de Oort supuesta, {au} UA',
  'frontiers.point.earth': '{point}, Tierra',
  'frontiers.point.jupiter': '{point}, Júpiter',
  'frontiers.view.earthPoints': 'Cerca de la Tierra',
  'frontiers.about.earthPoints':
    'En cinco lugares, los puntos de Lagrange, la atracción del Sol y la de la Tierra dejan que un objeto pequeño nos acompañe. Aquí están L1 y L2, a unos 1,5 millones de km. Cerca del primero hay observatorios del Sol; cerca del segundo, el James Webb, siempre girando a su alrededor.',
  'frontiers.view.jupiterPoints': 'Cerca de Júpiter',
  'frontiers.about.jupiterPoints':
    'L4 va un sexto de órbita por delante de Júpiter y L5 un sexto por detrás. Allí las cosas se quedan solas: miles de asteroides, los troyanos, se han reunido alrededor de ambos.',
  'frontiers.view.heliosphere': 'La burbuja del Sol',
  'frontiers.about.heliosphere':
    'El Sol sopla un viento de partículas que abre una burbuja entre las estrellas. Frena en el choque de terminación y se detiene en la heliopausa. Solo las dos Voyager la han cruzado, en los cuatro puntos mostrados. La burbuja se dibuja redonda a esa distancia, porque su forma real se desconoce.',
  'frontiers.view.oort': 'La nube de Oort',
  'frontiers.about.oort':
    'Nadie la ha visto nunca. Cometas que vienen de muy lejos, de todas las direcciones, hacen pensar en una enorme reserva de cuerpos helados. Sus bordes son estimaciones: empezaría entre 2 000 y 5 000 veces la distancia de la Tierra al Sol y terminaría entre 10 000 y 100 000. Se dibujan los límites más amplios.',
  'shield.title': 'Escudos magnéticos',
  'shield.button': 'Ver su escudo magnético',
  'shield.edge': 'Borde a {distance}',
  'shield.squeezed': 'Comprimido, {distance}',
  'shield.relaxed': 'Relajado, {distance}',
  'shield.wind': 'Viento solar',
  'shield.spinAxis': 'Eje de rotación',
  'shield.magneticAxis': 'Eje magnético',
  'shield.oneAxis': 'Rotación y magnetismo, mismo eje',
  'shield.note.own':
    'Distancias contadas desde el centro del planeta. La forma se midió allí mismo. La cola sigue mucho más allá del dibujo.',
  'shield.note.borrowed':
    'Distancias contadas desde el centro del planeta. Solo se midió el borde del lado del Sol: la forma de la cola es la que se midió alrededor de la Tierra. Sigue mucho más allá del dibujo.',
  'frontiers.about.mercuryShield':
    'El campo magnético de Mercurio tiene solo una centésima parte de la fuerza del nuestro. Aun así detiene el viento del Sol, a 1 100 km del suelo de media. Los dos contornos muestran el escudo con viento fuerte y con viento más débil.',
  'frontiers.about.earthShield':
    'El viento del Sol choca con el campo magnético de la Tierra a unos 65 000 km, diez veces el radio del planeta, y luego lo estira en una larga cola al otro lado. El borde se mueve sin parar: en enero de 1997, una tormenta solar lo empujó más cerca que los satélites geoestacionarios, que giran a 42 000 km. La Luna está seis veces más lejos que el borde.',
  'frontiers.about.jupiterShield':
    'Según la fuerza del viento, el borde está casi siempre hacia los 4,5 o hacia los 6,6 millones de km: son los dos contornos. El Sol entero cabría ahí tres veces. Las cuatro lunas grandes quedan protegidas, y la cola se estira hasta la órbita de Saturno.',
  'frontiers.about.saturnShield':
    'El borde está casi siempre hacia los 1,3 o hacia los 1,6 millones de km. Titán gira justo detrás y pasa el 95 % de su tiempo protegido. El 1 de diciembre de 2013, una tormenta solar empujó el borde más cerca que Titán: la sonda Cassini lo encontró fuera, en pleno viento.',
  'frontiers.about.uranusShield':
    'Solo ha pasado una nave: la Voyager 2, en enero de 1986, encontró el borde a 460 000 km. El eje magnético se inclina 59° respecto al eje de rotación y ni siquiera pasa por el centro: el escudo se retuerce en cada vuelta. En 2025, siguiendo sus auroras, el Hubble midió la duración de su día mil veces mejor que antes: por eso el dibujo muestra hacia qué lado se inclina el eje en la fecha de la escena.',
  'frontiers.about.neptuneShield':
    'También aquí una sola nave: la Voyager 2, el 25 de agosto de 1989, detectó el borde hacia los 660 000 km. El eje magnético se inclina 47° respecto al eje de rotación y pasa lejos del centro. El dibujo respeta ese ángulo, no el lado hacia el que se inclina en una fecha dada. Tritón gira bien protegido.',
  'samples.label': 'Trozos traídos a la Tierra',
  'samples.totals':
    '{crews} misiones con astronautas trajeron {crewKg} kg en total; {robots} robots, {robotKg} kg.',
  'samples.scale':
    'Las barras están a escala. Las cargas más pequeñas son demasiado finas para verse.',
  'samples.back': 'De vuelta en la Tierra el {day}.',
  'samples.fallen.label': 'Caídos a la Tierra por sí solos',
  'samples.fallen.moon':
    'Choques de asteroides arrancaron piedras de la Luna, y algunas cayeron aquí. En enero de 2024, la NASA contaba casi {known} distintas, más de {mass} kg en total: más de lo que trajeron los astronautas. Nadie ha visto caer una todavía.',
  'samples.fallen.mars':
    'Ninguna misión ha traído aún un trozo de Marte. Pero choques de asteroides enviaron algunos hasta nosotros: la NASA contaba {known} en 2017. Se han visto caer {count}: {falls}.',
  'samples.fallen.vesta':
    'Toda una familia de meteoritos viene probablemente de Vesta. El catálogo del Museo de Historia Natural de Londres cuenta {listed} piedras hasta junio de 2002, {fell} de ellas vistas al caer.',
  'samples.place': 'Ver el lugar',
  'samples.under': 'menos de un miligramo',
  'samples.grains': 'más de {count} granos',
  'samples.pieces': 'más de {count} trozos de sus placas',
  'samples.how.astronauts': 'Recogidos allí mismo por dos astronautas.',
  'samples.how.drill': 'Un robot perforó el suelo.',
  'samples.how.deepDrill': 'Un robot perforó hasta unos 2 metros.',
  'samples.how.armAndDrill': 'Un robot recogió rocas y suelo.',
  'samples.how.farSide':
    'Los primeros trozos tomados en la cara oculta, por un robot.',
  'samples.how.wafers':
    'Durante 28 meses, placas muy puras atraparon átomos expulsados por el Sol. La cápsula se estrelló al volver, pero se recuperaron las placas, en trozos.',
  'samples.how.aerogel':
    'La sonda atravesó el polvo que rodea al cometa y lo atrapó en aerogel, un sólido lleno de agujeros minúsculos.',
  'samples.how.bump':
    'El aparato de recogida no funcionó. Estos granos parecen haber entrado cuando la sonda chocó con el suelo.',
  'samples.how.twoTouches':
    'La sonda tocó el suelo dos veces, en febrero y julio de 2019.',
  'samples.how.touch':
    'La sonda tocó el suelo con la punta de su brazo, sin posarse.',
  'samples.kept.houston':
    'Guardados en Houston, en el centro espacial Johnson de la NASA.',
  'samples.kept.sagamihara':
    'Guardados en Sagamihara, Japón, por la agencia espacial JAXA. La NASA recibió una parte.',
  'samples.kept.beijing':
    'Guardados en Pekín, en los Observatorios Astronómicos Nacionales.',
  'samples.kept.unfound':
    'La Unión Soviética intercambió una pequeña parte con la NASA. No hemos encontrado ninguna página abierta que diga dónde está hoy el resto.',
  'interior.label': 'El interior, en corte',
  'interior.read': 'leído el {day}',
  'interior.scale':
    'Dibujado a escala, de la superficie arriba al centro abajo. Los colores son elegidos. Una línea discontinua marca la incertidumbre publicada.',
  'interior.range': '{from} a {to}{unit}',
  'interior.max': 'como máximo {amount}',
  'interior.thickness': 'espesor: {amount}',
  'interior.radius': 'radio: {amount}',
  'interior.percent': 'radio: {percent} % del total, es decir, {amount}',
  'interior.deducedThickness':
    'espesor deducido de las demás capas: unos {amount}',
  'interior.deducedRadius': 'radio deducido de las demás capas: unos {amount}',
  'interior.unmeasured':
    'Sin corte: no hemos encontrado ninguna medida publicada del tamaño de sus capas.',
  'interior.basis.waves':
    'Medido a partir de las vibraciones del Sol, vistas en su superficie.',
  'interior.basis.quakes':
    'Medido sobre todo gracias a los sismos, cuyas ondas atraviesan sus capas.',
  'interior.basis.spin':
    'Calculado a partir de su masa y de su forma de girar.',
  'interior.basis.gravity':
    'Calculado para reproducir su gravedad, medida por sondas. Otras disposiciones de capas siguen siendo posibles.',
  'interior.basis.rings':
    'Calculado a partir de las ondas que Saturno levanta en sus anillos y de su gravedad.',
  'interior.basis.tides':
    'Calculado a partir de cómo Saturno deforma esta luna en cada vuelta, medido por Cassini.',
  'interior.basis.orbit':
    'Calculado a partir de la lenta deriva de su órbita, seguida en los datos de Cassini.',
  'interior.layer.convective': 'Zona que bulle',
  'interior.layer.radiative': 'Zona que la luz cruza lentamente',
  'interior.layer.fusion': 'Núcleo, donde nace la energía',
  'interior.layer.crust': 'Corteza de roca',
  'interior.layer.mantle': 'Manto de roca',
  'interior.layer.rock': 'Roca: corteza y manto',
  'interior.layer.moltenRock': 'Roca fundida',
  'interior.layer.liquidCore': 'Núcleo de hierro líquido',
  'interior.layer.solidCore': 'Núcleo de hierro sólido',
  'interior.layer.metalCore': 'Núcleo de metal',
  'interior.layer.hydrogen': 'Hidrógeno y helio',
  'interior.layer.diluteCore':
    'Núcleo difuso: elementos pesados mezclados con hidrógeno',
  'interior.layer.waterRich': 'Fluido rico en agua',
  'interior.layer.carbonNitrogen': 'Fluido de carbono, nitrógeno e hidrógeno',
  'interior.layer.rockCore': 'Núcleo de roca',
  'interior.layer.iceOcean': 'Hielo, y probablemente un océano debajo',
  'interior.layer.ice': 'Hielo',
  'interior.layer.ocean': 'Océano de agua líquida',
  'interior.layer.iceThenRock':
    'Hielo a presión y luego roca: límite no medido',
  'interior.layer.iceRock': 'Hielo y roca mezclados',
  'interior.layer.rockMetalCore': 'Núcleo de roca y metal',
  'interior.layer.pressureIce': 'Hielo a presión',
  'interior.layer.oceanThenRock': 'Océano y luego roca: límite no medido',
  'interior.layer.iceSaltCrust':
    'Corteza de hielo, sales y minerales hidratados',
  'interior.layer.hydratedRock': 'Roca hidratada, como la arcilla',
  'interior.note.venus': 'Una estimación aproximada, según sus autores.',
  'interior.note.mars': 'El núcleo sólido no se anunció hasta 2025.',
  'interior.note.jupiter':
    'El núcleo no tiene un borde definido. Otros cálculos del mismo estudio lo encuentran mucho más pequeño.',
  'interior.note.saturn':
    'El núcleo no tiene un borde definido: su roca y su hielo escasean poco a poco hacia arriba.',
  'interior.note.iceGiants':
    'Un modelo entre otros: Voyager 2 es la única sonda que ha pasado cerca de Urano y Neptuno.',
  'interior.note.io':
    'El tamaño del núcleo depende de su composición, desconocida. En 2025, las medidas de Juno descartaron un océano de magma cercano a la superficie.',
  'interior.note.europa':
    'La gravedad no dice dónde acaba el hielo y dónde empieza el océano.',
  'interior.note.ganymede':
    'Los espesores del hielo y del océano son estimaciones.',
  'interior.note.callisto':
    'Los mismos datos admiten también una Calisto sin capas, con hielo y roca mezclados hasta el centro.',
  'interior.note.titan':
    'Durante mucho tiempo se atribuyó a Titán un océano bajo el hielo. Este estudio de 2025, que retoma las medidas de Cassini, lo descarta en favor de un hielo a punto de fundirse.',
  'interior.note.dione':
    'Un estudio posterior admite muchas soluciones y prefiere un hielo más grueso sobre un océano más delgado.',
  'interior.note.mimas':
    'Un océano joven: probablemente menos de 25 millones de años, según este estudio.',
  'interior.note.ceres':
    'Las medidas de la sonda Dawn no llegan más allá de unos 100 km de profundidad.',
  'shadow.label': 'Las sombras de sus lunas',
  'shadow.now': 'Sombra sobre el planeta en esta fecha: {moons}.',
  'shadow.none': 'Ninguna sombra de luna sobre el planeta en esta fecha.',
  'shadow.delay':
    'Desde la Tierra, esta escena se ve {minutes} min más tarde: el tiempo que tarda su luz en llegar.',
  'shadow.next': 'La próxima sombra',
  'shadow.nothing':
    'Ninguna en los {days} días siguientes: sus lunas pasan por encima o por debajo de la línea que va al Sol.',
  'shadow.look': 'Situarse frente a la sombra',
  'shadow.three': 'Tres sombras a la vez: {day}',
  'shadow.titan': 'La sombra de Titán: {day}',
  'shadow.note':
    'Cada sombra se calcula en su lugar y con su tamaño verdaderos, a partir de las posiciones medidas. Su borde difuso es donde la luna solo oculta una parte del Sol.',
  'comet.tail.short':
    'El cometa está a {au} UA del Sol. Nada sobresale de su cabellera, de unos {length} de ancho.',
  'comet.tail.published':
    'Longitud ajustada a una observación: al menos {length}, el {day}.',
  'comet.tail.noGas':
    'En marfil, el polvo: cada grano sigue la órbita calculada que le deja el empuje de la luz. La cola de gas se buscó desde la Tierra sin llegar a verse: no está dibujada. El brillo y los colores se han elegido para que se vean.',
  'comet.tail.label': 'Sus colas en esta fecha',
  'comet.tail.now':
    'El cometa está a {au} UA del Sol. Longitud de la cola: unos {length}.',
  'comet.tail.far':
    'El cometa está a {au} UA del Sol: más allá de 3 UA, el agua de su núcleo sigue helada y Galaxy no dibuja ninguna cola.',
  'comet.tail.unknown':
    'Su posición en esta fecha aún no se ha leído, o no está publicada.',
  'comet.tail.millions': '{count} millones de {unit}',
  'comet.tail.observed':
    'Longitud ajustada a una observación: {deg}° en el cielo, el {day}.',
  'comet.tail.estimated':
    'Longitud estimada a partir del brillo que publica el JPL. Puede quedarse muy corta.',
  'comet.tail.whole': 'Alejarse para verlas enteras',
  'comet.tail.earth': 'Verlas desde el lado de la Tierra',
  'comet.tail.near': 'Lo más cerca del Sol: {day}',
  'comet.tail.seen': 'El día de la observación: {day}',
  'comet.tail.show': 'Mostrar las colas y la cabellera',
  'comet.tail.note':
    'En marfil, el polvo: cada grano sigue la órbita calculada que le deja el empuje de la luz. En azul, el gas, arrastrado por un viento solar tomado a 400 km/s. La dirección y la curvatura están calculadas; el brillo y los colores se han elegido para que se vean.',
  'mars.dust.label': 'El polvo en el aire en esta fecha',
  'mars.dust.reading': 'Leyendo el registro…',
  'mars.dust.failed': 'El registro no se puede leer por ahora.',
  'mars.dust.outside':
    'El registro va del {from} al {to}: fuera de él, Galaxy no dibuja polvo.',
  'mars.dust.level.clear':
    '{day}: un cielo despejado. De media en el planeta, el polvo detiene o desvía el {share} % de la luz del Sol que llega en vertical.',
  'mars.dust.level.hazy':
    '{day}: un cielo velado. De media en el planeta, el polvo detiene o desvía el {share} % de la luz del Sol que llega en vertical.',
  'mars.dust.level.storm':
    '{day}: mucho polvo. De media en el planeta, detiene o desvía el {share} % de la luz del Sol que llega en vertical.',
  'mars.dust.level.hidden':
    '{day}: una tormenta en todo el planeta. De media, el polvo detiene o desvía el {share} % de la luz del Sol que llega en vertical.',
  'mars.dust.unseen':
    'La sonda no registró nada esos días: este mapa procede solo del modelo informático.',
  'mars.dust.face': 'Ver la cara iluminada',
  'mars.dust.year':
    'Año marciano {year}, del {from} al {to}. Día con más polvo: {peak}.',
  'mars.dust.below': 'Ver una tormenta desde el suelo',
  'mars.dust.show': 'Mostrar el polvo',
  'mars.dust.days': 'Días que ver',
  'mars.dust.day.before': 'antes de la tormenta',
  'mars.dust.day.opportunity': 'el último mensaje del róver Opportunity',
  'mars.dust.day.peak': 'lo peor de la tormenta',
  'mars.dust.day.after': 'el polvo se ha asentado',
  'mars.dust.day.storm2007': 'la otra gran tormenta, en 2007',
  'mars.dust.note':
    'Un mapa por día marciano, reconstruido por un modelo informático alimentado con los registros de una sonda en órbita. Cada punto abarca unos 300 km, así que las nubes más densas quedan suavizadas: en el suelo, el aire puede ser más oscuro. Muy cerca de la superficie, el velo se desvanece. Su color es elección nuestra.',
  'sun.flares.reading': 'Leyendo la lista de erupciones…',
  'sun.flares.failed':
    'La lista de erupciones no se puede leer en este momento.',
  'sun.flares.label': 'Las erupciones fuertes en esta fecha',
  'sun.flares.count':
    '{day}: {count} erupción(es) fuerte(s), la mayor {best}. Elija una para verla a su hora.',
  'sun.flares.many':
    '{day}: {count} erupciones fuertes, la mayor {best}. Estas son las {listed} más fuertes.',
  'sun.flares.none': '{day}: ninguna erupción fuerte.',
  'sun.flares.before': 'Esta lista empieza el {day}.',
  'sun.flares.after': 'Esta lista termina el {day}.',
  'sun.flares.show': 'Marcarlas en el Sol',
  'sun.flares.best': 'Las más fuertes desde 1995',
  'sun.flares.atLeast': 'al menos {size}',
  'sun.flares.at': '{size}, en su máximo el {day} a las {time} UTC.',
  'sun.flares.saturated':
    'Demasiado fuerte para el satélite, que solo pudo medir un mínimo.',
  'sun.flares.lasted': 'Duró {minutes} minutos.',
  'sun.flares.place.ground':
    'Su lugar se vio desde tierra, con precisión de un grado.',
  'sun.flares.place.group':
    'Su lugar exacto no se registró: la marca está en su grupo de manchas, NOAA {region}.',
  'sun.flares.place.satellite':
    'Su lugar viene del satélite, con unos 6 grados de margen.',
  'sun.flares.place.none': 'Nadie registró en qué lugar del Sol ocurrió.',
  'sun.flares.note':
    'Una erupción es un estallido repentino de luz, sobre todo de rayos X. Una X es diez veces más fuerte que una M, y una X2 el doble que una X1. La hora es la de su llegada a la Tierra, unos 8 minutos después de ocurrir. Con los satélites antiguos, las clases publicadas eran casi un tercio demasiado bajas: aquí están corregidas, y una erupción famosa puede tener un número mayor que en los libros. La marca dice la fuerza, no el tamaño.',
  'sun.spots.label': 'Las manchas en esta fecha',
  'sun.spots.reading': 'Leyendo el registro…',
  'sun.spots.failed': 'El registro de manchas no se puede leer por ahora.',
  'sun.spots.count':
    'Registro del {day}. Grupos de manchas en la cara orientada hacia la Tierra: {count}.',
  'sun.spots.none':
    'Registro del {day}: ninguna mancha en la cara orientada hacia la Tierra.',
  'sun.spots.noRecord':
    'Nadie registró las manchas el {day}, o ese registro no está en Galaxy.',
  'sun.spots.before': 'Los registros diarios empiezan el {day}.',
  'sun.spots.future': 'Nadie conoce las manchas de un día por venir.',
  'sun.spots.unnamed': 'un grupo sin número',
  'sun.spots.largest':
    'El mayor: {name}. La cara de la Tierra cabría en él {earths} veces.',
  'sun.spots.face': 'Ver esta cara',
  'sun.spots.look': 'Ir al mayor',
  'sun.spots.show': 'Luz visible, con las manchas medidas',
  'sun.spots.days': 'Días para ver',
  'sun.spots.day.largest': 'el mayor grupo jamás registrado',
  'sun.spots.day.quebec': 'la tormenta que cortó la luz en Quebec',
  'sun.spots.day.halloween': 'las tormentas de Halloween',
  'sun.spots.day.aurora2024': 'las auroras de mayo de 2024',
  'sun.spots.day.none': 'un Sol sin manchas',
  'sun.spots.note':
    'La posición y el área se miden una vez al día, desde la Tierra: la cara oculta del Sol no se vio. Cada grupo se dibuja como una sola mancha redonda, porque su forma no figura en el registro. En luz visible el Sol es liso y más oscuro en el borde; su tono anaranjado es una elección de presentación, es blanco. Al desmarcar vuelve la imagen del artista gráfico.',
  // ── Position à cette date (2026-12-26) : l'écart mesuré, sorti du démarrage avec son bloc ──
  'position.error':
    'Diferencia media medida con JPL Horizons: {distance} ({from}–{to})',
  'position.error.none': 'Diferencia con JPL Horizons no medida en esta fecha',
  'position.error.published':
    'Diferencia media con las posiciones de {article}: {distance} ({from} a {to})',
  'position.error.publishedOutside':
    'Órbita ajustada a las posiciones de {article} ({from} a {to}): diferencia no medida en esta fecha',
  'position.error.eclipses':
    'Situada por sus eclipses ({article}): con un margen de {distance} en ese momento',
  'position.error.eclipsesOutside':
    'Situada por sus eclipses de noviembre de {from} ({article}); cada año de distancia añade alrededor de un octavo de vuelta de incertidumbre',
  'position.error.photos':
    'Situada a partir de {photos} fotos de {article} del {day}: con un margen de {distance} ese día',
  'position.error.photosOutside':
    'Situada a partir de {photos} fotos de {article} del {day}. Su lugar en otra fecha no se conoce: este es solo una posibilidad',
  'position.offset':
    'Es decir, {times} veces su diámetro: en esta fecha, el cuerpo se dibuja fuera de su lugar real.',
  'position.yearBeforeEra': '{year} a. C.',
  // ── Reçues du dictionnaire du démarrage (GAL-PRODUCT-MATURITY-002) ──
  // Libellés et précisions de la provenance (la fiche ne les affiche qu'avec les faits), puis les
  // phrases des bâtiments 3D, des éclipses des pages statiques et deux unités.
  'stat.radius': 'Radio',
  'stat.meanDistanceSun': 'Distancia media (Sol)',
  'stat.meanDistanceFrom': 'Distancia media ({parent})',
  'stat.mass': 'Masa',
  'stat.gravity': 'Gravedad',
  'stat.meanTemperature': 'Temperatura media',
  'stat.siderealRotation': 'Rotación sidérea',
  'stat.meanTemperature1Bar': 'Temperatura media a 1 bar',
  'stat.effectiveTemperature': 'Temperatura efectiva',
  'stat.surfaceTemperature': 'Temperatura superficial',
  'stat.siderealRotationAt16': 'Rotación sidérea (latitud 16°)',
  'stat.synodicRotation': 'Rotación sinódica',
  'stat.rotationPeriod': 'Periodo de rotación',
  'stat.year': 'Año',
  'stat.orbit': 'Órbita',
  'stat.knownMoons': 'Lunas conocidas',
  'stat.axialTilt': 'Inclinación axial',
  'stat.radius1Bar': 'Radio ecuatorial a 1 bar',
  'stat.gravity1Bar': 'Gravedad a 1 bar',
  'stat.temperature1Bar': 'Temperatura a 1 bar',
  'stat.temperature01Bar': 'Temperatura a 0,1 bar',
  'stat.density1Bar': 'Densidad a 1 bar',
  'stat.surfacePressure': 'Presión en la superficie',
  'stat.surfaceDensity': 'Densidad en la superficie',
  'stat.scaleHeight': 'Altura de escala',
  'stat.meanMolecularWeight': 'Masa molecular media',
  'stat.winds': 'Vientos',
  'stat.windBands':
    'hasta {below} por debajo de {lat}° de latitud, {above} más allá',
  'stat.range': '{min} a {max}',
  'stat.temperature1BarGap':
    'la tabla principal del mismo catálogo da {value}, a {gap} K de diferencia',
  'stat.launchDate': 'Fecha de lanzamiento',
  'stat.launchVehicle': 'Lanzador',
  'stat.launchSite': 'Base de lanzamiento',
  'stat.absoluteMagnitude': 'Magnitud absoluta',
  'stat.eccentricity': 'Excentricidad',
  'stat.perihelion': 'Distancia del perihelio',
  'stat.firstObservation': 'Primera observación',
  'stat.unknown': 'Dato no publicado',
  'stat.unsourced': 'Aún sin fuente',
  'stat.unknown.value': 's. d.',
  'fact.method.measured': 'valor medido',
  'fact.method.derived': 'valor derivado',
  'fact.method.illustrative': 'valor ilustrativo',
  'fact.asOf': 'en {date}',
  'fact.methods.measured': 'Valores medidos',
  'fact.methods.derived': 'Valores derivados',
  'fact.methods.illustrative': 'Valores ilustrativos',
  'fact.accessed': 'consultada el {date}',
  'fact.kind.preprint': 'prepublicación',
  // ── Précisions de provenance (lot 35) ──
  // Ce que la source mesure exactement quand le libellé de la fiche est plus large, et la
  // raison d'une valeur non sourcée. Ces textes vivaient inlinés en QUATRE langues dans
  // `config/factSources.ts`, donc dans la clôture statique : 6 676 octets de source, 2 828
  // octets gzippés, payés par un visiteur qui n'en lit qu'un quart. Ici, chaque langue ne
  // voyage qu'avec son propre dictionnaire.
  'detail.equatorialRadius1Bar':
    'radio ecuatorial en el nivel de presión de 1 bar',
  'detail.meanGravity1Bar': 'gravedad media en el nivel de presión de 1 bar',
  'detail.equatorialGravity': 'gravedad en el ecuador',
  'detail.hemisphereAverage':
    'promedio entre el hemisferio iluminado y el oscuro, que no representa ninguna región de la superficie',
  'detail.temperature1Bar': 'temperatura media en el nivel de presión de 1 bar',
  'detail.effectiveTemperature':
    'temperatura efectiva, 5772 K, convertida a °C',
  'detail.solarRotationAt16Degrees':
    'periodo adoptado a 16° de latitud: el Sol gira más rápido en el ecuador que en los polos',
  'detail.obliquityToEcliptic': 'oblicuidad respecto a la eclíptica',
  'detail.synchronousRotation': 'rotación sincrónica: igual al periodo orbital',
  'detail.surfaceTemperature':
    'temperatura superficial tal como la indica la fuente, no una media',
  'detail.massFromGM': 'masa = GM / G, con G de CODATA 2018',
  'detail.gravityFromGM': 'g = GM / R², para una esfera sin rotación',
  'detail.radiusFromDiameter': 'la mitad del diámetro publicado',
  'detail.radiusFromVolumeDiameter':
    'la mitad del diámetro equivalente en volumen publicado (el valor previo al impacto, que se da por inalterado por el impacto)',
  'detail.equatorialRadiusFromDiameter':
    'la mitad del diámetro ecuatorial publicado',
  'detail.volumetricRadiusFromDiameter':
    'la mitad del diámetro equivalente en volumen publicado',
  'detail.radiusFromShapeModel':
    'radio de una esfera del mismo volumen que el modelo de forma publicado',
  'detail.volumetricRadius': 'radio de una esfera del mismo volumen',
  'detail.radiusFromBrightness': 'estimado a partir de su brillo',
  'detail.itokawaPublishedMass':
    'masa publicada citada en las notas de la base; el GM de 2,1e-9 km³/s² de la base no le corresponde',
  'detail.gravityFromSystemMass':
    'g = G·M / R² con la masa del sistema, para una esfera sin rotación',
  'detail.massFromDensity':
    'masa = densidad publicada × volumen del radio publicado',
  'detail.gravityFromMass': 'g = G·M / R², para una esfera sin rotación',
  'detail.systemMass': 'masa del sistema entero, satélite incluido',
  'detail.faceNotTracked':
    'no se conoce con la finura necesaria para decir qué cara muestra años después de la medición: la que ve hoy es arbitraria',
  'detail.massFromMoonOrbit':
    'masa del sistema completo, a partir de la distancia y el periodo publicados de su luna (tercera ley de Kepler)',
  'detail.massWithoutMoon':
    'masa del sistema entero dividida por 1 + la razón de las dos masas (luna entre cuerpo principal)',
  'detail.obliquityFromPole':
    'ángulo entre el polo de rotación publicado y la normal a la órbita',
  'detail.osculatingSemiMajorAxis':
    'semieje mayor osculador en la época de los elementos',
  'detail.keplerPeriod':
    'tercera ley de Kepler aplicada al semieje mayor osculador',
  'detail.partialLightcurve':
    'periodo de curva de luz que la fuente señala como basado en una cobertura incompleta',
  'detail.confirmedSatellites':
    'número de satélites confirmados listados por la base',
  'detail.nssdcaFactsInBrief':
    'masa tal como figura en los «Facts in Brief» del catálogo para esta sonda',
  'detail.firstObservationUsed':
    'primera observación utilizada por la solución de órbita publicada',
  'detail.osculatingEccentricity':
    'excentricidad osculadora de la solución de órbita publicada; por encima de 1 la órbita es abierta y el objeto abandona el Sistema Solar',
  'detail.absoluteMagnitudeH':
    'magnitud absoluta H: el brillo que tendría el objeto a 1 UA del Sol y del observador, con un ángulo de fase nulo',
  'detail.perihelionFromElements':
    'q = a (1 − e), según los elementos osculadores publicados',
  'detail.afterDartImpact':
    'el periodo tras el impacto de DART del 26 de septiembre de 2022 (11 h 55 min antes)',
  'detail.separationAfterDartImpact':
    'la distancia media entre los dos centros justo después del impacto de DART (1,189 km antes)',
  'detail.radiusFromTwoLobes':
    'radio de una bola del mismo volumen que sus dos lóbulos (212 y 234 m de diámetro)',
  'detail.massSharedByVolume':
    'parte de la masa medida para los dos cuerpos juntos, repartida según su volumen (se supone la misma densidad)',
  'detail.orbitRefitted':
    'órbita ajustada por Galaxy a las posiciones que publica el artículo',
  'detail.siderealPeriodFromEphemeris':
    'calculado a partir de las posiciones que publica el artículo',
  'fact.notYetSourced':
    'Galaxy aún no ha vinculado este valor a una fuente primaria (agencia espacial, UAI, artículo publicado): por eso no se muestra.',
  'eclipse.name.solar.total': 'Eclipse solar total',
  'eclipse.name.solar.annular': 'Eclipse solar anular',
  'eclipse.name.solar.partial': 'Eclipse solar parcial',
  'eclipse.name.lunar.total': 'Eclipse lunar total',
  'eclipse.name.lunar.partial': 'Eclipse lunar parcial',
  'eclipse.name.lunar.penumbral': 'Eclipse lunar penumbral',
  'surface.buildings.headline':
    'Edificios 3D: {count}. El color de la altura indica su origen. Los tejados se dibujan planos.',
  'surface.buildings.origin.measured': 'medida',
  'surface.buildings.origin.interpolated': 'interpolada',
  'surface.buildings.origin.derivedFromFloors': 'deducida de las plantas',
  'surface.buildings.origin.unspecified': 'no especificada',
  'surface.buildings.origin.absent': 'ausente: losa plana',
  'unit.hours': 'horas',
  'unit.days': 'días',

  'search.group.dataset': 'Capas de datos',
  'search.group.place': 'Lugares',
  'search.group.mission': 'Misiones',
  'search.group.instrument': 'Instrumentos',
  'search.group.discovery': 'Descubrimientos',
  'search.group.flyby': 'Sobrevuelos',
  'search.group.orbitInsertion': 'Inserciones en órbita',
  'search.group.perihelion': 'Perihelios',
  'search.group.perijove': 'Perijoves',
  'deep.card.designation': 'Designación',
  'deep.card.messier': 'Messier',
  'deep.card.constellation': 'Constelación',
  'deep.card.ra': 'Ascensión recta (J2000)',
  'deep.card.dec': 'Declinación (J2000)',
  'deep.card.vmag': 'Magnitud visual',
  'deep.card.size': 'Tamaño aparente',
  'deep.card.sizeCompare': 'Comparado con la Luna',
  'deep.card.sizeMoons':
    'Unas {v} veces el diámetro aparente medio de la Luna (31,1 minutos de arco) Comparación angular solamente: el catálogo no da distancia, así que no se muestra ningún tamaño físico.',
  'deep.card.unknown': 'no publicado',
  'deep.card.source':
    'OpenNGC, leído el {date}, licencia {license}. Solo se sitúa en el cielo la dirección del objeto: el catálogo no da ninguna distancia utilizable, así que no se dibuja ni se muestra ninguna.',
  'deep.card.opened': 'Objeto del cielo profundo {name}',
  'deep.unit.arcmin': '{v} minutos de arco',
  'deep.search.label': 'Buscar un objeto del cielo profundo',
  'deep.search.placeholder': 'M 31, NGC 224, Andrómeda',
  'deep.type.G': 'Galaxia',
  'deep.type.OCl': 'Cúmulo abierto',
  'deep.type.ClN': 'Cúmulo con nebulosidad',
  'deep.type.GCl': 'Cúmulo globular',
  'deep.type.Neb': 'Nebulosa',
  'deep.type.HII': 'Región H II',
  'deep.type.PN': 'Nebulosa planetaria',
  'deep.type.RfN': 'Nebulosa de reflexión',
  'deep.type.SNR': 'Remanente de supernova',
  'nb.card.kind': 'Estrella cercana al Sol',
  'nb.card.members': 'Estrellas de este sistema',
  'nb.card.distance': 'Distancia al Sol',
  'nb.card.distanceValue': '{ly} años luz',
  'nb.card.distanceError': '{ly} ± {err} años luz',
  'nb.card.au': 'En unidades astronómicas',
  'nb.card.auValue': '{au} UA',
  'nb.card.scale': 'Si la Tierra estuviera a 1 cm del Sol',
  'nb.card.scaleValue': 'a {km} km',
  'nb.card.light': 'Su luz tarda',
  'nb.card.lightValue': '{years} años en llegar hasta nosotros',
  'nb.card.motion': 'Movimiento propio',
  'nb.card.motionValue': '{v} segundos de arco por año',
  'nb.card.rv': 'Velocidad radial',
  'nb.card.rvApproaching': '{v} km/s, se acerca',
  'nb.card.rvReceding': '{v} km/s, se aleja',
  'nb.card.spectral': 'Tipo espectral',
  'nb.card.vmag': 'Magnitud visual',
  'nb.card.unknown': 'no publicada',
  'nb.card.origin.gaia': 'Distancia y movimiento: Gaia DR3, fuente {id}.',
  'nb.card.origin.hyg':
    'Distancia y movimiento: HYG v4.4 (Hipparcos y Gliese); no se publica ninguna incertidumbre.',
  'nb.card.hint':
    'El marcador muestra la dirección real de la estrella. La estrella no se dibuja a su distancia: la escena termina en el Sistema Solar.',
  'nb.card.source':
    'Fuente: HYG v4.4 ({license}). Las posiciones son las de J2000,0; el marcador sigue el movimiento propio hasta la fecha de la escena.',
  'nb.card.opened': 'Estrella cercana {name}',
  'nb.unit.ly': 'al',
  'nb.search.label': 'Buscar una estrella cercana',
  'nb.search.placeholder': 'Próxima, Sirio, Barnard',
  'st.title': 'Vecindad solar en 3D',
  'ladder.label': 'Escalas del Universo',
  'ladder.neighbourhood': 'Vecindad solar (5 pc)',
  'ladder.reading.neighbourhood':
    'Se muestra aquí: {radius} alrededor del Sol. La luz tarda {years} años en cruzar ese radio: un tiempo de propagación, no un viaje. Unas {ratio} veces el radio de la órbita del planeta más lejano.',
  'ladder.reading':
    'Radio mostrado: {radius}. La luz tarda {years} años en cruzarlo: un tiempo de propagación, no un viaje. {ratio} veces el radio de la escala anterior.',
  'ladder.continue': 'Continuar: espacio profundo cercano',
  'sx.branch':
    'Una rama de las escalas: un solo sistema planetario, dibujado a su propia escala.',
  'st.back': 'Volver al Sistema Solar',
  'st.reset': 'Recentrar la vista',
  'st.open': 'Ver en la vecindad solar',
  'st.scale':
    '1 unidad = 1 pársec = 3,26 años luz. Un círculo por pársec alrededor del Sol, en el plano galáctico.',
  'st.ring': '{pc} pc · {ly} al',
  'st.sun': 'Sol',
  'st.centre': 'Centro galáctico (dirección)',
  'st.symbolic':
    'Los puntos son símbolos de tamaño constante: no se dibuja el tamaño real de una estrella. El color sigue el tipo espectral.',
  'st.frame':
    'Sistema galáctico: x hacia el centro galáctico, z hacia el polo norte galáctico. Las posiciones son las de la fecha de la escena, desplazadas en línea recta desde los valores del catálogo en J2000.',
  'st.help':
    'Arrastra para girar, rueda o pellizco para acercar, clic derecho o dos dedos para mover. Teclado: las flechas giran, más y menos acercan, Inicio recentra, Escape vuelve.',
  'st.list': 'Estrellas de la vecindad',
  'st.listItem': '{name}, {ly} años luz',
  'st.selected': 'Estrella elegida',
  'st.noSelection': 'Elige una estrella para ver su distancia y su posición.',
  'st.distSun': 'Distancia al Sol (publicada)',
  'st.distAtDate': 'Distancia al Sol en esta fecha',
  'st.position': 'Posición (x, y, z)',
  'st.positionValue': '{x} ; {y} ; {z} pc',
  'st.timeLabel': 'Años desde la fecha de la escena',
  'st.timeNow': 'La fecha de la escena',
  'st.timeValue': '{years} años, año {year}',
  'st.timeLimit':
    'Movimiento rectilíneo, limitado a 10 000 años a cada lado de J2000: más allá la aproximación no es defendible.',
  'st.noRadial':
    'No se publica velocidad radial para esta estrella: no se incluye su acercamiento o alejamiento del Sol.',
  'st.opened':
    'Vecindad solar en 3D. {n} sistemas de estrellas alrededor del Sol.',
  'st.closed': 'De vuelta al Sistema Solar.',
  'st.selectedAnnounce': '{name}, a {ly} años luz del Sol.',
  'st.unavailable':
    'La vista 3D no está disponible: el contexto gráfico no responde.',
  'st.unknownStar':
    'El enlace indica una estrella que no está entre las estrellas cercanas. La vista se abre sin estrella seleccionada.',
  'st.dataUnavailable':
    'La vista 3D no está disponible: no se pudo leer el archivo de estrellas cercanas.',
  'st.fieldAu': 'Ancho del campo a la altura del Sol: {au} UA',
  'st.fieldLy': 'Ancho del campo a la altura del Sol: {ly} al ({pc} pc)',
  'st.ringAu': '{au} UA',
  'st.stageAu':
    'En el Sistema Solar: la unidad es la unidad astronómica (UA), la distancia media Tierra-Sol, {km} millones de km. Círculos naranjas: 1, 10, 100… UA, en el plano de los planetas.',
  'st.stageLy':
    'Entre las estrellas: la unidad es el año luz (1 parsec = {ly} años luz = {au} UA). Círculos azules: uno por parsec, en el plano galáctico.',
  'st.stageNote':
    'Un cambio de escala, no un viaje: el Sol permanece en el centro y solo se ensancha el campo, en un único sistema galáctico. No se supone ninguna velocidad.',
  'st.skip': 'Omitir la transición',
  'sv.visit.start': 'Visita guiada',
  'sv.visit.region': 'Visita guiada de las vecinas del Sol',
  'sv.visit.progress': 'Parada {n} de {total}',
  'sv.visit.prev': 'Parada anterior',
  'sv.visit.next': 'Parada siguiente',
  'sv.visit.finish': 'Terminar la visita',
  'sv.visit.leave': 'Salir de la visita y explorar libremente',
  'sv.visit.resume': 'Reanudar la visita (parada {n} de {total})',
  'sv.visit.end': 'Terminar la visita',
  'sv.visit.paused':
    'La visita está en pausa. Las estrellas, el control de tiempo y la cámara son suyos.',
  'sv.visit.data': 'Esta estrella en los datos',
  'sv.visit.fact.pm': 'Movimiento propio',
  'sv.visit.fact.pmValue': '{pm} mas/año',
  'sv.visit.fact.rv': 'Velocidad radial',
  'sv.visit.fact.rvValue': '{rv} km/s',
  'sv.visit.fact.planets': 'Planetas listados por el archivo',
  'sv.visit.fact.none': 'ninguno',
  'sv.visit.reading': 'Cómo leer esta parada',
  'sv.visit.reading.measured':
    'Medido: la posición, el movimiento propio, la velocidad radial y el tipo espectral (Gaia DR3, o HYG donde Gaia no es seguro).',
  'sv.visit.reading.catalogued':
    'Catalogado: los planetas del NASA Exoplanet Archive (instantánea del {date}), con el estado que el archivo les da.',
  'sv.visit.reading.calculated':
    'Calculado: la posición en otro año, a partir de un movimiento rectilíneo. No es una medición.',
  'sv.visit.reading.illustrative':
    'Ilustrativo: los puntos son símbolos. No se dibuja ningún planeta, textura ni superficie.',
  'sv.visit.reading.unknown':
    'Desconocido aquí: el radio, la masa y la edad de estas estrellas no están en los datos de esta vista.',
  'sv.visit.approaching': 'se acerca al Sol',
  'sv.visit.receding': 'se aleja del Sol',
  'sv.visit.unknown': 'Esa visita guiada no existe: la vista se abre sin ella.',
  'sv.visit.opened': 'Visita guiada iniciada. Parada {n} de {total}: {title}.',
  'sv.visit.stop': 'Parada {n} de {total}: {title}.',
  'sv.visit.left': 'Visita en pausa. Puede explorar libremente.',
  'sv.visit.finished': 'Visita terminada. Puede seguir explorando.',
  'sv.visit.noArchive':
    'No se pudo leer el archivo de exoplanetas: no se muestra el número de planetas.',
  'sv.visit.archive.none':
    'El NASA Exoplanet Archive no lista ningún planeta para esta estrella.',
  'sv.visit.archive.one':
    'El NASA Exoplanet Archive lista {n} planeta para esta estrella, con el estado que el archivo le da.',
  'sv.visit.archive.many':
    'El NASA Exoplanet Archive lista {n} planetas para esta estrella, con el estado que el archivo les da.',
  'sv.visit.archive.loading':
    'El número de planetas del NASA Exoplanet Archive aún se está cargando.',
  'sv.visit.archive.unavailable':
    'No se pudo leer el NASA Exoplanet Archive: aquí no se da ningún número de planetas, y un número ausente no significa cero planetas.',
  'st.transitionStart':
    'Cambio de escala: del Sistema Solar, en unidades astronómicas, al vecindario, en años luz.',
  'exo.card.unknown': 'no publicado',
  'exo.card.period': 'Período orbital',
  'exo.card.viewPlanet': 'Ver {name} en su sistema',
  'lab.follow': 'Continuar con una visita guiada',
  'exo.card.radius': 'Radio',
  'exo.card.axis': 'Semieje mayor',
  'exo.card.year': 'Descubrimiento',
  'exo.card.method': 'Método',
  'exo.card.planets.one': '{count} planeta conocido',
  'exo.card.planets.other': '{count} planetas conocidos',
  'exo.card.distance': 'a {ly} años luz',
  'exo.card.distanceUnknown': 'Distancia no publicada',
  'exo.card.source':
    'NASA Exoplanet Archive, leído el {date}. Los planetas no se dibujan: solo se sitúa su estrella anfitriona en el cielo. Para un planeta hallado por velocidad radial, el radio suele calcularlo el archivo a partir de la masa, no medirse.',
  'exo.card.opened': 'Sistema {name}, {count} planetas conocidos',
  'exo.unit.days': '{v} días',
  'exo.unit.earthRadii': '{v} radios terrestres',
  'exo.unit.au': '{v} UA',
  'exo.search.label': 'Buscar un sistema planetario',
  'exo.search.placeholder': 'Nombre de la estrella anfitriona',
  'exo.method.transit': 'Tránsito',
  'exo.method.radialVelocity': 'Velocidad radial',
  'exo.method.imaging': 'Imagen directa',
  'exo.method.microlensing': 'Microlente',
  'exo.method.transitTiming': 'Variaciones de los tiempos de tránsito',
  'exo.method.eclipseTiming': 'Variaciones de los tiempos de eclipse',
  'exo.method.orbitalBrightness': 'Modulación orbital del brillo',
  'exo.method.pulsarTiming': 'Cronometraje de púlsar',
  'exo.method.pulsationTiming': 'Variaciones de los tiempos de pulsación',
  'exo.method.astrometry': 'Astrometría',
  'exo.method.diskKinematics': 'Cinemática del disco',
  'search.group.contact': 'Contactos',
  'search.missionPage': 'página de la misión',
  'search.group.tour': 'Visitas guiadas',
  'search.group.lab': 'Experimentos del laboratorio',
  'search.group.view': 'Vistas',
  'search.detail.tour': 'visita guiada',
  'search.detail.lab': 'experimento del laboratorio',
  'search.detail.view': 'vista',
  'search.view.neighbourhood': 'Vecindad solar',
  'search.view.neighbourhood.words':
    'estrellas cercanas exoplanetas sistemas vecindad estelar',
  'surface.compare.slider': 'Cortina antes y después',
  'surface.compare.valuetext':
    '{before} a la izquierda de la línea, {after} a la derecha, línea al {percent} % del ancho',
  'bi.discovery.according': '{source}, leído el {date}',
  'bi.discovery.prehistoric': 'Desde la prehistoria',
  'bi.discovery.ancient': 'Desde la Antigüedad',
  'bi.discovery.ancientObservations':
    'Observaciones antiguas de hace más de dos mil años',
  'bi.discovery.predictedReturn': 'Retorno predicho, observado el {date}',
  'bi.discovery.notYetKnown':
    'En la fecha de la escena, este cuerpo aún no se conocía.',
  'bi.discovery.known': 'En la fecha de la escena, este cuerpo ya se conocía.',
  'bi.discovery.onTheDay':
    'La fecha de la escena es el día de su descubrimiento.',
  'bi.discovery.withinYear':
    'La fecha de la escena cae en el año de su descubrimiento, y la fuente no indica el día.',
  'bi.discovery.withinDates':
    'La fecha de la escena cae entre las fechas publicadas: la respuesta depende de la fuente.',
  'bi.discovery.moonsKnown':
    'Lunas ya vistas en esta fecha: {count} de las {total} que el JPL registra hoy',
  'bi.discovery.moonsKnownRange':
    'Lunas ya vistas en esta fecha: entre {min} y {max} de las {total} que el JPL registra hoy',
  'bi.discovery.moonsKnownOne':
    'Lunas ya vistas en esta fecha: {count} de la única que el JPL registra hoy',
  'bi.discovery.moonsKnownRangeOne':
    'Lunas ya vistas en esta fecha: entre {min} y {max} de la única que el JPL registra hoy',
  'bi.discovery.moonsNext': 'Siguiente descubrimiento: {year} ({names})',
  'bi.discovery.moonsMore': '{names} y {count} más',
  'bi.discovery.moonsNote':
    'Este recuento solo incluye las lunas que la tabla del JPL registra hoy, leída el {date}: una luna anunciada y luego refutada no figura en ella, así que no es lo que se creía en su momento.',
  'bi.discovery.moonsNoteSbdb':
    'Este recuento solo incluye los satélites que la JPL Small-Body Database confirma hoy, leída el {date}: un satélite anunciado y luego refutado no figura en ella, así que no es lo que se creía en su momento.',
  'bi.discovery.moonsUnconfirmed':
    'No contados, porque la base de datos los da como no confirmados: {names}.',
  'bi.discovery.names':
    'Nombres de superficie que la UAI había hecho oficiales en esta fecha: {count} de {total}',
  'bi.discovery.namesRange':
    'Nombres de superficie que la UAI había hecho oficiales en esta fecha: entre {min} y {max} de {total}',
  'bi.discovery.lettered':
    'Designaciones con letra como «Copernicus A» hechas oficiales en esta fecha: {count} de {total}',
  'bi.discovery.letteredRange':
    'Designaciones con letra como «Copernicus A» hechas oficiales en esta fecha: entre {min} y {max} de {total}',
  'bi.discovery.namesNext': 'Siguiente adopción: {date}, {count} más',
  'bi.discovery.namesNote':
    'Fechas de adopción del Gazetteer of Planetary Nomenclature de la UAI, leído el {date}: la fecha en que un nombre se hizo oficial, no la fecha en que la formación se vio o se nombró por primera vez.',
  'bi.discovery.refutedThatYear':
    'En {year}, el año de la escena, {who} señala un posible satélite de este cuerpo; la fuente no da el día.',
  'bi.discovery.refutedReported':
    'En esta fecha ya se había señalado un posible satélite de este cuerpo: desde {year} por {who}, y después varias veces por otros observadores, entre ellos {others}.',
  'bi.discovery.refutedSearched':
    'Una búsqueda depositada el {date} no encontró ninguno, hasta unos {radius} de radio.',
  'bi.atmosphere.label': 'Perfil medido (sonda Galileo)',
  'bi.atmosphere.labelNone': 'Perfil medido de la atmósfera',
  'bi.atmosphere.labelTitan': 'Perfil medido (sonda Huygens)',
  'bi.atmosphere.altitudeSurface': 'Sobre el suelo',
  'bi.atmosphere.ground': 'Suelo',
  'bi.atmosphere.localTitan':
    'Un solo lugar de Titán, latitud {min}° a {max}°, atravesado el {date} en el descenso. La última fila es la primera lectura a nivel del suelo; las lecturas siguientes van de {low} a {high} K.',
  'bi.atmosphere.site': 'Latitud leída en: {title}, DOI {doi}.',
  'bi.atmosphere.altitude': 'Sobre 1 bar',
  'bi.atmosphere.pressure': 'Presión',
  'bi.atmosphere.temperature': 'Temperatura',
  'bi.atmosphere.local':
    'Un solo punto del globo, latitud {min}° a {max}°, atravesado el {date}. El artículo del equipo lo sitúa en el borde de una mancha caliente a 5 µm del cinturón ecuatorial norte.',
  'bi.atmosphere.adjusted':
    'A partir de {altitude}, el equipo ajustó la adiabática seca a los datos: esas filas no son puntos medidos.',
  'bi.atmosphere.citation':
    '{authors} ({year}), {title}, NASA Planetary Data System, DOI {doi}. {reference} Leído el {date}.',
  'bi.atmosphere.absent':
    'Ningún perfil de temperatura y presión de la baja atmósfera se publica como datos en el Planetary Data System de la NASA para este planeta: {count} colecciones leídas el {date}, ninguna lo es.',
  'bi.missions.countAtDate': '{count}, de las cuales {active} en esta fecha',
  'bi.missions.countAllAtDate': '{count}, todas en esta fecha',
  'bi.missions.none':
    'Ninguna misión de este archivo declara este cuerpo entre sus objetivos.',
  'bi.missions.span': 'del {from} al {to}',
  'bi.missions.spanUndeclared': 'fechas no declaradas',
  'bi.missions.spanEndOnly': 'hasta el {to}, inicio no declarado',
  'bi.missions.spanOpen': 'desde el {from}, fin no declarado',
  'bi.missions.atDate': 'había comenzado en la fecha de la escena',
  'bi.missions.note':
    'Lo que el archivo del PDS declara para cada misión: el intervalo de sus datos y los cuerpos que toma como objetivos, leído el {date}. Un objetivo declarado no es un registro de observaciones, y el inicio es el del proyecto, no el lanzamiento.',
  'bi.instruments.investigations': 'Investigaciones en las que figura',
  'bi.instruments.hostEmpty': '(ningún instrumento declarado)',
  'bi.instruments.absent':
    'El archivo del PDS no declara aquí ninguna investigación, y por tanto ningún instrumento.',
  'bi.instruments.absentNote': 'Leído en el archivo del PDS el {date}.',
  'bi.instruments.pageNote':
    'Nombres de los instrumentos: {publisher}, página leída el {date}. El archivo del PDS no conoce esta nave. Para leer:',
  'bi.instruments.note':
    'Lo que el archivo del PDS declara que lleva esta sonda, leído el {date}. Cada nombre es el que publica el archivo, y el identificador debajo es su cita.',
  'place.marker.hint':
    'Vista orientada hacia este lugar. Acércate para ver los nombres de la superficie.',
  'place.marker.announce':
    '{place}, {body}: la vista está orientada hacia este lugar. Acércate para ver los nombres de la superficie.',
  'bi.places.count':
    '{observed} observadas de {evaluated} evaluadas en el conjunto ODE publicado.',
  'bi.places.countNamed': '{named} con nombre en el catálogo de la UAI.',
  'bi.places.search': 'Formación con nombre',
  'bi.places.hint':
    'Escriba el nombre de una formación para ver qué orbitadores la observaron.',
  'bi.places.unknown': 'Ninguna formación de este cuerpo lleva ese nombre.',
  'bi.places.none':
    'Ninguna huella publicada por el Orbital Data Explorer toca esta formación.',
  'bi.places.notEvaluated':
    'Esta formación no se evaluó en el conjunto de datos ODE publicado actualmente.',
  'bi.places.unavailable':
    'No se pudieron cargar las observaciones de esta formación.',
  'bi.places.observations': 'Observaciones: {count}, {span}',
  'bi.places.observationsUndated':
    'Observaciones: {count}, fechas no publicadas',
  'bi.places.firstLabel': 'Primera observación (etiqueta PDS)',
  'bi.places.announce': '{name}, instrumentos: {count}',
  'bi.places.uncovered':
    'Solo se encontraron huellas de observaciones, en el Orbital Data Explorer de la NASA, para estos cuerpos: {bodies}. No se encontró ningún servicio público de huellas para este cuerpo.',
  'bi.cities.label': 'Ciudades en 3D',
  'bi.cities.hint':
    'Ciudades cuyos edificios se dibujan en 3D al acercarse. Elija una para sumergirse en ella.',
  'bi.cities.go': 'Sumergirse en {city}',
  'bi.cities.diving': 'Descendiendo a {city}',
  'bi.notable.label': 'Lugares notables',
  'bi.notable.hint':
    'Lugares nombrados por la UAI que merecen el viaje. Elija uno para descender; la nota dice por qué y de dónde viene.',
  'bi.notable.go': 'Descender a {place}',
  'bi.notable.diving': 'Descendiendo a {place}',
  'bi.notable.sources': 'Fuentes',
  'bi.notable.iau': 'Ficha de la UAI',
  'bi.cities.night':
    'Es de noche en este lugar en la fecha mostrada: solo el resplandor de la ciudad ilumina el suelo.',
  'bi.notable.night':
    'Es de noche en este lugar en la fecha mostrada: el suelo queda oscuro.',
  'bi.notable.morning': 'Ir a la próxima mañana aquí',
  'bi.notable.polar':
    'En esta estación el Sol apenas sale en este lugar: el suelo queda oscuro.',
  'bi.landing.label': 'Lugares de aterrizaje',
  'bi.walk.show': 'Ver los pasos de los astronautas',
  'bi.walk.state':
    '{people}, {day}. Cada línea une los lugares donde estuvo uno de ellos, hallados en las fotos, las películas y las palabras de la misión. Vuelva a ese día y acelere el reloj: caminan.',
  'bi.walk.drove':
    'La línea verde es la ruta de su coche; cuando van a bordo, su propia línea se interrumpe.',
  'bi.walk.untimed': 'Las horas de {people} ese día no están publicadas.',
  'bi.walk.before': 'En esta fecha, nadie ha caminado aquí todavía.',
  'bi.route.show': 'Ver su ruta',
  'bi.route.state':
    'Hasta el {day}: {distance} recorridos en {sols} días marcianos. Trazado:',
  'bi.route.partial': 'Su última posición publicada; después rodó más lejos.',
  'bi.route.before': 'En esta fecha, {rover} aún no ha llegado a Marte.',
  'bi.landing.hint':
    'Dónde se posaron las naves, por orden de fecha. Elija una para descender hasta ella. La nave en sí no está dibujada.',
  'bi.landing.image':
    'Aquí la imagen del suelo llega a {metres} m por píxel. La banda de la fuente indica su fecha, que no es la del aterrizaje.',
  'bi.landing.noImage':
    'No hay imagen fina en este punto exacto: lo que ve es el mapa general de este mundo.',
  'bi.impact.label': 'Puntos de impacto',
  'bi.impact.hint':
    'Lo que cayó en la Luna, allí donde se ha localizado: etapas de cohete estrelladas a propósito, sondas al final de su misión, aterrizajes fallidos. LRO fotografió sus huellas, salvo la de LCROSS, que cayó en una sombra donde ninguna cámara puede ver. Por orden de fecha.',
  'bi.impact.image':
    'Aquí la imagen del suelo llega a {metres} m por píxel. La banda de la fuente indica su fecha, que no es la del impacto.',
  'bi.impact.hintOther':
    'Lo que cayó en este mundo, por orden de fechas. La nave en sí no está dibujada.',
  'bi.landing.within':
    'La fuente lo sitúa con un margen de {km} km: la nave está en algún punto de ese círculo.',
  'bi.landing.noMargin':
    'La fuente no da un margen de error para esta posición.',
  'bi.landing.position': 'Posición',
  'bi.cities.name.lyon-bdtopo': 'Lyon',
  'bi.cities.name.marseille-bdtopo': 'Marsella',
  'bi.cities.name.toulouse-bdtopo': 'Toulouse',
  'bi.cities.name.nice-bdtopo': 'Niza',
  'bi.cities.name.bordeaux-bdtopo': 'Burdeos',
  'bi.cities.name.lille-bdtopo': 'Lila',
  'bi.cities.name.nantes-bdtopo': 'Nantes',
  'bi.cities.name.strasbourg-bdtopo': 'Estrasburgo',
  'bi.cities.name.montpellier-bdtopo': 'Montpellier',
  'bi.cities.name.rennes-bdtopo': 'Rennes',
  'bi.cities.name.grenoble-bdtopo': 'Grenoble',
  'bi.cities.name.toulon-bdtopo': 'Tolón',
  'bi.cities.name.dijon-bdtopo': 'Dijon',
  'bi.cities.name.angers-bdtopo': 'Angers',
  'bi.cities.name.reims-bdtopo': 'Reims',
  'bi.cities.name.nimes-bdtopo': 'Nimes',
  'bi.cities.name.saintetienne-bdtopo': 'Saint-Étienne',
  'bi.cities.name.newyork-opendata': 'Nueva York',
  'bi.cities.name.london-overture': 'Londres',
  'bi.cities.name.amsterdam-3dbag': 'Ámsterdam',
  'bi.cities.name.rotterdam-3dbag': 'Róterdam',
  'bi.cities.name.denhaag-3dbag': 'La Haya',
  'bi.cities.name.utrecht-3dbag': 'Utrecht',
  'bi.cities.name.eindhoven-3dbag': 'Eindhoven',
  'bi.cities.name.chicago-overture': 'Chicago',
  'bi.cities.name.singapore-overture': 'Singapur',
  'bi.cities.name.sydney-overture': 'Sídney',
  'bi.cities.name.tokyo-plateau': 'Tokio',
  'bi.cities.name.osaka-plateau': 'Osaka',
  'bi.cities.name.kyoto-plateau': 'Kioto',
  'bi.cities.name.vienna-fmzk': 'Viena',
  'bi.cities.name.munich-lod2': 'Múnich',
  'bi.cities.name.cologne-lod2': 'Colonia',
  'bi.cities.name.sanfrancisco-datasf': 'San Francisco',
  'bi.cities.name.boston-bpda': 'Boston',
  'bi.cities.name.toronto-massing': 'Toronto',
  'bi.cities.name.buenosaires-tejido': 'Buenos Aires',
  'bi.cities.name.melbourne-footprints': 'Melbourne',
  'bi.cities.name.losangeles-overture': 'Los Ángeles',
  'bi.cities.name.miami-overture': 'Miami',
  'bi.cities.name.seattle-overture': 'Seattle',
  'bi.cities.name.lasvegas-overture': 'Las Vegas',
  'bi.cities.name.saopaulo-overture': 'São Paulo',
  'bi.cities.name.warsaw-overture': 'Varsovia',
  'bi.cities.name.stockholm-overture': 'Estocolmo',
  'bi.cities.name.prague-overture': 'Praga',
  'bi.cities.name.oslo-overture': 'Oslo',
  'bi.cities.name.paris-bdtopo': 'París',
  'bi.cities.name.berlin-lod2': 'Berlín',
  'bi.cities.name.nairobi-overture': 'Nairobi',
  'bi.places.note':
    'Huellas leídas en el Orbital Data Explorer de la NASA (PDS Geosciences Node), productos creados hasta el {date}. No se cuenta un producto cuya huella cubre también el antípoda de la formación, como un mapa global.',
  'inspect.title': 'El tiempo en un punto',
  'inspect.hint.pick':
    'Haz clic o toca el globo, o introduce coordenadas, para leer las capas activas.',
  'inspect.hint.noLayers':
    'No hay ninguna capa inspeccionable activa. Activa una capa de modelo (temperatura, presión, humedad, lluvia, nubes o viento) en el panel meteorológico. El inspector nunca activa una por ti.',
  'inspect.hint.images':
    'Las capas de satélite y de NASA GIBS son imágenes: aquí no se leen.',
  'inspect.lat': 'Latitud',
  'inspect.lon': 'Longitud',
  'inspect.go': 'Leer este punto',
  'inspect.center': 'Usar el centro de la vista',
  'inspect.offGlobe': 'El centro de la vista no está sobre el globo.',
  'inspect.badCoords':
    'Introduce una latitud de −90 a 90 y una longitud de −180 a 180.',
  'inspect.details': 'Fuente y fecha',
  'inspect.expand': 'Mostrar la ficha completa',
  'inspect.collapse': 'Mostrar menos',
  'inspect.about': 'Sobre estos valores',
  'inspect.summary': 'Lecturas en este punto',
  'inspect.caveat':
    'Los valores se interpolan a partir de una malla de modelo. No son una medición en este punto exacto.',
  'inspect.selected': 'Punto elegido: {lat}, {lon}.',
  'inspect.var.temperature': 'Temperatura (2 m)',
  'inspect.var.pressure': 'Presión a nivel del mar',
  'inspect.var.humidity': 'Humedad relativa',
  'inspect.var.precipitation': 'Precipitación',
  'inspect.var.cloudCover': 'Nubosidad (modelo)',
  'inspect.var.wind': 'Viento (10 m)',
  'inspect.msg.missing': 'El modelo no da ningún valor en este punto.',
  'inspect.msg.outOfCoverage': 'Fuera de la cobertura de la malla.',
  'inspect.msg.stale':
    'Desactualizado: la malla cargada es de otra hora, así que no se muestra ningún valor.',
  'inspect.msg.staleError':
    'La actualización falló. La malla cargada es de otra hora, así que no se muestra ningún valor.',
  'inspect.msg.updating': 'Actualizando para la nueva fecha…',
  'inspect.msg.outOfRange': 'Esta fecha está fuera del rango del modelo.',
  'inspect.msg.error': 'No se pudieron cargar los datos.',
  'inspect.msg.loading': 'Cargando…',
  'inspect.wind.calm': 'Calma: sin dirección significativa',
  'inspect.wind.from': 'Procedencia: {dir} · {deg}°',
  'inspect.dir.N': 'N',
  'inspect.dir.NE': 'NE',
  'inspect.dir.E': 'E',
  'inspect.dir.SE': 'SE',
  'inspect.dir.S': 'S',
  'inspect.dir.SW': 'SO',
  'inspect.dir.W': 'O',
  'inspect.dir.NW': 'NO',
  'inspect.precip.rate': 'Tasa instantánea (GFS)',
  'inspect.precip.accumulation': 'Acumulada en la hora anterior',
  'inspect.precip.none': 'Sin precipitación',
  'inspect.meta.source': 'Fuente',
  'inspect.meta.nature': 'Naturaleza',
  'inspect.meta.effective': 'Válido para',
  'inspect.meta.requested': 'Hora pedida',
  'inspect.meta.offset': '{h} h respecto a la hora pedida',
  'inspect.meta.grid': 'Malla',
  'inspect.meta.gridValue': 'malla de {step}°, interpolada',
  'craft.approach': 'Acercarse en la escena',
  'craft.approachNeedsExplo':
    'Acercarse en la escena requiere el modo Explo (distancias reales).',
  'craft.presence.shown':
    '{name}: modelo situado en la posición real. Tamaño ampliado y orientación ilustrativos, no son mediciones.',
  'craft.presence.loading': 'Cargando el modelo de {name}…',
  'craft.presence.failed':
    'No se pudo cargar el modelo de {name}: solo se muestra su marcador.',
  'craft.presence.unavailable':
    '{name} no tiene posición en esta fecha: no se muestra ningún modelo.',
  'craft.presence.hidden':
    'Modelo de {name} oculto: solo se muestra su marcador.',
  'craft.presence.pending':
    '{name}: hay un modelo 3D, pero es demasiado pequeño para verlo desde aquí.',
  'craft.presence.retry': 'Reintentar',
  'craft.presence.suspended':
    '{name}: el modelo 3D solo existe a escala real. Pasa al modo Exploración para verlo.',
  'craft.presence.goExplo': 'Pasar a Exploración',
  'craft.presence.noModel':
    '{name}: posición real, solo marcador. Galaxy no tiene un modelo 3D fiable, así que no se dibuja ninguno.',
  'craft.presence.hide': 'Ocultar el modelo',
  'craft.presence.show': 'Mostrar el modelo',
  'craft.presence.fill': 'Luz de lectura (no física)',
  'craft.presence.leave': 'Volver a la vista general',
  'webxr.menu.title': 'Destinos',
  'webxr.menu.hint': 'Apunte y use gatillo o pellizco · Cerrar: agarre izq.',
  'webxr.tour.next':
    'Gatillo izquierdo: siguiente · Agarre izquierdo: cerrar la visita',
  'webxr.tour.wait': 'La visita continúa sola',
  'webxr.tour.craftSkipped': 'Aproximación e inspección de naves: no en RV.',
  'webxr.tour.viewSkipped': 'Punto de vista pedido: no reproducido en RV.',
  'webxr.tour.diveSkipped': 'Inmersión en un lugar: no mostrada en RV.',
  'webxr.tour.placeSkipped': 'Objeto no alcanzable en RV: se queda aquí.',
  'webxr.tour.more':
    'Gatillo izquierdo: continuar · Agarre izquierdo: cerrar la visita',
  'craft.presence.announceShown': 'Modelo de {name} mostrado en la escena',
  'craft.button': 'Inspeccionar en 3D',
  'craft.issButton': 'Inspeccionar la ISS en 3D',
  'craft.hubbleButton': 'Inspeccionar el Hubble en 3D',
  'craft.aquaButton': 'Inspeccionar el satélite Aqua en 3D',
  'craft.terraButton': 'Inspeccionar el satélite Terra en 3D',
  'craft.noModel':
    'No hay aquí un modelo 3D fiable de esta sonda: no se dibuja nada en lugar de una forma inventada.',
  'craft.title': '{name}: inspección en 3D',
  'craft.close': 'Cerrar la inspección',
  'craft.reset': 'Restablecer la vista',
  'craft.loading': 'Cargando el modelo 3D…',
  'craft.failed': 'No se pudo cargar el modelo 3D. La escena no ha cambiado.',
  'craft.unavailable':
    'La inspección en 3D no está disponible: el contexto gráfico no responde.',
  'craft.help':
    'Arrastre o use las flechas para girar el modelo. Rueda, pellizco o teclas + y - para hacer zoom. Inicio restablece la vista, Escape la cierra.',
  'craft.scale':
    'Escala de presentación: aquí la nave se muestra ampliada para poder inspeccionarla. En la escena astronómica también se muestra con un tamaño ampliado fijo, en su posición real; ninguno de los dos tamaños es su tamaño real.',
  'craft.fidelity':
    'Modelo representativo de la colección 3D Resources de la NASA. Sus proporciones y detalles son los del archivo: este proyecto no los ha comprobado con planos de ingeniería.',
  'craft.rights':
    'La NASA indica que el contenido usado para representar modelos 3D en general no está sujeto a derechos de autor en Estados Unidos (NASA Images and Media Usage Guidelines, leído el 2026-11-23). No se sugiere ningún respaldo de la NASA.',
  'craft.parts': 'Piezas con nombre en el archivo',
  'craft.partsNone':
    'Este modelo es un solo bloque: su archivo no nombra piezas separadas.',
  'craft.instruments': 'Instrumentos declarados en el archivo del PDS',
  'craft.instrumentsNoteFrom':
    'Fuente de la lista: {publisher}. El modelo 3D no indica dónde está cada instrumento.',
  'craft.instrumentsNote':
    'La lista procede del registro de contexto del PDS, no del modelo 3D: el modelo no indica dónde está cada instrumento.',
  'craft.provenance': 'Procedencia',
  'craft.source': 'Archivo de origen',
  'craft.credit': 'Crédito: {credit}',
  'craft.file': '{kb} KB, {tris} triángulos, SHA-256 {hash}…',
  'craft.derived':
    'Archivo servido derivado del archivo de la NASA (SHA-256 {hash}…): se retiraron {count} referencias a texturas que la NASA no publica. No se añadió ni se inventó nada.',
  'craft.omitted':
    'Presentación: {count} piezas del archivo de la NASA, flotando separadas de la nave ({tris} triángulos), no se muestran. El archivo servido no se modifica.',
  'craft.dimensionsNote':
    'Dimensiones documentadas, leídas en la fuente citada: no se miden en el modelo, que se muestra a otra escala, ampliada.',
  'craft.dimension': '{label}: {value} m, fuente:',
  'craft.opened': 'Inspeccionando {name} en 3D.',
  'craft.closed': 'De vuelta a la vista anterior.',
  'craft.partOn': '{part} resaltada.',
  'craft.partOff': 'Resaltado retirado.',
  'sat.kind': 'Objeto en órbita',
  'sat.group.stations': 'Grupo: estaciones espaciales',
  'sat.group.visual': 'Grupo: objetos más brillantes',
  'sat.unknown': 'no publicado',
  'sat.norad': 'Número de catálogo NORAD',
  'sat.designator': 'Designación internacional (COSPAR)',
  'sat.period': 'Período orbital',
  'sat.minutes': '{n} min',
  'sat.altitudes': 'Altitud, del perigeo al apogeo',
  'sat.altitudesValue': '{perigee} a {apogee} km',
  'sat.inclination': 'Inclinación',
  'sat.eccentricity': 'Excentricidad',
  'sat.epoch': 'Época de los elementos',
  'sat.validity': 'Elementos válidos',
  'sat.validityValue': 'del {from} al {to}',
  'sat.altitude': 'Altitud ahora (SGP4)',
  'sat.km': '{n} km',
  'sat.speed': 'Velocidad ahora (SGP4)',
  'sat.kmPerS': '{n} km/s',
  'sat.over': 'Sobre (SGP4)',
  'sat.outside':
    'En la fecha de la escena estos elementos están fuera de su validez: el objeto no se dibuja en lugar de dibujarse en el lugar equivocado.',
  'sat.model.iss':
    'La ISS tiene un modelo 3D (NASA 3D Resources). Puedes inspeccionarlo o acercarte en la escena: se muestra con un tamaño ampliado fijo, en su posición calculada.',
  'sat.model.hubble':
    'El Telescopio Espacial Hubble tiene un modelo 3D (NASA 3D Resources). Puedes inspeccionarlo o acercarte en la escena: se muestra con un tamaño ampliado fijo, en su posición calculada.',
  'sat.model.aqua':
    'El satélite Aqua (sistema de observación de la Tierra de la NASA) tiene un modelo 3D (NASA 3D Resources). Puedes inspeccionarlo o acercarte en la escena: se muestra con un tamaño ampliado fijo, en su posición calculada.',
  'sat.model.terra':
    'El satélite Terra (sistema de observación de la Tierra de la NASA) tiene un modelo 3D (NASA 3D Resources). Puedes inspeccionarlo o acercarte en la escena: se muestra con un tamaño ampliado fijo, en su posición calculada.',
  'sat.model.none':
    'No hay modelo 3D de este objeto: sigue siendo un punto en lugar de una forma inventada.',
  'sat.source':
    'Elementos de CelesTrak (18th Space Defense Squadron), leídos el {date} UTC por el servicio de datos de Galaxy y propagados con SGP4. El error crece unos kilómetros por día en torno a la época. Altitud, velocidad y posición se calculan, no se miden.',
  'sat.opened': '{name}: ficha del satélite abierta.',
  'sat.search.label': 'Buscar un satélite',
  'sat.search.placeholder': 'Escriba un nombre, por ejemplo ISS',
  'sat.follow': 'Seguir este objeto',
  'sat.unfollow': 'Dejar de seguir',
  'sat.following':
    '{name}: la cámara sigue el objeto. Gire, acerque o deje de seguir en cualquier momento.',
  'sat.followChip': 'Siguiendo {name}',
  'sat.followEnded': '{name}: seguimiento detenido.',
  'sat.followEndedOutside':
    '{name}: seguimiento detenido, los elementos no son válidos en esta fecha.',
  'sat.followEndedNoSolution':
    '{name}: seguimiento detenido, SGP4 no tiene posición para esta fecha.',
  'sat.path':
    'Trazado de la órbita: un periodo por delante de la fecha de la escena, calculado por SGP4 a partir de los elementos. No es una medición, y no se dibuja ningún trazado del pasado. Las flechas indican el sentido del movimiento.',
  'sat.pathTruncated':
    'El trazado se detiene donde los elementos dejan de ser válidos.',
  'sx.open': 'Explorar este sistema',
  'sx.unavailable': 'No se pudo cargar la exploración del sistema.',
  'sx.title': 'El sistema {name}',
  'sx.back': 'Volver a la vecindad',
  'sx.reset': 'Todo el sistema',
  'sx.compare': 'Comparar con el Sistema Solar',
  'sx.scale':
    'Una unidad es una unidad astronómica (la distancia Tierra-Sol). Las órbitas se dibujan de frente.',
  'sx.field': 'Campo de visión: {au} UA de ancho',
  'sx.help':
    'Arrastrar para girar, rueda o pellizco para acercar, tocar una estrella o una órbita. Teclado: flechas para girar, + y - para acercar, Inicio para todo el sistema, Escape para volver a la vecindad. La lista da el mismo acceso.',
  'sx.list': 'En este sistema',
  'sx.listStar': '{name} (estrella)',
  'sx.listPlanet': '{name} (planeta)',
  'sx.listPlanetNoOrbit': '{name} (planeta, órbita no dibujada)',
  'sx.opened':
    'Sistema {name} abierto: {stars} estrellas en el catálogo, {planets} planetas catalogados.',
  'sx.selected': '{name} seleccionado',
  'sx.closed': 'De vuelta a la vecindad solar.',
  'sx.archiveUnavailable':
    'No se pudo leer el archivo de planetas: solo se muestran las estrellas.',
  'sx.doc.noPlanets':
    'Ninguna órbita que dibujar: el archivo no lista ningún planeta para este sistema (instantánea del {date}). Eso no significa que no tenga.',
  'sx.doc.noAxis':
    'Ninguna órbita que dibujar: sus planetas no tienen semieje mayor ni masa estelar para derivarlo. Sus datos están en la lista.',
  'sx.missingHosts':
    'Reconocidos en la capa del cielo pero ausentes de la instantánea detallada: {hosts}.',
  'sx.star.separation': 'Separación proyectada con {name}',
  'sx.star.separationValue':
    '{au} UA (derivada de las posiciones del catálogo: un mínimo, la distancia a lo largo de la línea de visión es desconocida)',
  'sx.star.teff': 'Temperatura efectiva',
  'sx.star.radius': 'Radio',
  'sx.star.mass': 'Masa',
  'sx.star.noHost': 'Ningún planeta del archivo se atribuye a esta estrella.',
  'sx.star.hostOf':
    'NASA Exoplanet Archive: anfitriona «{host}», {count} planetas catalogados dibujados o listados aquí.',
  'sx.star.trueSize':
    'La estrella se dibuja con su radio publicado; su punto mantiene un tamaño constante en pantalla para encontrarla de lejos.',
  'sx.star.archiveStars':
    'El archivo cuenta {n} estrellas en este sistema; el catálogo de la vecindad agrupa {m} aquí (una compañera a más de un minuto de arco tiene su propio marcador).',
  'sx.planet.star': 'Estrella anfitriona',
  'sx.planet.eccentricity': 'Excentricidad',
  'sx.planet.eccZero': '0 (publicada; a menudo fijada en cero por el ajuste)',
  'sx.planet.eccUnknown':
    'no publicada: la órbita es un círculo discontinuo en su semieje mayor',
  'sx.planet.range': 'Distancia a la estrella',
  'sx.planet.rangeValue': 'de {q} a {Q} UA',
  'sx.planet.inclination': 'Inclinación',
  'sx.planet.mass': 'Masa',
  'sx.planet.noOrbit':
    'Ni semieje mayor ni masa estelar para derivarlo: la órbita no se dibuja.',
  'sx.planet.position':
    'No se sabe dónde está el planeta en su órbita: su nombre marca la órbita, no el planeta.',
  'sx.planet.radiusCalculated':
    'Su radio no se midió: el archivo lo calcula a partir de la masa.',
  'sx.planet.controversial':
    'El archivo señala este planeta como controvertido.',
  'sx.planet.circumbinary':
    'El archivo lo clasifica como circumbinario (en órbita alrededor de dos estrellas).',
  'sx.tag.calculated': 'valor calculado por el archivo',
  'sx.tag.zoneInput': 'dato de entrada calculado por el archivo',
  'sx.tag.derived': 'valor derivado aquí, tercera ley de Kepler',
  'sx.tag.minimum': 'masa mínima, m sin i',
  'sx.tag.trueMass': 'masa',
  'sx.unit.kelvin': '{v} K',
  'sx.unit.solarRadii': '{v} radios solares',
  'sx.unit.solarMasses': '{v} masas solares',
  'sx.unit.earthMasses': '{v} masas terrestres',
  'sx.unit.degrees': '{v}°',
  'sx.table.title': 'Comparar los planetas',
  'sx.table.planet': 'Planeta',
  'sx.table.caption':
    'Periodo en días, semieje mayor en UA, masa en masas terrestres, radio en radios terrestres. † calculado por el archivo; ‡ derivado aquí (tercera ley de Kepler); ≥ masa mínima (m sin i); un guion: no publicado.',
  'sx.compare.note':
    'Círculos grises discontinuos: las órbitas de los planetas del Sistema Solar a la misma escala (semiejes mayores, NSSDCA), centradas en {name}.',
  'sx.compare.ring': '{name} (Sistema Solar)',
  'sx.hz': 'Zona habitable (calculada)',
  'sx.hz.note':
    'Bandas verdes: la zona habitable calculada aquí (Kopparapu et al. 2014, modelo climático de un planeta similar a la Tierra), dibujada alrededor de {name}. Pálida: límites optimistas (Marte primitivo a Venus reciente); marcada: límites conservadores. Es un rango de modelo, no una medición ni un veredicto de habitabilidad. La luminosidad se deriva del radio y la temperatura de la estrella. Solo se cuenta la estrella anfitriona: se ignora la luz de una estrella compañera. Un planeta dentro de la zona no es por ello habitable.',
  'sx.hz.zone': 'Zona habitable (calculada)',
  'sx.hz.zoneValue': '{a} a {b} UA conservadora; {c} a {d} UA optimista',
  'sx.hz.unavailable':
    'No calculada: el archivo no publica el radio y la temperatura de esta estrella, o la temperatura está fuera de 2600 a 7200 K (validez del modelo).',
  'sx.hz.insolation': 'Luz recibida (calculada)',
  'sx.hz.insolationValue':
    '{v} veces la de la Tierra, en el semieje mayor; media en una órbita {m} veces',
  'sx.hz.place': 'Respecto a la zona habitable',
  'sx.hz.insolationAxis':
    '{v} veces la de la Tierra, en el semieje mayor (excentricidad no publicada: sin media sobre la órbita)',
  'sx.hz.placeValue':
    '{p}; juzgado en el semieje mayor, una órbita excéntrica puede salir de la zona',
  'sx.hz.circumbinary':
    'No calculada: estos planetas giran alrededor de un par de estrellas, lo que este modelo de una sola estrella no cubre.',
  'sx.hz.place.tooHot': 'más cerca que el límite interior optimista',
  'sx.hz.place.optimisticInner':
    'en la zona optimista, dentro de la conservadora',
  'sx.hz.place.conservative': 'en la zona conservadora',
  'sx.hz.place.optimisticOuter':
    'en la zona optimista, más allá de la conservadora',
  'sx.hz.place.tooCold': 'más lejos que el límite exterior optimista',
  'sx.res.near': 'cerca de {p}:{q} (diferencia de {d} %)',
  'sx.res.label': 'Cociente de períodos',
  'sx.res.in': '{r} con el siguiente planeta interior ({name})',
  'sx.res.out': '{r} con el siguiente planeta exterior ({name})',
  'sx.res.note':
    'Los cocientes de períodos usan solo períodos orbitales publicados. «Cerca de» significa a menos del 1 % de un cociente de números enteros pequeños, lo que no es una resonancia: haría falta el ángulo resonante, que exige longitudes orbitales que este archivo no da aquí. Un cociente elegido al azar cae así de cerca de una de estas fracciones en alrededor del {v} % de los casos, si los cocientes se eligieran log-uniformemente entre 1,05 y 6. Ilustra la proximidad bajo esa hipótesis; no es una probabilidad astrofísica ni una probabilidad de resonancia.',
  'sx.read.title': 'Cómo leer esta vista',
  'sx.read.measured':
    'Medido: la posición, la distancia y el movimiento de las estrellas (Gaia DR3 o HYG), y la separación proyectada entre dos estrellas del sistema.',
  'sx.read.catalogued':
    'Catalogado: los planetas y sus órbitas, del NASA Exoplanet Archive (instantánea del {date}). Cada valor indica cuándo el archivo lo calculó en lugar de tomarlo de una publicación.',
  'sx.read.derived':
    'Derivado aquí: un semieje mayor calculado a partir del periodo y de la masa estelar (tercera ley de Kepler), señalado como tal.',
  'sx.read.illustrative':
    'Ilustrativo: las órbitas se dibujan de frente porque su orientación en el cielo no se publica (el nodo nunca, la inclinación rara vez); una banda va de la menor a la mayor distancia a la estrella; un círculo discontinuo indica una excentricidad no publicada; los colores solo distinguen las órbitas.',
  'sx.read.unknown':
    'Desconocido: dónde está cada planeta en su órbita, la inclinación de las órbitas, la distancia entre las estrellas a lo largo de la línea de visión. No se dibuja nada para ello.',
  'sx.sources':
    'Estrellas: catálogo de la vecindad (Gaia DR3 o HYG). Planetas y estrella anfitriona: NASA Exoplanet Archive, tabla pscomppars, instantánea del {date}.',
  'sx.sourcesStars': 'Estrellas: catálogo de la vecindad (Gaia DR3 o HYG).',
  'sx.star.spectral': 'Tipo espectral (catálogo de la vecindad)',
  'sx.star.spectralArchive': 'Tipo espectral (archivo)',
  'sx.backSky': 'Volver al cielo',
  'sx.closedSky': 'De vuelta al cielo.',
  'sx.unknownHost':
    'Este sistema planetario no está en el catálogo del cielo: la exploración no se abre.',
  'sx.star.distanceArchive': 'Distancia al Sol (archivo)',
  'sx.star.originArchive':
    'Estrella conocida solo por el NASA Exoplanet Archive (no está en el catálogo de la vecindad): sus otras estrellas, si las hay, no se sitúan, porque el archivo da su número, no sus posiciones.',
  'sx.star.circumbinary':
    'Al menos un planeta gira aquí alrededor de una PAREJA de estrellas (circumbinario en el archivo): su órbita se dibuja alrededor del centro del sistema, y no se dibuja ninguna estrella sola, porque las posiciones de las dos estrellas no están en los datos.',
  'sx.star.archiveStarsSky': 'El archivo cuenta {n} estrellas en este sistema.',
  'sx.helpSky':
    'Arrastrar para girar, rueda o pellizco para acercar, tocar una estrella o una órbita. Teclado: flechas para girar, + y - para acercar, Inicio para todo el sistema, Escape para volver al cielo. La lista da el mismo acceso.',
  'sx.read.measuredSky':
    'Publicado: la distancia del sistema y los parámetros de su estrella anfitriona, tal como los da el archivo.',
  'sx.sourcesSky':
    'Estrella y planetas: NASA Exoplanet Archive, tabla pscomppars, instantánea del {date}.',
  'obs.label': 'Seguir observando',
  'obs.tour': 'Visita guiada: {title}',
  'obs.tourPlace': 'Visita guiada: {title} ({place})',
  'obs.orbit': '{probe}, en órbita desde el {date}',
  'obs.contact': '{probe}, en contacto con el cuerpo el {date}',
  'obs.flyby': '{probe}, sobrevuelo el {date}',
  'obs.mission': '{probe}, misión declarada para este cuerpo',
  'obs.missionFrom': '{probe}, junto a este cuerpo desde el {date}',
  'obs.bodyOrbit': '{body}: inserción orbital el {date}',
  'obs.bodyContact': '{body}: contacto el {date}',
  'obs.bodyFlyby': '{body}: máximo acercamiento el {date}',
  'obs.bodyMission': '{body}: objetivo de la misión',
  'obs.bodyMissionFrom': '{body}: junto a este cuerpo desde el {date}',
  'obs.seen': 'Ver el lado que fotografió la sonda, iluminado como el {date}',
  'obs.seenFrom': 'Verla como {probe} el {date}',
  'obs.inspect': 'Inspeccionar {probe} en 3D',
  'obs.event': 'Próximo evento: {event}, el {date}',
  'earthEvents.fireballs.label': 'Bolas de fuego (NASA/JPL)',
  'earthEvents.fireballs.note':
    'Los mayores meteoros vistos por los sensores del gobierno de Estados Unidos en los {days} días anteriores a la fecha de la escena. El círculo crece con la energía, en kilotones de TNT (kt). La lista no está completa, y la NASA no ha verificado cada suceso. La masa se calcula a partir de la energía y la velocidad.',
  'earthEvents.fireballs.altitude': 'estallido a {altitude} de altitud',
  'earthEvents.fireballs.speed': '{speed} km/s',
  'earthEvents.fireballs.mass': 'unas {mass} t',
  'earthEvents.meteorites.label': 'Meteoritos (Museo de Londres)',
  'earthEvents.meteorites.note':
    'Las piedras del cielo que alguien vio caer y que luego se encontraron, desde el año 861, las más pesadas halladas por casualidad (una tonelada o más), y las de la Luna y Marte. Solo se dibujan las conocidas en la fecha de la escena: retroceda en el tiempo y el mapa se vacía. El círculo crece con el peso. El catálogo termina en junio de 2002.',
  'earthEvents.meteorites.search': 'Buscar un meteorito por su nombre',
  'earthEvents.meteorites.stone': 'piedra',
  'earthEvents.meteorites.iron': 'hierro',
  'earthEvents.meteorites.mixed': 'piedra y hierro',
  'earthEvents.meteorites.seen': 'visto caer',
  'earthEvents.meteorites.found': 'encontrado',
  'earthEvents.meteorites.moon': 'venido de la Luna',
  'earthEvents.meteorites.mars': 'venido de Marte',
  'earthEvents.meteorites.vesta': 'venido probablemente de Vesta',
  'earthEvents.meteorites.unweighed': 'peso no publicado',
  'earthEvents.cyclones.label': 'Huracanes, tifones, ciclones',
  'earthEvents.cyclones.note':
    'Un solo fenómeno, tres nombres: cambia con el océano. Primero los de la fecha mostrada, luego los más fuertes desde 2000. Su ruta enrojece con el viento, con la misma escala estadounidense en todas partes.',
  'earthEvents.cyclones.none':
    'Ninguna tormenta de esta fuerza en esta fecha. Las más fuertes desde 2000:',
  'earthEvents.cyclones.search': 'Buscar una tormenta por su nombre',
  'earthEvents.cyclones.unnamed': 'Sin nombre',
  'earthEvents.cyclones.hurricane': 'huracán de categoría {category}',
  'earthEvents.cyclones.typhoon': 'tifón de categoría {category}',
  'earthEvents.cyclones.cyclone': 'ciclón de categoría {category}',
  'earthEvents.cyclones.wind': 'viento de hasta {wind}',
  'earthEvents.cyclones.land': 'hasta {wind} sobre tierra',
  'earthEvents.cyclones.days': '{days} días de vida',
  'earthEvents.cyclones.provisional': 'registro provisional',
  'earthEvents.craters.label': 'Cráteres de impacto',
  'earthEvents.craters.note':
    'Los 200 cráteres de los que se ha probado que son obra de una roca venida del espacio. De lejos, una marca; de cerca, el círculo tiene el tamaño publicado del cráter, aunque no se vea nada en el suelo. Su edad va de unos años a dos mil millones de años: por eso se dibujan en cualquier fecha. La mayoría están gastados o enterrados.',
  'earthEvents.craters.search': 'Buscar un cráter por su nombre',
  'earthEvents.craters.range': '{low} a {high}',
  'earthEvents.craters.years': '{count} años',
  'earthEvents.craters.manyYears': '{count} de años',
  'earthEvents.craters.about': 'unos {age}',
  'earthEvents.craters.under': 'como máximo {age}',
  'earthEvents.craters.over': 'como mínimo {age}',
  'earthEvents.craters.between': 'entre {low} y {age}',
  'earthEvents.craters.doubtful': '(por confirmar)',
  'earthEvents.craters.crystalline': 'en una roca dura como el granito',
  'earthEvents.craters.sedimentary': 'en una roca en capas como la caliza',
  'earthEvents.craters.mixed': 'en rocas en capas y la roca dura de debajo',
  'earthEvents.craters.coarse': 'lugar publicado con dos kilómetros de margen',
  'earthEvents.craters.ice': 'en el hielo',
  'obs.route': 'Ver la ruta que siguió en Marte',
  'obs.satellites': 'Mostrar los satélites en órbita',
  'obs.neighbourhood': 'Ir al vecindario solar',
  'obs.back': 'Volver a {body}, {date}',
  'obs.note':
    'Cada enlace procede de una medición o de un registro incluidos en Galaxy.',
  'ed.title': 'Observaciones de la atmósfera',
  'ed.info':
    'Hubble (OPAL), observada el {date}, a partir de un mapa fuente de {px} px de ancho; el {share} de la superficie se completa con colores medios medidos, sin detalle inventado.',
  'ed.scene':
    'Fecha de la escena: {date}. No se interpola nada entre dos observaciones, y la fase de rotación del planeta no está fechada: las longitudes de sus formaciones no son las de la escena.',
  'ed.limits':
    'Al comparar observaciones: los colores de todas se calculan del mismo modo, a partir de las medidas del Hubble. La cobertura y la resolución difieren: parte de lo que cambia puede venir de ahí, no del planeta.',
  'ed.compare': 'Comparar con el {date}',
  'ed.loading': 'Cargando la observación del {date}…',
  'ed.unavailable':
    'No se pudo cargar la observación del {date}: la del {shown} sigue en pantalla.',
  'ed.announce': 'Observación del {date} mostrada',
  // D'où viennent la forme et l'axe d'Hauméa et de Quaoar (`ui/shapeOriginBlock`).
  'bi.shapeOrigin':
    'Este mundo pasó por delante de una estrella el {date}: esa noche se midieron su eje y su anillo. Su forma es la que mejor concuerda con la sombra vista entonces y con las variaciones de su brillo. No se sabe en qué sentido gira: Galaxy lo hace girar en el sentido de sus lunas.',
  'bi.shapeOrigin.assumed':
    'La forma de esta luna se midió gracias a una estrella que ocultó el {date} y a las variaciones de su brillo. Se supone que su eje de rotación es el de Haumea, como sugiere esa medición, y no se sabe qué cara muestra en una fecha dada.',
  'bi.shapeOrigin.locked':
    'La forma de esta luna se midió gracias a una estrella que ocultó el {date} y a las variaciones de su brillo. Ese brillo sigue su órbita: como nuestra Luna, siempre muestra la misma cara al mundo que rodea, y así se dibuja aquí. Se supone que su eje es perpendicular a su órbita.',
  'bi.shapeOrigin.twins':
    'La forma de estos dos asteroides se midió gracias a una estrella que ambos ocultaron el {date} y a las variaciones de su brillo. Este mide {size} km. Giran uno alrededor del otro mostrándose siempre la misma cara, cada uno con su lado más largo apuntando al otro, y así se dibujan aquí. Un gran hueco, posible en el sur de Menoetius, no se dibuja.',
  'bi.shapeOrigin.imaged':
    'New Horizons fotografió esta luna de lejos en julio de 2015: unas pocas imágenes, insuficientes para hacer su mapa. Se dibuja como un huevo de {size} km, el tamaño medido, sobre el eje medido, conocido con unos 10 grados de margen. La duración de su día no se conoce con la precisión suficiente para decir qué cara muestra hoy: la que usted ve es arbitraria.',
  'bi.shapeOrigin.twoLobes':
    'Las imágenes muestran dos lóbulos pegados, que no se dibujan.',
  'bi.shapeOrigin.closeUp':
    'Galileo fotografió esta luna el {date}. Se dibuja como un huevo de {size} km, el tamaño que publica la NASA, con su eje largo apuntando a Ida. Es una suposición: la foto más cercana lo permite, sin demostrarlo. Sus cráteres no se dibujan.',
  'bi.shapeOrigin.lobes':
    'Dos cuerpos que se tocan, de {near} y {far} m, dibujados con las dimensiones que el equipo de la misión leyó en las fotos tomadas por Lucy el {date}, con un margen del 10 %. El lugar donde se tocan estaba en sombra: no se conoce el grosor del cuello. Como nuestra Luna, siempre muestra el mismo lado al mundo que rodea.',
  'bi.shapeOrigin.top':
    'En el lado que Lucy vio el {date}, el relieve es real: Galaxy lo midió comparando 27 de sus fotos, tomadas desde ángulos distintos, como hacen nuestros dos ojos. En el resto, el suelo es la peonza lisa que publicó el equipo de la misión. La duración de su día no se conoce con la precisión suficiente para decir qué cara muestra hoy: lejos de esa fecha, la que ve es arbitraria.',
  'bi.shapeOrigin.lightCurve':
    'Ninguna sonda ha visto aún este mundo. Su forma es un huevo de {size} km, deducido de las variaciones de su brillo y de las estrellas que ha ocultado. Su eje y la duración de su día se conocen lo bastante bien para saber qué cara muestra en una fecha dada. Sus huecos y relieves se desconocen, así que no se dibujan: Lucy los fotografiará.',
  'bi.shapeOrigin.lostPhase':
    'La forma de este mundo procede de 37 estrellas que ocultó entre 2011 y 2025 y de las variaciones de su brillo: un huevo que gira en algo menos de 18 horas. Esa duración no se conoce con la precisión suficiente para decir qué cara muestra hoy: la que usted ve es arbitraria. Un globo simplemente achatado, que girara el doble de rápido, sigue siendo posible.',
  'bi.shapeOrigin.ringed':
    'Las estrellas que este mundo ocultó dieron su tamaño y el lugar de sus anillos. Se dibuja como un huevo de {size} km, la forma que mejor concuerda con esos pasos, y se supone que su eje es el de sus anillos. No se conocen el sentido de su rotación ni la cara que muestra en una fecha dada.',
  'bi.shapeOrigin.changingRings':
    'Sus anillos cambian de una observación a otra: estos son los valores medios publicados hasta 2023. Son muy finos y oscuros, y esta ayuda de instrumento los aclara para que se puedan ver. Su claridad no se ha medido: se supone igual a la de su suelo.',
  'bi.shapeOrigin.severalRings':
    'Sus anillos son muy estrechos y muy oscuros, y la imagen los muestra así. Esta ayuda de instrumento los aclara para que se puedan ver.',
  'bi.shapeOrigin.assisted': 'Aclarar el anillo ({gain} veces)',
  'bi.shapeOrigin.ring':
    'Su anillo devuelve muy poca luz, y la imagen lo muestra tan oscuro como es. Esta ayuda de instrumento lo aclara para que se pueda ver.',
  'bi.shapeOrigin.assistedRings': 'Aclarar los anillos ({gain} veces)',
  'bi.shapeOrigin.faintRings':
    'Vistos de frente, sus dos anillos detienen menos del 1 % de la luz que los atraviesa, y la imagen los muestra así: casi invisibles. Esta ayuda de instrumento los aclara. La claridad de su polvo no se ha medido: se supone tan oscuro como el suelo de Quaoar. Una parte del anillo exterior es mucho más densa, pero no se sabe dónde está hoy ni cuánto mide: no se dibuja.',
  'bi.shapeOrigin.arcs':
    'Sus anillos son tan finos y tan oscuros que Voyager 2 tuvo que mirarlos a contraluz para verlos bien, y la imagen los muestra así: invisibles. Esta ayuda de instrumento los aclara. Su brillo es el que midió el telescopio Webb en luz infrarroja en 2022. Dos arcos más densos del anillo exterior, Fraternité y Égalité, se colocan según su movimiento, seguido desde 1989; otros dos, Liberté y Courage, habían desaparecido en 2009 y no se dibujan.',
  // Un monde absent à la date de la scène (`ui/lifespanBlock`).
  'life.over':
    '{body} ya no existe en la fecha de la escena. Galaxy muestra este mundo hasta el {date}.',
  'life.notYet':
    '{body} todavía no existe en la fecha de la escena. Galaxy muestra este mundo a partir del {date}.',
  'life.go': 'Ir al {date}',
  // Un corps qui culbute (`ui/tumbleBlock`).
  'tb.title': 'Su orientación',
  'tb.period': 'del {from} al {to}',
  'tb.known':
    'En esta fecha, {body} muestra su cara real, con un margen de menos de diez grados: Galaxy ha calculado su movimiento a partir de las fotos de Cassini y de la atracción de Saturno y de Titán.',
  'tb.unknown':
    '{body} da tumbos de forma caótica: su orientación en esta fecha no se conoce y la cara que se muestra es arbitraria. Galaxy conoce su orientación real {periods}.',
  // Couleur mesurée ou relief imaginé (`ui/imaginedReliefBlock`).
  'im.title': 'Aspecto del suelo',
  'im.measured': 'Color medido',
  'im.imagined': 'Relieve imaginado',
  'im.loading': 'Cargando el relieve imaginado…',
  'im.unavailable':
    'No se pudo cargar el relieve imaginado: el tono uniforme sigue en pantalla.',
  'im.note':
    'Este relieve es imaginado: ninguna sonda ha visto este suelo de cerca. Solo su color y su brillo medios están medidos, desde la Tierra.',
  'im.credit':
    'Dibujo: Solar System Scope (CC BY 4.0), con el color ajustado por Galaxy a las medidas.',
  // Un monde dont seule la clarté est mesurée, et dont l'image est générée par Galaxy.
  'im.brightness': 'Brillo medido',
  'im.note.generated':
    'Este relieve es imaginado: no procede de ninguna foto. Solo está medido el brillo medio de este suelo.',
  'im.credit.generated': 'Imagen generada por Galaxy.',
  'im.announce.brightness': 'Brillo medido mostrado',
  'im.announce.measured': 'Color medido mostrado',
  'im.announce.imagined': 'Relieve imaginado mostrado',
  'sky.look.label': 'Mirar al cielo',
  'sky.look.value': 'elevada {deg}°',
  'sky.look.reset': 'Horizonte',
  'sky.look.resetHint': 'Volver al horizonte',
  'sky.look.hint':
    'Elevar la vista hacia el cielo (flechas del teclado); la cámara no se desplaza.',
  // ── laboratoire scientifique (GAL-SCIENCE-LAB-001), généré par labtext.py ──
  'lab.title': 'Laboratorio científico',
  'lab.close': 'Cerrar el laboratorio',
  'lab.tablist': 'Experimentos',
  'lab.exp.gravity': 'Gravedad',
  'lab.exp.gravity.blurb':
    'Pesar, soltar y lanzar el mismo objeto en distintos mundos.',
  'lab.exp.scale': 'Escalas',
  'lab.exp.scale.blurb':
    'Colocar mundos lado a lado a una escala común y cronometrar la luz entre ellos.',
  'lab.exp.orbit': 'Órbitas',
  'lab.exp.orbit.blurb':
    'Hacer girar a Ío, Europa y Ganimedes y ver qué implican sus períodos.',
  'lab.bodies.label': 'Mundos a comparar',
  'lab.bodies.add': 'Añadir un mundo',
  'lab.bodies.addNone': 'Añadir un mundo…',
  'lab.bodies.remove': 'Quitar {name}',
  'lab.bodies.max': 'Hasta {max} mundos a la vez.',
  'lab.bodies.open': 'Mostrar {name} en la escena',
  'lab.bodies.group.planet': 'Planetas',
  'lab.bodies.group.moon': 'Lunas',
  'lab.bodies.group.other': 'Otros mundos',
  'lab.bodies.group.star': 'Estrella',
  'lab.nature.measured': 'Medido',
  'lab.nature.derived': 'Deducido por el catálogo',
  'lab.nature.calculated': 'Calculado por el laboratorio',
  'lab.source': 'Fuente: {source}',
  'lab.unavailable.absent': 'No disponible para este mundo',
  'lab.unavailable.declaredUnknown': 'No publicado: {reason}',
  'lab.unavailable.unsourced': 'Aún sin fuente',
  'lab.unavailable.illustrative':
    'Solo existe un valor ilustrativo, por eso no se usa',
  'lab.unavailable.missingInput':
    'No se puede calcular: {missing} no disponible',
  'lab.field.massKg': 'masa',
  'lab.field.radiusKm': 'radio',
  'lab.field.gravity': 'gravedad de referencia',
  'lab.assumptions': 'Hipótesis y límites',
  'lab.sceneKept':
    'La escena queda como la dejó: el laboratorio nunca cambia su fecha, velocidad ni cámara.',
  'lab.opened': 'Laboratorio abierto: {experiment}',
  'lab.card.button': 'Comparar en el laboratorio',
  'lab.card.note':
    'Peso, velocidad de escape, tamaño y tiempo de luz frente a otros mundos.',
  'lab.card.unavailable':
    'El radio de este mundo no está publicado, así que no puede entrar en los experimentos de gravedad ni de escalas.',
  'lab.loading': 'Cargando el experimento…',
  'lab.loadFailed': 'No se pudo cargar este experimento. Inténtelo de nuevo.',
  'lab.g.objectMass': 'Masa del objeto',
  'lab.g.height': 'Altura de caída',
  'lab.g.speed': 'Velocidad de la animación',
  'lab.g.speed.slow': 'Cámara lenta ×0,25',
  'lab.g.speed.real': 'Tiempo real',
  'lab.g.speed.fast': 'Acelerado ×4',
  'lab.g.drop': 'Soltar',
  'lab.g.reset': 'Volver arriba',
  'lab.g.massVsWeight':
    'La masa es la cantidad de materia del objeto: es igual en todos los mundos. El peso es la fuerza que la gravedad ejerce sobre esa masa: cambia de un mundo a otro.',
  'lab.g.mass': 'Masa del mundo',
  'lab.g.gravity': 'Gravedad de referencia',
  'lab.g.gravity1Bar': 'Gravedad al nivel de 1 bar',
  'lab.g.weight': 'Peso del objeto',
  'lab.g.weightRatio': '{ratio} × su peso en la Tierra',
  'lab.g.escape': 'Velocidad de escape',
  'lab.g.fall': 'Tiempo de caída',
  'lab.g.impact': 'Velocidad al llegar',
  'lab.g.oneBarNote':
    'Un planeta gigante no tiene superficie sólida. Su nivel de referencia es el de presión de 1 bar, y una caída allí es un experimento mental.',
  'lab.g.outOfValidity':
    'Más allá de la gravedad constante: g cambia {pct} en esta altura, así que la caída es solo indicativa.',
  'lab.g.noFall': 'Sin caída: la gravedad de referencia no está disponible.',
  'lab.g.assume1':
    'Sin resistencia del aire: en un mundo dado todos los objetos caen igual.',
  'lab.g.assume2':
    'Gravedad constante durante la caída, válida mientras g cambie menos de un 2 % (altura bajo el 1 % del radio). Más allá, el resultado se señala.',
  'lab.g.assume3':
    'La velocidad de escape supone un mundo esférico, sin rotación ni atmósfera. Se calcula con la masa y el radio publicados, no se mide.',
  'lab.g.assume4':
    'Los pesos usan la gravedad de referencia publicada. Donde no se publica, el peso queda no disponible en lugar de reconstruirse con masa y radio.',
  'lab.g.chart': 'Objetos cayendo con la gravedad de cada mundo elegido',
  'lab.g.fallSummary': '{name}: {time} para {height}',
  'lab.g.timer': '{time} s',
  'lab.s.reference': 'Comparar con',
  'lab.s.zoom': 'Zoom',
  'lab.s.zoom.fit': 'Ajustar al mayor',
  'lab.s.zoom.on': 'Zoom en {name}',
  'lab.s.sameScale':
    'Cada mundo se dibuja a la misma escala y nada se agranda. El zoom cambia la escala de todos los mundos a la vez, así que las proporciones siguen siendo reales.',
  'lab.s.scaleBar': 'Barra de escala: {length}',
  'lab.s.locator': '{name}: marca de ubicación, no a escala',
  'lab.s.offFrame': '{name} sobrepasa el marco',
  'lab.s.radius': 'Radio',
  'lab.s.conv.equatorial1Bar':
    'Radio ecuatorial al nivel de 1 bar (sin superficie sólida)',
  'lab.s.conv.equatorial': 'Radio ecuatorial (mitad del diámetro ecuatorial)',
  'lab.s.conv.volumetric': 'Radio de igual volumen',
  'lab.s.conv.halfDiameter': 'Mitad de un diámetro publicado',
  'lab.s.conv.published': 'Radio publicado, convención no indicada',
  'lab.s.diameterRatio': 'Diámetro ×{ratio}',
  'lab.s.volumeRatio': 'Volumen ×{ratio}',
  'lab.s.volumeUnavailable':
    'Relación de volumen no mostrada: este radio no da el volumen del mundo.',
  'lab.s.ratioSame': 'Referencia',
  'lab.s.distances': 'Distancias y luz',
  'lab.s.axis': 'Eje',
  'lab.s.axis.linear': 'Lineal',
  'lab.s.axis.log': 'Logarítmico',
  'lab.s.logBadge': 'Eje logarítmico: cada marca vale diez veces la anterior',
  'lab.s.linearBadge': 'Eje lineal',
  'lab.s.date':
    'Distancias al Sol y a la Tierra en la fecha de la escena, {date}.',
  'lab.s.position': 'Posiciones de {source}.',
  'lab.s.refresh': 'Volver a leer la fecha de la escena',
  'lab.s.fromSun': 'Desde el Sol',
  'lab.s.fromEarth': 'Desde la Tierra',
  'lab.s.fromParent': 'Desde {parent}, distancia orbital media',
  'lab.s.moonNote':
    'Una luna se sitúa por su distancia media publicada a su planeta, que no depende de la fecha.',
  'lab.s.noDistance': 'Sin distancia: el Sol es el origen',
  'lab.s.positionMissing': 'Posición no disponible en esta fecha',
  'lab.s.light': 'La luz tarda {time}',
  'lab.s.timeS': '{v} s',
  'lab.s.timeMin': '{v} min',
  'lab.s.timeMS': '{m} min {s} s',
  'lab.s.timeHM': '{h} h {m} min',
  'lab.s.assume1':
    'Los radios son los publicados, cada uno con su convención (mostrada). Un radio no siempre es medio: un mundo achatado es más ancho en el ecuador.',
  'lab.s.assume2':
    'Las relaciones de volumen solo se muestran si ambos radios son de igual volumen o se publican sin cualificar, y tratan el mundo como una esfera.',
  'lab.s.assume3':
    'El tiempo de luz es la distancia dividida por la velocidad de la luz, 299 792,458 km/s. Una distancia que depende de la fecha se lee en las posiciones de la escena en esa fecha.',
  'lab.s.assume4':
    'El eje logarítmico es solo una ayuda de lectura para distancias repartidas en muchos órdenes de magnitud. Los números junto a él nunca son logarítmicos.',
  'lab.s.chartSizes': 'Mundos dibujados a una escala común',
  'lab.s.chartDistances': 'Distancias al Sol',
  'lab.o.intro':
    'Ío, Europa y Ganimedes giran alrededor de Júpiter con períodos cercanos a 1 : 2 : 4. Haga girar sus órbitas y vea qué ocurre.',
  'lab.o.model':
    'Modelo idealizado: órbitas circulares y coplanares a velocidad constante, con los períodos publicados. No es una efeméride y no predice dónde están las lunas en una fecha real.',
  'lab.o.clock':
    'Este experimento tiene su propio reloj: la fecha y la velocidad de la escena no cambian.',
  'lab.o.chart':
    'Vista superior de las órbitas de Ío, Europa y Ganimedes alrededor de Júpiter',
  'lab.o.markers':
    'Los radios orbitales y el tamaño de Júpiter están a escala. Las marcas de las lunas no.',
  'lab.o.period': 'Período',
  'lab.o.days': '{v} días',
  'lab.o.ratios': 'Relaciones de períodos',
  'lab.o.ratio21': 'Europa / Ío: {v}',
  'lab.o.ratio32': 'Ganimedes / Europa: {v}',
  'lab.o.ratioNote':
    'Ambas son cercanas a 2, pero una relación cercana a 1 : 2 : 4 no es la resonancia en sí.',
  'lab.o.set': 'Períodos usados',
  'lab.o.set.published': 'Publicados, cuatro cifras',
  'lab.o.set.exact': 'Resonancia exacta',
  'lab.o.set.exactNote':
    'El período de Ganimedes se resuelve para que n₁ − 3n₂ + 2n₃ sea exactamente cero: {period} días en lugar de {published}, una diferencia dentro del redondeo del valor publicado.',
  'lab.o.set.publishedNote':
    'Los períodos publicados tienen cuatro cifras, así que n₁ − 3n₂ + 2n₃ es cero solo dentro del redondeo ({residual} ± {bound} grados por día). Cualquier deriva de φ abajo es ese redondeo, no física.',
  'lab.o.angle': 'Ángulo resonante φ = λ₁ − 3λ₂ + 2λ₃',
  'lab.o.angleValue': '{v}°',
  'lab.o.stays':
    'φ se queda en 180 grados, así que las tres lunas nunca se alinean juntas.',
  'lab.o.drifts': 'En este modelo φ deriva {rate} grados por año.',
  'lab.o.libration':
    'En la realidad φ libra: oscila alrededor de 180 grados porque las lunas se atraen. Un modelo circular con períodos fijos no tiene esa atracción: muestra la conmensurabilidad 1 : 2 : 4, nunca la libración.',
  'lab.o.synodic':
    'Ío y Europa se alinean cada {days} días; Europa y Ganimedes cada {days2} días.',
  'lab.o.play': 'Reproducir',
  'lab.o.pause': 'Pausa',
  'lab.o.step': 'Avanzar un día',
  'lab.o.reset': 'Reiniciar',
  'lab.o.speed': 'Velocidad: {v} días por segundo',
  'lab.o.elapsed': 'Transcurrido en el modelo: {days} días',
  'lab.o.trace': 'φ en los últimos {days} días',
  'lab.o.traceAlt': 'Gráfica del ángulo resonante φ en función del tiempo',
  'lab.o.assume1':
    'Las longitudes medias avanzan 360 grados divididos por el período publicado. Los radios orbitales son las distancias medias publicadas.',
  'lab.o.assume2':
    'Las fases iniciales son didácticas (Ío y Europa en conjunción, Ganimedes a 90 grados, así que φ parte de 180 grados). No son las posiciones de las lunas un día real.',
  'lab.o.assume3':
    'Para posiciones en una fecha real, use la propia escena: sus efemérides cubren las fechas que la escena indica.',
  // ── lumière, énergie stellaire (GAL-SCIENCE-LAB-002) ──
  'lab.exp.light': 'Luz y eclipses',
  'lab.exp.light.blurb':
    'Mueve la Luna alrededor de la Tierra y observa cómo cambian a la vez la fase, la alineación y la sombra. Aleja la órbita de la eclíptica y comprueba por qué los eclipses son raros.',
  'lab.exp.energy': 'Energía estelar y habitabilidad',
  'lab.exp.energy.blurb':
    'Cambia la estrella, la distancia de un planeta y su albedo, y observa el flujo que recibe, su temperatura de equilibrio y su posición respecto de la zona habitable.',
  'lab.nature.reference': 'Constante de referencia publicada',
  'lab.nature.scenario': 'Escenario hipotético',
  'lab.nature.archiveCalculated': 'Calculado por el archivo',
  'lab.follow.activity': 'Ficha de clase (imprimible)',
  'lab.l.intro':
    'Tres esferas y dos ángulos: dónde está la Luna en su órbita alrededor de la Tierra (su elongación respecto del Sol) y a qué distancia está del nodo donde su órbita cruza la eclíptica. La fase, la alineación y la sombra se derivan de estos dos ángulos y de dos distancias.',
  'lab.l.model':
    'Un modelo geométrico visto desde el centro de la Tierra. No es una efeméride: no predice ningún eclipse en ninguna fecha. Los dos ángulos son libres aquí; en el cielo real avanzan con el tiempo.',
  'lab.l.presets': 'Partir de',
  'lab.l.preset.solarAtNode': 'Luna nueva sobre el nodo',
  'lab.l.preset.solarOffNode': 'Luna nueva lejos del nodo',
  'lab.l.preset.lunarAtNode': 'Luna llena sobre el nodo',
  'lab.l.preset.lunarOffNode': 'Luna llena lejos del nodo',
  'lab.l.preset.firstQuarter': 'Cuarto creciente',
  'lab.l.controlsNote':
    'El control fino mueve la Luna unos grados a cada lado de la elongación fijada arriba: es la escala en la que ocurren los eclipses.',
  'lab.l.ctl.phase': 'Elongación de la Luna respecto del Sol: {v}°',
  'lab.l.ctl.fine': 'Ajuste fino: {v}°',
  'lab.l.ctl.node': 'Distancia al nodo a lo largo de la órbita: {v}°',
  'lab.l.ctl.moonDistance': 'Distancia Tierra-Luna: {v}',
  'lab.l.ctl.sunDistance': 'Distancia Tierra-Sol: {v}',
  'lab.l.sun': 'Sol',
  'lab.l.earth': 'Tierra',
  'lab.l.moon': 'Luna',
  'lab.l.sunSide': 'Sol, muy lejos a la izquierda',
  'lab.l.ecliptic': 'Eclíptica',
  'lab.l.umbra': 'Umbra',
  'lab.l.penumbra': 'Penumbra',
  'lab.l.topAlt':
    'Vista desde arriba de la eclíptica: el Sol lejos a la izquierda, la Tierra en el centro y la Luna en su órbita.',
  'lab.l.topCap':
    'Vista desde arriba de la eclíptica. Los ángulos son reales; las distancias no están a escala (el Sol está casi 400 veces más lejos que la Luna).',
  'lab.l.sideAlt':
    'Vista de canto de la eclíptica: la órbita inclinada de la Luna cruza la línea de la eclíptica en dos nodos.',
  'lab.l.sideCap':
    'Vista de canto, la inclinación de la órbita está a escala. Los rombos son los dos nodos.',
  'lab.l.phaseAlt':
    'La Luna vista desde la Tierra: {phase}, iluminada al {v} %.',
  'lab.l.phaseCap': '{phase}: el {v} % del disco está iluminado.',
  'lab.l.skySunAlt':
    'El cielo alrededor del Sol, visto desde el centro de la Tierra: el disco del Sol y el de la Luna en sus tamaños relativos reales.',
  'lab.l.skySunCap':
    'El Sol y la Luna en sus tamaños relativos reales. Resultado: {kind}, {v} % del área del Sol oculta.',
  'lab.l.skyFar':
    'La Luna está a {v}° del Sol, fuera de este marco: la flecha indica su dirección.',
  'lab.l.skyShadowAlt':
    'La Luna atravesando la sombra de la Tierra: la umbra (núcleo oscuro) y la penumbra (franja exterior).',
  'lab.l.skyShadowCap':
    'La Luna y la sombra de la Tierra en sus tamaños relativos reales. Resultado: {kind}, {v} % del área de la Luna en la umbra.',
  'lab.l.nodeBarAlt':
    'Bandas de distancia al nodo dentro de las cuales puede haber un eclipse, con una marca en la distancia actual de la Luna.',
  'lab.l.rare.row.solarGeo': 'Sol, desde el centro de la Tierra',
  'lab.l.rare.row.solarEarth': 'Sol, parcial en algún lugar de la Tierra',
  'lab.l.rare.row.lunar': 'Luna, umbra alcanzada',
  'lab.l.h.phase': 'Fase',
  'lab.l.h.geometry': 'Geometría',
  'lab.l.h.solar': 'Eclipse de Sol',
  'lab.l.h.lunar': 'Eclipse de Luna',
  'lab.l.h.catalogue': 'Del catálogo',
  'lab.l.h.reference': 'Constantes publicadas',
  'lab.l.h.rarity': 'Por qué los eclipses son raros',
  'lab.l.f.illuminated': 'Parte del disco iluminada',
  'lab.l.f.illuminatedNote':
    'La parte iluminada del disco vista desde la Tierra. No es la parte oculta por un eclipse: son dos magnitudes distintas.',
  'lab.l.f.phaseName': 'Fase',
  'lab.l.f.phaseAngle': 'Ángulo de fase',
  'lab.l.f.phaseAngleNote':
    'El ángulo Sol-Luna-Tierra, en la Luna. No es exactamente 180° menos la elongación, porque el Sol no está infinitamente lejos.',
  'lab.l.f.separation': 'Separación Sol-Luna en el cielo',
  'lab.l.f.separationNote':
    'El ángulo entre los centros de los dos discos: cos separación = cos latitud × cos elongación.',
  'lab.l.f.latitude': 'Altura de la Luna sobre la eclíptica',
  'lab.l.f.latitudeNote':
    'sin latitud = sin i × sin (distancia al nodo), con i = {i}°, la inclinación de la órbita.',
  'lab.l.f.sunDiameter': 'Diámetro aparente del Sol',
  'lab.l.f.moonDiameter': 'Diámetro aparente de la Luna',
  'lab.l.f.sizeRatio':
    'Relación de diámetros Luna / Sol: {v}. Por encima de 1, la Luna puede cubrir el Sol por completo.',
  'lab.l.f.solarKind': 'Tipo',
  'lab.l.f.obscuration': 'Parte del área del Sol oculta',
  'lab.l.f.obscurationNote':
    'Un disco uniforme, sin oscurecimiento del limbo ni corona: es un área, no una medida de la luz que llega al suelo.',
  'lab.l.f.magnitude': 'Magnitud',
  'lab.l.f.magnitudeNote':
    'Parte del diámetro del Sol cubierta: el número que dan las tablas de eclipses. En un eclipse central es la relación de diámetros Luna / Sol.',
  'lab.l.f.lunarKind': 'Tipo',
  'lab.l.f.axis': 'Distancia al eje de la sombra',
  'lab.l.f.axisNote':
    'El ángulo entre el centro de la Luna y el punto opuesto al Sol.',
  'lab.l.f.umbralCoverage': 'Parte del área de la Luna en la umbra',
  'lab.l.f.umbralMagnitude': 'Magnitud de la umbra',
  'lab.l.f.umbralMagnitudeNote':
    'Parte del diámetro de la Luna dentro de la umbra, negativa antes de que la Luna entre. La Tierra es una esfera perfecta sin atmósfera: la sombra real parece algo más ancha.',
  'lab.l.f.sunRadius': 'Radio del Sol',
  'lab.l.f.earthRadius': 'Radio de la Tierra',
  'lab.l.f.moonRadius': 'Radio de la Luna',
  'lab.l.f.moonMean': 'Distancia media Tierra-Luna',
  'lab.l.f.inclination': 'Inclinación de la órbita lunar sobre la eclíptica',
  'lab.l.f.moonRange': 'Perigeo y apogeo medios',
  'lab.l.f.sunRange': 'Perihelio y afelio de la Tierra',
  'lab.l.f.rangeValue': '{p} a {a}',
  'lab.l.f.referenceNote':
    'Ficha de la NASA (NSSDCA); este valor no está en el catálogo.',
  'lab.l.rare.intro':
    'Un eclipse exige que la Luna esté cerca de un nodo en luna nueva o llena. Las bandas muestran lo cerca de un nodo que debe estar la Luna para cada tipo de eclipse; la marca es donde la has puesto.',
  'lab.l.rare.line':
    '{label}: la latitud de la Luna debe quedar por debajo de {limit}°, es decir a menos de {window}° de un nodo. Si la posición de la Luna en su órbita fuera aleatoria, el {share} % de las alineaciones daría un eclipse (unos {year} por año).',
  'lab.l.rare.flat':
    'Con un mes de {synodic} días hay {n} alineaciones de cada tipo por año. Si la órbita estuviera en la eclíptica, sin inclinación, cada una daría un eclipse.',
  'lab.l.rare.model':
    'Es una proporción bajo una hipótesis del modelo (una posición aleatoria en la órbita), no un recuento de eclipses reales ni un calendario.',
  'lab.l.pct': '{v} %',
  'lab.l.announce':
    'Fase: {phase}. Eclipse de Sol: {solar}. Eclipse de Luna: {lunar}.',
  'lab.l.kind.solar.none': 'sin eclipse',
  'lab.l.kind.solar.partial': 'parcial',
  'lab.l.kind.solar.annular': 'anular',
  'lab.l.kind.solar.total': 'total',
  'lab.l.kind.lunar.none': 'sin eclipse',
  'lab.l.kind.lunar.penumbral': 'solo de penumbra',
  'lab.l.kind.lunar.partial': 'parcial',
  'lab.l.kind.lunar.total': 'total',
  'lab.l.phase.new': 'Luna nueva',
  'lab.l.phase.waxingCrescent': 'Luna creciente',
  'lab.l.phase.firstQuarter': 'Cuarto creciente',
  'lab.l.phase.waxingGibbous': 'Gibosa creciente',
  'lab.l.phase.full': 'Luna llena',
  'lab.l.phase.waningGibbous': 'Gibosa menguante',
  'lab.l.phase.lastQuarter': 'Cuarto menguante',
  'lab.l.phase.waningCrescent': 'Luna menguante',
  'lab.l.assume1':
    'El observador está en el centro de la Tierra: se ignora la paralaje de un lugar de la superficie, salvo en el límite «eclipse parcial en algún lugar de la Tierra».',
  'lab.l.assume2':
    'Esferas y discos de brillo uniforme: sin oscurecimiento del limbo, sin corona, sin atmósfera ni achatamiento de la Tierra. La umbra es el cono geométrico.',
  'lab.l.assume3':
    'Los dos ángulos son libres. En el cielo real avanzan con el tiempo y el propio nodo se desplaza: el modelo nunca dice cuándo ocurre un eclipse.',
  'lab.l.assume4':
    'La fase sigue solo la geometría (la parte iluminada del disco). La curva que oscurece la escena durante un eclipse es una elección perceptual del renderizado, no una medida de luz.',
  'lab.l.assume5':
    'La inclinación de la órbita y el perigeo y apogeo medios proceden de la ficha de la Luna de la NASA (NSSDCA); los radios y las distancias medias proceden del catálogo.',
  'lab.l.assume6':
    'Nada de esto es una medición publicada de un eclipse: los resultados los calcula el laboratorio a partir de los ajustes de arriba.',
  'lab.e.intro':
    'Una estrella envía la misma potencia a través de esferas cada vez mayores, de modo que el flujo cae con el cuadrado de la distancia. Un planeta refleja una parte (su albedo de Bond) y irradia el resto: el balance da una temperatura de equilibrio.',
  'lab.e.model':
    'Un balance radiativo sin atmósfera, sin efecto invernadero y sin clima. El planeta que ajustas es un escenario hipotético, dibujado como un rombo punteado; los objetos publicados son puntos llenos.',
  'lab.e.star': 'Estrella',
  'lab.e.star.sun': 'Sol (catálogo)',
  'lab.e.star.custom': 'Estrella libre (escenario hipotético)',
  'lab.e.star.archive': 'Estrellas reales (NASA Exoplanet Archive)',
  'lab.e.archiveLoading':
    'Leyendo la estrella en la instantánea de la NASA Exoplanet Archive…',
  'lab.e.archiveFailed':
    'No se pudo leer la instantánea de la NASA Exoplanet Archive: esta estrella no está disponible y no se supone nada en su lugar.',
  'lab.e.starMissing':
    'Esta estrella no tiene temperatura o radio publicados: no se calcula ninguna luminosidad.',
  'lab.e.ctl.teff': 'Temperatura efectiva: {v} K',
  'lab.e.ctl.radius': 'Radio: {v} radios solares',
  'lab.e.ctl.distance': 'Distancia del planeta: {v}',
  'lab.e.ctl.albedo': 'Albedo de Bond: {v}',
  'lab.e.ctl.emissivity': 'Emisividad infrarroja: {v}',
  'lab.e.redist': 'Redistribución del calor',
  'lab.e.redist.uniform': 'Uniforme en toda la esfera',
  'lab.e.redist.dayside': 'Solo la cara diurna (sin transporte a la noche)',
  'lab.e.redist.substellar':
    'Punto subestelar (Sol en el cenit, punto más caliente)',
  'lab.e.albedoNote':
    'El albedo de Bond es la parte de toda la potencia recibida, en todas las longitudes de onda y ángulos de fase, que el planeta devuelve. No es el albedo geométrico (el brillo a fase llena respecto de un disco blanco plano), otro número que no cabe en este balance.',
  'lab.e.axisAlt':
    'Eje de distancias de 0,01 a 50 unidades astronómicas con las bandas de la zona habitable, los planetas publicados y la marca del escenario.',
  'lab.e.axisCap':
    'Escala logarítmica. Bandas verdes: zona habitable, conservadora (trazo continuo) y optimista (punteada). Puntos llenos: planetas publicados. Rombo punteado: tu planeta hipotético. Línea azul punteada: donde la temperatura de equilibrio vale 273 K (punto de congelación del agua) para tu albedo.',
  'lab.e.hz': 'zona habitable',
  'lab.e.scenarioMark': 'escenario',
  'lab.e.auUnit': 'UA',
  'lab.e.au': '{v} UA',
  'lab.e.fluxAlt':
    'Flujo recibido en función de la distancia, ambos en escala logarítmica, con las bandas de la zona habitable y el flujo de la Tierra como línea de referencia.',
  'lab.e.fluxCap':
    'Flujo en unidades del flujo que recibe la Tierra, según la distancia, ambos en escala logarítmica: una recta de pendiente −2, la ley del inverso del cuadrado.',
  'lab.e.earthRef': 'Tierra = 1',
  'lab.e.spreadAlt':
    'La misma luz a través de una ventana a la distancia d, 2d y 3d cubre 1, 4 y 9 ventanas.',
  'lab.e.spread.d': '{k}× la distancia',
  'lab.e.spread.f': '{a}× el área, flujo ×{f}',
  'lab.e.spreadCap':
    'Duplica la distancia y la misma energía se reparte sobre cuatro veces el área: el flujo cae a la cuarta parte.',
  'lab.e.h.star': 'Estrella',
  'lab.e.h.planet': 'Planeta hipotético',
  'lab.e.h.zone': 'Zona habitable',
  'lab.e.h.earth': 'La Tierra, como comprobación',
  'lab.e.h.bodies': 'Planetas',
  'lab.e.f.teff': 'Temperatura efectiva',
  'lab.e.f.radius': 'Radio',
  'lab.e.f.luminosity': 'Luminosidad',
  'lab.e.f.luminosityNote':
    'Stefan-Boltzmann: L = R² (T / T☉)⁴, con los valores solares nominales.',
  'lab.e.f.flux': 'Flujo recibido',
  'lab.e.f.fluxNote':
    'Equivale a {v} veces el flujo de la Tierra, con {s0} W/m² como referencia.',
  'lab.e.f.fluxEarth': 'Flujo relativo a la Tierra',
  'lab.e.earthFlux': '{v} × Tierra',
  'lab.e.f.teq': 'Temperatura de equilibrio',
  'lab.e.f.teqNote':
    'El área que irradia es {r} veces la sección que absorbe. No es una temperatura de superficie.',
  'lab.e.f.place': 'Posición respecto de la zona habitable',
  'lab.e.f.placeNote':
    'Estar dentro de la zona no es un veredicto de habitabilidad: la zona supone un planeta de masa terrestre con una atmósfera parecida a la de la Tierra.',
  'lab.e.place.tooHot': 'Más cerca que el borde interior optimista',
  'lab.e.place.optimisticInner':
    'Entre los bordes interiores optimista y conservador',
  'lab.e.place.conservative': 'Dentro de la zona conservadora',
  'lab.e.place.optimisticOuter':
    'Entre los bordes exteriores conservador y optimista',
  'lab.e.place.tooCold': 'Más allá del borde exterior optimista',
  'lab.e.place.unknown': 'Ninguna zona calculada para esta estrella',
  'lab.e.f.conservative': 'Zona conservadora',
  'lab.e.f.optimistic': 'Zona optimista',
  'lab.e.range': '{a} a {b}',
  'lab.e.f.edgeTemps': 'Temperatura de equilibrio en los bordes: {a} y {b}.',
  'lab.e.zoneNote':
    'Bordes según Kopparapu et al. (2014). La temperatura de equilibrio difiere de un borde a otro y de una estrella a otra: la zona no es una banda entre dos temperaturas.',
  'lab.e.zoneOutOfDomain':
    'La zona habitable no se calcula: la temperatura {teff} K está fuera del intervalo de {min} a {max} K en el que Kopparapu et al. (2014) es válido.',
  'lab.e.zoneMissing':
    'La zona habitable no se puede calcular para esta estrella.',
  'lab.e.kelvin': '{v} K',
  'lab.e.kelvinPlus': '{k} K ({c} {unit})',
  'lab.e.lsun': '{v} L☉',
  'lab.e.rsun': '{v} R☉',
  'lab.e.wm2': '{v} W/m²',
  'lab.e.f.earthTeq': 'Temperatura de equilibrio de la Tierra',
  'lab.e.f.earthTeqNote':
    'Albedo de Bond {a} (ficha de la NASA), redistribución uniforme. La misma ficha imprime {nasa} K para la temperatura de cuerpo negro, un valor que corresponde a un albedo de {b}, no al impreso al lado.',
  'lab.e.f.earthMeasured': 'Temperatura media de superficie de la Tierra',
  'lab.e.f.earthMeasuredNote':
    'Medida (catálogo). La diferencia con la temperatura de equilibrio no es un cálculo del efecto invernadero: solo muestra que una temperatura de equilibrio no es una temperatura de superficie.',
  'lab.e.bodiesSunNote':
    'El mismo albedo y la misma redistribución del calor de arriba se aplican a cada planeta. Sus albedos de Bond reales no están en el catálogo: estas temperaturas de equilibrio son escenarios, no predicciones para cada planeta.',
  'lab.e.f.distance': 'Distancia a la estrella',
  'lab.e.f.measuredMean': 'Temperatura media medida',
  'lab.e.f.teqScenario': 'Temperatura de equilibrio (escenario)',
  'lab.e.f.teqScenarioNote':
    'Con tu albedo y tu redistribución, no los del planeta.',
  'lab.e.f.meanFlux': 'Flujo medio en la órbita',
  'lab.e.eccUnknown':
    'La excentricidad no está publicada: no se supone una órbita circular, así que no se da un flujo medio.',
  'lab.e.noAxis': 'El semieje mayor no está publicado para este planeta.',
  'lab.e.archiveCalc': 'Calculado por el archivo',
  'lab.e.archivePublished': 'Valor publicado',
  'lab.e.multiStar':
    'El sistema tiene {n} estrellas; el flujo cuenta solo la estrella anfitriona.',
  'lab.e.source':
    'NASA Exoplanet Archive, instantánea leída el {date}. {citation}',
  'lab.e.announce':
    'Flujo {flux} veces el de la Tierra, temperatura de equilibrio {teq} K, {place}.',
  'lab.e.assume1':
    'Temperatura de equilibrio: el planeta absorbe (1 − A) del flujo sobre su sección e irradia como un cuerpo gris sobre el área que irradia, sin atmósfera ni efecto invernadero.',
  'lab.e.assume2':
    'No es una temperatura de superficie: con este mismo cálculo la Tierra está a {teq} K en equilibrio y a {measured} K medidos.',
  'lab.e.assume2b':
    'No es una temperatura de superficie: con este mismo cálculo la Tierra está a {teq} K en equilibrio; su temperatura de superficie medida no está disponible aquí.',
  'lab.e.assume3':
    'La zona habitable es el intervalo en el que un planeta de masa terrestre con una atmósfera de N₂, CO₂ y H₂O podría conservar agua líquida (Kopparapu et al. 2014, válido de 2600 a 7200 K). Un planeta dentro de ella no se declara habitable.',
  'lab.e.assume4':
    'La ley del inverso del cuadrado vale para una fuente puntual vista desde lejos. La órbita del planeta se toma circular a su distancia, salvo que se publique una excentricidad.',
  'lab.e.assume5':
    'Una estrella libre toma cualquier temperatura y radio, incluso combinaciones que ninguna estrella real tiene: es un escenario hipotético, dibujado con una marca punteada. Las estrellas reales proceden de la instantánea de la NASA Exoplanet Archive, leída solo cuando eliges una.',
  'lab.e.assume6':
    'Constantes de referencia: la irradiancia solar nominal (resolución B3 de la UAI de 2015) y la constante de Stefan-Boltzmann (CODATA 2018). No están en el catálogo.',
  // ── fin du laboratoire ──
  // ── transit et phase (GAL-TRANSIT-PHASE-001) ──
  'tr.nominal':
    'Cálculo nominal: falta una incertidumbre en el archivo, así que los tiempos de abajo no tienen ninguna y no deben leerse como predicciones.',
  'tr.frameOrigin':
    'El tiempo no es baricéntrico («{frame}»): no se lleva al baricentro. Esa diferencia la cubre el suelo sistemático, una aproximación, no una conversión exacta.',
  'tr.consistencyCircular':
    'órbita supuesta circular, excentricidad no publicada',
  'tr.geo.unknown':
    'La fase no se conoce en esta fecha: el planeta no se dibuja.',
  'tr.geo.conj':
    'Este planeta no se detecta en tránsito: no se dibuja ninguna geometría de tránsito.',
  'tr.geo.impossible':
    'El parámetro de impacto publicado es al menos 1 más el cociente de radios: con estos valores el planeta nunca cruza la estrella, así que contradicen un tránsito detectado. No se dibuja nada.',
  'tr.lc.conj':
    'Sin curva de luz: no se detecta ningún tránsito para este planeta.',
  'tr.lc.impossible':
    'Sin curva de luz: la geometría publicada no da ningún tránsito.',
  'tr.lc.grazing':
    'Tránsito rasante: solo parte del planeta cruza la estrella, así que el cuadrado del cociente de radios sobrestimaría la profundidad. Aquí es una cota superior; se prefiere una profundidad publicada cuando existe.',
  'tr.geoMixed':
    'Los parámetros geométricos proceden de publicaciones distintas ({names}): sus valores pueden no ser coherentes entre sí.',
  'tr.src': 'fuente',
  'tr.btn.prev.conj': 'Conjunción anterior',
  'tr.btn.ref.conj': 'Conjunción de referencia',
  'tr.btn.next.conj': 'Conjunción siguiente',
  'tr.nearest.conj': 'Conjunciones más cercanas (vistas desde la Tierra)',
  'tr.kind.reference.conj': 'Conjunción de referencia (T0)',
  'tr.kind.calculated.conj': 'Conjunción calculada, pasada',
  'tr.kind.predicted.conj': 'Conjunción predicha, futura',
  'tr.phaseKnown.conj':
    '{v} (0 = conjunción), ±{i} si T0 y el período son independientes, como máximo ±{b}',
  'tr.t0.conj': 'Tiempo de conjunción de referencia (T0)',
  'tr.title': 'Tránsito y fase (calculados)',
  'tr.intro':
    'Calculado a partir de la efeméride publicada en la NASA Exoplanet Archive. Galaxy no guarda observaciones individuales de tránsitos. La fase sitúa el planeta en el TIEMPO a lo largo de su órbita; la orientación de la órbita en el cielo no está publicada, así que no se muestra ninguna posición 3D.',
  'tr.t0': 'Tiempo central de tránsito de referencia (T0)',
  'tr.t0Value': 'JD {jd} ({frame}), ±{s}',
  'tr.t0NoErr': 'JD {jd} ({frame}), incertidumbre no publicada',
  'tr.period': 'Período usado',
  'tr.periodValue': '{p} días, ±{s}',
  'tr.periodNoErr': '{p} días, incertidumbre no publicada',
  'tr.source': 'Fuente de T0 y del período',
  'tr.frameAssumed':
    'El archivo solo indica «{frame}»: la escala de tiempo o el origen se supone, y se añade un suelo sistemático de {s} a la incertidumbre.',
  'tr.conjunction':
    'El archivo no clasifica este planeta como detectado en tránsito: el tiempo de arriba es un tiempo de conjunción inferido de un ajuste, y el planeta puede no transitar en absoluto.',
  'tr.duration': 'Duración del tránsito (primer a último contacto)',
  'tr.durationValue': '{v} horas',
  'tr.depth': 'Profundidad del tránsito',
  'tr.depthValue': '{v} % de la luz de la estrella',
  'tr.ratio': 'Cociente de radios planeta / estrella',
  'tr.impact': 'Parámetro de impacto',
  'tr.calc': '(calculado por el archivo)',
  'tr.consistency': 'Duración implícita en la geometría publicada',
  'tr.consistencyValue':
    '{v} horas ({d} % de diferencia con la duración publicada)',
  'tr.consistencyWarn':
    'La duración publicada y la geometría publicada difieren en más de un 25 %: probablemente proceden de publicaciones distintas, o la órbita está mal acotada. El modelo de abajo usa la duración publicada.',
  'tr.refuse.noT0':
    'No se publica ningún tiempo de tránsito de referencia para este planeta: no se puede calcular ninguna fase.',
  'tr.refuse.noPeriod':
    'No se publica ningún período orbital: no se puede calcular ninguna fase.',
  'tr.refuse.noFrame':
    'El archivo no dice en qué referencia de tiempo se da este tiempo (BJD, JD, UTC, TDB): la fase no se calcula.',
  'tr.refuse.mixed':
    'El tiempo de referencia procede de {a} y el período de {b}, dos publicaciones distintas. Mezclarlos ignora cómo se correlacionan sus errores y puede desplazar un tránsito lejano muchas veces su incertidumbre declarada: no se calcula.',
  'tr.unknownRef': 'una publicación no identificada',
  'tr.when': 'Fecha y hora (UTC)',
  'tr.btn.ref': 'Tránsito de referencia',
  'tr.btn.prev': 'Tránsito anterior',
  'tr.btn.next': 'Tránsito siguiente',
  'tr.btn.now': 'Ahora',
  'tr.phase': 'Fase',
  'tr.phaseKnown':
    '{v} (0 = mitad del tránsito), ±{i} si T0 y el período son independientes, como máximo ±{b}',
  'tr.phaseUnknown':
    'No conocida en esta fecha: la incertidumbre puede alcanzar el {b} % de la órbita, por encima del umbral del 5 % ({n} períodos desde T0). El planeta no se dibuja.',
  'tr.phaseNoSigma':
    'Fase nominal {v}, incertidumbre desconocida: el archivo no publica incertidumbre para T0 o el período, así que no se puede propagar ninguna. No es una predicción y no se dibuja.',
  'tr.nearest': 'Tránsitos más cercanos (vistos desde la Tierra)',
  'tr.kind.reference': 'Referencia (T0)',
  'tr.kind.calculated': 'Calculado, pasado',
  'tr.kind.predicted': 'Predicho, futuro',
  'tr.eventKnown': '{kind}: {date} UTC, ±{i} a ±{b}',
  'tr.eventRef': '{kind}: {date} UTC, ±{i}',
  'tr.eventNoSigma': '{kind}: {date} UTC, incertidumbre no calculable',
  'tr.uncNote':
    'La incertidumbre crece con el número de períodos desde T0. La primera cifra supone T0 y el período independientes; la segunda supone la peor correlación. El archivo no publica su covarianza. Las incertidumbres publicadas suelen ser optimistas: en una muestra de 7 554 pares de publicaciones de 5 143 planetas, suponiendo todos los tiempos en BJD_TDB, del 7 al 10 % de las predicciones cayeron más allá de tres veces la incertidumbre combinada. Eso describe esta muestra y estas hipótesis, no una garantía para un planeta concreto.',
  'tr.unit.sec': '{v} s',
  'tr.unit.min': '{v} min',
  'tr.unit.hour': '{v} h',
  'tr.unit.day': '{v} d',
  'tr.geo.title': 'Geometría del tránsito (modelo)',
  'tr.geo.alt':
    'Vista frontal de la estrella con la trayectoria del planeta por delante',
  'tr.geo.note':
    'Visto desde la Tierra. El planeta está a escala (cociente de radios {k}). El lado de la estrella que cruza es arbitrario: el signo del parámetro de impacto no está publicado. Velocidad constante sobre el disco.',
  'tr.geo.tiny':
    'El planeta mide menos de 2 píxeles aquí: está rodeado para poder verlo, no agrandado.',
  'tr.geo.out': 'En esta fecha el planeta no está delante de la estrella.',
  'tr.geo.in': 'El planeta cruza la estrella.',
  'tr.geo.none':
    'Parámetro de impacto no publicado: la trayectoria sobre la estrella no se dibuja.',
  'tr.lc.title': 'Curva de luz simplificada (modelo, no una medida)',
  'tr.lc.alt':
    'Curva de luz modelo: la estrella se atenúa un {d} % durante {h} horas alrededor de la mitad del tránsito',
  'tr.lc.note':
    'Trapecio construido con la profundidad, la duración, el cociente de radios y el parámetro de impacto publicados. Sin oscurecimiento del limbo, sin ruido, sin variabilidad estelar.',
  'tr.lc.box':
    'Parámetro de impacto o cociente de radios no publicado: la caída se dibuja como una caja, sin entrada ni salida.',
  'tr.lc.depthMismatch':
    'La profundidad publicada y el cuadrado del cociente de radios difieren en más de un factor 2; se dibuja la profundidad publicada.',
  'tr.lc.none':
    'Sin curva de luz: la duración, o a la vez la profundidad y el cociente de radios, no están publicadas.',
  'tr.lc.axisX': 'horas desde la mitad del tránsito',
  'tr.lc.axisY': 'flujo relativo',
  // ── anneau de poussière (GAL-DUST-RINGS-001) ──
  'bi.ring.label': 'Anillo principal: cómo se dibuja',
  'bi.ring.hint':
    'El anillo principal es una capa de granos de polvo. Galaxy lo dibuja como la luz que esos granos dispersan hacia ti, según un modelo publicado ajustado a imágenes de Voyager y Galileo (Brooks et al. 2004). El polvo envía casi toda su luz hacia delante, así que el anillo solo se ve cuando miras hacia el Sol a través de él, y siempre es muy tenue.',
  'bi.ring.now':
    'Ahora: ángulo de difusión {theta}° (0° es directo hacia el Sol), anillo visto a {open}° sobre su plano, brillo I/F de unos {iof} (1 es una superficie blanca al sol). {regime}.',
  'bi.ring.nowOutside':
    'Ahora: ángulo de difusión {theta}°. {regime}: el anillo no se dibuja.',
  'bi.ring.regime.constrained':
    'Dentro de los ángulos medidos por Voyager y Galileo (1,4 a 6,2°)',
  'bi.ring.regime.model':
    'Dentro de la tabla del modelo (0,3 a 30°) pero fuera de los ángulos medidos',
  'bi.ring.regime.outside': 'Fuera de la tabla del modelo (0,3 a 30°)',
  'bi.ring.missing':
    'No se dibujan: el halo, los anillos gossamer y la extensión de Tebe (no se ha ajustado ninguna distribución de tamaños para ellos, y la del anillo principal no les sería aplicable), la estructura radial del anillo principal y su grosor. El modelo solo contiene el polvo, y su tabla se detiene a 30° de difusión.',
  'bi.ring.assisted': 'Vista asistida (brillo ×{gain})',
  'bi.ring.assistedNote':
    'Una ayuda de instrumento, no lo que mostraría un ojo o una cámara con exposición normal: multiplica el brillo del anillo para que pueda verse. La dependencia del ángulo de visión sigue siendo la medida. Se desactiva cada vez que abres esta ficha.',
  'bi.ring.centre':
    'La lectura de arriba se toma hacia el centro del planeta; la imagen, en cambio, se calcula en cada punto del anillo, con el ángulo real en ese punto.',
  'bi.ring.sources': 'Fuentes',

  // ---- GAL-EXOPLANET-PERMALINK-001 : l'instant du panneau de transit dans l'adresse
  'tr.addr.refused':
    'No se aplicaron la fecha y la hora del enlace: este planeta no tiene una efeméride que se pueda propagar, así que no se conserva ningún instante para él.',
  // Entrée d'une visite guidée depuis le casque (GAL-XR-TOUR-ENTRY-001), ajoutées en fin de fichier.
  'webxr.time.row': 'El tiempo ›',
  'webxr.time.title': 'El tiempo',
  'webxr.time.faster': 'Más rápido',
  'webxr.time.slower': 'Más lento, luego al pasado',
  'webxr.time.realtime': 'Tiempo real',
  'webxr.time.paused': 'En pausa',
  'webxr.menu.return': 'Volver al lugar anterior',
  'webxr.menu.closeTour': 'Cerrar la visita',
  'webxr.menu.tours': 'Visitas guiadas ›',
  'webxr.menu.toursTitle': 'Visitas guiadas',
  'webxr.menu.toursHint': 'Gatillo: iniciar · (parcial): pasos omitidos',
  'webxr.menu.next': 'Más visitas ›',
  'webxr.menu.prev': '‹ Visitas anteriores',
  'webxr.menu.back': 'Volver a los destinos',
  'webxr.menu.partial': '(parcial)',
  'ds.title': 'Espacio profundo: del cielo a las distancias',
  'ds.back': 'Volver al sistema solar',
  'ds.backSky': 'Ver en el cielo',
  'ds.reset': 'Recentrar la vista',
  'ds.level.near': 'Cúmulos cercanos (0,5 kpc)',
  'ds.level.galaxy': 'La Vía Láctea (15 kpc)',
  'ds.level.group': 'El Grupo Local (1 Mpc)',
  'ds.level.virgo': 'Cúmulo de Virgo (20 Mpc)',
  'ds.level.announce': 'Escala: {name}',
  'ds.list': 'Objetos con una distancia publicada',
  'ds.listItem': '{name} · {distance}',
  'ds.selected': 'Objeto elegido',
  'ds.noSelection': 'Elija un objeto en la lista o en la escena.',
  'ds.field': 'Ancho del campo a la altura del Sol: {value} ({ly} años luz)',
  'ds.symbolic':
    'Símbolos: los puntos tienen un tamaño de pantalla constante, nunca un tamaño real. Los círculos azules son escalas de distancia en el plano galáctico. El círculo pálido alrededor de un objeto es el eje mayor del catálogo convertido en longitud a su distancia, visto de frente desde el Sol. Convierte un ángulo: no es la forma ni el tamaño real del objeto. El segmento dorado a lo largo de la línea de visión es la incertidumbre publicada de la distancia.',
  'ds.frame':
    'Referencia: el Sol en el origen, ejes galácticos (x hacia el centro galáctico), una unidad de escena es un kilopársec. La escena del sistema solar no se escala en esta vista.',
  'ds.help':
    'Arrastre para girar, rueda o + y - para acercar, flechas para girar, Esc para volver.',
  'ds.sun': 'Sol',
  'ds.centre': 'Centro galáctico · {distance}',
  'ds.ring': '{value} {unit}',
  'ds.card.direction': 'Dirección galáctica',
  'ds.card.directionValue': 'l = {l}°, b = {b}°',
  'ds.card.apparent': 'Tamaño aparente (catálogo)',
  'ds.card.apparentValue': '{arcmin} minutos de arco, unas {moons} Lunas',
  'ds.card.distance': 'Distancia',
  'ds.card.distanceValue': '{distance} {err} ({ly} años luz)',
  'ds.card.nature': 'Naturaleza de la distancia',
  'ds.card.method': 'Método',
  'ds.card.applies': 'Se aplica a',
  'ds.card.extent': 'Extensión convertida',
  'ds.card.extentNote':
    'Eje mayor del catálogo × distancia. Una conversión de ángulo, no el tamaño real del sistema.',
  'ds.card.depth': 'Profundidad a lo largo de la línea de visión',
  'ds.card.depthValue':
    'hasta {value} {unit}; la distancia indicada es la del centro',
  'ds.card.errUnspecified':
    'La fuente da este ± sin decir si es un error o una dispersión.',
  'ds.card.reference': 'Referencia',
  'ds.card.referenceValue': '{authors} ({year}), doi:{doi}',
  'ds.card.read':
    'Valor leído en el artículo citado el {date}. No se redistribuye ningún catálogo.',
  'ds.card.skyOnly':
    'El catálogo del cielo solo da una dirección y un ángulo. Este objeto tiene una distancia publicada, por lo que se sitúa en el espacio.',
  'ds.nature.geometric':
    'Geométrica (una medida directa, sin suponer luminosidad)',
  'ds.nature.standard-candle':
    'Vela estándar (luminosidad calibrada con una distancia geométrica)',
  'ds.nature.combined': 'Combinación de varios métodos',
  'ds.method.vlba-parallax': 'Paralaje medido con una red de radiotelescopios',
  'ds.method.gaia-mean-parallax':
    'Paralaje medio de los miembros del cúmulo (Gaia DR2)',
  'ds.method.multi-method-mean':
    'Media de paralajes, cinemática, subenanas, recuentos de estrellas y bibliografía',
  'ds.method.eclipsing-binaries': 'Estrellas binarias eclipsantes',
  'ds.method.cepheids': 'Estrellas variables cefeidas',
  'ds.method.stellar-orbit':
    'Órbita de una estrella alrededor del agujero negro central',
  'ds.method.hst-parallax': 'Paralaje medida por el telescopio Hubble',
  'ds.method.red-giant-tip': 'Extremo de la rama de las gigantes rojas',
  'ds.method.blue-supergiants':
    'Supergigantes azules (brillo deducido de su espectro)',
  'ds.method.surface-brightness-fluctuations':
    'Fluctuaciones del brillo superficial',
  'ds.method.maser-disc':
    'Órbitas de un disco de máseres alrededor del agujero negro central',
  'ds.of.central-star': 'la estrella central',
  'ds.of.pulsar': 'el púlsar del centro',
  'ds.arm.three-kpc': 'Brazo de 3 kpc',
  'ds.arm.norma': 'Brazo de Norma',
  'ds.arm.scutum-centaurus': 'Brazo Escudo-Centauro',
  'ds.arm.sagittarius-carina': 'Brazo Sagitario-Carina',
  'ds.arm.local': 'Brazo local (Orión)',
  'ds.arm.perseus': 'Brazo de Perseo',
  'ds.arm.outer': 'Brazo exterior',
  'ds.arms.note':
    'Brazos espirales: líneas ajustadas por los autores a las distancias medidas por radio de {stars} estrellas masivas jóvenes, con el centro a {centre} kpc. La banda es su dispersión (una desviación típica). Solo se dibuja la parte donde se han medido estrellas: la cara opuesta de la Galaxia está vacía por falta de medidas, no por falta de brazos.',
  'ds.of.young-stars': 'las estrellas jóvenes del cúmulo',
  'ds.of.members': 'los miembros del cúmulo',
  'ds.of.cluster': 'el cúmulo',
  'ds.of.galaxy': 'la galaxia',
  'ds.of.galaxy-centre': 'el centro de la galaxia',
  'ds.of.sgra': 'el agujero negro central',
  'ds.opened': 'Vista del espacio profundo abierta',
  'ds.selectedAnnounce': '{name}, {distance}',
  'ds.unknownObject':
    'Este objeto no tiene aquí una distancia publicada: la vista se abre sin selección.',
  'ds.dataUnavailable':
    'No se pudo leer el catálogo del cielo profundo: la vista sigue cerrada.',
  'ds.unavailable':
    'La vista del espacio profundo no puede abrirse: se perdió el contexto gráfico.',
  'ds.visit.start': 'Recorrido guiado: del cielo a una longitud',
  'ds.visit.progress': 'Paso {n} de {total}',
  'ds.visit.prev': 'Anterior',
  'ds.visit.next': 'Siguiente',
  'ds.visit.leave': 'Salir del recorrido',
  'ds.visit.resume': 'Reanudar el recorrido',
  'ds.visit.paused': 'El recorrido está en pausa: la vista es libre.',
  'ds.visit.kinds': 'Qué es cada información',
  'ds.visit.kind.catalogued':
    'Catalogado: la dirección y el tamaño aparente (OpenNGC).',
  'ds.visit.kind.measured':
    'Medido: la distancia y su incertidumbre, según el artículo citado.',
  'ds.visit.kind.computed':
    'Calculado: la longitud que cubre un ángulo a esa distancia.',
  'ds.visit.kind.illustrative':
    'Ilustrativo: los puntos, círculos y líneas de la escena.',
  'ds.visit.s.direction.title': 'Partir del cielo: una dirección y un ángulo',
  'ds.visit.s.direction.body':
    'En el cielo, {name} abarca {arcmin} minutos de arco, unas {moons} Lunas. Es un ángulo y nada más: el mismo ángulo puede ser el de un objeto pequeño y cercano o el de uno grande y lejano. La línea blanca es su dirección vista desde el Sol.',
  'ds.visit.s.distance.title': 'Añadir una distancia',
  'ds.visit.s.distance.body':
    'La distancia publicada de {name} es {distance} {err}, es decir {ly} años luz. El segmento dorado es esa incertidumbre. Una dirección y una distancia colocan juntas el objeto en el espacio.',
  'ds.visit.s.length.title': 'Convertir el ángulo en una longitud',
  'ds.visit.s.length.body':
    '{arcmin} minutos de arco a {distance} cubren {extent}. Es el eje mayor del catálogo convertido en longitud, dibujado como el círculo pálido visto de frente. No es el tamaño real del objeto, cuyo borde depende de cómo se mide.',
  'ds.visit.s.clusters.title': 'Dos cúmulos globulares',
  'ds.visit.s.clusters.body':
    '{name} parece medir {arcmin} minutos de arco, {name2} {arcmin2}. Sus distancias, {distance} y {distance2}, cambian la comparación: convertidas, son {extent} frente a {extent2}. La distancia de un cúmulo es aquí una combinación de varios métodos.',
  'ds.visit.s.galaxies.title':
    'Más grande en el cielo no es más grande en el espacio',
  'ds.visit.s.galaxies.body':
    '{name} parece más grande en el cielo ({arcmin} minutos de arco frente a {arcmin2} de {name2}) pero está {nearerBy} veces más cerca. Convertido, son {extent} frente a {extent2}: el tamaño aparente es un ángulo, y el ángulo depende de la distancia.',
  'ds.visit.s.recap.title': 'Cuatro clases de información',
  'ds.visit.s.recap.body':
    'Una dirección y un ángulo vienen de un catálogo del cielo. Una distancia viene de una medida, con su incertidumbre y su naturaleza: aquí {name} está a {distance}. Una longitud se calcula con ambos. Los puntos y los círculos solo se dibujan para ayudar a leerlos.',
  'deep.card.openSpace': 'Ver en el espacio',
  'deep.card.frame': 'Encuadrar en el campo de visión',
  'deep.card.unframe': 'Restablecer el campo de visión',
  'deep.card.framed':
    'Campo de visión ajustado a {fov} grados para encuadrar el objeto',
  'deep.card.unframed': 'Campo de visión restablecido',
  'deep.card.distanceSource':
    'Distancia: {ref}, leída el {date}. El catálogo en sí no tiene ninguna.',
  'measure.title': 'Medir el relieve',
  'measure.trigger': 'Medir el relieve',
  'measure.trigger.note':
    'Elige dos puntos de la superficie y lee la distancia, el perfil de altitud y las pendientes, a partir de los datos de elevación publicados.',
  'measure.hint.pickA':
    'Haz clic en la superficie para colocar el punto A, o introduce coordenadas más abajo.',
  'measure.hint.pickB': 'Ahora haz clic en el punto B.',
  'measure.hint.restart':
    'Un nuevo clic empieza de nuevo desde un nuevo punto A.',
  'measure.noSource':
    'El relieve de este cuerpo no está cargado. Acércate a su superficie (a unos ocho radios) con las imágenes de superficie activadas.',
  'measure.approach': 'Acercarse',
  'measure.pointA': 'Punto A',
  'measure.pointB': 'Punto B',
  'measure.coords': 'Introducir coordenadas',
  'measure.apply': 'Medir entre estos puntos',
  'measure.undo': 'Quitar el último punto',
  'measure.clear': 'Borrar',
  'measure.busy': 'Leyendo los datos de elevación…',
  'measure.error.samePoint': 'Los dos puntos coinciden.',
  'measure.error.antipodal':
    'Los dos puntos son opuestos: el camino más corto no está definido. Mueve uno de ellos.',
  'measure.error.noRelief': 'Ningún dato de elevación cubre estos puntos.',
  'measure.error.read':
    'No se pudieron leer los datos de elevación. Inténtalo de nuevo.',
  'measure.row.distance': 'Distancia sobre la superficie de referencia',
  'measure.row.distance.form':
    'El cuerpo está achatado un {pct} %: se usa la figura del cuerpo, a lo largo del círculo máximo entre los puntos.',
  'measure.row.straight': 'Línea recta a través del espacio',
  'measure.row.profile': 'Longitud a lo largo del relieve',
  'measure.row.delta': 'Diferencia de altitud (B menos A)',
  'measure.row.delta.detail': 'A: {a}, B: {b}',
  'measure.row.min': 'Punto más bajo',
  'measure.row.max': 'Punto más alto',
  'measure.row.at': 'a {distance} de A',
  'measure.row.slopeNet': 'Pendiente media, de A a B',
  'measure.row.slopeMax': 'Pendiente más pronunciada',
  'measure.row.slopeMax.detail': 'entre muestras separadas {baseline}',
  'measure.unavailable': 'no disponible',
  'measure.why.gaps': 'Una parte del perfil no tiene medición.',
  'measure.why.endpoint': 'Uno de los dos puntos no tiene medición.',
  'measure.why.none': 'Ningún punto del perfil tiene medición.',
  'measure.why.underResolved': 'Los puntos están más cerca que la resolución.',
  'measure.res.native': 'Datos de origen: un valor cada {value}',
  'measure.res.nativeUnknown': 'Datos de origen: resolución no declarada',
  'measure.res.served': 'Cuadrícula servida: un nodo cada {value}',
  'measure.res.quantum': 'Paso de los valores almacenados: {value}',
  'measure.res.effective':
    'Resolución efectiva: {value} (muestras del perfil cada {step})',
  'measure.ref.sphere':
    'Las alturas se cuentan sobre una esfera de referencia de radio {radius}, aquella respecto a la cual se publican los datos. No es un nivel del mar.',
  'measure.ref.ellipsoid':
    'Las alturas se cuentan sobre el elipsoide de referencia del cuerpo ({axes} km). No es ni un nivel del mar ni un geoide.',
  'measure.ref.relative':
    'La fuente no vincula estas alturas a ningún nivel global: cada zona de relieve se apoya en su propia mediana. Las alturas se comparan dentro de una misma zona, nunca entre dos.',
  'measure.ref.geoid':
    'Los datos también contienen la ondulación del geoide ({low} a {high}): al nivel del mar una altura lee ese valor, no cero.',
  'measure.cov.transition':
    '{count} muestras están en una transición hacia la superficie de referencia: interpoladas, no medidas.',
  'measure.cov.none':
    '{count} muestras no tienen ninguna medición: no se da altura para ellas.',
  'measure.cov.unavailable': '{count} muestras no se pudieron leer.',
  'measure.limit.underResolved':
    'Los dos puntos están más cerca que la resolución: se dan sus alturas, sin pendiente.',
  'measure.limit.levelReduced':
    'Un perfil largo: no se leyó el nivel de detalle más fino, para limitar el número de solicitudes, así que la resolución es más gruesa que la mejor disponible.',
  'measure.limit.budget':
    'Puntos sin leer: {count} de {total}. Las {max} solicitudes de datos que puede hacer una medición ya estaban gastadas, y no se da altura para ellos.',
  'measure.limit.filled':
    'Alrededor del {pct} % de este producto está rellenado donde no se midió nada. Las celdas rellenadas no están localizadas: un punto puede ser una de ellas.',
  'measure.exaggeration': 'Escala vertical exagerada {factor} veces',
  'measure.section.resolution': 'Resolución',
  'measure.section.reference': 'Referencia de las alturas',
  'measure.section.limits': 'Conviene saber',
  'measure.chart.label':
    'Perfil de altitud, de {distance} de largo, del punto A al punto B. Usa las flechas izquierda y derecha para recorrerlo.',
  'measure.chart.cursor': '{distance} desde A: {height} ({coords})',
  'measure.chart.cursor.none': '{distance} desde A: sin medición ({coords})',
  'measure.table.summary': 'Valores a lo largo del perfil',
  'measure.table.distance': 'Distancia desde A',
  'measure.table.height': 'Altura',
  'measure.table.nature': 'Naturaleza',
  'measure.nature.measured': 'medida',
  'measure.nature.transition': 'transición',
  'measure.nature.none': 'sin medición',
  'measure.nature.unavailable': 'no disponible',
  'measure.source': 'Datos de elevación: {title}',
  'measure.credit': 'Crédito: {credit}',
  'measure.announce.point': 'Punto {which} colocado en {coords}.',
  'measure.announce.result':
    'Distancia {distance}, diferencia de altitud {delta}.',
  'measure.announce.cleared': 'Medición borrada.',
  // ── l'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002) ──
  'lab.exp.trip': 'Viajar a otro planeta',
  'lab.exp.trip.blurb':
    'Cuándo salir hacia Marte, cuánto dura el viaje y con qué velocidad lanzarse.',
  'lab.trip.intro':
    'Una nave no va en línea recta hacia un planeta. Sale con un solo impulso y luego se desliza alrededor del Sol hasta encontrar el planeta, que entretanto se ha movido. Solo se puede salir cuando los dos planetas están bien situados.',
  'lab.trip.from': 'Salir de',
  'lab.trip.to': 'Ir a',
  'lab.trip.probe': 'O repetir el viaje de una sonda real',
  'lab.trip.probe.none': 'Ninguna',
  'lab.trip.windows': 'Los buenos días para salir',
  'lab.trip.wait':
    '{from} y {to} vuelven a estar situados del mismo modo cada {n} meses, más o menos. Si se pierde un buen día, hay que esperar al siguiente.',
  'lab.trip.answer':
    'Salida el {depart}, llegada el {arrive}: {days} de viaje.',
  'lab.trip.days': '{n} días',
  'lab.trip.years': '{n} años',
  'lab.trip.boost':
    'Desde una órbita a {km} km de altura, hay que añadir {v} km/s.',
  'lab.trip.best': 'Es el día menos costoso de este encuentro.',
  'lab.trip.more':
    'Es un {p} % más de velocidad que compensar que el mejor día.',
  'lab.trip.never':
    'Es {x} veces la velocidad que compensar el mejor día: ningún cohete actual lo logra.',
  'lab.trip.real.same':
    '{name} salió de verdad ese día: el mismo que prefiere este cálculo.',
  'lab.trip.real.after':
    '{name} salió de verdad ese día, {n} días después del que prefiere este cálculo.',
  'lab.trip.real.before':
    '{name} salió de verdad ese día, {n} días antes del que prefiere este cálculo.',
  'lab.trip.play': 'Ver el viaje',
  'lab.trip.voyage': '{date}, día {n} del viaje',
  'lab.trip.mapNote':
    'Visto desde arriba. Las órbitas y la ruta están a escala; los planetas se dibujan mucho más grandes.',
  'lab.trip.mapAlt':
    'La ruta alrededor del Sol, vista desde arriba. Salida: {from}. Llegada: {to}. Duración: {days}.',
  'lab.trip.mark.depart': '{world}, salida',
  'lab.trip.mark.arrive': '{world}, llegada',
  'lab.trip.chartTitle':
    'Velocidad que compensar según el día de salida, en km/s',
  'lab.trip.chartNote':
    'Los puntos bajos son los buenos días. La curva se interrumpe donde haría falta más de {x} veces la velocidad del mejor día.',
  'lab.trip.chartAlt':
    'Curva de la velocidad que compensar para cada día de salida. Puntos bajos: {dates}.',
  'lab.trip.tip': '{date}: {v} km/s',
  'lab.trip.departure': 'Salida: {date}',
  'lab.trip.earlier': 'Fechas anteriores',
  'lab.trip.later': 'Fechas posteriores',
  'lab.trip.backTitle': '¿Y la vuelta?',
  'lab.trip.searching': 'Buscando la vuelta…',
  'lab.trip.back':
    'Los planetas tienen que volver a estar bien situados: {wait} de espera en el destino ({world}), salida el {depart}, regreso el {arrive}. La expedición completa: {total}.',
  'lab.trip.a.coast':
    'Un solo impulso al salir y después solo la atracción del Sol. Las sondas reales corrigen su rumbo unas pocas veces en el camino.',
  'lab.trip.a.flyby':
    'Ninguna ayuda de otro planeta en el camino. Pasar cerca de Venus o de Júpiter puede ahorrar mucha velocidad: Cassini y Galileo lo hicieron. Por eso Urano y Neptuno no se ofrecen aquí.',
  'lab.trip.a.cost':
    'La velocidad que compensar es la diferencia con el primer planeta al salir más la diferencia con el segundo al llegar. El mejor día es aquel en que esa suma es menor; una misión real también tiene en cuenta la estación, el lugar de llegada y el cohete.',
  'lab.trip.a.landing':
    'Despegar del suelo y posarse no se cuentan: solo el viaje, una vez en órbita.',
  'lab.trip.a.sizes':
    'Las posiciones de los planetas son las reales, día a día; las fechas de llegada de las sondas reales son las de sus fichas en Galaxy.',
  // ── devant le Soleil (lot 65) ──
  'lab.exp.transit': 'Delante del Sol',
  'lab.exp.transit.blurb':
    'A veces un planeta cruza el disco del Sol. Repita cualquier paso de 1600 a 2200, desde el lugar que elija.',
  'lab.card.transits': 'Delante del Sol',
  'transit.safety':
    'Nunca mire el Sol de verdad sin un filtro hecho para ello, ni un segundo: quema el ojo sin doler. Aquí no hay peligro.',
  'transit.which': 'Qué paso',
  'transit.group.earth': 'La Tierra vista desde Marte',
  'transit.theEarth': 'La Tierra',
  'transit.from': 'Visto desde',
  'transit.centre': 'El centro de la Tierra',
  'transit.compare': 'Comparar con',
  'transit.compare.none': 'Ningún otro lugar',
  'transit.places.history': 'Lugares con historia',
  'transit.places.cities': 'Ciudades',
  'transit.place.tahiti': 'Tahití, punta Venus',
  'transit.place.vardo': 'Vardø, norte de Noruega',
  'transit.place.hoole': 'Much Hoole, Inglaterra',
  'transit.place.paris': 'París',
  'transit.north': 'Norte',
  'transit.skyTop': 'arriba en el cielo',
  'transit.nowAt': '{place}, {day}, {time} hora del lugar.',
  'transit.nowCentre':
    '{day}, {time}, como visto desde el centro de la Tierra.',
  'transit.nowMars': '{day}, {time}, visto desde Marte.',
  'transit.sunUp': 'El Sol está a {deg}° sobre el horizonte.',
  'transit.sunLow': 'El Sol toca el horizonte.',
  'transit.sunDown': 'El Sol está bajo el horizonte: no se ve nada.',
  'transit.where.on': '{planet} está delante del Sol.',
  'transit.where.edge': '{planet} está cruzando el borde.',
  'transit.where.off': '{planet} está al lado del Sol.',
  'transit.play': 'Ver el paso',
  'transit.time': 'Hora: {time}',
  'transit.steps': 'Paso a paso',
  'transit.step.first': 'el planeta toca el borde',
  'transit.step.second': 'está entero sobre el Sol',
  'transit.step.middle': 'la mitad',
  'transit.step.third': 'toca el otro borde',
  'transit.step.fourth': 'ha dejado el Sol',
  'transit.step.night': 'Sol bajo el horizonte',
  'transit.span': '{m} min {s} s',
  'transit.spanH': '{h} h {m} min {s} s',
  'transit.spanOne': 'De un borde al otro: {span}.',
  'transit.spanBoth':
    'De un borde al otro: {span} desde {place}, {span2} desde {other}. Los dos lugares no ven el planeta en el mismo punto del Sol.',
  'transit.missed':
    'Desde aquí, el planeta pasa justo al lado del Sol sin tocarlo.',
  'transit.story.1631m':
    'El primer paso que alguien vio. Kepler lo había predicho, pero había muerto el año anterior. En París, Pierre Gassendi miraba.',
  'transit.story.1631v':
    'Un mes después de Mercurio, Gassendi buscó a Venus y no vio nada: en París el Sol no había salido. Elija París para comprobarlo.',
  'transit.story.1639':
    'Un joven inglés, Jeremiah Horrocks, había calculado este paso un mes antes. Él y su amigo William Crabtree parecen ser las dos únicas personas que lo vieron. Mire desde Much Hoole: el Sol se pone en pleno paso.',
  'transit.story.1761':
    'Varios sabios cruzaron el mundo para cronometrarlo. Edmond Halley había explicado por qué: dos lugares alejados no ven a Venus cruzar el Sol en el mismo tiempo, y la diferencia da la distancia al Sol.',
  'transit.story.1769':
    'James Cook navegó hasta Tahití para estas seis horas. «Ni una nube en todo el día», escribió. Al mismo tiempo, Maximilian Hell miraba desde el norte de Noruega, bajo el Sol de medianoche.',
  'transit.story.2012':
    'La última vez que Venus cruzó el Sol. La próxima será en diciembre de 2117: casi nadie de los que vivían en 2012 la verá.',
  'transit.story.earth':
    'Desde Marte, es la Tierra la que cruza el Sol, y a veces la Luna a su lado, cuatro veces más estrecha. Nadie lo ha visto todavía.',
  'transit.story.past':
    '{planet} cruzó el Sol: {day}. Elija un lugar para saber si allí el Sol había salido.',
  'transit.story.ahead':
    '{planet} cruzará el Sol: {day}. Elija un lugar para saber si se verá desde allí.',
  'transit.method.title': 'Medir la distancia al Sol, como en 1769',
  'transit.method.intro':
    'Venus tardó más en cruzar el Sol vista desde Noruega que desde Tahití. Cuanto más cerca está el Sol, mayor es esa diferencia. Mueva el cursor hasta que el cálculo dé lo que midieron los observadores.',
  'transit.method.slider': 'Si el Sol estuviera a {n} millones de km',
  'transit.method.col.what': 'Tiempo de más en Noruega',
  'transit.method.col.measured': 'Medido en 1769',
  'transit.method.col.computed': 'A esta distancia',
  'transit.method.whole': 'De borde a borde',
  'transit.method.inside': 'Venus entera sobre el Sol',
  'transit.method.tooNear':
    'Las diferencias calculadas son demasiado grandes: el Sol debe de estar más lejos.',
  'transit.method.tooFar':
    'Las diferencias calculadas son demasiado pequeñas: el Sol debe de estar más cerca.',
  'transit.method.between':
    'Una diferencia es demasiado grande y la otra demasiado pequeña: la respuesta anda por aquí.',
  'transit.method.hit': '{n} millones de km: es lo que da la medida «{what}».',
  'transit.method.note':
    'Las dos medidas no coinciden: unos {a} y {b} millones de km. La distancia verdadera, {real} millones de km, está entre las dos. El borde de Venus parece pegarse al del Sol, y nadie sabía en qué instante parar el reloj. Reuniendo varios lugares, los astrónomos de la época hallaron de 150 a 156 millones de km.',
  'transit.a.times':
    'Las horas son calculadas, con la posición de los planetas que da el JPL de la NASA. Coinciden con las listas de la NASA con menos de dos minutos de diferencia hasta 2060.',
  'transit.a.future':
    'Después de 2060 la hora puede fallar en varios minutos: nadie puede prever exactamente cómo se frenará la rotación de la Tierra.',
  'transit.a.size':
    'El planeta está dibujado a su tamaño real. Mercurio es solo un punto: un círculo ayuda a encontrarlo.',
  'transit.a.spots':
    'Las manchas del Sol son las contadas ese día, a partir de 1874. Antes, y para el futuro, el disco queda desnudo.',
  'transit.a.air':
    'La imagen no muestra las nubes ni el aire que aplasta el Sol cerca del horizonte.',
  'transit.sources':
    'Fuentes: posiciones de JPL Horizons; listas de pasos de la',
  'transit.sources1769': 'Tiempos de 1769:',
  // ── fin devant le Soleil ──
  'lab.exp.sky': 'El cielo de un lugar',
  'lab.exp.sky.blurb':
    'Póngase en el suelo de un mundo y mire hacia arriba: qué hay en el cielo, dónde, y cuándo sale el Sol.',
  'lab.sky.intro':
    'Elija un mundo y un lugar, y arrastre la vista para girar la cabeza. Todo está en su lugar real y a su tamaño real.',
  'lab.sky.world': 'Mundo',
  'lab.sky.place': 'Lugar',
  'lab.sky.custom': 'Otro lugar…',
  'lab.sky.lat': 'Latitud',
  'lab.sky.lon': 'Longitud',
  'lab.sky.time': 'Hora, a lo largo de un día del lugar',
  'lab.sky.now': 'Fecha de la escena',
  'lab.sky.toRise': 'Salida del Sol',
  'lab.sky.toSet': 'Puesta del Sol',
  'lab.sky.at':
    '{time}. Hora solar del lugar: {hour}:{minute}, mediodía cuando el Sol está más alto.',
  'lab.sky.direction': 'Mira hacia el {wind}',
  'lab.sky.height': 'Mirar hacia arriba: {deg}',
  'lab.sky.rise': 'Salida del Sol:',
  'lab.sky.set': 'Puesta del Sol:',
  'lab.sky.sunAt': '{time}, hacia el {wind}',
  'lab.sky.noRise': 'El Sol no sale en todo este día: es la noche polar.',
  'lab.sky.noSet': 'El Sol no se pone en todo este día: es el día polar.',
  'lab.sky.dayHours': 'De un mediodía al siguiente: {v} horas.',
  'lab.sky.dayDays': 'De un mediodía al siguiente: {v} días terrestres.',
  'lab.sky.up': 'Sobre el horizonte',
  'lab.sky.down': 'Bajo el horizonte',
  'lab.sky.none': 'Solo las estrellas.',
  'lab.sky.where': 'a {deg} de altura, hacia el {wind}',
  'lab.sky.moons': '{v} veces la anchura de nuestra Luna llena',
  'lab.sky.drowned': 'invisible de día',
  'lab.sky.chart': 'El cielo hacia el {wind}. Sobre el horizonte: {list}.',
  'lab.sky.air.none':
    'Casi no hay aire aquí: el cielo es negro incluso a pleno día.',
  'lab.sky.air.clear':
    'De día, el aire iluminado por el Sol oculta las estrellas.',
  'lab.sky.air.dust':
    'De día, el polvo del aire vuelve el cielo ocre y oculta las estrellas.',
  'lab.sky.air.veiled':
    'Desde este suelo, la bruma o las nubes lo ocultan todo: nunca se verían estos astros. La vista muestra el cielo sin ellas.',
  'lab.sky.assume1':
    'El suelo se supone llano y desnudo: sin colinas, bordes de cráter ni edificios.',
  'lab.sky.assume2':
    'El Sol sale cuando su borde superior cruza el horizonte. En la Tierra, el aire lo eleva y se aplica la regla habitual de los almanaques; en los demás mundos no se cuenta este efecto.',
  'lab.sky.assume3':
    'Los discos tienen su anchura real. Las estrellas y los planetas lejanos son puntos: se dibujan más grandes para poder verlos. Los anillos de Saturno no se dibujan.',
  'lab.sky.assume4':
    'Solo se cita lo que se podría ver a simple vista. El brillo se calcula a partir de la parte de luz que refleja cada mundo.',
  'lab.sky.eight.title': 'El ocho del Sol',
  'lab.sky.eight.intro':
    'Mire el Sol cada día a la misma hora del reloj: en un año dibuja un ocho en el cielo. En Marte dibuja una gota.',
  'lab.sky.eight.day': 'Parte del año transcurrida desde la fecha mostrada',
  'lab.sky.eight.hour': 'Hora del reloj',
  'lab.sky.eight.high': '{day}: el Sol está a {deg} de altura,',
  'lab.sky.eight.under': '{day}: el Sol está bajo el horizonte ({deg}),',
  'lab.sky.eight.ahead': '{minutes} min adelantado respecto al reloj.',
  'lab.sky.eight.behind': '{minutes} min atrasado respecto al reloj.',
  'lab.sky.eight.onTime': 'a la hora del reloj.',
  'lab.sky.eight.range':
    'A lo largo del año: hasta {ahead} min de adelanto, hasta {behind} min de atraso y {tall} entre lo más alto y lo más bajo.',
  'lab.sky.eight.chart':
    'Los lugares del Sol en el cielo de {world}, cada día del año a la misma hora',
  'lab.sky.eight.spring': 'primavera',
  'lab.sky.eight.summer': 'verano',
  'lab.sky.eight.autumn': 'otoño',
  'lab.sky.eight.winter': 'invierno',
  'lab.sky.eight.why':
    'Dos causas. El eje del planeta está inclinado: el Sol sube en verano y baja en invierno, y eso por sí solo dibuja un ocho regular. La órbita es ovalada: el planeta va más rápido cuando está cerca del Sol. La de la Tierra es casi redonda, y un bucle es solo más grande que el otro. La de Marte es mucho más ovalada: el bucle pequeño desaparece.',
  'lab.sky.eight.limits':
    'Los dos cielos están a la misma latitud y a la misma escala. El reloj no tiene aquí huso horario ni horario de verano: el mediodía es la mitad del día medio del lugar. Los minutos de Marte son los de su propio día, dividido en 24 horas. El Sol está dibujado más grande de lo que es.',
  'lab.sky.mars.title': 'Una tormenta de polvo vista desde el suelo',
  'lab.sky.mars.intro':
    'Tres róveres fotografiaron el Sol, día tras día, para medir el polvo que tenían encima. Este es el mismo lugar a la misma hora, al final de la tarde, de cara al Sol: a la izquierda un día claro, a la derecha el día que elija. Con espesor 1, el 37 % de la luz que cae a plomo pasa sin tocar un grano.',
  'lab.sky.mars.rover': 'Medido por',
  'lab.sky.mars.slider': 'Día',
  'lab.sky.mars.worst': 'El día medido más espeso',
  'lab.sky.mars.last': 'El día del 10,8',
  'lab.sky.mars.day': '{day} (día {sol} de la misión).',
  'lab.sky.mars.thick': 'Espesor {tau}.',
  'lab.sky.mars.said':
    'Espesor {tau}, dado por el equipo del róver; el archivo termina cinco días antes.',
  'lab.sky.mars.share': 'Parte del Sol directo que llega al suelo: {share}.',
  'lab.sky.mars.under': 'menos de {v}',
  'lab.sky.mars.energy':
    'Lo que aún producían los paneles de Opportunity, junio de 2018',
  'lab.sky.mars.power': '{day}: espesor {tau}, {v} vatios hora',
  'lab.sky.mars.here': 'El {day}, {rover} midió aquí un espesor de {tau}.',
  'lab.sky.mars.limits':
    'El espesor está medido, en luz infrarroja cercana. La parte de Sol directo se deduce de él. La oscuridad del cielo está calculada, para granos que devuelven el 94 % de la luz que reciben, y el ocre es un color elegido.',
  'lab.sky.mars.panels':
    'Los espesores que el equipo daba día a día no son exactamente los del archivo, recalculados en diciembre de 2018. Los paneles perdieron más que el cielo: el polvo también se posaba en ellos.',
  'lab.sky.mars.sources': 'Mediciones y energía:',
  'lab.sky.mars.read': 'Leído el {date}.',
  'lab.sky.mars.failed': 'No se pudieron cargar las mediciones de los róveres.',
  'lab.sky.here': 'Ver el cielo desde aquí',
  'lab.sky.wind.n': 'norte',
  'lab.sky.wind.ne': 'noreste',
  'lab.sky.wind.e': 'este',
  'lab.sky.wind.se': 'sureste',
  'lab.sky.wind.s': 'sur',
  'lab.sky.wind.sw': 'suroeste',
  'lab.sky.wind.w': 'oeste',
  'lab.sky.wind.nw': 'noroeste',
  'lab.sky.short.n': 'N',
  'lab.sky.short.ne': 'NE',
  'lab.sky.short.e': 'E',
  'lab.sky.short.se': 'SE',
  'lab.sky.short.s': 'S',
  'lab.sky.short.sw': 'SO',
  'lab.sky.short.w': 'O',
  'lab.sky.short.nw': 'NO',
  'lab.exp.atmosphere': 'Perfiles atmosféricos',
  'lab.exp.atmosphere.blurb':
    'Siga la presión y la temperatura medidas por la sonda Galileo en Júpiter y por la sonda Huygens en Titán, una muestra publicada tras otra, y compare después las dos a igual presión.',
  'lab.a.worlds': 'Mundo mostrado',
  'lab.a.compare': 'Comparar a igual presión',
  'lab.a.loading': 'Leyendo el perfil…',
  'lab.a.unavailable':
    'No hay ningún perfil medido disponible para este mundo.',
  'lab.a.loadFailed':
    'No se pudo leer el perfil. Elija de nuevo el mundo para reintentarlo.',
  'lab.a.chartLabel':
    'Esquema del perfil de {body}: la temperatura a la izquierda, {other} a la derecha y una columna esquemática a lo largo del eje vertical. Está seleccionada la muestra {n} de {total}.',
  'lab.a.word.pressure': 'la presión',
  'lab.a.word.altitude': 'la altitud',
  'lab.a.axis': 'Eje vertical',
  'lab.a.axis.altitude': 'Altitud',
  'lab.a.axis.pressure': 'Presión (logarítmica)',
  'lab.a.view': 'Parte mostrada',
  'lab.a.view.all': 'Perfil completo',
  'lab.a.view.lower': 'Parte baja',
  'lab.a.columnNote':
    'La columna es un esquema. Su altura sigue el eje vertical y su color sigue la temperatura medida, de la muestra más fría a la más caliente en una escala logarítmica. Su anchura no significa nada y nada está a escala.',
  'lab.a.legend.range':
    'Color: de {cold} (muestra más fría) a {hot} (la más caliente)',
  'lab.a.legend.solid': 'Línea continua: muestras publicadas',
  'lab.a.legend.dashed':
    'Línea discontinua: ajustada a un modelo, no medida punto a punto',
  'lab.a.legend.gap': 'Banda rayada: ninguna muestra publicada',
  'lab.a.refLine.bar1': 'Nivel de 1 bar',
  'lab.a.refLine.ground': 'Suelo',
  'lab.a.sampleOf': 'Muestra {n} de {total}',
  'lab.a.position': 'Posición en el perfil',
  'lab.a.positionValue': 'Muestra {n} de {total}, {altitude}, {pressure}',
  'lab.a.step.prev': 'Muestra superior',
  'lab.a.step.next': 'Muestra inferior',
  'lab.a.play': 'Reproducir el descenso',
  'lab.a.pause': 'Pausa',
  'lab.a.replay': 'Reproducir de nuevo desde arriba',
  'lab.a.playNote':
    'La reproducción baja por el esquema a velocidad de pantalla constante, {seconds} s de arriba abajo. No dice nada del tiempo que tardó la sonda: aquí no se publica ningún instante para cada muestra.',
  'lab.a.noMotion':
    'La reproducción está desactivada porque su sistema pide menos movimiento. El control deslizante, las flechas del teclado y las referencias hacen lo mismo.',
  'lab.a.altitude.bar1': 'Altitud desde el nivel de 1 bar',
  'lab.a.altitude.ground': 'Altura sobre el suelo',
  'lab.a.nature': 'Naturaleza del valor',
  'lab.a.nature.entry':
    'Perfil de la entrada, reducido por el equipo del instrumento',
  'lab.a.nature.fitted': 'Ajustado a la adiabática seca, no es un punto medido',
  'lab.a.nature.descent': 'Medido durante el descenso',
  'lab.a.nature.surface': 'Medido en el suelo',
  'lab.a.published': 'Una muestra publicada, nunca una interpolación.',
  'lab.a.gapNote':
    'No se publica ninguna muestra entre {upper} y {lower}: el perfil de la entrada termina y el del descenso empieza. Las curvas se interrumpen ahí.',
  'lab.a.landmarks': 'Referencias',
  'lab.a.mark.top': 'Parte alta del perfil',
  'lab.a.mark.pressure': 'Lo más cerca de {pressure}',
  'lab.a.mark.coldest': 'Muestra más fría',
  'lab.a.mark.bottom': 'Parte baja del perfil',
  'lab.a.mark.surface': 'Suelo',
  'lab.a.markNote':
    'La muestra más fría es un punto de este único perfil. No se le da el nombre de una capa de la atmósfera.',
  'lab.a.table': 'Muestras alrededor de la selección',
  'lab.a.tableCaption':
    'Muestras publicadas alrededor de la seleccionada. Elija una fila para seleccionarla.',
  'lab.a.col.n': 'N.º',
  'lab.a.col.nature': 'Naturaleza',
  'lab.a.row.select': 'Seleccionar la muestra {n}',
  'lab.a.assume.local':
    'Un perfil es una sonda, en un lugar, un día: no es un promedio de su mundo.',
  'lab.a.assume.refs':
    'Júpiter no tiene superficie sólida: sus altitudes se cuentan desde el nivel donde la presión vale 1 bar. Las de Titán se cuentan desde el suelo. Los dos ceros no son el mismo lugar.',
  'lab.a.assume.fitted':
    'En Júpiter, por debajo de {altitude}, las filas están ajustadas a la adiabática seca por el equipo: la fuente dice que no son una lista de puntos medidos.',
  'lab.a.assume.titan':
    'En Titán el descenso es medido: nada en él está ajustado.',
  'lab.a.assume.colour':
    'Los colores muestran la temperatura de las muestras en una escala logarítmica, de la más fría a la más caliente del perfil. La columna es un esquema.',
  'lab.a.assume.time':
    'La posición vertical y la reproducción no llevan ningún instante ni trayectoria de la sonda.',
  'lab.a.assume.layers':
    'Aquí no se nombra ninguna capa de la atmósfera: el límite de una capa es un resultado del análisis del equipo del instrumento, que estas muestras no enseñan por sí solas.',
  'lab.a.sourceTitle': 'De dónde vienen las muestras',
  'lab.a.src.segment': '{kind}: {product}',
  'lab.a.src.surface': 'Lectura en el suelo: {product}',
  'lab.a.cmp.intro':
    'Los dos perfiles se leen a la misma presión. La presión significa lo mismo en los dos mundos; la altitud, no.',
  'lab.a.cmp.range': 'Los dos perfiles cubren las presiones de {low} a {high}.',
  'lab.a.cmp.slider': 'Presión',
  'lab.a.cmp.go': 'Ir a {pressure}',
  'lab.a.cmp.offset': 'Muestra publicada más cercana, a {offset} en presión',
  'lab.a.cmp.gap':
    'Ninguna muestra publicada a esta presión: el perfil no tiene ninguna entre {upper} y {lower}.',
  'lab.a.cmp.outside': 'Esta presión está fuera del perfil.',
  'lab.a.cmp.altNote':
    'Las altitudes no se comparan: las de Júpiter se cuentan desde el nivel de 1 bar, las de Titán desde el suelo.',
  'lab.a.cmp.chartLabel':
    'Temperatura en función de la presión para Júpiter y para Titán, en un mismo eje de presión.',
  'lab.a.announce':
    'Muestra {n} de {total}: {altitude}, {pressure}, {temperature}.',
  'lab.a.announce.cmp': 'A {pressure}: {first}; {second}.',
  'lab.a.announce.cmpSample': '{name}, {altitude}, {temperature}',
  'lab.a.announce.cmpNone': '{name}, ninguna muestra publicada',
  'lab.card.atmosphere': 'Explorar el perfil atmosférico',
  'journal.title': 'Diario de misión',
  'journal.openButton': 'Diario de misión',
  'journal.close': 'Cerrar el diario de misión',
  'journal.subject': 'Sonda o mundo',
  'journal.group.crafts': 'Sondas',
  'journal.group.worlds': 'Mundos',
  'journal.filters': 'Tipos de eventos mostrados',
  'journal.kind.launch': 'Lanzamiento',
  'journal.kind.flyby': 'Sobrevuelo',
  'journal.kind.orbit-insertion': 'Inserción en órbita',
  'journal.kind.surface-contact': 'Contacto',
  'journal.kind.perihelion': 'Perihelio',
  'journal.kind.perijove': 'Perijovio',
  'journal.kind.observation': 'Observación',
  'journal.title.launch': '{craft}: lanzamiento',
  'journal.title.flyby': '{craft}: sobrevuelo ({body})',
  'journal.title.orbit': '{craft}: inserción en órbita ({body})',
  'journal.title.contact.rest': '{craft}: reposo en la superficie ({body})',
  'journal.title.contact.entry': '{craft}: nivel de 1 bar ({body})',
  'journal.title.contact.touch': '{craft}: contacto breve ({body})',
  'journal.title.contact.impact': '{craft}: impacto ({body})',
  'journal.title.contact.ground': '{craft}: caída al suelo ({body})',
  'journal.title.perihelion': '{craft}: máxima cercanía al Sol',
  'journal.title.perijove': '{craft}: perijovio PJ{pj}',
  'journal.title.probe': '{probe}: atmósfera ({body})',
  'journal.probe.galileo-probe': 'La sonda atmosférica Galileo',
  'journal.probe.huygens': 'La sonda Huygens',
  'journal.obsType.tileset': 'Imágenes: {body}',
  'journal.obsType.heightfield': 'Relieve: {body}',
  'journal.obsType.texture': 'Mapa de superficie: {body}',
  'journal.obsType.profile': 'Atmósfera: {body}',
  'surface.relief.acquiredCandidates':
    'alturas obtenidas de imágenes: imágenes candidatas de los índices del PDS, de {from} a {to} (no son las fechas exactas de las imágenes usadas)',
  'journal.period.mission':
    'límites de la fase de la misión, de {from} a {to} (no son las fechas de las imágenes de este producto)',
  'journal.periodShort.candidate-envelope':
    'Imágenes candidatas, {from} a {to}',
  'journal.periodShort.mission-phase': 'Fase de la misión, {from} a {to}',
  'journal.boundsNotScene':
    'Estos límites no son la fecha de una observación ni la de la escena.',
  'journal.mixedShort': 'Fechas de varias misiones',
  'journal.obsMixed':
    'Este producto mezcla varias misiones, así que sus fechas no son solo las de esta sonda: {period}.',
  'journal.undatedShort': 'Fecha no publicada',
  'journal.since': 'Desde el {from}',
  'journal.range': 'Del {from} al {to}',
  'journal.computed': 'calculado aquí',
  'journal.minutes': '{n} min',
  'journal.fact.distance': 'Distancia al centro ({body})',
  'journal.fact.radii': 'En radios del mundo ({body})',
  'journal.fact.altitudeEquator': 'Altitud sobre el radio ecuatorial',
  'journal.fact.altitudeSun': 'Altitud sobre el radio solar',
  'journal.fact.speed': 'Velocidad relativa ({body})',
  'journal.fact.sunlight':
    'Luz del Sol, comparada con la distancia de la Tierra',
  'journal.fact.light': 'Tiempo de viaje de la luz hasta la Tierra',
  'journal.fact.instrument': 'Instrumento',
  'journal.fact.measured': 'Medido',
  'journal.fact.recordInstrument': 'Instrumento citado por el producto',
  'journal.fact.archive': 'Instrumentos correspondientes del archivo',
  'journal.discs':
    'Diámetro aparente desde la sonda ({body}): {angle}°. La Luna desde la Tierra ese día: {moon}°. Los dos discos comparten escala.',
  'journal.action.scene': 'Ver este momento en la escena',
  'journal.action.card': 'Ficha: {body}',
  'journal.action.profile': 'Abrir el perfil atmosférico',
  'journal.action.measure': 'Medir el relieve: {body}',
  'journal.action.imagery': 'Mirar: {body}',
  'journal.action.tour': 'Visita guiada: {title}',
  'journal.scene.outside':
    'Este instante queda fuera de la trayectoria disponible en Galaxy: la escena no puede mostrarlo.',
  'journal.probeCarried':
    '{probe} viajaba con {craft} y midió con su propio instrumento. Estos valores no proceden de los instrumentos del orbitador.',
  'journal.doi': 'Datos: doi:{doi}',
  'journal.archiveUnavailable':
    'El registro de archivo de esta sonda no está disponible aquí.',
  'journal.obsUndated':
    'El registro publicado no da ninguna fecha de observación.',
  'journal.obsNotScene':
    'Estas son las fechas de la observación, no la fecha de la escena.',
  'journal.attribution':
    'El vínculo procede de la ficha del producto, que nombra esta misión y este instrumento. No indica qué imagen cubre un punto concreto.',
  'journal.sceneInstant':
    'En la escena, el reloj se pone en {instant}, no en el instante de arriba.',
  'journal.predicted':
    'Previsto: calculado a partir de la solución de trayectoria «{solution}» leída el {date}. No observado.',
  'journal.derived':
    'Calculado a partir de la solución de trayectoria «{solution}» leída el {date}.',
  'journal.entryNote':
    'Es el instante en que la trayectoria disponible cruza el nivel de 1 bar. Continúa por debajo, y eso no es una medición.',
  'journal.launchSource':
    'Fecha de lanzamiento del catálogo de sondas de Galaxy.',
  'journal.list': 'Todas las entradas',
  'journal.excluded': '{craft}, {kind} ({body}): sin fecha, {reason}.',
  'journal.reason.boundAtEntry':
    'la sonda ya está ligada al entrar en la esfera de influencia',
  'journal.reason.companion':
    'la sonda acompaña a este cuerpo sin estar ligada por su gravedad',
  'journal.reason.coverage': 'la trayectoria publicada se detiene antes',
  'journal.reason.passing': 'solo queda ligada allí unos días',
  'journal.reason.forecast':
    'la trayectoria disponible se escribió antes del aterrizaje',
  'journal.reason.unresolved': 'la trayectoria disponible no lo resuelve',
  'journal.instruments': 'Instrumentos e investigaciones',
  'journal.noObservations':
    'Galaxy no tiene ningún producto de observación vinculado a uno de estos instrumentos.',
  'journal.position': '{index} de {count}',
  'journal.timeline': 'Línea de tiempo de las entradas',
  'journal.prev': 'Entrada anterior',
  'journal.next': 'Entrada siguiente',
  'journal.summary.craft':
    '{count} entradas, de la más antigua a la más reciente.',
  'journal.summary.body':
    '{count} entradas sobre este mundo, de la más antigua a la más reciente.',
  'journal.noEvents':
    'Los registros de Galaxy no contienen ningún evento documentado de esta sonda.',
  'journal.noTrajectory':
    'Galaxy no tiene una trayectoria utilizable de esta sonda: es una lectura documental.',
  'journal.sources':
    'Los eventos proceden de los registros derivados de Galaxy (sobrevuelos, inserciones en órbita, contactos, perihelios, perijovios); las observaciones, de sus fichas de productos y perfiles atmosféricos.',
  'journal.back': 'Volver al diario',
  // les tsunamis et les grands séismes
  'tsunamis.label': 'Tsunamis y grandes terremotos',
  'tsunamis.lead':
    'Cuando el fondo del mar se mueve de golpe, toda el agua que hay encima se levanta, y una ola sale en todas direcciones. En alta mar va tan rápido como un avión, y nadie la nota. Cerca de la costa, frena y crece.',
  'tsunamis.pick': 'Elegir qué ver',
  'tsunamis.none': 'Nada',
  'tsunamis.group.tsunami': 'Un tsunami, hora a hora',
  'tsunamis.group.quake': 'Un gran terremoto',
  'tsunamis.group.all': 'Todos a la vez',
  'tsunamis.view.lisbon-1755': 'Lisboa, 1755',
  'tsunamis.view.krakatoa-1883': 'Krakatoa, 1883',
  'tsunamis.view.sanriku-1896': 'Sanriku, Japón, 1896',
  'tsunamis.view.aleutians-1946': 'Islas Aleutianas, 1946',
  'tsunamis.view.lituya-1958': 'Bahía de Lituya, Alaska, 1958',
  'tsunamis.view.chile-1960': 'Chile, 1960',
  'tsunamis.view.alaska-1964': 'Alaska, 1964',
  'tsunamis.view.sumatra-2004': 'Océano Índico, 2004',
  'tsunamis.view.japan-2011': 'Japón, 2011',
  'tsunamis.view.tonga-2022': 'Tonga, 2022',
  'tsunamis.view.kamchatka-2025': 'Kamchatka, Rusia, 2025',
  'tsunamis.view.antioch-115': 'Antioquía, año 115',
  'tsunamis.view.shaanxi-1556': 'Shaanxi, China, 1556',
  'tsunamis.view.san-francisco-1906': 'San Francisco, 1906',
  'tsunamis.view.tokyo-1923': 'Tokio, 1923',
  'tsunamis.view.tangshan-1976': 'Tangshan, China, 1976',
  'tsunamis.view.sichuan-2008': 'Sichuan, China, 2008',
  'tsunamis.view.haiti-2010': 'Haití, 2010',
  'tsunamis.view.turkey-2023': 'Turquía y Siria, 2023',
  'tsunamis.view.tsunamis': 'Todos los tsunamis conocidos',
  'tsunamis.view.quakes': 'Los grandes terremotos',
  'tsunamis.story.lisbon-1755':
    'Un terremoto frente a Portugal. La ola alcanzó España, Marruecos, Inglaterra e incluso las Antillas.',
  'tsunamis.story.krakatoa-1883':
    'El volcán explotó y se hundió en el mar. La explosión también lanzó una onda por el aire: muy lejos de allí, movió el mar antes de que llegara la ola.',
  'tsunamis.story.sanriku-1896':
    'La ola anegó la costa noreste de Japón y luego cruzó el Pacífico hasta Hawái.',
  'tsunamis.story.aleutians-1946':
    'La ola salió de Alaska, pero fue en Hawái, horas después, donde más gente murió.',
  'tsunamis.story.lituya-1958':
    'El terremoto hizo caer rocas en una bahía cerrada. El agua subió por la ladera de enfrente y arrancó los árboles. Nunca se ha medido una ola más alta.',
  'tsunamis.story.chile-1960':
    'El terremoto más fuerte jamás medido. La ola tardó 15 horas en llegar a Hawái, y 22 en llegar a Japón.',
  'tsunamis.story.alaska-1964':
    'El segundo terremoto más fuerte jamás medido. El fondo del mar se movió a lo largo de unos 800 km: la ola salió de toda esa longitud.',
  'tsunamis.story.sumatra-2004':
    'El tsunami más mortífero de la historia. El fondo del mar se movió a lo largo de unos 1 200 km, hacia el norte: la ola salió de toda esa longitud.',
  'tsunamis.story.japan-2011':
    'Más de 500 000 personas tuvieron que dejar su casa, y una central nuclear quedó devastada. La ola se midió en todo el Pacífico.',
  'tsunamis.story.tonga-2022':
    'Un volcán explotó bajo el mar. La explosión lanzó por el aire una onda a la velocidad del sonido: lejos de allí, levantó olas pequeñas antes de que llegara el tsunami. Por eso algunas horas medidas se adelantan a la línea.',
  'tsunamis.story.kamchatka-2025':
    'Uno de los terremotos más fuertes jamás medidos, pero con muy pocos muertos. La ola se notó hasta en Chile.',
  'tsunamis.story.old':
    'En aquella época nadie sabía medir un terremoto. La fuerza y el número de muertos vienen de relatos antiguos: son poco seguros.',
  'tsunamis.story.tsunamis':
    '{count} tsunamis, los que la NOAA considera probables o seguros; el más antiguo ocurrió hace más de 3 600 años. Unos dos de cada tres rodean el Pacífico, y más de ocho de cada diez vienen de un terremoto.',
  'tsunamis.story.quakes':
    '{count} terremotos: los de magnitud 8 o más, y los que mataron a 10 000 personas o más. Los más mortíferos no siempre son los más fuertes: depende de las ciudades y de las casas.',
  'tsunamis.fact.magnitude': 'magnitud {size}',
  'tsunamis.fact.highest': 'agua hasta {height}',
  'tsunamis.fact.deaths': '{count} muertos',
  'tsunamis.state':
    '{delay} después de la salida: {done} de los {all} lugares han sido alcanzados.',
  'tsunamis.state.before': 'La ola aún no ha salido.',
  'tsunamis.run': 'Dejar correr la ola, una hora por segundo',
  'tsunamis.stop': 'Parar la ola',
  'tsunamis.hours': 'Horas medidas y altura del agua',
  'tsunamis.height.under': 'menos de {height}',
  'tsunamis.height.over': '{height} o más',
  'tsunamis.cause.quake': 'terremoto',
  'tsunamis.cause.volcano': 'volcán',
  'tsunamis.cause.slide': 'deslizamiento de tierra',
  'tsunamis.cause.other': 'otra, o desconocida',
  'tsunamis.key.deadly': '{count} muertos o más',
  'tsunamis.key.strong': 'magnitud 8 o más, menos muertos',
  'tsunamis.note.front':
    'Galaxy calcula la línea blanca solo con la profundidad del mar: cuanto más profundo, más rápida va la ola. Un punto gris espera la ola. Su hora es la medida si existe; si no, la calculada.',
  'tsunamis.note.fit':
    'Comprobado en {gauges} mareógrafos alcanzados en menos de diez horas: la mitad de las horas calculadas caen a menos de {minutes} minutos de las medidas.',
  'tsunamis.note.bay':
    'La bahía es demasiado pequeña para que Galaxy calcule el camino de la ola: solo se muestran las alturas medidas en las orillas.',
  'tsunamis.note.names':
    'Cada punto reúne las medidas tomadas en unos 25 km a la redonda y muestra la más alta. Los nombres de los lugares son los de la NOAA.',
  'tsunamis.note.all':
    'Cuanto mayor es el punto, más alta subió el agua. Cuanto más atrás en el tiempo, más faltan: nadie los anotó.',
  'tsunamis.note.quakes':
    'Cuanto mayor es el punto, más fuerte es el terremoto.',
  // fin des tsunamis
  // la foudre (lot 68)
  'lightning.label.earth': 'Dónde caen los rayos',
  'lightning.label.jupiter': 'Los rayos de Júpiter',
  'lightning.lead.earth':
    'Cada segundo se encienden unos {count} rayos en la Tierra, de día y de noche. La mayoría sobre tierra, cerca del ecuador, donde el Sol calienta más el suelo.',
  'lightning.lead.jupiter':
    'Júpiter también tiene rayos. La sonda Juno los oyó por radio durante sus {flybys} primeros pasos muy cerca del planeta, del {from} al {to}: {whistlers} silbidos y {sferics} chasquidos. En la Tierra, los rayos son más comunes cerca del ecuador. En Júpiter, cerca de los polos.',
  'lightning.when': 'Qué mapa',
  'lightning.when.year': 'Todo el año',
  'lightning.when.scene': 'El mes de la escena',
  'lightning.run': 'Ver pasar los doce meses',
  'lightning.stop': 'Parar',
  'lightning.season':
    'En el mes mostrado, {month}, el {share} % de los rayos está en la mitad norte de la Tierra. Los rayos siguen al verano.',
  'lightning.where': 'Ir a un lugar',
  'lightning.where.most': 'Donde más caen',
  'lightning.where.city': 'Ciudades',
  'lightning.place':
    '{place}: unos {count} rayos al año en un cuadrado de 10 km de lado.',
  'lightning.place.first':
    'Ningún otro lugar de la Tierra recibe tantos. De noche, el viento de las montañas encuentra el aire cálido y húmedo del lago, y nace la tormenta.',
  'lightning.place.times': 'Es {times} veces menos que «{first}».',
  'lightning.place.month': 'El mes con más rayos: {month}.',
  'lightning.year': 'Rayos en un cuadrado de 10 km de lado, mes a mes: {list}.',
  'lightning.legend.year': 'Rayos en un año, en un cuadrado de 10 km de lado',
  'lightning.legend.month':
    'Rayos en este mes, en un cuadrado de 10 km de lado',
  'lightning.legend.from': '{count} o más',
  'lightning.sferic': 'De aquí venía un chasquido',
  'lightning.whistler': 'De aquí subía un silbido',
  'lightning.note.earth':
    'El mapa es un promedio de {first} a {last}. Viene de antenas en el suelo, que oyen el chasquido de radio de cada rayo. Se les escapan algunos: {heard} por segundo, frente a {seen} para los satélites. Las pequeñas chispas no son rayos registrados: Galaxy las dibuja al azar, donde dice el mapa, al ritmo real de la Tierra.',
  'lightning.note.jupiter':
    'Cada marca es el centro de una zona muy grande: el rayo estaba en algún punto alrededor. Galaxy leyó las marcas en el mapa impreso en el artículo. Donde se superponen, una puede valer por varias. Donde no hay ninguna, quizá Juno no pasó lo bastante cerca.',
  'lightning.safety':
    'Si oye el trueno, el rayo ya puede alcanzarle. Ningún lugar al aire libre es seguro: entre a resguardarse.',
  // fin de la foudre
  // ── les grandes éruptions (lot 69) ──
  'launches.label': 'De dónde salen los cohetes',
  'launches.reading': 'Leyendo la lista de lanzamientos.',
  'launches.failed':
    'No se pudo leer la lista de lanzamientos. Cierre y vuelva a abrir para intentarlo de nuevo.',
  'launches.lead':
    'Desde {year}, {total} cohetes han intentado poner algo en órbita o enviarlo aún más lejos. Salieron de {sites} lugares.',
  'launches.show': 'Mostrarlos en el globo',
  'launches.key.total': 'Todos los lanzamientos desde {year}',
  'launches.key.year': 'Los del año mostrado',
  'launches.pick': 'Ir a una base',
  'launches.pick.none': 'Ninguna',
  'launches.option': '{site} ({country}): {total}',
  'launches.sea': 'En el mar',
  'launches.plate': '{year}: {count} lanzamientos',
  'launches.slider': 'Año',
  'launches.year': 'Lanzamientos en {year}: {count}.',
  'launches.chart':
    'Los lanzamientos año por año. El máximo: {count}, en {year}.',
  'launches.chart.site': '{site}, año por año. El máximo: {count}, en {year}.',
  'launches.play': 'Pasar los años',
  'launches.pause': 'Pausa',
  'launches.fact.count': 'Lanzamientos: {total}, de ellos {failed} fallidos.',
  'launches.fact.first': 'Primer éxito: {day}, con un cohete {rocket}.',
  'launches.fact.none': 'Ninguno ha tenido éxito hasta ahora.',
  'launches.fact.speed':
    'Como la Tierra gira, aquí el suelo avanza hacia el este a {speed}: un impulso para un cohete que salga hacia ese lado.',
  'launches.story.baikonur':
    'El primer satélite, Sputnik, salió de aquí el 4 de octubre de 1957. También la primera persona en el espacio, Yuri Gagarin, el 12 de abril de 1961, desde la misma plataforma.',
  'launches.story.canaveral':
    'Apolo 11 salió de aquí hacia la Luna el 16 de julio de 1969, con tres personas a bordo. El centro espacial Kennedy, justo al lado, se cuenta aquí.',
  'launches.story.plesetsk':
    'Ningún otro lugar ha visto tantos lanzamientos: {total}. En su año más activo hubo {count}, más de uno por semana.',
  'launches.story.vandenberg':
    'Desde aquí, la mayoría de los cohetes van hacia el sur, sobre el océano, para poner satélites en un camino que pasa sobre los polos.',
  'launches.story.kourou':
    'La base de Europa, muy cerca del ecuador. El primer cohete Ariane salió de aquí el 24 de diciembre de 1979, y el telescopio James Webb el 25 de diciembre de 2021.',
  'launches.story.jiuquan':
    'El primer satélite chino salió de aquí el 24 de abril de 1970, y la primera persona que China envió al espacio, Yang Liwei, el 15 de octubre de 2003.',
  'launches.story.sriharikota':
    'Una isla de la costa este de la India. Chandrayaan-1, la primera sonda india a la Luna, salió de aquí el 22 de octubre de 2008.',
  'launches.story.mahia':
    'De aquí sale un solo modelo de cohete, el Electron. La base es de la empresa que lo fabrica, Rocket Lab.',
  'launches.story.starbase':
    'De aquí sale el Starship. El catálogo no cuenta sus tres primeros vuelos, que no pretendían llegar a la órbita.',
  'launches.story.sea-launch':
    'Aquí no hay tierra: los cohetes salían de una plataforma que flotaba en el Pacífico, justo en el ecuador, donde la Tierra gira más deprisa.',
  'launches.story.san-marco':
    'Dos plataformas italianas apoyadas en el mar, frente a Kenia. De ellas salieron nueve satélites entre 1967 y 1988.',
  'launches.story.hammaguir':
    'En el Sáhara, en Argelia. Francia puso desde aquí su primer satélite en órbita el 26 de noviembre de 1965. Fue el tercer país en hacerlo con su propio cohete, después de la Unión Soviética y los Estados Unidos.',
  'launches.story.woomera':
    'Un desierto del sur de Australia. WRESAT, el primer satélite del país, salió de aquí el 29 de noviembre de 1967.',
  'launches.note':
    'Cuenta hasta el {last}, fallos incluidos. No se cuentan los cohetes que no pretendían llegar a la órbita ni los que explotaron antes de dejar el suelo. Un cohete soltado por un avión se cuenta en el lugar de donde despegó el avión. En el mar, el lugar es aproximado.',
  'sea.label': 'El mar que sube y baja',
  'sea.reading': 'Leyendo el mapa del fondo del mar.',
  'sea.failed':
    'No se pudo leer el mapa del fondo del mar. Cierre y vuelva a abrir para intentarlo de nuevo.',
  'sea.lead':
    'Hace {years} años había tanta agua atrapada en el hielo sobre la tierra que el mar estaba {height} más bajo. Mueva el mar y mire cómo cambian las costas. La línea clara es la costa de hoy.',
  'sea.slider': 'Nivel del mar',
  'sea.today': 'El mar de hoy',
  'sea.lower': 'Mar {height} más bajo',
  'sea.higher': 'Mar {height} más alto',
  'sea.now': 'Hoy',
  'sea.ago': 'Hace {years} años',
  'sea.melted': 'Si todo el hielo se derritiera',
  'sea.state.today': 'El mar está en su nivel de hoy.',
  'sea.state.lower': '{level}: la tierra firme gana {land} millones de km².',
  'sea.state.higher':
    '{level}: {land} millones de km² de tierras quedan bajo el agua.',
  'sea.pick': 'Ir a un lugar',
  'sea.pick.none': 'Ninguno',
  'sea.place.channel': 'El canal de la Mancha y el mar del Norte',
  'sea.place.bering': 'De Asia a Alaska',
  'sea.place.sahul': 'Australia y Nueva Guinea',
  'sea.place.sunda': 'Indonesia',
  'sea.place.provence': 'La cueva Cosquer, cerca de Marsella',
  'sea.place.florida': 'Florida',
  'sea.place.lowlands': 'Los Países Bajos y Dinamarca',
  'sea.place.bengal': 'Bangladés',
  'sea.place.antarctica': 'La Antártida',
  'sea.story.channel':
    'El canal de la Mancha estaba seco, y también gran parte del mar del Norte. Más tarde, cuando el hielo empezó a derretirse, hubo gente que cazó y vivió en aldeas donde hoy pescan los barcos.',
  'sea.story.bering':
    'Una llanura de hierba unía Asia con Alaska. Medía 1 600 km de norte a sur: se podía cruzar a pie sin ver nunca el mar.',
  'sea.story.sahul':
    'Australia y Nueva Guinea eran una sola tierra, llamada Sahul. Ya vivía gente allí: parte de su país está hoy bajo el mar.',
  'sea.story.sunda':
    'Borneo, Java y Sumatra no eran islas: eran el extremo de Asia. El mar poco profundo que las separa era tierra.',
  'sea.story.provence':
    'La entrada de esta cueva pintada está hoy a {entrance} bajo el mar. Cuando se dibujaron sus animales, entre ellos focas y alcas gigantes, la orilla estaba a entre 6 y 10 km.',
  'sea.story.florida':
    'Con todo el hielo derretido, Florida ha desaparecido y el mar sube muy adentro por el valle del Misisipi.',
  'sea.story.lowlands':
    'Con todo el hielo derretido, los Países Bajos y casi toda Dinamarca quedan bajo el agua, y también el norte de Alemania.',
  'sea.story.bengal':
    'Con todo el hielo derretido, el mar cubre casi todo Bangladés, un país construido por el barro de grandes ríos.',
  'sea.story.antarctica':
    'Sin su hielo, la Antártida sería una tierra más pequeña, rodeada de islas. En realidad, el suelo, libre de ese peso, subiría despacio.',
  'sea.history': '800 000 años de mar',
  'sea.history.text':
    'El mar baja cuando crecen los grandes hielos y vuelve a subir cuando se derriten. Ha pasado muchas veces en {years} años. En su punto más bajo estaba {height} por debajo del de hoy.',
  'sea.time': 'Retroceder en el tiempo',
  'sea.play': 'Avanzar el tiempo',
  'sea.pause': 'Pausa',
  'sea.note':
    'Es un mapa sencillo: conserva el fondo del mar y las costas de hoy. En realidad, el peso del hielo hundió el suelo, que todavía sube. Una casilla mide 9 km: puede faltar un estrecho angosto. La curva es fiable con un margen de unos {spread}. Los grandes hielos solo se dibujan para la última edad de hielo y solo en el norte; los de Groenlandia y la Antártida solo se van en el último paso. Desde 1880 el mar ha subido entre {since} y {until} cm.',
  'eruptions.label': 'Las grandes erupciones',
  'eruptions.lead':
    'Un volcán puede lanzar su ceniza más alto que los aviones. Elija una erupción: irá al volcán, ese día, y la ceniza sube hasta su altura real.',
  'eruptions.pick': 'Elegir qué mirar',
  'eruptions.none': 'Nada',
  'eruptions.view.all': 'Todos los volcanes a la vez',
  'eruptions.view.santorini': 'Santorini',
  'eruptions.view.vesuvius-79': 'Vesubio, 79',
  'eruptions.view.tambora-1815': 'Tambora, 1815',
  'eruptions.view.krakatoa-1883': 'Krakatoa, 1883',
  'eruptions.view.pelee-1902': 'Monte Pelée, 1902',
  'eruptions.view.katmai-1912': 'Novarupta, 1912',
  'eruptions.view.st-helens-1980': 'Monte Santa Helena, 1980',
  'eruptions.view.ruiz-1985': 'Nevado del Ruiz, 1985',
  'eruptions.view.pinatubo-1991': 'Pinatubo, 1991',
  'eruptions.view.eyjafjallajokull-2010': 'Eyjafjallajökull, 2010',
  'eruptions.view.tonga-2022': 'Hunga Tonga, 2022',
  'eruptions.story.all':
    'Los {volcanoes} volcanes de la lista de erupciones notables de la NOAA. {near} de ellos están a menos de {km} km de un borde donde dos placas de la corteza terrestre se acercan. Alrededor del Pacífico dibujan el Cinturón de Fuego.',
  'eruptions.story.santorini':
    'En la Edad del Bronce, esta isla griega estalló. El centro del volcán se hundió y el mar llenó el hueco: es la bahía redonda que se ve hoy.',
  'eruptions.story.vesuvius-79':
    'Sobre Pompeya cayeron unos 3 m de ceniza y piedras ligeras. Después, nubes ardientes bajaron por las laderas. Las ciudades romanas de Pompeya y Herculano quedaron enterradas durante siglos.',
  'eruptions.story.tambora-1815':
    'La mayor erupción de la historia escrita. Su velo tapó parte del Sol en todo el mundo. En el verano de 1816 nevó en Nueva Inglaterra y las lluvias frías arruinaron las cosechas de Europa. El hambre mató a más gente que el volcán.',
  'eruptions.story.krakatoa-1883':
    'La isla se destruyó a sí misma. Lo que más mató fueron las olas que levantó: puede seguirlas en «Tsunamis y grandes terremotos».',
  'eruptions.story.pelee-1902':
    'Una nube ardiente de gas y ceniza bajó a toda velocidad por la ladera y destruyó la ciudad de Saint-Pierre, en Martinica. Ningún volcán mató a más gente en el siglo 20.',
  'eruptions.story.katmai-1912':
    'La mayor erupción del siglo 20 duró casi tres días, en un rincón casi vacío de Alaska.',
  'eruptions.story.st-helens-1980':
    'Un terremoto hizo deslizarse todo un lado de la montaña: el mayor deslizamiento de tierra jamás registrado. El volcán, abierto de golpe, estalló hacia un lado. Mire su cráter: le falta un borde.',
  'eruptions.story.ruiz-1985':
    'Una erupción modesta, en una montaña cubierta de nieve y hielo. El hielo se derritió y ríos de lodo bajaron por los valles hasta la ciudad de Armero.',
  'eruptions.story.pinatubo-1991':
    'Los científicos la vieron venir y la gente se fue a tiempo: al menos 5.000 vidas salvadas. Su velo enfrió la Tierra alrededor de medio grado hasta 1993.',
  'eruptions.story.eyjafjallajokull-2010':
    'Una nube pequeña al lado de las demás, pero el viento la llevó hacia Europa. Gran parte del cielo del norte de Europa se cerró a los aviones.',
  'eruptions.story.tonga-2022':
    'La nube volcánica más alta jamás medida por satélites. El volcán está bajo el mar: el agua convertida en vapor de golpe ayudó a empujar la nube hasta la tercera capa del aire.',
  'eruptions.when.santorini': 'Hace unos 3.600 años',
  'eruptions.when.vesuvius': 'El año 79',
  'eruptions.fact.vei': 'fuerza {vei} de 8',
  'eruptions.fact.deaths': '{count} muertos',
  'eruptions.fact.deathsAbout': 'unos {count} muertos',
  'eruptions.side': 'Ver la ceniza de lado (modo Exploración)',
  'eruptions.everest': 'Everest',
  'eruptions.plume.over': 'al menos {height}',
  'eruptions.key.deadly': 'una erupción mató a {count} personas o más',
  'eruptions.key.other': 'los demás',
  'eruptions.key.edge': 'dos placas se acercan',
  'eruptions.heights': 'Hasta dónde subió la ceniza',
  'eruptions.note.all':
    'Cuanto más grande es el punto, más fuerte fue la mayor erupción del volcán. La lista guarda las erupciones que dejaron huella: muertos, daños, un tsunami o una gran fuerza. También cuenta los muertos de un terremoto o una ola que vinieron con ella.',
  'eruptions.note.plume':
    'Solo se ha medido la altura de la nube; su forma y su anchura son un dibujo. El suelo es el de hoy. Para las erupciones antiguas, los científicos deducen la altura a partir de las piedras caídas.',
  'eruptions.note.none':
    'Ninguna página que hayamos podido leer da la altura de esta nube: no se dibuja. El suelo es el de hoy.',
  // ── les jets des mondes glacés (lot 66) ──
  'icejets.label.enceladus': 'Géiseres',
  'icejets.label.triton': 'Géiseres vistos en 1989',
  'icejets.label.europa': '¿Géiseres? No se sabe',
  'icejets.lead.enceladus':
    '{count} géiseres de hielo y vapor, situados uno por uno gracias a las fotos de la sonda Cassini. Casi todos salen de cuatro largas grietas, las rayas de tigre. Probablemente vienen del mar oculto bajo el hielo.',
  'icejets.lead.triton':
    'En 1989, la sonda Voyager 2 vio dos penachos oscuros en Tritón. Uno subía recto hasta unos {height} y luego el viento se lo llevaba. La sonda vio también unas 120 estelas oscuras en el suelo, quizá dejadas por otros penachos.',
  'icejets.lead.europa':
    '¿Tiene Europa géiseres? No se sabe. El telescopio Hubble creyó verlos varias veces, al límite de lo que puede medir. Aquí están dos de esos lugares.',
  'icejets.legend.enceladus':
    'Un rayo de luz por géiser; su fuente está en algún punto del círculo. Círculo de puntos: un géiser visto poco tiempo. Los rayos miden {height} de alto y son rectos: es una elección de dibujo. La nube real sube mucho más, y muchos chorros están inclinados.',
  'icejets.legend.triton':
    'Una línea oscura sube a la altura real, y la estela se va hacia el oeste. Es pequeño: acérquese para verlo.',
  'icejets.legend.europa':
    'Un signo de interrogación muestra cada lugar sospechoso. Galaxy no dibuja allí ningún chorro.',
  'icejets.orbit':
    'En la fecha mostrada, Encélado está a {now} de Saturno. Esa distancia va de {near} a {far}.',
  'icejets.orbit.now':
    'Está en su punto más lejano: las grietas lanzan unas cuatro veces más hielo que en el resto de su órbita.',
  'icejets.orbit.wait':
    'Estará en su punto más lejano dentro de {hours} h: las grietas lanzan entonces unas cuatro veces más hielo que en el resto de su órbita.',
  'icejets.peak': 'Ir al momento más fuerte',
  'icejets.pick': 'Elegir un lugar',
  'icejets.none': 'Ninguno',
  'icejets.place.damascus': 'Raya Damascus',
  'icejets.place.baghdad': 'Raya Baghdad',
  'icejets.place.cairo': 'Raya Cairo',
  'icejets.place.alexandria': 'Raya Alexandria',
  'icejets.place.mahilani': 'Mahilani',
  'icejets.place.hili': 'Hili',
  'icejets.place.hubble-2012': 'Sospechoso en 2012',
  'icejets.place.hubble-2014': 'Sospechoso en 2014 y 2016',
  'icejets.story.stripe': '{count} de los {all} géiseres están en esta raya.',
  'icejets.story.mahilani':
    'Un penacho confirmado por la Voyager 2. Su estela se extendía más de {trail} hacia el oeste.',
  'icejets.story.hili':
    'El otro penacho confirmado por la Voyager 2. También tenía una estela hacia el oeste.',
  'icejets.story.hubble-2012':
    'En 2012, el Hubble vio un débil resplandor sobre el sur de Europa, entre 55 y 75° sur. Sus descubridores estaban seguros al 99,9 % de que era vapor de agua. En 2026 rehicieron su cálculo con catorce años de observaciones: menos del 90 %. Para ellos, ya no es una prueba.',
  'icejets.story.hubble-2014':
    'En marzo de 2014, y luego en febrero de 2016, el Hubble vio una mancha oscura en el mismo lugar, en el borde de Europa cuando pasaba delante de Júpiter. Si era un chorro, medía unos {low}, y luego {high} de alto. De noche, el suelo allí está además algo más cálido que en otras partes.',
  'icejets.margin.enceladus':
    'Galaxy leyó estos lugares en el mapa de la NASA y luego ajustó ese mapa a su propia imagen de Encélado, con un margen de unos {width}.',
  'icejets.margin.triton':
    'Ninguna sonda ha vuelto desde entonces: no se sabe si estos penachos siguen saliendo.',
  'icejets.margin.europa':
    'En 1997, la sonda Galileo quizá atravesó un chorro: sus instrumentos notaron un breve sobresalto del campo magnético. El telescopio Webb, en cambio, no vio nada. La sonda Europa Clipper buscará de cerca a partir de 2030.',
  // ── fin des jets ──
  'devils.label': 'Los remolinos de polvo',
  'devils.lead':
    'Como en la Tierra, el aire calentado por el suelo sube girando, y el polvo lo hace visible. En Marte, un remolino así puede subir hasta 20 km.',
  'devils.pick': 'Mostrar un remolino',
  'devils.none': 'Ninguno',
  'devils.group.close': 'Vistos de cerca',
  'devils.group.wind': 'Empujados por el viento, el más rápido primero',
  'devils.group.map': 'En todo el planeta',
  'devils.view.giant': 'El gigante de Amazonis',
  'devils.view.serpent': 'La serpiente',
  'devils.view.ridge': 'El de la cresta',
  'devils.view.pair': 'El que se traga a otro',
  'devils.view.sound': 'El que se ha oído',
  'devils.view.wind': '{day}, {speed}',
  'devils.view.all': 'Todos, por estación',
  'devils.view.spring': 'Primavera en el norte, otoño en el sur',
  'devils.view.summer': 'Verano en el norte, invierno en el sur',
  'devils.view.autumn': 'Otoño en el norte, primavera en el sur',
  'devils.view.winter': 'Invierno en el norte, verano en el sur',
  'devils.over': 'más de {height}',
  'devils.hour': '{speed}: su camino en una hora',
  'devils.enlarged': 'dibujado ampliado',
  'devils.note.enlarged':
    'El mapa del suelo es aquí demasiado borroso para bajar cerca: este remolino está dibujado ampliado. Su forma y su giro también están dibujados.',
  'devils.everest': 'Everest',
  'devils.eiffel': 'Torre Eiffel',
  'devils.amazonis': 'Amazonis: {share} de ellos',
  'devils.time': '{hours}:{minutes}',
  'devils.fact.hour': '{time} según el Sol del lugar',
  'devils.fact.tall': 'altura: {height}',
  'devils.fact.wide': 'anchura: {width}',
  'devils.fact.wind': '{speed} {way}',
  'devils.way.n': 'hacia el norte',
  'devils.way.ne': 'hacia el noreste',
  'devils.way.e': 'hacia el este',
  'devils.way.se': 'hacia el sureste',
  'devils.way.s': 'hacia el sur',
  'devils.way.sw': 'hacia el suroeste',
  'devils.way.w': 'hacia el oeste',
  'devils.way.nw': 'hacia el noroeste',
  'devils.side': 'Verlo de lado, a su altura real',
  'devils.story.giant':
    'Una columna de polvo tan alta como más de dos Everest, fotografiada desde la órbita por la cámara HiRISE, en la llanura de Amazonis.',
  'devils.story.serpent':
    'Una brisa del oeste lo curva a media altura, y su sombra ondula en el suelo como una serpiente. La longitud de esa sombra da su altura.',
  'devils.story.ridge':
    'El robot Perseverance lo filmó de lejos. En la imagen solo cabe la parte de abajo: su sombra dio el resto de su altura.',
  'devils.story.pair':
    'El robot Perseverance filmó este gran remolino mientras se tragaba a uno pequeño, de 5 m de ancho.',
  'devils.story.sound':
    'Pasó justo sobre el robot Perseverance mientras su micrófono estaba encendido. Es el primer remolino oído en Marte: el viento y luego granos de polvo que golpean al robot.',
  'devils.story.fastest':
    'El más rápido del estudio: {speed}. Pero el aire de Marte es tan tenue que este viento no lo empujaría más que uno de {felt} en la Tierra.',
  'devils.story.wind':
    'El viento empujaba a este a {speed}. Unas sondas lo vieron moverse entre dos imágenes tomadas con segundos de diferencia: así se midió el viento.',
  'devils.story.all':
    '{seen} remolinos vistos desde la órbita entre {from} y {to}. El {share} está en la llanura de Amazonis, donde los puntos se amontonan: en el mapa publicado se distinguen {read}.',
  'devils.story.spring':
    'Es primavera en el norte: la llanura de Amazonis se llena de remolinos.',
  'devils.story.summer':
    'Es verano en el norte, y la mayoría de los remolinos están en ese lado.',
  'devils.story.autumn':
    'Es otoño en el norte y primavera en el sur: los remolinos han cambiado de lado.',
  'devils.story.winter':
    'Es verano en el sur: los remolinos dibujan un cinturón alrededor del planeta, sobre todo entre 50 y 60 grados sur.',
  'devils.note.column':
    'La altura es la real; la forma y el giro están dibujados.',
  'devils.note.thin':
    'La altura es la real; la forma y el giro están dibujados, y la columna se ha ensanchado para que se vea.',
  'devils.note.away': 'Está puesto en el lugar del robot, que estaba a {away}.',
  'devils.note.hour':
    'La fuente no da la hora: la escena muestra el comienzo de la tarde allí.',
  'devils.note.wind':
    'La flecha es el camino que haría en una hora a esa velocidad. Un remolino no siempre dura tanto.',
  'devils.note.map':
    'Cada punto se leyó en el mapa del estudio. Las sondas no miran todos los lugares por igual: un vacío no prueba que no los haya.',
  'devils.hours':
    'Viven de día: se ven de {first} a {last}, sobre todo entre {from} y {to}, cuando el Sol está alto.',
  'redspot.label': 'La Gran Mancha Roja se encoge',
  'redspot.lead':
    'La Gran Mancha Roja es una tormenta gigante. Antes cabían en ella tres Tierras, una al lado de otra. Hoy apenas cabe una.',
  'redspot.show': 'Mostrar su tamaño en Júpiter',
  'redspot.late1800s': 'Antes de 1900',
  'redspot.now': '{year}: {width} de ancho, es decir, {count} veces la Tierra.',
  'redspot.note':
    'Los cuatro primeros anchos los publicó la NASA. Galaxy midió los tres últimos en los mapas de Hubble que muestra, con un margen de unos 500 km (300 millas). El planeta se gira para que la Mancha esté al sol. Para un año sin mapa, el ancho de entonces se dibuja sobre el mapa más reciente. Nadie sabe si la tormenta dejará de encogerse o desaparecerá.',
  'belt.label': 'El cinturón de asteroides y sus huecos',
  'belt.lead':
    'Entre Marte y Júpiter, más de un millón de asteroides giran alrededor del Sol. Desde lejos, Júpiter ha abierto vacíos en él.',
  'belt.show': 'Mostrar los asteroides',
  'belt.scenes': 'Qué mirar',
  'belt.scene.cloud': 'El cinturón tal como es',
  'belt.scene.gaps': 'Los mismos asteroides, ordenados',
  'belt.scene.side': 'Visto de lado',
  'belt.scene.hildas': 'El triángulo de los Hilda',
  'belt.scene.trojans': 'Los dos enjambres de Júpiter',
  'belt.story.cloud':
    '{count} asteroides, cada uno en su lugar real ese día. Vistos así, ningún hueco. Y casi todo es vacío: de un asteroide a su vecino, unos 3 millones de km (2 millones de millas).',
  'belt.story.gaps':
    'Cada asteroide está ahora a su distancia media del Sol, y aparecen los vacíos. En « 3 por 1 », daría exactamente tres vueltas mientras Júpiter da una. Júpiter tiraría de él siempre en los mismos lugares, hasta cambiar su camino.',
  'belt.story.side':
    'El cinturón no es un anillo plano: es grueso, como un neumático. Muchos asteroides suben por encima de los planetas y luego bajan por debajo.',
  'belt.story.hildas':
    'En naranja, {hildas} Hilda: tres vueltas mientras Júpiter da dos. Aquí, el mismo mecanismo los protege: cuando se alejan del Sol, Júpiter siempre está en otra parte. Juntos dibujan un triángulo que gira con Júpiter.',
  'belt.story.trojans':
    'En azul, los troyanos comparten el camino de Júpiter: {ahead} por delante, {behind} por detrás. Lo acompañan alrededor del Sol sin alcanzarlo nunca.',
  'belt.run': 'Dejar pasar doce años',
  'belt.gap': '{laps} por {of}',
  'belt.ahead': 'Delante de Júpiter',
  'belt.behind': 'Detrás de Júpiter',
  'belt.outside': 'Solo se muestra de {from} a {to}',
  'belt.kind.belt': '{count} en el cinturón y alrededor',
  'belt.kind.hilda': '{count} Hilda',
  'belt.kind.trojan': '{count} troyanos',
  'belt.note':
    'Solo se dibujan los {count} más brillantes, mayores de 3 a 6 km (2 a 4 millas) según sean claros u oscuros; se conocen {known} en total. Su lugar viene de órbitas simples, con un error de hasta {drift} grados de {from} a {to}: fuera de esos años no se dibuja nada. Todos los puntos tienen el mismo tamaño; a su tamaño real, no se verían.',
  'forest.label': 'Los bosques que desaparecen, y por qué',
  'forest.lead':
    'Desde {year}, los satélites detectan cada trozo de bosque que desaparece. Este es el mapa, con un color por causa. Perder árboles no siempre es perder el bosque: en unos lugares vuelve a crecer, en otros nunca.',
  'forest.show': 'Mostrar el mapa en el globo',
  'forest.only': 'Causas mostradas',
  'forest.all': 'Todas',
  'forest.group.farms': 'Campos y pastos que se quedan',
  'forest.group.fire': 'Fuego',
  'forest.group.logging': 'Tala de madera',
  'forest.group.shifting': 'Campos pequeños, pronto abandonados',
  'forest.group.built': 'Minas, ciudades y carreteras',
  'forest.group.nature': 'Tormentas, crecidas, insectos',
  'forest.cause.farms': 'campos o pastos',
  'forest.cause.mines': 'minas o energía',
  'forest.cause.shifting': 'campos pequeños, pronto abandonados',
  'forest.cause.logging': 'tala de madera',
  'forest.cause.fire': 'fuego',
  'forest.cause.towns': 'ciudades o carreteras',
  'forest.cause.nature': 'tormentas, crecidas o insectos',
  'forest.now': '{who}, de {first} a {last}: {area} de árboles perdidos',
  'forest.area.metric': '{area} km²',
  'forest.area.imperial': '{area} millas cuadradas',
  'forest.none': '{who}: no se cuenta bosque aquí',
  'forest.few': 'menos del {percent}',
  'forest.touch': 'Toque un país para ver lo que ha perdido, y por qué.',
  'forest.here': 'Causa principal en el lugar que tocó: {cause}.',
  'forest.here.none': 'Ninguna pérdida detectada justo donde tocó.',
  'forest.place.world': 'El mundo',
  'forest.place.amazon': 'Brasil, talado para campos y pastos',
  'forest.place.indonesia': 'Indonesia, convertida en plantaciones',
  'forest.place.congo': 'El Congo, junto a los caminos',
  'forest.place.sweden': 'Suecia, talada y replantada',
  'forest.place.siberia': 'Siberia en llamas',
  'forest.place.gold': 'Perú, por el oro',
  'forest.story.world':
    'Cerca de un tercio de los árboles perdidos no volverá a crecer: sobre todo campos y pastos han ocupado su lugar. El resto puede volver a crecer, a veces después de décadas.',
  'forest.story.amazon':
    'En rosa, el bosque carcomido desde el sur para hacer campos y pastos. Más al norte, su corazón sigue en pie. En 2025, Brasil perdió mucho menos bosque antiguo que el año anterior.',
  'forest.story.indonesia':
    'Campos y plantaciones han reemplazado el bosque, en Sumatra y Borneo. En este mapa, las palmas aceiteras y los árboles de caucho cuentan como cultivos, no como bosque.',
  'forest.story.congo':
    'Estos hilos verdes siguen los caminos y los ríos. Las familias abren un campo pequeño, lo cultivan unos años y luego dejan que el bosque vuelva y van un poco más lejos. Pero hay cada vez más gente que alimentar, y el bosque antiguo también se tala.',
  'forest.story.sweden':
    'Casi todo es azul: se corta la madera para papel y tablas, y luego el bosque se replanta o vuelve a crecer solo. El mapa muestra una pérdida, pero el bosque se queda.',
  'forest.story.siberia':
    'Incendios inmensos, lejos de cualquier ciudad. Estos bosques siempre han ardido y vuelto a crecer, pero el calor y la sequía hacen que los incendios sean más frecuentes y más violentos.',
  'forest.story.gold':
    'En blanco, la cicatriz que dejan los buscadores de oro junto a los ríos, en la región de Madre de Dios: casi un tercio de los árboles perdidos allí.',
  'forest.note':
    'El mapa va de {first} a {last}. Cada punto toma el color de su causa principal, hallada por una computadora entrenada con lugares revisados a simple vista. Los satélites ven cada vez mejor: los años recientes no se comparan del todo con los primeros. Los árboles que vuelven a crecer no se cuentan.',
  'ozone.label': 'El agujero de la capa de ozono',
  'ozone.lead':
    'Muy por encima de nosotros, un gas detiene la mayoría de los rayos dañinos del Sol: el ozono. Reunido al nivel del suelo, formaría una capa de solo {thickness}. Cada primavera desde los años 1980, gran parte desaparece sobre la Antártida.',
  'ozone.show': 'Mostrar el ozono en el globo',
  'ozone.legend': 'Menos de {thickness}, rodeado de blanco: es el agujero.',
  'ozone.views': 'Ver',
  'ozone.view.before': '{year}, antes del agujero',
  'ozone.view.alarm': '{year}, la alerta',
  'ozone.view.record': '{year}, el más grande jamás visto',
  'ozone.view.split': '{year}, el agujero se parte en dos',
  'ozone.view.small': '{year}, un agujero sorprendentemente pequeño',
  'ozone.view.now': '{year}, el último',
  'ozone.view.other': 'Otro año',
  'ozone.story.before':
    'La capa es más delgada sobre el polo que a su alrededor, pero todavía lo cubre todo.',
  'ozone.story.alarm':
    'Tres científicos británicos publican lo que miden desde el suelo, en la Antártida: cada primavera, el ozono se va. Pronto se encuentra la causa: los gases de los refrigeradores y de los aerosoles, que suben hasta allí y lo destruyen.',
  'ozone.story.record':
    'Ese día, el agujero era casi tan grande como África. Ninguno ha sido más grande desde entonces.',
  'ozone.story.split':
    'Vientos y un calor inusuales, muy alto en el aire, estiran el agujero y lo parten en dos: nunca se había visto. De un año a otro, su tamaño cambia mucho, según el tiempo que hace allí arriba.',
  'ozone.story.small':
    'Ese año hizo un calor inusual sobre la Antártida, y el ozono solo se destruye con mucho frío. Un golpe de suerte del tiempo, todavía no una curación: al año siguiente, el agujero volvió a ser grande.',
  'ozone.story.now':
    'El agujero sigue siendo ancho, pero es menos profundo que hace veinte años. En 1987, varios países decidieron dejar de fabricar los gases que lo abren, y todos los países del mundo acabaron firmando. Estos gases tardan décadas en dejar el aire: se espera que el agujero se cierre hacia 2066.',
  'ozone.now': '{date}: {area}',
  'ozone.unknown': 'sin medida',
  'ozone.chart': 'Tamaño del agujero, año por año',
  'ozone.touch': 'Toque el globo para saber cuánto ozono hay sobre un lugar.',
  'ozone.here':
    'Sobre el lugar que tocó: {thickness} de ozono ({dobson} unidades Dobson).',
  'ozone.here.unknown': 'Sin medida sobre el lugar que tocó.',
  'ozone.wmo': 'Organización Meteorológica Mundial',
  'ozone.note':
    'Cada mapa es la media del 7 de septiembre al 13 de octubre, la primavera en el sur, cuando el agujero es más grande. Los satélites que miden el ozono necesitan la luz del Sol: en el mapa de un solo día, el corazón de la noche polar queda vacío. En 1995, ningún satélite medía.',
  'crowd.label': 'La multitud alrededor de la Tierra',
  'crowd.lead':
    'Satélites, trozos de cohetes, desechos: vea todo lo que gira alrededor de la Tierra, mes a mes desde el Sputnik, en 1957.',
  'crowd.show': 'Mostrar los objetos alrededor del globo',
  'crowd.scenes': 'Ver',
  'crowd.slider': 'Mes',
  'crowd.now': '{date}: {count} objetos',
  'crowd.kind.satellite': 'Satélites, activos o muertos: {count}',
  'crowd.kind.part': 'Etapas de cohete y piezas soltadas: {count}',
  'crowd.kind.debris': 'Restos de objetos rotos: {count}',
  'crowd.scene.today': 'Todo lo que hay arriba hoy',
  'crowd.scene.sputnik': '1957, el Sputnik solo',
  'crowd.scene.ring': 'El anillo inmóvil',
  'crowd.scene.fengyun': '2007, un satélite derribado',
  'crowd.scene.collision': '2009, dos satélites chocan',
  'crowd.scene.cosmos': '2021, restos que vuelven a caer',
  'crowd.scene.starlink': 'Los satélites Starlink',
  'crowd.story.today':
    'Más de cuatro objetos de cada cinco se quedan por debajo de 2 000 km (1 200 millas).',
  'crowd.story.sputnik':
    'Dos objetos para empezar: el Sputnik y la etapa del cohete que lo llevó. Pulse reproducir para ver llegar a los demás.',
  'crowd.story.ring':
    'A 35 786 km (22 236 millas) sobre el ecuador, un satélite da la vuelta en un día, como el suelo debajo: visto desde aquí, no se mueve. Las antenas de televisión apuntan a este anillo.',
  'crowd.story.fengyun':
    'En blanco, los trozos de un satélite meteorológico chino, destruido por China en enero de 2007 para probar un arma. Aún en órbita ese mes: {count}.',
  'crowd.story.collision':
    'En blanco, los trozos de dos satélites, uno estadounidense y otro ruso, que chocaron el 10 de febrero de 2009: el primer accidente de este tipo. Aún en órbita ese mes: {count}.',
  'crowd.story.cosmos':
    'En blanco, los trozos de un satélite viejo, destruido por Rusia en noviembre de 2021 para probar un arma. Estaban bajos, donde un poco de aire aún frena: fueron cayendo uno tras otro. Aún en órbita ese mes: {count}.',
  'crowd.story.starlink':
    'En blanco, los satélites de una sola red, Starlink, que transporta internet. En órbita ese mes: {count}. Hoy son más de la mitad de los satélites.',
  'crowd.moon':
    'En el modo Educativo, la Luna se dibuja demasiado cerca: en realidad está nueve veces más lejos que este anillo.',
  'crowd.note':
    'Cada punto es mucho más grande que el objeto que marca. Las alturas y las inclinaciones son reales, pero son las del comienzo de cada vida: desde entonces, unos objetos han subido y otros han bajado. El lugar a lo largo del recorrido no está en el catálogo: se sortea al azar. Todo se mueve {haste} veces más rápido que en la realidad. Aquí solo están los objetos bastante grandes para ser seguidos desde el suelo. La ESA calcula que hay más de 1,2 millones de trozos de más de 1 cm (0,4 pulgadas).',
  'lights.label': 'Las luces de la noche desde 1992',
  'lights.lead':
    'Vistas desde el espacio, las luces de las ciudades dibujan de noche un mapa de los humanos. Los satélites las observan desde 1992. Unos países se encienden, otros se apagan.',
  'lights.show': 'Mostrar las luces en el globo',
  'lights.slider': 'Años',
  'lights.period': '{first}-{last}',
  'lights.compare': 'Mostrar lo que ha cambiado',
  'lights.change': '{before} → {after}',
  'lights.change.lit': 'más iluminado que antes',
  'lights.change.out': 'más oscuro que antes',
  'lights.change.same': 'iluminado, con pocos cambios',
  'lights.world': 'El mundo',
  'lights.now': '{who}, {period}: {change}',
  'lights.start': 'este es el punto de partida.',
  'lights.times': '{count} veces la luz de {before}.',
  'lights.more': '{percent} más de luz que en {before}.',
  'lights.less': '{percent} menos de luz que en {before}.',
  'lights.same': 'casi tanta luz como en {before}.',
  'lights.few': 'muy poca luz al principio para comparar.',
  'lights.touch': 'Toque un país para ver cómo ha cambiado su luz.',
  'lights.places': 'Dónde mirar',
  'lights.place.world': 'El mundo',
  'lights.place.china': 'China se enciende',
  'lights.place.india': 'La India recibe electricidad',
  'lights.place.koreas': 'Las dos Coreas',
  'lights.place.syria': 'Siria en guerra',
  'lights.place.ukraine': 'Ucrania en guerra',
  'lights.place.france': 'Francia apaga',
  'lights.note':
    'Cada mapa es la media de varios años, en cuadrados de 9 km (6 millas) de lado. Dos familias de satélites se relevaron, y unos investigadores las unieron. Los equipos no están de acuerdo en la velocidad a la que el mundo se ilumina: otro encuentra al menos un 49 % más de luz entre 1992 y 2017, donde este registro encuentra cerca del doble de luz. Estos satélites no ven la luz azul de las lámparas LED. Los incendios forestales y las antorchas de gas también brillan. Crimea no se cuenta en ningún país.',
  'ocean.label': 'Vaciar los océanos',
  'ocean.lead':
    '¿Qué hay bajo el mar? Quite el tapón: el agua baja, y aparecen montañas, valles y fosas.',
  'ocean.show': 'Mostrar el fondo del mar',
  'ocean.drain': 'Vaciar los océanos',
  'ocean.fill': 'Volver a llenarlos',
  'ocean.slider': 'Bajar el mar',
  'ocean.level': 'Mar {height} más bajo',
  'ocean.level.today': 'El mar de hoy',
  'ocean.now.full': 'Los océanos están llenos.',
  'ocean.now': '{level}. Fondo seco: {dry}. Agua que queda: {left}.',
  'ocean.trace': 'casi nada',
  'ocean.scale': 'Profundidad del fondo',
  'ocean.places': 'Lo que aparece',
  'ocean.choose': 'Elegir un lugar',
  'ocean.place.world': 'Los bordes de los continentes',
  'ocean.place.atlantic': 'Las montañas del Atlántico',
  'ocean.place.mediterranean': 'El Mediterráneo seco',
  'ocean.place.zealandia': 'Zelandia, el continente hundido',
  'ocean.place.hawaii': 'Hawái, más alto que el Everest',
  'ocean.place.mariana': 'La fosa de las Marianas, la más profunda',
  'ocean.named.atlantic': 'Dorsal mesoatlántica',
  'ocean.touch': 'Toque el mar: ¿qué profundidad tiene ahí?',
  'ocean.land': 'Aquí hay tierra. Toque el mar.',
  'ocean.depth': 'Aquí, el mar tiene unos {depth} de profundidad.',
  'ocean.towers': 'Son {count} torres Eiffel una encima de otra.',
  'ocean.note':
    'El mar baja en todas partes a la vez, como si cada hueco tuviera su tapón. Las pendientes parecen nueve veces más empinadas de lo que son; si no, no se verían. Un cuadrado del mapa mide unos 9 km (6 millas): faltan las islas pequeñas y los valles estrechos.',
  'rain.label': 'Una gota de lluvia hasta el mar',
  'rain.lead':
    'Una gota de lluvia baja, de arroyo en río. Toque una tierra para ver adónde va.',
  'rain.show': 'Mostrar adónde va la lluvia',
  'rain.ocean.closed': 'Sin salida: el agua se evapora',
  'rain.ocean.atlantic': 'Hacia el océano Atlántico',
  'rain.ocean.pacific': 'Hacia el océano Pacífico',
  'rain.ocean.indian': 'Hacia el océano Índico',
  'rain.ocean.arctic': 'Hacia el océano Ártico',
  'rain.place': 'Hacer llover sobre',
  'rain.choose': 'Elegir un lugar',
  'rain.place.alps': 'Los Alpes suizos: cuatro gotas, cuatro mares',
  'rain.place.montana': 'Montana, EE. UU.: tres gotas, tres océanos',
  'rain.place.itasca': 'El lago Itasca, donde nace el Misisipi',
  'rain.place.amazon': 'Perú, donde nace el Amazonas',
  'rain.place.moscow': 'Moscú, lejos de todo océano',
  'rain.by': 'Ríos: {rivers}.',
  'rain.ends': 'Llegada: {sea}, tras unos {length}.',
  'rain.stays': 'Se detiene tras unos {length}, en una hondonada sin salida.',
  'rain.replay': 'Hacer llover otra vez',
  'rain.note':
    'La región más clara es toda la tierra cuya agua acaba en el mismo lugar. El mapa sigue la forma del suelo en cuadrados de unos 9 km (6 millas): los arroyos pequeños, las presas y los canales no están.',
  'people.label': 'La Tierra se llena',
  'people.lead':
    'Cada punto es un millón de personas. Mire cómo aparecen, desde hace 12.000 años hasta hoy.',
  'people.show': 'Mostrar los puntos',
  'people.time': 'Época',
  'people.play': 'Ver pasar los siglos',
  'people.now': '{when}, en toda la Tierra: {people}',
  'people.now.americas': '{when}, en América: {people}',
  'people.ago': 'Hace {years} años',
  'people.year': 'Año {year}',
  'people.nobody': 'casi nadie',
  'people.half': 'Mostrar la mitad de la humanidad',
  'people.half.text':
    'La mitad de los seres humanos vive en un solo círculo, a menos de {km} de su centro.',
  'people.around': 'Toque el globo, o elija: ¿cuántos vivían a menos de {km}?',
  'people.choose': 'Elegir un lugar',
  'people.place.cairo': 'El Cairo, a orillas del Nilo',
  'people.place.dhaka': 'Daca, Bangladés',
  'people.place.mexico': 'Ciudad de México',
  'people.place.paris': 'París, Francia',
  'people.place.tokyo': 'Tokio, Japón',
  'people.place.lagos': 'Lagos, Nigeria',
  'people.note':
    'Nadie contaba a la gente hace tanto tiempo. Antes de los primeros censos, estos números los calcularon investigadores: bastante seguros para una gran región, mucho menos para un solo lugar.',
  'travellers.label': 'Los grandes viajeros',
  'travellers.lead':
    'Diez animales llevaron una pequeña baliza que decía dónde estaban, día tras día. Siga sus viajes por el globo.',
  'travellers.show': 'Mostrar los animales',
  'travellers.pick': 'Seguir',
  'travellers.all': 'Los diez, a lo largo del año',
  'travellers.time': 'Día',
  'travellers.play': 'Iniciar el viaje',
  'travellers.name.gull-atlantic': 'La gaviota del Atlántico',
  'travellers.name.gull-pacific': 'La gaviota del Pacífico',
  'travellers.name.godwit': 'La aguja colipinta',
  'travellers.name.whale': 'La ballena jorobada',
  'travellers.name.turtle': 'La tortuga verde',
  'travellers.name.penguin': 'El joven pingüino emperador',
  'travellers.name.stork': 'La joven cigüeña',
  'travellers.name.osprey': 'El águila pescadora',
  'travellers.name.cuckoo': 'El joven cuco',
  'travellers.name.zebra': 'La cebra',
  'travellers.story.all':
    'No todos viajaron el mismo año: aquí, cada uno se muestra en el mismo día de su propio año. Los hay por todos lados: gire el globo y toque un animal para seguirlo.',
  'travellers.story.gull-atlantic':
    'Esta gaviota de Sabine anida en un islote del Ártico canadiense y pasa el invierno frente a Sudáfrica, a {far}. En el mismo islote, otras van a Perú. Los científicos siguieron incluso a una pareja que se separaba así, dos años seguidos, y volvía a encontrarse en el nido.',
  'travellers.story.gull-pacific':
    'Mismo islote, mismo verano, misma especie, pero otro océano: esta gaviota pasa el invierno frente a Perú y vuelve al nido en junio, después de al menos {path} de ruta.',
  'travellers.story.godwit':
    'De Alaska a Nueva Zelanda, 11.000 kilómetros (6.800 millas) sin posarse: nueve días de vuelo. La aguja no puede descansar sobre el agua. Vive de su grasa, y puede duplicar su peso antes de partir.',
  'travellers.story.whale':
    'Deja las costas cálidas de Australia por la Antártida, donde está el kril: al menos {path}. En el camino, las ballenas de este grupo se detienen a veces hasta 35 días para comer. La caza casi las había hecho desaparecer.',
  'travellers.story.turtle':
    'Puso sus huevos en una isla en medio del océano Índico y luego nadó hasta la costa de Mozambique, a {far}. Las tortugas se orientan en alta mar, pero su mapa es aproximado: algunas pasan de largo la isla que buscan y tienen que encontrarla.',
  'travellers.story.penguin':
    'Acaba de dejar la colonia donde nació, al borde de la Antártida. Pasa todo su primer año en el mar, hasta a {far} de casa, y nada al menos {path}.',
  'travellers.story.stork':
    'Nacida ese año en Alemania, sigue a los adultos hasta África. Rodean el Mediterráneo: las cigüeñas planean sobre el aire caliente que sube, y casi no lo hay sobre el mar.',
  'travellers.story.osprey':
    'Deja su nido cerca de Nueva York, pasa el invierno en Brasil, a {far}, y vuelve en primavera a menos de 10 kilómetros (6 millas) de donde salió. Estas aves regresan al mismo nido año tras año.',
  'travellers.story.cuckoo':
    'Un cuco nunca conoce a sus padres: lo crían otras aves. Antes de su primer viaje, unos científicos llevaron a este 1.800 kilómetros (1.100 millas) más al este. Solo, encontró igualmente el camino a África.',
  'travellers.story.zebra':
    'En Botsuana, esta hembra sigue la lluvia y la hierba, y luego vuelve. De 1968 a 2004, unas vallas cortaron esta ruta. Cuando desaparecieron, las cebras la retomaron.',
  'travellers.note':
    'La línea une una posición al día, a veces menos. Los lugares de las dos gaviotas y de la aguja, leídos en la luz del día, pueden tener un error de unos 200 kilómetros (120 millas).',
  'gravity.label': 'Más pesado aquí, más ligero allá',
  'gravity.lead.moon':
    'La Luna no atrae igual en todas partes: bajo sus mares redondos, unas masas ocultas tiran más fuerte. Ajuste una báscula para la Luna: marca {weight} de media. Esto es lo que marca en otros lugares.',
  'gravity.lead.mars':
    'Marte no atrae igual en todas partes. Ajuste una báscula para Marte: marca {weight} de media. Esto es lo que marca en otros lugares: los volcanes gigantes añaden peso, el gran cañón lo quita.',
  'gravity.show': 'Mostrar dónde se pesa más o menos',
  'gravity.whole.mars': 'Todo Marte',
  'gravity.more': 'La báscula marca {weight}: {gap} más que la media.',
  'gravity.less': 'La báscula marca {weight}: {gap} menos que la media.',
  'gravity.plate': '{place}: {weight}',
  'gravity.place.serenity': 'Mar de la Serenidad',
  'gravity.place.crises': 'Mar de las Crisis',
  'gravity.place.orientale': 'Mar Oriental',
  'gravity.place.olympus': 'Olympus Mons, el volcán gigante',
  'gravity.place.valles': 'Valles Marineris, el gran cañón',
  'gravity.place.isidis': 'La llanura de Isidis',
  'gravity.story.serenity':
    'Una de las cinco grandes masas ocultas de la cara que nos mira. Las cinco están bajo mares redondos, que se ven desde la Tierra con unos prismáticos.',
  'gravity.story.crises':
    'Un suelo llano y, sin embargo, allí se pesa más que en el anillo que lo rodea, mucho más ligero: toda la masa está en el centro.',
  'gravity.story.orientale':
    'Una diana: pesado en el centro, ligero alrededor, pesado otra vez más lejos. Un impacto gigante cavó este agujero, y la roca densa de las profundidades subió hacia la superficie.',
  'gravity.story.olympus':
    'La atracción más fuerte de Marte: la montaña es tan grande que tira de usted. Pero arriba del todo, tan lejos del centro de Marte, se pesa menos de todos modos.',
  'gravity.story.valles':
    'Aquí falta roca: un cañón de 4.000 kilómetros (2.500 millas) de largo. Menos roca bajo los pies, menos peso.',
  'gravity.story.isidis':
    'Aquí no hay montaña, solo una amplia llanura en una antigua cuenca de impacto. La masa está oculta debajo, como bajo los mares de la Luna.',
  'gravity.note.moon':
    'Medido en {first} por dos pequeñas sondas que volaban una detrás de otra. Los valores comparan los lugares a la misma altitud.',
  'gravity.note.mars':
    'Medido de {first} a {last} siguiendo tres naves alrededor de Marte. Los valores comparan los lugares a la misma altitud.',
  'drift.label': 'Una botella en el mar',
  'drift.lead':
    'Toque el mar: 200 botellas salen de allí. Cada una avanza a saltos de diez días, y cada salto es un trayecto que una boya de verdad hizo en esas aguas.',
  'drift.show': 'Mostrar las botellas',
  'drift.pick': 'Lanzarlas desde',
  'drift.pick.none': 'Elija un lugar, o toque el mar',
  'drift.time': 'Tiempo en el mar',
  'drift.play': 'Dejarlas a la deriva',
  'drift.now': 'Botellas en la costa después de {time}: {count} de {all}.',
  'drift.plate': '{time}: {count} de {all} en la costa',
  'drift.country': '{country}: {count}',
  'drift.arrived': '{country}, tras {time}',
  'drift.coast': 'Una costa remota',
  'drift.far':
    'La línea blanca sigue a la primera que termina un gran viaje: {country}, tras {time}.',
  'drift.none': 'En diez años, ninguna llega a una costa lejana.',
  'drift.nowhere': 'Tierra, o aguas que ninguna boya ha cruzado',
  'drift.place.florida': 'Miami, en Florida',
  'drift.place.ducks': 'Los patos perdidos, en el norte del Pacífico',
  'drift.place.paula': 'La botella de 1886, frente a Australia',
  'drift.place.patch': 'La isla de basura del Pacífico',
  'drift.story.florida':
    'Una niña de Florida lanzó una botella entre Miami y las Bahamas. Dos años después, alguien la recogió en una playa de Normandía, en Francia.',
  'drift.story.ducks':
    'En enero de 1992, un carguero perdió aquí 28.800 juguetes de baño: patos, tortugas, castores y ranas. Los primeros aparecieron en Alaska en noviembre.',
  'drift.story.paula':
    'El 12 de junio de 1886, un velero alemán lanzó aquí una botella para estudiar las corrientes. Apareció en la arena de Australia casi 132 años después. La mayoría de las nuestras se van hacia África.',
  'drift.story.patch':
    'Aquí las corrientes giran en un gran círculo y retienen lo que flota: la basura se acumula aquí. Después de diez años, la mayoría de las botellas siguen en el mar.',
  'drift.note':
    'Los saltos vienen de {buoys} boyas seguidas desde {first}. Nuestras botellas nunca se hunden; una de verdad puede llenarse o romperse.',
  'compass.label': 'El polo Norte que se pasea',
  'compass.lead':
    'Una brújula no señala el polo Norte. Sigue el campo magnético de la Tierra, y este nunca se está quieto. Toque el globo para poner allí una brújula.',
  'compass.show': 'Mostrar las brújulas y el camino del polo',
  'compass.pole.north': 'polo Norte',
  'compass.pole.south': 'polo Sur',
  'compass.pole.now':
    '{year}: el polo magnético está a {away} del polo Norte, y avanzó {speed} en un año.',
  'compass.pole.first':
    '{year}: el polo magnético está a {away} del polo Norte.',
  'compass.speed': '{year}: {km} en un año',
  'compass.plate': '{year}: {text}',
  'compass.true': 'justo al norte',
  'compass.east': '{angle}° al este del norte verdadero',
  'compass.west': '{angle}° al oeste del norte verdadero',
  'compass.unknown': 'brújula desconocida antes de {first}',
  'compass.points': 'La brújula apunta {where}.',
  'compass.walk':
    'Camine {walk} siguiendo la aguja: llega a {miss} de su meta.',
  'compass.pick.none': 'Todo el camino del polo',
  'compass.place.greenwich': 'Greenwich, en Londres',
  'compass.place.fairbanks': 'Fairbanks, en Alaska',
  'compass.place.resolute': 'Resolute, al norte de Canadá',
  'compass.story.greenwich':
    'En septiembre de 2019, por primera vez en unos 360 años, la brújula señaló aquí el norte verdadero. Solo estaba de paso: ahora se desliza hacia el este.',
  'compass.story.fairbanks':
    'El número pintado en una pista de aterrizaje es su rumbo según la brújula, en decenas de grados. En 2009, la pista 1 de este aeropuerto pasó a ser la pista 2. La pista no se había movido; la brújula, sí.',
  'compass.story.resolute':
    'El polo magnético pasó junto a esta isla. En 1900, una brújula señalaba aquí casi el sur; hoy vuelve a tener casi razón. Tan cerca del polo, la fuerza que gira la aguja es muy débil.',
  'compass.chart': '{place}: el este arriba, el oeste abajo',
  'compass.cause':
    'Este campo nace muy por debajo de nuestros pies, en hierro líquido que se arremolina alrededor del corazón de la Tierra. En el sur, el polo magnético está en el mar, a {away} del polo Sur.',
  'compass.note':
    'El camino viene de modelos, no de una visita cada año. Las brújulas se calculan a partir de {first}; unas rocas imantadas o una tormenta solar aún pueden desviar una brújula de verdad.',
  'seaice.label': 'El hielo marino desde 1979',
  'seaice.lead':
    'Alrededor de los polos, el propio mar se congela. Los satélites dibujan su hielo cada mes desde {first}.',
  'seaice.show': 'Mostrar el hielo del mes',
  'seaice.pole': 'Polo',
  'seaice.pole.north': 'El Ártico',
  'seaice.pole.south': 'La Antártida',
  'seaice.month': 'Mes',
  'seaice.plate': '{month}: {extent}',
  'seaice.unknown': 'sin medición',
  'seaice.extent.metric.one': '{extent} millón de km²',
  'seaice.extent.imperial.one': '{extent} millón de millas cuadradas',
  'seaice.extent.metric': '{extent} millones de km²',
  'seaice.extent.imperial': '{extent} millones de millas cuadradas',
  'seaice.play.years': 'Cada mes de {month}, año tras año',
  'seaice.play.months': 'Los doce meses de un año',
  'seaice.chart': '{pole} en {month}, una barra por año',
  'seaice.change.less':
    'De {from} a {to}, el hielo de este mes cubre un {share} menos que de {first} a {last}.',
  'seaice.change.more':
    'De {from} a {to}, el hielo de este mes cubre un {share} más que de {first} a {last}.',
  'seaice.change.same':
    'De {from} a {to}, el hielo de este mes cubre lo mismo que de {first} a {last}.',
  'seaice.story.north':
    'Un océano, y tierras alrededor. El hielo claro devuelve más de la mitad de la luz del Sol; el agua oscura, solo un 6 %. Menos hielo significa, pues, más calor guardado.',
  'seaice.story.south':
    'Un continente, y el océano alrededor: casi todo el hielo se derrite cada verano y vuelve cada invierno. Resistió mucho tiempo, hasta un récord en 2014; los veranos en que menos queda han llegado todos desde 2017.',
  'seaice.note':
    'La línea naranja es el borde del hielo en {first}, el mismo mes. Una casilla de 25 km cuenta en cuanto el hielo cubre el 15 % de su agua; el número es la media de los días del mes. El hielo marino ya flota: cuando se derrite, el mar no sube.',
  'warming.label': 'La Tierra se calienta',
  'warming.lead':
    'Cada color dice cuánto más cálido o más frío fue un año que la media de {from} a {to}, en ese lugar. Muestre el mapa y toque el globo para leer cualquier lugar.',
  'warming.show': 'Mostrar el mapa del año',
  'warming.pick.none': 'El globo entero',
  'warming.place.arctic': 'El Ártico, en Svalbard',
  'warming.place.cold-spot': 'La mancha fría del Atlántico',
  'warming.place.el-nino': 'El Pacífico de El Niño',
  'warming.plate': '{year}: {heat}',
  'warming.unknown': 'mediciones insuficientes',
  'warming.year.part': '{year}, hasta {month}',
  'warming.story.arctic':
    'En ningún lugar se calienta la Tierra tan rápido como en el Ártico. Una de las grandes razones: el hielo marino, claro, devolvía la luz del Sol al espacio; el agua oscura que lo reemplaza guarda el calor.',
  'warming.story.cold-spot':
    'Uno de los raros lugares que se han enfriado. Los científicos sospechan de las grandes corrientes que traen aquí el agua cálida: se estarían debilitando. El aire también influye.',
  'warming.story.el-nino':
    'Cada pocos años, los vientos alisios se debilitan y el agua cálida vuelve hacia América: es El Niño. Las barras rojas más altas son sus años.',
  'warming.change.warmer':
    'De {from} a {to} hubo {heat} más que de {first} a {last}.',
  'warming.change.colder':
    'De {from} a {to} hubo {heat} menos que de {first} a {last}.',
  'warming.change.unknown':
    'Nadie medía aquí en {from}: no se puede decir cuánto ha cambiado desde entonces.',
  'warming.note':
    'Un valor cubre unos 200 km y, lejos de las estaciones meteorológicas, se completa con las más cercanas, hasta a 1.200 km. Donde no las hay, el mapa deja la Tierra al desnudo. En el mar, es la temperatura del agua.',
  'moonheat.label': 'El calor y el frío',
  'moonheat.lead':
    'Sin aire que suavice nada, el suelo cerca del ecuador pasa de {high} al mediodía a {low} antes del amanecer. Muestre el mapa y toque la Luna para leer cualquier lugar.',
  'moonheat.show': 'Mostrar la temperatura del suelo',
  'moonheat.pick': 'Ir a un lugar',
  'moonheat.pick.none': 'La Luna entera',
  'moonheat.noon': 'Bajo el Sol',
  'moonheat.plate': '{place}: {heat}',
  'moonheat.place.apollo-11': 'Apolo 11',
  'moonheat.place.pit': 'El pozo de la Tranquilidad',
  'moonheat.place.tycho': 'Tycho',
  'moonheat.place.chang-e-4': 'Chang’e 4, en la cara oculta',
  'moonheat.place.hermite': 'Hermite, cerca del polo norte',
  'moonheat.place.haworth': 'Haworth, cerca del polo sur',
  'moonheat.place.touched': 'El lugar que tocó',
  'moonheat.story.apollo-11':
    'Las dos primeras personas en la Luna se posaron aquí temprano en la mañana lunar, mucho antes del calor del mediodía.',
  'moonheat.story.pit':
    'Un agujero de unos 100 m de profundidad. En el fondo, a la sombra, siempre hay unos {pit}, según la NASA: algún día, un refugio. Es demasiado pequeño para este mapa, que muestra el suelo de alrededor.',
  'moonheat.story.tycho':
    'Un cráter joven, lleno de rocas. La roca guarda el calor del día mejor que el polvo: justo antes del amanecer, este suelo tiene {more} más que la media de su latitud.',
  'moonheat.story.chang-e-4':
    'La cara oculta no es una cara oscura: nunca la vemos desde la Tierra, pero el Sol la calienta igual.',
  'moonheat.story.hermite':
    'En 2009, en el fondo de este cráter, la sonda LRO midió {record}. Según la NASA, es la temperatura más baja medida hasta entonces en todo el Sistema Solar.',
  'moonheat.story.haworth':
    'El fondo de este cráter lleva probablemente más de 3 mil millones de años a la sombra. El hielo que cae allí se queda: es uno de los mejores lugares para buscar agua.',
  'moonheat.now': '{heat} ahora: allí son las {time}.',
  'moonheat.range':
    'En un día lunar: de {low} a {high}. La línea de puntos está a {zero}.',
  'moonheat.axis.midnight': 'medianoche',
  'moonheat.axis.noon': 'mediodía',
  'moonheat.go.noon': 'Ir al mediodía de allí',
  'moonheat.go.dawn': 'Ir al final de la noche de allí',
  'moonheat.note':
    'Un día lunar dura 29 de nuestros días y medio; lo dividimos en 24 horas. Son medias de mediciones de {from} a {to}, con unos pocos grados de margen, menos precisas al salir y al ponerse el Sol. Un hueco de menos de 15 km se confunde con su entorno, y los eclipses no se muestran.',
  'newcraters.label': 'Cráteres nuevos',
  'newcraters.lead':
    '{count} agujeros encontrados al comparar fotos tomadas desde la órbita: en la primera, el suelo está intacto; en la siguiente, ha caído una piedra. Según los temblores que sintió la sonda InSight, cada año se abren en todo el planeta de {least} a {most} agujeros de más de {width} de ancho.',
  'newcraters.legend':
    'Cuanto más grande el punto, más ancho el agujero. En azul: se vio hielo, con seguridad o quizá. Círculo vacío: un cráter que se puede ver de cerca.',
  'newcraters.pick': 'Elegir un cráter',
  'newcraters.none': 'Ninguno',
  'newcraters.group.close': 'Para ver de cerca',
  'newcraters.group.largest': 'Los más anchos',
  'newcraters.group.dated': 'Los mejor fechados',
  'newcraters.group.ice': 'Con hielo',
  'newcraters.name': '{width}, cerca de {near}',
  'newcraters.name.december-2021': 'Cráter del 24 de diciembre de 2021',
  'newcraters.name.march-2012': 'Cráter de marzo de 2012',
  'newcraters.width': 'Mide unos {width} de ancho.',
  'newcraters.cluster':
    'La piedra se rompió en el aire y abrió varios agujeros. Entera, habría abierto uno solo de {width} de ancho.',
  'newcraters.between': 'Foto sin el cráter: {from}. Foto con él: {to}.',
  'newcraters.undated':
    'Sus fechas no son fiables: aquí el catálogo cita fotos de otro lugar.',
  'newcraters.ice.yes': 'Se vio hielo allí.',
  'newcraters.ice.maybe': 'Quizá se vea hielo allí.',
  'newcraters.small':
    'Es demasiado pequeño para el mapa del globo: solo se ve su región.',
  'newcraters.story.december-2021':
    'Una piedra de {small} a {big} cayó aquí el 24 de diciembre de 2021. La sonda InSight, a lo lejos, sintió temblar el suelo. El agujero mide {width} de ancho y {depth} de profundidad. Los restos volaron hasta {far}. Muy de cerca, los puntos claros de alrededor son bloques de hielo.',
  'newcraters.story.march-2012':
    'La cámara que vigila el tiempo en Marte vio aparecer una mancha oscura de unos {stain}, entre el 27 y el 28 de marzo de 2012. En el centro, fotos más cercanas mostraron este agujero, de {width} en su parte más ancha, y un enjambre de pequeños.',
  'newcraters.margin':
    'El catálogo da el centro de la foto, hasta a dos kilómetros del agujero. El lugar de los {count} cráteres que se ven de cerca se leyó en su imagen.',
  'flashes.label': 'Destellos de impacto',
  'flashes.lead':
    'Cuando una piedra del espacio golpea la noche de la Luna, el destello se ve desde la Tierra. La NASA filmó {nasa} de 2005 a 2020, y el observatorio de Atenas otros {athens} de 2019 a 2023. Fuera de las lluvias de meteoros, caen unas {rate} piedras por hora en toda la Luna.',
  'flashes.legend':
    'Punto: un destello; cuanto más duró, más grande es el punto. Azul: cayó durante una lluvia de meteoros con nombre. Círculo: un cráter nuevo, fotografiado. Brillo blanco: el destello de este momento, encendido durante dos minutos.',
  'flashes.pick': 'Elegir un destello o un cráter',
  'flashes.none': 'Ninguno',
  'flashes.jump': 'Ir al momento del destello',
  'flashes.group.craters': 'Cráteres nuevos, en foto',
  'flashes.group.longest': 'Los destellos más largos',
  'flashes.group.others': 'Sin lluvia con nombre',
  'flashes.crater.march-2013': 'Cráter del 17 de marzo de 2013',
  'flashes.crater.september-2013': 'Cráter del 11 de septiembre de 2013',
  'flashes.lasted': 'El destello duró {seconds} s, cerca del cráter {near}.',
  'flashes.during': 'Fue durante una lluvia de meteoros: {shower}.',
  'flashes.during.unsure':
    'Quizá procede de una lluvia de meteoros, {shower}: la NASA no está segura.',
  'flashes.stone':
    'La piedra pesaba entre {least} y {most} y abrió un agujero de {small} a {large} de ancho. El margen es grande porque no se sabe bien qué parte de la energía se convierte en luz.',
  'flashes.by.nasa': 'Filmado por la NASA.',
  'flashes.by.athens': 'Filmado por el observatorio de Atenas.',
  'flashes.by.spain': 'Filmado desde España.',
  'flashes.story.march-2013':
    'El 17 de marzo de 2013, una piedra de unos {mass} golpeó aquí. El destello duró {seconds} s: el más brillante que la NASA había registrado hasta entonces. Una sonda en órbita, LRO, encontró después el cráter, de {width} de ancho. La mancha oscura y los rayos claros son suelo lanzado por el choque.',
  'flashes.story.september-2013':
    'El 11 de septiembre de 2013, unos telescopios vieron aquí, desde España, un destello de {seconds} s. La piedra quizá pesaba {mass}. La sonda LRO encontró el cráter, de {width} de ancho, con sus rayos oscuros.',
  'flashes.story.mcgetchin':
    'Este cráter nació entre abril y mayo de 2024. Las listas de Galaxy no tienen ningún destello para él: la sonda LRO lo encontró comparando fotos. Mide {width} de ancho y {depth} de profundidad.',
  'flashes.margin':
    'Atenas sitúa sus destellos con un margen de {athens}. La lista de la NASA había puesto el del 17 de marzo de 2013 a {missed} del cráter encontrado después.',
  'flashes.shower.GEM': 'las Gemínidas',
  'flashes.shower.TAU': 'las Táuridas',
  'flashes.shower.ORI': 'las Oriónidas',
  'flashes.shower.LYR': 'las Líridas',
  'flashes.shower.LEO': 'las Leónidas',
  'flashes.shower.SDA': 'las Delta Acuáridas del Sur',
  'flashes.shower.QUA': 'las Cuadrántidas',
  'flashes.shower.VIR': 'las Virgínidas',
  'flashes.shower.ETA': 'las Eta Acuáridas',
  'flashes.shower.ELY': 'las Eta Líridas',
  'flashes.shower.PER': 'las Perseidas',
  'flashes.shower.JBO': 'las Boótidas de junio',
  'flashes.shower.AUR': 'las Aurígidas',
  'volcanoes.label': 'Volcanes activos',
  'volcanoes.lead':
    'Galileo, Juno y los grandes telescopios de la Tierra encontraron aquí {count} fuentes de calor volcánico. Juntas desprenden {total} gigavatios: {times} veces toda la electricidad que el mundo demandó en {year}.',
  'volcanoes.legend':
    'Cuanto más grande es el punto, más potente es la fuente: un escalón más cada vez que la potencia se multiplica por diez. Son marcas: Galaxy no dibuja la lava.',
  'volcanoes.pick': 'Elegir un volcán',
  'volcanoes.strongest': 'Los más potentes',
  'volcanoes.named': 'Otros con nombre',
  'volcanoes.unnamed': 'Sin nombre',
  'volcanoes.unnamed.at': 'Sin nombre, {lat}, {lon}',
  'volcanoes.centre': '{name}, centro eruptivo',
  'volcanoes.power': 'Potencia: {power} GW.',
  'volcanoes.loki':
    'Sube y baja entre unos {from} y {to}; este es su promedio.',
  'volcanoes.world':
    'Es {times} veces toda la electricidad que el mundo demandó en {year}.',
  'volcanoes.weakest': 'Tanto como las {count} fuentes más débiles juntas.',
  'volcanoes.heat':
    'Temperatura media: {temperature}, en la superficie de un disco de {width} de ancho. Esa media cuenta tanto la corteza enfriada como la lava. De noche, el suelo de Ío baja hasta unos {night}.',
  'volcanoes.cold': 'Su temperatura no está publicada.',
  'volcanoes.seen.juno':
    'Descubierta por la sonda Juno; la potencia es la más alta que registró.',
  'volcanoes.seen.telescope':
    'Descubierta por los grandes telescopios Keck y Gemini, desde la Tierra.',
  'volcanoes.margin':
    'Estas mediciones están separadas por años, hasta 2023: un volcán puede haberse apagado o reavivado desde entonces.',
  'quakes.label': 'Sismos',
  'quakes.show': 'Mostrarlos en el globo',
  'quakes.pick': 'Elegir una sacudida',
  'quakes.none': 'Ninguna',
  'quakes.jump': 'Ir a ese día',
  'quakes.reading': 'Leyendo el registro…',
  'quakes.failed':
    'No se pudo leer el registro. Cierre y vuelva a abrir este bloque para reintentarlo.',
  'quakes.hours': '{hours} h {minutes} min',
  'quakes.minutes': '{minutes} minutos',
  'quakes.lasted': 'Los instrumentos la sintieron durante {time}.',
  'quakes.missed':
    'El módulo la había situado a {distance} de ahí: es el círculo vacío.',
  'quakes.doubtful': 'La fuente duda con otro lugar, lejos de este.',
  'quakes.name.nest': 'Foco {id}, a {depth} de profundidad',
  'quakes.name.sized': '{day}, magnitud {magnitude}',
  'quakes.nest':
    'Está a {depth} bajo el suelo, con un margen de {error}. Se anotaron {count} sacudidas en este mismo lugar.',
  'quakes.nest.assumed':
    'Su profundidad no se pudo medir: la fuente la supone de {depth}, con un margen de {error}. Se anotaron {count} sacudidas en este mismo lugar.',
  'quakes.nest.place': 'Su lugar se conoce con un margen de {error}.',
  'quakes.story.shallow': 'La Luna tembló aquí el {day}.',
  'quakes.story.crash':
    'Este aparato se dejó caer a propósito sobre la Luna el {day}, para hacerla temblar.',
  'quakes.story.quake': 'Marte tembló aquí el {day}.',
  'quakes.story.impact':
    'Una piedra cayó del cielo aquí el {day}, y una sonda fotografió el cráter.',
  'quakes.size.moon':
    'Magnitud {magnitude} en la fuente, alrededor de uno más en la escala de Richter.',
  'quakes.size.mars': 'Magnitud {magnitude}.',
  'quakes.family.quake': 'Sismos',
  'quakes.family.impact': 'Piedras caídas, cráter fotografiado',
  'quakes.family.shallow': 'Poco profundos',
  'quakes.family.crash': 'Aparatos lanzados a propósito',
  'quakes.family.nest': 'En profundidad, los más activos primero',
  'quakes.moon.lead':
    'De {from} a {to}, los instrumentos colocados por las tripulaciones del Apolo anotaron {all} sacudidas. {deep} venían de las profundidades, {impacts} de piedras caídas del cielo y {shallow} de sismos poco profundos. Las otras {others} son de naturaleza incierta o distinta.',
  'quakes.moon.place':
    'Estas tienen un lugar conocido: {shallow} sismos poco profundos, {nests} focos profundos que tiemblan una y otra vez, y {crashes} aparatos lanzados a propósito.',
  'quakes.moon.legend':
    'Naranja: sismos poco profundos, dibujados en el suelo. Violeta: en profundidad, dibujado a su profundidad real, al final de un trazo que parte del suelo. Cruz blanca: aparato lanzado a propósito. Triángulo verde: los instrumentos. Solo se dibuja la cara que mira hacia usted.',
  'quakes.moon.margin':
    'Estos lugares son aproximados. La fuente advierte que los sismos poco profundos no se conocen con una precisión de un grado, es decir {degree} en el suelo. Su profundidad tampoco se pudo medir: la supone de {depth}.',
  'quakes.mars.lead':
    'De {from} a {to}, el módulo InSight anotó {all} sacudidas: {quakes} sismos y {crackles} crujidos muy breves. Con un solo instrumento, rara vez se sabe de dónde vienen: {placed} tienen un lugar.',
  'quakes.mars.place':
    '{near} de los {of} sismos que tienen un lugar vienen de la misma región, a menos de {distance} de {region}, una tierra de fallas.',
  'quakes.mars.legend':
    'Naranja: los sismos. Azul: las piedras caídas cuyo cráter se fotografió; el círculo vacío es donde las había situado el módulo. Triángulo verde: el módulo. Solo se dibuja la cara que mira hacia usted.',
  'quakes.mars.margin':
    'El lugar de los sismos es aproximado. Dos veces, una sonda fotografió el cráter de una caída lejana: el módulo la había situado a {least} y a {most} de ahí.',
  'stones.title': 'De dónde venían estas piedras',
  'stones.close': 'Cerrar los caminos de las piedras',
  'stones.pick': 'Elegir una piedra',
  'stones.all': 'Todas juntas',
  'stones.lead':
    'Cámaras, radares y una vez un telescopio midieron la caída de estas piedras, lo bastante bien para calcular el camino que seguían alrededor del Sol.',
  'stones.open': 'Ver sus caminos',
  'stones.about.all':
    'Los caminos de {count} piedras antes de chocar con la Tierra. {reach} de ellas llegaban hasta el cinturón de asteroides, entre Marte y Júpiter; las demás se quedaban más cerca del Sol.',
  'stones.about.one':
    '{name}, {country}, {date}. Su camino iba de {near} a {far} UA del Sol (1 UA: la distancia de la Tierra al Sol). Una vuelta duraba {years} años.',
  'stones.margin':
    'El punto más lejano se conoce con un margen de {margin} UA: es el trazo grueso.',
  'stones.inner': 'No llegaba al cinturón de asteroides.',
  'stones.day': 'Ir al día de su caída',
  'stones.note':
    'La línea es el camino calculado tal como era antes de que la Tierra atrajera la piedra; en puntos, la parte situada bajo el plano de la órbita de la Tierra. La piedra en sí no se dibuja. Una lista de 2025 cuenta {known} caídas medidas así; estas se calcularon todas con el mismo método.',
  'stones.more': 'Cómo lo sabemos',
  'stones.belt': 'cinturón de asteroides',
  'stones.belt.source': 'cinturón de asteroides: JPL',
  'stones.far': 'lo más lejos: {au} UA',
  'stones.meet': 'la Tierra, {date}',
  'journal.back.dismiss': 'Olvidar el regreso',
  'ancient.label': 'La Tierra de antaño',
  'ancient.reading': 'Cargando los mapas…',
  'ancient.failed':
    'Los mapas no han llegado. Cierra y vuelve a abrir esta parte para intentarlo de nuevo.',
  'ancient.lead':
    'Los continentes se mueven, unos centímetros al año. A lo largo de millones de años se encuentran, se unen y se separan. Mueve el control para retroceder en el tiempo.',
  'ancient.show': 'Mostrar esta época en el globo',
  'ancient.slider': 'Cuánto tiempo atrás',
  'ancient.today': 'hoy',
  'ancient.age': 'hace {age} millones de años',
  'ancient.state':
    '{age}: {period}. El {land} % del globo está fuera del agua ({now} % hoy).',
  'ancient.state.now':
    '{age}: {period}. El {land} % del globo está fuera del agua.',
  'ancient.between': 'entre {a} y {b}',
  'ancient.play': 'Dejar correr el tiempo hasta hoy',
  'ancient.pause': 'Pausa',
  'ancient.city.pick': 'Seguir una ciudad de hoy',
  'ancient.city.none': 'Ninguna ciudad',
  'ancient.city': '{city}, {age}: {then}, {ground}. Hoy: {today}.',
  'ancient.city.now': '{city} hoy: {today}.',
  'ancient.city.unborn':
    '{city}: este suelo aún no existía. Se formó hace unos {born} millones de años.',
  'ancient.city.unknown': '{city}: no se sabe dónde estaba este suelo.',
  'ancient.north': '{deg}° norte',
  'ancient.south': '{deg}° sur',
  'ancient.equator': 'en el ecuador',
  'ancient.ground.land': 'en tierra firme',
  'ancient.ground.mountain': 'en la montaña',
  'ancient.ground.sea': 'bajo el mar',
  'ancient.ground.deep': 'bajo un océano profundo',
  'ancient.moments': 'Momentos para ver',
  'ancient.moment': '{age}: {what}',
  'ancient.moment.540':
    'aparecen casi todos los grandes grupos de animales, en unos 40 millones de años.',
  'ancient.moment.375':
    'los primeros bosques, y los primeros animales de cuatro patas.',
  'ancient.moment.305':
    'los continentes se reúnen. Inmensos bosques pantanosos se convertirán en carbón.',
  'ancient.moment.255':
    'Pangea, una sola tierra que va de polo a polo. Poco después llega la mayor extinción de todas.',
  'ancient.moment.200': 'Pangea empieza a desgarrarse.',
  'ancient.moment.150':
    'se abre el Atlántico. Es la época del braquiosaurio y del arqueópterix, una de las primeras aves conocidas.',
  'ancient.moment.90':
    'el mar está alto. Parte América del Norte en dos, y Europa es un puñado de islas.',
  'ancient.moment.65':
    'un asteroide acaba de golpear México. Los dinosaurios han desaparecido, salvo las aves.',
  'ancient.moment.45':
    'la India, venida del sur, choca con Asia. El Himalaya empieza a levantarse.',
  'ancient.note':
    'Estos mapas son reconstrucciones, no fotos. Las rocas dicen dónde había mar, desierto o montaña; el magnetismo fijado en ellas dice a qué distancia del ecuador se formaron. Cuanto más atrás, menos seguro: en las épocas más antiguas, los geólogos conocen mejor la latitud de una tierra que su longitud. Los colores muestran la altura, no las plantas. Las ciudades son las de hoy, para orientarse.',
  'ancient.land.africa': 'África',
  'ancient.land.south-america': 'América del Sur',
  'ancient.land.north-america': 'América del Norte',
  'ancient.land.antarctica': 'Antártida',
  'ancient.land.australia': 'Australia',
  'ancient.land.india': 'India',
  'ancient.land.europe': 'Europa',
  'ancient.land.siberia': 'Siberia',
  'ancient.land.china': 'China',
  'ancient.land.arabia': 'Arabia',
  'ancient.land.greenland': 'Groenlandia',
  'ancient.period.cambrian': 'Cámbrico',
  'ancient.period.ordovician': 'Ordovícico',
  'ancient.period.silurian': 'Silúrico',
  'ancient.period.devonian': 'Devónico',
  'ancient.period.carboniferous': 'Carbonífero',
  'ancient.period.permian': 'Pérmico',
  'ancient.period.triassic': 'Triásico',
  'ancient.period.jurassic': 'Jurásico',
  'ancient.period.cretaceous': 'Cretácico',
  'ancient.period.paleogene': 'Paleógeno',
  'ancient.period.neogene': 'Neógeno',
  'ancient.period.quaternary': 'Cuaternario',
  'plates.label': 'Las placas de hoy',
  'plates.show': 'Dibujar sus bordes en el globo',
  'plates.kind.apart': 'Las placas se separan',
  'plates.kind.slide': 'Se deslizan una contra otra',
  'plates.kind.close': 'Se acercan: una se hunde bajo la otra, o se pliegan',
  'plates.pick': 'Ir a ver un borde',
  'plates.none': 'Elige un lugar',
  'plates.place.iceland': 'Islandia',
  'plates.place.east-africa': 'Valle del Rift, Etiopía',
  'plates.place.east-pacific': 'Fondo del Pacífico, cerca de la isla de Pascua',
  'plates.place.california': 'Falla de San Andrés, California',
  'plates.place.istanbul': 'Estambul',
  'plates.place.new-zealand': 'Falla Alpina, Nueva Zelanda',
  'plates.place.himalaya': 'Himalaya',
  'plates.place.japan': 'Fosa de Japón',
  'plates.place.chile': 'Costa de Chile',
  'plates.place.tonga': 'Fosa de Tonga',
  'plates.story.iceland':
    'Islandia está a caballo entre dos placas, América del Norte y Eurasia.',
  'plates.story.east-africa':
    'El este de África se separa del resto del continente. Quizá un día se abra aquí un nuevo océano.',
  'plates.story.east-pacific':
    'El fondo del Pacífico se fabrica aquí, con la lava que llena el hueco, y es uno de los lugares más rápidos de la Tierra.',
  'plates.story.california':
    'Los Ángeles está en la placa del Pacífico, San Francisco en la de América del Norte.',
  'plates.story.istanbul':
    'La gran falla del norte de Turquía pasa justo al sur de la ciudad, bajo el mar.',
  'plates.story.new-zealand':
    'Esta falla recorre los Alpes del Sur y parte en dos la Isla Sur.',
  'plates.story.himalaya':
    'La India sigue empujando contra Asia, y el Himalaya sigue subiendo.',
  'plates.story.japan':
    'El fondo del Pacífico se hunde bajo Japón. El gran terremoto de marzo de 2011 ocurrió a lo largo de este borde.',
  'plates.story.chile':
    'El fondo del océano se hunde bajo América del Sur. El terremoto más fuerte jamás medido, de magnitud 9,5, ocurrió a lo largo de este borde en 1960.',
  'plates.story.tonga':
    'En ningún otro lugar el fondo del océano se hunde más rápido que aquí.',
  'plates.speed.apart': 'Las dos placas se separan {speed} al año.',
  'plates.speed.slide':
    'Los dos lados se deslizan uno contra otro {speed} al año.',
  'plates.speed.close': 'Las dos placas se acercan {speed} al año.',
  'plates.note':
    'Los bordes y las velocidades vienen de un modelo de 2003 que reúne las mediciones. En tierra, un borde suele ser una ancha franja de fallas más que una línea nítida.',
};
