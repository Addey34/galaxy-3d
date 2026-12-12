/**
 * L'ÉTAT DE CHAQUE FOURNISSEUR DE TUILES (GAL-SURFACE-STREAMING-RESILIENCE-001). Pur, l'horloge est à l'appelant.
 *
 * Les places de chargement du moteur sont PARTAGÉES entre les sources (mosaïque annuelle, image du jour, orthophoto
 * régionale). Un hôte qui se tait ne doit pas les garder toutes : après un silence constaté (une échéance), il n'a
 * plus droit qu'au tiers des places jusqu'à sa prochaine réponse, et ses délais suivants s'allongent
 * (`core/loadDeadline`). Toute réponse HTTP, même une erreur, prouve qu'il parle : le compte repart de zéro.
 *
 * Un `Retry-After` retient l'hôte entier jusqu'à l'échéance qu'il a demandée.
 */

/** L'hôte d'une adresse ou d'un gabarit d'adresse ; l'entrée telle quelle si elle n'en a pas. */
export function providerOf(template: string): string {
  return /^[a-z]+:\/\/([^/?#]+)/i.exec(template)?.[1] ?? template;
}

/** Part des places laissée à un hôte muet : assez pour voir qu'il répond de nouveau. */
export function slotsForSilent(maxSlots: number): number {
  return Math.max(1, Math.floor(maxSlots / 3));
}

interface State {
  silences: number;
  /** Instant du dernier silence compté : les requêtes parties AVANT lui ne le recomptent pas. */
  countedAt: number;
  holdUntil: number;
}

export class ProviderHealth {
  private readonly _states = new Map<string, State>();

  private _state(provider: string): State {
    let state = this._states.get(provider);
    if (!state) {
      state = { silences: 0, countedAt: -Infinity, holdUntil: -Infinity };
      this._states.set(provider, state);
    }
    return state;
  }

  silences(provider: string): number {
    return this._states.get(provider)?.silences ?? 0;
  }

  /**
   * Une requête partie à `startedAt` a expiré. Les six requêtes d'une même vague expirent ensemble : elles ne
   * comptent qu'UNE fois, sans quoi un seul incident porterait les délais au plafond.
   */
  silent(provider: string, startedAt: number, now: number): void {
    const state = this._state(provider);
    if (startedAt < state.countedAt) return;
    state.silences += 1;
    state.countedAt = now;
  }

  /** L'hôte a répondu quelque chose. Un `Retry-After` en cours, lui, court jusqu'à son terme. */
  answered(provider: string): void {
    const state = this._states.get(provider);
    if (state) state.silences = 0;
  }

  hold(provider: string, until: number): void {
    const state = this._state(provider);
    state.holdUntil = Math.max(state.holdUntil, until);
  }

  held(provider: string, now: number): boolean {
    return now < (this._states.get(provider)?.holdUntil ?? -Infinity);
  }

  /** Places que cet hôte peut occuper à la fois, sur `maxSlots`. */
  slots(provider: string, maxSlots: number): number {
    return this.silences(provider) > 0 ? slotsForSilent(maxSlots) : maxSlots;
  }
}
