import { describe, expect, it } from "vitest";
import { catalogue, catalogueLessons, findCatalogueLesson } from "../src/content/catalogue";

describe("catalogue du voyage", () => {
  it("contient les chapitres, villes et nombres de leçons demandés", () => {
    expect(catalogue.map((chapter) => chapter.city)).toEqual([
      "Douala",
      "Limbé",
      "Buea",
      "Dschang",
      "Foumban",
      "Yaoundé",
    ]);
    expect(catalogue.map((chapter) => chapter.lessons.length)).toEqual([3, 6, 4, 6, 6, 6]);
    expect(catalogueLessons).toHaveLength(31);
  });

  it("génère des identifiants uniques et retrouve la leçon d’exemple", () => {
    const ids = catalogueLessons.map((lesson) => lesson.id);
    expect(new Set(ids).size).toBe(31);
    expect(findCatalogueLesson("ch02-l03")?.title).toBe("Calculer une puissance");
  });
});
