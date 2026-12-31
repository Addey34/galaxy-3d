/* global console, process, fetch, Buffer */
/**
 * IMPORTE LES MODÈLES 3D D'ENGINS SPATIAUX (GAL-OBJECT-IMMERSION-001).
 *
 * Source : le dépôt public `nasa/NASA-3D-Resources` (« free and without copyright », README ; règle de
 * la NASA : le contenu servant à rendre des modèles 3D n'est « généralement pas soumis au droit
 * d'auteur » aux États-Unis, https://www.nasa.gov/nasa-brand-center/images-and-media/). Les fichiers
 * sont lus à un COMMIT ÉPINGLÉ, jamais à la branche : le contenu d'une branche change.
 *
 * Ce que fait le script, et rien d'autre : télécharge le GLB, VÉRIFIE son empreinte quand elle est
 * déjà connue (une empreinte différente = refus), recopie les octets TELS QUELS (aucune
 * transformation : le fichier du site est celui de la NASA, empreinte comprise) et écrit
 * `src/registry/craft/files.json` (empreinte, taille, triangles, matériaux). Le fichier est
 * compressé en Draco ; il est décodé au chargement (`ui/craftInspector`, décodeur JavaScript de
 * three, sans WebAssembly : la politique de sécurité du site ne déclare pas `wasm-unsafe-eval`).
 *
 * Usage : node scripts/import-craft-models.mjs [--check]
 *   sans option : télécharge, vérifie, écrit public/assets/models/craft/*.glb et le manifeste ;
 *   --check     : relit les fichiers écrits et refuse toute dérive d'empreinte.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(root, 'public/assets/models/craft');
const MANIFEST = path.join(root, 'src/registry/craft/files.json');
/** Le commit de `nasa/NASA-3D-Resources` lu le 2026-11-23 (dernier commit de la branche master). */
const REPO_COMMIT = '11ebb4ee043715aefbba6aeec8a61746fad67fa7';

/** id du modèle -> dossier du dépôt NASA (le fichier porte le même nom). */
const TARGETS = {
  'iss-b': 'International Space Station (ISS) (B)',
  'jwst-b': 'James Webb Space Telescope (B)',
  'juno-b': 'Juno (B)',
  'voyager-a': 'Voyager Probe (A)',
  'cassini-huygens-a': 'Cassini-Huygens (A)',
  'hubble-a': 'Hubble Space Telescope (A)',
  terra: 'Terra',
  'aqua-b': 'Aqua (B)',
  'parker-solar-probe': 'Parker Solar Probe',
  rosetta: 'Rosetta',
  'osiris-rex': [
    'Origins, Spectral Interpretation, Resource Identification, and Security - Regolith Explorer (OSIRIS-REx)',
    'OSIRIS-REx',
  ],
  dawn: 'Dawn',
  galileo: 'Galileo',
  messenger:
    'MErcury Surface, Space ENvironment, GEochemistry, and Ranging (MESSENGER)',
  'near-shoemaker': 'NEAR Shoemaker',
  stardust: 'Stardust',
  // La deuxième vague (2026-12-31) : même dépôt, même commit. Entre deux versions d'un engin, celle qui se lit le mieux à l'écran.
  'pioneer-10': 'Pioneer 10',
  ulysses: 'Ulysses',
  // Sans l'impacteur, parti s'écraser sur Tempel 1 le 4 juillet 2005 : l'engin de tout le reste du vol.
  'deep-impact': ['Deep Impact (EPOXI)', 'EPOXI (without impactor)'],
  'deep-space-1': 'Deep Space 1',
  clementine: 'Clementine',
  ladee: 'Lunar Atmosphere and Dust Environment Explorer (LADEE)',
  lro: 'Lunar Reconnaissance Orbiter (A)',
  mro: 'Mars Reconnaissance Orbiter (MRO) (C)',
  'mars-odyssey': 'Mars Odyssey',
  spitzer: 'Spitzer Space Telescope',
  chandra: 'Chandra X-ray Observatory',
  kepler: 'Kepler (A)',
  tess: 'Transiting Exoplanet Survey Satellite (TESS) (A)',
  roman: 'Nancy Grace Roman Space Telescope (A)',
  stereo: 'Solar TErrestrial RElations Observatory (STEREO)',
  soho: 'Solar and Heliospheric Observatory',
  sdo: 'Solar Dynamics Observatory',
  mms: 'Magnetospheric Multiscale (MMS) (B)',
  themis:
    'Time History of Events and Macroscale Interactions During Substorms (THEMIS)',
  wind: 'Wind',
  ace: 'Advanced Composition Explorer',
  dscovr: 'Deep Space Climate Observatory (DSCOVR) (Triana)',
  wmap: 'Wilkinson Microwave Anisotropy Probe (WMAP)',
};

