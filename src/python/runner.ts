import type { ExerciseObjective } from "../content/schema";

export interface ObjectiveResult {
  id: string;
  text: string;
  passed: boolean;
  message: string;
}

export interface ExecutionResult {
  output: string;
  error: string | null;
  objectives: ObjectiveResult[];
  timedOut?: boolean;
}

export type RunnerStatus = "loading" | "ready" | "error";

interface WorkerRequest {
  id: number;
  code: string;
  objectives: ExerciseObjective[];
}

interface WorkerResponse {
  type: "ready" | "load_error" | "variant_start" | "result";
  id?: number;
  error?: string;
  caseIndex?: number;
  context?: string;
  result?: ExecutionResult;
}

interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: WorkerRequest): void;
  terminate(): void;
}

export interface PythonRunner {
  status: RunnerStatus;
  subscribe(listener: (status: RunnerStatus) => void): () => void;
  retry(): void;
  run(code: string): Promise<ExecutionResult>;
  check(code: string, objectives: ExerciseObjective[]): Promise<ExecutionResult>;
}

interface RunnerOptions {
  workerFactory?: () => WorkerLike;
  timeoutMs?: number;
}

interface PendingRequest {
  id: number;
  resolve(result: ExecutionResult): void;
  timer: ReturnType<typeof setTimeout>;
  timeoutContext?: string;
}

export function createRunner(options: RunnerOptions = {}): PythonRunner {
  const workerFactory =
    options.workerFactory ??
    (() =>
      new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      }));
  const timeoutMs = options.timeoutMs ?? 5000;
  const timeoutSeconds = Math.ceil(timeoutMs / 1000);
  const timeoutMessage = (context?: string) =>
    `${context ? `${context} : ` : ""}Exécution interrompue après ${timeoutSeconds} ` +
    `${timeoutSeconds === 1 ? "seconde" : "secondes"}. Vérifie que la boucle se termine.`;
  const listeners = new Set<(status: RunnerStatus) => void>();
  let worker: WorkerLike | undefined;
  let status: RunnerStatus = "loading";
  let started = false;
  let nextId = 0;
  let pending: PendingRequest | undefined;
  let readiness: Promise<void>;
  let resolveReadiness: (() => void) | undefined;
  let rejectReadiness: ((error: Error) => void) | undefined;
  let readinessSettled = false;

  const setStatus = (nextStatus: RunnerStatus) => {
    status = nextStatus;
    for (const listener of listeners) {
      listener(status);
    }
  };

  const makeReadiness = () => {
    readinessSettled = false;
    readiness = new Promise<void>((resolve, reject) => {
      resolveReadiness = resolve;
      rejectReadiness = reject;
    });
    void readiness.catch(() => undefined);
  };

  const startWorker = () => {
    started = true;
    setStatus("loading");
    makeReadiness();
    worker = undefined;
    try {
      worker = workerFactory();
    } catch (error) {
      const failure =
        error instanceof Error ? error : new Error("Impossible de démarrer le worker Python.");
      readinessSettled = true;
      rejectReadiness?.(failure);
      setStatus("error");
      return;
    }
    const activeWorker = worker;
    activeWorker.onmessage = ({ data }) => {
      if (data.type === "ready") {
        readinessSettled = true;
        resolveReadiness?.();
        setStatus("ready");
        return;
      }

      if (data.type === "load_error") {
        const error = new Error(data.error ?? "Impossible de charger Python.");
        readinessSettled = true;
        rejectReadiness?.(error);
        setStatus("error");
        return;
      }

      const activeRequest = pending;
      if (
        data.type === "variant_start" &&
        activeRequest &&
        activeRequest.id === data.id
      ) {
        activeRequest.timeoutContext =
          `Cas ${data.caseIndex} (${data.context ?? "entrées inconnues"})`;
        clearTimeout(activeRequest.timer);
        activeRequest.timer = setTimeout(() => {
          if (pending !== activeRequest) {
            return;
          }
          pending = undefined;
          activeWorker.terminate();
          activeRequest.resolve({
            output: "",
            error: timeoutMessage(activeRequest.timeoutContext),
            objectives: [],
            timedOut: true,
          });
          startWorker();
        }, timeoutMs);
        return;
      }
      if (
        data.type === "result" &&
        activeRequest &&
        activeRequest.id === data.id &&
        data.result
      ) {
        clearTimeout(activeRequest.timer);
        const resolve = activeRequest.resolve;
        pending = undefined;
        setStatus("ready");
        resolve(data.result);
      }
    };
    activeWorker.onerror = (event) => {
      const error = new Error(event.message || "Erreur du worker Python.");
      if (!readinessSettled) {
        readinessSettled = true;
        rejectReadiness?.(error);
      }
      if (pending) {
        clearTimeout(pending.timer);
        const resolve = pending.resolve;
        pending = undefined;
        resolve({ output: "", error: error.message, objectives: [] });
      }
      setStatus("error");
    };
  };

  const execute = async (
    code: string,
    objectives: ExerciseObjective[],
  ): Promise<ExecutionResult> => {
    if (!started) {
      startWorker();
    }
    await readiness;
    if (pending) {
      throw new Error("Une exécution Python est déjà en cours.");
    }
    const activeWorker = worker;
    if (!activeWorker) {
      return {
        output: "",
        error: "Le worker Python n’est pas disponible. Réessaie de le charger.",
        objectives: [],
      };
    }

    return new Promise<ExecutionResult>((resolve) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        const activeRequest = pending;
        if (!activeRequest || activeRequest.id !== id) {
          return;
        }

        pending = undefined;
        activeWorker.terminate();
        activeRequest.resolve({
          output: "",
          error: timeoutMessage(activeRequest.timeoutContext),
          objectives: [],
          timedOut: true,
        });
        startWorker();
      }, timeoutMs);

      pending = { id, resolve, timer };
      try {
        activeWorker.postMessage({ id, code, objectives });
      } catch (error) {
        clearTimeout(timer);
        pending = undefined;
        setStatus("error");
        resolve({
          output: "",
          error: error instanceof Error ? error.message : String(error),
          objectives: [],
        });
      }
    });
  };

  return {
    get status() {
      return status;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(status);
      if (!started) {
        startWorker();
      }
      return () => listeners.delete(listener);
    },
    retry() {
      if (pending) {
        return;
      }
      if (worker) {
        worker.terminate();
      }
      startWorker();
    },
    run(code) {
      return execute(code, []);
    },
    check(code, objectives) {
      return execute(code, objectives);
    },
  };
}

export const pythonRunner = createRunner();
