# MBOA LEARN : instructions du projet

Plateforme web gratuite pour apprendre Python, sans compte, pour des étudiants sur ordinateur.
Toute l'interface est en français.

## Technique
- React, TypeScript (mode strict), Vite, Vitest. Gestionnaire : npm.
- Éditeur : CodeMirror 6. Python : Pyodide dans un Web Worker.
- Aucun serveur, aucune base de données. Progression dans localStorage (lecture et écriture sous try/catch).
- Contenu : un fichier YAML par leçon dans `content/chNN/`.
- Hébergement visé : Cloudflare Pages (site statique, dossier `dist`).

## Format d'un exercice (100 % pratique : aucun QCM, aucune question-réponse)
    id: ch02-l03-ex3          # ne change jamais, jamais réutilisé
    type: construire          # reparer | completer | construire
    rappel: "En Python, ** élève à une puissance. Exemple : 5 ** 2 donne 25."
    mission: "..."
    code_depart: |
      U = 12
      R = 4
    objectifs:                # affichés à l'étudiant, chacun a son test
      - texte: "La variable P contient la puissance"
        test: {variable: P, attendu: 36, message: "..."}
      - texte: "Le programme affiche P"
        test: {sortie: "36.0", message: "..."}
      - texte: "Le calcul utilise U et R"
        test: {code_utilise: [U, R], message: "..."}   # analyse de l'arbre syntaxique (ast)
    indices: ["...", "..."]
    solution: "..."
    xp: 20                    # reparer 10, completer 10, construire 20
    source: "chapitre 2"

## Règles métier
- « Exécuter » lance le code sans le noter. « Soumettre » lance les tests des objectifs.
- Tous les objectifs réussis : exercice validé, XP gagnés une seule fois.
- Indice 1 puis indice 2. Solution disponible après les deux indices et deux soumissions ratées ; elle donne 0 XP et termine l'exercice.
- Toutes les leçons et leurs trois exercices sont ouverts. Série : +1 par jour avec un exercice réussi.
- Export et import de la progression en JSON (import après confirmation).
- Chapitres 1 à 6 : pas de `input()`, pas de fonction à écrire, pas de boucle avant le ch. 5, pas de `if` avant le ch. 6.

## Écran d'un exercice
- Deux colonnes. Gauche : rappel, mission, objectifs, indices, solution.
- Droite : éditeur, boutons Exécuter, Soumettre, Réinitialiser, puis console et résultat.

## Design
- Thème clair, formes arrondies, métaphore d'un voyage sur un fleuve.
- Couleurs : bleu #2F6594 (texte et boutons), bleu logo #3776AB, jaune #FFD43B (action), latérite #A8431F (erreur), encre #17263C, fond dégradé #FFFCF4 vers #E8F3FA, fleuve #BFE0F2.
- Polices : Shantell Sans 700 (titres), Atkinson Hyperlegible Next (texte), Victor Mono 500 (code, ligatures désactivées).

## Accessibilité
- Tout au clavier ; dans l'éditeur, Échap puis Tab permet de sortir.
- Focus visible, jamais un état signalé par la seule couleur, contraste WCAG AA, zoom 200 %.
- Résultats des tests annoncés (`role="status"`).

## Manière de travailler
- Proposer un plan court avant de coder. Ne pas ajouter de fonctionnalité non demandée.
- À la fin : lister les fichiers créés ou modifiés, les commandes à taper et la manière de tester.
