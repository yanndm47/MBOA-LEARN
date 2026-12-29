interface AProposProps {
  onBack: () => void;
}

export default function APropos({ onBack }: AProposProps) {
  return (
    <main className="journey-page about-page">
      <header className="page-header">
        <button className="button button-outline" type="button" onClick={onBack}>
          ← Carte du voyage
        </button>
        <a className="brand" href="#carte" aria-label="MBOA LEARN, carte du voyage">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="MBOA LEARN" />
        </a>
      </header>
      <article className="about-card">
        <h1>À propos</h1>
        <p>
          Le contenu pédagogique de MBOA LEARN est adapté du « Cours de Python » de
          Patrick Fuchs et Pierre Poulain (Université Paris Cité), sous licence{" "}
          <a href="https://creativecommons.org/licenses/by-sa/3.0/fr/">
            CC BY-SA 3.0 FR
          </a>
          . Le cours a été redécoupé en leçons, les exercices et leurs corrigés ont
          été ajoutés, et des exemples ont été adaptés. Le contenu adapté est
          partagé sous la même licence. Les auteurs ne sont pas responsables de
          cette adaptation et ne l&apos;ont pas validée.
        </p>
        <p>
          <a href="https://creativecommons.org/licenses/by-sa/3.0/fr/">
            Consulter la licence Creative Commons BY-SA 3.0 FR
          </a>
        </p>
      </article>
    </main>
  );
}
