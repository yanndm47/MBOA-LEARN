export type ObjectiveTest =
  | { variable: string; attendu: unknown; message: string }
  | { liste_exacte: { variable: string; attendu: ExactListValue[] }; message: string }
  | { sortie: string; message: string }
  | { code_utilise: string[]; message: string }
  | { commentaire: string; message: string }
  | { appel: string; message: string }
  | { tranche: { variable: string; source: string }; message: string }
  | { copie_liste: { variable: string; source: string }; message: string }
  | { dans_boucle: LoopObjectiveTest; message: string }
  | { variantes: VariantObjectiveTest; message: string }
  | { operateur: "+" | "*"; message: string }
  | { notation_scientifique: string; message: string }
  | { print_option: { nom: "end" | "sep"; valeur: string }; message: string }
  | { f_string: true; message: string }
  | { format_spec: string; message: string };

export type LoopObjectiveTest =
  | { type: "for" | "while"; appel: string; niveau?: number }
  | {
      type: "for" | "while";
      variable: string;
      operation: "+" | "*";
      source?: string;
      cumul?: boolean;
      niveau?: number;
    };

export type ExactListValue =
  | string
  | number
  | boolean
  | null
  | ExactListValue[]
  | { type: "float"; valeur: number };

export type VariantValue =
  | string
  | number
  | boolean
  | null
  | VariantValue[]
  | { [key: string]: VariantValue };

export type VariantStructure = "if" | "elif" | "break" | "continue";

export interface VariantCase {
  valeurs: Record<string, VariantValue>;
  attendus: Record<string, VariantValue>;
}

export interface VariantObjectiveTest {
  entrees: string[];
  cas: VariantCase[];
  structures?: VariantStructure[];
}

export interface ExerciseObjective {
  texte: string;
  test: ObjectiveTest;
}

export type ExerciseType = "reparer" | "completer" | "construire";

export interface Exercise {
  id: string;
  type: ExerciseType;
  rappel: string;
  mission: string;
  code_depart: string;
  objectifs: ExerciseObjective[];
  indices: string[];
  solution: string;
  xp: number;
  source: string;
}

