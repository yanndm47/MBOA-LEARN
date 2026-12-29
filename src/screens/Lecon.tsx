import { basicSetup } from "codemirror";
import { python } from "@codemirror/lang-python";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import {
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { findCatalogueLesson } from "../content/catalogue";
import type { Exercise, Lesson } from "../content/schema";
import { loadLesson } from "../content/loader";
import {
  completeExercise,
  getFailedSubmissions,
  getProgress,
  recordFailedSubmission,
  saveDraft,
  type Progress,
} from "../progress/store";
import {
  pythonRunner,
  type ExecutionResult,
  type RunnerStatus,
} from "../python/runner";

interface LeconProps {
  lessonId: string;
  onBack: () => void;
}

interface CodeEditorProps {
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  escapeTarget: RefObject<HTMLButtonElement | null>;
}

function CodeEditor({ value, readOnly, onChange, escapeTarget }: CodeEditorProps) {
  const mount = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const changeRef = useRef(onChange);

  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!mount.current) {
      return;
    }

    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          keymap.of([
            {
              key: "Escape",
              run: (editor) => {
                if (escapeTarget.current && !escapeTarget.current.disabled) {
                  escapeTarget.current.focus();
                } else {
                  editor.contentDOM.blur();
                }
                return true;
              },
            },
          ]),
          basicSetup,
          python(),
          EditorView.editable.of(!readOnly),
          EditorState.readOnly.of(readOnly),
          EditorView.contentAttributes.of({
            "aria-label": "Code Python",
            "aria-describedby": "editor-help",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              changeRef.current(update.state.doc.toString());
            }
          }),
          EditorView.theme(
            {
              "&": {
                height: "100%",
                backgroundColor: "var(--ink)",
                color: "var(--editor-text)",
                fontSize: "1rem",
              },
              ".cm-scroller": {
                fontFamily: "var(--font-code)",
                fontVariantLigatures: "none",
                overflow: "auto",
              },
              ".cm-gutters": {
                backgroundColor: "var(--ink)",
                color: "var(--editor-muted)",
                border: "none",
              },
              ".cm-activeLine, .cm-activeLineGutter": {
                backgroundColor: "rgba(255, 255, 255, 0.07)",
              },
              "&.cm-focused": {
                outline: "3px solid var(--yellow)",
                outlineOffset: "2px",
              },
            },
            { dark: true },
          ),
        ],
      }),
      parent: mount.current,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [escapeTarget, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (view && view.state.doc.toString() !== value) {
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: value,
        },
      });
    }
  }, [value]);

  return <div className="code-editor" ref={mount} />;
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur est survenue.";
}

const stageLabels: Record<Exercise["type"], string> = {
  reparer: "Réparer",
  completer: "Compléter",
  construire: "Construire",
};

function StageLabel({ type }: { type: Exercise["type"] }) {
  return <>{stageLabels[type]}</>;
}

