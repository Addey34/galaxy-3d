/** Les phrases des blocs hors démarrage, cf. `./dict-card-en.ts` (lot 52, piste C). */
import type { CardMessageKey } from './dict-card-en';

export const cardPtBR: Record<CardMessageKey, string> = {
  // ── Les taches du Soleil (lot 29, 2026-12-31) ──
  // ── L’intérieur des mondes (lot 35) ──
  'frontiers.centre': 'O Sol e todos os seus planetas',
  'frontiers.close': 'Fechar',
  'frontiers.ask': 'Escolha o que você quer ver.',
  'frontiers.shock': 'Choque de terminação, perto de {au} UA',
  'frontiers.heliopause': 'Heliopausa, perto de {au} UA',
  'frontiers.oortInner': 'Borda interna suposta, {au} UA',
  'frontiers.oortOuter': 'Nuvem de Oort suposta, {au} UA',
  'frontiers.point.earth': '{point}, Terra',
  'frontiers.point.jupiter': '{point}, Júpiter',
  'frontiers.view.earthPoints': 'Perto da Terra',
  'frontiers.about.earthPoints':
    'Em cinco lugares, os pontos de Lagrange, a atração do Sol e a da Terra deixam um objeto pequeno nos acompanhar. Aqui estão L1 e L2, a cerca de 1,5 milhão de km. Observatórios do Sol ficam perto do primeiro, e o James Webb perto do segundo, sempre girando em volta.',
  'frontiers.view.jupiterPoints': 'Perto de Júpiter',
  'frontiers.about.jupiterPoints':
    'L4 vai um sexto de órbita à frente de Júpiter e L5 um sexto atrás. Ali as coisas ficam sem esforço: milhares de asteroides, os troianos, se juntaram em volta dos dois.',
  'frontiers.view.heliosphere': 'A bolha do Sol',
  'frontiers.about.heliosphere':
    'O Sol sopra um vento de partículas que abre uma bolha entre as estrelas. Ele freia no choque de terminação e para na heliopausa. Só as duas Voyager atravessaram, nos quatro pontos mostrados. A bolha é desenhada redonda a essa distância, porque sua forma real é desconhecida.',
  'frontiers.view.oort': 'A nuvem de Oort',
  'frontiers.about.oort':
    'Ninguém nunca a viu. Cometas vindos de muito longe, de todas as direções, sugerem um enorme reservatório de corpos gelados. Suas bordas são estimativas: ela começaria entre 2.000 e 5.000 vezes a distância da Terra ao Sol e terminaria entre 10.000 e 100.000. São desenhados os limites mais amplos.',
  'shield.title': 'Escudos magnéticos',
  'shield.button': 'Ver seu escudo magnético',
  'shield.edge': 'Borda a {distance}',
  'shield.squeezed': 'Comprimido, {distance}',
  'shield.relaxed': 'Relaxado, {distance}',
  'shield.wind': 'Vento solar',
  'shield.spinAxis': 'Eixo de rotação',
  'shield.magneticAxis': 'Eixo magnético',
  'shield.oneAxis': 'Rotação e magnetismo, mesmo eixo',
  'shield.note.own':
    'Distâncias contadas a partir do centro do planeta. A forma foi medida no local. A cauda continua muito além do desenho.',
  'shield.note.borrowed':
    'Distâncias contadas a partir do centro do planeta. Só a borda do lado do Sol foi medida: a forma da cauda é a que se mediu em volta da Terra. Ela continua muito além do desenho.',
  'frontiers.about.mercuryShield':
    'O campo magnético de Mercúrio tem só um centésimo da força do nosso. Mesmo assim ele detém o vento do Sol, a 1.100 km do chão em média. Os dois contornos mostram o escudo com vento forte e com vento mais fraco.',
  'frontiers.about.earthShield':
    'O vento do Sol esbarra no campo magnético da Terra a cerca de 65.000 km, dez vezes o raio do planeta, e depois o estica em uma longa cauda do outro lado. A borda se mexe o tempo todo: em janeiro de 1997, uma tempestade solar a empurrou para mais perto que os satélites geoestacionários, que giram a 42.000 km. A Lua está seis vezes mais longe que a borda.',
  'frontiers.about.jupiterShield':
    'Conforme a força do vento, a borda fica quase sempre perto de 4,5 ou de 6,6 milhões de km: são os dois contornos. O Sol inteiro caberia ali três vezes. As quatro grandes luas ficam protegidas, e a cauda se estica até a órbita de Saturno.',
  'frontiers.about.saturnShield':
    'A borda fica quase sempre perto de 1,3 ou de 1,6 milhão de km. Titã gira logo atrás e passa 95% do tempo protegido. Em 1º de dezembro de 2013, uma tempestade solar empurrou a borda para mais perto que Titã: a sonda Cassini o encontrou do lado de fora, em pleno vento.',
  'frontiers.about.uranusShield':
    'Só uma nave passou por lá: a Voyager 2, em janeiro de 1986, encontrou a borda a 460.000 km. O eixo magnético se inclina 59° em relação ao eixo de rotação e nem passa pelo centro: o escudo se torce a cada volta. Em 2025, seguindo suas auroras, o Hubble mediu a duração do seu dia mil vezes melhor que antes: por isso o desenho mostra para que lado o eixo se inclina na data da cena.',
  'frontiers.about.neptuneShield':
    'Aqui também uma só nave: a Voyager 2, em 25 de agosto de 1989, detectou a borda perto de 660.000 km. O eixo magnético se inclina 47° em relação ao eixo de rotação e passa longe do centro. O desenho respeita esse ângulo, não o lado para o qual ele se inclina em uma data qualquer. Tritão gira bem protegido.',
  'samples.label': 'Pedaços trazidos à Terra',
  'samples.totals':
    '{crews} missões com astronautas trouxeram {crewKg} kg no total; {robots} robôs, {robotKg} kg.',
  'samples.scale':
    'As barras estão em escala. As menores cargas são finas demais para aparecer.',
  'samples.back': 'De volta à Terra em {day}.',
  'samples.fallen.label': 'Caídos na Terra sozinhos',
  'samples.fallen.moon':
    'Choques de asteroides arrancaram pedras da Lua, e algumas caíram aqui. Em janeiro de 2024, a NASA contava quase {known} diferentes, mais de {mass} kg no total: mais do que os astronautas trouxeram. Ninguém ainda viu uma cair.',
  'samples.fallen.mars':
    'Nenhuma missão trouxe ainda um pedaço de Marte. Mas choques de asteroides mandaram alguns até nós: a NASA contava {known} em 2017. {count} foram vistos caindo: {falls}.',
  'samples.fallen.vesta':
    'Toda uma família de meteoritos vem provavelmente de Vesta. O catálogo do Museu de História Natural de Londres conta {listed} pedras até junho de 2002, {fell} delas vistas caindo.',
  'samples.place': 'Ver o local',
  'samples.under': 'menos de um miligrama',
  'samples.grains': 'mais de {count} grãos',
  'samples.pieces': 'mais de {count} pedaços das suas placas',
  'samples.how.astronauts': 'Recolhidos no local por dois astronautas.',
  'samples.how.drill': 'Um robô perfurou o solo.',
  'samples.how.deepDrill': 'Um robô perfurou até cerca de 2 metros.',
  'samples.how.armAndDrill': 'Um robô recolheu rochas e solo.',
  'samples.how.farSide':
    'Os primeiros pedaços tirados do lado oculto, por um robô.',
  'samples.how.wafers':
    'Durante 28 meses, placas muito puras apanharam átomos soprados pelo Sol. A cápsula caiu com força na volta, mas as placas foram recuperadas, em pedaços.',
  'samples.how.aerogel':
    'A sonda atravessou a poeira em volta do cometa e a apanhou em aerogel, um sólido cheio de furos minúsculos.',
  'samples.how.bump':
    'O aparelho de coleta não funcionou. Esses grãos parecem ter entrado quando a sonda bateu no solo.',
  'samples.how.twoTouches':
    'A sonda tocou o solo duas vezes, em fevereiro e julho de 2019.',
  'samples.how.touch': 'A sonda tocou o solo com a ponta do braço, sem pousar.',
  'samples.kept.houston':
    'Guardados em Houston, no centro espacial Johnson da NASA.',
  'samples.kept.sagamihara':
    'Guardados em Sagamihara, no Japão, pela agência espacial JAXA. A NASA recebeu uma parte.',
  'samples.kept.beijing':
    'Guardados em Pequim, nos Observatórios Astronômicos Nacionais.',
  'samples.kept.unfound':
    'A União Soviética trocou uma pequena parte com a NASA. Não encontramos nenhuma página aberta que diga onde está o resto hoje.',
  'interior.label': 'O interior, em corte',
  'interior.read': 'lido em {day}',
  'interior.scale':
    'Desenhado em escala, da superfície no alto ao centro embaixo. As cores foram escolhidas. Uma linha tracejada marca a incerteza publicada.',
  'interior.range': '{from} a {to}{unit}',
  'interior.max': 'no máximo {amount}',
  'interior.thickness': 'espessura: {amount}',
  'interior.radius': 'raio: {amount}',
  'interior.percent': 'raio: {percent}% do total, ou seja, {amount}',
  'interior.deducedThickness':
    'espessura deduzida das outras camadas: cerca de {amount}',
  'interior.deducedRadius':
    'raio deduzido das outras camadas: cerca de {amount}',
  'interior.unmeasured':
    'Sem corte: não encontramos nenhuma medida publicada do tamanho de suas camadas.',
  'interior.basis.waves':
    'Medido a partir das vibrações do Sol, vistas em sua superfície.',
  'interior.basis.quakes':
    'Medido sobretudo graças aos sismos, cujas ondas atravessam suas camadas.',
  'interior.basis.spin':
    'Calculado a partir de sua massa e de seu modo de girar.',
  'interior.basis.gravity':
    'Calculado para reproduzir sua gravidade, medida por sondas. Outras disposições de camadas continuam possíveis.',
  'interior.basis.rings':
    'Calculado a partir das ondas que Saturno levanta em seus anéis e de sua gravidade.',
  'interior.basis.tides':
    'Calculado a partir de como Saturno deforma esta lua a cada volta, medido pela Cassini.',
  'interior.basis.orbit':
    'Calculado a partir da lenta deriva de sua órbita, acompanhada nos dados da Cassini.',
  'interior.layer.convective': 'Zona que borbulha',
  'interior.layer.radiative': 'Zona que a luz atravessa lentamente',
  'interior.layer.fusion': 'Núcleo, onde nasce a energia',
  'interior.layer.crust': 'Crosta de rocha',
  'interior.layer.mantle': 'Manto de rocha',
  'interior.layer.rock': 'Rocha: crosta e manto',
  'interior.layer.moltenRock': 'Rocha fundida',
  'interior.layer.liquidCore': 'Núcleo de ferro líquido',
  'interior.layer.solidCore': 'Núcleo de ferro sólido',
  'interior.layer.metalCore': 'Núcleo de metal',
  'interior.layer.hydrogen': 'Hidrogênio e hélio',
  'interior.layer.diluteCore':
    'Núcleo difuso: elementos pesados misturados ao hidrogênio',
  'interior.layer.waterRich': 'Fluido rico em água',
  'interior.layer.carbonNitrogen': 'Fluido de carbono, nitrogênio e hidrogênio',
  'interior.layer.rockCore': 'Núcleo de rocha',
  'interior.layer.iceOcean': 'Gelo, e provavelmente um oceano abaixo',
  'interior.layer.ice': 'Gelo',
  'interior.layer.ocean': 'Oceano de água líquida',
  'interior.layer.iceThenRock':
    'Gelo sob pressão, depois rocha: limite não medido',
  'interior.layer.iceRock': 'Gelo e rocha misturados',
  'interior.layer.rockMetalCore': 'Núcleo de rocha e metal',
  'interior.layer.pressureIce': 'Gelo sob pressão',
  'interior.layer.oceanThenRock': 'Oceano, depois rocha: limite não medido',
  'interior.layer.iceSaltCrust': 'Crosta de gelo, sais e minerais hidratados',
  'interior.layer.hydratedRock': 'Rocha hidratada, como a argila',
  'interior.note.venus': 'Uma estimativa grosseira, segundo seus autores.',
  'interior.note.mars': 'O núcleo sólido só foi anunciado em 2025.',
  'interior.note.jupiter':
    'O núcleo não tem borda nítida. Outros cálculos do mesmo estudo o encontram bem menor.',
  'interior.note.saturn':
    'O núcleo não tem borda nítida: sua rocha e seu gelo rareiam pouco a pouco para cima.',
  'interior.note.iceGiants':
    'Um modelo entre outros: a Voyager 2 é a única sonda que passou perto de Urano e Netuno.',
  'interior.note.io':
    'O tamanho do núcleo depende de sua composição, desconhecida. Em 2025, as medidas da Juno descartaram um oceano de magma perto da superfície.',
  'interior.note.europa':
    'A gravidade não diz onde acaba o gelo e onde começa o oceano.',
  'interior.note.ganymede':
    'As espessuras do gelo e do oceano são estimativas.',
  'interior.note.callisto':
    'Os mesmos dados também admitem uma Calisto sem camadas, com gelo e rocha misturados até o centro.',
  'interior.note.titan':
    'Por muito tempo se atribuiu a Titã um oceano sob o gelo. Este estudo de 2025, que retoma as medidas da Cassini, o descarta em favor de um gelo perto de derreter.',
  'interior.note.dione':
    'Um estudo posterior admite muitas soluções e prefere um gelo mais espesso sobre um oceano mais fino.',
  'interior.note.mimas':
    'Um oceano jovem: provavelmente menos de 25 milhões de anos, segundo este estudo.',
  'interior.note.ceres':
    'As medidas da sonda Dawn não vão além de cerca de 100 km de profundidade.',
  'shadow.label': 'As sombras de suas luas',
  'shadow.now': 'Sombra sobre o planeta nesta data: {moons}.',
  'shadow.none': 'Nenhuma sombra de lua sobre o planeta nesta data.',
  'shadow.delay':
    'Da Terra, esta cena é vista {minutes} min mais tarde: o tempo que a luz leva para chegar.',
  'shadow.next': 'A próxima sombra',
  'shadow.nothing':
    'Nenhuma nos {days} dias seguintes: suas luas passam acima ou abaixo da linha que vai até o Sol.',
  'shadow.look': 'Ficar de frente para a sombra',
  'shadow.three': 'Três sombras ao mesmo tempo: {day}',
  'shadow.titan': 'A sombra de Titã: {day}',
  'shadow.note':
    'Cada sombra é calculada em seu lugar e em seu tamanho verdadeiros, a partir das posições medidas. Sua borda difusa é onde a lua esconde só uma parte do Sol.',
  'comet.tail.short':
    'O cometa está a {au} UA do Sol. Nada ultrapassa a sua coma, com cerca de {length} de largura.',
  'comet.tail.published':
    'Comprimento ajustado a uma observação: pelo menos {length}, em {day}.',
  'comet.tail.noGas':
    'Em marfim, a poeira: cada grão segue a órbita calculada que o empurrão da luz lhe deixa. A cauda de gás foi procurada da Terra sem nunca ser vista: ela não é desenhada. O brilho e as cores foram escolhidos para que se possa vê-las.',
  'comet.tail.label': 'Suas caudas nesta data',
  'comet.tail.now':
    'O cometa está a {au} UA do Sol. Comprimento da cauda: cerca de {length}.',
  'comet.tail.far':
    'O cometa está a {au} UA do Sol: além de 3 UA, a água do seu núcleo continua congelada e o Galaxy não desenha nenhuma cauda.',
  'comet.tail.unknown':
    'Sua posição nesta data ainda não foi lida, ou não está publicada.',
  'comet.tail.millions': '{count} milhões de {unit}',
  'comet.tail.observed':
    'Comprimento ajustado a uma observação: {deg}° no céu, em {day}.',
  'comet.tail.estimated':
    'Comprimento estimado a partir do brilho publicado pelo JPL. Pode estar muito subestimado.',
  'comet.tail.whole': 'Recuar para vê-las inteiras',
  'comet.tail.earth': 'Vê-las do lado da Terra',
  'comet.tail.near': 'Mais perto do Sol: {day}',
  'comet.tail.seen': 'O dia da observação: {day}',
  'comet.tail.show': 'Mostrar as caudas e a coma',
  'comet.tail.note':
    'Em marfim, a poeira: cada grão segue a órbita calculada que o empurrão da luz lhe deixa. Em azul, o gás, levado por um vento solar tomado a 400 km/s. A direção e a curvatura são calculadas; o brilho e as cores foram escolhidos para que se possa vê-las.',
  'mars.dust.label': 'A poeira no ar nesta data',
  'mars.dust.reading': 'Lendo o registro…',
  'mars.dust.failed': 'O registro não pode ser lido agora.',
  'mars.dust.outside':
    'O registro vai de {from} a {to}: fora dele, o Galaxy não desenha poeira.',
  'mars.dust.level.clear':
    '{day}: um céu limpo. Em média no planeta, a poeira detém ou desvia {share}% da luz do Sol que chega na vertical.',
  'mars.dust.level.hazy':
    '{day}: um céu enevoado. Em média no planeta, a poeira detém ou desvia {share}% da luz do Sol que chega na vertical.',
  'mars.dust.level.storm':
    '{day}: muita poeira. Em média no planeta, ela detém ou desvia {share}% da luz do Sol que chega na vertical.',
  'mars.dust.level.hidden':
    '{day}: uma tempestade no planeta inteiro. Em média, a poeira detém ou desvia {share}% da luz do Sol que chega na vertical.',
  'mars.dust.unseen':
    'A sonda não registrou nada nesses dias: este mapa vem apenas do modelo de computador.',
  'mars.dust.face': 'Ver a face iluminada',
  'mars.dust.year':
    'Ano marciano {year}, de {from} a {to}. Dia com mais poeira: {peak}.',
  'mars.dust.below': 'Ver uma tempestade do chão',
  'mars.dust.show': 'Mostrar a poeira',
  'mars.dust.days': 'Dias para ver',
  'mars.dust.day.before': 'antes da tempestade',
  'mars.dust.day.opportunity': 'a última mensagem do jipe Opportunity',
  'mars.dust.day.peak': 'o auge da tempestade',
  'mars.dust.day.after': 'a poeira assentou',
  'mars.dust.day.storm2007': 'a outra grande tempestade, em 2007',
  'mars.dust.note':
    'Um mapa por dia marciano, reconstruído por um modelo de computador alimentado com os registros de uma sonda em órbita. Cada ponto cobre cerca de 300 km, então as nuvens mais densas ficam suavizadas: no solo, o ar pode estar mais escuro. Bem perto da superfície, o véu desaparece. A cor é escolha nossa.',
  'sun.flares.reading': 'Lendo a lista de erupções…',
  'sun.flares.failed': 'A lista de erupções não pode ser lida no momento.',
  'sun.flares.label': 'As erupções fortes nesta data',
  'sun.flares.count':
    '{day}: {count} erupção(ões) forte(s), a maior {best}. Escolha uma para vê-la na sua hora.',
  'sun.flares.many':
    '{day}: {count} erupções fortes, a maior {best}. Aqui estão as {listed} mais fortes.',
  'sun.flares.none': '{day}: nenhuma erupção forte.',
  'sun.flares.before': 'Esta lista começa em {day}.',
  'sun.flares.after': 'Esta lista termina em {day}.',
  'sun.flares.show': 'Marcá-las no Sol',
  'sun.flares.best': 'As mais fortes desde 1995',
  'sun.flares.atLeast': 'pelo menos {size}',
  'sun.flares.at': '{size}, no auge em {day} às {time} UTC.',
  'sun.flares.saturated':
    'Forte demais para o satélite, que só pôde medir um mínimo.',
  'sun.flares.lasted': 'Durou {minutes} minutos.',
  'sun.flares.place.ground':
    'Seu lugar foi visto do solo, com precisão de um grau.',
  'sun.flares.place.group':
    'Seu lugar exato não foi registrado: a marca está no seu grupo de manchas, NOAA {region}.',
  'sun.flares.place.satellite':
    'Seu lugar vem do satélite, com margem de cerca de 6 graus.',
  'sun.flares.place.none':
    'Ninguém registrou em que lugar do Sol ela aconteceu.',
  'sun.flares.note':
    'Uma erupção é um clarão repentino de luz, sobretudo de raios X. Uma X é dez vezes mais forte que uma M, e uma X2 o dobro de uma X1. A hora é a da chegada à Terra, cerca de 8 minutos depois de acontecer. Com os satélites antigos, as classes publicadas eram quase um terço baixas demais: aqui estão corrigidas, e uma erupção famosa pode ter um número maior que nos livros. A marca diz a força, não o tamanho.',
  'sun.spots.label': 'As manchas nesta data',
  'sun.spots.reading': 'Lendo o registro…',
  'sun.spots.failed': 'O registro das manchas não pode ser lido no momento.',
  'sun.spots.count':
    'Registro de {day}. Grupos de manchas na face voltada para a Terra: {count}.',
  'sun.spots.none':
    'Registro de {day}: nenhuma mancha na face voltada para a Terra.',
  'sun.spots.noRecord':
    'Ninguém registrou as manchas em {day}, ou esse registro não está no Galaxy.',
  'sun.spots.before': 'Os registros diários começam em {day}.',
  'sun.spots.future':
    'Ninguém conhece as manchas de um dia que ainda não chegou.',
  'sun.spots.unnamed': 'um grupo sem número',
  'sun.spots.largest':
    'O maior: {name}. A face da Terra caberia nele {earths} vezes.',
  'sun.spots.face': 'Ver esta face',
  'sun.spots.look': 'Ir para o maior',
  'sun.spots.show': 'Luz visível, com as manchas medidas',
  'sun.spots.days': 'Dias para ver',
  'sun.spots.day.largest': 'o maior grupo já registrado',
  'sun.spots.day.quebec': 'a tempestade que cortou a energia em Quebec',
  'sun.spots.day.halloween': 'as tempestades de Halloween',
  'sun.spots.day.aurora2024': 'as auroras de maio de 2024',
  'sun.spots.day.none': 'um Sol sem manchas',
  'sun.spots.note':
    'A posição e a área são medidas uma vez por dia, a partir da Terra: a face oculta do Sol não foi vista. Cada grupo é desenhado como uma única mancha redonda, porque sua forma não está no registro. Em luz visível o Sol é liso e mais escuro na borda; seu tom alaranjado é uma escolha de exibição, ele é branco. Desmarcar traz de volta a imagem do artista gráfico.',
  // ── Position à cette date (2026-12-26) : l'écart mesuré, sorti du démarrage avec son bloc ──
  'position.error':
    'Diferença média medida em relação ao JPL Horizons: {distance} ({from}–{to})',
  'position.error.none':
    'Diferença em relação ao JPL Horizons não medida nesta data',
  'position.error.published':
    'Diferença média em relação às posições de {article}: {distance} ({from} a {to})',
  'position.error.publishedOutside':
    'Órbita ajustada às posições de {article} ({from} a {to}): diferença não medida nesta data',
  'position.error.eclipses':
    'Posicionada pelos seus eclipses ({article}): com margem de {distance} naquele momento',
  'position.error.eclipsesOutside':
    'Posicionada pelos seus eclipses de novembro de {from} ({article}); cada ano de distância acrescenta cerca de um oitavo de volta de incerteza',
  'position.error.photos':
    'Posicionada a partir de {photos} fotos da {article} de {day}: com margem de {distance} naquele dia',
  'position.error.photosOutside':
    'Posicionada a partir de {photos} fotos da {article} de {day}. O seu lugar em outra data não é conhecido: este é só uma possibilidade',
  'position.offset':
    'Ou seja, {times} vezes o seu diâmetro: nesta data, o corpo é desenhado fora do seu lugar real.',
  'position.yearBeforeEra': '{year} a.C.',
  // ── Reçues du dictionnaire du démarrage (GAL-PRODUCT-MATURITY-002) ──
  // Libellés et précisions de la provenance (la fiche ne les affiche qu'avec les faits), puis les
  // phrases des bâtiments 3D, des éclipses des pages statiques et deux unités.
  'stat.radius': 'Raio',
  'stat.meanDistanceSun': 'Distância média (Sol)',
  'stat.meanDistanceFrom': 'Distância média ({parent})',
  'stat.mass': 'Massa',
  'stat.gravity': 'Gravidade',
  'stat.meanTemperature': 'Temperatura média',
  'stat.siderealRotation': 'Rotação sideral',
  'stat.meanTemperature1Bar': 'Temperatura média a 1 bar',
  'stat.effectiveTemperature': 'Temperatura efetiva',
  'stat.surfaceTemperature': 'Temperatura da superfície',
  'stat.siderealRotationAt16': 'Rotação sideral (latitude 16°)',
  'stat.synodicRotation': 'Rotação sinódica',
  'stat.rotationPeriod': 'Período de rotação',
  'stat.year': 'Ano',
  'stat.orbit': 'Órbita',
  'stat.knownMoons': 'Luas conhecidas',
  'stat.axialTilt': 'Inclinação axial',
  'stat.radius1Bar': 'Raio equatorial a 1 bar',
  'stat.gravity1Bar': 'Gravidade a 1 bar',
  'stat.temperature1Bar': 'Temperatura a 1 bar',
  'stat.temperature01Bar': 'Temperatura a 0,1 bar',
  'stat.density1Bar': 'Densidade a 1 bar',
  'stat.surfacePressure': 'Pressão na superfície',
  'stat.surfaceDensity': 'Densidade na superfície',
  'stat.scaleHeight': 'Altura de escala',
  'stat.meanMolecularWeight': 'Massa molecular média',
  'stat.winds': 'Ventos',
  'stat.windBands':
    'até {below} abaixo de {lat}° de latitude, {above} além disso',
  'stat.range': '{min} a {max}',
  'stat.temperature1BarGap':
    'a tabela principal do mesmo catálogo dá {value}, a {gap} K de diferença',
  'stat.launchDate': 'Data de lançamento',
  'stat.launchVehicle': 'Veículo lançador',
  'stat.launchSite': 'Base de lançamento',
  'stat.absoluteMagnitude': 'Magnitude absoluta',
  'stat.eccentricity': 'Excentricidade',
  'stat.perihelion': 'Distância do periélio',
  'stat.firstObservation': 'Primeira observação',
  'stat.unknown': 'Dado não publicado',
  'stat.unsourced': 'Ainda sem fonte',
  'stat.unknown.value': 'n/d',
  'fact.method.measured': 'valor medido',
  'fact.method.derived': 'valor derivado',
  'fact.method.illustrative': 'valor ilustrativo',
  'fact.asOf': 'em {date}',
  'fact.methods.measured': 'Valores medidos',
  'fact.methods.derived': 'Valores derivados',
  'fact.methods.illustrative': 'Valores ilustrativos',
  'fact.accessed': 'consultada em {date}',
  'fact.kind.preprint': 'pré-publicação',
  // ── Précisions de provenance (lot 35) ──
  // Ce que la source mesure exactement quand le libellé de la fiche est plus large, et la
  // raison d'une valeur non sourcée. Ces textes vivaient inlinés en QUATRE langues dans
  // `config/factSources.ts`, donc dans la clôture statique : 6 676 octets de source, 2 828
  // octets gzippés, payés par un visiteur qui n'en lit qu'un quart. Ici, chaque langue ne
  // voyage qu'avec son propre dictionnaire.
  'detail.equatorialRadius1Bar': 'raio equatorial no nível de pressão de 1 bar',
  'detail.meanGravity1Bar': 'gravidade média no nível de pressão de 1 bar',
  'detail.equatorialGravity': 'gravidade no equador',
  'detail.hemisphereAverage':
    'média entre o hemisfério iluminado e o escuro, que não representa nenhuma região da superfície',
  'detail.temperature1Bar': 'temperatura média no nível de pressão de 1 bar',
  'detail.effectiveTemperature':
    'temperatura efetiva, 5772 K, convertida para °C',
  'detail.solarRotationAt16Degrees':
    'período adotado a 16° de latitude: o Sol gira mais rápido no equador que nos polos',
  'detail.obliquityToEcliptic': 'obliquidade em relação à eclíptica',
  'detail.synchronousRotation':
    'rotação sincronizada: igual ao período orbital',
  'detail.surfaceTemperature':
    'temperatura da superfície tal como a fonte a indica, não uma média',
  'detail.massFromGM': 'massa = GM / G, com G de CODATA 2018',
  'detail.gravityFromGM': 'g = GM / R², para uma esfera sem rotação',
  'detail.radiusFromDiameter': 'metade do diâmetro publicado',
  'detail.radiusFromVolumeDiameter':
    'metade do diâmetro equivalente em volume publicado (o valor anterior ao impacto, dado como inalterado pelo impacto)',
  'detail.equatorialRadiusFromDiameter':
    'metade do diâmetro equatorial publicado',
  'detail.volumetricRadiusFromDiameter':
    'metade do diâmetro equivalente em volume publicado',
  'detail.radiusFromShapeModel':
    'raio de uma esfera com o mesmo volume do modelo de forma publicado',
  'detail.volumetricRadius': 'raio de uma esfera de mesmo volume',
  'detail.radiusFromBrightness': 'estimado a partir do seu brilho',
  'detail.itokawaPublishedMass':
    'massa publicada citada nas notas da base; o GM de 2,1e-9 km³/s² da base não corresponde a ela',
  'detail.gravityFromSystemMass':
    'g = G·M / R² com a massa do sistema, para uma esfera sem rotação',
  'detail.massFromDensity':
    'massa = densidade publicada × volume do raio publicado',
  'detail.gravityFromMass': 'g = G·M / R², para uma esfera sem rotação',
  'detail.systemMass': 'massa do sistema inteiro, satélite incluído',
  'detail.faceNotTracked':
    'não é conhecida com precisão suficiente para dizer que face ele mostra anos depois da medição: a que você vê hoje é arbitrária',
  'detail.massFromMoonOrbit':
    'massa do sistema inteiro, a partir da distância e do período publicados da sua lua (terceira lei de Kepler)',
  'detail.massWithoutMoon':
    'massa do sistema inteiro dividida por 1 + a razão das duas massas (lua sobre corpo principal)',
  'detail.obliquityFromPole':
    'ângulo entre o polo de rotação publicado e a normal à órbita',
  'detail.osculatingSemiMajorAxis':
    'semieixo maior osculador na época dos elementos',
  'detail.keplerPeriod':
    'terceira lei de Kepler aplicada ao semieixo maior osculador',
  'detail.partialLightcurve':
    'período de curva de luz que a fonte indica como baseado em uma cobertura incompleta',
  'detail.confirmedSatellites':
    'número de satélites confirmados listados pela base',
  'detail.nssdcaFactsInBrief':
    'massa tal como consta nos “Facts in Brief” do catálogo para esta sonda',
  'detail.firstObservationUsed':
    'primeira observação usada pela solução de órbita publicada',
  'detail.osculatingEccentricity':
    'excentricidade osculadora da solução de órbita publicada; acima de 1 a órbita é aberta e o objeto deixa o Sistema Solar',
  'detail.absoluteMagnitudeH':
    'magnitude absoluta H: o brilho que o objeto teria a 1 UA do Sol e do observador, com ângulo de fase nulo',
  'detail.perihelionFromElements':
    'q = a (1 − e), conforme os elementos osculadores publicados',
  'detail.afterDartImpact':
    'o período após o impacto da DART em 26 de setembro de 2022 (11 h 55 min antes)',
  'detail.separationAfterDartImpact':
    'a distância média entre os dois centros logo após o impacto da DART (1,189 km antes)',
  'detail.radiusFromTwoLobes':
    'raio de uma bola com o mesmo volume dos seus dois lóbulos (212 e 234 m de diâmetro)',
  'detail.massSharedByVolume':
    'parte da massa medida para os dois corpos juntos, repartida segundo o seu volume (supõe-se a mesma densidade)',
  'detail.orbitRefitted':
    'órbita ajustada pelo Galaxy às posições que o artigo publica',
  'detail.siderealPeriodFromEphemeris':
    'calculado a partir das posições que o artigo publica',
  'fact.notYetSourced':
    'A Galaxy ainda não vinculou este valor a uma fonte primária (agência espacial, UAI, artigo publicado): por isso ele não é exibido.',
  'eclipse.name.solar.total': 'Eclipse solar total',
  'eclipse.name.solar.annular': 'Eclipse solar anular',
  'eclipse.name.solar.partial': 'Eclipse solar parcial',
  'eclipse.name.lunar.total': 'Eclipse lunar total',
  'eclipse.name.lunar.partial': 'Eclipse lunar parcial',
  'eclipse.name.lunar.penumbral': 'Eclipse lunar penumbral',
  'surface.buildings.headline':
    'Edifícios 3D: {count}. A cor da altura indica sua origem. Os telhados são desenhados planos.',
  'surface.buildings.origin.measured': 'medida',
  'surface.buildings.origin.interpolated': 'interpolada',
  'surface.buildings.origin.derivedFromFloors': 'deduzida dos andares',
  'surface.buildings.origin.unspecified': 'não especificada',
  'surface.buildings.origin.absent': 'ausente: laje plana',
  'unit.hours': 'horas',
  'unit.days': 'dias',

  'search.group.dataset': 'Camadas de dados',
  'search.group.place': 'Lugares',
  'search.group.mission': 'Missões',
  'search.group.instrument': 'Instrumentos',
  'search.group.discovery': 'Descobertas',
  'search.group.flyby': 'Sobrevoos',
  'search.group.orbitInsertion': 'Inserções em órbita',
  'search.group.perihelion': 'Periélios',
  'search.group.perijove': 'Perijoves',
  'deep.card.designation': 'Designação',
  'deep.card.messier': 'Messier',
  'deep.card.constellation': 'Constelação',
  'deep.card.ra': 'Ascensão reta (J2000)',
  'deep.card.dec': 'Declinação (J2000)',
  'deep.card.vmag': 'Magnitude visual',
  'deep.card.size': 'Tamanho aparente',
  'deep.card.sizeCompare': 'Comparado com a Lua',
  'deep.card.sizeMoons':
    'Cerca de {v} vezes o diâmetro aparente médio da Lua (31,1 minutos de arco) Comparação apenas angular: o catálogo não dá distância, então nenhum tamanho físico é mostrado.',
  'deep.card.unknown': 'não publicado',
  'deep.card.source':
    'OpenNGC, lido em {date}, licença {license}. Só a direção do objeto é colocada no céu: o catálogo não dá nenhuma distância utilizável, então nenhuma é desenhada nem exibida.',
  'deep.card.opened': 'Objeto do céu profundo {name}',
  'deep.unit.arcmin': '{v} minutos de arco',
  'deep.search.label': 'Procurar um objeto do céu profundo',
  'deep.search.placeholder': 'M 31, NGC 224, Andrômeda',
  'deep.type.G': 'Galáxia',
  'deep.type.OCl': 'Aglomerado aberto',
  'deep.type.ClN': 'Aglomerado com nebulosidade',
  'deep.type.GCl': 'Aglomerado globular',
  'deep.type.Neb': 'Nebulosa',
  'deep.type.HII': 'Região H II',
  'deep.type.PN': 'Nebulosa planetária',
  'deep.type.RfN': 'Nebulosa de reflexão',
  'deep.type.SNR': 'Remanescente de supernova',
  'nb.card.kind': 'Estrela próxima do Sol',
  'nb.card.members': 'Estrelas deste sistema',
  'nb.card.distance': 'Distância do Sol',
  'nb.card.distanceValue': '{ly} anos-luz',
  'nb.card.distanceError': '{ly} ± {err} anos-luz',
  'nb.card.au': 'Em unidades astronômicas',
  'nb.card.auValue': '{au} UA',
  'nb.card.scale': 'Se a Terra estivesse a 1 cm do Sol',
  'nb.card.scaleValue': 'a {km} km',
  'nb.card.light': 'Sua luz leva',
  'nb.card.lightValue': '{years} anos para chegar até nós',
  'nb.card.motion': 'Movimento próprio',
  'nb.card.motionValue': '{v} segundos de arco por ano',
  'nb.card.rv': 'Velocidade radial',
  'nb.card.rvApproaching': '{v} km/s, aproximando-se',
  'nb.card.rvReceding': '{v} km/s, afastando-se',
  'nb.card.spectral': 'Tipo espectral',
  'nb.card.vmag': 'Magnitude visual',
  'nb.card.unknown': 'não publicada',
  'nb.card.origin.gaia': 'Distância e movimento: Gaia DR3, fonte {id}.',
  'nb.card.origin.hyg':
    'Distância e movimento: HYG v4.4 (Hipparcos e Gliese); nenhuma incerteza é publicada.',
  'nb.card.hint':
    'O marcador mostra a direção real da estrela. A estrela não é desenhada à sua distância: a cena termina no Sistema Solar.',
  'nb.card.source':
    'Fonte: HYG v4.4 ({license}). As posições são as de J2000,0; o marcador acompanha o movimento próprio até a data da cena.',
  'nb.card.opened': 'Estrela próxima {name}',
  'nb.unit.ly': 'a.l.',
  'nb.search.label': 'Encontrar uma estrela próxima',
  'nb.search.placeholder': 'Próxima, Sirius, Barnard',
  'st.title': 'Vizinhança solar em 3D',
  'ladder.label': 'Escalas do Universo',
  'ladder.neighbourhood': 'Vizinhança solar (5 pc)',
  'ladder.reading.neighbourhood':
    'Mostrado aqui: {radius} ao redor do Sol. A luz leva {years} anos para atravessar esse raio: um tempo de propagação, não uma viagem. Cerca de {ratio} vezes o raio da órbita do planeta mais distante.',
  'ladder.reading':
    'Raio mostrado: {radius}. A luz leva {years} anos para atravessá-lo: um tempo de propagação, não uma viagem. {ratio} vezes o raio da escala anterior.',
  'ladder.continue': 'Continuar: espaço profundo próximo',
  'sx.branch':
    'Um ramo das escalas: um único sistema planetário, desenhado na própria escala.',
  'st.back': 'Voltar ao Sistema Solar',
  'st.reset': 'Recentralizar a vista',
  'st.open': 'Ver na vizinhança solar',
  'st.scale':
    '1 unidade = 1 parsec = 3,26 anos-luz. Um círculo por parsec ao redor do Sol, no plano galáctico.',
  'st.ring': '{pc} pc · {ly} a.l.',
  'st.sun': 'Sol',
  'st.centre': 'Centro galáctico (direção)',
  'st.symbolic':
    'Os pontos são símbolos de tamanho constante: o tamanho real de uma estrela não é desenhado. A cor segue o tipo espectral.',
  'st.frame':
    'Referencial galáctico: x em direção ao centro galáctico, z em direção ao polo norte galáctico. As posições são as da data da cena, deslocadas em linha reta a partir dos valores do catálogo em J2000.',
  'st.help':
    'Arraste para girar, roda ou pinça para aproximar, botão direito ou dois dedos para mover. Teclado: as setas giram, mais e menos aproximam, Home recentraliza, Esc volta.',
  'st.list': 'Estrelas da vizinhança',
  'st.listItem': '{name}, {ly} anos-luz',
  'st.selected': 'Estrela escolhida',
  'st.noSelection': 'Escolha uma estrela para ver sua distância e sua posição.',
  'st.distSun': 'Distância do Sol (publicada)',
  'st.distAtDate': 'Distância do Sol nesta data',
  'st.position': 'Posição (x, y, z)',
  'st.positionValue': '{x} ; {y} ; {z} pc',
  'st.timeLabel': 'Anos a partir da data da cena',
  'st.timeNow': 'A data da cena',
  'st.timeValue': '{years} anos, ano {year}',
  'st.timeLimit':
    'Movimento retilíneo, limitado a 10 000 anos de cada lado de J2000: além disso a aproximação não é defensável.',
  'st.noRadial':
    'Nenhuma velocidade radial é publicada para esta estrela: sua aproximação ou afastamento do Sol não é considerado.',
  'st.opened':
    'Vizinhança solar em 3D. {n} sistemas de estrelas ao redor do Sol.',
  'st.closed': 'De volta ao Sistema Solar.',
  'st.selectedAnnounce': '{name}, a {ly} anos-luz do Sol.',
  'st.unavailable':
    'A vista 3D não está disponível: o contexto gráfico não responde.',
  'st.unknownStar':
    'O link indica uma estrela que não está entre as estrelas próximas. A vista abre sem estrela selecionada.',
  'st.dataUnavailable':
    'A vista 3D não está disponível: não foi possível ler o arquivo das estrelas próximas.',
  'st.fieldAu': 'Largura do campo na altura do Sol: {au} UA',
  'st.fieldLy': 'Largura do campo na altura do Sol: {ly} al ({pc} pc)',
  'st.ringAu': '{au} UA',
  'st.stageAu':
    'No Sistema Solar: a unidade é a unidade astronômica (UA), a distância média Terra-Sol, {km} milhões de km. Círculos laranja: 1, 10, 100… UA, no plano dos planetas.',
  'st.stageLy':
    'Entre as estrelas: a unidade é o ano-luz (1 parsec = {ly} anos-luz = {au} UA). Círculos azuis: um por parsec, no plano galáctico.',
  'st.stageNote':
    'Uma mudança de escala, não uma viagem: o Sol fica no centro e só o campo se alarga, em um único referencial galáctico. Nenhuma velocidade é suposta.',
  'st.skip': 'Pular a transição',
  'sv.visit.start': 'Visita guiada',
  'sv.visit.region': 'Visita guiada das vizinhas do Sol',
  'sv.visit.progress': 'Parada {n} de {total}',
  'sv.visit.prev': 'Parada anterior',
  'sv.visit.next': 'Próxima parada',
  'sv.visit.finish': 'Encerrar a visita',
  'sv.visit.leave': 'Sair da visita e explorar livremente',
  'sv.visit.resume': 'Retomar a visita (parada {n} de {total})',
  'sv.visit.end': 'Encerrar a visita',
  'sv.visit.paused':
    'A visita está em pausa. As estrelas, o controle de tempo e a câmera são seus.',
  'sv.visit.data': 'Esta estrela nos dados',
  'sv.visit.fact.pm': 'Movimento próprio',
  'sv.visit.fact.pmValue': '{pm} mas/ano',
  'sv.visit.fact.rv': 'Velocidade radial',
  'sv.visit.fact.rvValue': '{rv} km/s',
  'sv.visit.fact.planets': 'Planetas listados pelo arquivo',
  'sv.visit.fact.none': 'nenhum',
  'sv.visit.reading': 'Como ler esta parada',
  'sv.visit.reading.measured':
    'Medido: a posição, o movimento próprio, a velocidade radial e o tipo espectral (Gaia DR3, ou HYG onde o Gaia não é seguro).',
  'sv.visit.reading.catalogued':
    'Catalogado: os planetas do NASA Exoplanet Archive (instantâneo de {date}), com o status que o arquivo lhes dá.',
  'sv.visit.reading.calculated':
    'Calculado: a posição em outro ano, a partir de um movimento retilíneo. Não é uma medição.',
  'sv.visit.reading.illustrative':
    'Ilustrativo: os pontos são símbolos. Nenhum planeta, textura ou superfície é desenhado.',
  'sv.visit.reading.unknown':
    'Desconhecido aqui: o raio, a massa e a idade destas estrelas não estão nos dados desta vista.',
  'sv.visit.approaching': 'está se aproximando do Sol',
  'sv.visit.receding': 'está se afastando do Sol',
  'sv.visit.unknown': 'Essa visita guiada não existe: a vista abre sem ela.',
  'sv.visit.opened': 'Visita guiada iniciada. Parada {n} de {total}: {title}.',
  'sv.visit.stop': 'Parada {n} de {total}: {title}.',
  'sv.visit.left': 'Visita em pausa. Você pode explorar livremente.',
  'sv.visit.finished': 'Visita encerrada. Você pode continuar explorando.',
  'sv.visit.noArchive':
    'Não foi possível ler o arquivo de exoplanetas: o número de planetas não é exibido.',
  'sv.visit.archive.none':
    'O NASA Exoplanet Archive não lista nenhum planeta para esta estrela.',
  'sv.visit.archive.one':
    'O NASA Exoplanet Archive lista {n} planeta para esta estrela, com o status que o arquivo lhe dá.',
  'sv.visit.archive.many':
    'O NASA Exoplanet Archive lista {n} planetas para esta estrela, com o status que o arquivo lhes dá.',
  'sv.visit.archive.loading':
    'O número de planetas do NASA Exoplanet Archive ainda está sendo carregado.',
  'sv.visit.archive.unavailable':
    'Não foi possível ler o NASA Exoplanet Archive: nenhum número de planetas é dado aqui, e um número ausente não significa zero planetas.',
  'st.transitionStart':
    'Mudança de escala: do Sistema Solar, em unidades astronômicas, para a vizinhança, em anos-luz.',
  'exo.card.unknown': 'não publicado',
  'exo.card.period': 'Período orbital',
  'exo.card.viewPlanet': 'Ver {name} no seu sistema',
  'lab.follow': 'Continuar com uma visita guiada',
  'exo.card.radius': 'Raio',
  'exo.card.axis': 'Semieixo maior',
  'exo.card.year': 'Descoberta',
  'exo.card.method': 'Método',
  'exo.card.planets.one': '{count} planeta conhecido',
  'exo.card.planets.other': '{count} planetas conhecidos',
  'exo.card.distance': 'a {ly} anos-luz',
  'exo.card.distanceUnknown': 'Distância não publicada',
  'exo.card.source':
    'NASA Exoplanet Archive, lido em {date}. Os planetas não são desenhados: só a estrela hospedeira é posicionada no céu. Para um planeta encontrado por velocidade radial, o raio costuma ser calculado pelo arquivo a partir da massa, não medido.',
  'exo.card.opened': 'Sistema {name}, {count} planetas conhecidos',
  'exo.unit.days': '{v} dias',
  'exo.unit.earthRadii': '{v} raios terrestres',
  'exo.unit.au': '{v} UA',
  'exo.search.label': 'Procurar um sistema planetário',
  'exo.search.placeholder': 'Nome da estrela hospedeira',
  'exo.method.transit': 'Trânsito',
  'exo.method.radialVelocity': 'Velocidade radial',
  'exo.method.imaging': 'Imagem direta',
  'exo.method.microlensing': 'Microlente',
  'exo.method.transitTiming': 'Variações dos tempos de trânsito',
  'exo.method.eclipseTiming': 'Variações dos tempos de eclipse',
  'exo.method.orbitalBrightness': 'Modulação orbital do brilho',
  'exo.method.pulsarTiming': 'Cronometragem de pulsar',
  'exo.method.pulsationTiming': 'Variações dos tempos de pulsação',
  'exo.method.astrometry': 'Astrometria',
  'exo.method.diskKinematics': 'Cinemática do disco',
  'search.group.contact': 'Contatos',
  'search.missionPage': 'página da missão',
  'search.group.tour': 'Visitas guiadas',
  'search.group.lab': 'Experimentos do laboratório',
  'search.group.view': 'Vistas',
  'search.detail.tour': 'visita guiada',
  'search.detail.lab': 'experimento do laboratório',
  'search.detail.view': 'vista',
  'search.view.neighbourhood': 'Vizinhança solar',
  'search.view.neighbourhood.words':
    'estrelas próximas exoplanetas sistemas vizinhança estelar',
  'surface.compare.slider': 'Cortina antes e depois',
  'surface.compare.valuetext':
    '{before} à esquerda da linha, {after} à direita, linha a {percent} % da largura',
  'bi.discovery.according': '{source}, lido em {date}',
  'bi.discovery.prehistoric': 'Desde a pré-história',
  'bi.discovery.ancient': 'Desde a Antiguidade',
  'bi.discovery.ancientObservations':
    'Observações antigas de mais de dois mil anos',
  'bi.discovery.predictedReturn': 'Retorno previsto, observado em {date}',
  'bi.discovery.notYetKnown':
    'Na data da cena, este corpo ainda não era conhecido.',
  'bi.discovery.known': 'Na data da cena, este corpo já era conhecido.',
  'bi.discovery.onTheDay': 'A data da cena é o dia da sua descoberta.',
  'bi.discovery.withinYear':
    'A data da cena cai no ano da sua descoberta, e a fonte não informa o dia.',
  'bi.discovery.withinDates':
    'A data da cena cai entre as datas publicadas: a resposta depende da fonte.',
  'bi.discovery.moonsKnown':
    'Luas já vistas nesta data: {count} das {total} que o JPL registra hoje',
  'bi.discovery.moonsKnownRange':
    'Luas já vistas nesta data: entre {min} e {max} das {total} que o JPL registra hoje',
  'bi.discovery.moonsKnownOne':
    'Luas já vistas nesta data: {count} da única que o JPL registra hoje',
  'bi.discovery.moonsKnownRangeOne':
    'Luas já vistas nesta data: entre {min} e {max} da única que o JPL registra hoje',
  'bi.discovery.moonsNext': 'Próxima descoberta: {year} ({names})',
  'bi.discovery.moonsMore': '{names} e mais {count}',
  'bi.discovery.moonsNote':
    'Esta contagem inclui apenas as luas que a tabela do JPL registra hoje, lida em {date}: uma lua anunciada e depois refutada não aparece nela, portanto não é o que se acreditava na época.',
  'bi.discovery.moonsNoteSbdb':
    'Esta contagem inclui apenas os satélites que a JPL Small-Body Database confirma hoje, lida em {date}: um satélite anunciado e depois refutado não aparece nela, portanto não é o que se acreditava na época.',
  'bi.discovery.moonsUnconfirmed':
    'Não contados, porque a base de dados os indica como não confirmados: {names}.',
  'bi.discovery.names':
    'Nomes de superfície que a UAI havia tornado oficiais nesta data: {count} de {total}',
  'bi.discovery.namesRange':
    'Nomes de superfície que a UAI havia tornado oficiais nesta data: entre {min} e {max} de {total}',
  'bi.discovery.lettered':
    'Designações com letra como “Copernicus A” tornadas oficiais nesta data: {count} de {total}',
  'bi.discovery.letteredRange':
    'Designações com letra como “Copernicus A” tornadas oficiais nesta data: entre {min} e {max} de {total}',
  'bi.discovery.namesNext': 'Próxima adoção: {date}, {count} a mais',
  'bi.discovery.namesNote':
    'Datas de adoção do Gazetteer of Planetary Nomenclature da UAI, lido em {date}: a data em que um nome se tornou oficial, não a data em que a formação foi vista ou nomeada pela primeira vez.',
  'bi.discovery.refutedThatYear':
    'Em {year}, o ano da cena, {who} relata um possível satélite deste corpo; a fonte não dá o dia.',
  'bi.discovery.refutedReported':
    'Nesta data, um possível satélite deste corpo já havia sido relatado: desde {year} por {who}, e depois várias vezes por outros observadores, entre eles {others}.',
  'bi.discovery.refutedSearched':
    'Uma busca depositada em {date} não encontrou nenhum, até cerca de {radius} de raio.',
  'bi.atmosphere.label': 'Perfil medido (sonda Galileo)',
  'bi.atmosphere.labelNone': 'Perfil medido da atmosfera',
  'bi.atmosphere.labelTitan': 'Perfil medido (sonda Huygens)',
  'bi.atmosphere.altitudeSurface': 'Acima do solo',
  'bi.atmosphere.ground': 'Solo',
  'bi.atmosphere.localTitan':
    'Um único lugar de Titã, latitude {min}° a {max}°, atravessado em {date} na descida. A última linha é a primeira leitura ao nível do solo; as leituras seguintes vão de {low} a {high} K.',
  'bi.atmosphere.site': 'Latitude lida em: {title}, DOI {doi}.',
  'bi.atmosphere.altitude': 'Acima de 1 bar',
  'bi.atmosphere.pressure': 'Pressão',
  'bi.atmosphere.temperature': 'Temperatura',
  'bi.atmosphere.local':
    'Um único ponto do globo, latitude {min}° a {max}°, atravessado em {date}. O artigo da equipe o situa na borda de uma mancha quente a 5 µm do cinturão equatorial norte.',
  'bi.atmosphere.adjusted':
    'A partir de {altitude}, a equipe ajustou a adiabática seca aos dados: essas linhas não são pontos medidos.',
  'bi.atmosphere.citation':
    '{authors} ({year}), {title}, NASA Planetary Data System, DOI {doi}. {reference} Lido em {date}.',
  'bi.atmosphere.absent':
    'Nenhum perfil de temperatura e pressão da baixa atmosfera é publicado como dados no Planetary Data System da NASA para este planeta: {count} coleções lidas em {date}, nenhuma o é.',
  'bi.missions.countAtDate': '{count}, sendo {active} nesta data',
  'bi.missions.countAllAtDate': '{count}, todas nesta data',
  'bi.missions.none':
    'Nenhuma missão deste arquivo declara este corpo entre os seus alvos.',
  'bi.missions.span': 'de {from} a {to}',
  'bi.missions.spanUndeclared': 'datas não declaradas',
  'bi.missions.spanEndOnly': 'até {to}, início não declarado',
  'bi.missions.spanOpen': 'desde {from}, fim não declarado',
  'bi.missions.atDate': 'já havia começado na data da cena',
  'bi.missions.note':
    'O que o arquivo do PDS declara para cada missão: o intervalo dos seus dados e os corpos que toma como alvos, lido em {date}. Um alvo declarado não é um registro de observações, e o início é o do projeto, não o lançamento.',
  'bi.instruments.investigations': 'Investigações em que figura',
  'bi.instruments.hostEmpty': '(nenhum instrumento declarado)',
  'bi.instruments.absent':
    'O arquivo do PDS não declara aqui nenhuma investigação, e portanto nenhum instrumento.',
  'bi.instruments.absentNote': 'Lido no arquivo do PDS em {date}.',
  'bi.instruments.pageNote':
    'Nomes dos instrumentos: {publisher}, página lida em {date}. O arquivo do PDS não conhece esta nave. Para ler:',
  'bi.instruments.note':
    'O que o arquivo do PDS declara que esta sonda leva, lido em {date}. Cada nome é o que o arquivo publica, e o identificador abaixo é a sua citação.',
  'place.marker.hint':
    'Vista voltada para este lugar. Aproxime-se para ver os nomes da superfície.',
  'place.marker.announce':
    '{place}, {body}: a vista está voltada para este lugar. Aproxime-se para ver os nomes da superfície.',
  'bi.places.count':
    '{observed} observadas de {evaluated} avaliadas no conjunto ODE publicado.',
  'bi.places.countNamed': '{named} com nome no catálogo da UAI.',
  'bi.places.search': 'Formação com nome',
  'bi.places.hint':
    'Digite o nome de uma formação para ver quais orbitadores a observaram.',
  'bi.places.unknown': 'Nenhuma formação deste corpo tem esse nome.',
  'bi.places.none':
    'Nenhuma pegada publicada pelo Orbital Data Explorer toca esta formação.',
  'bi.places.notEvaluated':
    'Esta formação não foi avaliada no conjunto de dados ODE atualmente publicado.',
  'bi.places.unavailable':
    'Não foi possível carregar as observações desta formação.',
  'bi.places.observations': 'Observações: {count}, {span}',
  'bi.places.observationsUndated': 'Observações: {count}, datas não publicadas',
  'bi.places.firstLabel': 'Primeira observação (rótulo PDS)',
  'bi.places.announce': '{name}, instrumentos: {count}',
  'bi.places.uncovered':
    'Pegadas de observações só foram encontradas, no Orbital Data Explorer da NASA, para estes corpos: {bodies}. Nenhum serviço público de pegadas foi encontrado para este corpo.',
  'bi.cities.label': 'Cidades em 3D',
  'bi.cities.hint':
    'Cidades cujos edifícios são desenhados em 3D quando você se aproxima. Escolha uma para mergulhar nela.',
  'bi.cities.go': 'Mergulhar em {city}',
  'bi.cities.diving': 'Mergulhando em {city}',
  'bi.notable.label': 'Lugares notáveis',
  'bi.notable.hint':
    'Lugares nomeados pela UAI que valem a viagem. Escolha um para mergulhar; a nota diz por quê e de onde vem.',
  'bi.notable.go': 'Mergulhar em {place}',
  'bi.notable.diving': 'Mergulhando em {place}',
  'bi.notable.sources': 'Fontes',
  'bi.notable.iau': 'Ficha da UAI',
  'bi.cities.night':
    'É noite neste lugar na data exibida: só o clarão da cidade ilumina o solo.',
  'bi.notable.night':
    'É noite neste lugar na data exibida: o solo fica escuro.',
  'bi.notable.morning': 'Ir para a próxima manhã aqui',
  'bi.notable.polar':
    'Nesta estação o Sol quase não sobe neste lugar: o solo fica escuro.',
  'bi.landing.label': 'Locais de pouso',
  'bi.walk.show': 'Ver os passos dos astronautas',
  'bi.walk.state':
    '{people}, {day}. Cada linha une os lugares onde um deles esteve, encontrados nas fotos, nos filmes e nas falas da missão. Volte a esse dia e acelere o relógio: eles caminham.',
  'bi.walk.drove':
    'A linha verde é a rota do carro deles; quando estão a bordo, a própria linha se interrompe.',
  'bi.walk.untimed': 'Os horários de {people} nesse dia não foram publicados.',
  'bi.walk.before': 'Nesta data, ninguém caminhou aqui ainda.',
  'bi.route.show': 'Ver a rota dele',
  'bi.route.state':
    'Até {day}: {distance} percorridos em {sols} dias marcianos. Traçado:',
  'bi.route.partial':
    'Sua última posição publicada; depois ele andou mais longe.',
  'bi.route.before': 'Nesta data, o {rover} ainda não chegou a Marte.',
  'bi.landing.hint':
    'Onde as naves pousaram, em ordem de data. Escolha uma para mergulhar até ela. A nave em si não está desenhada.',
  'bi.landing.image':
    'Aqui a imagem do solo chega a {metres} m por pixel. A faixa da fonte informa a data dela, que não é a do pouso.',
  'bi.landing.noImage':
    'Não há imagem fina neste ponto exato: o que você vê é o mapa geral deste mundo.',
  'bi.impact.label': 'Pontos de impacto',
  'bi.impact.hint':
    'O que caiu na Lua, onde já foi localizado: estágios de foguete lançados de propósito, sondas no fim da missão, pousos que falharam. A LRO fotografou as marcas, menos a da LCROSS, que caiu numa sombra onde nenhuma câmera enxerga. Em ordem de data.',
  'bi.impact.image':
    'Aqui a imagem do solo chega a {metres} m por pixel. A faixa da fonte informa a data dela, que não é a do impacto.',
  'bi.impact.hintOther':
    'O que caiu neste mundo, em ordem de data. A nave em si não está desenhada.',
  'bi.landing.within':
    'A fonte a situa com uma margem de {km} km: a nave está em algum ponto desse círculo.',
  'bi.landing.noMargin': 'A fonte não dá margem de erro para esta posição.',
  'bi.landing.position': 'Posição',
  'bi.cities.name.lyon-bdtopo': 'Lyon',
  'bi.cities.name.marseille-bdtopo': 'Marselha',
  'bi.cities.name.toulouse-bdtopo': 'Toulouse',
  'bi.cities.name.nice-bdtopo': 'Nice',
  'bi.cities.name.bordeaux-bdtopo': 'Bordéus',
  'bi.cities.name.lille-bdtopo': 'Lille',
  'bi.cities.name.nantes-bdtopo': 'Nantes',
  'bi.cities.name.strasbourg-bdtopo': 'Estrasburgo',
  'bi.cities.name.montpellier-bdtopo': 'Montpellier',
  'bi.cities.name.rennes-bdtopo': 'Rennes',
  'bi.cities.name.grenoble-bdtopo': 'Grenoble',
  'bi.cities.name.toulon-bdtopo': 'Toulon',
  'bi.cities.name.dijon-bdtopo': 'Dijon',
  'bi.cities.name.angers-bdtopo': 'Angers',
  'bi.cities.name.reims-bdtopo': 'Reims',
  'bi.cities.name.nimes-bdtopo': 'Nîmes',
  'bi.cities.name.saintetienne-bdtopo': 'Saint-Étienne',
  'bi.cities.name.newyork-opendata': 'Nova York',
  'bi.cities.name.london-overture': 'Londres',
  'bi.cities.name.amsterdam-3dbag': 'Amsterdã',
  'bi.cities.name.rotterdam-3dbag': 'Roterdã',
  'bi.cities.name.denhaag-3dbag': 'Haia',
  'bi.cities.name.utrecht-3dbag': 'Utrecht',
  'bi.cities.name.eindhoven-3dbag': 'Eindhoven',
  'bi.cities.name.chicago-overture': 'Chicago',
  'bi.cities.name.singapore-overture': 'Singapura',
  'bi.cities.name.sydney-overture': 'Sydney',
  'bi.cities.name.tokyo-plateau': 'Tóquio',
  'bi.cities.name.osaka-plateau': 'Osaka',
  'bi.cities.name.kyoto-plateau': 'Quioto',
  'bi.cities.name.vienna-fmzk': 'Viena',
  'bi.cities.name.munich-lod2': 'Munique',
  'bi.cities.name.cologne-lod2': 'Colônia',
  'bi.cities.name.sanfrancisco-datasf': 'São Francisco',
  'bi.cities.name.boston-bpda': 'Boston',
  'bi.cities.name.toronto-massing': 'Toronto',
  'bi.cities.name.buenosaires-tejido': 'Buenos Aires',
  'bi.cities.name.melbourne-footprints': 'Melbourne',
  'bi.cities.name.losangeles-overture': 'Los Angeles',
  'bi.cities.name.miami-overture': 'Miami',
  'bi.cities.name.seattle-overture': 'Seattle',
  'bi.cities.name.lasvegas-overture': 'Las Vegas',
  'bi.cities.name.saopaulo-overture': 'São Paulo',
  'bi.cities.name.warsaw-overture': 'Varsóvia',
  'bi.cities.name.stockholm-overture': 'Estocolmo',
  'bi.cities.name.prague-overture': 'Praga',
  'bi.cities.name.oslo-overture': 'Oslo',
  'bi.cities.name.paris-bdtopo': 'Paris',
  'bi.cities.name.berlin-lod2': 'Berlim',
  'bi.cities.name.nairobi-overture': 'Nairóbi',
  'bi.places.note':
    'Pegadas lidas no Orbital Data Explorer da NASA (PDS Geosciences Node), produtos criados até {date}. Um produto cuja pegada também cobre o antípoda da formação, como um mapa global, não é contado.',
  'inspect.title': 'O tempo em um ponto',
  'inspect.hint.pick':
    'Clique ou toque no globo, ou digite coordenadas, para ler as camadas ativas.',
  'inspect.hint.noLayers':
    'Nenhuma camada inspecionável está ativa. Ative uma camada de modelo (temperatura, pressão, umidade, chuva, nuvens ou vento) no painel meteorológico. O inspetor nunca ativa uma por você.',
  'inspect.hint.images':
    'As camadas de satélite e do NASA GIBS são imagens: não são lidas aqui.',
  'inspect.lat': 'Latitude',
  'inspect.lon': 'Longitude',
  'inspect.go': 'Ler este ponto',
  'inspect.center': 'Usar o centro da vista',
  'inspect.offGlobe': 'O centro da vista não está sobre o globo.',
  'inspect.badCoords':
    'Digite uma latitude de −90 a 90 e uma longitude de −180 a 180.',
  'inspect.details': 'Fonte e data',
  'inspect.expand': 'Mostrar o cartão completo',
  'inspect.collapse': 'Mostrar menos',
  'inspect.about': 'Sobre estes valores',
  'inspect.summary': 'Leituras neste ponto',
  'inspect.caveat':
    'Os valores são interpolados de uma grade de modelo. Não são uma medição neste ponto exato.',
  'inspect.selected': 'Ponto escolhido: {lat}, {lon}.',
  'inspect.var.temperature': 'Temperatura (2 m)',
  'inspect.var.pressure': 'Pressão ao nível do mar',
  'inspect.var.humidity': 'Umidade relativa',
  'inspect.var.precipitation': 'Precipitação',
  'inspect.var.cloudCover': 'Cobertura de nuvens (modelo)',
  'inspect.var.wind': 'Vento (10 m)',
  'inspect.msg.missing': 'O modelo não tem valor neste ponto.',
  'inspect.msg.outOfCoverage': 'Fora da cobertura da grade.',
  'inspect.msg.stale':
    'Desatualizado: a grade carregada é de outra hora, então nenhum valor é mostrado.',
  'inspect.msg.staleError':
    'A atualização falhou. A grade carregada é de outra hora, então nenhum valor é mostrado.',
  'inspect.msg.updating': 'Atualizando para a nova data…',
  'inspect.msg.outOfRange': 'Esta data está fora do alcance do modelo.',
  'inspect.msg.error': 'Não foi possível carregar os dados.',
  'inspect.msg.loading': 'Carregando…',
  'inspect.wind.calm': 'Calmaria: sem direção significativa',
  'inspect.wind.from': 'Origem: {dir} · {deg}°',
  'inspect.dir.N': 'N',
  'inspect.dir.NE': 'NE',
  'inspect.dir.E': 'L',
  'inspect.dir.SE': 'SE',
  'inspect.dir.S': 'S',
  'inspect.dir.SW': 'SO',
  'inspect.dir.W': 'O',
  'inspect.dir.NW': 'NO',
  'inspect.precip.rate': 'Taxa instantânea (GFS)',
  'inspect.precip.accumulation': 'Acumulada na hora anterior',
  'inspect.precip.none': 'Sem precipitação',
  'inspect.meta.source': 'Fonte',
  'inspect.meta.nature': 'Natureza',
  'inspect.meta.effective': 'Válido para',
  'inspect.meta.requested': 'Hora pedida',
  'inspect.meta.offset': '{h} h em relação à hora pedida',
  'inspect.meta.grid': 'Grade',
  'inspect.meta.gridValue': 'grade de {step}°, interpolada',
  'craft.approach': 'Aproximar-se na cena',
  'craft.approachNeedsExplo':
    'Aproximar-se na cena exige o modo Explo (distâncias reais).',
  'craft.presence.shown':
    '{name}: modelo posicionado na posição real. Tamanho ampliado e orientação ilustrativos, não são medições.',
  'craft.presence.loading': 'Carregando o modelo de {name}…',
  'craft.presence.failed':
    'Não foi possível carregar o modelo de {name}: só o marcador é exibido.',
  'craft.presence.unavailable':
    '{name} não tem posição nesta data: nenhum modelo é exibido.',
  'craft.presence.hidden': 'Modelo de {name} oculto: só o marcador é exibido.',
  'craft.presence.pending':
    '{name}: há um modelo 3D, mas ele é pequeno demais para ser visto daqui.',
  'craft.presence.retry': 'Tentar de novo',
  'craft.presence.suspended':
    '{name}: o modelo 3D só existe na escala real. Passe ao modo Exploração para vê-lo.',
  'craft.presence.goExplo': 'Passar para Exploração',
  'craft.presence.noModel':
    '{name}: posição real, só o marcador. A Galaxy não tem um modelo 3D confiável, então nenhum é desenhado.',
  'craft.presence.hide': 'Ocultar o modelo',
  'craft.presence.show': 'Mostrar o modelo',
  'craft.presence.fill': 'Luz de leitura (não física)',
  'craft.presence.leave': 'Voltar à visão geral',
  'webxr.menu.title': 'Destinos',
  'webxr.menu.hint': 'Aponte e use gatilho ou pinça · Fechar: pega esquerda',
  'webxr.tour.next':
    'Gatilho esquerdo: próximo · Aperto esquerdo: fechar a visita',
  'webxr.tour.wait': 'A visita continua sozinha',
  'webxr.tour.craftSkipped': 'Aproximação e inspeção de naves: não em RV.',
  'webxr.tour.viewSkipped': 'Ponto de vista pedido: não reproduzido em RV.',
  'webxr.tour.diveSkipped': 'Mergulho em um lugar: não mostrado em RV.',
  'webxr.tour.placeSkipped': 'Objeto inalcançável em RV: você fica aqui.',
  'webxr.tour.more':
    'Gatilho esquerdo: continuar · Aperto esquerdo: fechar a visita',
  'craft.presence.announceShown': 'Modelo de {name} exibido na cena',
  'craft.button': 'Inspecionar em 3D',
  'craft.issButton': 'Inspecionar a ISS em 3D',
  'craft.hubbleButton': 'Inspecionar o Hubble em 3D',
  'craft.aquaButton': 'Inspecionar o satélite Aqua em 3D',
  'craft.terraButton': 'Inspecionar o satélite Terra em 3D',
  'craft.noModel':
    'Não há aqui um modelo 3D confiável desta sonda: nada é desenhado em vez de uma forma inventada.',
  'craft.title': '{name}: inspeção em 3D',
  'craft.close': 'Fechar a inspeção',
  'craft.reset': 'Redefinir a vista',
  'craft.loading': 'Carregando o modelo 3D…',
  'craft.failed':
    'Não foi possível carregar o modelo 3D. A cena não foi alterada.',
  'craft.unavailable':
    'A inspeção em 3D não está disponível: o contexto gráfico não responde.',
  'craft.help':
    'Arraste ou use as setas para girar o modelo. Roda, pinça ou teclas + e - para ampliar. Home redefine a vista, Escape a fecha.',
  'craft.scale':
    'Escala de apresentação: aqui a nave é mostrada ampliada para poder ser inspecionada. Na cena astronômica ela também é mostrada em um tamanho ampliado fixo, na posição real; nenhum dos dois tamanhos é o tamanho real dela.',
  'craft.fidelity':
    'Modelo representativo da coleção 3D Resources da NASA. Suas proporções e detalhes são os do arquivo: este projeto não os conferiu com desenhos de engenharia.',
  'craft.rights':
    'A NASA indica que o conteúdo usado para renderizar modelos 3D geralmente não está sujeito a direitos autorais nos Estados Unidos (NASA Images and Media Usage Guidelines, lido em 2026-11-23). Nenhum apoio da NASA é sugerido.',
  'craft.parts': 'Peças nomeadas no arquivo',
  'craft.partsNone':
    'Este modelo é um único bloco: seu arquivo não nomeia peças separadas.',
  'craft.instruments': 'Instrumentos declarados no arquivo do PDS',
  'craft.instrumentsNoteFrom':
    'Fonte da lista: {publisher}. O modelo 3D não diz onde fica cada instrumento.',
  'craft.instrumentsNote':
    'A lista vem do registro de contexto do PDS, não do modelo 3D: o modelo não diz onde fica cada instrumento.',
  'craft.provenance': 'Procedência',
  'craft.source': 'Arquivo de origem',
  'craft.credit': 'Crédito: {credit}',
  'craft.file': '{kb} KB, {tris} triângulos, SHA-256 {hash}…',
  'craft.derived':
    'Arquivo servido derivado do arquivo da NASA (SHA-256 {hash}…): {count} referências a texturas que a NASA não publica foram removidas. Nada foi acrescentado nem inventado.',
  'craft.omitted':
    'Apresentação: {count} peças do arquivo da NASA, flutuando separadas da nave ({tris} triângulos), não são exibidas. O arquivo servido não é modificado.',
  'craft.dimensionsNote':
    'Dimensões documentadas, lidas na fonte citada: não são medidas no modelo, que é mostrado em outra escala, ampliada.',
  'craft.dimension': '{label}: {value} m, fonte:',
  'craft.opened': 'Inspecionando {name} em 3D.',
  'craft.closed': 'De volta à vista anterior.',
  'craft.partOn': '{part} destacada.',
  'craft.partOff': 'Destaque removido.',
  'sat.kind': 'Objeto em órbita',
  'sat.group.stations': 'Grupo: estações espaciais',
  'sat.group.visual': 'Grupo: objetos mais brilhantes',
  'sat.unknown': 'não publicado',
  'sat.norad': 'Número de catálogo NORAD',
  'sat.designator': 'Designação internacional (COSPAR)',
  'sat.period': 'Período orbital',
  'sat.minutes': '{n} min',
  'sat.altitudes': 'Altitude, do perigeu ao apogeu',
  'sat.altitudesValue': '{perigee} a {apogee} km',
  'sat.inclination': 'Inclinação',
  'sat.eccentricity': 'Excentricidade',
  'sat.epoch': 'Época dos elementos',
  'sat.validity': 'Elementos válidos',
  'sat.validityValue': 'de {from} a {to}',
  'sat.altitude': 'Altitude agora (SGP4)',
  'sat.km': '{n} km',
  'sat.speed': 'Velocidade agora (SGP4)',
  'sat.kmPerS': '{n} km/s',
  'sat.over': 'Sobre (SGP4)',
  'sat.outside':
    'Na data da cena estes elementos estão fora da validade: o objeto não é desenhado em vez de ser desenhado no lugar errado.',
  'sat.model.iss':
    'A ISS tem um modelo 3D (NASA 3D Resources). Você pode inspecioná-lo ou aproximar-se na cena: ele é mostrado em um tamanho ampliado fixo, na posição calculada.',
  'sat.model.hubble':
    'O Telescópio Espacial Hubble tem um modelo 3D (NASA 3D Resources). Você pode inspecioná-lo ou aproximar-se na cena: ele é mostrado em um tamanho ampliado fixo, na posição calculada.',
  'sat.model.aqua':
    'O satélite Aqua (sistema de observação da Terra da NASA) tem um modelo 3D (NASA 3D Resources). Você pode inspecioná-lo ou aproximar-se na cena: ele é mostrado em um tamanho ampliado fixo, na posição calculada.',
  'sat.model.terra':
    'O satélite Terra (sistema de observação da Terra da NASA) tem um modelo 3D (NASA 3D Resources). Você pode inspecioná-lo ou aproximar-se na cena: ele é mostrado em um tamanho ampliado fixo, na posição calculada.',
  'sat.model.none':
    'Não há modelo 3D deste objeto: continua sendo um ponto em vez de uma forma inventada.',
  'sat.source':
    'Elementos do CelesTrak (18th Space Defense Squadron), lidos em {date} UTC pelo serviço de dados do Galaxy e propagados com SGP4. O erro cresce alguns quilômetros por dia em torno da época. Altitude, velocidade e posição são calculadas, não medidas.',
  'sat.opened': '{name}: ficha do satélite aberta.',
  'sat.search.label': 'Encontrar um satélite',
  'sat.search.placeholder': 'Digite um nome, por exemplo ISS',
  'sat.follow': 'Seguir este objeto',
  'sat.unfollow': 'Parar de seguir',
  'sat.following':
    '{name}: a câmera segue o objeto. Gire, aproxime ou pare de seguir a qualquer momento.',
  'sat.followChip': 'Seguindo {name}',
  'sat.followEnded': '{name}: acompanhamento encerrado.',
  'sat.followEndedOutside':
    '{name}: acompanhamento encerrado, os elementos não são válidos nesta data.',
  'sat.followEndedNoSolution':
    '{name}: acompanhamento encerrado, o SGP4 não tem posição para esta data.',
  'sat.path':
    'Traçado da órbita: um período à frente da data da cena, calculado pelo SGP4 a partir dos elementos. Não é uma medição, e nenhum traçado do passado é desenhado. As setas mostram o sentido do movimento.',
  'sat.pathTruncated':
    'O traçado termina onde os elementos deixam de ser válidos.',
  'sx.open': 'Explorar este sistema',
  'sx.unavailable': 'Não foi possível carregar a exploração do sistema.',
  'sx.title': 'O sistema {name}',
  'sx.back': 'Voltar à vizinhança',
  'sx.reset': 'Sistema inteiro',
  'sx.compare': 'Comparar com o Sistema Solar',
  'sx.scale':
    'Uma unidade é uma unidade astronômica (a distância Terra-Sol). As órbitas são desenhadas de frente.',
  'sx.field': 'Campo de visão: {au} UA de largura',
  'sx.help':
    'Arraste para girar, role ou faça pinça para aproximar, toque numa estrela ou numa órbita. Teclado: setas para girar, + e - para aproximar, Home para o sistema inteiro, Esc para voltar à vizinhança. A lista dá o mesmo acesso.',
  'sx.list': 'Neste sistema',
  'sx.listStar': '{name} (estrela)',
  'sx.listPlanet': '{name} (planeta)',
  'sx.listPlanetNoOrbit': '{name} (planeta, órbita não desenhada)',
  'sx.opened':
    'Sistema {name} aberto: {stars} estrelas no catálogo, {planets} planetas catalogados.',
  'sx.selected': '{name} selecionado',
  'sx.closed': 'De volta à vizinhança solar.',
  'sx.archiveUnavailable':
    'Não foi possível ler o arquivo de planetas: apenas as estrelas são mostradas.',
  'sx.doc.noPlanets':
    'Nenhuma órbita a desenhar: o arquivo não lista nenhum planeta para este sistema (instantâneo de {date}). Isso não significa que ele não tenha.',
  'sx.doc.noAxis':
    'Nenhuma órbita a desenhar: seus planetas não têm semieixo maior nem massa estelar para derivá-lo. Seus dados estão na lista.',
  'sx.missingHosts':
    'Reconhecidos na camada do céu mas ausentes do instantâneo detalhado: {hosts}.',
  'sx.star.separation': 'Separação projetada de {name}',
  'sx.star.separationValue':
    '{au} UA (derivada das posições do catálogo: um mínimo, a distância ao longo da linha de visada é desconhecida)',
  'sx.star.teff': 'Temperatura efetiva',
  'sx.star.radius': 'Raio',
  'sx.star.mass': 'Massa',
  'sx.star.noHost': 'Nenhum planeta do arquivo é atribuído a esta estrela.',
  'sx.star.hostOf':
    'NASA Exoplanet Archive: hospedeira "{host}", {count} planetas catalogados desenhados ou listados aqui.',
  'sx.star.trueSize':
    'A estrela é desenhada com seu raio publicado; seu ponto mantém um tamanho constante na tela para encontrá-la de longe.',
  'sx.star.archiveStars':
    'O arquivo conta {n} estrelas neste sistema; o catálogo da vizinhança agrupa {m} aqui (uma companheira a mais de um minuto de arco tem seu próprio marcador).',
  'sx.planet.star': 'Estrela hospedeira',
  'sx.planet.eccentricity': 'Excentricidade',
  'sx.planet.eccZero': '0 (publicada; muitas vezes fixada em zero pelo ajuste)',
  'sx.planet.eccUnknown':
    'não publicada: a órbita é um círculo tracejado no semieixo maior',
  'sx.planet.range': 'Distância à estrela',
  'sx.planet.rangeValue': 'de {q} a {Q} UA',
  'sx.planet.inclination': 'Inclinação',
  'sx.planet.mass': 'Massa',
  'sx.planet.noOrbit':
    'Nem semieixo maior nem massa estelar para derivá-lo: a órbita não é desenhada.',
  'sx.planet.position':
    'Não se sabe onde o planeta está na órbita: seu nome marca a órbita, não o planeta.',
  'sx.planet.radiusCalculated':
    'Seu raio não foi medido: o arquivo o calcula a partir da massa.',
  'sx.planet.controversial': 'O arquivo marca este planeta como controverso.',
  'sx.planet.circumbinary':
    'O arquivo o classifica como circumbinário (em órbita de duas estrelas).',
  'sx.tag.calculated': 'valor calculado pelo arquivo',
  'sx.tag.zoneInput': 'dado de entrada calculado pelo arquivo',
  'sx.tag.derived': 'valor derivado aqui, terceira lei de Kepler',
  'sx.tag.minimum': 'massa mínima, m sin i',
  'sx.tag.trueMass': 'massa',
  'sx.unit.kelvin': '{v} K',
  'sx.unit.solarRadii': '{v} raios solares',
  'sx.unit.solarMasses': '{v} massas solares',
  'sx.unit.earthMasses': '{v} massas terrestres',
  'sx.unit.degrees': '{v}°',
  'sx.table.title': 'Comparar os planetas',
  'sx.table.planet': 'Planeta',
  'sx.table.caption':
    'Período em dias, semieixo maior em UA, massa em massas terrestres, raio em raios terrestres. † calculado pelo arquivo; ‡ derivado aqui (terceira lei de Kepler); ≥ massa mínima (m sin i); um traço: não publicado.',
  'sx.compare.note':
    'Círculos cinza tracejados: as órbitas dos planetas do Sistema Solar na mesma escala (semieixos maiores, NSSDCA), centradas em {name}.',
  'sx.compare.ring': '{name} (Sistema Solar)',
  'sx.hz': 'Zona habitável (calculada)',
  'sx.hz.note':
    'Faixas verdes: a zona habitável calculada aqui (Kopparapu et al. 2014, modelo climático de um planeta semelhante à Terra), desenhada em torno de {name}. Pálida: limites otimistas (Marte primitivo a Vênus recente); marcada: limites conservadores. É uma faixa de modelo, não uma medição nem um veredito de habitabilidade. A luminosidade é derivada do raio e da temperatura da estrela. Apenas a estrela hospedeira é contada: a luz de uma estrela companheira é ignorada. Um planeta dentro da zona não é por isso habitável.',
  'sx.hz.zone': 'Zona habitável (calculada)',
  'sx.hz.zoneValue': '{a} a {b} UA conservadora; {c} a {d} UA otimista',
  'sx.hz.unavailable':
    'Não calculada: o arquivo não publica o raio e a temperatura desta estrela, ou a temperatura está fora de 2600 a 7200 K (validade do modelo).',
  'sx.hz.insolation': 'Luz recebida (calculada)',
  'sx.hz.insolationValue':
    '{v} vezes a da Terra, no semieixo maior; média em uma órbita {m} vezes',
  'sx.hz.place': 'Em relação à zona habitável',
  'sx.hz.insolationAxis':
    '{v} vezes a da Terra, no semieixo maior (excentricidade não publicada: sem média na órbita)',
  'sx.hz.placeValue':
    '{p}; julgado no semieixo maior, uma órbita excêntrica pode sair da zona',
  'sx.hz.circumbinary':
    'Não calculada: estes planetas orbitam um par de estrelas, o que este modelo de uma só estrela não cobre.',
  'sx.hz.place.tooHot': 'mais perto que o limite interno otimista',
  'sx.hz.place.optimisticInner': 'na zona otimista, dentro da conservadora',
  'sx.hz.place.conservative': 'na zona conservadora',
  'sx.hz.place.optimisticOuter': 'na zona otimista, além da conservadora',
  'sx.hz.place.tooCold': 'mais longe que o limite externo otimista',
  'sx.res.near': 'perto de {p}:{q} (diferença de {d} %)',
  'sx.res.label': 'Razão de períodos',
  'sx.res.in': '{r} com o próximo planeta interior ({name})',
  'sx.res.out': '{r} com o próximo planeta exterior ({name})',
  'sx.res.note':
    'As razões de períodos usam apenas períodos orbitais publicados. “Perto de” significa a menos de 1 % de uma razão de números inteiros pequenos, o que não é uma ressonância: seria preciso o ângulo ressonante, que exige longitudes orbitais que este arquivo não dá aqui. Uma razão escolhida ao acaso cai tão perto de uma dessas frações em cerca de {v} % dos casos, se as razões fossem sorteadas log-uniformemente entre 1,05 e 6. Ilustra a proximidade sob essa hipótese; não é uma probabilidade astrofísica nem uma probabilidade de ressonância.',
  'sx.read.title': 'Como ler esta vista',
  'sx.read.measured':
    'Medido: a posição, a distância e o movimento das estrelas (Gaia DR3 ou HYG), e a separação projetada entre duas estrelas do sistema.',
  'sx.read.catalogued':
    'Catalogado: os planetas e suas órbitas, do NASA Exoplanet Archive (instantâneo de {date}). Cada valor diz quando o arquivo o calculou em vez de tirá-lo de uma publicação.',
  'sx.read.derived':
    'Derivado aqui: um semieixo maior calculado a partir do período e da massa estelar (terceira lei de Kepler), indicado como tal.',
  'sx.read.illustrative':
    'Ilustrativo: as órbitas são desenhadas de frente porque sua orientação no céu não é publicada (o nó nunca, a inclinação raramente); uma faixa vai da menor à maior distância à estrela; um círculo tracejado indica uma excentricidade não publicada; as cores só distinguem as órbitas.',
  'sx.read.unknown':
    'Desconhecido: onde cada planeta está na órbita, a inclinação das órbitas, a distância entre as estrelas ao longo da linha de visada. Nada é desenhado para isso.',
  'sx.sources':
    'Estrelas: catálogo da vizinhança (Gaia DR3 ou HYG). Planetas e estrela hospedeira: NASA Exoplanet Archive, tabela pscomppars, instantâneo de {date}.',
  'sx.sourcesStars': 'Estrelas: catálogo da vizinhança (Gaia DR3 ou HYG).',
  'sx.star.spectral': 'Tipo espectral (catálogo da vizinhança)',
  'sx.star.spectralArchive': 'Tipo espectral (arquivo)',
  'sx.backSky': 'Voltar ao céu',
  'sx.closedSky': 'De volta ao céu.',
  'sx.unknownHost':
    'Este sistema planetário não está no catálogo do céu: a exploração não abre.',
  'sx.star.distanceArchive': 'Distância ao Sol (arquivo)',
  'sx.star.originArchive':
    'Estrela conhecida só pelo NASA Exoplanet Archive (não está no catálogo da vizinhança): suas outras estrelas, se houver, não são posicionadas, pois o arquivo dá o número delas, não as posições.',
  'sx.star.circumbinary':
    'Pelo menos um planeta gira aqui em torno de um PAR de estrelas (circumbinário no arquivo): sua órbita é desenhada em torno do centro do sistema, e nenhuma estrela isolada é desenhada ali, pois as posições das duas estrelas não estão nos dados.',
  'sx.star.archiveStarsSky': 'O arquivo conta {n} estrelas neste sistema.',
  'sx.helpSky':
    'Arraste para girar, role ou faça pinça para aproximar, toque numa estrela ou numa órbita. Teclado: setas para girar, + e - para aproximar, Home para o sistema inteiro, Esc para voltar ao céu. A lista dá o mesmo acesso.',
  'sx.read.measuredSky':
    'Publicado: a distância do sistema e os parâmetros de sua estrela hospedeira, como o arquivo os dá.',
  'sx.sourcesSky':
    'Estrela e planetas: NASA Exoplanet Archive, tabela pscomppars, instantâneo de {date}.',
  'obs.label': 'Continuar observando',
  'obs.tour': 'Visita guiada: {title}',
  'obs.tourPlace': 'Visita guiada: {title} ({place})',
  'obs.orbit': '{probe}, em órbita desde {date}',
  'obs.contact': '{probe}, em contato com o corpo em {date}',
  'obs.flyby': '{probe}, sobrevoo em {date}',
  'obs.mission': '{probe}, missão declarada para este corpo',
  'obs.missionFrom': '{probe}, junto a este corpo desde {date}',
  'obs.bodyOrbit': '{body}: inserção orbital em {date}',
  'obs.bodyContact': '{body}: contato em {date}',
  'obs.bodyFlyby': '{body}: máxima aproximação em {date}',
  'obs.bodyMission': '{body}: alvo da missão',
  'obs.bodyMissionFrom': '{body}: junto a este corpo desde {date}',
  'obs.seen': 'Ver o lado que a sonda fotografou, iluminado como em {date}',
  'obs.seenFrom': 'Ver como a {probe} viu em {date}',
  'obs.inspect': 'Inspecionar {probe} em 3D',
  'obs.event': 'Próximo evento: {event}, em {date}',
  'earthEvents.fireballs.label': 'Bolas de fogo (NASA/JPL)',
  'earthEvents.fireballs.note':
    'Os maiores meteoros vistos pelos sensores do governo dos Estados Unidos nos {days} dias anteriores à data da cena. O círculo cresce com a energia, em quilotons de TNT (kt). A lista não está completa, e a NASA não verificou cada evento. A massa é calculada a partir da energia e da velocidade.',
  'earthEvents.fireballs.altitude': 'clarão a {altitude} de altitude',
  'earthEvents.fireballs.speed': '{speed} km/s',
  'earthEvents.fireballs.mass': 'cerca de {mass} t',
  'earthEvents.meteorites.label': 'Meteoritos (Museu de Londres)',
  'earthEvents.meteorites.note':
    'As pedras do céu que alguém viu cair e que depois foram encontradas, desde o ano 861, as mais pesadas achadas por acaso (uma tonelada ou mais), e as da Lua e de Marte. Só são desenhadas as conhecidas na data da cena: volte no tempo e o mapa se esvazia. O círculo cresce com o peso. O catálogo termina em junho de 2002.',
  'earthEvents.meteorites.search': 'Procurar um meteorito pelo nome',
  'earthEvents.meteorites.stone': 'pedra',
  'earthEvents.meteorites.iron': 'ferro',
  'earthEvents.meteorites.mixed': 'pedra e ferro',
  'earthEvents.meteorites.seen': 'visto caindo',
  'earthEvents.meteorites.found': 'encontrado',
  'earthEvents.meteorites.moon': 'vindo da Lua',
  'earthEvents.meteorites.mars': 'vindo de Marte',
  'earthEvents.meteorites.vesta': 'vindo provavelmente de Vesta',
  'earthEvents.meteorites.unweighed': 'peso não publicado',
  'earthEvents.cyclones.label': 'Furacões, tufões, ciclones',
  'earthEvents.cyclones.note':
    'Um só fenômeno, três nomes: ele muda com o oceano. Primeiro os da data exibida, depois os mais fortes desde 2000. A rota fica mais vermelha com o vento, na mesma escala americana em toda parte.',
  'earthEvents.cyclones.none':
    'Nenhuma tempestade dessa força nesta data. As mais fortes desde 2000:',
  'earthEvents.cyclones.search': 'Buscar uma tempestade pelo nome',
  'earthEvents.cyclones.unnamed': 'Sem nome',
  'earthEvents.cyclones.hurricane': 'furacão de categoria {category}',
  'earthEvents.cyclones.typhoon': 'tufão de categoria {category}',
  'earthEvents.cyclones.cyclone': 'ciclone de categoria {category}',
  'earthEvents.cyclones.wind': 'vento de até {wind}',
  'earthEvents.cyclones.land': 'até {wind} sobre terra',
  'earthEvents.cyclones.days': '{days} dias de vida',
  'earthEvents.cyclones.provisional': 'registro provisório',
  'earthEvents.craters.label': 'Crateras de impacto',
  'earthEvents.craters.note':
    'As 200 crateras que comprovadamente são obra de uma rocha vinda do espaço. De longe, uma marca; de perto, o círculo tem o tamanho publicado da cratera, mesmo quando nada aparece no solo. A idade vai de alguns anos a dois bilhões de anos: por isso são desenhadas em qualquer data. A maioria está gasta ou enterrada.',
  'earthEvents.craters.search': 'Procurar uma cratera pelo nome',
  'earthEvents.craters.range': '{low} a {high}',
  'earthEvents.craters.years': '{count} anos',
  'earthEvents.craters.manyYears': '{count} de anos',
  'earthEvents.craters.about': 'cerca de {age}',
  'earthEvents.craters.under': 'no máximo {age}',
  'earthEvents.craters.over': 'no mínimo {age}',
  'earthEvents.craters.between': 'entre {low} e {age}',
  'earthEvents.craters.doubtful': '(a confirmar)',
  'earthEvents.craters.crystalline': 'em rocha dura como o granito',
  'earthEvents.craters.sedimentary': 'em rocha em camadas como o calcário',
  'earthEvents.craters.mixed': 'em rochas em camadas e na rocha dura abaixo',
  'earthEvents.craters.coarse':
    'lugar publicado com margem de dois quilômetros',
  'earthEvents.craters.ice': 'no gelo',
  'obs.route': 'Ver a rota percorrida em Marte',
  'obs.satellites': 'Mostrar os satélites em órbita',
  'obs.neighbourhood': 'Ir para a vizinhança solar',
  'obs.back': 'Voltar para {body}, {date}',
  'obs.note':
    'Cada link vem de uma medição ou de um registro incluídos no Galaxy.',
  'ed.title': 'Observações da atmosfera',
  'ed.info':
    'Hubble (OPAL), observada em {date}, a partir de um mapa de origem de {px} px de largura; {share} da superfície é completada com cores médias medidas, sem detalhe inventado.',
  'ed.scene':
    'Data da cena: {date}. Nada é interpolado entre duas observações, e a fase de rotação do planeta não é datada: as longitudes de suas formações não são as da cena.',
  'ed.limits':
    'Ao comparar observações: as cores de todas são calculadas do mesmo modo, a partir das medidas do Hubble. A cobertura e a resolução diferem: parte do que muda pode vir daí, não do planeta.',
  'ed.compare': 'Comparar com {date}',
  'ed.loading': 'Carregando a observação de {date}…',
  'ed.unavailable':
    'A observação de {date} não pôde ser carregada: a de {shown} continua na tela.',
  'ed.announce': 'Observação de {date} exibida',
  // D'où viennent la forme et l'axe d'Hauméa et de Quaoar (`ui/shapeOriginBlock`).
  'bi.shapeOrigin':
    'Este mundo passou na frente de uma estrela em {date}: naquela noite foram medidos seu eixo e seu anel. Sua forma é a que melhor concorda com a sombra vista então e com as variações do seu brilho. Não se sabe em que sentido ele gira: a Galaxy o faz girar no sentido de suas luas.',
  'bi.shapeOrigin.assumed':
    'A forma desta lua foi medida graças a uma estrela que ela escondeu em {date} e às variações do seu brilho. Supõe-se que o seu eixo de rotação seja o de Haumea, como essa medição sugere, e não se sabe que face ela mostra numa data qualquer.',
  'bi.shapeOrigin.locked':
    'A forma desta lua foi medida graças a uma estrela que ela escondeu em {date} e às variações do seu brilho. Esse brilho acompanha a sua órbita: como a nossa Lua, ela mostra sempre a mesma face ao mundo em torno do qual gira, e é assim que é desenhada aqui. Supõe-se que o seu eixo seja perpendicular à sua órbita.',
  'bi.shapeOrigin.twins':
    'A forma destes dois asteroides foi medida graças a uma estrela que ambos esconderam em {date} e às variações do seu brilho. Este mede {size} km. Eles giram um em torno do outro mostrando sempre a mesma face, cada um com o lado mais comprido apontado para o outro, e é assim que são desenhados aqui. Uma grande depressão, possível no sul de Menoetius, não é desenhada.',
  'bi.shapeOrigin.imaged':
    'A New Horizons fotografou esta lua de longe em julho de 2015: poucas imagens, insuficientes para fazer o seu mapa. Ela é desenhada como um ovo de {size} km, o tamanho medido, sobre o eixo medido, conhecido com cerca de 10 graus de margem. A duração do seu dia não é conhecida com precisão suficiente para dizer que face ela mostra hoje: a que você vê é arbitrária.',
  'bi.shapeOrigin.twoLobes':
    'As imagens mostram dois lóbulos colados, que não são desenhados.',
  'bi.shapeOrigin.closeUp':
    'A Galileo fotografou esta lua em {date}. Ela é desenhada como um ovo de {size} km, o tamanho que a NASA publica, com o seu eixo longo voltado para Ida. É uma suposição: a foto mais próxima permite isso, sem provar. As suas crateras não são desenhadas.',
  'bi.shapeOrigin.lobes':
    'Dois corpos que se tocam, de {near} e {far} m, desenhados com as dimensões que a equipe da missão leu nas fotos tiradas pela Lucy em {date}, com margem de 10%. O lugar onde se tocam estava na sombra: não se conhece a espessura do pescoço. Como a nossa Lua, ela mostra sempre o mesmo lado ao mundo em torno do qual gira.',
  'bi.shapeOrigin.top':
    'No lado que a Lucy viu em {date}, o relevo é real: a Galaxy o mediu comparando 27 das suas fotos, tiradas de ângulos diferentes, como fazem os nossos dois olhos. No resto, o solo é o pião liso publicado pela equipe da missão. A duração do seu dia não é conhecida com precisão suficiente para dizer qual face ele mostra hoje: longe dessa data, a que você vê é arbitrária.',
  'bi.shapeOrigin.lightCurve':
    'Nenhuma sonda viu ainda este mundo. Sua forma é um ovo de {size} km, deduzido das variações do seu brilho e das estrelas que ele ocultou. Seu eixo e a duração do seu dia são conhecidos com precisão suficiente para dizer que face ele mostra em uma data. Seus vales e saliências são desconhecidos, por isso não são desenhados: a Lucy vai fotografá-los.',
  'bi.shapeOrigin.lostPhase':
    'A forma deste mundo vem de 37 estrelas que ele escondeu entre 2011 e 2025 e das variações do seu brilho: um ovo que gira em pouco menos de 18 horas. Essa duração não é conhecida com precisão suficiente para dizer que face ele mostra hoje: a que você vê é arbitrária. Um globo simplesmente achatado, girando duas vezes mais rápido, continua possível.',
  'bi.shapeOrigin.ringed':
    'As estrelas que este mundo escondeu deram o seu tamanho e o lugar dos seus anéis. Ele é desenhado como um ovo de {size} km, a forma que melhor concorda com essas passagens, e supõe-se que o seu eixo seja o dos seus anéis. O sentido da sua rotação e a face que ele mostra em uma data dada não são conhecidos.',
  'bi.shapeOrigin.changingRings':
    'Os seus anéis mudam de uma observação para outra: estes são os valores médios publicados até 2023. São muito finos e escuros, e esta ajuda de instrumento os clareia para que se possa vê-los. A sua claridade não foi medida: supõe-se igual à do seu solo.',
  'bi.shapeOrigin.severalRings':
    'Os seus anéis são muito estreitos e muito escuros, e a imagem os mostra assim. Esta ajuda de instrumento os clareia para que se possa vê-los.',
  'bi.shapeOrigin.assisted': 'Clarear o anel ({gain} vezes)',
  'bi.shapeOrigin.ring':
    'Seu anel devolve muito pouca luz, e a imagem o mostra tão escuro quanto ele é. Esta ajuda de instrumento o clareia para que se possa vê-lo.',
  'bi.shapeOrigin.assistedRings': 'Clarear os anéis ({gain} vezes)',
  'bi.shapeOrigin.faintRings':
    'Vistos de frente, seus dois anéis barram menos de 1% da luz que os atravessa, e a imagem os mostra assim: quase invisíveis. Esta ajuda de instrumento os clareia. A claridade da sua poeira não foi medida: supõe-se que seja tão escura quanto o solo de Quaoar. Uma parte do anel externo é muito mais densa, mas não se sabe onde ela está hoje nem qual é o seu comprimento: ela não é desenhada.',
  'bi.shapeOrigin.arcs':
    'Seus anéis são tão finos e tão escuros que a Voyager 2 teve de olhá-los contra a luz para vê-los bem, e a imagem os mostra assim: invisíveis. Esta ajuda de instrumento os clareia. O brilho é o que o telescópio Webb mediu em luz infravermelha em 2022. Dois arcos mais densos do anel externo, Fraternité e Égalité, são posicionados pelo seu movimento, acompanhado desde 1989; outros dois, Liberté e Courage, tinham desaparecido em 2009 e não são desenhados.',
  // Un monde absent à la date de la scène (`ui/lifespanBlock`).
  'life.over':
    '{body} não existe mais na data da cena. A Galaxy mostra este mundo até {date}.',
  'life.notYet':
    '{body} ainda não existe na data da cena. A Galaxy mostra este mundo a partir de {date}.',
  'life.go': 'Ir para {date}',
  // Un corps qui culbute (`ui/tumbleBlock`).
  'tb.title': 'A sua orientação',
  'tb.period': 'de {from} a {to}',
  'tb.known':
    'Nesta data, {body} mostra a sua face verdadeira, com margem de menos de dez graus: a Galaxy calculou o seu movimento a partir das fotos da Cassini e da atração de Saturno e de Titã.',
  'tb.unknown':
    '{body} gira de forma caótica: a sua orientação nesta data não é conhecida, e a face mostrada é arbitrária. A Galaxy conhece a sua orientação verdadeira {periods}.',
  // Couleur mesurée ou relief imaginé (`ui/imaginedReliefBlock`).
  'im.title': 'Aspecto do solo',
  'im.measured': 'Cor medida',
  'im.imagined': 'Relevo imaginado',
  'im.loading': 'Carregando o relevo imaginado…',
  'im.unavailable':
    'O relevo imaginado não pôde ser carregado: o tom uniforme continua na tela.',
  'im.note':
    'Este relevo é imaginado: nenhuma sonda viu este solo de perto. Só a cor e o brilho médios são medidos, a partir da Terra.',
  'im.credit':
    'Desenho: Solar System Scope (CC BY 4.0), com a cor ajustada pela Galaxy às medidas.',
  // Un monde dont seule la clarté est mesurée, et dont l'image est générée par Galaxy.
  'im.brightness': 'Brilho medido',
  'im.note.generated':
    'Este relevo é imaginado: não vem de nenhuma foto. Só o brilho médio deste solo é medido.',
  'im.credit.generated': 'Imagem gerada pela Galaxy.',
  'im.announce.brightness': 'Brilho medido exibido',
  'im.announce.measured': 'Cor medida exibida',
  'im.announce.imagined': 'Relevo imaginado exibido',
  'sky.look.label': 'Olhar para o céu',
  'sky.look.value': 'elevada {deg}°',
  'sky.look.reset': 'Horizonte',
  'sky.look.resetHint': 'Voltar ao horizonte',
  'sky.look.hint':
    'Elevar a visada para o céu (setas do teclado); a câmera não se desloca.',
  // ── laboratoire scientifique (GAL-SCIENCE-LAB-001), généré par labtext.py ──
  'lab.title': 'Laboratório científico',
  'lab.close': 'Fechar o laboratório',
  'lab.tablist': 'Experimentos',
  'lab.exp.gravity': 'Gravidade',
  'lab.exp.gravity.blurb':
    'Pesar, soltar e lançar o mesmo objeto em mundos diferentes.',
  'lab.exp.scale': 'Escalas',
  'lab.exp.scale.blurb':
    'Colocar mundos lado a lado em uma escala comum e cronometrar a luz entre eles.',
  'lab.exp.orbit': 'Órbitas',
  'lab.exp.orbit.blurb':
    'Girar Io, Europa e Ganimedes e ver o que seus períodos implicam.',
  'lab.bodies.label': 'Mundos para comparar',
  'lab.bodies.add': 'Adicionar um mundo',
  'lab.bodies.addNone': 'Adicionar um mundo…',
  'lab.bodies.remove': 'Remover {name}',
  'lab.bodies.max': 'Até {max} mundos por vez.',
  'lab.bodies.open': 'Mostrar {name} na cena',
  'lab.bodies.group.planet': 'Planetas',
  'lab.bodies.group.moon': 'Luas',
  'lab.bodies.group.other': 'Outros mundos',
  'lab.bodies.group.star': 'Estrela',
  'lab.nature.measured': 'Medido',
  'lab.nature.derived': 'Deduzido pelo catálogo',
  'lab.nature.calculated': 'Calculado pelo laboratório',
  'lab.source': 'Fonte: {source}',
  'lab.unavailable.absent': 'Indisponível para este mundo',
  'lab.unavailable.declaredUnknown': 'Não publicado: {reason}',
  'lab.unavailable.unsourced': 'Ainda sem fonte',
  'lab.unavailable.illustrative':
    'Só existe um valor ilustrativo, por isso não é usado',
  'lab.unavailable.missingInput':
    'Não é possível calcular: {missing} indisponível',
  'lab.field.massKg': 'massa',
  'lab.field.radiusKm': 'raio',
  'lab.field.gravity': 'gravidade de referência',
  'lab.assumptions': 'Hipóteses e limites',
  'lab.sceneKept':
    'A cena fica como você a deixou: o laboratório nunca altera sua data, velocidade nem câmera.',
  'lab.opened': 'Laboratório aberto: {experiment}',
  'lab.card.button': 'Comparar no laboratório',
  'lab.card.note':
    'Peso, velocidade de escape, tamanho e tempo de luz frente a outros mundos.',
  'lab.card.unavailable':
    'O raio deste mundo não foi publicado, então ele não pode entrar nos experimentos de gravidade e de escalas.',
  'lab.loading': 'Carregando o experimento…',
  'lab.loadFailed':
    'Não foi possível carregar este experimento. Tente novamente.',
  'lab.g.objectMass': 'Massa do objeto',
  'lab.g.height': 'Altura da queda',
  'lab.g.speed': 'Velocidade da animação',
  'lab.g.speed.slow': 'Câmera lenta ×0,25',
  'lab.g.speed.real': 'Tempo real',
  'lab.g.speed.fast': 'Acelerado ×4',
  'lab.g.drop': 'Soltar',
  'lab.g.reset': 'Voltar ao topo',
  'lab.g.massVsWeight':
    'A massa é a quantidade de matéria do objeto: é a mesma em todos os mundos. O peso é a força que a gravidade exerce sobre essa massa: muda de um mundo para outro.',
  'lab.g.mass': 'Massa do mundo',
  'lab.g.gravity': 'Gravidade de referência',
  'lab.g.gravity1Bar': 'Gravidade no nível de 1 bar',
  'lab.g.weight': 'Peso do objeto',
  'lab.g.weightRatio': '{ratio} × seu peso na Terra',
  'lab.g.escape': 'Velocidade de escape',
  'lab.g.fall': 'Tempo de queda',
  'lab.g.impact': 'Velocidade na chegada',
  'lab.g.oneBarNote':
    'Um planeta gigante não tem superfície sólida. Seu nível de referência é o de pressão de 1 bar, e uma queda ali é um experimento mental.',
  'lab.g.outOfValidity':
    'Além da gravidade constante: g muda {pct} nessa altura, então a queda é apenas indicativa.',
  'lab.g.noFall': 'Sem queda: a gravidade de referência está indisponível.',
  'lab.g.assume1':
    'Sem resistência do ar: em um dado mundo todos os objetos caem do mesmo jeito.',
  'lab.g.assume2':
    'Gravidade constante durante a queda, válida enquanto g mudar menos de 2 % (altura abaixo de 1 % do raio). Além disso, o resultado é sinalizado.',
  'lab.g.assume3':
    'A velocidade de escape supõe um mundo esférico, sem rotação nem atmosfera. É calculada a partir da massa e do raio publicados, não medida.',
  'lab.g.assume4':
    'Os pesos usam a gravidade de referência publicada. Onde ela não é publicada, o peso fica indisponível em vez de ser reconstruído com massa e raio.',
  'lab.g.chart': 'Objetos caindo com a gravidade de cada mundo escolhido',
  'lab.g.fallSummary': '{name}: {time} para {height}',
  'lab.g.timer': '{time} s',
  'lab.s.reference': 'Comparar com',
  'lab.s.zoom': 'Zoom',
  'lab.s.zoom.fit': 'Ajustar ao maior',
  'lab.s.zoom.on': 'Zoom em {name}',
  'lab.s.sameScale':
    'Cada mundo é desenhado na mesma escala e nada é ampliado. O zoom muda a escala de todos os mundos juntos, então as proporções continuam verdadeiras.',
  'lab.s.scaleBar': 'Barra de escala: {length}',
  'lab.s.locator': '{name}: marcador de localização, fora de escala',
  'lab.s.offFrame': '{name} ultrapassa o quadro',
  'lab.s.radius': 'Raio',
  'lab.s.conv.equatorial1Bar':
    'Raio equatorial no nível de 1 bar (sem superfície sólida)',
  'lab.s.conv.equatorial': 'Raio equatorial (metade do diâmetro equatorial)',
  'lab.s.conv.volumetric': 'Raio de mesmo volume',
  'lab.s.conv.halfDiameter': 'Metade de um diâmetro publicado',
  'lab.s.conv.published': 'Raio publicado, convenção não indicada',
  'lab.s.diameterRatio': 'Diâmetro ×{ratio}',
  'lab.s.volumeRatio': 'Volume ×{ratio}',
  'lab.s.volumeUnavailable':
    'Razão de volume não mostrada: esse raio não dá o volume do mundo.',
  'lab.s.ratioSame': 'Referência',
  'lab.s.distances': 'Distâncias e luz',
  'lab.s.axis': 'Eixo',
  'lab.s.axis.linear': 'Linear',
  'lab.s.axis.log': 'Logarítmico',
  'lab.s.logBadge': 'Eixo logarítmico: cada marca vale dez vezes a anterior',
  'lab.s.linearBadge': 'Eixo linear',
  'lab.s.date': 'Distâncias ao Sol e à Terra na data da cena, {date}.',
  'lab.s.position': 'Posições de {source}.',
  'lab.s.refresh': 'Ler a data da cena de novo',
  'lab.s.fromSun': 'Do Sol',
  'lab.s.fromEarth': 'Da Terra',
  'lab.s.fromParent': 'De {parent}, distância orbital média',
  'lab.s.moonNote':
    'Uma lua é posicionada por sua distância média publicada ao planeta, que não depende da data.',
  'lab.s.noDistance': 'Sem distância: o Sol é a origem',
  'lab.s.positionMissing': 'Posição indisponível nesta data',
  'lab.s.light': 'A luz leva {time}',
  'lab.s.timeS': '{v} s',
  'lab.s.timeMin': '{v} min',
  'lab.s.timeMS': '{m} min {s} s',
  'lab.s.timeHM': '{h} h {m} min',
  'lab.s.assume1':
    'Os raios são os publicados, cada um com sua convenção (exibida). Um raio nem sempre é médio: um mundo achatado é mais largo no equador.',
  'lab.s.assume2':
    'As razões de volume só são mostradas quando os dois raios são de mesmo volume ou publicados sem qualificação, e tratam o mundo como uma esfera.',
  'lab.s.assume3':
    'O tempo de luz é a distância dividida pela velocidade da luz, 299 792,458 km/s. Uma distância que depende da data é lida nas posições da cena nessa data.',
  'lab.s.assume4':
    'O eixo logarítmico é apenas uma ajuda de leitura para distâncias espalhadas por muitas ordens de grandeza. Os números ao lado nunca são logarítmicos.',
  'lab.s.chartSizes': 'Mundos desenhados em uma escala comum',
  'lab.s.chartDistances': 'Distâncias ao Sol',
  'lab.o.intro':
    'Io, Europa e Ganimedes giram em torno de Júpiter com períodos próximos de 1 : 2 : 4. Gire suas órbitas e veja o que acontece.',
  'lab.o.model':
    'Modelo idealizado: órbitas circulares e coplanares em velocidade constante, com os períodos publicados. Não é uma efeméride e não prevê onde as luas estão em uma data real.',
  'lab.o.clock':
    'Este experimento tem seu próprio relógio: a data e a velocidade da cena não mudam.',
  'lab.o.chart':
    'Vista de cima das órbitas de Io, Europa e Ganimedes em torno de Júpiter',
  'lab.o.markers':
    'Os raios orbitais e o tamanho de Júpiter estão em escala. Os marcadores das luas não.',
  'lab.o.period': 'Período',
  'lab.o.days': '{v} dias',
  'lab.o.ratios': 'Razões de períodos',
  'lab.o.ratio21': 'Europa / Io: {v}',
  'lab.o.ratio32': 'Ganimedes / Europa: {v}',
  'lab.o.ratioNote':
    'Ambas são próximas de 2, mas uma razão próxima de 1 : 2 : 4 não é a ressonância em si.',
  'lab.o.set': 'Períodos usados',
  'lab.o.set.published': 'Publicados, quatro algarismos',
  'lab.o.set.exact': 'Ressonância exata',
  'lab.o.set.exactNote':
    'O período de Ganimedes é resolvido para que n₁ − 3n₂ + 2n₃ seja exatamente zero: {period} dias em vez de {published}, uma diferença dentro do arredondamento do valor publicado.',
  'lab.o.set.publishedNote':
    'Os períodos publicados têm quatro algarismos, então n₁ − 3n₂ + 2n₃ é zero apenas dentro do arredondamento ({residual} ± {bound} graus por dia). Qualquer deriva de φ abaixo é esse arredondamento, não física.',
  'lab.o.angle': 'Ângulo ressonante φ = λ₁ − 3λ₂ + 2λ₃',
  'lab.o.angleValue': '{v}°',
  'lab.o.stays':
    'φ fica em 180 graus, então as três luas nunca se alinham juntas.',
  'lab.o.drifts': 'Neste modelo φ deriva {rate} graus por ano.',
  'lab.o.libration':
    'Na realidade φ libra: oscila em torno de 180 graus porque as luas se atraem. Um modelo circular com períodos fixos não tem essa atração: mostra a comensurabilidade 1 : 2 : 4, nunca a libração.',
  'lab.o.synodic':
    'Io e Europa se alinham a cada {days} dias; Europa e Ganimedes a cada {days2} dias.',
  'lab.o.play': 'Reproduzir',
  'lab.o.pause': 'Pausar',
  'lab.o.step': 'Avançar um dia',
  'lab.o.reset': 'Reiniciar',
  'lab.o.speed': 'Velocidade: {v} dias por segundo',
  'lab.o.elapsed': 'Decorrido no modelo: {days} dias',
  'lab.o.trace': 'φ nos últimos {days} dias',
  'lab.o.traceAlt': 'Gráfico do ângulo ressonante φ em função do tempo',
  'lab.o.assume1':
    'As longitudes médias avançam 360 graus divididos pelo período publicado. Os raios orbitais são as distâncias médias publicadas.',
  'lab.o.assume2':
    'As fases iniciais são didáticas (Io e Europa em conjunção, Ganimedes a 90 graus, então φ começa em 180 graus). Não são as posições das luas em um dia real.',
  'lab.o.assume3':
    'Para posições em uma data real, use a própria cena: suas efemérides cobrem as datas que a cena indica.',
  // ── lumière, énergie stellaire (GAL-SCIENCE-LAB-002) ──
  'lab.exp.light': 'Luz e eclipses',
  'lab.exp.light.blurb':
    'Mova a Lua ao redor da Terra e veja a fase, o alinhamento e a sombra mudarem juntos. Afaste a órbita da eclíptica e entenda por que os eclipses são raros.',
  'lab.exp.energy': 'Energia estelar e habitabilidade',
  'lab.exp.energy.blurb':
    'Mude a estrela, a distância de um planeta e seu albedo, e veja o fluxo que ele recebe, sua temperatura de equilíbrio e onde ele fica em relação à zona habitável.',
  'lab.nature.reference': 'Constante de referência publicada',
  'lab.nature.scenario': 'Cenário hipotético',
  'lab.nature.archiveCalculated': 'Calculado pelo arquivo',
  'lab.follow.activity': 'Ficha de aula (imprimível)',
  'lab.l.intro':
    'Três esferas e dois ângulos: onde a Lua está em sua órbita ao redor da Terra (sua elongação em relação ao Sol) e a que distância está do nó onde sua órbita cruza a eclíptica. A fase, o alinhamento e a sombra decorrem desses dois ângulos e de duas distâncias.',
  'lab.l.model':
    'Um modelo geométrico visto do centro da Terra. Não é uma efeméride: não prevê nenhum eclipse em nenhuma data. Os dois ângulos são livres aqui; no céu real eles avançam com o tempo.',
  'lab.l.presets': 'Partir de',
  'lab.l.preset.solarAtNode': 'Lua nova sobre o nó',
  'lab.l.preset.solarOffNode': 'Lua nova longe do nó',
  'lab.l.preset.lunarAtNode': 'Lua cheia sobre o nó',
  'lab.l.preset.lunarOffNode': 'Lua cheia longe do nó',
  'lab.l.preset.firstQuarter': 'Quarto crescente',
  'lab.l.controlsNote':
    'O controle fino move a Lua alguns graus para cada lado da elongação definida acima: é a escala em que os eclipses acontecem.',
  'lab.l.ctl.phase': 'Elongação da Lua em relação ao Sol: {v}°',
  'lab.l.ctl.fine': 'Ajuste fino: {v}°',
  'lab.l.ctl.node': 'Distância ao nó ao longo da órbita: {v}°',
  'lab.l.ctl.moonDistance': 'Distância Terra-Lua: {v}',
  'lab.l.ctl.sunDistance': 'Distância Terra-Sol: {v}',
  'lab.l.sun': 'Sol',
  'lab.l.earth': 'Terra',
  'lab.l.moon': 'Lua',
  'lab.l.sunSide': 'Sol, muito longe à esquerda',
  'lab.l.ecliptic': 'Eclíptica',
  'lab.l.umbra': 'Umbra',
  'lab.l.penumbra': 'Penumbra',
  'lab.l.topAlt':
    'Vista de cima da eclíptica: o Sol longe à esquerda, a Terra no centro e a Lua em sua órbita.',
  'lab.l.topCap':
    'Vista de cima da eclíptica. Os ângulos são reais; as distâncias não estão em escala (o Sol está quase 400 vezes mais longe que a Lua).',
  'lab.l.sideAlt':
    'Vista de lado da eclíptica: a órbita inclinada da Lua cruza a linha da eclíptica em dois nós.',
  'lab.l.sideCap':
    'Vista de lado, a inclinação da órbita está em escala. Os losangos são os dois nós.',
  'lab.l.phaseAlt': 'A Lua vista da Terra: {phase}, {v}% iluminada.',
  'lab.l.phaseCap': '{phase}: {v}% do disco está iluminado.',
  'lab.l.skySunAlt':
    'O céu ao redor do Sol, visto do centro da Terra: o disco do Sol e o da Lua em seus tamanhos relativos reais.',
  'lab.l.skySunCap':
    'O Sol e a Lua em seus tamanhos relativos reais. Resultado: {kind}, {v}% da área do Sol oculta.',
  'lab.l.skyFar':
    'A Lua está a {v}° do Sol, fora deste quadro: a seta indica sua direção.',
  'lab.l.skyShadowAlt':
    'A Lua atravessando a sombra da Terra: a umbra (núcleo escuro) e a penumbra (franja externa).',
  'lab.l.skyShadowCap':
    'A Lua e a sombra da Terra em seus tamanhos relativos reais. Resultado: {kind}, {v}% da área da Lua na umbra.',
  'lab.l.nodeBarAlt':
    'Faixas de distância ao nó dentro das quais pode haver um eclipse, com uma marca na distância atual da Lua.',
  'lab.l.rare.row.solarGeo': 'Sol, do centro da Terra',
  'lab.l.rare.row.solarEarth': 'Sol, parcial em algum lugar da Terra',
  'lab.l.rare.row.lunar': 'Lua, umbra alcançada',
  'lab.l.h.phase': 'Fase',
  'lab.l.h.geometry': 'Geometria',
  'lab.l.h.solar': 'Eclipse do Sol',
  'lab.l.h.lunar': 'Eclipse da Lua',
  'lab.l.h.catalogue': 'Do catálogo',
  'lab.l.h.reference': 'Constantes publicadas',
  'lab.l.h.rarity': 'Por que os eclipses são raros',
  'lab.l.f.illuminated': 'Parte do disco iluminada',
  'lab.l.f.illuminatedNote':
    'A parte iluminada do disco vista da Terra. Não é a parte oculta por um eclipse: são duas grandezas diferentes.',
  'lab.l.f.phaseName': 'Fase',
  'lab.l.f.phaseAngle': 'Ângulo de fase',
  'lab.l.f.phaseAngleNote':
    'O ângulo Sol-Lua-Terra, na Lua. Não é exatamente 180° menos a elongação, porque o Sol não está infinitamente longe.',
  'lab.l.f.separation': 'Separação Sol-Lua no céu',
  'lab.l.f.separationNote':
    'O ângulo entre os centros dos dois discos: cos separação = cos latitude × cos elongação.',
  'lab.l.f.latitude': 'Altura da Lua acima da eclíptica',
  'lab.l.f.latitudeNote':
    'sin latitude = sin i × sin (distância ao nó), com i = {i}°, a inclinação da órbita.',
  'lab.l.f.sunDiameter': 'Diâmetro aparente do Sol',
  'lab.l.f.moonDiameter': 'Diâmetro aparente da Lua',
  'lab.l.f.sizeRatio':
    'Razão de diâmetros Lua / Sol: {v}. Acima de 1, a Lua pode cobrir o Sol por completo.',
  'lab.l.f.solarKind': 'Tipo',
  'lab.l.f.obscuration': 'Parte da área do Sol oculta',
  'lab.l.f.obscurationNote':
    'Um disco uniforme, sem escurecimento do limbo nem coroa: é uma área, não uma medida da luz que chega ao solo.',
  'lab.l.f.magnitude': 'Magnitude',
  'lab.l.f.magnitudeNote':
    'Parte do diâmetro do Sol coberta: o número que as tabelas de eclipses trazem. Num eclipse central é a razão de diâmetros Lua / Sol.',
  'lab.l.f.lunarKind': 'Tipo',
  'lab.l.f.axis': 'Distância ao eixo da sombra',
  'lab.l.f.axisNote': 'O ângulo entre o centro da Lua e o ponto oposto ao Sol.',
  'lab.l.f.umbralCoverage': 'Parte da área da Lua na umbra',
  'lab.l.f.umbralMagnitude': 'Magnitude da umbra',
  'lab.l.f.umbralMagnitudeNote':
    'Parte do diâmetro da Lua dentro da umbra, negativa antes de a Lua entrar. A Terra é uma esfera perfeita sem atmosfera: a sombra real parece um pouco mais larga.',
  'lab.l.f.sunRadius': 'Raio do Sol',
  'lab.l.f.earthRadius': 'Raio da Terra',
  'lab.l.f.moonRadius': 'Raio da Lua',
  'lab.l.f.moonMean': 'Distância média Terra-Lua',
  'lab.l.f.inclination': 'Inclinação da órbita lunar sobre a eclíptica',
  'lab.l.f.moonRange': 'Perigeu e apogeu médios',
  'lab.l.f.sunRange': 'Periélio e afélio da Terra',
  'lab.l.f.rangeValue': '{p} a {a}',
  'lab.l.f.referenceNote':
    'Ficha da NASA (NSSDCA); este valor não está no catálogo.',
  'lab.l.rare.intro':
    'Um eclipse exige que a Lua esteja perto de um nó na lua nova ou cheia. As faixas mostram quão perto de um nó a Lua precisa estar para cada tipo de eclipse; a marca é onde você a colocou.',
  'lab.l.rare.line':
    '{label}: a latitude da Lua deve ficar abaixo de {limit}°, ou seja, a menos de {window}° de um nó. Se a posição da Lua em sua órbita fosse aleatória, {share}% dos alinhamentos dariam um eclipse (cerca de {year} por ano).',
  'lab.l.rare.flat':
    'Com um mês de {synodic} dias há {n} alinhamentos de cada tipo por ano. Se a órbita estivesse na eclíptica, sem inclinação, cada um deles daria um eclipse.',
  'lab.l.rare.model':
    'É uma proporção sob uma hipótese do modelo (uma posição aleatória na órbita), não uma contagem de eclipses reais nem um calendário.',
  'lab.l.pct': '{v}%',
  'lab.l.announce':
    'Fase: {phase}. Eclipse do Sol: {solar}. Eclipse da Lua: {lunar}.',
  'lab.l.kind.solar.none': 'sem eclipse',
  'lab.l.kind.solar.partial': 'parcial',
  'lab.l.kind.solar.annular': 'anular',
  'lab.l.kind.solar.total': 'total',
  'lab.l.kind.lunar.none': 'sem eclipse',
  'lab.l.kind.lunar.penumbral': 'apenas de penumbra',
  'lab.l.kind.lunar.partial': 'parcial',
  'lab.l.kind.lunar.total': 'total',
  'lab.l.phase.new': 'Lua nova',
  'lab.l.phase.waxingCrescent': 'Lua crescente',
  'lab.l.phase.firstQuarter': 'Quarto crescente',
  'lab.l.phase.waxingGibbous': 'Gibosa crescente',
  'lab.l.phase.full': 'Lua cheia',
  'lab.l.phase.waningGibbous': 'Gibosa minguante',
  'lab.l.phase.lastQuarter': 'Quarto minguante',
  'lab.l.phase.waningCrescent': 'Lua minguante',
  'lab.l.assume1':
    'O observador está no centro da Terra: a paralaxe de um lugar da superfície é ignorada, exceto no limite “eclipse parcial em algum lugar da Terra”.',
  'lab.l.assume2':
    'Esferas e discos de brilho uniforme: sem escurecimento do limbo, sem coroa, sem atmosfera nem achatamento da Terra. A umbra é o cone geométrico.',
  'lab.l.assume3':
    'Os dois ângulos são livres. No céu real eles avançam com o tempo e o próprio nó se desloca: o modelo nunca diz quando um eclipse acontece.',
  'lab.l.assume4':
    'A fase segue apenas a geometria (a parte iluminada do disco). A curva que escurece a cena durante um eclipse é uma escolha perceptual da renderização, não uma medida de luz.',
  'lab.l.assume5':
    'A inclinação da órbita e o perigeu e apogeu médios vêm da ficha da Lua da NASA (NSSDCA); os raios e as distâncias médias vêm do catálogo.',
  'lab.l.assume6':
    'Nada aqui é uma medição publicada de um eclipse: os resultados são calculados pelo laboratório a partir dos ajustes acima.',
  'lab.e.intro':
    'Uma estrela envia a mesma potência por esferas cada vez maiores, de modo que o fluxo cai com o quadrado da distância. Um planeta reflete uma parte (seu albedo de Bond) e irradia o resto: o balanço dá uma temperatura de equilíbrio.',
  'lab.e.model':
    'Um balanço radiativo sem atmosfera, sem efeito estufa e sem clima. O planeta que você ajusta é um cenário hipotético, desenhado como um losango pontilhado; os objetos publicados são pontos cheios.',
  'lab.e.star': 'Estrela',
  'lab.e.star.sun': 'Sol (catálogo)',
  'lab.e.star.custom': 'Estrela livre (cenário hipotético)',
  'lab.e.star.archive': 'Estrelas reais (NASA Exoplanet Archive)',
  'lab.e.archiveLoading':
    'Lendo a estrela no instantâneo da NASA Exoplanet Archive…',
  'lab.e.archiveFailed':
    'Não foi possível ler o instantâneo da NASA Exoplanet Archive: esta estrela está indisponível e nada é suposto em seu lugar.',
  'lab.e.starMissing':
    'Esta estrela não tem temperatura ou raio publicados: nenhuma luminosidade é calculada.',
  'lab.e.ctl.teff': 'Temperatura efetiva: {v} K',
  'lab.e.ctl.radius': 'Raio: {v} raios solares',
  'lab.e.ctl.distance': 'Distância do planeta: {v}',
  'lab.e.ctl.albedo': 'Albedo de Bond: {v}',
  'lab.e.ctl.emissivity': 'Emissividade infravermelha: {v}',
  'lab.e.redist': 'Redistribuição do calor',
  'lab.e.redist.uniform': 'Uniforme em toda a esfera',
  'lab.e.redist.dayside': 'Apenas o lado diurno (sem transporte para a noite)',
  'lab.e.redist.substellar':
    'Ponto subestelar (Sol no zênite, ponto mais quente)',
  'lab.e.albedoNote':
    'O albedo de Bond é a parte de toda a potência recebida, em todos os comprimentos de onda e ângulos de fase, que o planeta devolve. Não é o albedo geométrico (o brilho em fase cheia em relação a um disco branco plano), outro número que não cabe neste balanço.',
  'lab.e.axisAlt':
    'Eixo de distâncias de 0,01 a 50 unidades astronômicas com as faixas da zona habitável, os planetas publicados e a marca do cenário.',
  'lab.e.axisCap':
    'Escala logarítmica. Faixas verdes: zona habitável, conservadora (traço contínuo) e otimista (pontilhada). Pontos cheios: planetas publicados. Losango pontilhado: seu planeta hipotético. Linha azul pontilhada: onde a temperatura de equilíbrio vale 273 K (ponto de congelamento da água) para o seu albedo.',
  'lab.e.hz': 'zona habitável',
  'lab.e.scenarioMark': 'cenário',
  'lab.e.auUnit': 'UA',
  'lab.e.au': '{v} UA',
  'lab.e.fluxAlt':
    'Fluxo recebido em função da distância, ambos em escala logarítmica, com as faixas da zona habitável e o fluxo da Terra como linha de referência.',
  'lab.e.fluxCap':
    'Fluxo em unidades do fluxo que a Terra recebe, conforme a distância, ambos em escala logarítmica: uma reta de inclinação −2, a lei do inverso do quadrado.',
  'lab.e.earthRef': 'Terra = 1',
  'lab.e.spreadAlt':
    'A mesma luz por uma janela à distância d, 2d e 3d cobre 1, 4 e 9 janelas.',
  'lab.e.spread.d': '{k}× a distância',
  'lab.e.spread.f': '{a}× a área, fluxo ×{f}',
  'lab.e.spreadCap':
    'Dobre a distância e a mesma energia se espalha por quatro vezes a área: o fluxo cai a um quarto.',
  'lab.e.h.star': 'Estrela',
  'lab.e.h.planet': 'Planeta hipotético',
  'lab.e.h.zone': 'Zona habitável',
  'lab.e.h.earth': 'A Terra, como verificação',
  'lab.e.h.bodies': 'Planetas',
  'lab.e.f.teff': 'Temperatura efetiva',
  'lab.e.f.radius': 'Raio',
  'lab.e.f.luminosity': 'Luminosidade',
  'lab.e.f.luminosityNote':
    'Stefan-Boltzmann: L = R² (T / T☉)⁴, com os valores solares nominais.',
  'lab.e.f.flux': 'Fluxo recebido',
  'lab.e.f.fluxNote':
    'Equivale a {v} vezes o fluxo da Terra, com {s0} W/m² como referência.',
  'lab.e.f.fluxEarth': 'Fluxo relativo à Terra',
  'lab.e.earthFlux': '{v} × Terra',
  'lab.e.f.teq': 'Temperatura de equilíbrio',
  'lab.e.f.teqNote':
    'A área que irradia é {r} vezes a seção que absorve. Não é uma temperatura de superfície.',
  'lab.e.f.place': 'Posição em relação à zona habitável',
  'lab.e.f.placeNote':
    'Estar dentro da zona não é um veredito de habitabilidade: a zona supõe um planeta de massa terrestre com uma atmosfera parecida com a da Terra.',
  'lab.e.place.tooHot': 'Mais perto que a borda interna otimista',
  'lab.e.place.optimisticInner':
    'Entre as bordas internas otimista e conservadora',
  'lab.e.place.conservative': 'Dentro da zona conservadora',
  'lab.e.place.optimisticOuter':
    'Entre as bordas externas conservadora e otimista',
  'lab.e.place.tooCold': 'Além da borda externa otimista',
  'lab.e.place.unknown': 'Nenhuma zona calculada para esta estrela',
  'lab.e.f.conservative': 'Zona conservadora',
  'lab.e.f.optimistic': 'Zona otimista',
  'lab.e.range': '{a} a {b}',
  'lab.e.f.edgeTemps': 'Temperatura de equilíbrio nas bordas: {a} e {b}.',
  'lab.e.zoneNote':
    'Bordas segundo Kopparapu et al. (2014). A temperatura de equilíbrio difere de uma borda à outra e de uma estrela à outra: a zona não é uma faixa entre duas temperaturas.',
  'lab.e.zoneOutOfDomain':
    'A zona habitável não é calculada: a temperatura {teff} K está fora do intervalo de {min} a {max} K em que Kopparapu et al. (2014) é válido.',
  'lab.e.zoneMissing':
    'A zona habitável não pode ser calculada para esta estrela.',
  'lab.e.kelvin': '{v} K',
  'lab.e.kelvinPlus': '{k} K ({c} {unit})',
  'lab.e.lsun': '{v} L☉',
  'lab.e.rsun': '{v} R☉',
  'lab.e.wm2': '{v} W/m²',
  'lab.e.f.earthTeq': 'Temperatura de equilíbrio da Terra',
  'lab.e.f.earthTeqNote':
    'Albedo de Bond {a} (ficha da NASA), redistribuição uniforme. A mesma ficha imprime {nasa} K para a temperatura de corpo negro, um valor que corresponde a um albedo de {b}, não ao impresso ao lado.',
  'lab.e.f.earthMeasured': 'Temperatura média de superfície da Terra',
  'lab.e.f.earthMeasuredNote':
    'Medida (catálogo). A diferença para a temperatura de equilíbrio não é um cálculo do efeito estufa: mostra apenas que uma temperatura de equilíbrio não é uma temperatura de superfície.',
  'lab.e.bodiesSunNote':
    'O mesmo albedo e a mesma redistribuição do calor de cima são aplicados a cada planeta. Seus albedos de Bond reais não estão no catálogo: estas temperaturas de equilíbrio são cenários, não previsões para cada planeta.',
  'lab.e.f.distance': 'Distância à estrela',
  'lab.e.f.measuredMean': 'Temperatura média medida',
  'lab.e.f.teqScenario': 'Temperatura de equilíbrio (cenário)',
  'lab.e.f.teqScenarioNote':
    'Com o seu albedo e a sua redistribuição, não os do planeta.',
  'lab.e.f.meanFlux': 'Fluxo médio na órbita',
  'lab.e.eccUnknown':
    'A excentricidade não é publicada: nenhuma órbita circular é suposta, então nenhum fluxo médio é dado.',
  'lab.e.noAxis': 'O semieixo maior não é publicado para este planeta.',
  'lab.e.archiveCalc': 'Calculado pelo arquivo',
  'lab.e.archivePublished': 'Valor publicado',
  'lab.e.multiStar':
    'O sistema tem {n} estrelas; o fluxo conta apenas a estrela hospedeira.',
  'lab.e.source':
    'NASA Exoplanet Archive, instantâneo lido em {date}. {citation}',
  'lab.e.announce':
    'Fluxo {flux} vezes o da Terra, temperatura de equilíbrio {teq} K, {place}.',
  'lab.e.assume1':
    'Temperatura de equilíbrio: o planeta absorve (1 − A) do fluxo em sua seção e irradia como um corpo cinza sobre a área que irradia, sem atmosfera nem efeito estufa.',
  'lab.e.assume2':
    'Não é uma temperatura de superfície: pelo mesmo cálculo a Terra está a {teq} K em equilíbrio e a {measured} K medidos.',
  'lab.e.assume2b':
    'Não é uma temperatura de superfície: pelo mesmo cálculo a Terra está a {teq} K em equilíbrio; sua temperatura de superfície medida não está disponível aqui.',
  'lab.e.assume3':
    'A zona habitável é o intervalo em que um planeta de massa terrestre com uma atmosfera de N₂, CO₂ e H₂O poderia manter água líquida (Kopparapu et al. 2014, válido de 2600 a 7200 K). Um planeta dentro dela não é declarado habitável.',
  'lab.e.assume4':
    'A lei do inverso do quadrado vale para uma fonte pontual vista de longe. A órbita do planeta é tomada circular à sua distância, a menos que uma excentricidade seja publicada.',
  'lab.e.assume5':
    'Uma estrela livre assume qualquer temperatura e raio, até combinações que nenhuma estrela real tem: é um cenário hipotético, desenhado com uma marca pontilhada. As estrelas reais vêm do instantâneo da NASA Exoplanet Archive, lido apenas quando você escolhe uma.',
  'lab.e.assume6':
    'Constantes de referência: a irradiância solar nominal (resolução B3 da UAI de 2015) e a constante de Stefan-Boltzmann (CODATA 2018). Elas não estão no catálogo.',
  // ── fin du laboratoire ──
  // ── transit et phase (GAL-TRANSIT-PHASE-001) ──
  'tr.nominal':
    'Cálculo nominal: falta uma incerteza no arquivo, então os tempos abaixo não têm nenhuma e não devem ser lidos como previsões.',
  'tr.frameOrigin':
    'O tempo não é baricêntrico (“{frame}”): não é levado ao baricentro. Essa diferença é coberta pelo piso sistemático, uma aproximação, não uma conversão exata.',
  'tr.consistencyCircular':
    'órbita suposta circular, excentricidade não publicada',
  'tr.geo.unknown':
    'A fase não é conhecida nesta data: o planeta não é desenhado.',
  'tr.geo.conj':
    'Este planeta não é detectado em trânsito: nenhuma geometria de trânsito é desenhada.',
  'tr.geo.impossible':
    'O parâmetro de impacto publicado é pelo menos 1 mais a razão de raios: com esses valores o planeta nunca cruza a estrela, então eles contradizem um trânsito detectado. Nada é desenhado.',
  'tr.lc.conj':
    'Sem curva de luz: nenhum trânsito é detectado para este planeta.',
  'tr.lc.impossible':
    'Sem curva de luz: a geometria publicada não dá nenhum trânsito.',
  'tr.lc.grazing':
    'Trânsito rasante: apenas parte do planeta cruza a estrela, então o quadrado da razão de raios superestimaria a profundidade. Aqui é um limite superior; uma profundidade publicada é preferida quando existe.',
  'tr.geoMixed':
    'Os parâmetros geométricos vêm de publicações diferentes ({names}): seus valores podem não ser coerentes entre si.',
  'tr.src': 'fonte',
  'tr.btn.prev.conj': 'Conjunção anterior',
  'tr.btn.ref.conj': 'Conjunção de referência',
  'tr.btn.next.conj': 'Próxima conjunção',
  'tr.nearest.conj': 'Conjunções mais próximas (vistas da Terra)',
  'tr.kind.reference.conj': 'Conjunção de referência (T0)',
  'tr.kind.calculated.conj': 'Conjunção calculada, passada',
  'tr.kind.predicted.conj': 'Conjunção prevista, futura',
  'tr.phaseKnown.conj':
    '{v} (0 = conjunção), ±{i} se T0 e o período são independentes, no máximo ±{b}',
  'tr.t0.conj': 'Tempo de conjunção de referência (T0)',
  'tr.title': 'Trânsito e fase (calculados)',
  'tr.intro':
    'Calculado a partir da efeméride publicada no NASA Exoplanet Archive. A Galaxy não guarda observações individuais de trânsitos. A fase situa o planeta no TEMPO ao longo da órbita; a orientação da órbita no céu não é publicada, então nenhuma posição 3D é mostrada.',
  'tr.t0': 'Meio do trânsito de referência (T0)',
  'tr.t0Value': 'JD {jd} ({frame}), ±{s}',
  'tr.t0NoErr': 'JD {jd} ({frame}), incerteza não publicada',
  'tr.period': 'Período usado',
  'tr.periodValue': '{p} dias, ±{s}',
  'tr.periodNoErr': '{p} dias, incerteza não publicada',
  'tr.source': 'Fonte de T0 e do período',
  'tr.frameAssumed':
    'O arquivo informa apenas “{frame}”: a escala de tempo ou a origem é suposta, e um piso sistemático de {s} é somado à incerteza.',
  'tr.conjunction':
    'O arquivo não classifica este planeta como detectado em trânsito: o tempo acima é um tempo de conjunção inferido de um ajuste, e o planeta pode não transitar de modo algum.',
  'tr.duration': 'Duração do trânsito (do primeiro ao último contato)',
  'tr.durationValue': '{v} horas',
  'tr.depth': 'Profundidade do trânsito',
  'tr.depthValue': '{v} % da luz da estrela',
  'tr.ratio': 'Razão de raios planeta / estrela',
  'tr.impact': 'Parâmetro de impacto',
  'tr.calc': '(calculado pelo arquivo)',
  'tr.consistency': 'Duração implícita na geometria publicada',
  'tr.consistencyValue': '{v} horas ({d} % de diferença da duração publicada)',
  'tr.consistencyWarn':
    'A duração publicada e a geometria publicada diferem em mais de 25 %: provavelmente vêm de publicações distintas, ou a órbita está mal restringida. O modelo abaixo usa a duração publicada.',
  'tr.refuse.noT0':
    'Nenhum tempo de trânsito de referência é publicado para este planeta: nenhuma fase pode ser calculada.',
  'tr.refuse.noPeriod':
    'Nenhum período orbital é publicado: nenhuma fase pode ser calculada.',
  'tr.refuse.noFrame':
    'O arquivo não diz em qual referência de tempo este tempo é dado (BJD, JD, UTC, TDB): a fase não é calculada.',
  'tr.refuse.mixed':
    'O tempo de referência vem de {a} e o período de {b}, duas publicações distintas. Misturá-los ignora a correlação de seus erros e pode deslocar um trânsito distante muitas vezes sua incerteza declarada: não calculado.',
  'tr.unknownRef': 'uma publicação não identificada',
  'tr.when': 'Data e hora (UTC)',
  'tr.btn.ref': 'Trânsito de referência',
  'tr.btn.prev': 'Trânsito anterior',
  'tr.btn.next': 'Próximo trânsito',
  'tr.btn.now': 'Agora',
  'tr.phase': 'Fase',
  'tr.phaseKnown':
    '{v} (0 = meio do trânsito), ±{i} se T0 e o período são independentes, no máximo ±{b}',
  'tr.phaseUnknown':
    'Não conhecida nesta data: a incerteza pode chegar a {b} % da órbita, acima do limiar de 5 % ({n} períodos desde T0). O planeta não é desenhado.',
  'tr.phaseNoSigma':
    'Fase nominal {v}, incerteza desconhecida: o arquivo não publica incerteza para T0 ou o período, então nenhuma pode ser propagada. Não é uma previsão e não é desenhada.',
  'tr.nearest': 'Trânsitos mais próximos (vistos da Terra)',
  'tr.kind.reference': 'Referência (T0)',
  'tr.kind.calculated': 'Calculado, passado',
  'tr.kind.predicted': 'Previsto, futuro',
  'tr.eventKnown': '{kind}: {date} UTC, ±{i} a ±{b}',
  'tr.eventRef': '{kind}: {date} UTC, ±{i}',
  'tr.eventNoSigma': '{kind}: {date} UTC, incerteza não calculável',
  'tr.uncNote':
    'A incerteza cresce com o número de períodos desde T0. O primeiro valor supõe T0 e o período independentes; o segundo supõe a pior correlação. O arquivo não publica sua covariância. As incertezas publicadas costumam ser otimistas: em uma amostra de 7 554 pares de publicações de 5 143 planetas, supondo todos os tempos em BJD_TDB, de 7 a 10 % das previsões caíram além de três vezes a incerteza combinada. Isso descreve esta amostra e estas hipóteses, não uma garantia para um planeta qualquer.',
  'tr.unit.sec': '{v} s',
  'tr.unit.min': '{v} min',
  'tr.unit.hour': '{v} h',
  'tr.unit.day': '{v} d',
  'tr.geo.title': 'Geometria do trânsito (modelo)',
  'tr.geo.alt':
    'Vista frontal da estrela com a trajetória do planeta à frente dela',
  'tr.geo.note':
    'Visto da Terra. O planeta está em escala (razão de raios {k}). O lado da estrela que ele cruza é arbitrário: o sinal do parâmetro de impacto não é publicado. Velocidade constante sobre o disco.',
  'tr.geo.tiny':
    'O planeta tem menos de 2 pixels aqui: está circulado para ser encontrado, não ampliado.',
  'tr.geo.out': 'Nesta data o planeta não está na frente da estrela.',
  'tr.geo.in': 'O planeta cruza a estrela.',
  'tr.geo.none':
    'Parâmetro de impacto não publicado: a trajetória sobre a estrela não é desenhada.',
  'tr.lc.title': 'Curva de luz simplificada (modelo, não uma medida)',
  'tr.lc.alt':
    'Curva de luz modelo: a estrela escurece {d} % por {h} horas em torno do meio do trânsito',
  'tr.lc.note':
    'Trapézio construído com a profundidade, a duração, a razão de raios e o parâmetro de impacto publicados. Sem escurecimento do limbo, sem ruído, sem variabilidade estelar.',
  'tr.lc.box':
    'Parâmetro de impacto ou razão de raios não publicado: a queda é desenhada como uma caixa, sem entrada nem saída.',
  'tr.lc.depthMismatch':
    'A profundidade publicada e o quadrado da razão de raios diferem em mais de um fator 2; a profundidade publicada é desenhada.',
  'tr.lc.none':
    'Sem curva de luz: a duração, ou a profundidade e a razão de raios juntas, não são publicadas.',
  'tr.lc.axisX': 'horas desde o meio do trânsito',
  'tr.lc.axisY': 'fluxo relativo',
  // ── anneau de poussière (GAL-DUST-RINGS-001) ──
  'bi.ring.label': 'Anel principal: como é desenhado',
  'bi.ring.hint':
    'O anel principal é uma camada de grãos de poeira. A Galaxy o desenha como a luz que esses grãos espalham em sua direção, a partir de um modelo publicado ajustado a imagens da Voyager e da Galileo (Brooks et al. 2004). A poeira envia quase toda a luz para a frente, então o anel só é visível quando se olha de volta para o Sol através dele, e é sempre muito fraco.',
  'bi.ring.now':
    'Agora: ângulo de difusão {theta}° (0° é direto para o Sol), anel visto a {open}° acima do seu plano, brilho I/F de cerca de {iof} (1 é uma superfície branca ao sol). {regime}.',
  'bi.ring.nowOutside':
    'Agora: ângulo de difusão {theta}°. {regime}: o anel não é desenhado.',
  'bi.ring.regime.constrained':
    'Dentro dos ângulos medidos pela Voyager e pela Galileo (1,4 a 6,2°)',
  'bi.ring.regime.model':
    'Dentro da tabela do modelo (0,3 a 30°) mas fora dos ângulos medidos',
  'bi.ring.regime.outside': 'Fora da tabela do modelo (0,3 a 30°)',
  'bi.ring.missing':
    'Não desenhados: o halo, os anéis gossamer e a extensão de Tebe (nenhuma distribuição de tamanhos foi ajustada para eles, e a do anel principal não se aplicaria), a estrutura radial do anel principal e sua espessura. O modelo contém apenas a poeira, e sua tabela termina em 30° de difusão.',
  'bi.ring.assisted': 'Vista assistida (brilho ×{gain})',
  'bi.ring.assistedNote':
    'Uma ajuda de instrumento, não o que mostraria um olho ou uma câmera com exposição normal: ela multiplica o brilho do anel para que possa ser visto. A dependência do ângulo de visão continua sendo a medida. Ela é desligada a cada vez que você abre esta ficha.',
  'bi.ring.centre':
    'A leitura acima é feita na direção do centro do planeta; a imagem, por sua vez, é calculada em cada ponto do anel, com o ângulo real nesse ponto.',
  'bi.ring.sources': 'Fontes',

  // ---- GAL-EXOPLANET-PERMALINK-001 : l'instant du panneau de transit dans l'adresse
  'tr.addr.refused':
    'A data e a hora do link não foram aplicadas: este planeta não tem uma efeméride que possa ser propagada, então nenhum instante é mantido para ele.',
  // Entrée d'une visite guidée depuis le casque (GAL-XR-TOUR-ENTRY-001), ajoutées en fin de fichier.
  'webxr.time.row': 'O tempo ›',
  'webxr.time.title': 'O tempo',
  'webxr.time.faster': 'Mais rápido',
  'webxr.time.slower': 'Mais devagar, depois ao passado',
  'webxr.time.realtime': 'Tempo real',
  'webxr.time.paused': 'Em pausa',
  'webxr.menu.return': 'Voltar ao lugar anterior',
  'webxr.menu.closeTour': 'Fechar a visita',
  'webxr.menu.tours': 'Visitas guiadas ›',
  'webxr.menu.toursTitle': 'Visitas guiadas',
  'webxr.menu.toursHint': 'Gatilho: iniciar · (parcial): etapas omitidas',
  'webxr.menu.next': 'Mais visitas ›',
  'webxr.menu.prev': '‹ Visitas anteriores',
  'webxr.menu.back': 'Voltar aos destinos',
  'webxr.menu.partial': '(parcial)',
  'ds.title': 'Espaço profundo: do céu às distâncias',
  'ds.back': 'Voltar ao sistema solar',
  'ds.backSky': 'Ver no céu',
  'ds.reset': 'Recentrar a vista',
  'ds.level.near': 'Aglomerados próximos (0,5 kpc)',
  'ds.level.galaxy': 'A Via Láctea (15 kpc)',
  'ds.level.group': 'O Grupo Local (1 Mpc)',
  'ds.level.virgo': 'Aglomerado de Virgem (20 Mpc)',
  'ds.level.announce': 'Escala: {name}',
  'ds.list': 'Objetos com distância publicada',
  'ds.listItem': '{name} · {distance}',
  'ds.selected': 'Objeto escolhido',
  'ds.noSelection': 'Escolha um objeto na lista ou na cena.',
  'ds.field': 'Largura do campo na altura do Sol: {value} ({ly} anos-luz)',
  'ds.symbolic':
    'Símbolos: os pontos têm tamanho de tela constante, nunca um tamanho real. Os círculos azuis são escalas de distância no plano galáctico. O círculo pálido em volta de um objeto é o eixo maior do catálogo convertido em comprimento na sua distância, visto de frente a partir do Sol. Ele converte um ângulo: não é a forma nem o tamanho real do objeto. O segmento dourado ao longo da linha de visada é a incerteza publicada da distância.',
  'ds.frame':
    'Referencial: o Sol na origem, eixos galácticos (x em direção ao centro galáctico), uma unidade de cena é um quiloparsec. A cena do sistema solar não é colocada em escala nesta vista.',
  'ds.help':
    'Arraste para girar, roda ou + e - para aproximar, setas para girar, Esc para voltar.',
  'ds.sun': 'Sol',
  'ds.centre': 'Centro galáctico · {distance}',
  'ds.ring': '{value} {unit}',
  'ds.card.direction': 'Direção galáctica',
  'ds.card.directionValue': 'l = {l}°, b = {b}°',
  'ds.card.apparent': 'Tamanho aparente (catálogo)',
  'ds.card.apparentValue': '{arcmin} minutos de arco, cerca de {moons} Luas',
  'ds.card.distance': 'Distância',
  'ds.card.distanceValue': '{distance} {err} ({ly} anos-luz)',
  'ds.card.nature': 'Natureza da distância',
  'ds.card.method': 'Método',
  'ds.card.applies': 'Aplica-se a',
  'ds.card.extent': 'Extensão convertida',
  'ds.card.extentNote':
    'Eixo maior do catálogo × distância. Uma conversão de ângulo, não o tamanho real do sistema.',
  'ds.card.depth': 'Profundidade ao longo da linha de visada',
  'ds.card.depthValue':
    'até {value} {unit}; a distância indicada é a do centro',
  'ds.card.errUnspecified':
    'A fonte dá este ± sem dizer se é um erro ou uma dispersão.',
  'ds.card.reference': 'Referência',
  'ds.card.referenceValue': '{authors} ({year}), doi:{doi}',
  'ds.card.read':
    'Valor lido no artigo citado em {date}. Nenhum catálogo é redistribuído.',
  'ds.card.skyOnly':
    'O catálogo do céu só dá uma direção e um ângulo. Este objeto tem uma distância publicada, por isso é colocado no espaço.',
  'ds.nature.geometric':
    'Geométrica (uma medida direta, sem supor luminosidade)',
  'ds.nature.standard-candle':
    'Vela padrão (luminosidade calibrada em uma distância geométrica)',
  'ds.nature.combined': 'Combinação de vários métodos',
  'ds.method.vlba-parallax': 'Paralaxe medida com uma rede de radiotelescópios',
  'ds.method.gaia-mean-parallax':
    'Paralaxe média dos membros do aglomerado (Gaia DR2)',
  'ds.method.multi-method-mean':
    'Média de paralaxes, cinemática, subanãs, contagens de estrelas e literatura',
  'ds.method.eclipsing-binaries': 'Estrelas binárias eclipsantes',
  'ds.method.cepheids': 'Estrelas variáveis cefeidas',
  'ds.method.stellar-orbit':
    'Órbita de uma estrela ao redor do buraco negro central',
  'ds.method.hst-parallax': 'Paralaxe medida pelo telescópio Hubble',
  'ds.method.red-giant-tip': 'Topo do ramo das gigantes vermelhas',
  'ds.method.blue-supergiants':
    'Supergigantes azuis (brilho deduzido do espectro)',
  'ds.method.surface-brightness-fluctuations':
    'Flutuações do brilho superficial',
  'ds.method.maser-disc':
    'Órbitas de um disco de masers em torno do buraco negro central',
  'ds.of.central-star': 'a estrela central',
  'ds.of.pulsar': 'o pulsar no centro',
  'ds.arm.three-kpc': 'Braço de 3 kpc',
  'ds.arm.norma': 'Braço de Norma',
  'ds.arm.scutum-centaurus': 'Braço Escudo-Centauro',
  'ds.arm.sagittarius-carina': 'Braço Sagitário-Carina',
  'ds.arm.local': 'Braço local (Órion)',
  'ds.arm.perseus': 'Braço de Perseu',
  'ds.arm.outer': 'Braço externo',
  'ds.arms.note':
    'Braços espirais: linhas ajustadas pelos autores às distâncias medidas por rádio de {stars} estrelas massivas jovens, com o centro a {centre} kpc. A faixa é a sua dispersão (um desvio padrão). Só é desenhada a parte onde estrelas foram medidas: o lado oposto da Galáxia fica vazio por falta de medidas, não por falta de braços.',
  'ds.of.young-stars': 'as estrelas jovens do aglomerado',
  'ds.of.members': 'os membros do aglomerado',
  'ds.of.cluster': 'o aglomerado',
  'ds.of.galaxy': 'a galáxia',
  'ds.of.galaxy-centre': 'o centro da galáxia',
  'ds.of.sgra': 'o buraco negro central',
  'ds.opened': 'Vista do espaço profundo aberta',
  'ds.selectedAnnounce': '{name}, {distance}',
  'ds.unknownObject':
    'Este objeto não tem distância publicada aqui: a vista abre sem seleção.',
  'ds.dataUnavailable':
    'Não foi possível ler o catálogo do céu profundo: a vista continua fechada.',
  'ds.unavailable':
    'A vista do espaço profundo não pode abrir: o contexto gráfico foi perdido.',
  'ds.visit.start': 'Percurso guiado: do céu a um comprimento',
  'ds.visit.progress': 'Etapa {n} de {total}',
  'ds.visit.prev': 'Anterior',
  'ds.visit.next': 'Seguinte',
  'ds.visit.leave': 'Sair do percurso',
  'ds.visit.resume': 'Retomar o percurso',
  'ds.visit.paused': 'O percurso está em pausa: a vista é livre.',
  'ds.visit.kinds': 'O que é cada informação',
  'ds.visit.kind.catalogued':
    'Catalogado: a direção e o tamanho aparente (OpenNGC).',
  'ds.visit.kind.measured':
    'Medido: a distância e a sua incerteza, segundo o artigo citado.',
  'ds.visit.kind.computed':
    'Calculado: o comprimento que um ângulo cobre nessa distância.',
  'ds.visit.kind.illustrative':
    'Ilustrativo: os pontos, círculos e linhas da cena.',
  'ds.visit.s.direction.title': 'Partir do céu: uma direção e um ângulo',
  'ds.visit.s.direction.body':
    'No céu, {name} abrange {arcmin} minutos de arco, cerca de {moons} Luas. É um ângulo e nada mais: o mesmo ângulo pode ser o de um objeto pequeno e próximo ou o de um grande e distante. A linha branca é a sua direção vista do Sol.',
  'ds.visit.s.distance.title': 'Acrescentar uma distância',
  'ds.visit.s.distance.body':
    'A distância publicada de {name} é {distance} {err}, ou seja {ly} anos-luz. O segmento dourado é essa incerteza. Uma direção e uma distância colocam juntas o objeto no espaço.',
  'ds.visit.s.length.title': 'Transformar o ângulo em comprimento',
  'ds.visit.s.length.body':
    '{arcmin} minutos de arco a {distance} cobrem {extent}. É o eixo maior do catálogo convertido em comprimento, desenhado como o círculo pálido visto de frente. Não é o tamanho real do objeto, cujo limite depende de como é medido.',
  'ds.visit.s.clusters.title': 'Dois aglomerados globulares',
  'ds.visit.s.clusters.body':
    '{name} parece medir {arcmin} minutos de arco, {name2} {arcmin2}. As suas distâncias, {distance} e {distance2}, mudam a comparação: convertidas, são {extent} contra {extent2}. A distância de um aglomerado é aqui uma combinação de vários métodos.',
  'ds.visit.s.galaxies.title': 'Maior no céu não é maior no espaço',
  'ds.visit.s.galaxies.body':
    '{name} parece maior no céu ({arcmin} minutos de arco contra {arcmin2} de {name2}) mas está {nearerBy} vezes mais perto. Convertido, são {extent} contra {extent2}: o tamanho aparente é um ângulo, e o ângulo depende da distância.',
  'ds.visit.s.recap.title': 'Quatro tipos de informação',
  'ds.visit.s.recap.body':
    'Uma direção e um ângulo vêm de um catálogo do céu. Uma distância vem de uma medida, com a sua incerteza e a sua natureza: aqui {name} está a {distance}. Um comprimento calcula-se com os dois. Os pontos e os círculos só são desenhados para ajudar a lê-los.',
  'deep.card.openSpace': 'Ver no espaço',
  'deep.card.frame': 'Enquadrar no campo de visão',
  'deep.card.unframe': 'Restaurar o campo de visão',
  'deep.card.framed':
    'Campo de visão ajustado para {fov} graus para enquadrar o objeto',
  'deep.card.unframed': 'Campo de visão restaurado',
  'deep.card.distanceSource':
    'Distância: {ref}, lida em {date}. O próprio catálogo não tem nenhuma.',
  'measure.title': 'Medir o relevo',
  'measure.trigger': 'Medir o relevo',
  'measure.trigger.note':
    'Escolha dois pontos na superfície e leia a distância, o perfil de altitude e as inclinações, a partir dos dados de elevação publicados.',
  'measure.hint.pickA':
    'Clique na superfície para colocar o ponto A, ou digite coordenadas abaixo.',
  'measure.hint.pickB': 'Agora clique no ponto B.',
  'measure.hint.restart':
    'Um novo clique recomeça a partir de um novo ponto A.',
  'measure.noSource':
    'O relevo deste corpo não está carregado. Aproxime-se da superfície dele (a cerca de oito raios) com as imagens de superfície ativadas.',
  'measure.approach': 'Aproximar',
  'measure.pointA': 'Ponto A',
  'measure.pointB': 'Ponto B',
  'measure.coords': 'Digitar coordenadas',
  'measure.apply': 'Medir entre estes pontos',
  'measure.undo': 'Remover o último ponto',
  'measure.clear': 'Limpar',
  'measure.busy': 'Lendo os dados de elevação…',
  'measure.error.samePoint': 'Os dois pontos coincidem.',
  'measure.error.antipodal':
    'Os dois pontos são opostos: o caminho mais curto não está definido. Mova um deles.',
  'measure.error.noRelief': 'Nenhum dado de elevação cobre estes pontos.',
  'measure.error.read':
    'Não foi possível ler os dados de elevação. Tente novamente.',
  'measure.row.distance': 'Distância sobre a superfície de referência',
  'measure.row.distance.form':
    'O corpo é achatado em {pct} %: usa-se a figura do corpo, ao longo do círculo máximo entre os pontos.',
  'measure.row.straight': 'Linha reta através do espaço',
  'measure.row.profile': 'Comprimento ao longo do relevo',
  'measure.row.delta': 'Diferença de altitude (B menos A)',
  'measure.row.delta.detail': 'A: {a}, B: {b}',
  'measure.row.min': 'Ponto mais baixo',
  'measure.row.max': 'Ponto mais alto',
  'measure.row.at': 'a {distance} de A',
  'measure.row.slopeNet': 'Inclinação média, de A a B',
  'measure.row.slopeMax': 'Inclinação mais íngreme',
  'measure.row.slopeMax.detail': 'entre amostras separadas por {baseline}',
  'measure.unavailable': 'indisponível',
  'measure.why.gaps': 'Uma parte do perfil não tem medição.',
  'measure.why.endpoint': 'Um dos dois pontos não tem medição.',
  'measure.why.none': 'Nenhum ponto do perfil tem medição.',
  'measure.why.underResolved': 'Os pontos estão mais próximos que a resolução.',
  'measure.res.native': 'Dados de origem: um valor a cada {value}',
  'measure.res.nativeUnknown': 'Dados de origem: resolução não declarada',
  'measure.res.served': 'Grade servida: um nó a cada {value}',
  'measure.res.quantum': 'Passo dos valores armazenados: {value}',
  'measure.res.effective':
    'Resolução efetiva: {value} (amostras do perfil a cada {step})',
  'measure.ref.sphere':
    'As alturas são contadas acima de uma esfera de referência de raio {radius}, aquela em relação à qual os dados são publicados. Não é um nível do mar.',
  'measure.ref.ellipsoid':
    'As alturas são contadas acima do elipsoide de referência do corpo ({axes} km). Não é nem um nível do mar nem um geoide.',
  'measure.ref.relative':
    'A fonte não vincula estas alturas a nenhum nível global: cada área de relevo está posta sobre a sua própria mediana. As alturas se comparam dentro de uma mesma área, nunca entre duas.',
  'measure.ref.geoid':
    'Os dados também contêm a ondulação do geoide ({low} a {high}): ao nível do mar uma altura lê esse valor, não zero.',
  'measure.cov.transition':
    '{count} amostras estão em uma transição para a superfície de referência: interpoladas, não medidas.',
  'measure.cov.none':
    '{count} amostras não têm nenhuma medição: nenhuma altura é dada para elas.',
  'measure.cov.unavailable': '{count} amostras não puderam ser lidas.',
  'measure.limit.underResolved':
    'Os dois pontos estão mais próximos que a resolução: as alturas deles são dadas, sem inclinação.',
  'measure.limit.levelReduced':
    'Um perfil longo: o nível de detalhe mais fino não foi lido, para limitar o número de requisições, então a resolução é mais grossa que a melhor disponível.',
  'measure.limit.budget':
    'Pontos não lidos: {count} de {total}. As {max} requisições de dados que uma medição pode fazer já tinham sido gastas, e nenhuma altura é dada para eles.',
  'measure.limit.filled':
    'Cerca de {pct} % deste produto é preenchido onde nada foi medido. As células preenchidas não são localizadas: um ponto pode ser uma delas.',
  'measure.exaggeration': 'Escala vertical exagerada {factor} vezes',
  'measure.section.resolution': 'Resolução',
  'measure.section.reference': 'Referência das alturas',
  'measure.section.limits': 'O que saber',
  'measure.chart.label':
    'Perfil de altitude, com {distance} de comprimento, do ponto A ao ponto B. Use as setas esquerda e direita para percorrê-lo.',
  'measure.chart.cursor': '{distance} desde A: {height} ({coords})',
  'measure.chart.cursor.none': '{distance} desde A: sem medição ({coords})',
  'measure.table.summary': 'Valores ao longo do perfil',
  'measure.table.distance': 'Distância desde A',
  'measure.table.height': 'Altura',
  'measure.table.nature': 'Natureza',
  'measure.nature.measured': 'medida',
  'measure.nature.transition': 'transição',
  'measure.nature.none': 'sem medição',
  'measure.nature.unavailable': 'indisponível',
  'measure.source': 'Dados de elevação: {title}',
  'measure.credit': 'Crédito: {credit}',
  'measure.announce.point': 'Ponto {which} colocado em {coords}.',
  'measure.announce.result':
    'Distância {distance}, diferença de altitude {delta}.',
  'measure.announce.cleared': 'Medição apagada.',
  // ── l'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002) ──
  'lab.exp.trip': 'Partir para outro planeta',
  'lab.exp.trip.blurb':
    'Quando partir para Marte, quanto dura a viagem e com que velocidade se lançar.',
  'lab.trip.intro':
    'Uma nave não vai em linha reta até um planeta. Ela parte com um só impulso e depois desliza ao redor do Sol até encontrar o planeta, que se moveu nesse meio tempo. Só se pode partir quando os dois planetas estão bem posicionados.',
  'lab.trip.from': 'Partir de',
  'lab.trip.to': 'Ir para',
  'lab.trip.probe': 'Ou refazer a viagem de uma sonda real',
  'lab.trip.probe.none': 'Nenhuma',
  'lab.trip.windows': 'Os bons dias para partir',
  'lab.trip.wait':
    '{from} e {to} voltam à mesma posição, um em relação ao outro, a cada {n} meses, mais ou menos. Perdido um bom dia, é preciso esperar o seguinte.',
  'lab.trip.answer':
    'Partida em {depart}, chegada em {arrive}: {days} de viagem.',
  'lab.trip.days': '{n} dias',
  'lab.trip.years': '{n} anos',
  'lab.trip.boost':
    'A partir de uma órbita a {km} km de altura, é preciso acrescentar {v} km/s.',
  'lab.trip.best': 'É o dia menos custoso deste encontro.',
  'lab.trip.more':
    'São {p}% a mais de velocidade a compensar do que no melhor dia.',
  'lab.trip.never':
    'São {x} vezes a velocidade a compensar no melhor dia: nenhum foguete atual consegue.',
  'lab.trip.real.same':
    '{name} partiu mesmo nesse dia: exatamente o que este cálculo prefere.',
  'lab.trip.real.after':
    '{name} partiu mesmo nesse dia, {n} dias depois do que este cálculo prefere.',
  'lab.trip.real.before':
    '{name} partiu mesmo nesse dia, {n} dias antes do que este cálculo prefere.',
  'lab.trip.play': 'Ver a viagem',
  'lab.trip.voyage': '{date}, dia {n} da viagem',
  'lab.trip.mapNote':
    'Visto de cima. As órbitas e a rota estão em escala; os planetas são desenhados bem maiores.',
  'lab.trip.mapAlt':
    'A rota ao redor do Sol, vista de cima. Partida: {from}. Chegada: {to}. Duração: {days}.',
  'lab.trip.mark.depart': '{world}, partida',
  'lab.trip.mark.arrive': '{world}, chegada',
  'lab.trip.chartTitle':
    'Velocidade a compensar conforme o dia da partida, em km/s',
  'lab.trip.chartNote':
    'Os pontos baixos são os bons dias. A curva para onde seria preciso mais de {x} vezes a velocidade do melhor dia.',
  'lab.trip.chartAlt':
    'Curva da velocidade a compensar para cada dia de partida. Pontos baixos: {dates}.',
  'lab.trip.tip': '{date}: {v} km/s',
  'lab.trip.departure': 'Partida: {date}',
  'lab.trip.earlier': 'Datas anteriores',
  'lab.trip.later': 'Datas posteriores',
  'lab.trip.backTitle': 'E a volta?',
  'lab.trip.searching': 'Procurando a volta…',
  'lab.trip.back':
    'Os planetas precisam estar bem posicionados de novo: {wait} de espera no destino ({world}), partida em {depart}, retorno em {arrive}. A expedição inteira: {total}.',
  'lab.trip.a.coast':
    'Um só impulso na partida e depois só a atração do Sol. As sondas reais corrigem a rota algumas vezes no caminho.',
  'lab.trip.a.flyby':
    'Nenhuma ajuda de outro planeta no caminho. Passar perto de Vênus ou de Júpiter pode poupar muita velocidade: Cassini e Galileo fizeram isso. Por isso Urano e Netuno não são oferecidos aqui.',
  'lab.trip.a.cost':
    'A velocidade a compensar é a diferença com o primeiro planeta na partida mais a diferença com o segundo na chegada. O melhor dia é aquele em que essa soma é menor; uma missão real também considera a estação, o local de chegada e o foguete.',
  'lab.trip.a.landing':
    'Decolar do solo e pousar não são contados: só a viagem, uma vez em órbita.',
  'lab.trip.a.sizes':
    'As posições dos planetas são as reais, dia a dia; as datas de chegada das sondas reais são as de suas fichas no Galaxy.',
  // ── devant le Soleil (lot 65) ──
  'lab.exp.transit': 'Na frente do Sol',
  'lab.exp.transit.blurb':
    'Às vezes um planeta cruza o disco do Sol. Reveja qualquer passagem de 1600 a 2200, do lugar que você escolher.',
  'lab.card.transits': 'Na frente do Sol',
  'transit.safety':
    'Nunca olhe para o Sol de verdade sem um filtro próprio, nem por um segundo: ele queima o olho sem doer. Aqui não há perigo.',
  'transit.which': 'Qual passagem',
  'transit.group.earth': 'A Terra vista de Marte',
  'transit.theEarth': 'A Terra',
  'transit.from': 'Visto de',
  'transit.centre': 'O centro da Terra',
  'transit.compare': 'Comparar com',
  'transit.compare.none': 'Nenhum outro lugar',
  'transit.places.history': 'Lugares com história',
  'transit.places.cities': 'Cidades',
  'transit.place.tahiti': 'Taiti, ponta Vênus',
  'transit.place.vardo': 'Vardø, norte da Noruega',
  'transit.place.hoole': 'Much Hoole, Inglaterra',
  'transit.place.paris': 'Paris',
  'transit.north': 'Norte',
  'transit.skyTop': 'alto do céu',
  'transit.nowAt': '{place}, {day}, {time} na hora do lugar.',
  'transit.nowCentre': '{day}, {time}, como visto do centro da Terra.',
  'transit.nowMars': '{day}, {time}, visto de Marte.',
  'transit.sunUp': 'O Sol está a {deg}° acima do horizonte.',
  'transit.sunLow': 'O Sol toca o horizonte.',
  'transit.sunDown': 'O Sol está abaixo do horizonte: não se vê nada.',
  'transit.where.on': '{planet} está na frente do Sol.',
  'transit.where.edge': '{planet} está cruzando a borda.',
  'transit.where.off': '{planet} está ao lado do Sol.',
  'transit.play': 'Ver a passagem',
  'transit.time': 'Hora: {time}',
  'transit.steps': 'Passo a passo',
  'transit.step.first': 'o planeta toca a borda',
  'transit.step.second': 'está inteiro sobre o Sol',
  'transit.step.middle': 'o meio',
  'transit.step.third': 'toca a outra borda',
  'transit.step.fourth': 'deixou o Sol',
  'transit.step.night': 'Sol abaixo do horizonte',
  'transit.span': '{m} min {s} s',
  'transit.spanH': '{h} h {m} min {s} s',
  'transit.spanOne': 'De uma borda à outra: {span}.',
  'transit.spanBoth':
    'De uma borda à outra: {span} de {place}, {span2} de {other}. Os dois lugares não veem o planeta no mesmo ponto do Sol.',
  'transit.missed': 'Daqui, o planeta passa bem ao lado do Sol sem tocá-lo.',
  'transit.story.1631m':
    'A primeira passagem que alguém viu. Kepler a tinha previsto, mas morrera no ano anterior. Em Paris, Pierre Gassendi olhava.',
  'transit.story.1631v':
    'Um mês depois de Mercúrio, Gassendi procurou Vênus e não viu nada: em Paris o Sol não tinha nascido. Escolha Paris para conferir.',
  'transit.story.1639':
    'Um jovem inglês, Jeremiah Horrocks, tinha calculado esta passagem um mês antes. Ele e seu amigo William Crabtree parecem ser as duas únicas pessoas que a viram. Veja de Much Hoole: o Sol se põe no meio da passagem.',
  'transit.story.1761':
    'Estudiosos cruzaram o mundo para cronometrá-la. Edmond Halley tinha explicado por quê: dois lugares distantes não veem Vênus cruzar o Sol no mesmo tempo, e a diferença dá a distância do Sol.',
  'transit.story.1769':
    'James Cook navegou até o Taiti para estas seis horas. “Nem uma nuvem o dia todo”, escreveu. Ao mesmo tempo, Maximilian Hell olhava do norte da Noruega, sob o Sol da meia-noite.',
  'transit.story.2012':
    'A última vez que Vênus cruzou o Sol. A próxima será em dezembro de 2117: quase ninguém que vivia em 2012 a verá.',
  'transit.story.earth':
    'De Marte, é a Terra que cruza o Sol, e às vezes a Lua ao lado dela, quatro vezes mais estreita. Ninguém viu isso ainda.',
  'transit.story.past':
    '{planet} cruzou o Sol: {day}. Escolha um lugar para saber se o Sol estava visível lá.',
  'transit.story.ahead':
    '{planet} cruzará o Sol: {day}. Escolha um lugar para saber se será vista de lá.',
  'transit.method.title': 'Medir a distância do Sol, como em 1769',
  'transit.method.intro':
    'Vênus levou mais tempo para cruzar o Sol vista da Noruega do que do Taiti. Quanto mais perto o Sol, maior essa diferença. Mova o cursor até o cálculo dar o que os observadores mediram.',
  'transit.method.slider': 'Se o Sol estivesse a {n} milhões de km',
  'transit.method.col.what': 'Tempo a mais na Noruega',
  'transit.method.col.measured': 'Medido em 1769',
  'transit.method.col.computed': 'A esta distância',
  'transit.method.whole': 'De borda a borda',
  'transit.method.inside': 'Vênus inteira sobre o Sol',
  'transit.method.tooNear':
    'As diferenças calculadas são grandes demais: o Sol deve estar mais longe.',
  'transit.method.tooFar':
    'As diferenças calculadas são pequenas demais: o Sol deve estar mais perto.',
  'transit.method.between':
    'Uma diferença é grande demais, a outra pequena demais: a resposta está por aqui.',
  'transit.method.hit': '{n} milhões de km: é o que dá a medida “{what}”.',
  'transit.method.note':
    'As duas medidas não concordam: cerca de {a} e {b} milhões de km. A distância verdadeira, {real} milhões de km, está entre elas. A borda de Vênus parece grudar na borda do Sol, e ninguém sabia em que instante parar o relógio. Reunindo vários lugares, os astrônomos da época acharam de 150 a 156 milhões de km.',
  'transit.a.times':
    'As horas são calculadas, com a posição dos planetas dada pelo JPL da NASA. Coincidem com as listas da NASA com menos de dois minutos de diferença até 2060.',
  'transit.a.future':
    'Depois de 2060 a hora pode errar por vários minutos: ninguém consegue prever exatamente como a rotação da Terra vai desacelerar.',
  'transit.a.size':
    'O planeta está desenhado no seu tamanho real. Mercúrio é só um ponto: um círculo ajuda a encontrá-lo.',
  'transit.a.spots':
    'As manchas do Sol são as contadas naquele dia, a partir de 1874. Antes, e para o futuro, o disco fica limpo.',
  'transit.a.air':
    'A imagem não mostra as nuvens nem o ar que achata o Sol perto do horizonte.',
  'transit.sources': 'Fontes: posições do JPL Horizons; listas de passagens da',
  'transit.sources1769': 'Tempos de 1769:',
  // ── fin devant le Soleil ──
  'lab.exp.sky': 'O céu de um lugar',
  'lab.exp.sky.blurb':
    'Fique no chão de um mundo e olhe para cima: o que há no céu, onde, e quando o Sol nasce.',
  'lab.sky.intro':
    'Escolha um mundo e um lugar, depois arraste a vista para virar a cabeça. Tudo está no lugar real e no tamanho real.',
  'lab.sky.world': 'Mundo',
  'lab.sky.place': 'Lugar',
  'lab.sky.custom': 'Outro lugar…',
  'lab.sky.lat': 'Latitude',
  'lab.sky.lon': 'Longitude',
  'lab.sky.time': 'Hora, ao longo de um dia do lugar',
  'lab.sky.now': 'Data da cena',
  'lab.sky.toRise': 'Nascer do Sol',
  'lab.sky.toSet': 'Pôr do Sol',
  'lab.sky.at':
    '{time}. Hora solar do lugar: {hour}h{minute}, meio-dia quando o Sol está mais alto.',
  'lab.sky.direction': 'Direção: {wind}',
  'lab.sky.height': 'Olhar para cima: {deg}',
  'lab.sky.rise': 'Nascer do Sol:',
  'lab.sky.set': 'Pôr do Sol:',
  'lab.sky.sunAt': '{time}, na direção {wind}',
  'lab.sky.noRise': 'O Sol não nasce durante todo este dia: é a noite polar.',
  'lab.sky.noSet': 'O Sol não se põe durante todo este dia: é o dia polar.',
  'lab.sky.dayHours': 'De um meio-dia ao seguinte: {v} horas.',
  'lab.sky.dayDays': 'De um meio-dia ao seguinte: {v} dias terrestres.',
  'lab.sky.up': 'Acima do horizonte',
  'lab.sky.down': 'Abaixo do horizonte',
  'lab.sky.none': 'Só as estrelas.',
  'lab.sky.where': 'a {deg} de altura, na direção {wind}',
  'lab.sky.moons': '{v} vezes a largura da nossa Lua cheia',
  'lab.sky.drowned': 'invisível de dia',
  'lab.sky.chart': 'O céu na direção {wind}. Acima do horizonte: {list}.',
  'lab.sky.air.none': 'Quase não há ar aqui: o céu é preto mesmo em pleno dia.',
  'lab.sky.air.clear': 'De dia, o ar iluminado pelo Sol esconde as estrelas.',
  'lab.sky.air.dust':
    'De dia, a poeira do ar deixa o céu ocre e esconde as estrelas.',
  'lab.sky.air.veiled':
    'Deste chão, a névoa ou as nuvens escondem tudo: esses astros nunca seriam vistos. A vista mostra o céu sem elas.',
  'lab.sky.assume1':
    'O chão é considerado plano e nu: sem colina, borda de cratera nem prédio.',
  'lab.sky.assume2':
    'O Sol nasce quando sua borda superior cruza o horizonte. Na Terra, o ar o eleva, e a regra habitual dos almanaques é aplicada; nos outros mundos esse efeito não é contado.',
  'lab.sky.assume3':
    'Os discos têm sua largura real. As estrelas e os planetas distantes são pontos: são desenhados maiores para serem vistos. Os anéis de Saturno não são desenhados.',
  'lab.sky.assume4':
    'Só é citado o que o olho nu poderia ver. O brilho é calculado a partir da parte da luz que cada mundo reflete.',
  'lab.sky.eight.title': 'O oito do Sol',
  'lab.sky.eight.intro':
    'Olhe o Sol todos os dias na mesma hora do relógio: em um ano, ele desenha um oito no céu. Em Marte, desenha uma gota.',
  'lab.sky.eight.day': 'Parte do ano decorrida desde a data mostrada',
  'lab.sky.eight.hour': 'Hora do relógio',
  'lab.sky.eight.high': '{day}: o Sol está a {deg} de altura,',
  'lab.sky.eight.under': '{day}: o Sol está abaixo do horizonte ({deg}),',
  'lab.sky.eight.ahead': '{minutes} min adiantado em relação ao relógio.',
  'lab.sky.eight.behind': '{minutes} min atrasado em relação ao relógio.',
  'lab.sky.eight.onTime': 'na hora do relógio.',
  'lab.sky.eight.range':
    'Ao longo do ano: até {ahead} min de avanço, até {behind} min de atraso e {tall} entre o mais alto e o mais baixo.',
  'lab.sky.eight.chart':
    'Os lugares do Sol no céu de {world}, todos os dias do ano na mesma hora',
  'lab.sky.eight.spring': 'primavera',
  'lab.sky.eight.summer': 'verão',
  'lab.sky.eight.autumn': 'outono',
  'lab.sky.eight.winter': 'inverno',
  'lab.sky.eight.why':
    'Duas causas. O eixo do planeta é inclinado: o Sol sobe no verão e desce no inverno, e isso sozinho desenha um oito regular. A órbita é oval: o planeta anda mais rápido quando está perto do Sol. A da Terra é quase redonda, e um laço é apenas maior que o outro. A de Marte é bem mais oval: o laço pequeno desaparece.',
  'lab.sky.eight.limits':
    'Os dois céus estão na mesma latitude e na mesma escala. O relógio aqui não tem fuso horário nem horário de verão: o meio-dia é a metade do dia médio do lugar. Os minutos de Marte são os do seu próprio dia, dividido em 24 horas. O Sol está desenhado maior do que é.',
  'lab.sky.mars.title': 'Uma tempestade de poeira vista do chão',
  'lab.sky.mars.intro':
    'Três rovers fotografaram o Sol, dia após dia, para medir a poeira acima deles. Este é o mesmo lugar na mesma hora, no fim da tarde, de frente para o Sol: à esquerda um dia claro, à direita o dia que você escolher. Com espessura 1, 37% da luz que cai a prumo passa sem tocar um grão.',
  'lab.sky.mars.rover': 'Medido por',
  'lab.sky.mars.slider': 'Dia',
  'lab.sky.mars.worst': 'O dia medido mais espesso',
  'lab.sky.mars.last': 'O dia do 10,8',
  'lab.sky.mars.day': '{day} (dia {sol} da missão).',
  'lab.sky.mars.thick': 'Espessura {tau}.',
  'lab.sky.mars.said':
    'Espessura {tau}, informada pela equipe do rover; o arquivo termina cinco dias antes.',
  'lab.sky.mars.share': 'Parte do Sol direto que chega ao chão: {share}.',
  'lab.sky.mars.under': 'menos de {v}',
  'lab.sky.mars.energy':
    'O que os painéis do Opportunity ainda produziam, junho de 2018',
  'lab.sky.mars.power': '{day}: espessura {tau}, {v} watts-hora',
  'lab.sky.mars.here': 'Em {day}, o {rover} mediu aqui uma espessura de {tau}.',
  'lab.sky.mars.limits':
    'A espessura é medida, em luz infravermelha próxima. A parte de Sol direto decorre dela. A escuridão do céu é calculada, para grãos que devolvem 94% da luz que recebem, e o ocre é uma cor escolhida.',
  'lab.sky.mars.panels':
    'As espessuras que a equipe dava dia a dia não são exatamente as do arquivo, recalculadas em dezembro de 2018. Os painéis perderam mais que o céu: a poeira também se depositava neles.',
  'lab.sky.mars.sources': 'Medições e energia:',
  'lab.sky.mars.read': 'Lido em {date}.',
  'lab.sky.mars.failed': 'Não foi possível carregar as medições dos rovers.',
  'lab.sky.here': 'Ver o céu daqui',
  'lab.sky.wind.n': 'norte',
  'lab.sky.wind.ne': 'nordeste',
  'lab.sky.wind.e': 'leste',
  'lab.sky.wind.se': 'sudeste',
  'lab.sky.wind.s': 'sul',
  'lab.sky.wind.sw': 'sudoeste',
  'lab.sky.wind.w': 'oeste',
  'lab.sky.wind.nw': 'noroeste',
  'lab.sky.short.n': 'N',
  'lab.sky.short.ne': 'NE',
  'lab.sky.short.e': 'L',
  'lab.sky.short.se': 'SE',
  'lab.sky.short.s': 'S',
  'lab.sky.short.sw': 'SO',
  'lab.sky.short.w': 'O',
  'lab.sky.short.nw': 'NO',
  'lab.exp.atmosphere': 'Perfis atmosféricos',
  'lab.exp.atmosphere.blurb':
    'Acompanhe a pressão e a temperatura medidas pela sonda Galileo em Júpiter e pela sonda Huygens em Titã, uma amostra publicada após a outra, e depois compare as duas à mesma pressão.',
  'lab.a.worlds': 'Mundo mostrado',
  'lab.a.compare': 'Comparar à mesma pressão',
  'lab.a.loading': 'Lendo o perfil…',
  'lab.a.unavailable': 'Nenhum perfil medido está disponível para este mundo.',
  'lab.a.loadFailed':
    'Não foi possível ler o perfil. Escolha o mundo novamente para tentar de novo.',
  'lab.a.chartLabel':
    'Esquema do perfil de {body}: a temperatura à esquerda, {other} à direita e uma coluna esquemática ao longo do eixo vertical. A amostra {n} de {total} está selecionada.',
  'lab.a.word.pressure': 'a pressão',
  'lab.a.word.altitude': 'a altitude',
  'lab.a.axis': 'Eixo vertical',
  'lab.a.axis.altitude': 'Altitude',
  'lab.a.axis.pressure': 'Pressão (logarítmica)',
  'lab.a.view': 'Parte mostrada',
  'lab.a.view.all': 'Perfil inteiro',
  'lab.a.view.lower': 'Parte baixa',
  'lab.a.columnNote':
    'A coluna é um esquema. Sua altura segue o eixo vertical e sua cor segue a temperatura medida, da amostra mais fria à mais quente em escala logarítmica. Sua largura não significa nada e nada nela está em escala.',
  'lab.a.legend.range':
    'Cor: de {cold} (amostra mais fria) a {hot} (a mais quente)',
  'lab.a.legend.solid': 'Linha contínua: amostras publicadas',
  'lab.a.legend.dashed':
    'Linha tracejada: ajustada a um modelo, não medida ponto a ponto',
  'lab.a.legend.gap': 'Faixa hachurada: nenhuma amostra publicada',
  'lab.a.refLine.bar1': 'Nível de 1 bar',
  'lab.a.refLine.ground': 'Solo',
  'lab.a.sampleOf': 'Amostra {n} de {total}',
  'lab.a.position': 'Posição no perfil',
  'lab.a.positionValue': 'Amostra {n} de {total}, {altitude}, {pressure}',
  'lab.a.step.prev': 'Amostra acima',
  'lab.a.step.next': 'Amostra abaixo',
  'lab.a.play': 'Reproduzir a descida',
  'lab.a.pause': 'Pausar',
  'lab.a.replay': 'Reproduzir novamente desde o topo',
  'lab.a.playNote':
    'A reprodução desce pelo esquema a velocidade de exibição constante, {seconds} s de cima a baixo. Ela não diz nada sobre o tempo que a sonda levou: nenhum instante é publicado aqui para cada amostra.',
  'lab.a.noMotion':
    'A reprodução está desativada porque seu sistema pede menos movimento. O controle deslizante, as setas do teclado e os pontos de referência fazem o mesmo trabalho.',
  'lab.a.altitude.bar1': 'Altitude a partir do nível de 1 bar',
  'lab.a.altitude.ground': 'Altura acima do solo',
  'lab.a.nature': 'Natureza do valor',
  'lab.a.nature.entry':
    'Perfil da entrada, reduzido pela equipe do instrumento',
  'lab.a.nature.fitted': 'Ajustado à adiabática seca, não é um ponto medido',
  'lab.a.nature.descent': 'Medido durante a descida',
  'lab.a.nature.surface': 'Medido no solo',
  'lab.a.published': 'Uma amostra publicada, nunca uma interpolação.',
  'lab.a.gapNote':
    'Nenhuma amostra é publicada entre {upper} e {lower}: o perfil da entrada termina e o da descida começa. As curvas são interrompidas ali.',
  'lab.a.landmarks': 'Pontos de referência',
  'lab.a.mark.top': 'Topo do perfil',
  'lab.a.mark.pressure': 'Mais próximo de {pressure}',
  'lab.a.mark.coldest': 'Amostra mais fria',
  'lab.a.mark.bottom': 'Base do perfil',
  'lab.a.mark.surface': 'Solo',
  'lab.a.markNote':
    'A amostra mais fria é um ponto deste único perfil. Não se lhe dá o nome de uma camada da atmosfera.',
  'lab.a.table': 'Amostras ao redor da seleção',
  'lab.a.tableCaption':
    'Amostras publicadas ao redor da selecionada. Escolha uma linha para selecioná-la.',
  'lab.a.col.n': 'N.º',
  'lab.a.col.nature': 'Natureza',
  'lab.a.row.select': 'Selecionar a amostra {n}',
  'lab.a.assume.local':
    'Um perfil é uma sonda, em um lugar, em um dia: não é uma média do seu mundo.',
  'lab.a.assume.refs':
    'Júpiter não tem superfície sólida: suas altitudes são contadas a partir do nível em que a pressão vale 1 bar. As de Titã são contadas a partir do solo. Os dois zeros não são o mesmo lugar.',
  'lab.a.assume.fitted':
    'Em Júpiter, abaixo de {altitude}, as linhas são ajustadas à adiabática seca pela equipe: a fonte diz que não são uma lista de pontos medidos.',
  'lab.a.assume.titan': 'Em Titã a descida é medida: nada nela é ajustado.',
  'lab.a.assume.colour':
    'As cores mostram a temperatura das amostras em escala logarítmica, da mais fria à mais quente do perfil. A coluna é um esquema.',
  'lab.a.assume.time':
    'A posição vertical e a reprodução não carregam instante nem trajetória da sonda.',
  'lab.a.assume.layers':
    'Nenhuma camada da atmosfera é nomeada aqui: o limite de uma camada é um resultado da análise da equipe do instrumento, que estas amostras não mostram por si sós.',
  'lab.a.sourceTitle': 'De onde vêm as amostras',
  'lab.a.src.segment': '{kind}: {product}',
  'lab.a.src.surface': 'Leitura no solo: {product}',
  'lab.a.cmp.intro':
    'Os dois perfis são lidos à mesma pressão. A pressão significa a mesma coisa nos dois mundos; a altitude, não.',
  'lab.a.cmp.range': 'Os dois perfis cobrem as pressões de {low} a {high}.',
  'lab.a.cmp.slider': 'Pressão',
  'lab.a.cmp.go': 'Ir para {pressure}',
  'lab.a.cmp.offset': 'Amostra publicada mais próxima, a {offset} em pressão',
  'lab.a.cmp.gap':
    'Nenhuma amostra publicada a esta pressão: o perfil não tem nenhuma entre {upper} e {lower}.',
  'lab.a.cmp.outside': 'Esta pressão está fora do perfil.',
  'lab.a.cmp.altNote':
    'As altitudes não são comparadas: as de Júpiter são contadas a partir do nível de 1 bar, as de Titã a partir do solo.',
  'lab.a.cmp.chartLabel':
    'Temperatura em função da pressão para Júpiter e para Titã, em um mesmo eixo de pressão.',
  'lab.a.announce':
    'Amostra {n} de {total}: {altitude}, {pressure}, {temperature}.',
  'lab.a.announce.cmp': 'A {pressure}: {first}; {second}.',
  'lab.a.announce.cmpSample': '{name}, {altitude}, {temperature}',
  'lab.a.announce.cmpNone': '{name}, nenhuma amostra publicada',
  'lab.card.atmosphere': 'Explorar o perfil atmosférico',
  'journal.title': 'Diário de missão',
  'journal.openButton': 'Diário de missão',
  'journal.close': 'Fechar o diário de missão',
  'journal.subject': 'Sonda ou mundo',
  'journal.group.crafts': 'Sondas',
  'journal.group.worlds': 'Mundos',
  'journal.filters': 'Tipos de eventos exibidos',
  'journal.kind.launch': 'Lançamento',
  'journal.kind.flyby': 'Sobrevoo',
  'journal.kind.orbit-insertion': 'Entrada em órbita',
  'journal.kind.surface-contact': 'Contato',
  'journal.kind.perihelion': 'Periélio',
  'journal.kind.perijove': 'Perijovo',
  'journal.kind.observation': 'Observação',
  'journal.title.launch': '{craft}: lançamento',
  'journal.title.flyby': '{craft}: sobrevoo ({body})',
  'journal.title.orbit': '{craft}: entrada em órbita ({body})',
  'journal.title.contact.rest': '{craft}: repouso na superfície ({body})',
  'journal.title.contact.entry': '{craft}: nível de 1 bar ({body})',
  'journal.title.contact.touch': '{craft}: toque breve ({body})',
  'journal.title.contact.impact': '{craft}: impacto ({body})',
  'journal.title.contact.ground': '{craft}: queda no solo ({body})',
  'journal.title.perihelion': '{craft}: maior aproximação do Sol',
  'journal.title.perijove': '{craft}: perijovo PJ{pj}',
  'journal.title.probe': '{probe}: atmosfera ({body})',
  'journal.probe.galileo-probe': 'A sonda atmosférica Galileo',
  'journal.probe.huygens': 'A sonda Huygens',
  'journal.obsType.tileset': 'Imagens: {body}',
  'journal.obsType.heightfield': 'Relevo: {body}',
  'journal.obsType.texture': 'Mapa de superfície: {body}',
  'journal.obsType.profile': 'Atmosfera: {body}',
  'surface.relief.acquiredCandidates':
    'alturas obtidas de imagens: imagens candidatas dos índices do PDS, de {from} a {to} (não são as datas exatas das imagens usadas)',
  'journal.period.mission':
    'limites da fase da missão, de {from} a {to} (não são as datas das imagens deste produto)',
  'journal.periodShort.candidate-envelope': 'Imagens candidatas, {from} a {to}',
  'journal.periodShort.mission-phase': 'Fase da missão, {from} a {to}',
  'journal.boundsNotScene':
    'Estes limites não são a data de uma observação nem a da cena.',
  'journal.mixedShort': 'Datas de várias missões',
  'journal.obsMixed':
    'Este produto mistura várias missões, por isso as datas não são só desta sonda: {period}.',
  'journal.undatedShort': 'Data não publicada',
  'journal.since': 'Desde {from}',
  'journal.range': 'De {from} a {to}',
  'journal.computed': 'calculado aqui',
  'journal.minutes': '{n} min',
  'journal.fact.distance': 'Distância ao centro ({body})',
  'journal.fact.radii': 'Em raios do mundo ({body})',
  'journal.fact.altitudeEquator': 'Altitude acima do raio equatorial',
  'journal.fact.altitudeSun': 'Altitude acima do raio solar',
  'journal.fact.speed': 'Velocidade relativa ({body})',
  'journal.fact.sunlight': 'Luz do Sol, comparada com a distância da Terra',
  'journal.fact.light': 'Tempo de viagem da luz até a Terra',
  'journal.fact.instrument': 'Instrumento',
  'journal.fact.measured': 'Medido',
  'journal.fact.recordInstrument': 'Instrumento citado pelo produto',
  'journal.fact.archive': 'Instrumentos correspondentes do arquivo',
  'journal.discs':
    'Diâmetro aparente a partir da sonda ({body}): {angle}°. A Lua a partir da Terra nesse dia: {moon}°. Os dois discos têm a mesma escala.',
  'journal.action.scene': 'Ver este momento na cena',
  'journal.action.card': 'Ficha: {body}',
  'journal.action.profile': 'Abrir o perfil atmosférico',
  'journal.action.measure': 'Medir o relevo: {body}',
  'journal.action.imagery': 'Ver: {body}',
  'journal.action.tour': 'Visita guiada: {title}',
  'journal.scene.outside':
    'Este instante fica fora da trajetória disponível no Galaxy: a cena não pode mostrá-lo.',
  'journal.probeCarried':
    '{probe} viajava com {craft} e mediu com o próprio instrumento. Estes valores não vêm dos instrumentos do orbitador.',
  'journal.doi': 'Dados: doi:{doi}',
  'journal.archiveUnavailable':
    'O registro de arquivo desta sonda não está disponível aqui.',
  'journal.obsUndated':
    'O registro publicado não informa nenhuma data de observação.',
  'journal.obsNotScene':
    'Estas são as datas da observação, não a data da cena.',
  'journal.attribution':
    'A relação vem da ficha do produto, que cita esta missão e este instrumento. Ela não diz qual imagem cobre um ponto específico.',
  'journal.sceneInstant':
    'Na cena, o relógio vai para {instant}, e não para o instante acima.',
  'journal.predicted':
    'Previsto: calculado a partir da solução de trajetória “{solution}” lida em {date}. Não observado.',
  'journal.derived':
    'Calculado a partir da solução de trajetória “{solution}” lida em {date}.',
  'journal.entryNote':
    'É o instante em que a trajetória disponível cruza o nível de 1 bar. Ela continua abaixo, e isso não é uma medição.',
  'journal.launchSource': 'Data de lançamento do catálogo de sondas do Galaxy.',
  'journal.list': 'Todas as entradas',
  'journal.excluded': '{craft}, {kind} ({body}): sem data, {reason}.',
  'journal.reason.boundAtEntry':
    'a sonda já está ligada ao entrar na esfera de influência',
  'journal.reason.companion':
    'a sonda acompanha este corpo sem estar ligada pela gravidade dele',
  'journal.reason.coverage': 'a trajetória publicada termina antes',
  'journal.reason.passing': 'ela só fica ligada ali por alguns dias',
  'journal.reason.forecast':
    'a trajetória disponível foi escrita antes do pouso',
  'journal.reason.unresolved': 'a trajetória disponível não o resolve',
  'journal.instruments': 'Instrumentos e investigações',
  'journal.noObservations':
    'O Galaxy não tem nenhum produto de observação ligado a um destes instrumentos.',
  'journal.position': '{index} de {count}',
  'journal.timeline': 'Linha do tempo das entradas',
  'journal.prev': 'Entrada anterior',
  'journal.next': 'Próxima entrada',
  'journal.summary.craft': '{count} entradas, da mais antiga à mais recente.',
  'journal.summary.body':
    '{count} entradas sobre este mundo, da mais antiga à mais recente.',
  'journal.noEvents':
    'Os registros do Galaxy não contêm nenhum evento documentado desta sonda.',
  'journal.noTrajectory':
    'O Galaxy não tem trajetória utilizável desta sonda: é uma leitura documental.',
  'journal.sources':
    'Os eventos vêm dos registros derivados do Galaxy (sobrevoos, entradas em órbita, contatos, periélios, perijovos); as observações vêm de suas fichas de produtos e perfis atmosféricos.',
  'journal.back': 'Voltar ao diário',
  // les tsunamis et les grands séismes
  'tsunamis.label': 'Tsunamis e grandes terremotos',
  'tsunamis.lead':
    'Quando o fundo do mar se move de repente, toda a água acima se levanta, e uma onda parte em todas as direções. Em alto-mar, ela vai tão rápido quanto um avião, e ninguém a percebe. Perto da costa, ela desacelera e cresce.',
  'tsunamis.pick': 'Escolher o que ver',
  'tsunamis.none': 'Nada',
  'tsunamis.group.tsunami': 'Um tsunami, hora a hora',
  'tsunamis.group.quake': 'Um grande terremoto',
  'tsunamis.group.all': 'Todos de uma vez',
  'tsunamis.view.lisbon-1755': 'Lisboa, 1755',
  'tsunamis.view.krakatoa-1883': 'Krakatoa, 1883',
  'tsunamis.view.sanriku-1896': 'Sanriku, Japão, 1896',
  'tsunamis.view.aleutians-1946': 'Ilhas Aleutas, 1946',
  'tsunamis.view.lituya-1958': 'Baía de Lituya, Alasca, 1958',
  'tsunamis.view.chile-1960': 'Chile, 1960',
  'tsunamis.view.alaska-1964': 'Alasca, 1964',
  'tsunamis.view.sumatra-2004': 'Oceano Índico, 2004',
  'tsunamis.view.japan-2011': 'Japão, 2011',
  'tsunamis.view.tonga-2022': 'Tonga, 2022',
  'tsunamis.view.kamchatka-2025': 'Kamchatka, Rússia, 2025',
  'tsunamis.view.antioch-115': 'Antioquia, ano 115',
  'tsunamis.view.shaanxi-1556': 'Shaanxi, China, 1556',
  'tsunamis.view.san-francisco-1906': 'São Francisco, 1906',
  'tsunamis.view.tokyo-1923': 'Tóquio, 1923',
  'tsunamis.view.tangshan-1976': 'Tangshan, China, 1976',
  'tsunamis.view.sichuan-2008': 'Sichuan, China, 2008',
  'tsunamis.view.haiti-2010': 'Haiti, 2010',
  'tsunamis.view.turkey-2023': 'Turquia e Síria, 2023',
  'tsunamis.view.tsunamis': 'Todos os tsunamis conhecidos',
  'tsunamis.view.quakes': 'Os grandes terremotos',
  'tsunamis.story.lisbon-1755':
    'Um terremoto ao largo de Portugal. A onda atingiu a Espanha, Marrocos, a Inglaterra e até as Antilhas.',
  'tsunamis.story.krakatoa-1883':
    'O vulcão explodiu e desabou no mar. A explosão também lançou uma onda pelo ar: muito longe dali, ela mexeu o mar antes da chegada da onda.',
  'tsunamis.story.sanriku-1896':
    'A onda inundou a costa nordeste do Japão e depois atravessou o Pacífico até o Havaí.',
  'tsunamis.story.aleutians-1946':
    'A onda partiu do Alasca, mas foi no Havaí, horas depois, que ela mais matou.',
  'tsunamis.story.lituya-1958':
    'O terremoto fez cair rochas em uma baía fechada. A água subiu a encosta em frente e arrancou as árvores. Nunca se mediu uma onda mais alta.',
  'tsunamis.story.chile-1960':
    'O terremoto mais forte já medido. A onda levou 15 horas para chegar ao Havaí, e 22 para chegar ao Japão.',
  'tsunamis.story.alaska-1964':
    'O segundo terremoto mais forte já medido. O fundo do mar se moveu ao longo de cerca de 800 km: a onda partiu de todo esse comprimento.',
  'tsunamis.story.sumatra-2004':
    'O tsunami mais mortal da história. O fundo do mar se moveu ao longo de cerca de 1.200 km, rumo ao norte: a onda partiu de todo esse comprimento.',
  'tsunamis.story.japan-2011':
    'Mais de 500.000 pessoas tiveram de deixar suas casas, e uma usina nuclear foi devastada. A onda foi medida em todo o Pacífico.',
  'tsunamis.story.tonga-2022':
    'Um vulcão explodiu sob o mar. A explosão lançou pelo ar uma onda na velocidade do som: ao longe, ela levantou pequenas ondas antes da chegada do tsunami. Por isso algumas horas medidas vêm antes da linha.',
  'tsunamis.story.kamchatka-2025':
    'Um dos terremotos mais fortes já medidos, mas com pouquíssimas mortes. A onda foi notada até no Chile.',
  'tsunamis.story.old':
    'Na época, ninguém sabia medir um terremoto. A força e o número de mortos vêm de relatos antigos: são pouco seguros.',
  'tsunamis.story.tsunamis':
    '{count} tsunamis, os que a NOAA considera prováveis ou certos; o mais antigo ocorreu há mais de 3.600 anos. Cerca de dois em cada três cercam o Pacífico, e mais de oito em cada dez vêm de um terremoto.',
  'tsunamis.story.quakes':
    '{count} terremotos: os de magnitude 8 ou mais, e os que mataram 10.000 pessoas ou mais. Os mais mortais nem sempre são os mais fortes: depende das cidades e das casas.',
  'tsunamis.fact.magnitude': 'magnitude {size}',
  'tsunamis.fact.highest': 'água até {height}',
  'tsunamis.fact.deaths': '{count} mortos',
  'tsunamis.state':
    '{delay} depois da partida: {done} dos {all} lugares foram atingidos.',
  'tsunamis.state.before': 'A onda ainda não partiu.',
  'tsunamis.run': 'Deixar a onda correr, uma hora por segundo',
  'tsunamis.stop': 'Parar a onda',
  'tsunamis.hours': 'Horas medidas e altura da água',
  'tsunamis.height.under': 'menos de {height}',
  'tsunamis.height.over': '{height} ou mais',
  'tsunamis.cause.quake': 'terremoto',
  'tsunamis.cause.volcano': 'vulcão',
  'tsunamis.cause.slide': 'deslizamento de terra',
  'tsunamis.cause.other': 'outra, ou desconhecida',
  'tsunamis.key.deadly': '{count} mortos ou mais',
  'tsunamis.key.strong': 'magnitude 8 ou mais, menos mortos',
  'tsunamis.note.front':
    'O Galaxy calcula a linha branca só com a profundidade do mar: quanto mais fundo, mais rápida vai a onda. Um ponto cinza espera a onda. Sua hora é a medida, se existir; senão, a calculada.',
  'tsunamis.note.fit':
    'Verificado em {gauges} marégrafos atingidos em menos de dez horas: metade das horas calculadas cai a menos de {minutes} minutos das medidas.',
  'tsunamis.note.bay':
    'A baía é pequena demais para o Galaxy calcular o caminho da onda: só são mostradas as alturas medidas nas margens.',
  'tsunamis.note.names':
    'Cada ponto reúne as medidas feitas num raio de cerca de 25 km e mostra a mais alta. Os nomes dos lugares são os da NOAA.',
  'tsunamis.note.all':
    'Quanto maior o ponto, mais alto a água subiu. Quanto mais se volta no tempo, mais faltam: ninguém os anotou.',
  'tsunamis.note.quakes': 'Quanto maior o ponto, mais forte o terremoto.',
  // fin des tsunamis
  // la foudre (lot 68)
  'lightning.label.earth': 'Onde caem os raios',
  'lightning.label.jupiter': 'Os raios de Júpiter',
  'lightning.lead.earth':
    'A cada segundo, cerca de {count} raios se acendem na Terra, de dia e de noite. A maioria sobre a terra, perto do equador, onde o Sol mais aquece o chão.',
  'lightning.lead.jupiter':
    'Júpiter também tem raios. A sonda Juno os ouviu pelo rádio nas suas {flybys} primeiras passagens bem perto do planeta, de {from} a {to}: {whistlers} assobios e {sferics} estalos. Na Terra, os raios são mais comuns perto do equador. Em Júpiter, perto dos polos.',
  'lightning.when': 'Qual mapa',
  'lightning.when.year': 'O ano inteiro',
  'lightning.when.scene': 'O mês da cena',
  'lightning.run': 'Ver passar os doze meses',
  'lightning.stop': 'Parar',
  'lightning.season':
    'No mês mostrado, {month}, {share}% dos raios estão na metade norte da Terra. Os raios seguem o verão.',
  'lightning.where': 'Ir a um lugar',
  'lightning.where.most': 'Onde mais caem',
  'lightning.where.city': 'Cidades',
  'lightning.place':
    '{place}: cerca de {count} raios por ano em um quadrado de 10 km de lado.',
  'lightning.place.first':
    'Nenhum outro lugar da Terra recebe tantos. À noite, o vento das montanhas encontra o ar quente e úmido do lago, e a tempestade nasce.',
  'lightning.place.times': 'É {times} vezes menos que “{first}”.',
  'lightning.place.month': 'O mês com mais raios: {month}.',
  'lightning.year': 'Raios em um quadrado de 10 km de lado, mês a mês: {list}.',
  'lightning.legend.year': 'Raios em um ano, em um quadrado de 10 km de lado',
  'lightning.legend.month': 'Raios neste mês, em um quadrado de 10 km de lado',
  'lightning.legend.from': '{count} ou mais',
  'lightning.sferic': 'Daqui vinha um estalo',
  'lightning.whistler': 'Daqui subia um assobio',
  'lightning.note.earth':
    'O mapa é uma média de {first} a {last}. Ele vem de antenas no chão, que ouvem o estalo de rádio de cada raio. Elas perdem alguns: {heard} por segundo, contra {seen} para os satélites. As pequenas faíscas não são raios registrados: o Galaxy as sorteia, onde o mapa diz, no ritmo real da Terra.',
  'lightning.note.jupiter':
    'Cada marca é o centro de uma área muito grande: o raio estava em algum ponto ao redor. O Galaxy leu as marcas no mapa impresso no artigo. Onde elas se sobrepõem, uma pode valer por várias. Onde não há nenhuma, talvez a Juno não tenha passado perto o bastante.',
  'lightning.safety':
    'Se você ouve o trovão, o raio já pode atingir você. Nenhum lugar ao ar livre é seguro: entre em um abrigo.',
  // fin de la foudre
  // ── les grandes éruptions (lot 69) ──
  'launches.label': 'De onde partem os foguetes',
  'launches.reading': 'Lendo a lista de lançamentos.',
  'launches.failed':
    'Não foi possível ler a lista de lançamentos. Feche e abra de novo para tentar outra vez.',
  'launches.lead':
    'Desde {year}, {total} foguetes tentaram pôr algo em órbita ou enviá-lo ainda mais longe. Eles partiram de {sites} lugares.',
  'launches.show': 'Mostrar no globo',
  'launches.key.total': 'Todos os lançamentos desde {year}',
  'launches.key.year': 'Os do ano mostrado',
  'launches.pick': 'Ir a uma base',
  'launches.pick.none': 'Nenhuma',
  'launches.option': '{site} ({country}): {total}',
  'launches.sea': 'No mar',
  'launches.plate': '{year}: {count} lançamentos',
  'launches.slider': 'Ano',
  'launches.year': 'Lançamentos em {year}: {count}.',
  'launches.chart': 'Os lançamentos ano a ano. O máximo: {count}, em {year}.',
  'launches.chart.site': '{site}, ano a ano. O máximo: {count}, em {year}.',
  'launches.play': 'Passar os anos',
  'launches.pause': 'Pausa',
  'launches.fact.count': 'Lançamentos: {total}, dos quais {failed} falharam.',
  'launches.fact.first': 'Primeiro sucesso: {day}, com um foguete {rocket}.',
  'launches.fact.none': 'Nenhum teve sucesso até agora.',
  'launches.fact.speed':
    'Como a Terra gira, aqui o solo avança para o leste a {speed}: um impulso para um foguete que parta para esse lado.',
  'launches.story.baikonur':
    'O primeiro satélite, o Sputnik, partiu daqui em 4 de outubro de 1957. A primeira pessoa no espaço, Iuri Gagarin, também, em 12 de abril de 1961, da mesma plataforma.',
  'launches.story.canaveral':
    'A Apollo 11 partiu daqui para a Lua em 16 de julho de 1969, com três pessoas a bordo. O centro espacial Kennedy, logo ao lado, é contado junto.',
  'launches.story.plesetsk':
    'Nenhum outro lugar viu tantos lançamentos: {total}. No ano mais movimentado foram {count}, mais de um por semana.',
  'launches.story.vandenberg':
    'Daqui, a maioria dos foguetes vai para o sul, sobre o oceano, para pôr satélites num caminho que passa sobre os polos.',
  'launches.story.kourou':
    'A base da Europa, bem perto do equador. O primeiro foguete Ariane partiu daqui em 24 de dezembro de 1979, e o telescópio James Webb em 25 de dezembro de 2021.',
  'launches.story.jiuquan':
    'O primeiro satélite chinês partiu daqui em 24 de abril de 1970, e a primeira pessoa que a China enviou ao espaço, Yang Liwei, em 15 de outubro de 2003.',
  'launches.story.sriharikota':
    'Uma ilha na costa leste da Índia. A Chandrayaan-1, a primeira sonda indiana à Lua, partiu daqui em 22 de outubro de 2008.',
  'launches.story.mahia':
    'Daqui parte um só modelo de foguete, o Electron. A base é da empresa que o fabrica, a Rocket Lab.',
  'launches.story.starbase':
    'É daqui que parte o Starship. O catálogo não conta seus três primeiros voos, que não visavam a órbita.',
  'launches.story.sea-launch':
    'Aqui não há terra: os foguetes partiam de uma plataforma flutuando no Pacífico, bem no equador, onde a Terra gira mais depressa.',
  'launches.story.san-marco':
    'Duas plataformas italianas apoiadas no mar, diante do Quênia. Nove satélites partiram delas entre 1967 e 1988.',
  'launches.story.hammaguir':
    'No Saara, na Argélia. A França pôs daqui seu primeiro satélite em órbita em 26 de novembro de 1965. Foi o terceiro país a fazer isso com o próprio foguete, depois da União Soviética e dos Estados Unidos.',
  'launches.story.woomera':
    'Um deserto no sul da Austrália. O WRESAT, o primeiro satélite do país, partiu daqui em 29 de novembro de 1967.',
  'launches.note':
    'Contagem até {last}, com as falhas. Não são contados os foguetes que não visavam a órbita, nem os que explodiram antes de sair do chão. Um foguete solto por um avião é contado no lugar de onde o avião decolou. No mar, o lugar é aproximado.',
  'sea.label': 'O mar que sobe e desce',
  'sea.reading': 'Lendo o mapa do fundo do mar.',
  'sea.failed':
    'Não foi possível ler o mapa do fundo do mar. Feche e abra de novo para tentar outra vez.',
  'sea.lead':
    'Há {years} anos, havia tanta água presa no gelo sobre a terra que o mar estava {height} mais baixo. Mova o mar e veja as costas mudarem. A linha clara é a costa de hoje.',
  'sea.slider': 'Nível do mar',
  'sea.today': 'O mar de hoje',
  'sea.lower': 'Mar {height} mais baixo',
  'sea.higher': 'Mar {height} mais alto',
  'sea.now': 'Hoje',
  'sea.ago': 'Há {years} anos',
  'sea.melted': 'Se todo o gelo derretesse',
  'sea.state.today': 'O mar está no nível de hoje.',
  'sea.state.lower': '{level}: a terra firme ganha {land} milhões de km².',
  'sea.state.higher':
    '{level}: {land} milhões de km² de terras ficam debaixo d’água.',
  'sea.pick': 'Ir a um lugar',
  'sea.pick.none': 'Nenhum',
  'sea.place.channel': 'O canal da Mancha e o mar do Norte',
  'sea.place.bering': 'Da Ásia ao Alasca',
  'sea.place.sahul': 'Austrália e Nova Guiné',
  'sea.place.sunda': 'Indonésia',
  'sea.place.provence': 'A gruta Cosquer, perto de Marselha',
  'sea.place.florida': 'Flórida',
  'sea.place.lowlands': 'Os Países Baixos e a Dinamarca',
  'sea.place.bengal': 'Bangladesh',
  'sea.place.antarctica': 'A Antártida',
  'sea.story.channel':
    'O canal da Mancha estava seco, e grande parte do mar do Norte também. Mais tarde, quando o gelo começou a derreter, pessoas caçaram e viveram em aldeias onde hoje os barcos pescam.',
  'sea.story.bering':
    'Uma planície de capim ligava a Ásia ao Alasca. Ela media 1.600 km de norte a sul: dava para atravessá-la a pé sem nunca ver o mar.',
  'sea.story.sahul':
    'A Austrália e a Nova Guiné eram uma só terra, chamada Sahul. Já havia gente ali: parte do seu país está hoje debaixo do mar.',
  'sea.story.sunda':
    'Bornéu, Java e Sumatra não eram ilhas: eram a ponta da Ásia. O mar raso que as separa era terra.',
  'sea.story.provence':
    'A entrada desta gruta pintada está hoje a {entrance} debaixo do mar. Quando seus animais foram desenhados, entre eles focas e grandes araus, a praia ficava a entre 6 e 10 km dali.',
  'sea.story.florida':
    'Com todo o gelo derretido, a Flórida desapareceu, e o mar sobe bem para dentro pelo vale do Mississippi.',
  'sea.story.lowlands':
    'Com todo o gelo derretido, os Países Baixos e quase toda a Dinamarca ficam debaixo d’água, e o norte da Alemanha também.',
  'sea.story.bengal':
    'Com todo o gelo derretido, o mar cobre quase todo Bangladesh, um país construído pela lama de grandes rios.',
  'sea.story.antarctica':
    'Sem o gelo, a Antártida seria uma terra menor, cercada de ilhas. Na verdade, o solo, livre desse peso, subiria devagar.',
  'sea.history': '800.000 anos de mar',
  'sea.history.text':
    'O mar desce quando os grandes gelos crescem e volta a subir quando eles derretem. Isso aconteceu muitas vezes em {years} anos. No ponto mais baixo, ele estava {height} abaixo do de hoje.',
  'sea.time': 'Voltar no tempo',
  'sea.play': 'Avançar o tempo',
  'sea.pause': 'Pausa',
  'sea.note':
    'É um mapa simples: ele mantém o fundo do mar e as costas de hoje. Na verdade, o peso do gelo afundou o solo, que ainda sobe. Cada quadrado mede 9 km: um estreito pode faltar. A curva é boa com margem de uns {spread}. Os grandes gelos só são desenhados para a última era do gelo e só no norte; os da Groenlândia e da Antártida só somem no último passo. Desde 1880, o mar subiu de {since} a {until} cm.',
  'eruptions.label': 'As grandes erupções',
  'eruptions.lead':
    'Um vulcão pode lançar sua cinza mais alto que os aviões. Escolha uma erupção: você vai ao vulcão, naquele dia, e a cinza sobe até a altura real.',
  'eruptions.pick': 'Escolher o que olhar',
  'eruptions.none': 'Nada',
  'eruptions.view.all': 'Todos os vulcões de uma vez',
  'eruptions.view.santorini': 'Santorini',
  'eruptions.view.vesuvius-79': 'Vesúvio, 79',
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
    'Os {volcanoes} vulcões da lista de erupções marcantes da NOAA. {near} deles estão a menos de {km} km de uma borda onde duas placas da crosta terrestre se aproximam. Em volta do Pacífico, eles desenham o Círculo de Fogo.',
  'eruptions.story.santorini':
    'Na Idade do Bronze, esta ilha grega explodiu. O meio do vulcão desabou, e o mar encheu o buraco: é a baía redonda que se vê hoje.',
  'eruptions.story.vesuvius-79':
    'Cerca de 3 m de cinza e pedras leves caíram sobre Pompeia. Depois, nuvens ardentes desceram as encostas. As cidades romanas de Pompeia e Herculano ficaram enterradas por séculos.',
  'eruptions.story.tambora-1815':
    'A maior erupção da história escrita. Seu véu tapou parte do Sol no mundo todo. No verão de 1816, nevou na Nova Inglaterra, e chuvas frias estragaram as colheitas da Europa. A fome matou mais gente que o vulcão.',
  'eruptions.story.krakatoa-1883':
    'A ilha se destruiu. O que mais matou foram as ondas que ela levantou: você pode segui-las em “Tsunamis e grandes terremotos”.',
  'eruptions.story.pelee-1902':
    'Uma nuvem ardente de gás e cinza desceu a encosta e destruiu a cidade de Saint-Pierre, na Martinica. Nenhum vulcão matou mais gente no século 20.',
  'eruptions.story.katmai-1912':
    'A maior erupção do século 20 durou quase três dias, em um canto quase vazio do Alasca.',
  'eruptions.story.st-helens-1980':
    'Um terremoto fez deslizar um lado inteiro da montanha: o maior deslizamento de terra já registrado. O vulcão, aberto de repente, explodiu para o lado. Veja sua cratera: falta uma borda.',
  'eruptions.story.ruiz-1985':
    'Uma erupção modesta, em uma montanha coberta de neve e gelo. O gelo derreteu, e rios de lama desceram os vales até a cidade de Armero.',
  'eruptions.story.pinatubo-1991':
    'Os cientistas a viram chegar, e as pessoas saíram a tempo: pelo menos 5.000 vidas salvas. Seu véu esfriou a Terra em cerca de meio grau até 1993.',
  'eruptions.story.eyjafjallajokull-2010':
    'Uma nuvem pequena ao lado das outras, mas o vento a levou para a Europa. Grande parte do céu do norte da Europa foi fechada aos aviões.',
  'eruptions.story.tonga-2022':
    'A nuvem vulcânica mais alta já medida por satélites. O vulcão fica sob o mar: a água transformada em vapor de uma só vez ajudou a empurrar a nuvem até a terceira camada do ar.',
  'eruptions.when.santorini': 'Há cerca de 3.600 anos',
  'eruptions.when.vesuvius': 'O ano 79',
  'eruptions.fact.vei': 'força {vei} de 8',
  'eruptions.fact.deaths': '{count} mortos',
  'eruptions.fact.deathsAbout': 'cerca de {count} mortos',
  'eruptions.side': 'Ver a cinza de lado (modo Exploração)',
  'eruptions.everest': 'Everest',
  'eruptions.plume.over': 'pelo menos {height}',
  'eruptions.key.deadly': 'uma erupção matou {count} pessoas ou mais',
  'eruptions.key.other': 'os outros',
  'eruptions.key.edge': 'duas placas se aproximam',
  'eruptions.heights': 'Até onde a cinza subiu',
  'eruptions.note.all':
    'Quanto maior o ponto, mais forte foi a maior erupção do vulcão. A lista guarda as erupções marcantes: mortos, danos, um tsunami ou grande força. Também conta os mortos de um terremoto ou de uma onda que vieram junto.',
  'eruptions.note.plume':
    'Só a altura da nuvem foi medida; sua forma e sua largura são um desenho. O chão é o de hoje. Para as erupções antigas, os cientistas descobrem a altura pelas pedras que caíram.',
  'eruptions.note.none':
    'Nenhuma página que pudemos ler dá a altura desta nuvem: ela não é desenhada. O chão é o de hoje.',
  // ── les jets des mondes glacés (lot 66) ──
  'icejets.label.enceladus': 'Gêiseres',
  'icejets.label.triton': 'Gêiseres vistos em 1989',
  'icejets.label.europa': 'Gêiseres? Não se sabe',
  'icejets.lead.enceladus':
    '{count} gêiseres de gelo e vapor, localizados um a um nas fotos da sonda Cassini. Quase todos saem de quatro longas fendas, as listras de tigre. Provavelmente vêm do mar escondido sob o gelo.',
  'icejets.lead.triton':
    'Em 1989, a sonda Voyager 2 viu duas plumas escuras em Tritão. Uma subia reta até cerca de {height}, e depois o vento a levava. A sonda viu também cerca de 120 rastros escuros no solo, talvez deixados por outras plumas.',
  'icejets.lead.europa':
    'Europa tem gêiseres? Não se sabe. O telescópio Hubble achou que os viu várias vezes, no limite do que consegue medir. Aqui estão dois desses lugares.',
  'icejets.legend.enceladus':
    'Um raio de luz por gêiser; sua fonte está em algum ponto do círculo. Círculo tracejado: um gêiser visto por pouco tempo. Os raios têm {height} de altura e são retos: é uma escolha de desenho. A nuvem real sobe muito mais, e muitos jatos são inclinados.',
  'icejets.legend.triton':
    'Uma linha escura sobe até a altura real, e o rastro segue para oeste. É pequeno: aproxime-se para ver.',
  'icejets.legend.europa':
    'Um ponto de interrogação mostra cada lugar suspeito. O Galaxy não desenha nenhum jato ali.',
  'icejets.orbit':
    'Na data mostrada, Encélado está a {now} de Saturno. Essa distância vai de {near} a {far}.',
  'icejets.orbit.now':
    'Está no ponto mais distante: as fendas lançam cerca de quatro vezes mais gelo do que no resto da órbita.',
  'icejets.orbit.wait':
    'Estará no ponto mais distante em {hours} h: as fendas lançam então cerca de quatro vezes mais gelo do que no resto da órbita.',
  'icejets.peak': 'Ir ao momento mais forte',
  'icejets.pick': 'Escolher um lugar',
  'icejets.none': 'Nenhum',
  'icejets.place.damascus': 'Listra Damascus',
  'icejets.place.baghdad': 'Listra Baghdad',
  'icejets.place.cairo': 'Listra Cairo',
  'icejets.place.alexandria': 'Listra Alexandria',
  'icejets.place.mahilani': 'Mahilani',
  'icejets.place.hili': 'Hili',
  'icejets.place.hubble-2012': 'Suspeito em 2012',
  'icejets.place.hubble-2014': 'Suspeito em 2014 e 2016',
  'icejets.story.stripe': '{count} dos {all} gêiseres estão nesta listra.',
  'icejets.story.mahilani':
    'Uma pluma confirmada pela Voyager 2. Seu rastro se estendia por mais de {trail} para oeste.',
  'icejets.story.hili':
    'A outra pluma confirmada pela Voyager 2. Ela também tinha um rastro para oeste.',
  'icejets.story.hubble-2012':
    'Em 2012, o Hubble viu um brilho fraco sobre o sul de Europa, entre 55 e 75° sul. Seus descobridores tinham 99,9% de certeza de que era vapor de água. Em 2026, refizeram o cálculo com catorze anos de observações: menos de 90%. Para eles, já não é uma prova.',
  'icejets.story.hubble-2014':
    'Em março de 2014, e depois em fevereiro de 2016, o Hubble viu uma mancha escura no mesmo lugar, na borda de Europa quando ela passava na frente de Júpiter. Se era um jato, tinha cerca de {low}, e depois {high} de altura. À noite, o solo ali também é um pouco mais quente do que em outros lugares.',
  'icejets.margin.enceladus':
    'O Galaxy leu esses lugares no mapa da NASA e depois ajustou esse mapa à sua própria imagem de Encélado, com margem de cerca de {width}.',
  'icejets.margin.triton':
    'Nenhuma sonda voltou lá desde então: não se sabe se essas plumas ainda jorram.',
  'icejets.margin.europa':
    'Em 1997, a sonda Galileo talvez tenha atravessado um jato: seus instrumentos sentiram um breve solavanco do campo magnético. Já o telescópio Webb não viu nada. A sonda Europa Clipper vai procurar de perto a partir de 2030.',
  // ── fin des jets ──
  'devils.label': 'Os redemoinhos de poeira',
  'devils.lead':
    'Como na Terra, o ar aquecido pelo solo sobe girando, e a poeira o torna visível. Em Marte, um redemoinho assim pode subir a 20 km.',
  'devils.pick': 'Mostrar um redemoinho',
  'devils.none': 'Nenhum',
  'devils.group.close': 'Vistos de perto',
  'devils.group.wind': 'Empurrados pelo vento, o mais rápido primeiro',
  'devils.group.map': 'No planeta inteiro',
  'devils.view.giant': 'O gigante de Amazonis',
  'devils.view.serpent': 'A serpente',
  'devils.view.ridge': 'O da crista',
  'devils.view.pair': 'O que engole outro',
  'devils.view.sound': 'O que foi ouvido',
  'devils.view.wind': '{day}, {speed}',
  'devils.view.all': 'Todos, por estação',
  'devils.view.spring': 'Primavera no norte, outono no sul',
  'devils.view.summer': 'Verão no norte, inverno no sul',
  'devils.view.autumn': 'Outono no norte, primavera no sul',
  'devils.view.winter': 'Inverno no norte, verão no sul',
  'devils.over': 'mais de {height}',
  'devils.hour': '{speed}: seu caminho em uma hora',
  'devils.enlarged': 'desenhado ampliado',
  'devils.note.enlarged':
    'O mapa do solo aqui é borrado demais para descer perto: este redemoinho está desenhado ampliado. A forma e o giro também são desenhados.',
  'devils.everest': 'Everest',
  'devils.eiffel': 'Torre Eiffel',
  'devils.amazonis': 'Amazonis: {share} deles',
  'devils.time': '{hours}h{minutes}',
  'devils.fact.hour': '{time} pelo Sol do lugar',
  'devils.fact.tall': 'altura: {height}',
  'devils.fact.wide': 'largura: {width}',
  'devils.fact.wind': '{speed} {way}',
  'devils.way.n': 'para o norte',
  'devils.way.ne': 'para o nordeste',
  'devils.way.e': 'para o leste',
  'devils.way.se': 'para o sudeste',
  'devils.way.s': 'para o sul',
  'devils.way.sw': 'para o sudoeste',
  'devils.way.w': 'para o oeste',
  'devils.way.nw': 'para o noroeste',
  'devils.side': 'Vê-lo de lado, na altura real',
  'devils.story.giant':
    'Uma coluna de poeira da altura de mais de dois Everests, fotografada da órbita pela câmera HiRISE, na planície de Amazonis.',
  'devils.story.serpent':
    'Uma brisa do oeste o curva a meia altura, e sua sombra ondula no chão como uma serpente. O comprimento dessa sombra dá a sua altura.',
  'devils.story.ridge':
    'O robô Perseverance o filmou de longe. Só a parte de baixo cabe na imagem: a sombra revelou o resto da altura.',
  'devils.story.pair':
    'O robô Perseverance filmou este grande redemoinho enquanto ele engolia um pequeno, de 5 m de largura.',
  'devils.story.sound':
    'Ele passou bem em cima do robô Perseverance enquanto o microfone estava ligado. É o primeiro redemoinho ouvido em Marte: o vento e, depois, grãos de poeira batendo no robô.',
  'devils.story.fastest':
    'O mais rápido do estudo: {speed}. Mas o ar de Marte é tão rarefeito que esse vento não empurraria você mais do que um de {felt} na Terra.',
  'devils.story.wind':
    'O vento empurrava este a {speed}. Sondas o viram se mover entre duas imagens feitas com segundos de diferença: foi assim que se mediu o vento.',
  'devils.story.all':
    '{seen} redemoinhos vistos da órbita entre {from} e {to}. {share} estão na planície de Amazonis, onde os pontos se amontoam: no mapa publicado distinguem-se {read}.',
  'devils.story.spring':
    'É primavera no norte: a planície de Amazonis se enche de redemoinhos.',
  'devils.story.summer':
    'É verão no norte, e a maioria dos redemoinhos está desse lado.',
  'devils.story.autumn':
    'É outono no norte e primavera no sul: os redemoinhos mudaram de lado.',
  'devils.story.winter':
    'É verão no sul: os redemoinhos desenham um cinturão ao redor do planeta, sobretudo entre 50 e 60 graus sul.',
  'devils.note.column': 'A altura é a real; a forma e o giro são desenhados.',
  'devils.note.thin':
    'A altura é a real; a forma e o giro são desenhados, e a coluna foi alargada para que se veja.',
  'devils.note.away': 'Ele está no lugar do robô, que estava a {away} dele.',
  'devils.note.hour':
    'A fonte não diz a hora: a cena mostra o começo da tarde lá.',
  'devils.note.wind':
    'A flecha é o caminho que ele faria em uma hora nessa velocidade. Um redemoinho nem sempre dura tanto.',
  'devils.note.map':
    'Cada ponto foi lido no mapa do estudo. As sondas não olham todos os lugares por igual: um vazio não prova que não existam.',
  'devils.hours':
    'Eles vivem de dia: são vistos das {first} às {last}, sobretudo entre {from} e {to}, quando o Sol está alto.',
  'redspot.label': 'A Grande Mancha Vermelha encolhe',
  'redspot.lead':
    'A Grande Mancha Vermelha é uma tempestade gigante. Antes cabiam nela três Terras, lado a lado. Hoje mal cabe uma.',
  'redspot.show': 'Mostrar seu tamanho em Júpiter',
  'redspot.late1800s': 'Antes de 1900',
  'redspot.now': '{year}: {width} de largura, ou seja, {count} vezes a Terra.',
  'redspot.note':
    'As quatro primeiras larguras foram publicadas pela NASA. O Galaxy mediu as três últimas nos mapas do Hubble que mostra, com margem de cerca de 500 km (300 milhas). O planeta é girado para que a Mancha fique ao sol. Para um ano sem mapa, a largura da época é desenhada sobre o mapa mais recente. Ninguém sabe se a tempestade vai parar de encolher ou desaparecer.',
  'belt.label': 'O cinturão de asteroides e suas lacunas',
  'belt.lead':
    'Entre Marte e Júpiter, mais de um milhão de asteroides giram ao redor do Sol. De longe, Júpiter abriu vazios nele.',
  'belt.show': 'Mostrar os asteroides',
  'belt.scenes': 'O que olhar',
  'belt.scene.cloud': 'O cinturão como ele é',
  'belt.scene.gaps': 'Os mesmos asteroides, ordenados',
  'belt.scene.side': 'Visto de lado',
  'belt.scene.hildas': 'O triângulo dos Hilda',
  'belt.scene.trojans': 'Os dois enxames de Júpiter',
  'belt.story.cloud':
    '{count} asteroides, cada um em seu lugar real nesse dia. Vistos assim, nenhuma lacuna. E quase tudo é vazio: de um asteroide ao vizinho, cerca de 3 milhões de km (2 milhões de milhas).',
  'belt.story.gaps':
    'Cada asteroide está agora em sua distância média do Sol, e os vazios aparecem. Em “3 para 1”, ele daria exatamente três voltas enquanto Júpiter dá uma. Júpiter o puxaria sempre nos mesmos lugares, até mudar seu caminho.',
  'belt.story.side':
    'O cinturão não é um anel plano: é espesso, como um pneu. Muitos asteroides sobem acima dos planetas e depois mergulham abaixo deles.',
  'belt.story.hildas':
    'Em laranja, {hildas} Hilda: três voltas enquanto Júpiter dá duas. Aqui, o mesmo mecanismo os protege: quando se afastam do Sol, Júpiter está sempre em outro lugar. Juntos, desenham um triângulo que gira com Júpiter.',
  'belt.story.trojans':
    'Em azul, os troianos dividem o caminho de Júpiter: {ahead} à frente, {behind} atrás. Eles o acompanham ao redor do Sol sem nunca alcançá-lo.',
  'belt.run': 'Deixar passar doze anos',
  'belt.gap': '{laps} para {of}',
  'belt.ahead': 'À frente de Júpiter',
  'belt.behind': 'Atrás de Júpiter',
  'belt.outside': 'Mostrado só de {from} a {to}',
  'belt.kind.belt': '{count} no cinturão e ao redor',
  'belt.kind.hilda': '{count} Hilda',
  'belt.kind.trojan': '{count} troianos',
  'belt.note':
    'Só os {count} mais brilhantes são desenhados, maiores que 3 a 6 km (2 a 4 milhas) conforme sejam claros ou escuros; conhecem-se {known} ao todo. Seu lugar vem de órbitas simples, com erro de até {drift} graus de {from} a {to}: fora desses anos, nada é desenhado. Todos os pontos têm o mesmo tamanho; em seu tamanho real, não seriam vistos.',
  'forest.label': 'As florestas que desaparecem, e por quê',
  'forest.lead':
    'Desde {year}, satélites detectam cada pedaço de floresta que desaparece. Este é o mapa, com uma cor por causa. Perder árvores nem sempre é perder a floresta: em alguns lugares ela volta a crescer, em outros nunca.',
  'forest.show': 'Mostrar o mapa no globo',
  'forest.only': 'Causas mostradas',
  'forest.all': 'Todas',
  'forest.group.farms': 'Campos e pastos que ficam',
  'forest.group.fire': 'Fogo',
  'forest.group.logging': 'Corte de madeira',
  'forest.group.shifting': 'Pequenas roças, logo abandonadas',
  'forest.group.built': 'Minas, cidades e estradas',
  'forest.group.nature': 'Tempestades, cheias, insetos',
  'forest.cause.farms': 'campos ou pastos',
  'forest.cause.mines': 'minas ou energia',
  'forest.cause.shifting': 'pequenas roças, logo abandonadas',
  'forest.cause.logging': 'corte de madeira',
  'forest.cause.fire': 'fogo',
  'forest.cause.towns': 'cidades ou estradas',
  'forest.cause.nature': 'tempestades, cheias ou insetos',
  'forest.now': '{who}, de {first} a {last}: {area} de árvores perdidas',
  'forest.area.metric': '{area} km²',
  'forest.area.imperial': '{area} milhas quadradas',
  'forest.none': '{who}: nenhuma floresta contada aqui',
  'forest.few': 'menos de {percent}',
  'forest.touch': 'Toque em um país para ver o que ele perdeu, e por quê.',
  'forest.here': 'Causa principal no lugar tocado: {cause}.',
  'forest.here.none': 'Nenhuma perda detectada bem onde você tocou.',
  'forest.place.world': 'O mundo',
  'forest.place.amazon': 'O Brasil, desmatado para campos e pastos',
  'forest.place.indonesia': 'A Indonésia, transformada em plantações',
  'forest.place.congo': 'O Congo, à beira das estradas',
  'forest.place.sweden': 'A Suécia, cortada e replantada',
  'forest.place.siberia': 'A Sibéria em chamas',
  'forest.place.gold': 'O Peru, pelo ouro',
  'forest.story.world':
    'Cerca de um terço das árvores perdidas não vai voltar a crescer: sobretudo campos e pastos tomaram seu lugar. O resto pode voltar a crescer, às vezes depois de décadas.',
  'forest.story.amazon':
    'Em rosa, a floresta roída pelo sul para dar lugar a campos e pastos. Mais ao norte, seu coração ainda está de pé. Em 2025, o Brasil perdeu bem menos floresta antiga do que no ano anterior.',
  'forest.story.indonesia':
    'Campos e plantações substituíram a floresta, em Sumatra e Bornéu. Neste mapa, os dendezeiros e as seringueiras contam como lavoura, não como floresta.',
  'forest.story.congo':
    'Esses fios verdes seguem as estradas e os rios. Famílias abrem uma pequena roça, cultivam por alguns anos, depois deixam a floresta voltar e vão um pouco mais longe. Mas há cada vez mais gente para alimentar, e a floresta antiga também é derrubada.',
  'forest.story.sweden':
    'Quase tudo é azul: corta-se a madeira para papel e tábuas, depois a floresta é replantada ou volta a crescer sozinha. O mapa mostra uma perda, mas a floresta fica.',
  'forest.story.siberia':
    'Incêndios imensos, longe de qualquer cidade. Essas florestas sempre queimaram e voltaram a crescer, mas o calor e a seca tornam os incêndios mais frequentes e mais violentos.',
  'forest.story.gold':
    'Em branco, a cicatriz deixada pelos garimpeiros à beira dos rios, na região de Madre de Dios: quase um terço das árvores perdidas ali.',
  'forest.note':
    'O mapa vai de {first} a {last}. Cada ponto toma a cor de sua causa principal, encontrada por um computador treinado com lugares verificados a olho. Os satélites veem cada vez melhor: os anos recentes não se comparam totalmente com os primeiros. As árvores que voltam a crescer não são contadas.',
  'ozone.label': 'O buraco na camada de ozônio',
  'ozone.lead':
    'Bem acima de nós, um gás detém a maioria dos raios nocivos do Sol: o ozônio. Reunido ao nível do chão, ele formaria uma camada de apenas {thickness}. Toda primavera desde os anos 1980, grande parte dele desaparece sobre a Antártida.',
  'ozone.show': 'Mostrar o ozônio no globo',
  'ozone.legend': 'Menos de {thickness}, contornado de branco: é o buraco.',
  'ozone.views': 'Ver',
  'ozone.view.before': '{year}, antes do buraco',
  'ozone.view.alarm': '{year}, o alerta',
  'ozone.view.record': '{year}, o maior já visto',
  'ozone.view.split': '{year}, o buraco se divide em dois',
  'ozone.view.small': '{year}, um buraco surpreendentemente pequeno',
  'ozone.view.now': '{year}, o mais recente',
  'ozone.view.other': 'Outro ano',
  'ozone.story.before':
    'A camada é mais fina sobre o polo do que ao redor, mas ainda cobre tudo.',
  'ozone.story.alarm':
    'Três cientistas britânicos publicam o que medem do chão, na Antártida: toda primavera, o ozônio vai embora. Logo se descobre a causa: os gases das geladeiras e dos aerossóis, que sobem até lá e o destroem.',
  'ozone.story.record':
    'Nesse dia, o buraco era quase tão grande quanto a África. Nenhum foi maior desde então.',
  'ozone.story.split':
    'Ventos e um calor incomuns, bem alto no ar, esticam o buraco e o dividem em dois: isso nunca tinha sido visto. De um ano para outro, seu tamanho muda muito, conforme o tempo lá em cima.',
  'ozone.story.small':
    'Fez um calor incomum sobre a Antártida naquele ano, e o ozônio só é destruído com muito frio. Um golpe de sorte do tempo, ainda não uma cura: no ano seguinte, o buraco voltou a ser grande.',
  'ozone.story.now':
    'O buraco ainda é largo, mas é menos profundo do que há vinte anos. Em 1987, vários países decidiram parar de fabricar os gases que o cavam, e todos os países do mundo acabaram assinando. Esses gases levam décadas para deixar o ar: espera-se que o buraco se feche por volta de 2066.',
  'ozone.now': '{date}: {area}',
  'ozone.unknown': 'sem medida',
  'ozone.chart': 'Tamanho do buraco, ano a ano',
  'ozone.touch':
    'Toque no globo para saber quanto ozônio há acima de um lugar.',
  'ozone.here':
    'Acima do lugar tocado: {thickness} de ozônio ({dobson} unidades Dobson).',
  'ozone.here.unknown': 'Sem medida acima do lugar tocado.',
  'ozone.wmo': 'Organização Meteorológica Mundial',
  'ozone.note':
    'Cada mapa é a média de 7 de setembro a 13 de outubro, a primavera no sul, quando o buraco é maior. Os satélites que medem o ozônio precisam da luz do Sol: no mapa de um único dia, o coração da noite polar fica vazio. Em 1995, nenhum satélite media.',
  'crowd.label': 'A multidão ao redor da Terra',
  'crowd.lead':
    'Satélites, pedaços de foguetes, detritos: veja tudo o que gira ao redor da Terra, mês a mês desde o Sputnik, em 1957.',
  'crowd.show': 'Mostrar os objetos ao redor do globo',
  'crowd.scenes': 'Ver',
  'crowd.slider': 'Mês',
  'crowd.now': '{date}: {count} objetos',
  'crowd.kind.satellite': 'Satélites, ativos ou mortos: {count}',
  'crowd.kind.part': 'Estágios de foguete e peças soltas: {count}',
  'crowd.kind.debris': 'Detritos de objetos quebrados: {count}',
  'crowd.scene.today': 'Tudo o que está lá em cima hoje',
  'crowd.scene.sputnik': '1957, o Sputnik sozinho',
  'crowd.scene.ring': 'O anel imóvel',
  'crowd.scene.fengyun': '2007, um satélite abatido',
  'crowd.scene.collision': '2009, dois satélites colidem',
  'crowd.scene.cosmos': '2021, detritos que voltam a cair',
  'crowd.scene.starlink': 'Os satélites Starlink',
  'crowd.story.today':
    'Mais de quatro em cada cinco objetos ficam abaixo de 2.000 km (1.200 milhas).',
  'crowd.story.sputnik':
    'Dois objetos para começar: o Sputnik e o estágio do foguete que o levou. Inicie a reprodução para ver chegar os outros.',
  'crowd.story.ring':
    'A 35.786 km (22.236 milhas) acima do equador, um satélite dá a volta em um dia, como o chão abaixo dele: visto daqui, não se move. As antenas de televisão apontam para esse anel.',
  'crowd.story.fengyun':
    'Em branco, os pedaços de um satélite meteorológico chinês, destruído pela China em janeiro de 2007 para testar uma arma. Ainda em órbita nesse mês: {count}.',
  'crowd.story.collision':
    'Em branco, os pedaços de dois satélites, um americano e um russo, que colidiram em 10 de fevereiro de 2009: o primeiro acidente desse tipo. Ainda em órbita nesse mês: {count}.',
  'crowd.story.cosmos':
    'Em branco, os pedaços de um satélite velho, destruído pela Rússia em novembro de 2021 para testar uma arma. Estavam baixos, onde um pouco de ar ainda freia: caíram um após o outro. Ainda em órbita nesse mês: {count}.',
  'crowd.story.starlink':
    'Em branco, os satélites de uma única rede, a Starlink, que transporta a internet. Em órbita nesse mês: {count}. Hoje é mais da metade dos satélites.',
  'crowd.moon':
    'No modo Educativo, a Lua é desenhada perto demais: na realidade, está nove vezes mais longe do que este anel.',
  'crowd.note':
    'Cada ponto é muito maior do que o objeto que marca. As alturas e as inclinações são reais, mas são as do início de cada vida: desde então, alguns objetos subiram e outros desceram. O lugar ao longo do percurso não está no catálogo: é sorteado ao acaso. Tudo se move {haste} vezes mais rápido do que na realidade. Aqui só estão os objetos grandes o bastante para serem seguidos do chão. A ESA calcula que há mais de 1,2 milhão de pedaços com mais de 1 cm (0,4 polegada).',
  'lights.label': 'As luzes da noite desde 1992',
  'lights.lead':
    'Vistas do espaço, as luzes das cidades desenham à noite um mapa dos humanos. Satélites as observam desde 1992. Alguns países se acendem, outros se apagam.',
  'lights.show': 'Mostrar as luzes no globo',
  'lights.slider': 'Anos',
  'lights.period': '{first}-{last}',
  'lights.compare': 'Mostrar o que mudou',
  'lights.change': '{before} → {after}',
  'lights.change.lit': 'mais iluminado que antes',
  'lights.change.out': 'mais escuro que antes',
  'lights.change.same': 'iluminado, com pouca mudança',
  'lights.world': 'O mundo',
  'lights.now': '{who}, {period}: {change}',
  'lights.start': 'este é o ponto de partida.',
  'lights.times': '{count} vezes a luz de {before}.',
  'lights.more': '{percent} mais luz do que em {before}.',
  'lights.less': '{percent} menos luz do que em {before}.',
  'lights.same': 'quase tanta luz quanto em {before}.',
  'lights.few': 'pouca luz no início para comparar.',
  'lights.touch': 'Toque em um país para ver como sua luz mudou.',
  'lights.places': 'Onde olhar',
  'lights.place.world': 'O mundo',
  'lights.place.china': 'A China se acende',
  'lights.place.india': 'A Índia recebe eletricidade',
  'lights.place.koreas': 'As duas Coreias',
  'lights.place.syria': 'A Síria em guerra',
  'lights.place.ukraine': 'A Ucrânia em guerra',
  'lights.place.france': 'A França apaga',
  'lights.note':
    'Cada mapa é a média de vários anos, em quadrados de 9 km (6 milhas) de lado. Duas famílias de satélites se revezaram, e pesquisadores as ligaram. As equipes não concordam sobre a velocidade com que o mundo se ilumina: outra encontra pelo menos 49% mais luz entre 1992 e 2017, onde este registro encontra cerca do dobro de luz. Esses satélites não veem a luz azul das lâmpadas de LED. Incêndios florestais e queimas de gás também brilham. A Crimeia não é contada em nenhum país.',
  'ocean.label': 'Esvaziar os oceanos',
  'ocean.lead':
    'O que há debaixo do mar? Tire a tampa: a água desce, e aparecem montanhas, vales e fossas.',
  'ocean.show': 'Mostrar o fundo do mar',
  'ocean.drain': 'Esvaziar os oceanos',
  'ocean.fill': 'Enchê-los de novo',
  'ocean.slider': 'Baixar o mar',
  'ocean.level': 'Mar {height} mais baixo',
  'ocean.level.today': 'O mar de hoje',
  'ocean.now.full': 'Os oceanos estão cheios.',
  'ocean.now': '{level}. Fundo seco: {dry}. Água que resta: {left}.',
  'ocean.trace': 'quase nada',
  'ocean.scale': 'Profundidade do fundo',
  'ocean.places': 'O que aparece',
  'ocean.choose': 'Escolher um lugar',
  'ocean.place.world': 'As bordas dos continentes',
  'ocean.place.atlantic': 'As montanhas do Atlântico',
  'ocean.place.mediterranean': 'O Mediterrâneo seco',
  'ocean.place.zealandia': 'Zelândia, o continente submerso',
  'ocean.place.hawaii': 'Havaí, mais alto que o Everest',
  'ocean.place.mariana': 'A fossa das Marianas, a mais profunda',
  'ocean.named.atlantic': 'Dorsal Mesoatlântica',
  'ocean.touch': 'Toque no mar: qual é a profundidade ali?',
  'ocean.land': 'Aqui é terra. Toque no mar.',
  'ocean.depth': 'Aqui, o mar tem cerca de {depth} de profundidade.',
  'ocean.towers': 'São {count} torres Eiffel uma em cima da outra.',
  'ocean.note':
    'O mar desce em toda parte ao mesmo tempo, como se cada buraco tivesse sua tampa. As encostas parecem nove vezes mais íngremes do que são; senão, não apareceriam. Um quadrado do mapa tem cerca de 9 km (6 milhas): faltam as ilhas pequenas e os vales estreitos.',
  'rain.label': 'Uma gota de chuva até o mar',
  'rain.lead':
    'Uma gota de chuva desce, de riacho em rio. Toque em uma terra para ver aonde ela vai.',
  'rain.show': 'Mostrar aonde vai a chuva',
  'rain.ocean.closed': 'Sem saída: a água evapora',
  'rain.ocean.atlantic': 'Para o oceano Atlântico',
  'rain.ocean.pacific': 'Para o oceano Pacífico',
  'rain.ocean.indian': 'Para o oceano Índico',
  'rain.ocean.arctic': 'Para o oceano Ártico',
  'rain.place': 'Fazer chover sobre',
  'rain.choose': 'Escolher um lugar',
  'rain.place.alps': 'Os Alpes suíços: quatro gotas, quatro mares',
  'rain.place.montana': 'Montana, EUA: três gotas, três oceanos',
  'rain.place.itasca': 'O lago Itasca, onde nasce o Mississippi',
  'rain.place.amazon': 'O Peru, onde nasce o Amazonas',
  'rain.place.moscow': 'Moscou, longe de qualquer oceano',
  'rain.by': 'Rios: {rivers}.',
  'rain.ends': 'Chegada: {sea}, depois de cerca de {length}.',
  'rain.stays':
    'Ela para depois de cerca de {length}, em uma baixada sem saída.',
  'rain.replay': 'Fazer chover de novo',
  'rain.note':
    'A região mais clara é toda a terra cuja água termina no mesmo lugar. O mapa segue a forma do solo em quadrados de cerca de 9 km (6 milhas): os riachos, as barragens e os canais não estão nele.',
  'people.label': 'A Terra se enche',
  'people.lead':
    'Cada ponto é um milhão de pessoas. Veja-os aparecer, de 12.000 anos atrás até hoje.',
  'people.show': 'Mostrar os pontos',
  'people.time': 'Época',
  'people.play': 'Ver passar os séculos',
  'people.now': '{when}, em toda a Terra: {people}',
  'people.now.americas': '{when}, nas Américas: {people}',
  'people.ago': 'Há {years} anos',
  'people.year': 'Ano {year}',
  'people.nobody': 'quase ninguém',
  'people.half': 'Mostrar metade da humanidade',
  'people.half.text':
    'Metade dos seres humanos vive em um único círculo, a menos de {km} do seu centro.',
  'people.around':
    'Toque no globo, ou escolha: quantos viviam a menos de {km}?',
  'people.choose': 'Escolher um lugar',
  'people.place.cairo': 'Cairo, às margens do Nilo',
  'people.place.dhaka': 'Daca, Bangladesh',
  'people.place.mexico': 'Cidade do México',
  'people.place.paris': 'Paris, França',
  'people.place.tokyo': 'Tóquio, Japão',
  'people.place.lagos': 'Lagos, Nigéria',
  'people.note':
    'Ninguém contava as pessoas há tanto tempo. Antes dos primeiros censos, pesquisadores calcularam esses números: bastante seguros para uma grande região, muito menos para um só lugar.',
  'travellers.label': 'Os grandes viajantes',
  'travellers.lead':
    'Dez animais usaram um pequeno rastreador que dizia onde eles estavam, dia após dia. Siga suas viagens pelo globo.',
  'travellers.show': 'Mostrar os animais',
  'travellers.pick': 'Seguir',
  'travellers.all': 'Os dez, ao longo do ano',
  'travellers.time': 'Dia',
  'travellers.play': 'Iniciar a viagem',
  'travellers.name.gull-atlantic': 'A gaivota do Atlântico',
  'travellers.name.gull-pacific': 'A gaivota do Pacífico',
  'travellers.name.godwit': 'O fuselo',
  'travellers.name.whale': 'A baleia-jubarte',
  'travellers.name.turtle': 'A tartaruga-verde',
  'travellers.name.penguin': 'O jovem pinguim-imperador',
  'travellers.name.stork': 'A jovem cegonha',
  'travellers.name.osprey': 'A águia-pescadora',
  'travellers.name.cuckoo': 'O jovem cuco',
  'travellers.name.zebra': 'A zebra',
  'travellers.story.all':
    'Nem todos viajaram no mesmo ano: aqui, cada um aparece no mesmo dia do seu próprio ano. Há animais por todos os lados: gire o globo e toque em um deles para segui-lo.',
  'travellers.story.gull-atlantic':
    'Esta gaivota-de-sabine faz ninho em uma ilhota do Ártico canadense e passa o inverno perto da África do Sul, a {far}. Na mesma ilhota, outras vão para o Peru. Cientistas até seguiram um casal que se separava assim, dois anos seguidos, e se reencontrava no ninho.',
  'travellers.story.gull-pacific':
    'Mesma ilhota, mesmo verão, mesma espécie, mas outro oceano: esta gaivota passa o inverno perto do Peru e volta ao ninho em junho, depois de pelo menos {path} de viagem.',
  'travellers.story.godwit':
    'Do Alasca à Nova Zelândia, 11.000 quilômetros (6.800 milhas) sem pousar: nove dias de voo. O fuselo não pode descansar na água. Ele vive da sua gordura, e pode dobrar de peso antes de partir.',
  'travellers.story.whale':
    'Ela deixa as costas quentes da Austrália rumo à Antártida, onde está o krill: pelo menos {path}. No caminho, as baleias deste grupo às vezes param por até 35 dias para comer. A caça quase as fez desaparecer.',
  'travellers.story.turtle':
    'Ela pôs seus ovos em uma ilha no meio do oceano Índico e depois nadou até a costa de Moçambique, a {far}. As tartarugas se orientam em alto-mar, mas seu mapa é grosseiro: algumas passam da ilha que procuram e precisam encontrá-la.',
  'travellers.story.penguin':
    'Ele acabou de deixar a colônia onde nasceu, na borda da Antártida. Passa todo o seu primeiro ano no mar, a até {far} de casa, e nada pelo menos {path}.',
  'travellers.story.stork':
    'Nascida naquele ano na Alemanha, ela segue os adultos até a África. Eles contornam o Mediterrâneo: as cegonhas planam no ar quente que sobe, e quase não há ar assim sobre o mar.',
  'travellers.story.osprey':
    'Ela deixa seu ninho perto de Nova York, passa o inverno no Brasil, a {far}, e volta na primavera a menos de 10 quilômetros (6 milhas) de onde partiu. Essas aves voltam ao mesmo ninho ano após ano.',
  'travellers.story.cuckoo':
    'Um cuco nunca conhece seus pais: outras aves o criam. Antes da sua primeira viagem, cientistas levaram este 1.800 quilômetros (1.100 milhas) mais a leste. Sozinho, ele ainda assim achou o caminho da África.',
  'travellers.story.zebra':
    'Em Botsuana, esta fêmea segue a chuva e o capim, e depois volta. De 1968 a 2004, cercas cortaram essa rota. Quando elas desapareceram, as zebras voltaram a usá-la.',
  'travellers.note':
    'A linha liga uma posição por dia, às vezes menos. Os lugares das duas gaivotas e do fuselo, lidos na luz do dia, podem ter um erro de cerca de 200 quilômetros (120 milhas).',
  'gravity.label': 'Mais pesado aqui, mais leve ali',
  'gravity.lead.moon':
    'A Lua não atrai igual em toda parte: sob seus mares redondos, massas escondidas puxam mais forte. Ajuste uma balança para a Lua: ela marca {weight} em média. Veja o que ela marca em outros lugares.',
  'gravity.lead.mars':
    'Marte não atrai igual em toda parte. Ajuste uma balança para Marte: ela marca {weight} em média. Veja o que ela marca em outros lugares: os vulcões gigantes acrescentam peso, o grande cânion tira.',
  'gravity.show': 'Mostrar onde se pesa mais ou menos',
  'gravity.whole.mars': 'Marte inteiro',
  'gravity.more': 'A balança marca {weight}: {gap} a mais que a média.',
  'gravity.less': 'A balança marca {weight}: {gap} a menos que a média.',
  'gravity.plate': '{place}: {weight}',
  'gravity.place.serenity': 'Mar da Serenidade',
  'gravity.place.crises': 'Mar das Crises',
  'gravity.place.orientale': 'Mar Oriental',
  'gravity.place.olympus': 'Olympus Mons, o vulcão gigante',
  'gravity.place.valles': 'Valles Marineris, o grande cânion',
  'gravity.place.isidis': 'A planície de Isidis',
  'gravity.story.serenity':
    'Uma das cinco grandes massas escondidas da face voltada para nós. Todas as cinco ficam sob mares redondos, visíveis da Terra com um binóculo.',
  'gravity.story.crises':
    'Um chão plano e, mesmo assim, ali se pesa mais que no anel em volta, bem mais leve: toda a massa está no meio.',
  'gravity.story.orientale':
    'Um alvo: pesado no meio, leve em volta, pesado de novo mais longe. Um impacto gigante cavou este buraco, e a rocha densa das profundezas subiu em direção à superfície.',
  'gravity.story.olympus':
    'A atração mais forte de Marte: a montanha é tão grande que puxa você. Mas lá no topo, tão longe do centro de Marte, pesa-se menos mesmo assim.',
  'gravity.story.valles':
    'Aqui falta rocha: um cânion de 4.000 quilômetros (2.500 milhas) de comprimento. Menos rocha sob os pés, menos peso.',
  'gravity.story.isidis':
    'Aqui não há montanha, só uma larga planície em uma antiga bacia de impacto. A massa está escondida embaixo, como sob os mares da Lua.',
  'gravity.note.moon':
    'Medido em {first} por duas pequenas sondas que voavam uma atrás da outra. Os valores comparam os lugares na mesma altitude.',
  'gravity.note.mars':
    'Medido de {first} a {last} seguindo três naves ao redor de Marte. Os valores comparam os lugares na mesma altitude.',
  'drift.label': 'Uma garrafa no mar',
  'drift.lead':
    'Toque no mar: 200 garrafas partem dali. Cada uma avança em saltos de dez dias, e cada salto é um trajeto que uma boia de verdade fez nessas águas.',
  'drift.show': 'Mostrar as garrafas',
  'drift.pick': 'Lançá-las de',
  'drift.pick.none': 'Escolha um lugar, ou toque no mar',
  'drift.time': 'Tempo no mar',
  'drift.play': 'Deixá-las à deriva',
  'drift.now': 'Garrafas na costa depois de {time}: {count} de {all}.',
  'drift.plate': '{time}: {count} de {all} na costa',
  'drift.country': '{country}: {count}',
  'drift.arrived': '{country}, após {time}',
  'drift.coast': 'Uma costa remota',
  'drift.far':
    'A linha branca segue a primeira a terminar uma grande viagem: {country}, após {time}.',
  'drift.none': 'Em dez anos, nenhuma chega a uma costa distante.',
  'drift.nowhere': 'Terra, ou águas que nenhuma boia atravessou',
  'drift.place.florida': 'Miami, na Flórida',
  'drift.place.ducks': 'Os patos perdidos, no norte do Pacífico',
  'drift.place.paula': 'A garrafa de 1886, ao largo da Austrália',
  'drift.place.patch': 'A mancha de lixo do Pacífico',
  'drift.story.florida':
    'Uma menina da Flórida lançou uma garrafa entre Miami e as Bahamas. Dois anos depois, alguém a apanhou em uma praia da Normandia, na França.',
  'drift.story.ducks':
    'Em janeiro de 1992, um cargueiro perdeu aqui 28.800 brinquedos de banho: patos, tartarugas, castores e rãs. Os primeiros foram encontrados no Alasca em novembro.',
  'drift.story.paula':
    'Em 12 de junho de 1886, um veleiro alemão lançou aqui uma garrafa para estudar as correntes. Ela foi encontrada na areia da Austrália quase 132 anos depois. A maioria das nossas vai para a África.',
  'drift.story.patch':
    'Aqui as correntes giram em um grande círculo e seguram o que flutua: o lixo se acumula aqui. Depois de dez anos, a maioria das garrafas ainda está no mar.',
  'drift.note':
    'Os saltos vêm de {buoys} boias seguidas desde {first}. Nossas garrafas nunca afundam; uma de verdade pode se encher ou se quebrar.',
  'compass.label': 'O polo Norte que passeia',
  'compass.lead':
    'Uma bússola não aponta para o polo Norte. Ela segue o campo magnético da Terra, e este nunca fica parado. Toque no globo para colocar uma bússola ali.',
  'compass.show': 'Mostrar as bússolas e o caminho do polo',
  'compass.pole.north': 'polo Norte',
  'compass.pole.south': 'polo Sul',
  'compass.pole.now':
    '{year}: o polo magnético está a {away} do polo Norte, e avançou {speed} em um ano.',
  'compass.pole.first': '{year}: o polo magnético está a {away} do polo Norte.',
  'compass.speed': '{year}: {km} em um ano',
  'compass.plate': '{year}: {text}',
  'compass.true': 'bem ao norte',
  'compass.east': '{angle}° a leste do norte verdadeiro',
  'compass.west': '{angle}° a oeste do norte verdadeiro',
  'compass.unknown': 'bússola desconhecida antes de {first}',
  'compass.points': 'A bússola aponta {where}.',
  'compass.walk':
    'Caminhe {walk} seguindo a agulha: você chega a {miss} do seu destino.',
  'compass.pick.none': 'Todo o caminho do polo',
  'compass.place.greenwich': 'Greenwich, em Londres',
  'compass.place.fairbanks': 'Fairbanks, no Alasca',
  'compass.place.resolute': 'Resolute, no norte do Canadá',
  'compass.story.greenwich':
    'Em setembro de 2019, pela primeira vez em cerca de 360 anos, a bússola apontou aqui para o norte verdadeiro. Estava só de passagem: agora desliza para o leste.',
  'compass.story.fairbanks':
    'O número pintado em uma pista de pouso é o seu rumo na bússola, em dezenas de graus. Em 2009, a pista 1 deste aeroporto virou a pista 2. A pista não tinha se movido; a bússola, sim.',
  'compass.story.resolute':
    'O polo magnético passou ao lado desta ilha. Em 1900, uma bússola apontava aqui quase para o sul; hoje, ela volta a ter quase razão. Tão perto do polo, a força que gira a agulha é muito fraca.',
  'compass.chart': '{place}: o leste em cima, o oeste embaixo',
  'compass.cause':
    'Este campo nasce muito abaixo dos nossos pés, em ferro líquido que gira em turbilhões ao redor do coração da Terra. No sul, o polo magnético fica no mar, a {away} do polo Sul.',
  'compass.note':
    'O caminho vem de modelos, não de uma visita a cada ano. As bússolas são calculadas a partir de {first}; rochas magnéticas ou uma tempestade solar ainda podem desviar uma bússola de verdade.',
  'seaice.label': 'O gelo marinho desde 1979',
  'seaice.lead':
    'Ao redor dos polos, o próprio mar congela. Os satélites desenham o seu gelo todo mês desde {first}.',
  'seaice.show': 'Mostrar o gelo do mês',
  'seaice.pole': 'Polo',
  'seaice.pole.north': 'O Ártico',
  'seaice.pole.south': 'A Antártida',
  'seaice.month': 'Mês',
  'seaice.plate': '{month}: {extent}',
  'seaice.unknown': 'sem medição',
  'seaice.extent.metric.one': '{extent} milhão de km²',
  'seaice.extent.imperial.one': '{extent} milhão de milhas quadradas',
  'seaice.extent.metric': '{extent} milhões de km²',
  'seaice.extent.imperial': '{extent} milhões de milhas quadradas',
  'seaice.play.years': 'Todo mês de {month}, ano após ano',
  'seaice.play.months': 'Os doze meses de um ano',
  'seaice.chart': '{pole} em {month}, uma barra por ano',
  'seaice.change.less':
    'De {from} a {to}, o gelo deste mês cobre {share} a menos do que de {first} a {last}.',
  'seaice.change.more':
    'De {from} a {to}, o gelo deste mês cobre {share} a mais do que de {first} a {last}.',
  'seaice.change.same':
    'De {from} a {to}, o gelo deste mês cobre o mesmo que de {first} a {last}.',
  'seaice.story.north':
    'Um oceano, com terras ao redor. O gelo claro devolve mais da metade da luz do Sol; a água escura, só 6%. Menos gelo significa, portanto, mais calor guardado.',
  'seaice.story.south':
    'Um continente, com o oceano ao redor: quase todo o gelo derrete a cada verão e volta a cada inverno. Ele resistiu por muito tempo, até um recorde em 2014; os verões com menos gelo vieram todos desde 2017.',
  'seaice.note':
    'A linha laranja é a borda do gelo em {first}, no mesmo mês. Um quadrado de 25 km conta assim que o gelo cobre 15% da sua água; o número é a média dos dias do mês. O gelo marinho já flutua: quando derrete, o mar não sobe.',
  'warming.label': 'A Terra está esquentando',
  'warming.lead':
    'Cada cor diz quanto um ano foi mais quente ou mais frio que a média de {from} a {to}, naquele lugar. Mostre o mapa e toque no globo para ler qualquer lugar.',
  'warming.show': 'Mostrar o mapa do ano',
  'warming.pick.none': 'O globo inteiro',
  'warming.place.arctic': 'O Ártico, em Svalbard',
  'warming.place.cold-spot': 'A mancha fria do Atlântico',
  'warming.place.el-nino': 'O Pacífico do El Niño',
  'warming.plate': '{year}: {heat}',
  'warming.unknown': 'medições insuficientes',
  'warming.year.part': '{year}, até {month}',
  'warming.story.arctic':
    'Em nenhum lugar a Terra esquenta tão rápido quanto no Ártico. Uma das grandes razões: o gelo marinho, claro, devolvia a luz do Sol ao espaço; a água escura que o substitui guarda o calor.',
  'warming.story.cold-spot':
    'Um dos raros lugares que esfriaram. Os cientistas suspeitam das grandes correntes que trazem água quente para cá: elas estariam enfraquecendo. O ar também tem seu papel.',
  'warming.story.el-nino':
    'A cada poucos anos, os ventos alísios enfraquecem e a água quente volta para a América: é o El Niño. As barras vermelhas mais altas são os seus anos.',
  'warming.change.warmer':
    'De {from} a {to}, fez {heat} a mais do que de {first} a {last}.',
  'warming.change.colder':
    'De {from} a {to}, fez {heat} a menos do que de {first} a {last}.',
  'warming.change.unknown':
    'Ninguém media aqui em {from}: não dá para dizer quanto mudou desde então.',
  'warming.note':
    'Um valor cobre cerca de 200 km e, longe das estações meteorológicas, é completado pelas mais próximas, até 1.200 km. Onde não há nenhuma, o mapa deixa a Terra à mostra. No mar, é a temperatura da água.',
  'moonheat.label': 'O calor e o frio',
  'moonheat.lead':
    'Sem ar para suavizar nada, o solo perto do equador vai de {high} ao meio-dia a {low} antes do amanhecer. Mostre o mapa e toque na Lua para ler qualquer lugar.',
  'moonheat.show': 'Mostrar a temperatura do solo',
  'moonheat.pick': 'Ir a um lugar',
  'moonheat.pick.none': 'A Lua inteira',
  'moonheat.noon': 'Sob o Sol',
  'moonheat.plate': '{place}: {heat}',
  'moonheat.place.apollo-11': 'Apollo 11',
  'moonheat.place.pit': 'O poço da Tranquilidade',
  'moonheat.place.tycho': 'Tycho',
  'moonheat.place.chang-e-4': 'Chang’e 4, no lado oculto',
  'moonheat.place.hermite': 'Hermite, perto do polo norte',
  'moonheat.place.haworth': 'Haworth, perto do polo sul',
  'moonheat.place.touched': 'O lugar tocado',
  'moonheat.story.apollo-11':
    'As duas primeiras pessoas na Lua pousaram aqui cedo na manhã lunar, bem antes do calor do meio-dia.',
  'moonheat.story.pit':
    'Um buraco de cerca de 100 m de profundidade. No fundo, à sombra, faz sempre cerca de {pit}, segundo a NASA: um dia, um abrigo. É pequeno demais para este mapa, que mostra o solo ao redor.',
  'moonheat.story.tycho':
    'Uma cratera jovem, cheia de rochas. A rocha guarda o calor do dia melhor que a poeira: logo antes do amanhecer, este solo tem {more} a mais que a média da sua latitude.',
  'moonheat.story.chang-e-4':
    'O lado oculto não é um lado escuro: nunca o vemos da Terra, mas o Sol o aquece igual.',
  'moonheat.story.hermite':
    'Em 2009, no fundo desta cratera, a sonda LRO mediu {record}. Segundo a NASA, é a temperatura mais baixa medida até então em todo o Sistema Solar.',
  'moonheat.story.haworth':
    'O fundo desta cratera está provavelmente à sombra há mais de 3 bilhões de anos. O gelo que cai ali fica: é um dos melhores lugares para procurar água.',
  'moonheat.now': '{heat} agora: lá são {time}.',
  'moonheat.range':
    'Em um dia lunar: de {low} a {high}. A linha pontilhada está em {zero}.',
  'moonheat.axis.midnight': 'meia-noite',
  'moonheat.axis.noon': 'meio-dia',
  'moonheat.go.noon': 'Ir ao meio-dia de lá',
  'moonheat.go.dawn': 'Ir ao fim da noite de lá',
  'moonheat.note':
    'Um dia lunar dura 29 dos nossos dias e meio; nós o dividimos em 24 horas. São médias de medições de {from} a {to}, com margem de alguns graus, menos precisas ao nascer e ao pôr do Sol. Um buraco com menos de 15 km se confunde com o entorno, e os eclipses não são mostrados.',
  'newcraters.label': 'Crateras novas',
  'newcraters.lead':
    '{count} buracos encontrados ao comparar fotos tiradas da órbita: na primeira, o solo está intacto; na seguinte, uma pedra caiu. Pelos tremores que a sonda InSight sentiu, abrem-se a cada ano, em todo o planeta, de {least} a {most} buracos com mais de {width} de largura.',
  'newcraters.legend':
    'Quanto maior o ponto, mais largo o buraco. Em azul: viu-se gelo ali, com certeza ou talvez. Círculo vazio: uma cratera que dá para ver de perto.',
  'newcraters.pick': 'Escolher uma cratera',
  'newcraters.none': 'Nenhuma',
  'newcraters.group.close': 'Para ver de perto',
  'newcraters.group.largest': 'As mais largas',
  'newcraters.group.dated': 'As mais bem datadas',
  'newcraters.group.ice': 'Com gelo',
  'newcraters.name': '{width}, perto de {near}',
  'newcraters.name.december-2021': 'Cratera de 24 de dezembro de 2021',
  'newcraters.name.march-2012': 'Cratera de março de 2012',
  'newcraters.width': 'Ela tem cerca de {width} de largura.',
  'newcraters.cluster':
    'A pedra se quebrou no ar e abriu vários buracos. Inteira, teria aberto um só, com {width} de largura.',
  'newcraters.between': 'Foto sem a cratera: {from}. Foto com ela: {to}.',
  'newcraters.undated':
    'Suas datas não são confiáveis: aqui o catálogo cita fotos de outro lugar.',
  'newcraters.ice.yes': 'Viu-se gelo ali.',
  'newcraters.ice.maybe': 'Talvez se veja gelo ali.',
  'newcraters.small':
    'Ela é pequena demais para o mapa do globo: só se vê a região.',
  'newcraters.story.december-2021':
    'Uma pedra de {small} a {big} caiu aqui em 24 de dezembro de 2021. A sonda InSight, ao longe, sentiu o solo tremer. O buraco tem {width} de largura e {depth} de profundidade. Destroços voaram até {far}. De bem perto, os pontos claros em volta são blocos de gelo.',
  'newcraters.story.march-2012':
    'A câmera que vigia o tempo em Marte viu surgir uma mancha escura de cerca de {stain}, entre 27 e 28 de março de 2012. No meio, fotos mais próximas mostraram este buraco, com {width} na parte mais larga, e um enxame de pequenos.',
  'newcraters.margin':
    'O catálogo dá o centro da foto, a até dois quilômetros do buraco. O lugar das {count} crateras para ver de perto foi lido na imagem delas.',
  'flashes.label': 'Clarões de impacto',
  'flashes.lead':
    'Quando uma pedra do espaço atinge a noite da Lua, o clarão é visto da Terra. A NASA filmou {nasa} de 2005 a 2020, e o observatório de Atenas outros {athens} de 2019 a 2023. Fora das chuvas de meteoros, caem cerca de {rate} pedras por hora em toda a Lua.',
  'flashes.legend':
    'Ponto: um clarão; quanto mais durou, maior o ponto. Azul: caiu durante uma chuva de meteoros com nome. Círculo: uma cratera nova, fotografada. Brilho branco: o clarão deste momento, mantido aceso por dois minutos.',
  'flashes.pick': 'Escolher um clarão ou uma cratera',
  'flashes.none': 'Nenhum',
  'flashes.jump': 'Ir ao momento do clarão',
  'flashes.group.craters': 'Crateras novas, em foto',
  'flashes.group.longest': 'Os clarões mais longos',
  'flashes.group.others': 'Sem chuva com nome',
  'flashes.crater.march-2013': 'Cratera de 17 de março de 2013',
  'flashes.crater.september-2013': 'Cratera de 11 de setembro de 2013',
  'flashes.lasted': 'O clarão durou {seconds} s, perto da cratera {near}.',
  'flashes.during': 'Foi durante uma chuva de meteoros: {shower}.',
  'flashes.during.unsure':
    'Talvez venha de uma chuva de meteoros, {shower}: a NASA não tem certeza.',
  'flashes.stone':
    'A pedra pesava entre {least} e {most} e abriu um buraco de {small} a {large} de largura. A margem é grande porque não se sabe bem que parte da energia vira luz.',
  'flashes.by.nasa': 'Filmado pela NASA.',
  'flashes.by.athens': 'Filmado pelo observatório de Atenas.',
  'flashes.by.spain': 'Filmado da Espanha.',
  'flashes.story.march-2013':
    'Em 17 de março de 2013, uma pedra de cerca de {mass} atingiu este ponto. O clarão durou {seconds} s: o mais brilhante que a NASA havia registrado até então. Uma sonda em órbita, LRO, encontrou depois a cratera, com {width} de largura. A mancha escura e os raios claros são solo lançado pelo choque.',
  'flashes.story.september-2013':
    'Em 11 de setembro de 2013, telescópios viram aqui, da Espanha, um clarão de {seconds} s. A pedra talvez pesasse {mass}. A sonda LRO encontrou a cratera, com {width} de largura, com seus raios escuros.',
  'flashes.story.mcgetchin':
    'Esta cratera nasceu entre abril e maio de 2024. As listas do Galaxy não têm nenhum clarão para ela: a sonda LRO a encontrou comparando fotos. Tem {width} de largura e {depth} de profundidade.',
  'flashes.margin':
    'Atenas situa seus clarões com margem de {athens}. A lista da NASA havia posto o de 17 de março de 2013 a {missed} da cratera encontrada depois.',
  'flashes.shower.GEM': 'as Geminídeas',
  'flashes.shower.TAU': 'as Taurídeas',
  'flashes.shower.ORI': 'as Orionídeas',
  'flashes.shower.LYR': 'as Lirídeas',
  'flashes.shower.LEO': 'as Leonídeas',
  'flashes.shower.SDA': 'as Delta Aquarídeas do Sul',
  'flashes.shower.QUA': 'as Quadrantídeas',
  'flashes.shower.VIR': 'as Virginídeas',
  'flashes.shower.ETA': 'as Eta Aquarídeas',
  'flashes.shower.ELY': 'as Eta Lirídeas',
  'flashes.shower.PER': 'as Perseidas',
  'flashes.shower.JBO': 'as Bootídeas de junho',
  'flashes.shower.AUR': 'as Aurigídeas',
  'volcanoes.label': 'Vulcões ativos',
  'volcanoes.lead':
    'Galileo, Juno e os grandes telescópios da Terra encontraram aqui {count} fontes de calor vulcânico. Juntas, elas liberam {total} gigawatts: {times} vezes toda a eletricidade que o mundo demandou em {year}.',
  'volcanoes.legend':
    'Quanto maior o ponto, mais potente a fonte: um degrau a mais cada vez que a potência é multiplicada por dez. São marcas: o Galaxy não desenha a lava.',
  'volcanoes.pick': 'Escolher um vulcão',
  'volcanoes.strongest': 'Os mais potentes',
  'volcanoes.named': 'Outros com nome',
  'volcanoes.unnamed': 'Sem nome',
  'volcanoes.unnamed.at': 'Sem nome, {lat}, {lon}',
  'volcanoes.centre': '{name}, centro eruptivo',
  'volcanoes.power': 'Potência: {power} GW.',
  'volcanoes.loki':
    'Ela sobe e desce entre cerca de {from} e {to}; esta é a sua média.',
  'volcanoes.world':
    'É {times} vezes toda a eletricidade que o mundo demandou em {year}.',
  'volcanoes.weakest': 'Tanto quanto as {count} fontes mais fracas juntas.',
  'volcanoes.heat':
    'Temperatura média: {temperature}, na superfície de um disco de {width} de largura. Essa média conta tanto a crosta resfriada quanto a lava. À noite, o solo de Io cai para cerca de {night}.',
  'volcanoes.cold': 'Sua temperatura não foi publicada.',
  'volcanoes.seen.juno':
    'Descoberta pela sonda Juno; a potência é a mais alta que ela registrou.',
  'volcanoes.seen.telescope':
    'Descoberta pelos grandes telescópios Keck e Gemini, da Terra.',
  'volcanoes.margin':
    'Essas medições têm anos de diferença, até 2023: um vulcão pode ter enfraquecido ou despertado desde então.',
  'quakes.label': 'Tremores',
  'quakes.show': 'Mostrá-los no globo',
  'quakes.pick': 'Escolher um tremor',
  'quakes.none': 'Nenhum',
  'quakes.jump': 'Ir para esse dia',
  'quakes.reading': 'Lendo o registro…',
  'quakes.failed':
    'Não foi possível ler o registro. Feche e abra este bloco de novo para tentar outra vez.',
  'quakes.hours': '{hours} h {minutes} min',
  'quakes.minutes': '{minutes} minutos',
  'quakes.lasted': 'Os instrumentos o sentiram durante {time}.',
  'quakes.missed':
    'O módulo o havia situado a {distance} dali: é o círculo vazio.',
  'quakes.doubtful': 'A fonte hesita com outro lugar, longe deste.',
  'quakes.name.nest': 'Foco {id}, a {depth} de profundidade',
  'quakes.name.sized': '{day}, magnitude {magnitude}',
  'quakes.nest':
    'Fica a {depth} abaixo do solo, com margem de {error}. {count} tremores foram anotados neste mesmo lugar.',
  'quakes.nest.assumed':
    'Sua profundidade não pôde ser medida: a fonte a supõe de {depth}, com margem de {error}. {count} tremores foram anotados neste mesmo lugar.',
  'quakes.nest.place': 'Seu lugar é conhecido com margem de {error}.',
  'quakes.story.shallow': 'A Lua tremeu aqui em {day}.',
  'quakes.story.crash':
    'Este aparelho foi derrubado de propósito na Lua em {day}, para fazê-la tremer.',
  'quakes.story.quake': 'Marte tremeu aqui em {day}.',
  'quakes.story.impact':
    'Uma pedra caiu do céu aqui em {day}, e uma sonda fotografou a cratera.',
  'quakes.size.moon':
    'Magnitude {magnitude} na fonte, cerca de um a mais na escala Richter.',
  'quakes.size.mars': 'Magnitude {magnitude}.',
  'quakes.family.quake': 'Tremores',
  'quakes.family.impact': 'Pedras caídas, cratera fotografada',
  'quakes.family.shallow': 'Pouco profundos',
  'quakes.family.crash': 'Aparelhos derrubados de propósito',
  'quakes.family.nest': 'Em profundidade, os mais ativos primeiro',
  'quakes.moon.lead':
    'De {from} a {to}, os instrumentos colocados pelas tripulações da Apollo anotaram {all} tremores. {deep} vinham das profundezas, {impacts} de pedras caídas do céu e {shallow} de tremores pouco profundos. Os outros {others} são de natureza incerta ou diferente.',
  'quakes.moon.place':
    'Estes têm um lugar conhecido: {shallow} tremores pouco profundos, {nests} focos profundos que tremem repetidas vezes, e {crashes} aparelhos derrubados de propósito.',
  'quakes.moon.legend':
    'Laranja: tremores pouco profundos, desenhados no solo. Violeta: em profundidade, desenhado na sua profundidade real, no fim de um traço que parte do solo. Cruz branca: aparelho derrubado de propósito. Triângulo verde: os instrumentos. Só a face voltada para você é desenhada.',
  'quakes.moon.margin':
    'Esses lugares são aproximados. A fonte avisa que os tremores pouco profundos não são conhecidos com precisão de um grau, ou seja, {degree} no solo. A profundidade deles também não pôde ser medida: ela a supõe de {depth}.',
  'quakes.mars.lead':
    'De {from} a {to}, o módulo InSight anotou {all} tremores: {quakes} sismos e {crackles} estalos muito breves. Com um só instrumento, raramente se sabe de onde vêm: {placed} têm um lugar.',
  'quakes.mars.place':
    '{near} dos {of} sismos que têm um lugar vêm da mesma região, a menos de {distance} de {region}, uma terra de falhas.',
  'quakes.mars.legend':
    'Laranja: os sismos. Azul: as pedras caídas cuja cratera foi fotografada; o círculo vazio é onde o módulo as havia situado. Triângulo verde: o módulo. Só a face voltada para você é desenhada.',
  'quakes.mars.margin':
    'O lugar dos sismos é aproximado. Duas vezes, uma sonda fotografou a cratera de uma queda distante: o módulo a havia situado a {least} e a {most} dali.',
  'stones.title': 'De onde vinham estas pedras',
  'stones.close': 'Fechar os caminhos das pedras',
  'stones.pick': 'Escolher uma pedra',
  'stones.all': 'Todas juntas',
  'stones.lead':
    'Câmeras, radares e, uma vez, um telescópio mediram a queda destas pedras, bem o bastante para calcular o caminho que elas seguiam ao redor do Sol.',
  'stones.open': 'Ver seus caminhos',
  'stones.about.all':
    'Os caminhos de {count} pedras antes de atingir a Terra. {reach} delas iam até o cinturão de asteroides, entre Marte e Júpiter; as outras ficavam mais perto do Sol.',
  'stones.about.one':
    '{name}, {country}, {date}. Seu caminho ia de {near} a {far} UA do Sol (1 UA: a distância da Terra ao Sol). Uma volta durava {years} anos.',
  'stones.margin':
    'O ponto mais distante é conhecido com margem de {margin} UA: é o traço grosso.',
  'stones.inner': 'Ela não chegava ao cinturão de asteroides.',
  'stones.day': 'Ir ao dia da queda',
  'stones.note':
    'A linha é o caminho calculado como era antes de a Terra atrair a pedra; pontilhada, a parte abaixo do plano da órbita da Terra. A pedra em si não é desenhada. Uma lista de 2025 conta {known} quedas medidas assim; estas foram todas calculadas pelo mesmo método.',
  'stones.more': 'Como sabemos',
  'stones.belt': 'cinturão de asteroides',
  'stones.belt.source': 'cinturão de asteroides: JPL',
  'stones.far': 'mais longe: {au} UA',
  'stones.meet': 'a Terra, {date}',
  'journal.back.dismiss': 'Esquecer o retorno',
  'ancient.label': 'A Terra de antigamente',
  'ancient.reading': 'Carregando os mapas…',
  'ancient.failed':
    'Os mapas não chegaram. Feche e reabra esta parte para tentar de novo.',
  'ancient.lead':
    'Os continentes se movem, alguns centímetros por ano. Ao longo de milhões de anos, eles se encontram, se unem e se separam. Mova o controle para voltar no tempo.',
  'ancient.show': 'Mostrar esta época no globo',
  'ancient.slider': 'Quanto tempo atrás',
  'ancient.today': 'hoje',
  'ancient.age': 'há {age} milhões de anos',
  'ancient.state':
    '{age}: {period}. {land}% do globo está fora da água ({now}% hoje).',
  'ancient.state.now': '{age}: {period}. {land}% do globo está fora da água.',
  'ancient.between': 'entre {a} e {b}',
  'ancient.play': 'Deixar o tempo correr até hoje',
  'ancient.pause': 'Pausar',
  'ancient.city.pick': 'Acompanhar uma cidade de hoje',
  'ancient.city.none': 'Nenhuma cidade',
  'ancient.city': '{city}, {age}: {then}, {ground}. Hoje: {today}.',
  'ancient.city.now': '{city} hoje: {today}.',
  'ancient.city.unborn':
    '{city}: este solo ainda não existia. Ele se formou há cerca de {born} milhões de anos.',
  'ancient.city.unknown': '{city}: não se sabe onde este solo estava.',
  'ancient.north': '{deg}° norte',
  'ancient.south': '{deg}° sul',
  'ancient.equator': 'no equador',
  'ancient.ground.land': 'em terra firme',
  'ancient.ground.mountain': 'nas montanhas',
  'ancient.ground.sea': 'sob o mar',
  'ancient.ground.deep': 'sob um oceano profundo',
  'ancient.moments': 'Momentos para ver',
  'ancient.moment': '{age}: {what}',
  'ancient.moment.540':
    'quase todos os grandes grupos de animais aparecem, em cerca de 40 milhões de anos.',
  'ancient.moment.375':
    'as primeiras florestas, e os primeiros animais de quatro patas.',
  'ancient.moment.305':
    'os continentes se juntam. Imensas florestas pantanosas vão virar carvão.',
  'ancient.moment.255':
    'a Pangeia, uma única terra que vai de polo a polo. Pouco depois vem a maior extinção de todas.',
  'ancient.moment.200': 'a Pangeia começa a se rasgar.',
  'ancient.moment.150':
    'o Atlântico se abre. É a época do braquiossauro e do arqueoptérix, uma das primeiras aves conhecidas.',
  'ancient.moment.90':
    'o mar está alto. Ele corta a América do Norte em duas, e a Europa é um punhado de ilhas.',
  'ancient.moment.65':
    'um asteroide acaba de atingir o México. Os dinossauros desapareceram, exceto as aves.',
  'ancient.moment.45':
    'a Índia, vinda do sul, bate na Ásia. O Himalaia começa a se erguer.',
  'ancient.note':
    'Estes mapas são reconstituições, não fotos. As rochas dizem onde havia mar, deserto ou montanha; o magnetismo fixado nelas diz a que distância do equador elas se formaram. Quanto mais longe no passado, menos certeza: nas épocas mais antigas, os geólogos conhecem melhor a latitude de uma terra do que a longitude. As cores mostram a altura, não as plantas. As cidades são as de hoje, para se orientar.',
  'ancient.land.africa': 'África',
  'ancient.land.south-america': 'América do Sul',
  'ancient.land.north-america': 'América do Norte',
  'ancient.land.antarctica': 'Antártida',
  'ancient.land.australia': 'Austrália',
  'ancient.land.india': 'Índia',
  'ancient.land.europe': 'Europa',
  'ancient.land.siberia': 'Sibéria',
  'ancient.land.china': 'China',
  'ancient.land.arabia': 'Arábia',
  'ancient.land.greenland': 'Groenlândia',
  'ancient.period.cambrian': 'Cambriano',
  'ancient.period.ordovician': 'Ordoviciano',
  'ancient.period.silurian': 'Siluriano',
  'ancient.period.devonian': 'Devoniano',
  'ancient.period.carboniferous': 'Carbonífero',
  'ancient.period.permian': 'Permiano',
  'ancient.period.triassic': 'Triássico',
  'ancient.period.jurassic': 'Jurássico',
  'ancient.period.cretaceous': 'Cretáceo',
  'ancient.period.paleogene': 'Paleógeno',
  'ancient.period.neogene': 'Neógeno',
  'ancient.period.quaternary': 'Quaternário',
  'plates.label': 'As placas de hoje',
  'plates.show': 'Desenhar suas bordas no globo',
  'plates.kind.apart': 'As placas se afastam',
  'plates.kind.slide': 'Elas deslizam uma contra a outra',
  'plates.kind.close':
    'Elas se aproximam: uma mergulha sob a outra, ou se dobram',
  'plates.pick': 'Ir ver uma borda',
  'plates.none': 'Escolha um lugar',
  'plates.place.iceland': 'Islândia',
  'plates.place.east-africa': 'Vale do Rift, Etiópia',
  'plates.place.east-pacific': 'Fundo do Pacífico, perto da Ilha de Páscoa',
  'plates.place.california': 'Falha de San Andreas, Califórnia',
  'plates.place.istanbul': 'Istambul',
  'plates.place.new-zealand': 'Falha Alpina, Nova Zelândia',
  'plates.place.himalaya': 'Himalaia',
  'plates.place.japan': 'Fossa do Japão',
  'plates.place.chile': 'Costa do Chile',
  'plates.place.tonga': 'Fossa de Tonga',
  'plates.story.iceland':
    'A Islândia fica sobre duas placas, a da América do Norte e a da Eurásia.',
  'plates.story.east-africa':
    'O leste da África está se soltando do resto do continente. Talvez um novo oceano se abra aqui um dia.',
  'plates.story.east-pacific':
    'O fundo do Pacífico é fabricado aqui, com a lava que preenche o vão, e é um dos lugares mais rápidos da Terra.',
  'plates.story.california':
    'Los Angeles está na placa do Pacífico, San Francisco na da América do Norte.',
  'plates.story.istanbul':
    'A grande falha do norte da Turquia passa logo ao sul da cidade, sob o mar.',
  'plates.story.new-zealand':
    'Esta falha acompanha os Alpes do Sul e corta a Ilha Sul em duas.',
  'plates.story.himalaya':
    'A Índia continua empurrando a Ásia, e o Himalaia continua subindo.',
  'plates.story.japan':
    'O fundo do Pacífico mergulha sob o Japão. O grande terremoto de março de 2011 ocorreu ao longo desta borda.',
  'plates.story.chile':
    'O fundo do oceano mergulha sob a América do Sul. O terremoto mais forte já medido, de magnitude 9,5, ocorreu ao longo desta borda em 1960.',
  'plates.story.tonga':
    'Em nenhum outro lugar o fundo do oceano mergulha mais rápido do que aqui.',
  'plates.speed.apart': 'As duas placas se afastam {speed} por ano.',
  'plates.speed.slide':
    'Os dois lados deslizam um contra o outro {speed} por ano.',
  'plates.speed.close': 'As duas placas se aproximam {speed} por ano.',
  'plates.note':
    'As bordas e as velocidades vêm de um modelo de 2003 que reúne as medições. Em terra, uma borda costuma ser uma faixa larga de falhas, e não uma linha nítida.',
};
