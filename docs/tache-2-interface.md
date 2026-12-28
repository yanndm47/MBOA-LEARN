# Tâche 2 : l'interface (carte du voyage et leçon)

Respecte `.github/copilot-instructions.md`. Les maquettes sont dans `docs/maquettes/` (`carte.png`, `lecon.png`) : suis-les.
Ne change pas la logique de la tâche 1 (exécution, tests, progression) ; si un changement est nécessaire, demande d'abord.

## Dépendances autorisées
CodeMirror 6, et les polices en paquets locaux (`@fontsource/...`) pour Shantell Sans, Atkinson Hyperlegible Next et Victor Mono.
Si un paquet de police n'existe pas, signale-le avant de choisir autre chose.

## À créer
1. `src/content/catalogue.ts` : les 6 chapitres et 31 leçons (numéro, ville, titre).
   Villes dans l'ordre : Douala, Limbé, Buea, Dschang, Foumban, Yaoundé. Leçons par chapitre : 3, 6, 4, 6, 6, 6.
2. `src/screens/Carte.tsx` : fleuve en SVG, une escale ronde par leçon, pirogue sur la dernière leçon visitée,
   boutons « Reprendre le voyage » et « En liste ». Une leçon sans fichier YAML affiche « Bientôt disponible ».
3. `src/screens/Lecon.tsx` : étapes Réparer, Compléter, Construire. Gauche : rappel, mission, objectifs, indices, solution.
   Droite : CodeMirror, Exécuter, Soumettre, Réinitialiser, console et résultat objectif par objectif.
4. Navigation par le hash : `#carte`, `#ch02-l03`.
5. `src/styles/` : couleurs en variables CSS.
6. Logo : `public/logo.png`, texte alternatif « MBOA LEARN ».

## Critères d'acceptation
- `npm test` et `npm run build` passent.
- Les 31 escales sont visibles ; la leçon ch02-l03 s'ouvre et ses trois exercices fonctionnent.
- Tout se fait au clavier ; Échap puis Tab sort de l'éditeur ; le focus est visible.
- Aucun état signalé par la seule couleur.
- Rien ne déborde à 1366 px de large, ni avec un zoom à 200 % (les deux colonnes s'empilent).
- XP, brouillons et exercices réussis restent après rechargement.