export default function Lecon({ lessonId, onBack }: LeconProps) {
  const [lesson, setLesson] = useState<Lesson>();
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [progress, setProgress] = useState<Progress>();
  const [code, setCode] = useState("");
  const [result, setResult] = useState<ExecutionResult>();
  const [runnerStatus, setRunnerStatus] = useState<RunnerStatus>(pythonRunner.status);
  const [statusMessage, setStatusMessage] = useState("Chargement de la leçon…");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState(0);
  const [revealedHints, setRevealedHints] = useState(0);
  const [solutionViewed, setSolutionViewed] = useState(false);
  const runButton = useRef<HTMLButtonElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);

  useEffect(() => pythonRunner.subscribe(setRunnerStatus), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setUnavailable(false);
    setLoadError(null);
    setLesson(undefined);
    setResult(undefined);
    setStatusMessage("Chargement de la leçon…");
    try {
      setProgress(getProgress());
    } catch (error) {
      setLoading(false);
      setLoadError(formatError(error));
      return () => {
        active = false;
      };
    }
    const match = /^ch(\d{2})-l(\d{2})$/.exec(lessonId);

    if (!match) {
      setLoading(false);
      setUnavailable(true);
      setStatusMessage("Bientôt disponible");
      return () => {
        active = false;
      };
    }

    void loadLesson(`ch${match[1]}`, `l${match[2]}`)
      .then((loadedLesson) => {
        if (!active) {
          return;
        }
        const initialIndex = Math.max(
          0,
          loadedLesson.exercices.findIndex((exercise) => exercise.type === "construire"),
        );
        const initialExercise = loadedLesson.exercices[initialIndex];
        setLesson(loadedLesson);
        setExerciseIndex(initialIndex);
        const currentProgress = getProgress();
        setProgress(currentProgress);
        setCode(currentProgress.brouillons[initialExercise.id] ?? initialExercise.code_depart);
        setFailedCount(getFailedSubmissions(initialExercise.id));
        setStatusMessage("Leçon chargée.");
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        const message = formatError(error);
        if (message.includes("introuvable")) {
          setUnavailable(true);
          setStatusMessage("Bientôt disponible");
        } else {
          setLoadError(message);
          setStatusMessage(message);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [lessonId]);

  const exercise = lesson?.exercices[exerciseIndex];
  const catalogueEntry = findCatalogueLesson(lessonId);
  const exerciseComplete =
    !!exercise && !!progress?.exercicesTermines.includes(exercise.id);
  const solutionUnlocked = !exerciseComplete && failedCount >= 2 && revealedHints >= 2;
  const editorReadOnly = solutionViewed || exerciseComplete;
  const buttonsDisabled =
    loading || runnerStatus !== "ready" || busy || !exercise || solutionViewed;

  const updateCode = (nextCode: string) => {
    setCode(nextCode);
    if (!exercise) {
      return;
    }
    try {
      setProgress(saveDraft(exercise.id, nextCode));
    } catch (error) {
      setStatusMessage(formatError(error));
    }
  };

  const selectExercise = (index: number) => {
    if (!lesson) {
      return;
    }
    const nextExercise = lesson.exercices[index];
    setExerciseIndex(index);
    setResult(undefined);
    setRevealedHints(0);
    setSolutionViewed(false);
    try {
      const currentProgress = getProgress();
      setProgress(currentProgress);
      setCode(currentProgress.brouillons[nextExercise.id] ?? nextExercise.code_depart);
      setFailedCount(getFailedSubmissions(nextExercise.id));
      setStatusMessage("Exercice chargé.");
    } catch (error) {
      setStatusMessage(formatError(error));
    }
  };

  const execute = async (submit: boolean) => {
    if (!exercise || buttonsDisabled) {
      return;
    }
    setBusy(true);
    setStatusMessage(submit ? "Vérification en cours…" : "Exécution en cours…");
    try {
      const nextResult = submit
        ? await pythonRunner.check(code, exercise.objectifs)
        : await pythonRunner.run(code);
      setResult(nextResult);

      if (!submit) {
        setStatusMessage(nextResult.error ?? "Exécution terminée.");
        return;
      }

      if (nextResult.error || !nextResult.objectives.every((objective) => objective.passed)) {
        setFailedCount(recordFailedSubmission(exercise.id));
        setStatusMessage(
          nextResult.error ?? "La pirogue reste à quai : certains objectifs sont à corriger.",
        );
        return;
      }

      const updatedProgress = completeExercise(exercise.id, exercise.xp);
      setProgress(updatedProgress);
      setStatusMessage("Exercice validé !");
    } catch (error) {
      setStatusMessage(formatError(error));
    } finally {
      setBusy(false);
    }
  };

  const resetExercise = () => {
    if (!exercise) {
      return;
    }
    setCode(exercise.code_depart);
    setResult(undefined);
    try {
      setProgress(saveDraft(exercise.id, exercise.code_depart));
      setStatusMessage("Code de départ restauré.");
    } catch (error) {
      setStatusMessage(formatError(error));
    }
  };

  const openHint = (count: number) => {
    if (count === revealedHints + 1 && count <= 2) {
      setRevealedHints(count);
    }
  };

  const viewSolution = () => {
    if (!solutionUnlocked) {
      return;
    }
    setSolutionViewed(true);
    setStatusMessage("Solution consultée. Exercice terminé sans XP.");
  };

  if (loading) {
    return (
      <main className="journey-page lesson-loading">
        <p role="status">Chargement de la leçon…</p>
        {runnerStatus === "loading" && <p role="status">Python se prépare…</p>}
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="journey-page unavailable-page">
        <header className="page-header">
          <button className="button button-outline" onClick={onBack}>← Carte du voyage</button>
          <ProgressSummary progress={progress} />
        </header>
        <p className="error-panel" role="status">{loadError}</p>
      </main>
    );
  }

  if (unavailable || !lesson || !exercise) {
    return (
      <main className="journey-page unavailable-page">
        <header className="page-header">
          <button className="button button-outline" onClick={onBack}>← Carte du voyage</button>
          <p>
            {catalogueEntry ? `${catalogueEntry.chapter.city} · ${catalogueEntry.title}` : "Escale"}
          </p>
          <ProgressSummary progress={progress} />
        </header>
        <section className="unavailable-card" role="status">
          <span className="unavailable-mark" aria-hidden="true">⌁</span>
          <h1>Bientôt disponible</h1>
          <p>Cette escale s’ajoutera bientôt au voyage.</p>
          <button className="button button-primary" onClick={onBack}>Retour à la carte</button>
        </section>
      </main>
    );
  }

  const resultById = new Map(result?.objectives.map((objective) => [objective.id, objective]));

  return (
    <main className="journey-page lesson-page">
      <header className="lesson-toolbar">
        <button className="button button-outline back-button" onClick={onBack}>
          ← Carte du voyage
        </button>
        <p className="lesson-location">
          {catalogueEntry?.chapter.city ?? "MBOA LEARN"} · {catalogueEntry?.title ?? lesson.titre}
        </p>
        <nav className="exercise-stages" aria-label="Étapes de la leçon">
          {lesson.exercices.map((item, index) => {
            const done = !!progress?.exercicesTermines.includes(item.id);
            return (
              <button
                className={`stage-button${index === exerciseIndex ? " is-active" : ""}`}
                key={item.id}
                type="button"
                aria-current={index === exerciseIndex ? "step" : undefined}
                aria-label={`Exercice ${index + 1}, ${stageLabels[item.type]}, ${done ? "terminé" : index === exerciseIndex ? "étape actuelle" : "à faire"}`}
                onClick={() => selectExercise(index)}
              >
                <span aria-hidden="true">{done ? "✓" : index === exerciseIndex ? "●" : "○"}</span>
                <StageLabel type={item.type} />
              </button>
            );
          })}
        </nav>
        <ProgressSummary progress={progress} />
      </header>

      <div className="lesson-columns">
        <aside className="lesson-brief">
          <h1>{lesson.titre}</h1>
          <section className="brief-section">
            <h2>Rappel</h2>
            <p>{exercise.rappel}</p>
          </section>
          <section className="brief-section mission-section">
            <h2>Ta mission</h2>
            <p>{exercise.mission}</p>
          </section>
          <section className="brief-section">
            <h2>Objectifs</h2>
            <ul className="objective-list">
              {exercise.objectifs.map((objective, index) => {
                const outcome = resultById.get(String(index + 1));
                const passed = outcome?.passed ?? exerciseComplete;
                return (
                  <li className={passed ? "objective-passed" : ""} key={`${exercise.id}-${index}`}>
                    <span aria-hidden="true">{passed ? "✓" : "○"}</span>
                    <span>{objective.texte}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="brief-section hint-section">
            <h2>Indices</h2>
            <div className="hint-card">
              {revealedHints > 0 && (
                <p><strong>Indice 1 :</strong> {exercise.indices[0]}</p>
              )}
              {revealedHints > 1 && (
                <p><strong>Indice 2 :</strong> {exercise.indices[1]}</p>
              )}
              {revealedHints === 0 && (
                <button className="button button-quiet" onClick={() => openHint(1)}>
                  Ouvrir l’indice 1
                </button>
              )}
              {revealedHints === 1 && (
                <button className="button button-outline" onClick={() => openHint(2)}>
                  Ouvrir l’indice 2
                </button>
              )}
            </div>
            <button
              className={`button solution-button${solutionUnlocked ? "" : " is-locked"}`}
              disabled={!solutionUnlocked || solutionViewed}
              onClick={viewSolution}
              aria-describedby="solution-help"
            >
              {solutionViewed ? "Solution consultée" : solutionUnlocked ? "Voir la solution" : "Solution verrouillée"}
            </button>
            <p className="visually-hidden" id="solution-help">
              La solution se débloque après les deux indices et deux soumissions ratées.
            </p>
            {solutionViewed && (
              <div className="solution-reveal" role="status">
                <h3>Solution · 0 XP</h3>
                <pre>{exercise.solution}</pre>
                <p>Exercice terminé sans XP.</p>
              </div>
            )}
          </section>
        </aside>

        <section className="workbench" aria-label="Éditeur Python et résultats">
          <div className="editor-card">
            <div className="editor-titlebar">
              <span>main.py</span>
              {exerciseComplete && <span className="completion-label">Exercice terminé ✓</span>}
            </div>
            <CodeEditor
              key={`${exercise.id}-${solutionViewed || exerciseComplete}`}
              value={solutionViewed ? exercise.solution : code}
              readOnly={editorReadOnly}
              onChange={updateCode}
              escapeTarget={resetButton}
            />
          </div>
          <p className="editor-help" id="editor-help">
            Appuie sur <kbd>Échap</kbd>, puis sur <kbd>Tab</kbd> pour sortir de l’éditeur.
          </p>
          {runnerStatus !== "ready" && (
            <div className="python-retry">
              {runnerStatus === "error" ? (
                <>
                  <p className="python-status" role="status">
                    Python n’a pas pu être chargé. Vérifie ta connexion Internet, puis
                    réessaie sans quitter la leçon.
                  </p>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={() => pythonRunner.retry()}
                  >
                    Réessayer
                  </button>
                </>
              ) : (
                <p className="python-status" role="status">Python se prépare…</p>
              )}
            </div>
          )}
          <div className="editor-actions">
            <button
              ref={runButton}
              className="button button-outline"
              type="button"
              disabled={buttonsDisabled || exerciseComplete}
              onClick={() => void execute(false)}
            >
              Exécuter
            </button>
            <button
              className="button button-primary submit-button"
              type="button"
              disabled={buttonsDisabled || exerciseComplete}
              onClick={() => void execute(true)}
            >
              Soumettre
            </button>
            <button
              ref={resetButton}
              className="button button-outline reset-button"
              type="button"
              disabled={solutionViewed || exerciseComplete}
              onClick={resetExercise}
            >
              Réinitialiser
            </button>
          </div>
          <section className="result-card" aria-label="Console et résultat">
            <h2>Console</h2>
            {result?.output && <pre className="console-output">{result.output}</pre>}
            {result?.error && <p className="runtime-error">{result.error}</p>}
            {result?.objectives.length ? (
              <div className="submission-result" role="status" aria-live="polite">
                {result.objectives.map((objective) => (
                  <p className={objective.passed ? "objective-passed" : "objective-failed"} key={objective.id}>
                    <span aria-hidden="true">{objective.passed ? "✓" : "×"}</span>
                    <span>{objective.passed ? objective.text : objective.message}</span>
                  </p>
                ))}
                {result.objectives.every((objective) => objective.passed) && (
                  <p className="success-message">La pirogue peut repartir : tous les objectifs sont atteints.</p>
                )}
              </div>
            ) : (
              <p className="result-placeholder">Le résultat de ton programme apparaîtra ici.</p>
            )}
            <div className="result-footer">
              <p role="status">{statusMessage}</p>
              {exerciseIndex < lesson.exercices.length - 1 && (
                <button className="button button-next" onClick={() => selectExercise(exerciseIndex + 1)}>
                  Suivant →
                </button>
              )}
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}

function ProgressSummary({ progress }: { progress: Progress | undefined }) {
  return (
    <p className="progress-summary" aria-label="Progression actuelle">
      {progress
        ? `${progress.xp} XP · Série : ${progress.serie} ${progress.serie === 1 ? "jour" : "jours"}`
        : "Progression indisponible"}
    </p>
  );
}
