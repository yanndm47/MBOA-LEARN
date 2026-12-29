import { readdir, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { ExerciseObjective } from "../src/content/schema";
import type { ExecutionResult } from "../src/python/runner";
import { validateLesson } from "../src/content/schema";

type SolutionWorkerResponse =
  | { type: "ready" }
  | { type: "load_error"; error: string }
  | { type: "variant_start"; id: number; caseIndex: number; context: string }
  | { type: "result"; id: number; result: ExecutionResult };

interface PendingEvaluation {
  resolve(result: ExecutionResult): void;
  timer: ReturnType<typeof setTimeout>;
  worker: Worker;
}

const evaluationTimeoutMs = 5000;
const pendingEvaluations = new Map<number, PendingEvaluation>();
let evaluatorWorker: Worker | undefined;
let evaluatorReady: Promise<void> | undefined;
let nextEvaluationId = 0;

function errorResult(message: string, timedOut = false): ExecutionResult {
  return {
    output: "",
    error: message,
    objectives: [],
    ...(timedOut ? { timedOut: true } : {}),
  };
}

function armEvaluationTimeout(
  id: number,
  pending: PendingEvaluation,
  context?: string,
): void {
  clearTimeout(pending.timer);
  pending.timer = setTimeout(async () => {
    if (pendingEvaluations.get(id) !== pending) {
      return;
    }
    pendingEvaluations.delete(id);
    if (evaluatorWorker === pending.worker) {
      evaluatorWorker = undefined;
      evaluatorReady = undefined;
    }
    await pending.worker.terminate();
    const prefix = context ? `${context} : ` : "";
    resolvePending(
      pending,
      errorResult(
        `${prefix}Exécution interrompue après 5 secondes. Vérifie que la boucle se termine.`,
        true,
      ),
    );
  }, evaluationTimeoutMs);
}

function resolvePending(
  pending: PendingEvaluation,
  result: ExecutionResult,
): void {
  clearTimeout(pending.timer);
  pending.resolve(result);
}

function ensureEvaluatorWorker(): Promise<Worker> {
  if (!evaluatorWorker || !evaluatorReady) {
    const worker = new Worker(new URL("./solutions-worker.mjs", import.meta.url));
    evaluatorWorker = worker;
    evaluatorReady = new Promise<void>((resolveReady, rejectReady) => {
      worker.on("message", (message: SolutionWorkerResponse) => {
        if (message.type === "ready") {
          resolveReady();
          return;
        }
        if (message.type === "load_error") {
          if (evaluatorWorker === worker) {
            evaluatorWorker = undefined;
            evaluatorReady = undefined;
            void worker.terminate();
          }
          rejectReady(new Error(message.error));
          return;
        }
        if (message.type === "variant_start") {
          const pending = pendingEvaluations.get(message.id);
          if (pending) {
            armEvaluationTimeout(
              message.id,
              pending,
              `Cas ${message.caseIndex} (${message.context})`,
            );
          }
          return;
        }
        const pending = pendingEvaluations.get(message.id);
        if (pending) {
          pendingEvaluations.delete(message.id);
          resolvePending(pending, message.result);
        }
      });
      worker.on("error", (error) => {
        if (evaluatorWorker === worker) {
          evaluatorWorker = undefined;
          evaluatorReady = undefined;
        }
        const failure = error instanceof Error ? error : new Error(String(error));
        rejectReady(failure);
        for (const [id, pending] of pendingEvaluations) {
          clearTimeout(pending.timer);
          pending.resolve(errorResult(failure.message));
          pendingEvaluations.delete(id);
        }
      });
      worker.on("exit", (code) => {
        if (evaluatorWorker === worker) {
          evaluatorWorker = undefined;
          evaluatorReady = undefined;
        }
        if (code !== 0) {
          const error = new Error(`Le worker de test s’est arrêté (code ${code}).`);
          rejectReady(error);
          for (const [id, pending] of pendingEvaluations) {
            clearTimeout(pending.timer);
            pending.resolve(errorResult(error.message));
            pendingEvaluations.delete(id);
          }
        }
      });
    });
  }

  const worker = evaluatorWorker;
  const ready = evaluatorReady;
  return ready.then(() => {
    if (!worker) {
      throw new Error("Le worker Pyodide de test n’est pas disponible.");
    }
    return worker;
  });
}

async function evaluateWithTimeout(
  code: string,
  objectives: ExerciseObjective[],
): Promise<ExecutionResult> {
  let worker: Worker;
  try {
    worker = await ensureEvaluatorWorker();
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : String(error));
  }

  const id = ++nextEvaluationId;
  return new Promise<ExecutionResult>((resolveResult) => {
    const pending: PendingEvaluation = {
      resolve: resolveResult,
      timer: setTimeout(() => undefined, evaluationTimeoutMs),
      worker,
    };
    pendingEvaluations.set(id, pending);
    armEvaluationTimeout(id, pending);
    try {
      worker.postMessage({ id, code, objectives });
    } catch (error) {
      pendingEvaluations.delete(id);
      resolvePending(
        pending,
        errorResult(error instanceof Error ? error.message : String(error)),
      );
    }
  });
}

afterAll(async () => {
  if (evaluatorWorker) {
    const worker = evaluatorWorker;
    evaluatorWorker = undefined;
    evaluatorReady = undefined;
    await worker.terminate();
  }
});

async function findYamlFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        return findYamlFiles(path);
      }
      return entry.isFile() && extname(entry.name) === ".yaml" ? [path] : [];
    }),
  );
  return nestedFiles.flat().sort();
}

describe("solutions des exercices", () => {
  it(
    "interrompt une variante bloquée sans lancer le cas suivant",
    async () => {
      const result = await evaluateWithTimeout("compteur = 0\nwhile compteur > 0:\n    pass", [
        {
          texte: "Les variantes terminent.",
          test: {
            variantes: {
              entrees: ["compteur"],
              cas: [
                { valeurs: { compteur: 1 }, attendus: { compteur: 1 } },
                { valeurs: { compteur: 0 }, attendus: { compteur: 0 } },
              ],
            },
            message: "Vérifie les variantes.",
          },
        },
      ]);

      expect(result.timedOut).toBe(true);
      expect(result.error).toContain("Cas 1 (compteur=1)");
    },
    30000,
  );

  it(
    "vérifie les solutions et les codes de départ de tous les fichiers YAML",
    async () => {
      const contentDirectory = resolve(process.cwd(), "content");
      const files = await findYamlFiles(contentDirectory);
      expect(files.length, "Aucun fichier YAML trouvé dans content/.").toBeGreaterThan(0);

      for (const file of files) {
        const lesson = validateLesson(parse(await readFile(file, "utf8")));

        for (const exercise of lesson.exercices) {
          const solutionResult = await evaluateWithTimeout(exercise.solution, exercise.objectifs);
          expect(solutionResult.error, `${exercise.id}: erreur dans la solution.`).toBeNull();
          expect(
            solutionResult.objectives.every((objective) => objective.passed),
            `${exercise.id}: la solution ne réussit pas tous les objectifs.`,
          ).toBe(true);

          const startResult = await evaluateWithTimeout(
            exercise.code_depart,
            exercise.objectifs,
          );
          if (exercise.id === "ch05-l06-ex1") {
            expect(startResult.timedOut, `${exercise.id}: le délai Node doit arrêter la boucle.`)
              .toBe(true);
          }
          expect(
            startResult.error !== null ||
              startResult.objectives.some((objective) => !objective.passed),
            `${exercise.id}: le code de départ réussit déjà tous les objectifs.`,
          ).toBe(true);
        }
      }
    },
    120000,
  );
});
