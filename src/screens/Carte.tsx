import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  catalogue,
  catalogueLessons,
  findCatalogueLesson,
} from "../content/catalogue";
import {
  exportProgress,
  getLastVisitedLesson,
  getProgress,
  importProgress,
  type Progress,
} from "../progress/store";

interface CarteProps {
  onOpenLesson: (lessonId: string) => void;
}

interface Stop {
  id: string;
  city: string;
  chapterNumber: number;
  lessonNumber: number;
  title: string;
  x: number;
  y: number;
}

function getStopPosition(index: number): [number, number] {
  if (index < 13) {
    return [95 + index * 103, 255 + Math.sin(index * 0.9) * 24];
  }
  if (index < 25) {
    const rowIndex = index - 13;
    return [1305 - rowIndex * 105, 465 + Math.sin(rowIndex * 0.85) * 22];
  }
  const rowIndex = index - 25;
  return [170 + rowIndex * 215, 690 + Math.sin(rowIndex * 0.9) * 22];
}

function makeStops(): Stop[] {
  return catalogueLessons.map((lesson, index) => {
    const [x, y] = getStopPosition(index);
    return {
      id: lesson.id,
      city: lesson.chapter.city,
      chapterNumber: lesson.chapter.number,
      lessonNumber: lesson.number,
      title: lesson.title,
      x,
      y,
    };
  });
}

const stops = makeStops();

function isLessonComplete(progress: Progress, lessonId: string): boolean {
  return [1, 2, 3].every((number) =>
    progress.exercicesTermines.includes(`${lessonId}-ex${number}`),
  );
}

function progressError(error: unknown): string {
  return error instanceof Error ? error.message : "Impossible d’accéder à la progression.";
}

