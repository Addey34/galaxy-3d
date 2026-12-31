import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * LE JOB `Verify and build` EST LA PORTE DU DÉPLOIEMENT (GAL-CI-ROBUST-001, 2026-11-23).
 *
 * Son enveloppe est passée de 15 à 25 min, sur mesure (voir le commentaire de `ci.yml`) : cinq runs
 * sur soixante avaient été COUPÉS pendant les pages générées, sans un seul test rouge, dont un run
 * de `main`, donc un déploiement perdu. Élargir une enveloppe ne doit jamais élargir ce qui peut être
 * publié. Ce fichier garde donc ce qui fait la sûreté de la porte, lu dans le workflow :
 * l'ordre des étapes, leur nature bloquante, et le fait que seul un `push` sur `main` déploie.
 *
 * GAL-RELEASE-RELIABILITY-001 (axe D) : le déploiement n'est plus dans ce job. Il vit dans le job `publish`, derrière
 * `release-gate` (build ET seize shards). Ce job garde sa place de PORTE : tout ce qu'il contrôle est joué avant
 * l'étape qui prépare et dépose le dossier à publier, et il ne touche jamais à Cloudflare.
 *
 * Lot 33 (2026-12-31) : les pages générées ont leur propre job, `pages`, joué EN MÊME TEMPS (elles poussaient celui-ci à 22 min
 * sur 25). Il reconstruit le site, et la porte exige que son dossier soit, octet pour octet, celui de `verify`.
 */
const CI_YML = readFileSync(
  resolve(import.meta.dirname, '../../.github/workflows/ci.yml'),
  'utf-8'
);

const start = CI_YML.indexOf('\n  verify:');
const end = CI_YML.indexOf('\n  # LES PAGES GENEREES, SUR LEUR PROPRE MACHINE');
const VERIFY = CI_YML.slice(start, end);
const PAGES = CI_YML.slice(end, CI_YML.indexOf('\n  secret-scan:'));

/** Position d'une étape (par son nom ou sa commande) dans le job, ou -1. */
const at = (needle: string): number => VERIFY.indexOf(needle);

/** Le bloc d'une étape : de son marqueur jusqu'au marqueur d'étape suivant. */
function stepBlock(needle: string, job = VERIFY): string {
  const from = job.indexOf(needle);
  expect(from, `étape introuvable : ${needle}`).toBeGreaterThan(0);
  const rest = job.slice(from + needle.length);
  const next = rest.search(/\n {6}- (name|run|uses):/);
  return next < 0 ? rest : rest.slice(0, next);
}

const PUSH_MAIN =
  "github.event_name == 'push' && github.ref == 'refs/heads/main'";
const PUBLISH_START = CI_YML.indexOf('\n  publish:');
const PUBLISH = CI_YML.slice(PUBLISH_START);
/** Les étapes de `verify` qui préparent le dossier à publier (lecture et écriture locale, aucun déploiement). */
const PREPARE_STEPS = [
  '- name: Check heavy files are on their origin',
  '- name: Prepare the Cloudflare Pages output',
  '- name: Record the build provenance',
  '- name: Upload the qualified Pages build',
];
/** Les étapes de `publish` qui touchent la production : push sur `main` seulement. */
const DEPLOY_STEPS = [
  '- name: Deploy to Cloudflare Pages',
  '- name: Verify production serves this build',
];

function publishBlock(needle: string): string {
  const from = PUBLISH.indexOf(needle);
  expect(from, `étape introuvable : ${needle}`).toBeGreaterThan(0);
  const rest = PUBLISH.slice(from + needle.length);
  const next = rest.search(/\n {6}- (name|run|uses):/);
  return next < 0 ? rest : rest.slice(0, next);
}