export interface Lesson {
  id: string;
  titre: string;
  exercices: Exercise[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isExerciseType(value: unknown): value is ExerciseType {
  return value === "reparer" || value === "completer" || value === "construire";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isExactListValue(value: unknown): value is ExactListValue {
  if (Array.isArray(value)) {
    return value.every(isExactListValue);
  }
  if (isRecord(value)) {
    return (
      Object.keys(value).length === 2 &&
      value.type === "float" &&
      typeof value.valeur === "number" &&
      Number.isFinite(value.valeur)
    );
  }
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function isExactList(value: unknown): value is ExactListValue[] {
  return Array.isArray(value) && value.every(isExactListValue);
}

function isVariantValue(value: unknown): value is VariantValue {
  if (Array.isArray(value)) {
    return value.every(isVariantValue);
  }
  if (isRecord(value)) {
    return Object.values(value).every(isVariantValue);
  }
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function isPythonName(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

function isVariantObjectiveTest(value: unknown): value is VariantObjectiveTest {
  if (
    !isRecord(value) ||
    !Array.isArray(value.entrees) ||
    value.entrees.length === 0 ||
    !value.entrees.every(isPythonName) ||
    new Set(value.entrees).size !== value.entrees.length ||
    !Array.isArray(value.cas) ||
    value.cas.length < 2 ||
    (value.structures !== undefined &&
      (!Array.isArray(value.structures) ||
        !value.structures.every((structure) =>
          ["if", "elif", "break", "continue"].includes(String(structure)),
        ) ||
        new Set(value.structures).size !== value.structures.length))
  ) {
    return false;
  }

  const inputNames = new Set(value.entrees);
  return value.cas.every((candidate) => {
    if (
      !isRecord(candidate) ||
      !isRecord(candidate.valeurs) ||
      !isRecord(candidate.attendus) ||
      Object.keys(candidate.valeurs).length !== inputNames.size ||
      Object.keys(candidate.attendus).length === 0 ||
      !Object.keys(candidate.valeurs).every((name) => inputNames.has(name)) ||
      !Object.values(candidate.valeurs).every(isVariantValue)
    ) {
      return false;
    }

    return Object.entries(candidate.attendus).every(([name, expected]) =>
      name === "sortie"
        ? typeof expected === "string"
        : isPythonName(name) && isVariantValue(expected),
    );
  });
}

function isLoopObjectiveTest(value: unknown): value is LoopObjectiveTest {
  const validLevel =
    isRecord(value) &&
    (value.niveau === undefined ||
      (typeof value.niveau === "number" &&
        Number.isInteger(value.niveau) &&
        value.niveau >= 1));
  if (
    !isRecord(value) ||
    (value.type !== "for" && value.type !== "while") ||
    !validLevel
  ) {
    return false;
  }
  const isCallTest =
    typeof value.appel === "string" &&
    !Object.hasOwn(value, "variable") &&
    !Object.hasOwn(value, "operation") &&
    !Object.hasOwn(value, "source");
  const isAccumulatorTest =
    typeof value.variable === "string" &&
    (value.operation === "+" || value.operation === "*") &&
    (value.source === undefined || typeof value.source === "string") &&
    (value.cumul === undefined || typeof value.cumul === "boolean") &&
    !Object.hasOwn(value, "appel");
  return isCallTest || isAccumulatorTest;
}

export function validateLesson(value: unknown): Lesson {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.titre !== "string") {
    throw new Error("Leçon invalide : id et titre sont requis.");
  }
  if (!Array.isArray(value.exercices) || value.exercices.length !== 3) {
    throw new Error("Leçon invalide : elle doit contenir exactement trois exercices.");
  }

  const seenIds = new Set<string>();
  const exercises = value.exercices.map((candidate, index): Exercise => {
    if (!isRecord(candidate)) {
      throw new Error(`Exercice ${index + 1} invalide.`);
    }

    if (
      typeof candidate.id !== "string" ||
      !isExerciseType(candidate.type) ||
      typeof candidate.rappel !== "string" ||
      typeof candidate.mission !== "string" ||
      typeof candidate.code_depart !== "string" ||
      !Array.isArray(candidate.objectifs) ||
      candidate.objectifs.length === 0 ||
      !isStringArray(candidate.indices) ||
      candidate.indices.length < 2 ||
      typeof candidate.solution !== "string" ||
      typeof candidate.xp !== "number" ||
      typeof candidate.source !== "string"
    ) {
      throw new Error(`Exercice ${index + 1} invalide : champs manquants ou incorrects.`);
    }
    if (seenIds.has(candidate.id)) {
      throw new Error(`Identifiant d’exercice dupliqué : ${candidate.id}.`);
    }
    seenIds.add(candidate.id);
    const expectedXp = candidate.type === "construire" ? 20 : 10;
    if (candidate.xp !== expectedXp) {
      throw new Error(`XP incorrects pour l’exercice ${candidate.id}.`);
    }

    const objectifs = candidate.objectifs.map((objective) => {
      if (
        !isRecord(objective) ||
        typeof objective.texte !== "string" ||
        !isRecord(objective.test) ||
        typeof objective.test.message !== "string"
      ) {
        throw new Error(`Objectif invalide dans l’exercice ${candidate.id}.`);
      }

      const test = objective.test;
      const message = test.message;
      if (typeof message !== "string") {
        throw new Error(`Objectif invalide dans l’exercice ${candidate.id}.`);
      }
      const isVariableTest =
        typeof test.variable === "string" && Object.hasOwn(test, "attendu");
      const isExactListTest =
        isRecord(test.liste_exacte) &&
        typeof test.liste_exacte.variable === "string" &&
        isExactList(test.liste_exacte.attendu);
      const isOutputTest = typeof test.sortie === "string";
      const isNamesTest =
        Array.isArray(test.code_utilise) &&
        test.code_utilise.every((name) => typeof name === "string");
      const isCommentTest = typeof test.commentaire === "string";
      const isCallTest = typeof test.appel === "string";
      const isSliceTest =
        isRecord(test.tranche) &&
        typeof test.tranche.variable === "string" &&
        typeof test.tranche.source === "string";
      const isListCopyTest =
        isRecord(test.copie_liste) &&
        typeof test.copie_liste.variable === "string" &&
        typeof test.copie_liste.source === "string";
      const isLoopTest = isLoopObjectiveTest(test.dans_boucle);
      const isVariantsTest = isVariantObjectiveTest(test.variantes);
      const isOperatorTest = test.operateur === "+" || test.operateur === "*";
      const isScientificNotationTest =
        typeof test.notation_scientifique === "string" &&
        /^(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+$/.test(test.notation_scientifique);
      const isPrintOptionTest =
        isRecord(test.print_option) &&
        (test.print_option.nom === "end" || test.print_option.nom === "sep") &&
        typeof test.print_option.valeur === "string";
      const isFStringTest = test.f_string === true;
      const isFormatSpecTest =
        typeof test.format_spec === "string" && test.format_spec.length > 0;
      if (
        [
          isVariableTest,
          isExactListTest,
          isOutputTest,
          isNamesTest,
          isCommentTest,
          isCallTest,
          isSliceTest,
          isListCopyTest,
          isLoopTest,
          isVariantsTest,
          isOperatorTest,
          isScientificNotationTest,
          isPrintOptionTest,
          isFStringTest,
          isFormatSpecTest,
        ].filter(Boolean).length !== 1
      ) {
        throw new Error(`Test d’objectif invalide dans l’exercice ${candidate.id}.`);
      }

      let validatedTest: ObjectiveTest;
      if (typeof test.variable === "string" && Object.hasOwn(test, "attendu")) {
        validatedTest = {
          variable: test.variable,
          attendu: test.attendu,
          message,
        };
      } else if (
        isRecord(test.liste_exacte) &&
        typeof test.liste_exacte.variable === "string" &&
        isExactList(test.liste_exacte.attendu)
      ) {
        validatedTest = {
          liste_exacte: {
            variable: test.liste_exacte.variable,
            attendu: test.liste_exacte.attendu,
          },
          message,
        };
      } else if (typeof test.sortie === "string") {
        validatedTest = { sortie: test.sortie, message };
      } else if (isStringArray(test.code_utilise)) {
        validatedTest = {
          code_utilise: test.code_utilise,
          message,
        };
      } else if (typeof test.commentaire === "string") {
        validatedTest = {
          commentaire: test.commentaire,
          message,
        };
      } else if (typeof test.appel === "string") {
        validatedTest = { appel: test.appel, message };
      } else if (
        isRecord(test.tranche) &&
        typeof test.tranche.variable === "string" &&
        typeof test.tranche.source === "string"
      ) {
        validatedTest = {
          tranche: {
            variable: test.tranche.variable,
            source: test.tranche.source,
          },
          message,
        };
      } else if (
        isRecord(test.copie_liste) &&
        typeof test.copie_liste.variable === "string" &&
        typeof test.copie_liste.source === "string"
      ) {
        validatedTest = {
          copie_liste: {
            variable: test.copie_liste.variable,
            source: test.copie_liste.source,
          },
          message,
        };
      } else if (isLoopObjectiveTest(test.dans_boucle)) {
        validatedTest = { dans_boucle: test.dans_boucle, message };
      } else if (isVariantObjectiveTest(test.variantes)) {
        validatedTest = { variantes: test.variantes, message };
      } else if (test.operateur === "+" || test.operateur === "*") {
        validatedTest = { operateur: test.operateur, message };
      } else if (
        typeof test.notation_scientifique === "string" &&
        /^(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+$/.test(test.notation_scientifique)
      ) {
        validatedTest = {
          notation_scientifique: test.notation_scientifique,
          message,
        };
      } else if (
        isRecord(test.print_option) &&
        (test.print_option.nom === "end" || test.print_option.nom === "sep") &&
        typeof test.print_option.valeur === "string"
      ) {
        validatedTest = {
          print_option: {
            nom: test.print_option.nom,
            valeur: test.print_option.valeur,
          },
          message,
        };
      } else if (test.f_string === true) {
        validatedTest = { f_string: true, message };
      } else if (typeof test.format_spec === "string" && test.format_spec.length > 0) {
        validatedTest = { format_spec: test.format_spec, message };
      } else {
        throw new Error(`Test d’objectif invalide dans l’exercice ${candidate.id}.`);
      }
      return { texte: objective.texte, test: validatedTest };
    });

    return {
      id: candidate.id,
      type: candidate.type,
      rappel: candidate.rappel,
      mission: candidate.mission,
      code_depart: candidate.code_depart,
      objectifs,
      indices: candidate.indices,
      solution: candidate.solution,
      xp: candidate.xp,
      source: candidate.source,
    };
  });

  return { id: value.id, titre: value.titre, exercices: exercises };
}