export default function Carte({ onOpenLesson }: CarteProps) {
  const [progress, setProgress] = useState<Progress>();
  const [lastVisited, setLastVisited] = useState<string | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [statusMessage, setStatusMessage] = useState("Chargement de la progression…");
  const fileInput = useRef<HTMLInputElement>(null);

  const refreshProgress = () => {
    try {
      setProgress(getProgress());
      const savedLesson = getLastVisitedLesson();
      if (savedLesson && findCatalogueLesson(savedLesson)) {
        setLastVisited(savedLesson);
      }
      setStatusMessage("");
    } catch (error) {
      setStatusMessage(progressError(error));
    }
  };

  useEffect(() => {
    refreshProgress();
  }, []);

  const resumeLesson =
    lastVisited && findCatalogueLesson(lastVisited) ? lastVisited : "ch02-l03";

  const downloadProgress = () => {
    try {
      const data = new Blob([exportProgress()], { type: "application/json" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "mboa-learn-progression.json";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage("Progression exportée en JSON.");
    } catch (error) {
      setStatusMessage(progressError(error));
    }
  };

  const uploadProgress = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const imported = importProgress(await file.text());
      setProgress(imported);
      setStatusMessage("Progression importée.");
    } catch (error) {
      setStatusMessage(progressError(error));
    } finally {
      event.target.value = "";
    }
  };

  const getStopLabel = (stop: Stop) => {
    const done = progress ? isLessonComplete(progress, stop.id) : false;
    const current = stop.id === lastVisited;
    const state = done ? "terminée" : current ? "dernière leçon visitée" : "à découvrir";
    return `${stop.city}, étape ${stop.lessonNumber} : ${stop.title}, ${state}`;
  };

  return (
    <main className="journey-page">
      <header className="page-header map-header">
        <a className="brand" href="#carte" aria-label="MBOA LEARN, carte du voyage">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="MBOA LEARN" />
        </a>
        <div className="map-heading">
          <h1>Où va-t-on aujourd’hui&nbsp;?</h1>
          <p>Suis le fleuve, ou accoste où tu veux. Toutes les escales sont ouvertes.</p>
        </div>
        <div className="map-actions">
          <button className="button button-primary" onClick={() => onOpenLesson(resumeLesson)}>
            Reprendre le voyage
          </button>
          <button
            className="button button-outline"
            aria-pressed={view === "list"}
            onClick={() => setView((current) => (current === "map" ? "list" : "map"))}
          >
            {view === "map" ? "En liste" : "Voir la carte"}
          </button>
        </div>
      </header>

      <section className="map-content" aria-label="Les escales du voyage">
        {view === "map" ? (
          <div className="river-map">
            <svg
              className="river-svg"
              viewBox="0 0 1440 780"
              role="group"
              aria-labelledby="river-title river-description"
            >
              <title id="river-title">Carte des 31 escales MBOA LEARN</title>
              <desc id="river-description">
                Un fleuve relie les six villes et leurs leçons. Chaque escale est ouverte.
              </desc>
              <path className="river-bank" d="M -20 248 C 195 150 260 332 430 250 S 760 194 930 264 S 1190 180 1360 262 C 1450 345 1335 400 1245 455 C 1060 535 950 405 780 462 S 445 535 260 455 S 50 486 135 618 C 250 780 400 710 560 700 S 870 645 1025 710 S 1260 755 1390 694" />
              <path className="river-current" d="M -20 248 C 195 150 260 332 430 250 S 760 194 930 264 S 1190 180 1360 262 C 1450 345 1335 400 1245 455 C 1060 535 950 405 780 462 S 445 535 260 455 S 50 486 135 618 C 250 780 400 710 560 700 S 870 645 1025 710 S 1260 755 1390 694" />
              <path className="river-dashes" d="M -20 248 C 195 150 260 332 430 250 S 760 194 930 264 S 1190 180 1360 262 C 1450 345 1335 400 1245 455 C 1060 535 950 405 780 462 S 445 535 260 455 S 50 486 135 618 C 250 780 400 710 560 700 S 870 645 1025 710 S 1260 755 1390 694" />
              <path className="river-bank river-bank-left" d="M -30 420 C 110 348 220 355 360 392 C 272 430 147 430 43 500 Z" />
              <path className="river-bank river-bank-right" d="M 1090 570 C 1205 568 1284 520 1450 500 L 1450 650 C 1324 607 1192 615 1090 570 Z" />

              <g className="chapter-label">
                <text x="105" y="158">Douala</text>
                <text className="chapter-theme" x="105" y="184">Premiers pas</text>
                <text x="485" y="143">Limbé</text>
                <text className="chapter-theme" x="485" y="169">Variables</text>
                <text x="1175" y="150">Buea</text>
                <text className="chapter-theme" x="1175" y="176">Affichage</text>
                <text x="880" y="385">Dschang</text>
                <text className="chapter-theme" x="880" y="411">Listes</text>
                <text x="115" y="405">Foumban</text>
                <text className="chapter-theme" x="115" y="431">Boucles</text>
                <text x="610" y="610">Yaoundé</text>
                <text className="chapter-theme" x="610" y="636">Tests</text>
              </g>

              {stops.map((stop) => {
                const done = progress ? isLessonComplete(progress, stop.id) : false;
                const current = stop.id === lastVisited;
                return (
                  <g
                    className={`map-stop${done ? " is-done" : ""}${current ? " is-current" : ""}`}
                    key={stop.id}
                    transform={`translate(${stop.x} ${stop.y})`}
                  >
                    {current && (
                      <g className="canoe" aria-hidden="true" transform="translate(0 -38)">
                        <path d="M -19 6 Q 0 17 20 6 L 15 13 Q 0 20 -15 13 Z" />
                        <path d="M 0 -12 L 0 7 L 13 7 Z" />
                      </g>
                    )}
                    <a href={`#${stop.id}`} aria-label={getStopLabel(stop)}>
                      <title>{getStopLabel(stop)}</title>
                      <circle r="23" />
                      <text textAnchor="middle" dominantBaseline="central">
                        {done ? "✓" : stop.lessonNumber}
                      </text>
                    </a>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="chapter-list">
            {catalogue.map((chapter) => (
              <section className="chapter-card" key={chapter.id} aria-labelledby={`${chapter.id}-title`}>
                <header>
                  <div>
                    <h2 id={`${chapter.id}-title`}>{chapter.city}</h2>
                    <p>{chapter.theme}</p>
                  </div>
                  <span>{chapter.lessons.length} escales</span>
                </header>
                <ol>
                  {chapter.lessons.map((lesson) => {
                    const complete = progress ? isLessonComplete(progress, lesson.id) : false;
                    return (
                      <li key={lesson.id}>
                        <a
                          href={`#${lesson.id}`}
                          aria-label={`${chapter.city}, leçon ${lesson.number} : ${lesson.title}, ${complete ? "terminée" : "à découvrir"}`}
                        >
                          <span className="lesson-number">{complete ? "✓" : lesson.number}</span>
                          <span>{lesson.title}</span>
                          <span className="lesson-state">{complete ? "Terminée" : "À découvrir"}</span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
      </section>

      <footer className="map-footer">
        <div className="map-legend" aria-label="Légende">
          <span><b aria-hidden="true">✓</b> Escale terminée</span>
          <span><b aria-hidden="true">●</b> Dernière leçon visitée</span>
          <span><b aria-hidden="true">○</b> À découvrir</span>
        </div>
        <div className="progress-tools">
          <p aria-label="Progression actuelle">
            {progress ? `${progress.xp} XP · Série : ${progress.serie} ${progress.serie === 1 ? "jour" : "jours"}` : "Progression indisponible"}
          </p>
          <button className="text-button" onClick={downloadProgress}>
            Exporter ma progression
          </button>
          <button className="text-button" onClick={() => fileInput.current?.click()}>
            Importer une progression JSON
          </button>
          <input
            ref={fileInput}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            aria-label="Choisir un fichier de progression JSON"
            onChange={(event) => void uploadProgress(event)}
          />
        </div>
        <a className="text-button about-link" href="#a-propos">
          À propos
        </a>
      </footer>
      {statusMessage && <p className="global-status" role="status">{statusMessage}</p>}
    </main>
  );
}
