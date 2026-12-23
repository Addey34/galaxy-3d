/* global fetch, setTimeout */
/**
 * LIRE UNE SOURCE AVEC PATIENCE (2026-12-23).
 *
 * Le contrôle hebdomadaire des données n'a pas pu lire atmos.nmsu.edu trois fois de suite (les 21 et 23 décembre) :
 * la connexion était coupée (`ECONNRESET`), et le générateur abandonnait à la PREMIÈRE coupure. Une panne de
 * transport, une erreur de serveur (5xx) ou un 429 se retentent donc, avec une attente qui double ; une réponse 4xx
 * est définitive et rendue telle quelle. Le CORPS est lu ici : une coupure peut arriver après les en-têtes.
 */
const ATTEMPTS = 5;
const FIRST_WAIT_MS = 2000;

/** Le code d'une panne de transport : `fetch` ne dit que « fetch failed », la raison est dans sa cause. */
const reasonOf = (error) =>
  error?.cause?.code ??
  error?.cause?.message ??
  error?.message ??
  String(error);

export async function fetchPatiently(
  url,
  init = {},
  {
    read = (response) => response.text(),
    fetchImpl = fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = {}
) {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === ATTEMPTS;
    try {
      const response = await fetchImpl(url, init);
      const { ok, status } = response;
      if (last || (status < 500 && status !== 429))
        return { ok, status, body: await read(response) };
    } catch (error) {
      if (last)
        throw new Error(
          `source injoignable après ${ATTEMPTS} tentatives : ${url} (${reasonOf(error)})`,
          { cause: error }
        );
    }
    await sleep(FIRST_WAIT_MS * 2 ** (attempt - 1));
  }
}
