/**
 * Bascule de mode Éducatif ↔ Exploration (#mode-controls .mode-btn).
 *
 * Lance la transition animée des positions et tailles entre les deux échelles. Un monde choisi garde
 * sa taille à l'écran (`CameraSystem.transitionScaleMode`) ; la vue d'ensemble ne bouge pas. Respecte prefers-reduced-motion : bascule
 * instantanée si l'utilisateur le demande.
 * Le bouton Explo actif déclenche aussi le HUD « Voyage spatial » via `onModeChange`.
 */
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import { prefersReducedMotion } from '@/utils/reducedMotion';

export interface ModeSwitcher {
  setMode(mode: 'educ' | 'explo'): void;
  getMode(): 'educ' | 'explo';
}

export function setupModeSwitcher(
  om: OrbitalMechanics,
  camera: CameraSystem,
  onModeChange?: (mode: 'educ' | 'explo') => void
): ModeSwitcher {
  const modeBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#mode-controls .mode-btn')
  );
  modeBtns.forEach((btn) =>
    btn.setAttribute(
      'aria-pressed',
      String(btn.classList.contains('is-active'))
    )
  );
  const setMode = (mode: 'educ' | 'explo'): void => {
    const btn = modeBtns.find(
      (candidate) => candidate.dataset['mode'] === mode
    );
    if (!btn || btn.disabled || btn.classList.contains('is-active')) return;
    const isExplo = mode === 'explo';
    modeBtns.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.body.classList.toggle('is-explo-mode', isExplo);
    camera.transitionScaleMode(mode);
    om.setMode(mode, !prefersReducedMotion());
    onModeChange?.(mode);
  };
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () =>
      setMode(btn.dataset['mode'] === 'explo' ? 'explo' : 'educ')
    );
  });
  return {
    setMode,
    getMode: () =>
      modeBtns.find((btn) => btn.classList.contains('is-active'))?.dataset[
        'mode'
      ] === 'explo'
        ? 'explo'
        : 'educ',
  };
}
