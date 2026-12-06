# Remplacement des quatre textures de base de Téthys (GAL-SURFACE-DEPTH-001), à lancer par le PROPRIÉTAIRE

Rien n'a été publié. Périmètre : QUATRE fichiers, mêmes noms, sur le Worker `galaxy-static`. Aucun objet neuf, aucune tuile, aucun autre corps, aucun paramètre ni Worker.

| Fichier (`assets/textures/tethys/`) | Actuel (octets, SHA-256) | Candidat (octets, SHA-256) |
|---|---|---|
| `tethys_surface_1k.jpg` | 200 625, c251b5fa...83e6 | 200 626, 4658b1c8...de49 |
| `tethys_surface_2k.jpg` | 692 661, 3d1298a9...345d | 691 733, b0625d60...ab81 |
| `tethys_surface_4k.jpg` | 2 017 609, ca6a0d34...de7b | 2 010 663, b2b69017...3184 |
| `tethys_surface_8k.jpg` | 5 598 287, 07710906...16f9 | 5 553 009, d1fecfda...5b14 |

Total candidats 8 456 031 o (-53 151 o). Empreintes complètes : `bundle.json`. Les versions « actuelles » sont celles de l'origine, lues en entier le 2026-12-06 (identiques à l'arbre de travail).

## Avant (lecture seule, sans coût)
1. `node scripts/tethys-base-publication.mjs` : candidats, sauvegarde et origine concordent avec le paquet (code 0) ; falsifié (un dossier faux sort en code 1).
2. `node scripts/static-origin-publish.mjs` : arbre de travail identique à l'origine pour les 280 fichiers (déjà conforme le 2026-12-06). Le surensemble à déployer est cet arbre avec les quatre fichiers échangés : le delta par rapport à l'origine est ces quatre chemins, pas un de plus.
3. Sauvegarde vérifiée des versions actuelles : `.cache/surface-depth-001-candidates/backup-current/` (octets téléchargés de l'origine, SHA-256 du paquet). Elle est aussi dans git (`git show 44852a5d:public/assets/textures/tethys/<nom>`).

## Publier (GO propriétaire seulement)
1. Une PR (après GO) copie les quatre candidats dans `public/assets/textures/tethys/` (arbre suivi) ; elle ne change aucun code.
2. `node scripts/static-origin-publish.mjs --stage <dossier>` puis la commande `wrangler deploy --assets` qu'il imprime. ATTENTION : son préflight actuel refuse un fichier en ligne dont l'octet diffère de l'arbre ; il faut déclarer le remplacement (un bloc `replace` dans `static-origin-publication.json`, à ajouter dans la PR de publication) AVANT de le lancer, sans quoi il sort en code 1 sur ces quatre fichiers. C'est volontaire et c'est la seule modification de script prévue.
3. Vérifier : `node scripts/tethys-base-publication.mjs --origin <origine>` doit alors dire que l'origine sert les candidats (à adapter : inverser actuel et candidat), puis `node scripts/static-origin-publish.mjs --verify` et `node scripts/check-production.mjs`.

## Cache et compatibilité
Noms inchangés ; l'origine envoie `Cache-Control: public, max-age=3600, must-revalidate` et un ETag (lu le 2026-12-06) : un visiteur reprend le nouveau fichier au plus tard une heure après (revalidation). Pendant cette heure un même visiteur peut combiner des paliers d'anciennes et de nouvelles versions (par exemple un 2k ancien et un 8k nouveau) : seules les ombres de cratères diffèrent (gris plat contre ombre), aucun code ne lit les octets. Le service worker applique sa propre stratégie (non mesurée ici).

## Retour arrière
Redéployer le surensemble avec les quatre fichiers de `backup-current/` (ou `git show 44852a5d:public/assets/textures/tethys/<nom>`), même commande ; ou `git revert` de la PR de publication puis redéploiement. Vérification : `node scripts/static-origin-publish.mjs --verify`.

## Coûts et limites
Quatre fichiers remplacés : 8,46 Mo d'objets, aucun objet neuf, aucun nouvel espace (la taille baisse de 53 kio). Le nombre de fichiers du Worker ne change pas et le plus gros fichier (5,55 Mo) est plus petit que l'actuel (5,60 Mo) : les limites déjà respectées par les versions en ligne le restent. Les plafonds de l'offre gratuite ne sont pas relus ici. Aucune dépense, aucun changement d'infrastructure.
