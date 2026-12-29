import { parentPort } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadPyodide } from "pyodide";
import ts from "typescript";

const evaluatorSource = await readFile(
  new URL("../src/python/evaluator.ts", import.meta.url),
  "utf8",
);
const evaluatorJavaScript = ts.transpileModule(evaluatorSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { evaluateCode } = await import(
  `data:text/javascript;base64,${Buffer.from(evaluatorJavaScript).toString("base64")}`
);

async function initialize() {
  try {
    const pyodide = await loadPyodide({
      indexURL: resolve(process.cwd(), "node_modules", "pyodide"),
    });
    parentPort.postMessage({ type: "ready" });
    parentPort.on("message", async ({ id, code, objectives }) => {
      try {
        const result = await evaluateCode(
          pyodide,
          code,
          objectives,
          (caseIndex, context) =>
            parentPort.postMessage({
              type: "variant_start",
              id,
              caseIndex,
              context,
            }),
        );
        parentPort.postMessage({ type: "result", id, result });
      } catch (error) {
        parentPort.postMessage({
          type: "result",
          id,
          result: {
            output: "",
            error: error instanceof Error ? error.message : String(error),
            objectives: [],
          },
        });
      }
    });
  } catch (error) {
    parentPort.postMessage({
      type: "load_error",
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

void initialize();
