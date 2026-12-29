import { loadPyodide } from "pyodide";
import type { PyodideInterface } from "pyodide";
import { evaluateCode } from "./evaluator";
import type { ExerciseObjective } from "../content/schema";
import type { ExecutionResult } from "./runner";

type WorkerRequest = {
  id: number;
  code: string;
  objectives: ExerciseObjective[];
};

type WorkerResponse =
  | { type: "ready" }
  | { type: "load_error"; error: string }
  | { type: "variant_start"; id: number; caseIndex: number; context: string }
  | { type: "result"; id: number; result: ExecutionResult };

const workerScope = self as DedicatedWorkerGlobalScope;
let pyodide: PyodideInterface | undefined;

async function initialize(): Promise<void> {
  try {
    pyodide = await loadPyodide({
      indexURL: new URL(
        `${import.meta.env.BASE_URL}pyodide/`,
        workerScope.location.href,
      ).href,
    });
    workerScope.postMessage({ type: "ready" } satisfies WorkerResponse);
  } catch (error) {
    workerScope.postMessage({
      type: "load_error",
      error: error instanceof Error ? error.message : String(error),
    } satisfies WorkerResponse);
  }
}

workerScope.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  if (!pyodide) {
    return;
  }

  const { id, code, objectives } = event.data;
  void evaluateCode(pyodide, code, objectives, (caseIndex, context) => {
    workerScope.postMessage({
      type: "variant_start",
      id,
      caseIndex,
      context,
    } satisfies WorkerResponse);
  })
    .then((result) => {
      workerScope.postMessage({ type: "result", id, result } satisfies WorkerResponse);
    })
    .catch((error: unknown) => {
      workerScope.postMessage({
        type: "result",
        id,
        result: {
          output: "",
          error: error instanceof Error ? error.message : String(error),
          objectives: [],
        },
      } satisfies WorkerResponse);
    });
});

void initialize();
