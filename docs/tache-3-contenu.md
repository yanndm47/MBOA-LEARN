# Tâche 3 : le contenu (un chapitre à la fois)

Respecte `.github/copilot-instructions.md`. N'écris que le chapitre demandé dans le prompt.

## Règles
- Un fichier par leçon : `content/chNN/lMM.yaml`, trois exercices (reparer, completer, construire).
- Textes en français, rédigés par toi : ne recopie pas de longs passages du livre source.
- Mission sans ambiguïté : données, formule ou règle, résultat attendu.
- Notions déjà vues uniquement. Exemples orientés ingénierie quand c'est naturel.
- Chaque objectif a son test et un message qui aide sans donner la solution.
- Le code de départ d'un `reparer` doit réellement échouer.

## Vérification automatique (à créer au premier chapitre)
`tests/solutions.test.ts`, avec le vrai interpréteur (paquet npm `pyodide`, sous Node), pour chaque exercice :
1. la `solution` réussit tous les objectifs ;
2. le `code_depart` échoue à au moins un objectif.
La correction utilisée par le test doit être la même que celle de l'application, pas une copie.

## Si un test de l'application ne permet pas un objectif
Ne l'affaiblis pas et ne change pas le format : signale-le et propose une solution.

## Programme (Réparer / Compléter / Construire)

### Chapitre 1 Premiers pas
- 1.1 Premier programme : Fermer un guillemet oublié / Compléter un message / Afficher deux lignes
- 1.2 Commentaires : Commenter une ligne fautive / Ajouter des commentaires / Documenter un petit script
- 1.3 Indentation : Supprimer une indentation fautive / Aligner des instructions / Écrire un script propre

### Chapitre 2 Variables
- 2.1 Créer une variable : Corriger une affectation inversée / Déclarer une tension / Décrire un composant
- 2.2 Types et noms : Renommer une variable invalide / Afficher des type() / Créer un entier, un décimal, une chaîne
- 2.3 Calculer (existe déjà, à vérifier) : Corriger une priorité de calcul / Surface d’un disque / Puissance d’une résistance
- 2.4 Texte : Réparer une concaténation / Assembler une référence / Construire un motif répété
- 2.5 Conversions : Corriger texte + nombre / Convertir une mesure / Additionner des mesures reçues en texte
- 2.6 Notation scientifique, min, max : Corriger un exposant / Écrire une capacité / Extrêmes de trois mesures

### Chapitre 3 Affichage
- 3.1 print et end : Remettre une sortie sur une ligne / Régler un séparateur / Composer un en-tête
- 3.2 Messages d’erreur : Corriger un nom mal écrit / Réparer une parenthèse / Déboguer un script à trois erreurs
- 3.3 f-strings : Ajouter le f oublié / Insérer des variables / Rédiger une fiche de mesure
- 3.4 Formater les nombres : Corriger le nombre de décimales / Arrondir un résultat / Aligner un rapport

### Chapitre 4 Listes
- 4.1 Créer et lire : Corriger un indice hors limites / Extraire un jour / Gérer des capteurs
- 4.2 Ajouter et concaténer : Réparer un append / Ajouter des éléments / Fusionner deux séries
- 4.3 Tranches : Corriger une borne / Isoler le week-end / Découper l’année en saisons
- 4.4 len, range, list : Corriger un pas / Générer des nombres pairs / Table de 9
- 4.5 Statistiques et listes imbriquées : Corriger un double indice / Calculer une moyenne / Bilan de mesures
- 4.6 Copier sans piège : Réparer une fausse copie / Copier avec une tranche / Simuler sans toucher l’original

### Chapitre 5 Boucles et comparaisons
- 5.1 for : Ajouter le deux-points oublié / Afficher des éléments / Journal des jours
- 5.2 range et indices : Corriger un décalage d’un / Numéroter une liste / Produit de nombres consécutifs
- 5.3 Accumuler : Réinitialisation mal placée / Compléter une somme / Moyenne sans sum
- 5.4 Boucles imbriquées : Corriger l’indentation interne / Dessiner un triangle / Parcourir une matrice
- 5.5 Comparaisons : Remplacer = par == / Comparer à un seuil / Tableau de vérifications
- 5.6 while : Arrêter une boucle infinie / Compléter la condition / Suite de Fibonacci

### Chapitre 6 Tests
- 6.1 if, else : Réparer une condition / Alerte de température / Pair ou impair
- 6.2 elif : Remettre les cas dans l’ordre / Attribuer une mention / Classer des tensions
- 6.3 and, or, not : Corriger un opérateur / Valider un intervalle / Contrôle d’accès
- 6.4 Filtrer une liste : Corriger un compteur / Trouver le minimum / Fréquence d’acides aminés
- 6.5 break, continue : Déplacer un break / Ignorer les valeurs nulles / Recherche des nombres premiers
- 6.6 Décimaux : Réparer un test d’égalité / Ajouter une tolérance / Contrôler une pièce usinée
