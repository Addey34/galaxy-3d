/**
 * DICTIONNAIRE PORTUGAIS DU BRÉSIL. Chargé à la demande (cf. `./locales`).
 *
 * Le type force la parité avec l'anglais : toute clé de `MessageKey` est obligatoire, et une
 * clé inconnue est refusée. Pour ajouter une entrée, commencer par `./dict-en`.
 *
 * TRADUIT PAR CLAUDE au lot 20 (2026-09-27), depuis l'anglais ET le français, et RELU PAR AUCUN
 * LOCUTEUR NATIF : c'est écrit dans le handoff du lot. Ce qu'une machine peut vérifier l'est :
 * nombres, unités, noms propres, gabarits `{…}` et parité des clés
 * (`src/i18n/translationFidelity.test.ts`).
 *
 * C'est du portugais du BRÉSIL, pas du portugais européen, et cela se voit ici : « bilhões »
 * pour 10⁹ (le Portugal écrit « mil milhões »), la deuxième personne rendue par « você » et donc
 * l'impératif à la troisième personne (« Clique », « Abra »). Ce choix est déclaré dans
 * `LOCALES` : annoncer `pt` promettrait plus que ce qui est livré.
 */
import type { MessageKey } from './dict-en';

export const ptBR: Record<MessageKey, string> = {
  // ── Écran de chargement ──
  'title.body': '{name} em 3D: posição e órbita ao vivo',
  'title.articleOrbit': '{name} em 3D: órbita e dados principais',
  'title.instrument': '{name} em 3D: posição e trajetória reais',
  'title.eclipse.solar.total': 'Eclipse solar total de {date} em 3D',
  'title.eclipse.solar.annular': 'Eclipse solar anular de {date} em 3D',
  'title.eclipse.solar.partial': 'Eclipse solar parcial de {date} em 3D',
  'title.eclipse.lunar.total': 'Eclipse lunar total de {date} em 3D',
  'title.eclipse.lunar.partial': 'Eclipse lunar parcial de {date} em 3D',
  'title.eclipse.lunar.penumbral': 'Eclipse lunar penumbral de {date} em 3D',
  'title.overview': 'Galaxy: Sistema Solar 3D interativo em tempo real',
  'loader.init': 'Inicializando…',
  'loader.core': 'Carregando os componentes…',
  'loader.scene': 'Construindo a cena…',
  'loader.lighting': 'Preparando a iluminação…',
  'loader.bodies': 'Criando os corpos celestes…',
  'loader.finalize': 'Finalizando…',
  'loader.starting': 'Iniciando…',
  'loader.loadingBody': 'Carregando {body}…',
  'loader.creatingBody': 'Criando {body}...',
  'loader.ephemerides': 'Dados de efemérides carregados',
  'loader.ready': 'Pronto para o lançamento',
  'loader.stage.core': 'Motor',
  'loader.stage.data': 'Dados',
  'loader.stage.scene': 'Cena',
  'loader.stage.bodies': 'Corpos',
  'loader.stage.orbit': 'Órbitas',
  'loader.stage.ready': 'Pronto',
  'loader.texturesDone': 'Texturas carregadas',
  // ── Accessibilité : ce que SEUL un lecteur d'écran entend (lot 19) ──
  // Voir le bloc anglais pour la raison de chaque clé.
  'a11y.pageHeading':
    'Galaxy: Sistema Solar 3D interativo em tempo real. Explore os planetas, as luas e os planetas anões',
  'a11y.scene': 'Sistema Solar, vista 3D interativa',
  'a11y.navigation': 'Navegação entre os corpos',
  'a11y.loading': 'Carregando o Sistema Solar, aguarde um momento.',
  'a11y.loadingProgress': 'Progresso do carregamento',
  'a11y.ready': 'Sistema Solar carregado e pronto.',
  'a11y.loadFailed': 'Não foi possível carregar o Sistema Solar.',
  'a11y.bodySelected': '{name} selecionado. Ficha de informações aberta.',
  'a11y.dateChanged': 'Data ajustada para {date}.',
  'a11y.searchResults': '{count} resultados correspondem.',
  'a11y.searchResultsOne': 'Um resultado corresponde.',
  'a11y.searchResultsNone': 'Nenhum resultado corresponde.',
  'a11y.placeDive': 'Mergulhando em {place}, {body}.',
  'a11y.paletteResults': 'Resultados da busca',
  'a11y.tourPlayer': 'Visita guiada em andamento',
  'error.title': 'Erro do aplicativo',
  'error.retry': 'Tentar de novo',
  'error.contextLost': 'Reconectando a vista 3D…',
  'error.contextLostTimeout':
    'A vista 3D não conseguiu se reconectar. Recarregue a página.',

  // ── Éphémérides manquantes (lot 15) ──
  'ephemeris.notice.title': 'Precisão reduzida',
  'ephemeris.notice.partial':
    'Efemérides precisas recebidas: {loaded} de {declared}. Os outros corpos são posicionados por uma fonte menos precisa, indicada na ficha de cada corpo.',
  'ephemeris.notice.none':
    'Nenhuma efeméride precisa pôde ser carregada. Todos os corpos são posicionados por uma fonte menos precisa, indicada na sua ficha.',
  'ephemeris.notice.spacecraft': 'Sondas sem nenhuma posição: {count}.',
  'ephemeris.notice.retry': 'Carregar os arquivos que faltam',
  'ephemeris.notice.retrying': 'Carregando os arquivos que faltam…',
  'ephemeris.notice.recovered': 'Todas as efemérides estão carregadas.',
  'ephemeris.notice.dismiss': 'Fechar esta mensagem',
  'ephemeris.notice.aria': 'Carregamento das efemérides',

  // ── Navigation ──
  'nav.overview': 'Visão geral',
  'nav.bodies': 'Corpos',
  'nav.search': 'Buscar corpos, lugares, missões, instrumentos e sobrevoos',
  'dock.tools.aria': 'Ferramentas',
  'speed.aria': 'Velocidade da simulação',
  'speed.tick.year': 'ano',
  'speed.tick.day': 'd',
  'speed.limited': 'limitado pela sua conexão',
  'ephemeris.notice.waitingTitle': 'A data espera pelos seus dados',
  'ephemeris.notice.waiting':
    'Sua conexão é mais lenta do que a velocidade de reprodução solicitada. Nada de falso é mostrado: a data avança conforme os bytes chegam.',
  'offline.hint':
    'Baixe os arquivos de efemérides para que o aplicativo posicione os corpos em qualquer data sem rede. Uma lua pequena ou uma sonda ausente da cena no início é incluída assim que você a abrir. Nada é baixado até você pedir.',
  'offline.reading': 'Verificando o que este dispositivo já tem…',
  'offline.unavailable':
    'Este navegador não guarda armazenamento para o aplicativo, então o uso offline não pode ser preparado aqui.',
  'offline.noManifest':
    'O índice das efemérides não chegou, então ainda não há nada a preparar.',
  'offline.partial':
    'Este dispositivo tem {files} de {total} arquivos. Preparar o restante baixa cerca de {size} MB.',
  'offline.ready':
    'Os {files} arquivos estão neste dispositivo ({size} MB). As datas funcionam sem rede.',
  'offline.prepare': 'Preparar o uso offline',
  'offline.cancel': 'Parar o download',
  'offline.progress': 'Baixando: {done} de {total} arquivos.',
  'offline.started': 'Preparação offline iniciada.',
  'offline.forget': 'Liberar {size} MB',
  'nav.searchPlaceholder': 'Um corpo, uma cratera, uma missão…',
  'nav.noMatch': 'Nenhum resultado',
  'nav.paletteAria':
    'Buscar e selecionar um corpo, um lugar, uma missão, um instrumento ou um sobrevoo',
  'nav.group.star': 'Estrela',
  'nav.group.planet': 'Planetas',
  'nav.group.moon': 'Luas',
  'nav.group.moonOther': 'Luas de outros mundos',
  'nav.showMore': 'Mostrar mais {count}',
  'nav.group.dwarf': 'Planetas anões',
  'nav.group.other': 'Corpos menores',
  'nav.group.spacecraft': 'Sondas',
  'nav.group.interstellar': 'Objetos interestelares',
  'nav.kind.moon': 'lua',
  'nav.kind.dwarf': 'anão',
  'nav.unavailable': 'Sem posição nesta data',
  'nav.kind.spacecraft': 'sonda',
  'nav.kind.interstellar': 'interestelar',
  'surface.close': 'Fechar',
  'bi.trigger.aria': 'Informações do corpo',
  'settings.trigger.aria': 'Ajustes de exibição',
  'time.expand': 'Ajustes de tempo',
  'events.title': 'Eventos astronômicos',
  'events.open': 'Eventos astronômicos',
  'lab.open': 'Laboratório científico',
  'events.close': 'Fechar os eventos astronômicos',
  'events.empty': 'Nenhum evento próximo',
  'events.newMoon': 'Lua nova',
  'events.firstQuarter': 'Quarto crescente',
  'events.fullMoon': 'Lua cheia',
  'events.thirdQuarter': 'Quarto minguante',
  'events.solarEclipse': 'Eclipse solar',
  'events.lunarEclipse': 'Eclipse lunar',
  'events.marchEquinox': 'Equinócio de março',
  'events.juneSolstice': 'Solstício de junho',
  'events.septemberEquinox': 'Equinócio de setembro',
  'events.decemberSolstice': 'Solstício de dezembro',
  'events.perihelion': 'Periélio (Terra mais perto do Sol)',
  'events.aphelion': 'Afélio (Terra mais longe do Sol)',
  'events.opposition': 'Oposição (mais perto, visível toda a noite)',
  'events.conjunction': 'Conjunção inferior (passa entre a Terra e o Sol)',
  'events.kind.penumbral': 'penumbral',
  'events.kind.partial': 'parcial',
  'events.kind.annular': 'anular',
  'events.kind.total': 'total',
  'events.tip.peak': 'Máximo visível perto de {lat}, {lon}',
  'events.tip.obscuration': '{percent} obscurecido no máximo',
  'events.tip.goto': 'Clique para viajar até esta data',
  'events.source': 'Datas calculadas com o Astronomy Engine, em UTC.',

  // ── Bascule de mode ──
  'mode.group': 'Modo de exibição',
  'mode.educ': 'Educ.',
  'mode.explo': 'Explo.',
  'mode.educ.title': 'Vista educativa, órbitas circulares',
  'mode.explo.title': 'Modo exploração, escala real',
  'zoom.optical': 'Zoom óptico (FOV)',

  // ── Qualité graphique (perf adaptative) ──
  'quality.heading': 'Qualidade gráfica',
  'quality.auto': 'Auto',
  'quality.auto.hint': 'Adaptada a este dispositivo',
  'quality.low': 'Baixa',
  'quality.low.hint': 'A mais fluida em GPUs modestas',
  'quality.medium': 'Média',
  'quality.medium.hint': 'Equilibrada',
  'quality.high': 'Alta',
  'quality.high.hint': 'Melhor aparência',
  'quality.reloadNote': 'Algumas opções se aplicam ao recarregar.',

  // ── Lecture / temps ──
  'playback.playpause': 'Reproduzir / Pausar',
  'playback.play': 'Retomar a simulação',
  'playback.pause': 'Pausar a simulação',
  'time.historicGroup': 'Data no calendário juliano',
  'time.histDay': 'Dia',
  'time.histMonth': 'Mês',
  'time.histYear': 'Ano',
  'time.histEra': 'Era',
  'time.eraAD': 'd.C.',
  'time.eraBC': 'a.C.',
  'time.julianCalendar': 'calendário juliano',
  'time.today': 'Voltar para agora',
  'time.group': 'Controles de tempo',
  'time.wheelTime': 'Roda: ±1 h  ·  Clique: escolher a hora',
  'time.wheelDate': 'Roda: ±1 dia  ·  Clique: escolher a data',

  // ── Aide & crédits ──
  'help.btn.title': 'Ajuda, dicas e créditos',
  'help.btn.aria': 'Ajuda, dicas e créditos',
  'feedback.btn.title': 'Sugestões e relatos de problemas',
  'feedback.btn.aria': 'Sugestões e relatos de problemas',
  'kofi.btn.title': 'Me pague um café',
  'kofi.btn.aria': 'Apoiar este projeto no Ko-fi',
  'share.btn.title': 'Compartilhar esta vista',
  'share.btn.aria': 'Compartilhar esta vista',
  'share.copied': 'Link copiado',
  'share.failed': 'Não foi possível copiar',
  'capture.btn.title': 'Capturar esta vista',
  'capture.btn.aria': 'Capturar esta vista',
  'capture.success': 'Imagem baixada',
  'capture.failed': 'Não foi possível capturar',
  'feature.loadFailed':
    'Não foi possível carregar este recurso. Verifique sua conexão e tente novamente.',
  'feature.loadFailedAgain':
    'Este recurso ainda não pôde ser carregado. Recarregue a página e tente novamente.',
  'feature.reload': 'Recarregar',
  'webxr.btn.enter.title': 'Entrar em RV',
  'webxr.btn.enter.aria': 'Entrar em realidade virtual',
  'webxr.btn.exit.title': 'Sair da RV',
  'webxr.btn.exit.aria': 'Sair da realidade virtual',
  'help.dialog.aria': 'Ajuda e créditos',
  'help.title': 'Ajuda, dicas e créditos',
  'help.tip.drag.key': 'Arrastar',
  'help.tip.drag.text': 'girar a vista',
  'help.tip.zoom.key': 'Roda · pinça',
  'help.tip.zoom.text': 'aproximar / afastar',
  'help.tip.click.key': 'Clique em um corpo',
  'help.tip.click.text': 'ou no seu rótulo para viajar até ele',
  'help.tip.mode.key': 'Educ · Explo',
  'help.tip.mode.text': 'vista comprimida ou viagem em escala real',
  'help.tip.time.key': 'Relógio · data',
  'help.tip.time.text': 'roda para viajar no tempo, toque para escolher',
  'credits.textures': 'Texturas',
  'credits.textures.list':
    'USGS Astrogeology / NASA-JPL (domínio público) · Solar System Scope (CC BY 4.0) · Júpiter, Saturno, Urano, Netuno: Hubble OPAL, NASA, ESA, A.A. Simon, M.H. Wong (CC BY 4.0) · NOAA ETOPO 2022 · Sentinel-2 cloudless, EOX IT Services GmbH (CC BY-NC-SA 4.0; a edição de 2016 em CC BY 4.0) · IGN BD ORTHO® (Etalab 2.0) · Halley, Itokawa, Gaspra, Ida, Deimos, Šteins: Philip Stooke / NASA PDS · Ryugu: ISAS/JAXA Hayabusa2 ONC (modificada) · Lutetia, 67P: ESA/Rosetta OSIRIS, ESA, H. Sierks (CC BY-NC 3.0 IGO, modificadas).',
  'credits.worlds': 'Lua, Marte e Io: tremores, impactos, poeira, vulcões',
  'credits.ancient': 'A Terra de antigamente, e suas placas',
  'credits.fictional': 'Superfícies ilustrativas',
  'credits.fictional.list':
    'Sem mapa do seu solo, um corpo aparece em um tom uniforme; um relevo imaginado só aparece se você pedir. Outros têm uma imagem ilustrativa, não um mapa científico: a ficha do corpo informa isso, e Fontes os lista.',
  'weather.attribution.prefix': 'Dados meteorológicos:',
  'weather.citations.summary': 'Citações dos dados',
  'weather.citations.clouds': 'Nuvens (imagens em cores reais)',
  'weather.citations.precip': 'Chuva',
  'weather.citations.thermal': 'Temperatura do ar',
  'weather.citations.sea': 'Temperatura do mar',
  'weather.citations.precipNote':
    'As imagens de 30 minutos começam na passagem preliminar (Early) e são substituídas pela final (Final) quando existe. As imagens diárias são um produto sob medida, sem DOI próprio.',
  'weather.citations.policy': 'Política de uso de dados da NASA',
  'weather.attribution.modified': 'reamostrados em texturas de mapa',
  'credits.models': 'Modelos de forma 3D',
  'credits.models.list':
    'NASA PDS: NEAR (Eros), Hayabusa (Itokawa), Galileo (Ida, Gaspra) · ISAS/JAXA: Hayabusa2 (Ryugu) · NASA/Goddard SVS: OSIRIS-REx (Bennu)',
  'credits.sky': 'Céu',
  'credits.sky.list':
    'Estrelas: base HYG v4.4 (catálogos Hipparcos, Yale Bright Star e Gliese), seleção até a magnitude 6,5 e conversão de unidades,',
  'credits.exoplanets': 'Exoplanetas',
  'credits.deepsky': 'Céu profundo',
  'credits.neighbours': 'Estrelas próximas',
  'credits.meteors': 'Chuvas de meteoros',
  'credits.satellites': 'Satélites',
  'credits.data': 'Dados',
  'credits.privacy': 'Privacidade',
  'credits.methodology': 'Metodologia',
  'credits.methodology.href': '/pt-br/methodology/',
  'credits.sources': 'Fontes',
  'credits.sources.href': '/pt-br/sources/',
  'lang.label': 'Idioma',
  'lang.changed': 'Idioma da interface: {language}.',
  // ── Visite guidée (première visite) ──
  'tour.start': 'Começar a visita rápida',
  'tour.previous': 'Anterior',
  'tour.next': 'Próximo',
  'tour.finish': 'Concluir',
  'tour.close': 'Fechar a visita',
  'tour.progress': 'Etapa {current} de {total}',
  'tour.step.navigation.title': '1. Navegar',
  'tour.step.navigation.text':
    'Use o botão de busca para escolher um astro ou arraste a cena.',
  'tour.step.mode.title': '2. Escolher uma vista',
  'tour.step.mode.text':
    'Educativo simplifica as distâncias enquanto Exploração mostra a escala real.',
  'tour.step.time.title': '3. Mudar o tempo',
  'tour.step.time.text': 'Use a data e a velocidade para viajar no tempo.',
  'tour.step.expand.title': '4. Abrir o relógio',
  'tour.step.expand.text':
    'Clique no relógio para abrir os ajustes avançados de data e velocidade.',
  'tour.step.info.title': '5. Inspecionar um alvo',
  'tour.step.info.text':
    'Ao selecionar um astro, a ficha se abre automaticamente. Use o botão de informações para ocultá-la ou reabri-la.',
  'tour.step.settings.title': '6. Ajustar a exibição',
  'tour.step.settings.text':
    'Abra os ajustes de exibição para mostrar ou ocultar os rótulos, os objetos e as órbitas, grupo por grupo ou objeto por objeto.',
  'tour.step.weather.title': '7. Explorar a meteorologia',
  'tour.step.weather.text':
    'Abra as camadas meteorológicas para ver as nuvens, a chuva, o vento e os dados de superfície na Terra.',
  'tour.step.events.title': '8. Observar o céu',
  'tour.step.events.text':
    'Confira os próximos eventos astronômicos e escolha um para ver mais detalhes.',
  'tour.step.share.title': '9. Compartilhar uma vista',
  'tour.step.share.text':
    'Prepare uma vista e compartilhe o link dela. Quem abrir chega exatamente na mesma cena.',
  'tour.step.capture.title': '10. Tirar uma imagem',
  'tour.step.capture.text':
    'Oculta todos os controles e salva a vista como imagem, com a data e o corpo escritos nela.',
  'tour.step.feedback.title': '11. Dar sua opinião',
  'tour.step.feedback.text':
    'Relate um problema ou proponha uma ideia. As sugestões são públicas, e você pode votar nas dos outros.',
  'tour.step.help.title': '12. Encontrar ajuda',
  'tour.step.help.text': 'Consulte a página de ajuda para saber mais.',

  // ── Tours guidés scénarisés ──
  'tours.start': 'Visitas guiadas',
  'tours.pause': 'Pausar',
  'tours.resume': 'Retomar',
  'tours.next': 'Próximo',
  'tours.close': 'Fechar',
  'tours.progress': 'Etapa {current} de {total}',
  'tours.outline': 'Visita “{title}”, {count} partes: {beats}',
  'tours.status.flyingTo': 'Voando até {body}…',
  'tours.status.jumping': 'Salto no tempo…',
  'tours.status.speeding': 'Acelerando o tempo…',
  'tours.edition.unavailable':
    'Não foi possível carregar a observação de {date}: o mapa de {shown} continua na tela, então a legenda descreve uma observação que não está sendo exibida.',
  'tours.edition.unavailableGeneric':
    'Não foi possível carregar a observação datada: o mapa na tela não é o que a legenda descreve.',
  'tours.event.unavailable':
    'Esta visita precisa de um evento de missão que os dados não fornecem sem ambiguidade: ela para aqui em vez de mostrar outra data.',
  'tours.event.loadFailed':
    'Não foi possível carregar os dados de missão: a visita para aqui em vez de descrever uma data que não mostrou.',
  'tours.event.notApplied':
    'Não foi possível aplicar a data do evento (os dados de efemérides não chegaram a tempo): a visita para aqui em vez de descrever uma cena que não mostra.',
  'tours.craft.notShown':
    'O modelo 3D de {name} não é exibido aqui (não carregou, ou a nave não tem posição calculada nesta data). A legenda a seguir descreve o que o modelo mostra quando é exibido.',

  // ── Nudge visite guidée (premier passage en Explo) ──
  'exploNudge.text':
    'Experimente uma visita guiada para descobrir o melhor do modo Exploração.',
  'exploNudge.action': 'Me mostre',
  'exploNudge.dismiss': 'Fechar',

  // ── Badge d'échelle permanent (vue d'ensemble Explo, aucune cible) ──
  'exploScale.fact.earth':
    'A luz do Sol leva cerca de 8 minutos para chegar à Terra.',
  'exploScale.fact.jupiter':
    'A luz do Sol leva cerca de 43 minutos para chegar a Júpiter.',
  'exploScale.fact.neptune':
    'A luz do Sol leva cerca de 4 horas para chegar a Netuno.',
  'exploScale.fact.voyager':
    'A Voyager 1, a sonda mais distante da humanidade, já está a mais de 24 bilhões de km da Terra.',

  // ── Surface « Réglages d'affichage » (cf. le bloc anglais) ──
  'settings.title': 'Ajustes de exibição',
  'settings.tab.scene': 'Cena',
  'settings.tab.image': 'Imagem',
  'settings.tab.reading': 'Leitura',
  'settings.tab.data': 'Dados',
  'settings.tabs.aria': 'Seções das configurações de exibição',
  'settings.section.scene': 'Na cena',
  'settings.section.rendering': 'Renderização',
  'settings.section.layers': 'Camadas',
  'settings.section.reading': 'Acessibilidade e unidades',
  'settings.section.view': 'Vista',
  'settings.section.offline': 'Uso offline',
  'settings.labelsToggle': 'Mostrar todos os rótulos',
  'settings.bodiesToggle': 'Mostrar todos os objetos',
  'settings.orbitsToggle': 'Mostrar todas as órbitas e trajetórias',
  'settings.tableHint':
    'O cabeçalho ajusta a coluna inteira, uma linha de grupo todo o seu grupo, uma linha um único objeto. As sondas e os objetos interestelares começam ocultos.',
  'settings.preset.label': 'Predefinição',
  'settings.preset.default': 'Padrão',
  'settings.preset.custom': 'Personalizado',
  'settings.tableCaption': 'O que a cena mostra, objeto por objeto',
  'settings.col.bodyName': 'Objeto',
  'settings.col.names': 'Rótulo',
  'settings.col.bodies': 'Objeto',
  'settings.col.orbits': 'Órbita',
  'settings.row.name.aria': 'Mostrar o rótulo de {name}',
  'settings.row.body.aria': 'Mostrar {name}',
  'settings.row.orbit.aria': 'Mostrar a órbita de {name}',
  'settings.row.trajectory.aria': 'Mostrar a trajetória de {name}',
  'settings.group.name.aria': 'Mostrar todos os rótulos: {group}',
  'settings.group.body.aria': 'Mostrar todos os objetos: {group}',
  'settings.group.orbit.aria': 'Mostrar todas as órbitas: {group}',
  'settings.exposure': 'Brilho (exposição)',
  'settings.readingLight': 'Luz de leitura (observação assistida)',
  'settings.readingLight.hint':
    'Eleva o brilho mínimo das superfícies para ler o relevo onde o Sol não ilumina. Não é físico: a luz do Sol, a data e o terminador não mudam.',
  'settings.readingLight.level': 'Nível da luz de leitura',
  'readingLight.badge': 'Luz de leitura ativa: iluminação não natural',
  'readingLight.badge.none': 'Luz de leitura ativa: sem efeito neste corpo',
  'readingLight.on': 'Luz de leitura ativada',
  'readingLight.off': 'Luz de leitura desativada',
  'settings.colorblind': 'Cores de órbita adaptadas ao daltonismo',
  'settings.gazetteer': 'Nomes da superfície',
  'settings.eventLabels': 'Rótulos dos eventos',
  'settings.constellations': 'Figuras das constelações',
  'settings.exoplanets': 'Estrelas com exoplanetas',
  'settings.deepsky': 'Objetos do céu profundo',
  'settings.neighbours': 'Estrelas próximas',
  'settings.stellar': 'Vizinhança solar em 3D',
  'settings.stellarVisit': 'Visita guiada da vizinhança',
  'settings.deepSpace': 'Espaço profundo: distâncias de aglomerados e galáxias',
  'settings.meteors': 'Chuvas de meteoros',
  'settings.meteors.active':
    '{count} chuva(s) de meteoros ativa(s) nesta data, radiantes do IAU Meteor Data Center.',
  'settings.satellites': 'Satélites em órbita',
  'settings.roverRoutes': 'Rotas dos rovers, passos da Apollo',
  'settings.frontiers': 'Fronteiras do Sistema Solar',
  'settings.satellites.loading': 'Carregando os elementos orbitais…',
  'settings.satellites.valid':
    '{count} satélites com elementos válidos, lidos da CelesTrak em {date} UTC. Os elementos só são usados em torno da sua época.',
  'settings.satellites.outside':
    'Nenhum satélite exibido: esta data está fora da validade dos elementos orbitais atuais.',
  'settings.satellites.unavailable':
    'Elementos orbitais indisponíveis no momento.',
  'settings.keepAppearance': 'Manter as nuvens e a chuva visíveis de perto',
  'settings.surfaceEarthBase': 'Solo da Terra',
  'settings.surfaceEarthBase.mosaic': 'Mosaico Blue Marble (2004)',
  'settings.surfaceEarthBase.sentinel-2':
    'Sentinel-2 sem nuvens, o ano da cena (10 m)',
  'settings.surfaceEarthBase.daily': 'O dia da cena (VIIRS)',
  'settings.surfaceEarthBase.shaded-relief': 'Relevo sombreado e batimetria',
  'settings.surfaceEarthBase.night-lights':
    'Luzes noturnas (Black Marble 2016)',
  'settings.surfaceImagery':
    'Transmitir a imagem de superfície em alta resolução',
  'surface.imagery.headline': '{title} a {resolution}/pixel',
  'surface.imagery.day': 'imagem de {day}',
  'surface.imagery.acquired': 'imagens de {from} a {to}',
  'surface.imagery.acquiredOneMonth': 'imagens de {month}',
  'surface.imagery.acquiredCandidates':
    'imagens candidatas dos índices do PDS, de {from} a {to} (não são as datas exatas das imagens deste mosaico)',
  'surface.imagery.sampledNotObserved':
    'grade de amostragem, não o detalhe das observações: as lacunas são preenchidas com imagens mais grosseiras',
  'surface.imagery.oversampled':
    'exibida {factor} vezes maior que o mosaico publicado ({published} px/grau)',
  'surface.imagery.details': 'Detalhes',
  'surface.imagery.hideDetails': 'Ocultar detalhes',
  'surface.imagery.also': 'Também na tela: {title} · {period}',
  'surface.imagery.oceanMatched': 'cor do oceano levada à da textura de base',
  'surface.imagery.tintFromBase':
    'fotografia em cinza, tingida com a cor do mapa geral',
  'surface.imagery.gapsShowBase':
    'onde a imagem não tem dados, aparece a textura de base',
  'surface.relief.headline': 'Relevo {title} a {resolution}/pixel',
  'surface.relief.area': 'área nomeada {name}',
  'surface.relief.acquired': 'alturas medidas entre {from} e {to}',
  'surface.relief.filled':
    '{percent} % da superfície sem medição, preenchidos por interpolação',
  'surface.relief.coverage':
    '{measured} % da superfície medida, {edge} % interpolados em até {km} km na borda da área medida, {none} % sem medição (superfície de referência, sem relevo)',
  'surface.relief.here.none':
    'sem medição sob a visada: o solo desenhado é a superfície de referência, não uma superfície medida',
  'surface.relief.here.edge':
    'borda da área medida: relevo interpolado em direção à superfície de referência',
  'settings.surfaceCompare': 'Comparar com o ano',
  'settings.surfaceCompare.none': 'Sem comparação',
  'settings.weatherLink': 'Camadas meteorológicas da Terra…',
  'settings.surfaceBody': 'Imagens de superfície deste corpo',
  'settings.surfaceBody.auto': 'Automática',
  'settings.surfaceBody.falseColour': 'Cores falsas (composição do solo)',
  'settings.surfaceBody.off': 'Oculta',
  'surface.compare.badge':
    'à esquerda da linha: {title}, imagens de {from} a {to}',
  'settings.units': 'Unidades imperiais (mi, ft, lb, mph, °F)',

  // ── Champ d'astéroïdes et de comètes, section des Réglages ──
  'smallBodies.title': 'Campo de asteroides e cometas',
  'smallBodies.exploOnly':
    'Desenhado no modo Exploração, um ponto por órbita conhecida.',
  'smallBodies.mainBelt': 'Cinturão principal',
  'smallBodies.neo': 'Objetos próximos da Terra',
  'smallBodies.comet': 'Cometas',
  'smallBodies.tno': 'Objetos transneptunianos',
  'smallBodies.source':
    '{count} objetos, JPL Small-Body Database, amostra de {date}.',
  'smallBodies.sourceStale':
    '{count} objetos, JPL Small-Body Database, amostra de {date}. Esta amostra tem {months} meses: podem faltar as órbitas refinadas desde então e os objetos catalogados desde então.',

  // ── Couches météo ──
  'weather.title': 'Camadas meteorológicas',
  'weather.group.sky': 'Nuvens, chuva e vento',
  'weather.group.air': 'Temperatura, pressão e umidade',
  'weather.group.ground': 'Terras, mares e fogo',
  'weather.group.space': 'Clima espacial',
  'weather.trigger.aria': 'Camadas meteorológicas',
  'weather.inspect.toggle': 'Inspecionar um ponto',
  'weather.inspect.hint':
    'Ler o tempo das camadas ativas em um ponto do globo.',
  'weather.dialog.aria': 'Camadas meteorológicas',
  'weather.clouds': 'Nuvens (NASA)',
  'weather.cloudsModel': 'Nuvens (modelo)',
  'weather.precip': 'Chuva (NASA IMERG)',
  'weather.precipModel': 'Chuva (modelo)',
  'weather.wind': 'Vento (modelo)',
  'weather.thermal': 'Temperatura do ar (MERRA-2)',
  'weather.seaTemperature': 'Temperatura do mar (GHRSST)',
  'weather.thermalModel': 'Temperatura do ar (modelo)',
  'weather.clouds.note':
    'Cobertura de nuvens real, imagem de satélite da NASA (imagem do dia). De perto: VIIRS a 250 m, lacunas preenchidas pela fração MODIS Aqua do dia (~20 km, outra passagem). Muito de perto, suavizadas ao que a tela consegue mostrar (uma média da imagem, sem detalhe acrescentado). Desenhadas a uma altitude fixada, não medida. Vistas de baixo, iluminadas como o topo: uma aproximação, a espessura não é observada.',
  'weather.cloudsModel.note':
    'Cobertura de nuvens modelada: mundial sem falhas, cobre passado e previsão; escolha esta para o momento presente e a viagem no tempo.',
  'weather.precip.note':
    'Chuva observada NASA IMERG V07: sua máscara alfa nativa é preservada; nenhuma extrapolação polar é adicionada.',
  'weather.precip.legendLo': 'Fraca',
  'weather.precip.legendHi': 'Intensa',
  'weather.precipModel.note':
    'Chuva modelada: mundial sem falhas, passado + previsão. As áreas secas ficam transparentes.',
  'weather.thermalModel.note':
    'Temperatura do ar a 2 m modelada: mundial sem falhas, passado + previsão.',
  'weather.pressureModel': 'Pressão ao nível do mar (modelo)',
  'weather.pressureModel.note':
    'Pressão ao nível do mar mostrada como mapa de cores, em hPa.',
  'weather.humidityModel': 'Umidade relativa (modelo)',
  'weather.humidityModel.note':
    'Umidade relativa a 2 m modelada, em porcentagem.',
  'weather.humidityModel.lo': '0 %',
  'weather.humidityModel.hi': '100 %',
  'weather.source.prefix': 'Fonte:',
  'weather.source.approx': 'a data mais próxima',
  'weather.loading': 'Carregando…',
  // Couche des événements terrestres (voir ui/earthEvents.ts).
  'earthEvents.title': 'Eventos terrestres',
  'earthEvents.dialog.aria': 'Eventos terrestres',
  'earthEvents.trigger.aria': 'Eventos terrestres',
  'earthEvents.quakes.label': 'Terremotos (USGS)',
  'earthEvents.quakes.note':
    'Soluções de origem de magnitude {magnitude} e acima nos {days} dias anteriores à data da cena, medidas por redes de sismômetros. Nenhum terremoto existe no futuro: uma cena posterior recebe a última janela real, e a diferença está escrita abaixo.',
  'earthEvents.natural.label': 'Eventos naturais (NASA EONET)',
  'earthEvents.natural.note':
    'Eventos relatados, como incêndios, vulcões, tempestades, inundações e gelo, nos {days} dias anteriores à data da cena. A EONET declara que seus metadados são destinados apenas à visualização e à informação geral, e não devem ser tomados como oficiais quanto à extensão espacial ou temporal: são relatos, não medidas.',
  'earthEvents.empty': 'Nenhum evento nesta janela.',
  'earthEvents.ongoing': 'em andamento',
  'earthEvents.loading': 'Carregando…',
  'earthEvents.attribution.prefix': 'Dados de eventos:',
  // Catégorie temporelle d'une donnée affichée (voir core/temporal.ts).
  'time.category.live': 'ao vivo',
  'time.category.observed': 'observado',
  'time.category.analysed': 'analisado (medições interpoladas)',
  'time.category.reported': 'relatado',
  'time.category.reconstructed': 'reconstruído (modelo)',
  'time.category.predicted': 'previsto',
  'time.category.extrapolated': 'extrapolado',
  'time.category.unavailable': 'indisponível',
  'time.confidence.reduced': 'confiança reduzida',
  'time.offset.scene': 'cena em {date}',
  // Provenance de la position d'un corps (voir core/positionProvenance.ts).
  'bi.position.label': 'Posição nesta data',
  'position.source.horizons': 'efeméride JPL Horizons (pré-calculada)',
  'position.source.spk': 'núcleo SPK do JPL',
  'position.source.astronomy-engine': 'Astronomy Engine',
  'position.source.kepler': 'elementos orbitais keplerianos',
  'weather.wind.note':
    'Vento modelado a 10 m do solo: a cor e o movimento seguem a sua velocidade, e o ar calmo mostra pouco fluxo.',
  'weather.thermal.note': 'Temperatura do ar perto do solo (MERRA-2 mensal):',
  'weather.seaTemperature.note':
    'Temperatura da superfície do mar (análise diária GHRSST MUR, construída a partir de vários satélites):',
  'weather.vegetation': 'Vegetação do mês (NASA)',
  'weather.vegetation.lo': 'Pouca ou nenhuma',
  'weather.vegetation.hi': 'Densa',
  'weather.vegetation.note':
    'O quanto o solo é verde visto do espaço (índice de vegetação NDVI), em média no mês. Cores da NASA. Acompanhe um ano para ver as estações atravessarem o globo.',
  'weather.snow': 'Neve do mês (NASA)',
  'weather.snow.note':
    'Parte do solo coberta de neve, em média no mês, segundo observações diárias feitas de dia e com céu limpo: nada onde o Sol não nasce. Valor da NASA, pintado de branco pelo Galaxy.',
  'weather.seaIce': 'Gelo marinho do dia (GHRSST)',
  'weather.seaIce.note':
    'Parte do mar coberta de gelo, análise diária construída a partir de medições de satélites. Valor da NASA, pintado de azul-claro pelo Galaxy.',
  'weather.tides': 'Marés (calculadas)',
  'weather.tides.note':
    'Altura da maré em relação ao nível médio do mar, calculada para a hora da cena a partir do modelo EOT20, obtido de medições de satélites. Azul: maré alta; ocre: maré baixa. Acelere o tempo: as ondas giram em torno de pontos onde o mar quase não se move. Sem vento, nem pressão, nem detalhe dos portos: não use para navegar.',
  'weather.fires': 'Focos de fogo do dia (NASA)',
  'weather.fires.note':
    'Pontos quentes detectados por satélite durante o dia e a noite: incêndios e queimadas, mas também vulcões e queimadores de gás. Cada ponto é desenhado muito maior que o próprio fogo.',
  'weather.citations.vegetation': 'Vegetação',
  'weather.citations.snow': 'Neve',
  'weather.citations.seaIce': 'Gelo marinho',
  'weather.citations.tides': 'Marés',
  'weather.citations.fires': 'Fogo',
  'weather.aurora': 'Auroras do momento (NOAA)',
  'weather.aurora.note':
    'Onde a aurora é prevista com 30 a 90 minutos de antecedência (modelo OVATION da NOAA). Só existe para o presente: uma cena em outra data não mostra nenhuma. Visível somente à noite. O Galaxy desenha as cores nas alturas habituais, verde a partir de 120 km, vermelho acima de 300 km, e não inventa nenhuma cortina.',
  'weather.citations.aurora': 'Auroras',

  // ── Divers ──
  'fullscreen.title': 'Tela cheia',

  // ── Fiche d'info (bodyInfo) ──
  'bi.expand': 'Mostrar todos os detalhes',
  'bi.collapse': 'Mostrar menos',
  'bi.live.label': 'Distância de você',
  'bi.more': 'Saber mais (Wikipédia)',
  'bi.modelCredit': 'Modelo de forma 3D',
  'bi.colourCredit': 'Cor da superfície',
  'bi.creditLine': '{label}: {value}',
  'bi.color': 'Cor: {nature}',
  'bi.surfaceNote':
    'Este mapa é um instantâneo de uma atmosfera observada em {date}: mostra aquele dia, não a data da cena.',
  'bi.surfaceNote.seen':
    'Cerca de {share} desta superfície vem de imagens da {probe}, feitas em torno do seu sobrevoo de {date}.',
  'bi.surfaceNote.seenLong':
    'Cerca de {share} desta superfície vem de imagens da {probe}.',
  'bi.surfaceNote.fromEarth':
    'Cerca de {share} desta superfície vem de fotografias tiradas da Terra pelo {probe}, um telescópio muito grande no Chile. O resto, uma faixa perto do equador que elas nunca mostram bem, tem um tom uniforme, sem detalhe inventado.',
  'bi.surfaceNote.rest':
    'O restante, na maior parte no escuro ou fora de vista, tem um tom uniforme, sem detalhe inventado.',
  'bi.surfaceNote.restEdges':
    'O restante, sombras e áreas polares, é completado a partir de suas bordas, sem detalhe inventado.',
  'bi.surfaceNote.halfShape':
    'A {probe} só viu um lado deste mundo, durante o seu sobrevoo de {date}. A parte lisa não é uma forma medida: o modelo publicado coloca ali uma esfera.',
  'bi.surfaceNote.plain':
    'A Galaxy não tem mapa deste solo: ele aparece em um tom uniforme, sem detalhe inventado.',
  'bi.surfaceNote.measured':
    'A Galaxy não tem mapa deste solo: ele aparece na cor medida a partir da Terra, um tom uniforme sem detalhe inventado.',
  'bi.surfaceNote.filled':
    'As latitudes que ele não cobre são completadas com a cor média medida de suas bordas, sem detalhe inventado.',
  'bi.color.dated': 'Cor: {nature}, {date}',
  'bi.color.observedHint':
    'Atmosfera observada em {date}: ela muda, então este mapa mostra aquele dia, não a data da cena.',
  'bi.color.natural': 'tons naturais',
  'bi.color.natural.hint':
    'Cores em luz visível, próximas do que o olho veria.',
  'bi.color.colorized': 'tingida',
  'bi.color.colorized.hint':
    'Um mapa em cinza tingido com uma cor medida à parte: o tom é real, o detalhe fino não.',
  'bi.color.monochrome': 'tons de cinza',
  'bi.color.monochrome.hint':
    'Uma imagem de uma única banda: esta superfície é mostrada em tons de cinza, não em cor.',
  'bi.color.infrared': 'infravermelho próximo',
  'bi.color.infrared.hint':
    'Imagem feita em luz infravermelha próxima: as cores não são as que o olho veria.',
  'bi.color.radar': 'imagem de radar',
  'bi.color.radar.hint':
    'Refletividade de radar: as nuvens escondem a superfície na luz visível, então não há cor a mostrar.',
  'bi.color.false-color': 'falsa cor',
  'bi.color.false-color.hint':
    'Cores atribuídas a bandas que não são o vermelho, o verde e o azul visíveis: não são as que o olho veria.',
  'bi.color.generated': 'gerada',
  'bi.color.generated.hint':
    'Textura produzida por este projeto, sem imagens desta superfície.',
  'bi.color.illustrative': 'ilustrativa',
  'bi.color.illustrative.hint':
    'Uma representação típica ou retocada, não uma imagem resolvida da superfície.',
  'bi.fictional': 'Superfície ilustrativa',
  'bi.fictional.drawn': 'Superfície desenhada',
  'bi.fictional.hint.imaged':
    'Sondas já fotografaram este corpo, mas a Galaxy não tem um mapa científico dele: a textura é ilustrativa.',
  'bi.fictional.hint.drawn':
    'Relevo desenhado por um cartógrafo a partir das imagens das Voyager: as crateras são reais, o sombreado é desenhado e o tom vermelho é aproximado.',
  // Missões declaradas sobre um corpo (ver core/missions.ts e config/missions.ts).
  // Cf. dict-en para a razão de « este corpo ».
  'bi.discovery.label': 'Descoberta',
  'bi.missions.label': 'Missões',
  // Cf. dict-en para a razão da palavra « investigações ».
  'bi.instruments.label': 'Instrumentos',
  'bi.places.label': 'Formações observadas',
  'bi.sources': 'Fontes',
  'bi.source': 'fonte',
  'subtitle.star': 'Estrela do Sistema Solar',
  'subtitle.moon': 'Satélite natural',
  'subtitle.dwarf': 'Planeta anão',
  'subtitle.asteroid': 'Asteroide',
  'subtitle.comet': 'Cometa',
  'subtitle.spacecraft': 'Sonda espacial',
  'subtitle.interstellar': 'Objeto interestelar',
  'subtitle.planet': 'Planeta',
  'subtitle.planetOrdinal': '{ordinal} planeta a partir do Sol',

  // ── Unités & suffixes (fiche) ──
  'unit.light': 'luz',
  'unit.day.short': 'd',
  'unit.hour.short': 'h',
  'unit.minute.short': 'min',
  'unit.second.short': 's',
  'unit.year.short': 'anos',
  'unit.au': 'UA',
  'unit.million': 'milhões de',
  'unit.billion': 'bilhões de',
  'help.shortcut.space.key': 'Espaço',
  'help.shortcut.space.text': 'reproduzir / pausar o tempo',
  'help.shortcut.search.key': '/',
  'help.shortcut.search.text': 'buscar um corpo',
  'help.shortcut.today.key': 'T',
  'help.shortcut.today.text': 'voltar ao presente',
  'help.shortcut.fullscreen.key': 'F',
  'help.shortcut.fullscreen.text': 'tela cheia',
  'help.shortcut.mode.key': 'M',
  'help.shortcut.mode.text': 'alternar entre Educ e Explo',
  'help.shortcut.help.key': '?',
  'help.shortcut.help.text': 'mostrar esta ajuda',
  'help.explore': 'Conhecer a Galaxy',
  'help.explore.href': '/pt-br/explore/',
};
