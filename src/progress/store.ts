const STORAGE_KEY = "mboa-learn-progress";
const LAST_VISITED_KEY = "mboa-learn-last-visited";
const FAILED_SUBMISSIONS_PREFIX = "mboa-learn-failed-submissions:";

export interface Progress {
  xp: number;
  exercicesTermines: string[];
  serie: number;
  dernierJourReussi: string | null;
  brouillons: Record<string, string>;
}

const emptyProgress = (): Progress => ({
  xp: 0,
  exercicesTermines: [],
  serie: 0,
  dernierJourReussi: null,
  brouillons: {},
});

function isProgress(value: unknown): value is Progress {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.xp === "number" &&
    Array.isArray(candidate.exercicesTermines) &&
    candidate.exercicesTermines.every((id) => typeof id === "string") &&
    typeof candidate.serie === "number" &&
    (typeof candidate.dernierJourReussi === "string" ||
      candidate.dernierJourReussi === null) &&
    typeof candidate.brouillons === "object" &&
    candidate.brouillons !== null &&
    !Array.isArray(candidate.brouillons) &&
    Object.values(candidate.brouillons).every((draft) => typeof draft === "string")
  );
}

export function getProgress(): Progress {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      return emptyProgress();
    }
    const parsed: unknown = JSON.parse(stored);
    if (!isProgress(parsed)) {
      throw new Error("Les données de progression sont invalides.");
    }
    return parsed;
  } catch (error) {
    throw new Error(
      `Lecture de la progression impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    throw new Error(
      `Enregistrement de la progression impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function completeExercise(
  exerciseId: string,
  xp: number,
  today = new Date().toISOString().slice(0, 10),
): Progress {
  const progress = getProgress();
  if (progress.exercicesTermines.includes(exerciseId)) {
    return progress;
  }

  const yesterday = new Date(`${today}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = yesterday.toISOString().slice(0, 10);
  const streak =
    progress.dernierJourReussi === today
      ? progress.serie
      : progress.dernierJourReussi === yesterdayKey
        ? progress.serie + 1
        : 1;
  const nextProgress: Progress = {
    ...progress,
    xp: progress.xp + xp,
    exercicesTermines: [...progress.exercicesTermines, exerciseId],
    serie: streak,
    dernierJourReussi: today,
  };
  saveProgress(nextProgress);
  return nextProgress;
}

export function saveDraft(exerciseId: string, code: string): Progress {
  const progress = getProgress();
  const nextProgress = {
    ...progress,
    brouillons: { ...progress.brouillons, [exerciseId]: code },
  };
  saveProgress(nextProgress);
  return nextProgress;
}

export function getLastVisitedLesson(): string | null {
  try {
    const lessonId = localStorage.getItem(LAST_VISITED_KEY);
    if (lessonId === null) {
      return null;
    }
    if (!/^ch\d{2}-l\d{2}$/.test(lessonId)) {
      throw new Error("L’identifiant de la dernière leçon visitée est invalide.");
    }
    return lessonId;
  } catch (error) {
    throw new Error(
      `Lecture de la dernière leçon impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function setLastVisitedLesson(lessonId: string): void {
  if (!/^ch\d{2}-l\d{2}$/.test(lessonId)) {
    throw new Error("Identifiant de leçon invalide.");
  }
  try {
    localStorage.setItem(LAST_VISITED_KEY, lessonId);
  } catch (error) {
    throw new Error(
      `Enregistrement de la dernière leçon impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function failedSubmissionsKey(exerciseId: string): string {
  if (!exerciseId.trim()) {
    throw new Error("Identifiant d’exercice invalide.");
  }
  return `${FAILED_SUBMISSIONS_PREFIX}${encodeURIComponent(exerciseId)}`;
}

export function getFailedSubmissions(exerciseId: string): number {
  const key = failedSubmissionsKey(exerciseId);
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) {
      return 0;
    }
    const count = Number(stored);
    if (!Number.isInteger(count) || count < 0) {
      throw new Error("Le nombre de soumissions ratées est invalide.");
    }
    return count;
  } catch (error) {
    throw new Error(
      `Lecture des soumissions ratées impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function recordFailedSubmission(exerciseId: string): number {
  const key = failedSubmissionsKey(exerciseId);
  const count = getFailedSubmissions(exerciseId) + 1;
  try {
    localStorage.setItem(key, String(count));
    return count;
  } catch (error) {
    throw new Error(
      `Enregistrement de la soumission ratée impossible : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function exportProgress(): string {
  return JSON.stringify(getProgress(), null, 2);
}

export function importProgress(
  json: string,
  confirmImport: () => boolean = () =>
    window.confirm("Remplacer la progression actuelle par celle de ce fichier ?"),
): Progress {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `Fichier de progression JSON invalide : ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  if (!isProgress(parsed)) {
    throw new Error("Fichier de progression invalide.");
  }
  if (!confirmImport()) {
    throw new Error("Importation annulée.");
  }
  saveProgress(parsed);
  return parsed;
}
