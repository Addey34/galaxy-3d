import type { Page } from '@playwright/test';

/**
 * LES ÉCHECS DE CHARGEMENT D'UN MODÈLE 3D (GAL-ENGINE-ADAPTIVE-001, AC3). Le Terra de la NASA réclamait deux
 * textures `.tga` que personne ne publie : en production, des 404 sur `/assets/models/Terra.fbm/` et
 * `GLTFLoader: Couldn't load texture` en console, que la suite ne regardait pas. Ce suiveur les regarde.
 *
 * Il ne juge PAS toute la console (`blockExternalNetwork` coupe exprès des services externes, ce qui
 * journalise des erreurs voulues) : seulement ce qui touche un modèle, trois choses distinctes.
 *   - une réponse d'un chemin de modèle ou de décodeur (`/assets/models/`, `/assets/draco/`) en erreur HTTP ;
 *   - une réponse de ces chemins qui est une PAGE HTML : `vite preview` rend la coquille en 200 pour un chemin
 *     inconnu (témoin documenté de `test:pages`), un fichier manquant y ressemble à un succès ;
 *   - une erreur de console du chargeur glTF, de Draco ou de three.
 * Un échec volontaire du test (route interrompue) s'écarte avec `ignore`.
 */
export interface ModelLoadFailures {
  /** Les échecs constatés depuis la création, un texte lisible par échec. */
  list(): string[];
}

const MODEL_PATH = /\/assets\/(models|draco)\//;
const LOADER_ERROR = /GLTFLoader|DRACOLoader|Couldn't load texture|THREE\./;

export function trackModelLoadFailures(
  page: Page,
  options: { ignore?: RegExp } = {}
): ModelLoadFailures {
  const failures: string[] = [];
  const skip = (text: string): boolean => options.ignore?.test(text) ?? false;
  page.on('response', (response) => {
    const url = response.url();
    if (!MODEL_PATH.test(new URL(url).pathname) || skip(url)) return;
    const type = response.headers()['content-type'] ?? '';
    if (response.status() >= 400)
      failures.push(`HTTP ${response.status()} ${url}`);
    else if (type.includes('text/html'))
      failures.push(`page HTML rendue pour un modèle (${url})`);
  });
  page.on('requestfailed', (request) => {
    const url = request.url();
    if (MODEL_PATH.test(new URL(url).pathname) && !skip(url))
      failures.push(`requête échouée ${url} : ${request.failure()?.errorText}`);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && LOADER_ERROR.test(text) && !skip(text))
      failures.push(`console : ${text.slice(0, 200)}`);
  });
  return { list: () => failures };
}
