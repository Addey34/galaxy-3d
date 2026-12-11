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
  link('mimas-surface', 'cassini', CASSINI_ISS, 'Cassini ISS'),
  link('titan-surface', 'cassini', CASSINI_ISS, 'Cassini ISS'),
  link('charon-surface', 'new-horizons', NH_CAMERAS, 'LORRI/MVIC'),
  link('lutetia-surface', 'rosetta', ['ro.osinac'], 'OSINAC'),
  link('churyumov-gerasimenko-surface', 'rosetta', ['ro.osinac'], 'OSINAC'),
  link('bennu-surface', 'osiris-rex', ['ocams.orex'], 'OCAMS'),
  link('ryugu-surface', 'hayabusa2', ['hyb2.onc'], 'Hayabusa2 ONC'),
];

/**
 * LES SONDES ATMOSPHÉRIQUES, qui ne sont PAS des engins de Galaxy : ni l'orbiteur Cassini ni l'orbiteur Galileo.
 * `id` désigne le profil livré (`public/assets/atmosphere-profiles/{corps}.json`), dont le champ `instrument` et
 * les instants des segments donnent l'instrument et les dates. `carrier` : la sonde de Galaxy qui a TRANSPORTÉ
 * la sonde atmosphérique, avec l'investigation de son archive qui le dit ; la sonde Galileo n'a pas de porteur
 * dans le catalogue (l'orbiteur Galileo n'y est pas).
 */
export interface ProbeObservationLink {
  readonly body: string;
  readonly probe: 'galileo-probe' | 'huygens';
  readonly carrier: { craft: string; investigation: string } | null;
}

export const PROBE_OBSERVATIONS: readonly ProbeObservationLink[] = [
  { body: 'jupiter', probe: 'galileo-probe', carrier: null },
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
