/**
 * LES RELATIONS ENTRE UN INSTRUMENT D'ARCHIVE ET UNE OBSERVATION LIVRÉE (GAL-INSTRUMENTAL-EXPLORATION-001).
 *
 * L'APPARTENANCE À UNE MISSION NE PROUVE PAS qu'un instrument a produit une observation. Chaque ligne ici est donc
 * DÉCLARÉE avec sa preuve : `evidence` est un fragment de texte qui doit se lire dans la fiche du produit citée
 * (son champ `instrument`, un nom de fournisseur ou sa résolution de source), `instruments` des identifiants
 * logiques qui doivent exister dans l'archive PDS de la sonde (`public/assets/instruments/{sonde}.json`).
 * `instrumentObservations.test.ts` confronte les deux, et refuse qu'un produit dont la fiche NOMME un
 * instrument d'une sonde de Galaxy reste sans ligne.
 *
 * AUCUNE DATE n'est écrite ici : le greffon du build la lit dans la fiche du produit ou dans le profil
 * (`core/observationRecords`). Une mosaïque dont la fiche cite la mission sans nommer l'instrument (Japet,
 * Rhéa : « NASA Cassini & Voyager ») n'est PAS reliée.
 */

export interface InstrumentObservationLink {
  /** L'identifiant de la fiche produit (`registry/products/{tilesets,heightfields,textures}`). */
  readonly product: string;
  /** La sonde de Galaxy (`registry/spacecraft`). */
  readonly craft: string;
  /** Les derniers segments des identifiants logiques PDS (`vims.co`, `ro.osinac`). */
  readonly instruments: readonly string[];
  /** Le fragment qui, dans la fiche, nomme cet instrument. */
  readonly evidence: string;
}

const link = (
  product: string,
  craft: string,
  instruments: readonly string[],
  evidence: string
): InstrumentObservationLink => ({ product, craft, instruments, evidence });

const CASSINI_ISS = ['issna.co', 'isswa.co'];
const VOYAGER1_ISS = ['vg1.issn', 'vg1.issw'];
const VOYAGER2_ISS = ['vg2.issn', 'vg2.issw'];
const NH_CAMERAS = ['nh.lorri', 'nh.mvic'];
const GALILEO_SSI = ['go.ssi'];
const MESSENGER_MDIS = ['mdis-nac.mess', 'mdis-wac.mess'];

