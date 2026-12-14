/**
 * LA CAPACITÉ RÉELLE DU NAVIGATEUR À DÉCODER LE WEBP (GAL-SPACECRAFT-ASSET-EXCELLENCE-002).
 *
 * Les variantes légères des modèles d'engins (`registry/craft/files.json`, bloc `lean`) exigent `EXT_texture_webp` : un
 * navigateur qui ne décode pas le WebP les afficherait sans texture, ou pas du tout. Safari 14 le décode sur macOS Big Sur et
 * iOS 14, pas sur les macOS antérieurs : le numéro de version ne dit donc rien de fiable, et le user-agent encore moins. On
 * FAIT DÉCODER trois images minuscules (1 x 1) à une balise image, la voie exacte que prennent les textures embarquées :
 * avec perte, sans perte, avec transparence. Les trois doivent charger, avec leurs dimensions, pour que la variante soit permise.
 *
 * Pur autant que possible : l'environnement (fabrique d'image, minuterie) est injecté. Jamais appelé au démarrage : le
 * premier chargement d'un modèle d'engin le demande, une fois par session (résultat mémorisé).
 */

export type WebpFeature = 'lossy' | 'lossless' | 'alpha';

/** Échantillons de la FAQ WebP de Google (1 x 1) ; un test les décode et confronte leur nature à leur nom. */
export const WEBP_SAMPLES: Readonly<Record<WebpFeature, string>> = {
  lossy: 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA',
  lossless: 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
  alpha:
    'UklGRkoAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAwAAAARBxAR/Q9ERP8DAABWUDggGAAAABQBAJ0BKgEAAQAAAP4AAA3AAP7mtQAAAA==',
};

export interface WebpSupport {
  /** Vrai seulement si les trois échantillons ont chargé. */
  readonly supported: boolean;
  readonly features: Readonly<Record<WebpFeature, boolean>>;
}

/** Ce que le sondage lit d'une image : la partie de `HTMLImageElement` qu'il utilise. */
export interface ProbeImage {
  onload: (() => void) | null;
  onerror: (() => void) | null;
  src: string;
  readonly width: number;
  readonly height: number;
}

export interface ProbeEnvironment {
  makeImage(): ProbeImage | null;
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Borne du sondage : un décodeur qui ne répond pas est un décodeur absent. */
export const WEBP_PROBE_TIMEOUT_MS = 2_000;

function browserEnvironment(): ProbeEnvironment {
  return {
    makeImage: () =>
      typeof Image === 'function' ? (new Image() as ProbeImage) : null,
    setTimeout: (handler, ms) => setTimeout(handler, ms),
    clearTimeout: (handle) => clearTimeout(handle as number),
  };
}

function probeOne(
  env: ProbeEnvironment,
  feature: WebpFeature,
  timeoutMs: number
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const image = env.makeImage();
    if (!image) {
      resolve(false);
      return;
    }
    let done = false;
    const finish = (value: boolean): void => {
      if (done) return;
      done = true;
      env.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };
    const timer = env.setTimeout(() => finish(false), timeoutMs);
    image.onload = () => finish(image.width === 1 && image.height === 1);
    image.onerror = () => finish(false);
    try {
      image.src = `data:image/webp;base64,${WEBP_SAMPLES[feature]}`;
    } catch {
      finish(false);
    }
  });
}

/** Sonde le navigateur : ne rejette jamais, rend toujours un verdict. */
export async function probeWebp(
  env: ProbeEnvironment = browserEnvironment(),
  timeoutMs: number = WEBP_PROBE_TIMEOUT_MS
): Promise<WebpSupport> {
  const [lossy, lossless, alpha] = await Promise.all(
    (['lossy', 'lossless', 'alpha'] as const).map((f) =>
      probeOne(env, f, timeoutMs)
    )
  );
  return {
    supported: lossy && lossless && alpha,
    features: { lossy, lossless, alpha },
  };
}

let cached: Promise<WebpSupport> | null = null;

/** Le verdict de CETTE session, calculé au premier appel puis mémorisé. */
export function webpSupport(): Promise<WebpSupport> {
  cached ??= probeWebp();
  return cached;
}

/** Oublie le verdict mémorisé (tests). */
export function resetWebpSupport(): void {
  cached = null;
}
