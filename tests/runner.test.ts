import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPyodide } from "pyodide";
import { resolve } from "node:path";
import type { ExerciseObjective } from "../src/content/schema";
import { evaluateCode } from "../src/python/evaluator";
import { createRunner, type ExecutionResult } from "../src/python/runner";

interface MessageData {
  type: "ready" | "load_error" | "result";
  id?: number;
  error?: string;
  result?: ExecutionResult;
}

class SimulatedWorker {
  onmessage: ((event: MessageEvent<MessageData>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  hang = false;

  constructor(autoReady = true) {
    if (autoReady) {
      queueMicrotask(() => this.signalReady());
    }
  }

  signalReady(): void {
    this.onmessage?.(new MessageEvent("message", { data: { type: "ready" } }));
  }

  postMessage(request: { id: number; code: string }): void {
    if (!this.hang) {
      queueMicrotask(() =>
        this.onmessage?.(
          new MessageEvent("message", {
            data: {
              type: "result",
              id: request.id,
              result: {
                output: request.code,
                error: null,
                objectives: [
                  { id: "o1", text: "Premier", passed: true, message: "OK" },
                  { id: "o2", text: "Deuxième", passed: false, message: "À corriger" },
                ],
              },
            },
          }),
        ),
      );
    }
  }

  terminate(): void {
    this.terminated = true;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("runner Python", () => {
  it("vérifie chaque objectif et ignore les noms des commentaires et chaînes", async () => {
    const pyodide = await loadPyodide({
      indexURL: resolve(process.cwd(), "node_modules", "pyodide"),
    });
    const objectives: ExerciseObjective[] = [
      {
        texte: "P contient le bon résultat",
        test: { variable: "P", attendu: 36, message: "Vérifie le calcul." },
      },
      {
        texte: "Le résultat est affiché",
        test: { sortie: "36.0", message: "Affiche P." },
      },
      {
        texte: "Le code utilise U et R",
        test: { code_utilise: ["U", "R"], message: "Utilise U et R." },
      },
      {
        texte: "Les noms dans les commentaires et chaînes sont exclus",
        test: { code_utilise: ["COMMENTAIRE", "CHAINE"], message: "Ces noms ne comptent pas." },
      },
    ];

    const result = await evaluateCode(
      pyodide,
      'U = 12\nR = 4\nP = U ** 2 / R\nprint(P)\n# COMMENTAIRE\n"CHAINE"',
      objectives,
    );

    expect(result.error).toBeNull();
    expect(result.objectives.map((objective) => objective.passed)).toEqual([
      true,
      true,
      true,
      false,
    ]);

    const failedCalculation = await evaluateCode(
      pyodide,
      "U = 12\nR = 4\nP = U / R\nprint(P)",
      objectives.slice(0, 3),
    );
    expect(failedCalculation.objectives.map((objective) => objective.passed)).toEqual([
      false,
      false,
      true,
    ]);
    expect(failedCalculation.objectives[0].message).toBe("Vérifie le calcul.");

    const commentResult = await evaluateCode(
      pyodide,
      'print("# commentaire uniquement dans une chaîne")\n# commentaire attendu\nprint("Prêt")',
      [
        {
          texte: "Le commentaire existe",
          test: { commentaire: "commentaire attendu", message: "Ajoute le commentaire." },
        },
        {
          texte: "Le texte imprimé ne devient pas un commentaire",
          test: {
            commentaire: "commentaire uniquement dans une chaîne",
            message: "Le texte d’une chaîne n’est pas un commentaire.",
          },
        },
      ],
    );
    expect(commentResult.error).toBeNull();
    expect(commentResult.objectives.map((objective) => objective.passed)).toEqual([true, false]);

    const callObjective: ExerciseObjective = {
      texte: "Le code appelle int().",
      test: { appel: "int", message: "Utilise l’appel int()." },
    };
    const additionObjective: ExerciseObjective = {
      texte: "L’expression utilise +.",
      test: { operateur: "+", message: "Utilise l’opérateur +." },
    };
    const multiplicationObjective: ExerciseObjective = {
      texte: "L’expression utilise *.",
      test: { operateur: "*", message: "Utilise l’opérateur *." },
    };
    const scientificNotationLowerObjective: ExerciseObjective = {
      texte: "Le code contient 3e-6 en notation scientifique.",
      test: {
        notation_scientifique: "3e-6",
        message: "Écris le nombre avec un exposant en notation scientifique.",
      },
    };
    const scientificNotationUpperObjective: ExerciseObjective = {
      texte: "Le code accepte E majuscule en notation scientifique.",
      test: {
        notation_scientifique: "3E-6",
        message: "Écris le nombre avec un exposant en notation scientifique.",
      },
    };
    const syntaxObjectives = [
      callObjective,
      additionObjective,
      multiplicationObjective,
      scientificNotationLowerObjective,
      scientificNotationUpperObjective,
    ];
    const syntaxResult = await evaluateCode(
      pyodide,
      'mesure = int("12")\nreference = "CAP" + "-204"\nmotif_a = "ba" * 3\nmotif_b = 3 * "ba"\npetit = 3e-6\ngrand = 3E-6',
      syntaxObjectives,
    );
    const syntaxInTextResult = await evaluateCode(
      pyodide,
      'contenu = "int(12) + ba * 3 et 3e-6"\n# int(12) + "ba" * 3 ; 3E-6',
      syntaxObjectives,
    );
    expect(syntaxResult.error).toBeNull();
    expect(syntaxResult.objectives.map((objective) => objective.passed)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(syntaxInTextResult.error).toBeNull();
    expect(syntaxInTextResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);

    const reversedMultiplicationResult = await evaluateCode(
      pyodide,
      'motif = 3 * "ba"',
      [multiplicationObjective],
    );
    expect(reversedMultiplicationResult.objectives[0].passed).toBe(true);

    const displaySyntaxObjectives: ExerciseObjective[] = [
      {
        texte: "print() utilise sep.",
        test: {
          print_option: { nom: "sep", valeur: " | " },
          message: "Vérifie sep dans print().",
        },
      },
      {
        texte: "print() utilise end.",
        test: {
          print_option: { nom: "end", valeur: "!" },
          message: "Vérifie end dans print().",
        },
      },
      {
        texte: "Une f-string est passée à print().",
        test: { f_string: true, message: "Affiche une f-string." },
      },
      {
        texte: "Une f-string utilise le format .2f dans print().",
        test: { format_spec: ".2f", message: "Vérifie le format .2f dans print()." },
      },
    ];
    const displayedSyntaxResult = await evaluateCode(
      pyodide,
      `valeur = 21.346
print("Tension", valeur, sep=' | ')
print(f"Valeur : {valeur:.2f}", end="!")`,
      displaySyntaxObjectives,
    );
    const unusedSyntaxResult = await evaluateCode(
      pyodide,
      `valeur = 21.346
non_affiche = f"Valeur : {valeur:.2f}"
print("Tension | 21.346")`,
      displaySyntaxObjectives,
    );
    expect(displayedSyntaxResult.objectives.map((objective) => objective.passed)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(unusedSyntaxResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      false,
      false,
      false,
    ]);

    const whitespaceResult = await evaluateCode(
      pyodide,
      'print("Entête")\nprint("A  B")\nprint("Fin")',
      [
        {
          texte: "La sortie avec deux espaces est exacte.",
          test: {
            sortie: "Entête\nA  B\nFin",
            message: "Les espaces internes doivent correspondre.",
          },
        },
        {
          texte: "La sortie avec un espace ne correspond pas.",
          test: {
            sortie: "Entête\nA B\nFin",
            message: "Les espaces internes doivent correspondre.",
          },
        },
      ],
    );
    expect(whitespaceResult.output).toBe("Entête\nA  B\nFin\n");
    expect(whitespaceResult.objectives.map((objective) => objective.passed)).toEqual([
      true,
      false,
    ]);
    expect(whitespaceResult.objectives[1].message).toContain(
      "Sortie attendue : Entête↵A·B↵Fin ; sortie obtenue : Entête↵A··B↵Fin.",
    );

    const printInLoopObjective: ExerciseObjective = {
      texte: "print() est exécuté dans la boucle for.",
      test: {
        dans_boucle: { type: "for", appel: "print" },
        message: "Place l’affichage dans le corps de la boucle.",
      },
    };
    const loopPrintResult = await evaluateCode(
      pyodide,
      'for valeur in [2, 3]:\n    print(valeur)',
      [printInLoopObjective],
    );
    const emptyLoopResult = await evaluateCode(
      pyodide,
      'for valeur in []:\n    print(valeur)\nprint("2")',
      [printInLoopObjective],
    );
    const outsidePrintResult = await evaluateCode(
      pyodide,
      "for valeur in [2]:\n    pass\nprint(valeur)",
      [printInLoopObjective],
    );
    expect(loopPrintResult.objectives[0].passed).toBe(true);
    expect(emptyLoopResult.objectives[0].passed).toBe(false);
    expect(outsidePrintResult.objectives[0].passed).toBe(false);

    const accumulationObjective: ExerciseObjective = {
      texte: "total est calculé dans la boucle avec chaque mesure.",
      test: {
        dans_boucle: {
          type: "for",
          variable: "total",
          operation: "+",
          source: "mesure",
          cumul: true,
        },
        message: "Accumule chaque mesure dans la boucle.",
      },
    };
    const augmentedAccumulationResult = await evaluateCode(
      pyodide,
      "total = 0\nfor mesure in [10, 20, 25]:\n    total += mesure",
      [accumulationObjective],
    );
    const assignedAccumulationResult = await evaluateCode(
      pyodide,
      "total = 0\nfor mesure in [10, 20, 25]:\n    total = total + mesure",
      [accumulationObjective],
    );
    const overwrittenAccumulationResult = await evaluateCode(
      pyodide,
      "total = 0\nfor mesure in [10, 20, 25]:\n    total += mesure\ntotal = 55",
      [accumulationObjective],
    );
    const noEffectAccumulationResult = await evaluateCode(
      pyodide,
      "total = 0\nfor mesure in [10, 20, 25]:\n    total += 0\ntotal = 55",
      [accumulationObjective],
    );
    const emptyAccumulationResult = await evaluateCode(
      pyodide,
      "total = 55\nfor mesure in []:\n    total += mesure",
      [accumulationObjective],
    );
    const noEffectWithoutReassignmentResult = await evaluateCode(
      pyodide,
      "total = 0\nfor mesure in [10, 20, 25]:\n    total += 0",
      [accumulationObjective],
    );
    expect(augmentedAccumulationResult.objectives[0].passed).toBe(true);
    expect(assignedAccumulationResult.objectives[0].passed).toBe(true);
    expect(overwrittenAccumulationResult.objectives[0].passed).toBe(false);
    expect(noEffectAccumulationResult.objectives[0].passed).toBe(false);
    expect(emptyAccumulationResult.objectives[0].passed).toBe(false);
    expect(noEffectWithoutReassignmentResult.objectives[0].passed).toBe(false);

    const nestedLoopObjective: ExerciseObjective = {
      texte: "L’affichage est dans deux boucles for imbriquées.",
      test: {
        dans_boucle: { type: "for", appel: "print", niveau: 2 },
        message: "Place l’affichage dans la boucle interne.",
      },
    };
    const nestedLoopResult = await evaluateCode(
      pyodide,
      "for ligne in [1, 2]:\n    for colonne in [1, 2]:\n        print(ligne, colonne)",
      [nestedLoopObjective],
    );
    const singleLoopResult = await evaluateCode(
      pyodide,
      "for ligne in [1, 2]:\n    print(ligne)",
      [nestedLoopObjective],
    );
    expect(nestedLoopResult.objectives[0].passed).toBe(true);
    expect(singleLoopResult.objectives[0].passed).toBe(false);

    const whilePrintResult = await evaluateCode(
      pyodide,
      "compteur = 0\nwhile compteur < 2:\n    print(compteur)\n    compteur += 1",
      [
        {
          texte: "print() est exécuté dans la boucle while.",
          test: {
            dans_boucle: { type: "while", appel: "print" },
            message: "Place l’affichage dans le corps de while.",
          },
        },
      ],
    );
    expect(whilePrintResult.objectives[0].passed).toBe(true);

    const truncatedOutput = await evaluateCode(
      pyodide,
      'print("x" * 20000)',
      [
        {
          texte: "Une sortie tronquée ne valide pas cet objectif.",
          test: {
            sortie: `${"x".repeat(20000)}\n[Sortie tronquée : limite de 20 000 caractères atteinte.]`,
            message: "La sortie dépasse la limite.",
          },
        },
      ],
    );
    expect(truncatedOutput.output).toContain("Sortie tronquée");
    expect(truncatedOutput.output.length).toBeLessThan(20100);
    expect(truncatedOutput.objectives[0].passed).toBe(false);
    expect(truncatedOutput.objectives[0].message).toContain("La sortie a été tronquée.");
  }, 30000);

  it("vérifie les tests AST ciblés des listes", async () => {
    const pyodide = await loadPyodide({
      indexURL: resolve(process.cwd(), "node_modules", "pyodide"),
    });
    const exactListObjective: ExerciseObjective = {
      texte: "La liste conserve l’ordre et les types attendus.",
      test: {
        liste_exacte: {
          variable: "valeurs",
          attendu: [1, { type: "float", valeur: 1 }, true, [1, { type: "float", valeur: 1 }, true]],
        },
        message: "Vérifie l’ordre et le type de chaque valeur.",
      },
    };
    const exactListResult = await evaluateCode(
      pyodide,
      "valeurs = [1, 1.0, True, [1, 1.0, True]]",
      [exactListObjective],
    );
    const integerForBooleanResult = await evaluateCode(
      pyodide,
      "valeurs = [1, 1.0, True, [1, 1.0, True]]",
      [
        {
          ...exactListObjective,
          test: {
            liste_exacte: {
              variable: "valeurs",
              attendu: [1, { type: "float", valeur: 1 }, 1, [1, { type: "float", valeur: 1 }, 1]],
            },
            message: "Le booléen ne doit pas être confondu avec un entier.",
          },
        },
      ],
    );
    const integerForFloatResult = await evaluateCode(
      pyodide,
      "valeurs = [1]",
      [
        {
          texte: "Un entier ne correspond pas à un flottant.",
          test: {
            liste_exacte: {
              variable: "valeurs",
              attendu: [{ type: "float", valeur: 1 }],
            },
            message: "Vérifie le type numérique.",
          },
        },
      ],
    );
    const floatForIntegerResult = await evaluateCode(
      pyodide,
      "valeurs = [1.0]",
      [
        {
          texte: "Un flottant ne correspond pas à un entier.",
          test: {
            liste_exacte: { variable: "valeurs", attendu: [1] },
            message: "Vérifie le type numérique.",
          },
        },
      ],
    );
    const wrongOrderResult = await evaluateCode(
      pyodide,
      'valeurs = ["A", "B"]',
      [
        {
          texte: "L’ordre de la liste est exact.",
          test: {
            liste_exacte: { variable: "valeurs", attendu: ["B", "A"] },
            message: "Vérifie l’ordre des éléments.",
          },
        },
      ],
    );
    expect(exactListResult.objectives[0].passed).toBe(true);
    expect(integerForBooleanResult.objectives[0].passed).toBe(false);
    expect(integerForFloatResult.objectives[0].passed).toBe(false);
    expect(floatForIntegerResult.objectives[0].passed).toBe(false);
    expect(wrongOrderResult.objectives[0].passed).toBe(false);

    const sliceObjective: ExerciseObjective = {
      texte: "weekend provient d’une tranche de semaine.",
      test: {
        tranche: { variable: "weekend", source: "semaine" },
        message: "Crée weekend avec une tranche de semaine.",
      },
    };
    const sliceResult = await evaluateCode(
      pyodide,
      'semaine = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]\nweekend = semaine[-2:]',
      [sliceObjective],
    );
    const unusedSliceResult = await evaluateCode(
      pyodide,
      'semaine = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]\ninutile = semaine[5:]\nweekend = ["sam", "dim"]',
      [sliceObjective],
    );
    const overwrittenSliceResult = await evaluateCode(
      pyodide,
      'semaine = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]\nweekend = semaine[5:]\nweekend = ["sam", "dim"]',
      [sliceObjective],
    );
    expect(sliceResult.objectives[0].passed).toBe(true);
    expect(unusedSliceResult.objectives[0].passed).toBe(false);
    expect(overwrittenSliceResult.objectives[0].passed).toBe(false);

    const copyObjectives: ExerciseObjective[] = [
      {
        texte: "La copie vient de l’original et désigne une autre liste.",
        test: {
          copie_liste: { variable: "copie", source: "originale" },
          message: "Construis une copie indépendante à partir de originale.",
        },
      },
      {
        texte: "L’original reste inchangé.",
        test: {
          liste_exacte: { variable: "originale", attendu: [1, 2] },
          message: "Vérifie que la modification de la copie n’a pas touché originale.",
        },
      },
      {
        texte: "La copie contient la modification attendue.",
        test: {
          liste_exacte: { variable: "copie", attendu: [99, 2] },
          message: "Vérifie le contenu de copie.",
        },
      },
    ];
    const copyForms = [
      "copie = originale[:]",
      "copie = list(originale)",
      "copie = originale.copy()",
    ];
    for (const copyForm of copyForms) {
      const result = await evaluateCode(
        pyodide,
        `originale = [1, 2]\n${copyForm}\ncopie[0] = 99`,
        copyObjectives,
      );
      expect(result.objectives.map((objective) => objective.passed)).toEqual([
        true,
        true,
        true,
      ]);
    }

    const aliasResult = await evaluateCode(
      pyodide,
      "originale = [1, 2]\ncopie = originale\ncopie[0] = 99",
      copyObjectives,
    );
    const handEnteredResult = await evaluateCode(
      pyodide,
      "originale = [1, 2]\ncopie = [1, 2]\ncopie[0] = 99",
      copyObjectives,
    );
    const partialSliceResult = await evaluateCode(
      pyodide,
      "originale = [1, 2]\ncopie = originale[1:]\ncopie[0] = 99",
      copyObjectives,
    );
    const overwrittenCopyResult = await evaluateCode(
      pyodide,
      "originale = [1, 2]\ncopie = originale[:]\ncopie = [1, 2]\ncopie[0] = 99",
      copyObjectives,
    );
    expect(aliasResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      false,
      true,
    ]);
    expect(handEnteredResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      true,
      true,
    ]);
    expect(partialSliceResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      true,
      false,
    ]);
    expect(overwrittenCopyResult.objectives.map((objective) => objective.passed)).toEqual([
      false,
      true,
      true,
    ]);
  }, 30000);

  it("renvoie le résultat de chaque objectif individuellement", async () => {
    const worker = new SimulatedWorker();
    const objectives: ExerciseObjective[] = [];
    const runner = createRunner({ workerFactory: () => worker, timeoutMs: 100 });

    const result = await runner.check("code", objectives);

    expect(result.objectives.map((objective) => objective.passed)).toEqual([true, false]);
    expect(result.objectives[1].message).toBe("À corriger");
  });

  it("arrête un worker bloqué après le délai d’exécution", async () => {
    vi.useFakeTimers();
    const workers: SimulatedWorker[] = [];
    const runner = createRunner({
      timeoutMs: 5000,
      workerFactory: () => {
        const worker = new SimulatedWorker();
        if (workers.length === 0) {
          worker.hang = true;
        }
        workers.push(worker);
        return worker;
      },
    });

    const execution = runner.run("while True: pass");
    await vi.waitFor(() => expect(runner.status).toBe("ready"));
    await vi.advanceTimersByTimeAsync(5000);
    const result = await execution;

    expect(result.timedOut).toBe(true);
    expect(result.error).toBe(
      "Exécution interrompue après 5 secondes. Vérifie que la boucle se termine.",
    );
    expect(workers[0].terminated).toBe(true);
    await vi.waitFor(() => expect(runner.status).toBe("ready"));
    expect(workers).toHaveLength(2);
    const recoveredResult = await runner.run("print('après interruption')");
    expect(recoveredResult.error).toBeNull();
    expect(recoveredResult.output).toBe("print('après interruption')");
  });

  it("ne compte pas le chargement de Pyodide dans le délai d’exécution", async () => {
    vi.useFakeTimers();
    let worker: SimulatedWorker | undefined;
    const runner = createRunner({
      timeoutMs: 5000,
      workerFactory: () => {
        worker = new SimulatedWorker(false);
        return worker;
      },
    });

    const execution = runner.run("print('prêt')");
    await vi.advanceTimersByTimeAsync(5001);
    expect(runner.status).toBe("loading");
    expect(worker?.terminated).toBe(false);

    worker?.signalReady();
    const result = await execution;
    expect(result.output).toBe("print('prêt')");
    expect(result.timedOut).toBeUndefined();
  });
});
