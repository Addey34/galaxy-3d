/* global process */
/**
 * LE MANIFESTE DES ÉPHÉMÉRIDES QUE LE DÉMARRAGE DEMANDE, dérivé du manifeste complet.
 *
 * `public/assets/ephemerides/manifest.json` reste le propriétaire : tous les outils et les tests le lisent. Mais il grandit d'environ
 * 300 octets par monde et il est demandé à CHAQUE démarrage. `startup/manifest.json` en est la copie sans les mondes tardifs
 * (`"startup": false` dans leur fiche) et sans indentation ; un monde tardif reçoit son entrée dans son paquet
 * (`src/build/worldsPlugin.ts`). Le dossier est à part pour que le serveur de données lui applique la règle de cache qu'il
 * applique déjà à tout `manifest.json`.
 *
 * Trois outils réécrivent le manifeste complet (`generate-horizons-ephemerides.mjs`, `compute-reflex-factor.mjs`,
 * `publish-oblateness.mjs`) : tous appellent `refreshStartupManifest`. `src/config/ephemerisManifest.test.ts` compare les deux fichiers.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const STARTUP_MANIFEST = 'startup/manifest.json';

/** Les mondes et les sondes tardifs, lus dans les fiches. */
export function lateWorldIds(root = ROOT) {
  return new Set(
    ['src/registry/entities', 'src/registry/spacecraft'].flatMap((path) => {
      const dir = join(root, path);
      return readdirSync(dir)
        .filter((name) => name.endsWith('.json') && name !== 'order.json')
        .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')))
        .filter((record) => record.startup === false)
        .map((record) => record.id);
    })
  );
}

/**
 * Le monde tardif dont une entrée dépend, ou `null` : la sienne, celle d'un de ses segments, ou celle d'une sonde suivie depuis lui.
 */
export function lateOwner(name, entry, late) {
  for (const id of [name, entry.segmentOf, entry.center])
    if (id !== undefined && late.has(id)) return id;
  return null;
}

export function startupManifest(manifest, late) {
  return {
    ...manifest,
    bodies: Object.fromEntries(
      Object.entries(manifest.bodies).filter(
        ([name, entry]) => lateOwner(name, entry, late) === null
      )
    ),
  };
}

/** Redérive `startup/manifest.json` depuis le manifeste complet du dossier. À appeler après TOUTE écriture de celui-ci. */
export function refreshStartupManifest(
  directory = join(ROOT, 'public/assets/ephemerides'),
  late = lateWorldIds()
) {
  const manifest = JSON.parse(
    readFileSync(join(directory, 'manifest.json'), 'utf8')
  );
  const startup = join(directory, STARTUP_MANIFEST);
  mkdirSync(dirname(startup), { recursive: true });
  writeFileSync(
    startup,
    `${JSON.stringify(startupManifest(manifest, late))}\n`
  );
}

// Lancé seul : à faire quand une fiche entre au démarrage ou en sort.
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url))
  refreshStartupManifest();
