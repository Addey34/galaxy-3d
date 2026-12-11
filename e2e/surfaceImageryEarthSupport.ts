import { type Page, expect } from '@playwright/test';
import { openSettingsTab } from './settingsTab';

/**
 * CE QUE PARTAGENT LES TROIS FICHIERS DE L'IMAGERIE DE LA TERRE (`surfaceImageryEarth.spec.ts` :
 * fonds statiques et relief ; `surfaceImageryEarthSentinel.spec.ts` : Sentinel-2 ;
 * `surfaceImageryEarthViirs.spec.ts` : l'image du jour). Un seul fichier de 11 scénarios pesait
 * 21,9 min mesurées sur un EPYC 7763, plus qu'aucun nombre de machines ne pouvait répartir
 * (GAL-UNIVERSE-CONTINUITY-001) : la répartition de la CI se fait par FICHIER. Aucun scénario ne
 * dépend d'un autre : chacun démarre sa page et pose ses routes.
 */

/**
 * Une tuile de relief du service de données : en-tête exact (le décodeur refuse une tuile dont
 * l'en-tête ne nomme pas l'indice demandé) et altitude uniforme.
 */
export function flatHeightTile(
  level: number,
  row: number,
  column: number,
  metres = 0
): Buffer {
  const samples = 257;
  const bytes = Buffer.alloc(32 + samples * samples * 2);
  bytes.fill(0);
  bytes.write('GXHT', 0, 'latin1');
  bytes.writeUInt16LE(1, 4);
  bytes.writeUInt16LE(32, 6);
  bytes.writeUInt16LE(level, 8);
  bytes.writeUInt16LE(row, 10);
  bytes.writeUInt16LE(column, 12);
  bytes.writeUInt16LE(samples, 14);
  bytes.writeDoubleLE(1, 16);
  bytes.writeDoubleLE(0, 24);
  for (let i = 0; i < samples * samples; i += 1)
    bytes.writeInt16LE(metres, 32 + i * 2);
  return bytes;
}

/** Choisit le fond de la Terre par le panneau, comme un visiteur, puis le referme. */
export async function chooseEarthBase(
  page: Page,
  choice: string
): Promise<void> {
  await page.locator('#settings-trigger').click();
  await openSettingsTab(page, 'image');
  const select = page.locator('#surface-earth-base');
  await expect(select).toBeVisible();
  await select.selectOption(choice);
  await page.keyboard.press('Escape');
  await expect(page.locator('#orbit-options')).toBeHidden();
}
