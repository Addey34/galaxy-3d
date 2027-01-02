/** UNE IMAGE QUI PORTE DES MESURES (lots 73 et 74), un octet par case : ses octets, relus tels qu'ils ont été écrits. */
export async function greyBytes(
  blob: Blob,
  {
    columns,
    rows,
    count,
    mean,
  }: { columns: number; rows: number; count: number; mean: number }
): Promise<Uint8Array> {
  const image = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const { width, height } = image;
  if (width !== columns || height !== rows * count)
    throw new Error('mesures : image inattendue');
  const canvas = document.createElement('canvas');
  const bytes = new Uint8Array(width * height);
  // Carte par carte : l'image entière dépasse ce qu'un téléphone accepte de peindre d'un coup.
  canvas.width = width;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let sum = 0;
  for (let k = 0; k < count; k++) {
    ctx.clearRect(0, 0, width, rows);
    ctx.drawImage(image, 0, -k * rows);
    const { data } = ctx.getImageData(0, 0, width, rows);
    const from = k * width * rows;
    for (let i = 0; i < width * rows; i++)
      sum += bytes[from + i] = data[i * 4]!;
  }
  image.close();
  // Un navigateur réglé contre le pistage brouille ce qu'on relit d'un canevas : mieux vaut pas de carte qu'une carte fausse.
  if (Math.abs(sum / bytes.length - mean) > 1)
    throw new Error('mesures : ce navigateur brouille les images relues');
  return bytes;
}
