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
  'title.instrument': '{name} em 3D: posição e trajetória ao vivo',
  'title.eclipse.solar.total': 'Eclipse solar total de {date} em 3D',
  'title.eclipse.solar.annular': 'Eclipse solar anular de {date} em 3D',
  'title.eclipse.solar.partial': 'Eclipse solar parcial de {date} em 3D',
  'title.eclipse.lunar.total': 'Eclipse lunar total de {date} em 3D',
  'title.eclipse.lunar.partial': 'Eclipse lunar parcial de {date} em 3D',
  'title.eclipse.lunar.penumbral': 'Eclipse lunar penumbral de {date} em 3D',
  'eclipse.name.solar.total': 'Eclipse solar total',
  'eclipse.name.solar.annular': 'Eclipse solar anular',
  'eclipse.name.solar.partial': 'Eclipse solar parcial',
  'eclipse.name.lunar.total': 'Eclipse lunar total',
  'eclipse.name.lunar.partial': 'Eclipse lunar parcial',
  'eclipse.name.lunar.penumbral': 'Eclipse lunar penumbral',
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
  'speed.limited': 'limitado pela sua conexão',
  'ephemeris.notice.waitingTitle': 'A data espera pelos seus dados',
  'ephemeris.notice.waiting':
    'Sua conexão é mais lenta do que a velocidade de reprodução solicitada. Nada de falso é mostrado: a data avança conforme os bytes chegam.',
  'offline.hint':
    'Baixe todos os arquivos de efemérides para que o aplicativo posicione os corpos em qualquer data sem rede. Nada é baixado até você pedir.',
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
    'USGS Astrogeology / NASA-JPL (domínio público) · Solar System Scope (CC BY 4.0) · Júpiter, Saturno, Urano, Netuno: Hubble OPAL, NASA, ESA, A.A. Simon, M.H. Wong (CC BY 4.0) · NOAA ETOPO 2022 · Sentinel-2 cloudless, EOX IT Services GmbH (CC BY-NC-SA 4.0; a edição de 2016 em CC BY 4.0) · IGN BD ORTHO® (Etalab 2.0) · Halley, Itokawa, Gaspra, Ida: Philip Stooke / NASA PDS · Ryugu: ISAS/JAXA Hayabusa2 ONC (modificada) · Lutetia, 67P: ESA/Rosetta OSIRIS, ESA, H. Sierks (CC BY-NC 3.0 IGO, modificadas).',
  'credits.fictional': 'Superfícies ilustrativas',
  'credits.fictional.list':
    'Os corpos nunca mapeados por completo têm uma textura ilustrativa, não um mapa científico; a ficha do corpo informa isso, e Fontes os lista.',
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
  'tours.start': 'Visitas roteirizadas',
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
  'surface.imagery.oceanMatched': 'cor do oceano levada à da textura de base',
  'surface.relief.headline': 'Relevo {title} a {resolution}/pixel',
  'surface.relief.area': 'área nomeada {name}',
  'surface.relief.acquired': 'alturas medidas entre {from} e {to}',
  'surface.relief.filled':
    '{percent} % da superfície sem medição, preenchidos por interpolação',
  'surface.relief.coverage':
    '{measured} % da superfície medida, {edge} % interpolados em {km} km na borda da área medida, {none} % sem medição (esfera de referência, sem relevo)',
  'surface.relief.here.none':
    'sem medição sob a visada: o solo desenhado é a esfera de referência, não uma superfície medida',
  'surface.relief.here.edge':
    'borda da área medida: relevo interpolado em direção à esfera de referência',
  'surface.buildings.headline':
    'Edifícios 3D: {count}. A cor da altura indica sua origem. Os telhados são desenhados planos.',
  'surface.buildings.origin.measured': 'medida',
  'surface.buildings.origin.interpolated': 'interpolada',
  'surface.buildings.origin.derivedFromFloors': 'deduzida dos andares',
  'surface.buildings.origin.unspecified': 'não especificada',
  'surface.buildings.origin.absent': 'ausente: laje plana',
  'settings.surfaceCompare': 'Comparar com o ano',
  'settings.surfaceCompare.none': 'Sem comparação',
  'settings.weatherLink': 'Camadas meteorológicas da Terra…',
  'settings.surfaceBody': 'Imagens de superfície deste corpo',
  'settings.surfaceBody.auto': 'Automática',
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
  'position.error':
    'Diferença média medida em relação ao JPL Horizons: {distance} ({from}–{to})',
  'position.error.none':
    'Diferença em relação ao JPL Horizons não medida nesta data',
  'position.offset':
    'Ou seja, {times} vezes o seu diâmetro: nesta data, o corpo é desenhado fora do seu lugar real.',
  'weather.wind.note':
    'Vento modelado a 10 m do solo: a cor e o movimento seguem a sua velocidade, e o ar calmo mostra pouco fluxo.',
  'weather.thermal.note': 'Temperatura do ar perto do solo (MERRA-2 mensal):',
  'weather.seaTemperature.note':
    'Temperatura da superfície do mar (análise diária GHRSST MUR, construída a partir de vários satélites):',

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
  'bi.color.enhanced': 'cor realçada',
  'bi.color.enhanced.hint':
    'Bandas visíveis vermelha, verde e azul, cada uma esticada pelo produtor: os tons são reais, o equilíbrio não é o que o olho veria.',
  'bi.color.generated': 'gerada',
  'bi.color.generated.hint':
    'Textura produzida por este projeto: nenhuma sonda imageou esta superfície.',
  'bi.color.illustrative': 'ilustrativa',
  'bi.color.illustrative.hint':
    'Uma representação típica ou retocada, não uma imagem resolvida da superfície.',
  'bi.fictional': 'Superfície ilustrativa',
  'bi.fictional.hint':
    'Nenhuma sonda resolveu esta superfície, então a textura é ilustrativa, não um mapa científico.',
  // Missões declaradas sobre um corpo (ver core/missions.ts e config/missions.ts).
  // Cf. dict-en para a razão de « este corpo ».
  'bi.discovery.label': 'Descoberta',
  'position.yearBeforeEra': '{year} a.C.',
  'bi.missions.label': 'Missões',
  // Cf. dict-en para a razão da palavra « investigações ».
  'bi.instruments.label': 'Instrumentos',
  'bi.places.label': 'Formações observadas',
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
  'bi.sources': 'Fontes',
  'bi.source': 'fonte',
  'fact.method.measured': 'valor medido',
  'fact.method.derived': 'valor derivado',
  'fact.method.illustrative': 'valor ilustrativo',
  'fact.asOf': 'em {date}',
  'fact.methods.measured': 'Valores medidos',
  'fact.methods.derived': 'Valores derivados',
  'fact.methods.illustrative': 'Valores ilustrativos',
  'fact.accessed': 'consultada em {date}',
  'fact.kind.preprint': 'pré-publicação',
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
  'unit.hours': 'horas',
  'unit.days': 'dias',
  'unit.year.short': 'anos',
  'unit.au': 'UA',
  'unit.million': 'milhões de',
  'unit.billion': 'bilhões de',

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
  'detail.itokawaPublishedMass':
    'massa publicada citada nas notas da base; o GM de 2,1e-9 km³/s² da base não corresponde a ela',
  'detail.gravityFromSystemMass':
    'g = G·M / R² com a massa do sistema, para uma esfera sem rotação',
  'detail.massFromDensity':
    'massa = densidade publicada × volume do raio publicado',
  'detail.gravityFromMass': 'g = G·M / R², para uma esfera sem rotação',
  'detail.systemMass': 'massa do sistema inteiro, satélite incluído',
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
  'fact.notYetSourced':
    'A Galaxy ainda não vinculou este valor a uma fonte primária (agência espacial, UAI, artigo publicado): por isso ele não é exibido.',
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
};