describe('le job Verify and build, porte du déploiement', () => {
  it('le job est bien repéré dans le workflow', () => {
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(VERIFY).toContain('name: Verify and build');
  });

  it('chaque enveloppe tient le pire runner lent mesuré, et l’étape des pages a la sienne, plus courte', () => {
    const minutes = (job: string): number =>
      Number(/\n {4}timeout-minutes:\s*(\d+)/.exec(job)![1]);
    const step = Number(
      /timeout-minutes:\s*(\d+)/.exec(
        stepBlock('- name: Check the generated pages in a browser', PAGES)
      )![1]
    );
    // Pires totaux par étapes, runs 53001520028 et 52996696188 : 10 min pour `verify`, 15,5 pour `pages`.
    expect(minutes(VERIFY)).toBeGreaterThanOrEqual(15);
    expect(minutes(PAGES)).toBeGreaterThanOrEqual(20);
    // Une coupure ne doit pas pouvoir immobiliser la porte pendant des heures.
    expect(minutes(VERIFY)).toBeLessThanOrEqual(25);
    expect(minutes(PAGES)).toBeLessThanOrEqual(25);
    // L'étape garde son propre garde-fou, au-dessus du pire mesuré (11,6 min) et sous l'enveloppe du job.
    expect(step).toBeGreaterThanOrEqual(13);
    expect(step).toBeLessThan(minutes(PAGES));
  });

  it('teste le même site que celui que `verify` dépose : même construction, même empreinte', () => {
    const build = stepBlock('- run: pnpm build');
    expect(stepBlock('- run: pnpm build', PAGES).trim()).toContain(
      /env:\n[^#]*/.exec(build)![0].trim()
    );
    const fingerprint = 'verify-build-provenance.mjs write --dir dist-pages';
    expect(VERIFY).toContain(fingerprint);
    expect(PAGES).toContain(fingerprint);
    // Elles avancent ensemble : l'une n'attend pas l'autre.
    expect(PAGES).not.toMatch(/\n {4}needs:/);
    // L'empreinte vient APRÈS les tests : un dossier qui aurait échoué n'en a pas.
    expect(PAGES.indexOf(fingerprint)).toBeGreaterThan(
      PAGES.indexOf('run: pnpm test:pages')
    );
  });

  it('le budget et l’empreinte sont joués AVANT toute préparation du dossier à publier', () => {
    const order = [
      '- run: pnpm verify',
      '- run: pnpm build',
      '- name: Verify generated documents are unchanged',
      '- name: Verify the startup budget per family',
    ].map(at);
    for (const position of order) expect(position).toBeGreaterThan(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const step of PREPARE_STEPS)
      expect(at(step), step).toBeGreaterThan(Math.max(...order));
    // Rien ne se publie depuis CE job : le déploiement dépend de lui ET de la porte de publication.
    expect(VERIFY).not.toContain('Deploy to Cloudflare Pages');
    expect(PUBLISH).toMatch(/needs: \[verify, release-gate\]/);
  });

  it('aucune de ces étapes ne peut échouer sans arrêter le job', () => {
    expect(VERIFY + PAGES).not.toContain('continue-on-error');
    expect(
      stepBlock('- name: Check the generated pages in a browser', PAGES)
    ).toContain('run: pnpm test:pages');
  });

  it('seul un push sur main déploie : jamais un workflow_dispatch ni une pull request', () => {
    // La préparation peut se répéter sur un `workflow_dispatch` (répétition sans déploiement) : elle ne touche
    // ni à Cloudflare ni au jeton.
    for (const step of PREPARE_STEPS) {
      const block = stepBlock(step);
      expect(block, step).not.toMatch(/wrangler|CLOUDFLARE_API_TOKEN/);
      expect(block, step).toMatch(/if: .*push/);
    }
    for (const step of DEPLOY_STEPS) {
      const block = publishBlock(step);
      expect(block, step).toContain(`if: ${PUSH_MAIN}`);
      expect(block, step).not.toContain('workflow_dispatch');
    }
    // Aucune étape de `verify` ne touche à Cloudflare ni au jeton.
    expect((VERIFY + PAGES).replace(/^\s*#.*$/gm, '')).not.toMatch(
      /wrangler|CLOUDFLARE_API_TOKEN/
    );
    // Le jeton n'existe qu'à l'étape de déploiement du job `publish`.
    expect(publishBlock('- name: Deploy to Cloudflare Pages')).toContain(
      'secrets.CLOUDFLARE_API_TOKEN'
    );
    expect(CI_YML.split('secrets.CLOUDFLARE_API_TOKEN')).toHaveLength(2);
    expect(CI_YML).toMatch(/\npermissions:\n {2}contents: read\n/);
  });
});
