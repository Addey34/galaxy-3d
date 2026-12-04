# Publication de GAL-REGIONAL-EXPLORATION-001 (préparée, NON exécutée)

Statut (2026-12-04, mis à jour après le GO du propriétaire) : **les neuf répertoires hachés sont TÉLÉVERSÉS et vérifiés sur l'origine réelle** (43 164 objets : HTTP 200, `image/jpeg`, taille et SHA-256 égaux aux inventaires, CORS de la page, `cache-control: public, max-age=31536000, immutable` ; témoin sous le hachage `000000000000` en 404 pour chaque région). Les 19 446 fichiers antérieurs de `assets/imagery/` sont identiques avant et après (même liste chemin et taille, empreinte `924f80834425`). Reste la fusion de la PR, qui active les fiches. (Avant le GO : rien n'était publié.) Un seul paquet, additif : neuf répertoires hachés immuables sur la VM `galaxy-data`, décrits par `bundle.json` (dérivé par `scripts/regional-publication-bundle.mjs` des inventaires du cuiseur, des manifestes et des fiches ; `--check` échoue s'il a dérivé, un test le garde).

## Contenu

Voir `bundle.json` pour la liste exhaustive (identifiant, hachage, destination, compte, octets, niveaux, droits, crédit, empreinte de l'inventaire). Chaque région a son inventaire `scripts/pending-publication/<id>/objects.json` (chemin, octets, SHA-256 par objet). Totaux : 9 régions, 43 164 objets JPEG, 373 352 502 octets (356 Mio). Apollo 11 est déjà publiée par un lot antérieur et n'en fait pas partie.

- Lune, LROC NAC 5 m (domaine public, crédit NASA/GSFC/Arizona State University) : Apollo 12, 14, 15, 16, 17.
- Mars, CTX 5 m du Murray Lab (usage libre de la V01 pour tout usage, crédit exigé) : Jezero, Gale, Olympus Mons, Melas Chasma.

## Capacité de l'hébergement

Le volume `galaxy-data_galaxy_data` de la VM Oracle (gratuite) avait 88 Go libres au moment du téléversement (194 Go, 55 % utilisés, 4 % des inodes ; lu le 2026-12-04, la lecture de 115 Go citée plus tôt était fausse) ; le paquet pèse 0,35 Go. **À relire avant le téléversement** : `ssh ubuntu@82.70.233.45 'df -h /var/lib/docker'`. Aucun nouveau serveur, aucun coût.

## Procédure (le propriétaire, une commande à la fois ; l'agent n'écrit pas à la VM sans GO)

1. Vérifier les octets locaux : `node scripts/regional-publication-bundle.mjs --local` (relit les 43 164 fichiers de `.cache/galaxy-data/`, taille et SHA-256 contre les inventaires).
2. Archive RELATIVE : `node scripts/regional-publication-bundle.mjs --tar .cache/regional-exploration-001.tar` (`tar -C .cache/galaxy-data`, jamais de chemin `C:`).
3. `scp .cache/regional-exploration-001.tar ubuntu@82.70.233.45:/tmp/`, puis vérifier que `/tmp/regional-exploration-001.tar` est un FICHIER (`ls -la`, premier caractère `-`).
4. `ssh ubuntu@82.70.233.45 'docker run --rm -v galaxy-data_galaxy_data:/srv -v /tmp/regional-exploration-001.tar:/in.tar:ro alpine tar xf /in.tar -C /srv && rm /tmp/regional-exploration-001.tar'`. Ne pas la relancer après un succès (Docker créerait un dossier vide).
5. **Vérifier l'origine AVANT toute fusion** : `node scripts/regional-publication-bundle.mjs --origin https://galaxy-data.adrianguichard.dev` : chaque objet répond 200, `image/jpeg`, taille et SHA-256 égaux, `access-control-allow-origin` de la page ; un chemin sous le hachage `000000000000` répond 404 (témoin).

## Ordre

téléversement, puis vérification de l'origine (5), puis fusion de la PR. La PR porte les fiches et les manifestes : une fois fusionnée, la production les demande. Fusionner avant le téléversement ferait demander à la production des tuiles absentes : la base reprendrait (404 = repli prévu, jamais une erreur visible), mais les régions ne seraient pas affichées et `pnpm production:health` sonderait des tuiles inexistantes.

## Retour arrière

- Avant fusion : rien n'est servi, rien à défaire.
- Après fusion : revert de la PR. Les fiches disparaissent, l'application ne demande plus ces tuiles ; les répertoires hachés restent inertes sur la VM (suppression facultative, sur accord). Aucun fichier déjà publié n'est remplacé ni supprimé par ce paquet.
- Un hachage ne change jamais de contenu : corriger une région = nouvelle cuisson, nouveau hachage, nouveau répertoire, nouvelle fiche.

## Après fusion

`node scripts/check-production.mjs` sonde, pour chaque région, les deux tuiles-témoins que son manifeste désigne (`region.probes`, écrites par le cuiseur) et le hachage fantôme.
