# Tâche 1 : le socle

Respecte `.github/copilot-instructions.md`.

## À créer
1. `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` (React + TypeScript).
2. `src/python/worker.ts` : charge Pyodide et exécute le code.
3. `src/python/runner.ts` : `run(code)` et `check(code, objectifs)`, résultat objectif par objectif. Arrêt après 5 s, puis worker recréé.
4. `src/content/schema.ts` et `loader.ts` : lecture et validation des YAML.
5. `src/progress/store.ts` : XP, exercices terminés, série, brouillons, export, import.
6. `content/ch02/l03.yaml` : une leçon d'exemple (un reparer, un completer, un construire).
7. `src/App.tsx` : page d'essai sans design (zone de code, boutons Exécuter et Soumettre, résultat).
8. Tests Vitest dans `tests/` pour la validation du contenu et la progression.

## Critères d'acceptation
- `npm test` passe et `npm run build` crée `dist`.
- `P = U**2 / R` avec U=12 et R=4 réussit ; `P = U / R` affiche le message du test.
- `while True: pass` est arrêté en moins de 6 s et l'exécution suivante fonctionne.
- Après rechargement de la page, les XP sont conservés.