export const INSTRUMENT_OBSERVATIONS: readonly InstrumentObservationLink[] = [
  // Mosaïques et reliefs : la fiche porte `mission` et `instrument`.
  link(
    'titan-cassini-vims-colorratio-global-32ppd',
    'cassini',
    ['vims.co'],
    'Visual and Infrared Mapping Spectrometer'
  ),
  link(
    'enceladus-cassini-schenk-mosaic-100m',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (ISS)'
  ),
  link(
    'enceladus-cassini-schenk-dem',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (ISS)'
  ),
  link(
    'dione-cassini-voyager-global-154m',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (Cassini)'
  ),
  link(
    'dione-cassini-voyager-global-154m',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'dione-cassini-voyager-global-154m',
    'voyager2',
    VOYAGER2_ISS,
    'ISS (Voyager)'
  ),
  link(
    'callisto-voyager-galileossi-global-1km',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'callisto-voyager-galileossi-global-1km',
    'voyager2',
    VOYAGER2_ISS,
    'ISS (Voyager)'
  ),
  link(
    'europa-voyager-galileossi-global-500m',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'europa-voyager-galileossi-global-500m',
    'voyager2',
    VOYAGER2_ISS,
    'ISS (Voyager)'
  ),
  link(
    'ganymede-voyager-galileossi-global-1km',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'ganymede-voyager-galileossi-global-1km',
    'voyager2',
    VOYAGER2_ISS,
    'ISS (Voyager)'
  ),
  link(
    'triton-voyager2-global-600m',
    'voyager2',
    VOYAGER2_ISS,
    'Imaging Science Subsystem (ISS)'
  ),
  link(
    'charon-newhorizons-global-300m',
    'new-horizons',
    NH_CAMERAS,
    '(LORRI) and Multispectral Visible Imaging Camera (MVIC)'
  ),
  link(
    'charon-newhorizons-dtm',
    'new-horizons',
    NH_CAMERAS,
    '(LORRI) and Multispectral Visible Imaging Camera (MVIC)'
  ),
  link(
    'pluto-newhorizons-global-300m',
    'new-horizons',
    NH_CAMERAS,
    '(LORRI) and Multispectral Visible Imaging Camera (MVIC)'
  ),
  link(
    'pluto-newhorizons-dtm',
    'new-horizons',
    NH_CAMERAS,
    '(LORRI) and Multispectral Visible Imaging Camera (MVIC)'
  ),
  link(
    'callisto-voyager-galileossi-global-1km',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (Galileo)'
  ),
  link(
    'europa-voyager-galileossi-global-500m',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (Galileo)'
  ),
  link(
    'ganymede-voyager-galileossi-global-1km',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (Galileo)'
  ),
  link(
    'mercury-messenger-mdis-bdr-global-166m',
    'messenger',
    MESSENGER_MDIS,
    'Mercury Dual Imaging System'
  ),
  link(
    'mercury-messenger-usgs-dem',
    'messenger',
    MESSENGER_MDIS,
    'Mercury Dual Imaging System'
  ),
  link(
    'ceres-dawn-fc-lamo-clear-global-234ppd',
    'dawn',
    ['dawn.fc2'],
    'Framing Camera 2'
  ),
  link('ceres-dawn-hamo-dtm', 'dawn', ['dawn.fc2'], 'Framing Camera 2'),
  // La fiche de Vesta dit « Framing Camera (FC) » sans numéro : les deux exemplaires de l'archive.
  link(
    'vesta-dawn-fc-lamo-hamo-blend-20m',
    'dawn',
    ['dawn.fc1', 'dawn.fc2'],
    'Framing Camera (FC)'
  ),
  link(
    'io-galileo-voyager-colour-1km',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'io-galileo-voyager-colour-1km',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (Galileo)'
  ),
  link(
    'io-galileo-voyager-stereo-dem',
    'voyager1',
    VOYAGER1_ISS,
    'ISS (Voyager)'
  ),
  link(
    'io-galileo-voyager-stereo-dem',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (Galileo)'
  ),
  link(
    'europa-galileo-local-dtms',
    'galileo',
    GALILEO_SSI,
    'Solid State Imaging (SSI)'
  ),
  link(
    'rhea-cassini-voyager-417m',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (Cassini)'
  ),
  link('rhea-cassini-voyager-417m', 'voyager1', VOYAGER1_ISS, 'ISS (Voyager)'),
  link('rhea-cassini-voyager-417m', 'voyager2', VOYAGER2_ISS, 'ISS (Voyager)'),
  link(
    'titan-cassini-iss-702m',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (ISS)'
  ),
  link(
    'tethys-cassini-293m',
    'cassini',
    CASSINI_ISS,
    'Imaging Science Subsystem (ISS)'
  ),
  // Les images de Galileo posées sur la carte d'Europe : une séquence de prises de vues chacune.
  ...[
    'europa-galileo-conamara-chaos-9m',
    'europa-galileo-bright-plains-20m',
    'europa-galileo-castalia-macula-19m',
    'europa-galileo-manannan-20m',
    'europa-galileo-yelland-linea-25m',
    'europa-galileo-mottled-terrain-12m',
    'europa-galileo-tyre-169m',
    'europa-galileo-northern-ridges-32m',
    'europa-galileo-libya-linea-42m',
    'europa-galileo-thrace-macula-44m',
    'europa-galileo-agenor-linea-west-46m',
    'europa-galileo-agenor-linea-east-46m',
    'europa-galileo-disrupted-terrain-55m',
    'europa-galileo-cilix-62m',
    'europa-galileo-rhadamanthys-linea-63m',
    'europa-galileo-niamh-67m',
    'europa-galileo-northern-plains-165m',
    'europa-galileo-dark-material-25m',
  ].map((id) => link(id, 'galileo', GALILEO_SSI, 'Solid State Imaging (SSI)')),
  // Les ortho-images de MESSENGER : deux caméras, le produit ne dit pas laquelle.
  ...[
    'mercury-messenger-sholem-aleichem-8m',
    'mercury-messenger-praxiteles-20m',
    'mercury-messenger-near-dali-20m',
    'mercury-messenger-sander-22m',
    'mercury-messenger-northwest-of-degas-26m',
    'mercury-messenger-aksakov-29m',
    'mercury-messenger-kertesz-30m',
    'mercury-messenger-degas-30m',
    'mercury-messenger-near-geddes-33m',
    'mercury-messenger-raditladi-40m',
  ].map((id) =>
    link(id, 'messenger', MESSENGER_MDIS, 'Mercury Dual Imaging System')
  ),
  // Les fenêtres de la mosaïque radar de Titan.
  ...[
    'titan-cassini-radar-northern-seas-351m',
    'titan-cassini-radar-selk-351m',
    'titan-cassini-radar-huygens-351m',
    'titan-cassini-radar-sinlap-351m',
    'titan-cassini-radar-menrva-351m',
    'titan-cassini-radar-sotra-351m',
    'titan-cassini-radar-mithrim-351m',
    'titan-cassini-radar-ontario-west-351m',
    'titan-cassini-radar-ontario-east-351m',
  ].map((id) => link(id, 'cassini', ['radar.co'], 'Cassini RADAR')),
  // Textures de base : la preuve est dans le nom du fournisseur ou la résolution de la source.
  link(
    'ariel-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link(
    'miranda-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link(
    'titania-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link(
    'umbriel-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link(
    'oberon-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link(
    'proteus-surface',
    'voyager2',
    ['vg2.issn'],
    'Voyager 2 narrow-angle frames'
  ),
  link('mimas-surface', 'cassini', CASSINI_ISS, 'Cassini ISS'),
  link('titan-surface', 'cassini', CASSINI_ISS, 'Cassini ISS'),
  link('charon-surface', 'new-horizons', NH_CAMERAS, 'LORRI/MVIC'),
  link('arrokoth-surface', 'new-horizons', ['nh.lorri'], 'New Horizons LORRI'),
  link('nix-surface', 'new-horizons', ['nh.lorri'], 'New Horizons LORRI'),
  link('hydra-surface', 'new-horizons', ['nh.lorri'], 'New Horizons LORRI'),
  link('lutetia-surface', 'rosetta', ['ro.osinac'], 'OSINAC'),
  link('dinkinesh-surface', 'lucy', ['lucy.llorri'], "L'LORRI"),
  link('hyperion-surface', 'cassini', ['issna.co'], 'Cassini Imaging Science'),
  link('donaldjohanson-surface', 'lucy', ['lucy.llorri'], "L'LORRI"),
  // Le guide de la carte nomme OSIRIS sans dire laquelle de ses deux caméras.
  link(
    'steins-surface',
    'rosetta',
    ['ro.osinac', 'ro.osiwac'],
    'Rosetta OSIRIS'
  ),
  link('tempel-1-surface', 'stardust', ['sdu.navcam'], 'Stardust-NExT NAVCAM'),
  link('churyumov-gerasimenko-surface', 'rosetta', ['ro.osinac'], 'OSINAC'),
  link('bennu-surface', 'osiris-rex', ['ocams.orex'], 'OCAMS'),
  link('ryugu-surface', 'hayabusa2', ['hyb2.onc'], 'Hayabusa2 ONC'),
  link('eros-surface', 'near-shoemaker', ['msi.near'], 'NEAR MSI'),
  link('gaspra-surface', 'galileo', GALILEO_SSI, 'Galileo SSI'),
  link('ida-surface', 'galileo', GALILEO_SSI, 'Galileo SSI'),
  link('io-surface', 'galileo', GALILEO_SSI, 'Galileo SSI'),
  link('callisto-surface', 'galileo', GALILEO_SSI, 'Galileo SSI'),
];

/**
 * LES SONDES ATMOSPHÉRIQUES, qui ne sont PAS des engins de Galaxy : ni l'orbiteur Cassini ni l'orbiteur Galileo.
 * `id` désigne le profil livré (`public/assets/atmosphere-profiles/{corps}.json`), dont le champ `instrument` et
 * les instants des segments donnent l'instrument et les dates. `carrier` : la sonde de Galaxy qui a TRANSPORTÉ
 * la sonde atmosphérique, avec l'investigation de son archive qui le dit (l'orbiteur Galileo depuis le
 * 2026-12-24).
 */
export interface ProbeObservationLink {
  readonly body: string;
  readonly probe: 'galileo-probe' | 'huygens';
  readonly carrier: { craft: string; investigation: string };
}

export const PROBE_OBSERVATIONS: readonly ProbeObservationLink[] = [
  {
    body: 'jupiter',
    probe: 'galileo-probe',
    carrier: {
      craft: 'galileo',
      investigation: 'urn:nasa:pds:context:investigation:mission.galileo',
    },
  },
  {
    body: 'titan',
    probe: 'huygens',
    carrier: {
      craft: 'cassini',
      investigation:
        'urn:nasa:pds:context:investigation:mission.cassini-huygens',
    },
  },
];
