import { beforeEach, describe, expect, it } from "vitest";
import {
  completeExercise,
  exportProgress,
  getFailedSubmissions,
  getLastVisitedLesson,
  getProgress,
  importProgress,
  recordFailedSubmission,
  saveDraft,
  setLastVisitedLesson,
} from "../src/progress/store";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    clear: () => values.clear(),
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: createStorage(),
  });
});

describe("progression", () => {
  it("attribue les XP une seule fois et met à jour la série quotidienne", () => {
    expect(completeExercise("ex1", 10, "2026-01-01").xp).toBe(10);
    expect(completeExercise("ex1", 10, "2026-01-01").xp).toBe(10);
    expect(completeExercise("ex2", 20, "2026-01-02").serie).toBe(2);
  });

  it("conserve les brouillons et permet export puis import", () => {
    saveDraft("ex1", "print('bonjour')");
    const serialized = exportProgress();
    localStorage.clear();

    expect(importProgress(serialized, () => true).brouillons.ex1).toBe("print('bonjour')");
    expect(getProgress().brouillons.ex1).toBe("print('bonjour')");
  });

  it("rejette un import JSON invalide", () => {
    expect(() => importProgress("{}")).toThrow(/invalide/);
  });

  it("n’importe pas une progression sans confirmation", () => {
    completeExercise("ex1", 10, "2026-01-01");
    const before = getProgress();
    const replacement = JSON.stringify({ ...before, xp: 999 });

    expect(() => importProgress(replacement, () => false)).toThrow(/annulée/);
    expect(getProgress().xp).toBe(before.xp);
  });

  it("persiste la dernière leçon et les échecs sans changer le format principal", () => {
    setLastVisitedLesson("ch02-l03");
    expect(getLastVisitedLesson()).toBe("ch02-l03");

    expect(recordFailedSubmission("ch02-l03-ex3")).toBe(1);
    expect(recordFailedSubmission("ch02-l03-ex3")).toBe(2);
    expect(getFailedSubmissions("ch02-l03-ex3")).toBe(2);
    expect(JSON.parse(exportProgress())).not.toHaveProperty("lastVisitedLesson");
    expect(JSON.parse(exportProgress())).not.toHaveProperty("failedSubmissions");
  });
});
