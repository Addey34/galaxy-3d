import { describe, expect, it } from 'vitest';

import {
  derivedSources,
  exitCodeFor,
  failureDetail,
  judgeResponse,
  markerFor,
  type SourceResult,
} from '../../scripts/check-source-health.mjs';

/**
 * LE GUETTEUR DES SOURCES, CONFRONTÉ À CE QUE LES SOURCES SERVENT VRAIMENT (lot 28).
 *
 * Trois lots ont été bloqués par une source muette, et les trois fois c'est un sondage à la main
 * qui l'a révélé. Un guetteur qui se tromperait de verdict serait pire que pas de guetteur : dire
 * « morte » d'une source vivante finit par le faire ignorer, et dire « vivante » d'une page
 * d'erreur est exactement le défaut qu'il existe pour supprimer.
 *
 * Les fragments ci-dessous sont COPIÉS de réponses réelles, obtenues le 2026-09-29.
 */

/** Début exact de la page « Errors and Messages » que le NSSDCA sert en HTTP 200. */
const NSSDCA_ERROR_PAGE =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" ' +
  '"http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">' +
  '<html xmlns="http://www.w3.org/1999/xhtml"><head>' +
  '<title>NASA - NSSDCA - Master Catalog - Errors and Messages</title>';

/** Ce que porte une fiche RÉELLEMENT servie, et rien d'autre ne le porte. */
const NSSDCA_REAL_PAGE =
  '<html><body><b>NSSDCA/COSPAR ID:</b> 2004-030A ... MESSENGER</body></html>';

const CASSINI =
  'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1997-061A';

describe('santé des sources : le verdict d’une réponse', () => {
  it('dit MUETTE d’une page d’erreur servie en 200, ce qu’aucun contrôle de statut n’attrape', () => {
    const result = judgeResponse({
      url: CASSINI,
      body: NSSDCA_ERROR_PAGE,
      status: 200,
    });
    expect(result.verdict).toBe('muette');
    expect(result.expected).toBe('NSSDCA/COSPAR ID');
    expect(result.status).toBe(200);
  });

  it('dit VIVANTE d’une fiche réellement servie', () => {
    expect(
      judgeResponse({ url: CASSINI, body: NSSDCA_REAL_PAGE, status: 200 })
        .verdict
    ).toBe('vivante');
  });

  it('dit DÉTOURNÉE, et non muette, d’un portail intercalé', () => {
    // Nature renvoie vers son fournisseur d'identité, qui pose un cookie puis rebondit en
    // JavaScript. La dire muette l'accuserait d'avoir perdu son article, ce qui est faux.
    const result = judgeResponse({
      url: 'https://www.nature.com/articles/nature10550',
      finalUrl:
        'https://idp.nature.com/transit?redirect_uri=https%3A%2F%2Fwww.nature.com%2Farticles%2Fnature10550',
      body: '<!DOCTYPE html><html lang="en"><head><meta http-equiv="Content-Security-Policy"',
      status: 200,
    });
    expect(result.verdict).toBe('détournée');
    expect(result.finalUrl).toContain('idp.nature.com');
  });

  it('lit les deux écritures d’une même source : ancien numéro arXiv, en-tête Horizons de NEAR', () => {
    // Copiés de réponses réelles, le 2026-12-28 : ces deux sources vivantes étaient dites muettes.
    expect(
      judgeResponse({
        url: 'https://arxiv.org/abs/astro-ph/0005050',
        body: '<title>[astro-ph/0005050] ...</title> Cite as: arXiv:astro-ph/0005050',
        status: 200,
      }).verdict
    ).toBe('vivante');
    const near =
      "https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='-93'&OBJ_DATA=YES&MAKE_EPHEM=NO";
    expect(
      judgeResponse({
        url: near,
        body: ' Revised : May 05, 2020           NEAR Spacecraft  / (Sun)                  -93',
        status: 200,
      }).verdict
    ).toBe('vivante');
    expect(
      judgeResponse({ url: near, body: 'No such record', status: 200 }).verdict
    ).toBe('muette');
  });

  it('dit POURQUOI rien n’est arrivé, pas seulement « fetch failed »', () => {
    // Lu le 2026-12-28 sur planetarynames.wr.usgs.gov, muet deux jours de suite sans qu'on sache pourquoi.
    expect(
      failureDetail(
        new TypeError('fetch failed', {
          cause: new Error('certificate has expired'),
        })
      )
    ).toBe('fetch failed : certificate has expired');
    expect(failureDetail(new Error('délai dépassé'))).toBe('délai dépassé');
  });

  it('DÉRIVE le marqueur de l’URL quand elle le porte', () => {
    // arXiv : l'identifiant de l'article. Rien à maintenir, et un article retiré serait vu.
    expect(
      judgeResponse({
        url: 'https://arxiv.org/abs/2211.07987',
        body: 'Astrophysics > ... arXiv:2211.07987 ... submitted',
      }).verdict
    ).toBe('vivante');
    expect(
      judgeResponse({
        url: 'https://arxiv.org/abs/2211.07987',
        body: 'Sorry, the article you requested was not found.',
      }).verdict
    ).toBe('muette');
    // NASA Science : le dernier segment du chemin est le sujet de la page.
    expect(
      judgeResponse({
        url: 'https://science.nasa.gov/saturn/moons/enceladus/',
        body: '<h1>Enceladus</h1> Because Enceladus reflects so much sunlight',
      }).verdict
    ).toBe('vivante');
  });

  /**
   * LE REGISTRE DU PDS REND 200 AVEC ZÉRO RÉSULTAT quand la requête ne correspond à rien, et ces
   * 60 octets ont l'air d'une réponse parfaitement normale. C'est la même classe de piège que la
   * page d'erreur du NSSDCA servie en 200, et que le `like` de cette API qui rend zéro là où `eq`
   * rend un résultat : une requête qui rend zéro n'est pas une absence. Les deux corps ci-dessous
   * sont COPIÉS de réponses réelles, obtenues le 2026-09-30.
   */
  it('dit MUETTE de la réponse à zéro résultat du PDS, qui est un HTTP 200 de 60 octets', () => {
    const url =
      'https://pds.nasa.gov/api/search/1/classes/context?q=pds:Investigation.pds:type eq "Mission"';
    expect(
      judgeResponse({
        url,
        body: '{"summary":{"hits":0,"properties":[],"facets":[]},"data":[]}',
        status: 200,
      }).verdict
    ).toBe('muette');
    expect(
      judgeResponse({
        url,
        body:
          '{"summary":{"hits":112,"properties":["lid","pds:Investigation.pds:name"],' +
          '"facets":[]},"data":[{"id":"urn:esa:psa:context:investigation:mission.em16::1.6"',
        status: 200,
      }).verdict
    ).toBe('vivante');
  });

  /**
   * L'ORBITAL DATA EXPLORER REND SES ERREURS EN HTTP 200. Les deux corps sont COPIÉS de réponses
   * réelles, obtenues le 2026-09-30 : un type de produit inexistant, puis un compte valide.
   */
  it('dit MUETTE de l’erreur de l’ODE servie en HTTP 200, et VIVANTE de son compte', () => {
    const url =
      'https://oderest.rsl.wustl.edu/live2/?query=product&results=c&output=JSON&target=moon&IHID=LRO&IID=LROC&PT=EDRNAC4';
    expect(
      judgeResponse({
        url,
        body:
          '{ "ODEResults": {"Error": "ODE V2.1.5 - Invalid IIPT - no combination of Instrument Host Id, ' +
          'Instrument Id, and Product Type exists", "Status": "ERROR" }}',
        status: 200,
      }).verdict
    ).toBe('muette');
    expect(
      judgeResponse({
        url,
        body: '{ "ODEResults": {"Count": "2903649", "QuerySummary": {"results": "C", "target": "moon" }, "Status": "Success" }}',
        status: 200,
      }).verdict
    ).toBe('vivante');
  });

  it('dit SANS MARQUEUR d’un hôte qu’aucune règle ne couvre, au lieu de le croire vivant', () => {
    expect(
      judgeResponse({ url: 'https://example.test/x', body: 'peu importe' })
        .verdict
    ).toBe('sans-marqueur');
  });
});

