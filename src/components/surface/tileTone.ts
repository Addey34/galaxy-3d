/**
 * LA CLARTÉ D'UN CARREAU (lot 44) : la moyenne LINÉAIRE de son image, 0 à 1. L'exposition s'ouvre pour le sol que l'on
 * regarde de près (`core/adaptiveExposure.nearGroundExposure`) : les mers de la Lune sont huit fois plus sombres que ses hautes terres
 * dans la mosaïque. `null` sans contexte 2D, ou quand l'image ne se relit pas.
 */
const SIDE = 8;
let context:
  OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;

export function meanLinear(rgba: ArrayLike<number>): number {
  const linear = (byte: number): number => {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  let sum = 0;
  for (let i = 0; i < rgba.length; i += 4)
    sum +=
      0.2126 * linear(rgba[i]!) +
      0.7152 * linear(rgba[i + 1]!) +
      0.0722 * linear(rgba[i + 2]!);
  return rgba.length ? sum / (rgba.length / 4) : 0;
}

export function tileTone(image: ImageBitmap): number | null {
  try {
    if (!context) {
      if (typeof OffscreenCanvas !== 'undefined')
        context = new OffscreenCanvas(SIDE, SIDE).getContext('2d', {
          willReadFrequently: true,
        });
      else if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SIDE;
        context = canvas.getContext('2d', { willReadFrequently: true });
      }
    }
    if (!context) return null;
    context.drawImage(image, 0, 0, SIDE, SIDE);
    return meanLinear(context.getImageData(0, 0, SIDE, SIDE).data);
  } catch {
    return null;
  }
}
