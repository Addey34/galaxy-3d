/**
 * LES TERRES ET LEUR PAYS (lots 77 et 84) : le trait des côtes de Natural Earth coupé par des lignes, rendu en grille. Un octet par case, du sud au
 * nord : 0 la mer, 255 une terre sans code, sinon le rang du pays dans `countries`, plus un.
 */
/** Des côtes lointaines que Natural Earth range sous leur pays : leur code à elles, et leur cadre (sud, nord, ouest, est). */
const OVERSEAS = [
  ['GF', 2, 6, -55, -51],
  ['MQ', 14.2, 15, -61.4, -60.6],
  ['GP', 15.7, 16.7, -62, -60.9],
  ['RE', -21.6, -20.7, 55, 56],
  ['YT', -13.2, -12.5, 44.9, 45.4],
  ['IC', 27, 30, -19, -13],
  ['SJ', 70, 82, -10, 35],
];
const OWNERS = { IC: 'ES', SJ: 'NO' };

export function paintCountries(world, fineColumns, fineRows) {
  const countries = [];
  const fine = new Uint8Array(fineColumns * fineRows);
  for (const { properties, geometry } of world.features) {
    const code = [properties.ISO_A2_EH, properties.ISO_A2].find((value) =>
      /^[A-Z]{2}$/.test(value)
    );
    let index = 255;
    if (code) {
      if (!countries.includes(code)) countries.push(code);
      index = countries.indexOf(code) + 1;
    }
    const polygons =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const rings of polygons) {
      const lats = rings[0].map(([, lat]) => lat);
      const lons = rings[0].map(([lon]) => lon);
      const far = OVERSEAS.find(
        ([own, south, north, west, east]) =>
          code === (OWNERS[own] ?? 'FR') &&
          Math.min(...lats) > south &&
          Math.max(...lats) < north &&
          Math.min(...lons) > west &&
          Math.max(...lons) < east &&
          (own !== 'SJ' || Math.min(...lats) > 72 || Math.max(...lons) < 0)
      )?.[0];
      if (far && !countries.includes(far)) countries.push(far);
      const ink = far ? countries.indexOf(far) + 1 : index;
      const from = Math.max(
        0,
        Math.floor(((Math.min(...lats) + 90) * fineRows) / 180)
      );
      const to = Math.min(
        fineRows - 1,
        Math.ceil(((Math.max(...lats) + 90) * fineRows) / 180)
      );
      for (let r = from; r <= to; r++) {
        const lat = ((r + 0.5) * 180) / fineRows - 90;
        const cuts = [];
        for (const ring of rings)
          for (let i = 1; i < ring.length; i++) {
            const [x0, y0] = ring[i - 1];
            const [x1, y1] = ring[i];
            if (y0 > lat !== y1 > lat)
              cuts.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0));
          }
        cuts.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cuts.length; i += 2)
          for (
            let c = Math.ceil(((cuts[i] + 180) * fineColumns) / 360 - 0.5);
            c < ((cuts[i + 1] + 180) * fineColumns) / 360 - 0.5;
            c++
          )
            fine[r * fineColumns + ((c + fineColumns) % fineColumns)] = ink;
      }
    }
  }
  if (countries.length > 250) throw new Error('trop de pays pour un octet');
  return { countries, paint: fine };
}
