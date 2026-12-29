# Tâche 4 : attribution, accessibilité, mise en ligne

Respecte `.github/copilot-instructions.md`. N'ajoute aucune fonctionnalité hors de cette liste.
Propose d'abord un plan et attends l'accord.

## 1. Page « À propos » (`#a-propos`, liée depuis la carte)
Texte à afficher :
> Le contenu pédagogique de MBOA LEARN est adapté du « Cours de Python » de Patrick Fuchs et Pierre Poulain
> (Université Paris Cité), sous licence CC BY-SA 3.0 FR. Le cours a été redécoupé en leçons, les exercices et
> leurs corrigés ont été ajoutés, et des exemples ont été adaptés. Le contenu adapté est partagé sous la même
> licence. Les auteurs ne sont pas responsables de cette adaptation et ne l'ont pas validée.
Avec un lien vers https://creativecommons.org/licenses/by-sa/3.0/fr/
Ajoute aussi `content/LICENSE.md` avec le même texte.

## 2. Accessibilité (WCAG AA)
Vérifie la carte, la liste, la leçon et « À propos » : clavier, focus visible, contrastes, noms des boutons et
des escales, annonce des résultats, zoom 200 %, réduction des animations. Corrige, et liste ce que tu n'as pas pu vérifier.

## 3. Performance et robustesse
- Dis d'où Pyodide est chargé en production et vérifie que cela marche avec `npm run preview`.
- Charge l'éditeur et Python seulement à l'ouverture d'une leçon.
- Message clair en français, avec un bouton « Réessayer », si Python ne se charge pas (réseau coupé).
- Explique les avertissements du build ; ne les masque pas.
- Adresse inconnue (`#xyz`) : retour à la carte.

## 4. Mise en ligne (préparer seulement)
Site statique pour Cloudflare Pages : commande `npm run build`, dossier `dist`, version de Node fixée dans `.nvmrc`.
Vérifie qu'aucun fichier de `dist` ne dépasse la limite de taille de Cloudflare Pages. Ne déploie rien.

## Critères
`npm test`, `npm run build` et `npm run preview` fonctionnent, sans test affaibli.
