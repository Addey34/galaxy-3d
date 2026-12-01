/**
 * Horloge de simulation avec gestion du time-travel et de la vitesse.
 *
 * L'horloge tourne toujours en temps réel (les deux modes Éducatif et Explo
 * partagent cet axe temporel) :
 *     simDate = baseRealTime + offsetMs + (now - baseRealTime) × timeScale
 *
 *   timeScale=1 → temps réel (planètes à leur vraie position maintenant)
 *   timeScale=3 → 3× plus rapide que le temps réel
 *
 * Toutes les méthodes de navigation (addDays…) partent de la date SIMULÉE
 * actuelle pour éviter les sauts quand timeScale > 1.
 */

const MS_PER_DAY = 86_400_000;

export class SimulationClock {
  private _date: Date = new Date();

  // Invariant (l'horloge tourne toujours ainsi, quel que soit le mode educ/explo) :
  //   simDate = _baseRealTime + _offsetMs + (now - _baseRealTime) × _timeScale
  private _baseRealTime = Date.now();
  private _offsetMs = 0;
  private _timeScale = 1;

  syncToRealTime(now: number = Date.now()): void {
    this._date = new Date(
      this._baseRealTime +
        this._offsetMs +
        (now - this._baseRealTime) * this._timeScale
    );
  }

  /**
   * Change la vitesse de simulation, sans saut de date et SANS PERDRE de temps.
   *
   * Le temps réel écoulé depuis la dernière image compte à l'ancienne vitesse : l'ancrage part
   * de l'instant simulé de MAINTENANT, pas de la date de la dernière image. Repartir de celle-ci
   * jetait cet intervalle à chaque appel, et le plafond de débit (`ui/playback`) réaffirme la
   * vitesse plusieurs fois par seconde : mesuré le 2026-11-29 sous frein CPU, l'horloge tournait
   * 1,3 à 2,2 % trop lentement (× 6), environ 5 % à × 20.
   *
   * `date` ne bouge pas ici : elle n'avance qu'à la synchronisation d'une image, la seule que la
   * garde des éphémérides (D3) vérifie. Une horloge en PAUSE se reprend par `holdAt(date)`.
   */
  setTimeScale(scale: number): void {
    // Une seule lecture du temps réel : une seconde lecture laisse passer des millisecondes,
    // multipliées par la vitesse (8,8 h simulées pour une seule à un an par seconde).
    const now = Date.now();
    const simulatedNow =
      this._baseRealTime +
      this._offsetMs +
      (now - this._baseRealTime) * this._timeScale;
    this._offsetMs = simulatedNow - now;
    this._baseRealTime = now;
    this._timeScale = scale;
  }

  /**
   * Fige la date simulée sur cette valeur, sans dette : la suite repart d'ELLE, et le temps réel
   * écoulé avant l'appel est oublié.
   *
   * Deux usages : la décision D3 du lot 17 (l'horloge n'avance pas sur des données qui ne sont
   * pas arrivées) et la reprise après une pause. Sans ce ré-ancrage, la reprise rattraperait
   * d'un coup le temps réel écoulé, multiplié par la vitesse : exactement le saut interdit.
   */
  holdAt(date: Date): void {
    const now = Date.now();
    this._date = new Date(date);
    this._offsetMs = this._date.getTime() - now;
    this._baseRealTime = now;
  }

  // ── Navigation temporelle ─────────────────────────────────────────────────

  /** Déplace la date simulée vers une cible en recalculant l'offset. */
  private _jumpTo(target: Date): void {
    const now = Date.now();
    const realElapsed = now - this._baseRealTime;
    // target = baseRealTime + newOffset + realElapsed * timeScale
    this._offsetMs =
      target.getTime() - this._baseRealTime - realElapsed * this._timeScale;
    this.syncToRealTime(now);
  }

  addDays(days: number): void {
    this._jumpTo(new Date(this._date.getTime() + days * MS_PER_DAY));
  }

  addHours(hours: number): void {
    this._jumpTo(new Date(this._date.getTime() + hours * 3_600_000));
  }

  resetOffset(): void {
    const now = Date.now();
    this._baseRealTime = now;
    this._offsetMs = 0;
    this.syncToRealTime(now);
  }

  // ── Getters ───────────────────────────────────────────────────────────────

  get date(): Date {
    return this._date;
  }
  get offsetDays(): number {
    return this._offsetMs / MS_PER_DAY;
  }
  get timeScale(): number {
    return this._timeScale;
  }
}