/**
 * Les modèles qui ne sont PAS dans le dépôt GitHub (GAL-OBJECT-IMMERSION-002) : ceux que la NASA publie sur
 * `science.nasa.gov/3d-resources` (crédit « NASA Visualization Technology Applications and Development »,
 * la même collection). Pas de commit à épingler : la source est le fichier de `assets.science.nasa.gov`, lu
 * à la date `retrieved` et SCELLÉ par son empreinte (une empreinte différente à la relecture = refus).
 * Un engin sans entrée ici ni dans `TARGETS` n'a PAS de modèle libre de droits établi : la fiche le dit.
 */
const RETRIEVED = '2026-11-24';
const EXTERNAL = {
  'new-horizons': {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/n/New_Horizons.glb',
    page: 'https://science.nasa.gov/resource/new-horizons-3d-model/',
    credit: 'NASA Visualization Technology Applications and Development (VTAD)',
  },
  'exomars-tgo': {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/t/TGO.glb',
    page: 'https://science.nasa.gov/resource/trace-gas-orbiter-3d-model/',
    credit: 'NASA Visualization Technology Applications and Development (VTAD)',
  },
  marco: {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/m/MarCO.glb',
    page: 'https://science.nasa.gov/resource/marco-3d-model/',
    credit: 'NASA Visualization Technology Applications and Development (VTAD)',
    retrieved: '2026-12-31',
  },
};
const EXTERNAL_REPOSITORY = 'science.nasa.gov/3d-resources';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Les blocs que `craft-standalone.mjs` et `craft-lean.mjs` ont écrits, gardés tant que l'original n'a pas changé. */
const derivedBlocks = (known) => ({
  ...(known?.lean ? { lean: known.lean } : {}),
  ...(known?.standalone ? { standalone: known.standalone } : {}),
});

function sourceUrl(target) {
  const [folder, file] = Array.isArray(target) ? target : [target, target];
  return `https://raw.githubusercontent.com/nasa/NASA-3D-Resources/${REPO_COMMIT}/3D%20Models/${encodeURIComponent(folder)}/${encodeURIComponent(file)}.glb`;
}

function describe(bytes) {
  const b = Buffer.from(bytes);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('pas un GLB');
  const json = JSON.parse(
    b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')
  );
  let triangles = 0;
  for (const mesh of json.meshes ?? [])
    for (const prim of mesh.primitives)
      triangles +=
        (prim.indices !== undefined
          ? json.accessors[prim.indices].count
          : json.accessors[prim.attributes.POSITION].count) / 3;
  return {
    triangles,
    meshes: json.meshes?.length ?? 0,
    materials: json.materials?.length ?? 0,
    images: json.images?.length ?? 0,
    extensions: json.extensionsUsed ?? [],
  };
}

async function main() {
  const check = process.argv.includes('--check');
  const manifest = {};
  if (check) {
    const recorded = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    let bad = 0;
    for (const [id, entry] of Object.entries(recorded.files)) {
      const file = path.join(OUT_DIR, `${id}.glb`);
      const actual = fs.existsSync(file) ? sha256(fs.readFileSync(file)) : '';
      if (actual !== entry.sha256) {
        console.error(`DÉRIVE : ${id}`);
        bad++;
      }
    }
    if (bad) process.exit(1);
    console.log(`${Object.keys(recorded.files).length} modèles identiques.`);
    return;
  }
  const known = fs.existsSync(MANIFEST)
    ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
    : null;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [id, target] of Object.entries(TARGETS)) {
    const url = sourceUrl(target);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} : ${url}`);
    const source = Buffer.from(await res.arrayBuffer());
    // Le commit est épinglé : une empreinte qui change malgré lui n'est pas une mise à jour, c'est un défaut.
    if (known?.files[id] && known.files[id].sha256 !== sha256(source))
      throw new Error(`${id} : l'empreinte du commit épinglé a changé`);
    fs.writeFileSync(path.join(OUT_DIR, `${id}.glb`), source);
    manifest[id] = {
      sourceUrl: url,
      bytes: source.length,
      sha256: sha256(source),
      ...describe(source),
      ...derivedBlocks(known?.files[id]),
    };
    console.log(
      `${id}: ${source.length} o, ${manifest[id].triangles} triangles`
    );
  }
  for (const [id, source] of Object.entries(EXTERNAL)) {
    const res = await fetch(source.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} : ${source.url}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (known?.files[id] && known.files[id].sha256 !== sha256(bytes))
      throw new Error(`${id} : l'empreinte du fichier scellé a changé`);
    fs.writeFileSync(path.join(OUT_DIR, `${id}.glb`), bytes);
    manifest[id] = {
      sourceUrl: source.url,
      repository: EXTERNAL_REPOSITORY,
      sourcePage: source.page,
      credit: source.credit,
      retrieved: known?.files[id]?.retrieved ?? source.retrieved ?? RETRIEVED,
      bytes: bytes.length,
      sha256: sha256(bytes),
      ...describe(bytes),
      ...derivedBlocks(known?.files[id]),
    };
    console.log(
      `${id}: ${bytes.length} o, ${manifest[id].triangles} triangles`
    );
  }
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(
    MANIFEST,
    JSON.stringify(
      {
        repository: 'nasa/NASA-3D-Resources',
        commit: REPO_COMMIT,
        files: manifest,
      },
      null,
      2
    ) + '\n'
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
