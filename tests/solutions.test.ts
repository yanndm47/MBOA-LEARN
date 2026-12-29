import { readdir, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadPyodide } from "pyodide";
import { parse } from "yaml";
import { validateLesson } from "../src/content/schema";
import { evaluateCode } from "../src/python/evaluator";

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
  let pyodide: Awaited<ReturnType<typeof loadPyodide>>;

  beforeAll(async () => {
    pyodide = await loadPyodide({
      indexURL: resolve(process.cwd(), "node_modules", "pyodide"),
    });
  }, 30000);

  it(
    "vérifie les solutions et les codes de départ de tous les fichiers YAML",
    async () => {
      const contentDirectory = resolve(process.cwd(), "content");
      const files = await findYamlFiles(contentDirectory);
      expect(files.length, "Aucun fichier YAML trouvé dans content/.").toBeGreaterThan(0);

      for (const file of files) {
        const lesson = validateLesson(parse(await readFile(file, "utf8")));

        for (const exercise of lesson.exercices) {
          const solutionResult = await evaluateCode(
            pyodide,
            exercise.solution,
            exercise.objectifs,
          );
          expect(solutionResult.error, `${exercise.id}: erreur dans la solution.`).toBeNull();
          expect(
            solutionResult.objectives.every((objective) => objective.passed),
            `${exercise.id}: la solution ne réussit pas tous les objectifs.`,
          ).toBe(true);

          const startResult = await evaluateCode(
            pyodide,
            exercise.code_depart,
            exercise.objectifs,
          );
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