describe('santé des sources : ce que le code de sortie commande', () => {
  const of = (verdicts: SourceResult['verdict'][]): SourceResult[] =>
    verdicts.map((verdict, i) => ({ url: `https://x.test/${i}`, verdict }));

  it('sort en 1 pour une source muette, et en 1 même si d’autres vont bien', () => {
    expect(exitCodeFor(of(['vivante', 'muette', 'vivante']))).toBe(1);
  });

  it('sort en 2 quand il n’a PAS PU mesurer : ce n’est pas « tout va bien »', () => {
    expect(exitCodeFor(of(['vivante', 'non-mesurée']))).toBe(2);
    expect(exitCodeFor(of(['vivante', 'détournée']))).toBe(2);
    expect(exitCodeFor(of(['vivante', 'sans-marqueur']))).toBe(2);
  });

  it('ne sort en 0 que si TOUT est vivant', () => {
    expect(exitCodeFor(of(['vivante', 'vivante']))).toBe(0);
    expect(exitCodeFor([])).toBe(0);
  });
});

describe('santé des sources : la liste se DÉRIVE du dépôt', () => {
  const sources = derivedSources();

  it('couvre le relevé des faits ET les capabilities des jeux de tuiles', () => {
    expect(sources.length).toBeGreaterThan(50);
    expect(
      sources.filter((u) => u.startsWith('https://trek.nasa.gov/tiles/')).length
    ).toBeGreaterThan(0);
    expect(
      sources.some((u) =>
        u.startsWith('https://nssdc.gsfc.nasa.gov/nmc/spacecraft/')
      )
    ).toBe(true);
  });

  it('sonde l’API du SBDB, pas la page qui ne dit rien au serveur', () => {
    // Les 22 adresses `sbdb_lookup.html#/?sstr=` du relevé désignent UNE page : un fragment
    // n'est jamais envoyé au serveur. La dépendance réelle est l'API.
    expect(sources).toContain(
      'https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=1&phys-par=1'
    );
    expect(
      sources.some((u) => u.includes('sbdb_lookup.html')),
      'la page SPA ne doit pas être sondée : elle répondrait « vivante » quoi qu’il arrive'
    ).toBe(false);
  });

  it('a un marqueur DÉCLARÉ pour chaque source, sans quoi elle serait sautée en silence', () => {
    // C'est la garde qui compte : ajouter une source au projet l'ajoute à cette liste
    // automatiquement, et si personne ne lui donne de marqueur le guetteur ne dirait rien
    // d'elle. Le silence d'un guetteur ressemble exactement à « tout va bien ».
    const orphans = sources.filter((url) => markerFor(url) === undefined);
    expect(orphans, `sources sans marqueur : ${orphans.join(', ')}`).toEqual(
      []
    );
  });
});

