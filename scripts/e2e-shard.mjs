#!/usr/bin/env node
/* global console, process */
/**
 * QUELS FICHIERS e2e TOURNENT SUR QUELLE MACHINE (2026-10-13).
 *
 * `playwright test --shard=i/N` coupe la suite en tranches CONTIGUËS de même NOMBRE de tests, en
 * gardant chaque fichier entier (`fullyParallel: false`). Or les tests ne pèsent pas pareil : un
 * scénario de Titan dure 2,5 min, un test d'accessibilité 5 s, et l'ordre alphabétique groupe les
 * fichiers lourds (`temporal`, `textureLoadState`, `titan`, `tourPlayer`). Mesuré le 2026-10-13
 * (run `38430483193`) : à douze machines, un shard tenait 24,0 min de tests réels sur un EPYC 7763
 * quand un autre en tenait 3,8. Ajouter une machine déplaçait la frontière sans rien régler.
 *
 * Ce script répartit donc les FICHIERS selon leur durée MESURÉE (`e2e/durations.json`, écrit par
 * `scripts/e2e-durations.mjs` depuis des runs de CI), le plus long d'abord sur la machine la
 * moins chargée, puis rééquilibre la plus chargée (`rebalance`, GAL-UNIVERSE-CONTINUITY-001). Un
 * fichier sans mesure prend la durée MÉDIANE (un filet : la garde exige une entrée par spec,
 * mesurée ou estimée par `pnpm e2e:durations --estimate`) ; la garde `src/config/e2eShards.test.ts` exige que chaque fichier soit placé une fois et
 * une seule. Le parallélisme ne change pas : un worker par machine, le même WebGL logiciel.
 *
 *   node scripts/e2e-shard.mjs <i> <N>   → la liste des fichiers du shard i (1-based) sur N
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
export const DURATIONS_PATH = resolve(ROOT, 'e2e/durations.json');

/** Les specs de la suite e2e, comme `playwright.config.ts` les voit (`built-*` et `device-*` à part). */
export function e2eSpecFiles(root = ROOT) {
  return readdirSync(resolve(root, 'e2e'))
    .filter(
      (name) =>
        name.endsWith('.spec.ts') &&
        !name.startsWith('built-') &&
        !name.startsWith('device-')
    )
    .map((name) => `e2e/${name}`)
    .sort();
}

/**
 * Reprend des secondes à la machine la plus chargée, tant que c'est possible : on lui retire un
 * fichier (donné à une autre machine) ou on l'échange contre un plus court, et l'on garde le geste
 * qui laisse le plus petit maximum entre les deux machines touchées. Chaque geste fait baisser la
 * machine la plus chargée sans qu'aucune autre ne la dépasse, donc la boucle s'arrête. Mesuré le
 * 2026-12-11 sur les durées enregistrées (16 machines) : « le plus long d'abord » seul laissait le
 * pire shard à 6,3 s au-dessus de la moyenne ; après ce passage, à moins d'une demi-seconde.
 * Déterministe (premier meilleur geste dans l'ordre des machines et des fichiers).
 */
function rebalance(shards, weight) {
  for (;;) {
    let source = shards[0];
    for (const shard of shards)
      if (shard.seconds > source.seconds) source = shard;
    let best = null;
    for (const target of shards) {
      if (target === source) continue;
      for (const given of source.files)
        for (const taken of [null, ...target.files]) {
          const moved = weight(given) - (taken ? weight(taken) : 0);
          const peak = Math.max(source.seconds - moved, target.seconds + moved);
          // La marge de 1e-9 écarte un « gain » qui ne serait qu'un arrondi de virgule flottante.
          if (peak < (best?.peak ?? source.seconds) - 1e-9)
            best = { target, given, taken, moved, peak };
        }
    }
    if (!best) return shards;
    const { target, given, taken, moved } = best;
    source.files.splice(source.files.indexOf(given), 1);
    target.files.push(given);
    if (taken) {
      target.files.splice(target.files.indexOf(taken), 1);
      source.files.push(taken);
    }
    source.seconds -= moved;
    target.seconds += moved;
  }
}

/**
 * Répartition « le plus long d'abord, sur le moins chargé » : chaque fichier va à la machine dont
 * le total est le plus petit au moment où on le place ; `rebalance` reprend ensuite ce que ce
 * placement glouton laisse sur la plus chargée. Déterministe (égalités départagées par le nom du
 * fichier, puis par le numéro de machine).
 */
export function assignShards(files, seconds, total) {
  if (!(total >= 1)) throw new Error(`nombre de machines invalide : ${total}`);
  const known = files.map((f) => seconds[f]).filter((s) => s > 0);
  const sorted = [...known].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 60;
  const weight = (f) => (seconds[f] > 0 ? seconds[f] : median);
  const shards = Array.from({ length: total }, () => ({
    files: [],
    seconds: 0,
  }));
  const order = [...files].sort(
    (a, b) => weight(b) - weight(a) || a.localeCompare(b)
  );
  for (const file of order) {
    let target = shards[0];
    for (const shard of shards)
      if (shard.seconds < target.seconds) target = shard;
    target.files.push(file);
    target.seconds += weight(file);
  }
  rebalance(shards, weight);
  for (const shard of shards) shard.files.sort();
  return shards;
}

/** Les specs sans durée enregistrée (mesurée ou estimée) : la garde de `e2eShards.test.ts` n'en tolère aucun. */
/** LE plan nominal : même appel pour le shard, la porte de publication et les tests (une seule lecture des durées). */
export function nominalPlan(total, root = ROOT) {
  const doc = readDurations(resolve(root, 'e2e/durations.json'));
  return assignShards(e2eSpecFiles(root), doc.seconds, total);
}

export function unmeasuredFiles(files, seconds) {
  return files.filter((f) => !(seconds[f] > 0));
}

export function readDurations(path = DURATIONS_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const current = Number(process.argv[2]);
  const total = Number(process.argv[3]);
  if (!(current >= 1 && current <= total)) {
    console.error('usage : node scripts/e2e-shard.mjs <i> <N>   (1 ≤ i ≤ N)');
    process.exit(2);
  }
  const shards = nominalPlan(total);
  const shard = shards[current - 1];
  if (shard.files.length === 0) {
    console.error(
      `shard ${current}/${total} vide : trop de machines pour la suite`
    );
    process.exit(1);
  }
  process.stdout.write(shard.files.join(' ') + '\n');
}
