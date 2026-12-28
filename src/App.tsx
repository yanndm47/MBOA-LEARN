import { lazy, Suspense, useEffect, useState } from "react";
import { findCatalogueLesson } from "./content/catalogue";
import { setLastVisitedLesson } from "./progress/store";
import Carte from "./screens/Carte";

const Lecon = lazy(() => import("./screens/Lecon"));

function routeFromHash(hash: string): string | null {
  const match = /^#(ch\d{2}-l\d{2})$/.exec(hash);
  return match?.[1] ?? null;
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash || "#carte");
  const [navigationError, setNavigationError] = useState("");

  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState(null, "", "#carte");
    }

    const updateRoute = () => {
      const currentHash = window.location.hash || "#carte";
      if (currentHash !== "#carte" && !routeFromHash(currentHash)) {
        window.history.replaceState(null, "", "#carte");
        setHash("#carte");
        return;
      }
      setHash(currentHash);
    };

    window.addEventListener("hashchange", updateRoute);
    updateRoute();
    return () => window.removeEventListener("hashchange", updateRoute);
  }, []);

  const lessonId = routeFromHash(hash);

  useEffect(() => {
    setNavigationError("");
    if (!lessonId || !findCatalogueLesson(lessonId)) {
      return;
    }
    try {
      setLastVisitedLesson(lessonId);
    } catch (error) {
      setNavigationError(
        error instanceof Error ? error.message : "Impossible d’enregistrer cette escale.",
      );
    }
  }, [lessonId]);

  const openLesson = (id: string) => {
    window.location.hash = id;
  };

  const openMap = () => {
    window.location.hash = "carte";
  };

  return (
    <div className="app-shell">
      {navigationError && (
        <p className="global-status" role="status">{navigationError}</p>
      )}
      {lessonId ? (
        <Suspense
          fallback={
            <main className="journey-page lesson-loading">
              <p role="status">Python se prépare…</p>
            </main>
          }
        >
          <Lecon key={lessonId} lessonId={lessonId} onBack={openMap} />
        </Suspense>
      ) : (
        <Carte onOpenLesson={openLesson} />
      )}
    </div>
  );
}
