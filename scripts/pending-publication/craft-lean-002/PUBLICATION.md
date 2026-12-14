# Publication des variantes légères des modèles d'engins (GAL-SPACECRAFT-ASSET-EXCELLENCE-002)

**EN ATTENTE DU GO DU PROPRIÉTAIRE. Rien n'est publié.** Sept fichiers additifs, 5 079 320 octets (les sept originaux, 16 370 536 octets, ne bougent pas : ils sont le fichier de référence et le repli). Liste, empreintes et originaux : `bundle.json`, qui doit rester égal au bloc `lean` de `src/registry/craft/files.json` (un test le confronte).

Les fichiers sont ici, hors de `public/`, donc hors de la build : tant que le Worker ne les sert pas, `check-asset-origin` (qui refuse un fichier de la build absent de l'origine) n'a rien à refuser.

## Ordre

1. `node scripts/static-origin-publish.mjs` : préflight en lecture seule. Attendu : « PRÉFLIGHT CONFORME » et « Craft à AJOUTER : 7 ».
2. `node scripts/static-origin-publish.mjs --stage <dossier neuf>` : assemble le surensemble (les fichiers de ce dossier y sont copiés à côté des originaux) et écrit la commande `wrangler deploy` que le PROPRIÉTAIRE lance.
3. `node scripts/static-origin-publish.mjs --verify` : HTTP 200, taille, SHA-256 et CORS des fichiers craft sur l'URL réelle.
4. `node scripts/craft-lean.mjs --publish` : range les sept fichiers dans `public/assets/models/craft/`, lève `published` dans `src/registry/craft/files.json` (le chargeur ne demande une variante qu'à partir de là) et supprime ce dossier (`bundle.json` et ce fichier compris). Un commit : la build contient alors les sept fichiers que l'origine sert déjà.
5. Une campagne de CI sur ce HEAD, fusion, CI de `main`, production (`scripts/qualify-craft-lean.mjs --origin https://galaxy.adrianguichard.dev`, `qualify-craft-matrix.mjs`).

Fusionner AVANT la publication est inoffensif : le registre scelle `published: false`, le chargeur ne demande aucune variante.

## Retour arrière

Remettre `published: false` dans `src/registry/craft/files.json` n'agit QUE dans un NOUVEAU BUILD du frontend, effectivement déployé : tant qu'un visiteur a un ancien frontend ouvert ou en cache (service worker), il continue de demander les variantes. Les sept fichiers restent donc sur le Worker aussi longtemps qu'un frontend antérieur peut les demander. **Aucun retrait automatique du Worker**, aucun retrait sans décision du propriétaire (un déploiement qui les omettrait les retirerait pour tous). Les originaux n'ont jamais changé : un visiteur qui ne trouve pas une variante retombe sur l'original (un seul repli, puis plus d'essai dans la session).
