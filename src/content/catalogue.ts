export interface CatalogueLesson {
  id: string;
  number: number;
  title: string;
}

export interface CatalogueChapter {
  id: string;
  number: number;
  city: string;
  theme: string;
  lessons: CatalogueLesson[];
}

function createChapter(
  number: number,
  city: string,
  theme: string,
  titles: string[],
): CatalogueChapter {
  const chapterId = `ch${String(number).padStart(2, "0")}`;
  return {
    id: chapterId,
    number,
    city,
    theme,
    lessons: titles.map((title, index) => {
      const lessonNumber = index + 1;
      return {
        id: `${chapterId}-l${String(lessonNumber).padStart(2, "0")}`,
        number: lessonNumber,
        title,
      };
    }),
  };
}

export const catalogue: CatalogueChapter[] = [
  createChapter(1, "Douala", "Premiers pas", [
    "Ton premier programme",
    "Afficher un résultat",
    "Calculer avec Python",
  ]),
  createChapter(2, "Limbé", "Variables", [
    "Nommer des données",
    "Calculs et priorités",
    "Calculer une puissance",
    "Réutiliser une valeur",
    "Assembler du texte",
    "Mini-projet : calculer une énergie",
  ]),
  createChapter(3, "Buea", "Affichage", [
    "Afficher un message",
    "Présenter un résultat",
    "Nombres et texte",
    "Mini-projet : préparer un reçu",
  ]),
  createChapter(4, "Dschang", "Listes", [
    "Créer une liste",
    "Lire une valeur",
    "Modifier une valeur",
    "Ajouter des éléments",
    "Retirer des éléments",
    "Mini-projet : gérer un inventaire",
  ]),
  createChapter(5, "Foumban", "Boucles", [
    "Répéter une action",
    "Parcourir une liste",
    "Compter les répétitions",
    "Accumuler un total",
    "Arrêter une répétition",
    "Mini-projet : faire un bilan",
  ]),
  createChapter(6, "Yaoundé", "Tests", [
    "Comparer des valeurs",
    "Choisir avec if",
    "Ajouter elif",
    "Gérer plusieurs conditions",
    "Combiner des tests",
    "Mini-projet : choisir un trajet",
  ]),
];

export const catalogueLessons = catalogue.flatMap((chapter) =>
  chapter.lessons.map((lesson) => ({ ...lesson, chapter })),
);

export function findCatalogueLesson(id: string) {
  return catalogueLessons.find((lesson) => lesson.id === id);
}