/**
 * LE SERVICE DE DONNÉES DE GALAXY (lot 46). Fragment COPIÉ du manifeste réel servi par la VM le
 * 2026-10-12 (premier instant, une analyse ; le dernier, une prévision ; le bloc `archive` tel
 * que servi à 10 h 46 UTC). Sa panne probable n'est pas le silence mais une ingestion arrêtée :
 * le manifeste répond alors, de plus en plus vieux.
 */
const GALAXY_MANIFEST_URL =
  'https://galaxy-data.adrianguichard.dev/gfs/manifest.json';
const GALAXY_ARCHIVE =
  '"archive":{"era5":{"from":"1940010100","path":"era5/{time}/{field}.bin","to":"2026063023"},' +
  '"era5t":{"from":"2026070100","path":"era5t/{time}/{field}.bin","to":"2026100323"},' +
  '"fields":["prate","prmsl","rh2m","t2m","tcc","wind10m"],"stepHours":1},';
const GALAXY_MANIFEST =
  '{' +
  GALAXY_ARCHIVE +
  '"fields":{"wind10m":{"bands":2,"unit":"m/s"}},"format":"GXF1","generated":"2026-10-12T02:53:40Z",' +
  '"times":{"2026101118":{"cycle":"2026101118","fields":["prate","prmsl","rh2m","t2m","tcc","wind10m"],"kind":"analysis"},' +
  '"2026101818":{"cycle":"2026101118","fields":["prate","prmsl","rh2m","t2m","tcc","wind10m"],"kind":"forecast"}}}';

describe('santé des sources : le service de données de Galaxy', () => {
  it('est dans la liste DÉRIVÉE, sans être recopié', () => {
    expect(derivedSources()).toContain(GALAXY_MANIFEST_URL);
  });

  it('dit VIVANTE un manifeste dont la dernière analyse a moins de 24 h', () => {
    const result = judgeResponse({
      url: GALAXY_MANIFEST_URL,
      body: GALAXY_MANIFEST,
      status: 200,
      now: Date.parse('2026-10-12T12:00:00Z'),
    });
    expect(result.verdict).toBe('vivante');
  });

  it('dit MUETTE un manifeste qui répond mais dont l’ingestion s’est arrêtée', () => {
    const result = judgeResponse({
      url: GALAXY_MANIFEST_URL,
      body: GALAXY_MANIFEST,
      status: 200,
      now: Date.parse('2026-10-13T00:00:00Z'),
    });
    expect(result.verdict).toBe('muette');
    expect(result.expected).toMatch(/2026101118.*30 h/);
  });

  it('dit MUETTE un manifeste sans archive : la VM ne joint plus ARCO-ERA5', () => {
    const result = judgeResponse({
      url: GALAXY_MANIFEST_URL,
      body: GALAXY_MANIFEST.replace(GALAXY_ARCHIVE, ''),
      status: 200,
      now: Date.parse('2026-10-12T12:00:00Z'),
    });
    expect(result.verdict).toBe('muette');
    expect(result.expected).toMatch(/aucune archive/);
  });

  it('dit MUETTE une archive dont la copie ERA5T ne suit plus', () => {
    const result = judgeResponse({
      url: GALAXY_MANIFEST_URL,
      body: GALAXY_MANIFEST.replace('"to":"2026100323"', '"to":"2026090323"'),
      status: 200,
      now: Date.parse('2026-10-12T12:00:00Z'),
    });
    expect(result.verdict).toBe('muette');
    expect(result.expected).toMatch(/2026090323.*39 j/);
  });

  it('dit MUETTE une page qui n’est pas un manifeste', () => {
    expect(
      judgeResponse({
        url: GALAXY_MANIFEST_URL,
        body: '<!doctype html><title>Galaxy</title>',
        status: 200,
      }).verdict
    ).toBe('muette');
  });
});
