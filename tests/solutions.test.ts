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
  | { type: "result"; id: number; result: ExecutionResult };

interface PendingEvaluation {
  resolve(result: ExecutionResult): void;
  timer: ReturnType<typeof setTimeout>;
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
        const pending = pendingEvaluations.get(message.id);
        if (pending) {
          clearTimeout(pending.timer);
          pendingEvaluations.delete(message.id);
          pending.resolve(message.result);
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
    const timer = setTimeout(async () => {
      pendingEvaluations.delete(id);
      if (evaluatorWorker === worker) {
        evaluatorWorker = undefined;
        evaluatorReady = undefined;
      }
      await worker.terminate();
      resolveResult(
        errorResult(
          "Exécution interrompue après 5 secondes. Vérifie que la boucle se termine.",
          true,
        ),
      );
    }, evaluationTimeoutMs);
    pendingEvaluations.set(id, { resolve: resolveResult, timer });
    try {
      worker.postMessage({ id, code, objectives });
    } catch (error) {
      clearTimeout(timer);
      pendingEvaluations.delete(id);
      resolveResult(errorResult(error instanceof Error ? error.message : String(error)));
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
