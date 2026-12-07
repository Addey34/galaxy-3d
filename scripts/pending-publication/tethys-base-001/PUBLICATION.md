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

## Publier (GO propriétaire donné le 2026-12-06 ; UN SEUL déploiement)
Le remplacement est DÉCLARÉ dans `scripts/static-origin-publication.json` (bloc `replace`, quatre entrées : `old` en ligne, `new` dans l'arbre, `commit` de la sauvegarde `44852a5d`). La PR #627 porte les quatre fichiers dans `public/assets/textures/tethys/`.
1. `node scripts/static-origin-publish.mjs` (préflight) : conforme seulement si l'origine sert EXACTEMENT `old` (à remplacer) ou EXACTEMENT `new` (déjà publié) ; un autre contenu est refusé. Rejoué contre un faux serveur : ancien, nouveau, inconnu.
2. `node scripts/static-origin-publish.mjs --stage <dossier neuf>` assemble le SURENSEMBLE (jamais le seul dossier de Téthys : `wrangler deploy --assets` remplace tout le contenu servi).
3. `CLOUDFLARE_ACCOUNT_ID=4ba5628462722ad3cf78ec3ecba74d51 npx wrangler@4.152.0 deploy --assets "<dossier>" --name galaxy-static --compatibility-date 2026-11-24` (compte du Worker, vérifié par `deployments list`).
4. `node scripts/static-origin-publish.mjs --verify` (exige `new` en ligne), `node scripts/tethys-base-publication.mjs --expect after`, `node scripts/check-production.mjs`.

## Cache et compatibilité
Noms inchangés ; l'origine envoie `Cache-Control: public, max-age=3600, must-revalidate` et un ETag (lu le 2026-12-06) : un visiteur reprend le nouveau fichier au plus tard une heure après (revalidation). Pendant cette heure un même visiteur peut combiner des paliers d'anciennes et de nouvelles versions (par exemple un 2k ancien et un 8k nouveau) : seules les ombres de cratères diffèrent (gris plat contre ombre), aucun code ne lit les octets. Le service worker (`vite.config.ts`, `runtimeCaching`) traite `/assets/textures/` en NetworkFirst (délai réseau 4 s, cache `ssv-stable-visual-assets`, 7 jours, secours HORS LIGNE seulement) : un visiteur EN LIGNE reçoit le nouveau fichier dès que le cache HTTP d'une heure est revalidé ; un visiteur hors ligne, ou dont le réseau dépasse 4 s, garde l'ancien jusqu'à 7 jours.

## Retour arrière
Redéployer le surensemble avec les quatre fichiers de `backup-current/` (ou `git show 44852a5d:public/assets/textures/tethys/<nom>`), même commande ; ou `git revert` de la PR de publication puis redéploiement. Vérification : `node scripts/static-origin-publish.mjs --verify`.

## Coûts et limites
Quatre fichiers remplacés : 8,46 Mo d'objets, aucun objet neuf, aucun nouvel espace (la taille baisse de 53 kio). Le nombre de fichiers du Worker ne change pas et le plus gros fichier (5,55 Mo) est plus petit que l'actuel (5,60 Mo) : les limites déjà respectées par les versions en ligne le restent. Les plafonds de l'offre gratuite ne sont pas relus ici. Aucune dépense, aucun changement d'infrastructure.
