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

Tests d’objectif complémentaires disponibles :

- `commentaire: "texte"` vérifie un vrai jeton commentaire Python ; le caractère `#` dans une chaîne ne compte pas.
- `appel: "int"` vérifie un appel direct à cette fonction dans l’arbre syntaxique.
- `operateur: "+"` ou `operateur: "*"` vérifie l’opérateur binaire dans l’arbre syntaxique, quel que soit l’ordre des opérandes.
- `notation_scientifique: "3e-6"` vérifie un jeton numérique de cette forme avec `tokenize`. La casse de `e` est ignorée ; les commentaires et chaînes ne comptent pas.
- `print_option: {nom: end, valeur: " "}` ou `print_option: {nom: sep, valeur: "-"}` vérifie par AST l’option constante passée à un appel `print()`. Les guillemets simples et doubles sont équivalents.
- `f_string: true` vérifie qu’une f-string avec interpolation est un argument d’un appel `print()`.
- `format_spec: ".2f"` vérifie par AST le spécificateur d’une valeur formatée dans un argument f-string de `print()`.
- `liste_exacte: {variable: mesures, attendu: [...]}` compare récursivement une liste et ses sous-listes, avec ordre et types Python exacts. YAML et JavaScript normalisent `1.0` en `1` avant l’envoi à Python : pour attendre un flottant entier, écris `{type: float, valeur: 1}` dans `attendu`. Les entiers et booléens restent des valeurs YAML ordinaires.
- `tranche: {variable: weekend, source: semaine}` vérifie par AST que la dernière affectation directe de `weekend` est une tranche de `semaine`. Associe ce test à `liste_exacte` pour vérifier les éléments et leur ordre ; plusieurs bornes équivalentes sont acceptées.
- `copie_liste: {variable: copie, source: originale}` vérifie que la dernière affectation est une copie complète issue de `originale[:]`, `list(originale)` ou `originale.copy()`, puis que les deux variables désignent des listes distinctes à l’exécution. Associe-le à `liste_exacte` pour vérifier le contenu, notamment que l’original est resté intact après modification de la copie.
- `dans_boucle: {type: for, appel: print}` vérifie qu’une boucle du type demandé s’exécute et que l’appel est dans son corps. `niveau: 2` demande deux boucles imbriquées. Pour une accumulation, `dans_boucle: {type: for, variable: total, operation: "+", source: mesure, cumul: true}` vérifie que la dernière affectation de `total` est faite dans une boucle exécutée et utilise l’opération, la valeur source et le total précédent ; `total += mesure` et `total = total + mesure` sont acceptés.
- `variantes: {entrees: [temperature], cas: [{valeurs: {temperature: 24}, attendus: {alerte: false}}]}` remplace par AST la première affectation simple de chaque entrée, puis relance le programme dans un espace neuf pour chaque cas. Chaque cas doit donner des valeurs pour toutes les entrées et au moins un résultat attendu. Les résultats peuvent être des variables (comparaison identique au test `variable`) ou `sortie: "texte"` ; la sortie applique le même `strip()` et conserve les espaces/retours à la ligne internes. Les listes et valeurs imbriquées sont acceptées ; pour un résultat flottant entier, utilise le marqueur `{type: float, valeur: 1}`.
- Une entrée `variantes` doit avoir une affectation initiale au niveau principal et ne doit être réaffectée nulle part ailleurs dans le code. En cas d’entrée absente/renommée ou réaffectée, l’échec la nomme clairement. Chaque cas a son propre délai d’exécution ; le premier cas qui échoue arrête ce test et son message indique ses valeurs.
- `variantes.structures: [if, elif, break, continue]` peut imposer des structures AST réellement exécutées pendant au moins une variante. Un `if`/`elif` compte si son corps est atteint ; `break` et `continue` comptent seulement si l’instruction est atteinte. Les résultats attendus de tous les cas vérifient en plus le comportement des branches.

Associe `print_option`, `f_string` et `format_spec` à un objectif `sortie` : le code syntaxiquement attendu doit aussi produire la sortie demandée. N’utilise un test d’appel, d’opérateur, de notation, d’option print, de f-string ou de format que lorsque cette notion précise est l’objectif de l’exercice. Chaque type de test doit avoir un cas positif et un cas négatif vérifiés avec le vrai évaluateur ; aucune recherche dans le texte brut ne peut remplacer l’AST ou les jetons.

La sortie capturée est limitée à 20 000 caractères ; au-delà, la console ajoute un indicateur français de troncature et tout objectif `sortie` échoue. Sinon, le test `sortie` compare `stdout.strip()` à la sortie attendue après `strip()`. Les espaces et retours à la ligne internes sont comparés exactement ; seuls les blancs aux extrémités sont ignorés. Sur échec, le message d’objectif montre la sortie attendue et obtenue, avec `·` pour les espaces, `⇥` pour les tabulations et `↵` pour les retours à la ligne. Ce marquage ne modifie ni la sortie brute de la console, ni le code. Dans les missions, les retours à la ligne et espaces multiples sont conservés à l’affichage.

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
