import { parse } from "yaml";
import { validateLesson, type Lesson } from "./schema";

const lessonFiles = import.meta.glob<string>("../../content/**/*.yaml", {
  query: "?raw",
  import: "default",
});

export async function loadLesson(chapter: string, lesson: string): Promise<Lesson> {
  const path = `../../content/${chapter}/${lesson}.yaml`;
  const loadFile = lessonFiles[path];
  if (!loadFile) {
    throw new Error(`Leçon introuvable : ${chapter}/${lesson}.`);
  }

  try {
    return validateLesson(parse(await loadFile()));
  } catch (error) {
    throw new Error(
      `Impossible de charger la leçon ${chapter}/${lesson} : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
