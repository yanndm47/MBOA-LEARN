import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { validateLesson } from "../src/content/schema";
import { readFile } from "node:fs/promises";

describe("validation du contenu", () => {
  it("valide la leçon YAML d’exemple et ses trois types d’exercice", async () => {
    const source = await readFile(new URL("../content/ch02/l03.yaml", import.meta.url), "utf8");
    const lesson = validateLesson(parse(source));

    expect(lesson.exercices.map((exercise) => exercise.type)).toEqual([
      "reparer",
      "completer",
      "construire",
    ]);
  });

  it("rejette une leçon qui ne contient pas trois exercices", () => {
    expect(() => validateLesson({ id: "x", titre: "Test", exercices: [] })).toThrow(
      /exactement trois exercices/,
    );
  });
});
