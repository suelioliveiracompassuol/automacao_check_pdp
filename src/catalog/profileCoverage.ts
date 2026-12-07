import type { CatalogRow } from "./parseCatalog.js";
import type { CatalogProfileCoverage, ProfileFieldCoverage, ProfileQuestionCoverage } from "./types.js";

/**
 * Customer-profile questions (the optional "sobre você" block of the review form, saved on the
 * Salesforce customer) next to the catalog field suggested to match each answer to a product:
 * for the PDPs the question applies to (hair questions → hair products), which values the field
 * has and how many PDPs leave it empty. It only reports what the export has; turning a value
 * into an answer is left to the business.
 */

interface QuestionSpec {
  key: string;
  block: string;
  label: string;
  question: string;
  answers: string[];
  universeLabel: string;
  inUniverse: (row: CatalogRow) => boolean;
  /** Suggested export columns, most relevant first. */
  columns: string[];
}

/**
 * The PDP's category (CategoryID) decides the block, not ProductType: face makeup (bases with
 * Tone) comes as ProductType "rosto-produtos" with CategoryID "maquiagem".
 */
const inCategory = (category: string) => (row: CatalogRow) => row.CategoryID === category;
const isHair = inCategory("cabelos");
const isMakeup = inCategory("maquiagem");
const isFace = inCategory("rosto");
/** Skin tone only applies to face makeup (base, corretivo, pó…), not to lipsticks or eyes. */
const FACE_MAKEUP_TYPES = new Set(["maquiagem-rosto", "rosto-produtos"]);
const isFaceMakeup = (row: CatalogRow) => isMakeup(row) && FACE_MAKEUP_TYPES.has(row.ProductType ?? "");

const YES_NO = ["sim", "não"];
const AGE_BANDS = ["18 a 24", "25 a 34", "35 a 44", "45 a 59", "60 ou mais"];

export const PROFILE_QUESTIONS: QuestionSpec[] = [
  {
    key: "hairType",
    block: "Cabelos",
    label: "tipo de cabelo",
    question: "como é o seu cabelo?",
    answers: ["liso", "cacheado", "crespo"],
    universeLabel: "cabelos",
    inUniverse: isHair,
    columns: ["Hair Type"],
  },
  {
    key: "hairChemistry",
    block: "Cabelos",
    label: "química",
    question: "seu cabelo tem química?",
    answers: YES_NO,
    universeLabel: "cabelos",
    inUniverse: isHair,
    columns: ["Treatment Type", "Hair Type"],
  },
  {
    key: "makeupSkinTone",
    block: "Maquiagem",
    label: "tom de pele",
    question: "qual é o tom da sua pele?",
    answers: ["clara", "média clara", "média", "média escura", "escura"],
    universeLabel: "maquiagem para o rosto",
    inUniverse: isFaceMakeup,
    columns: ["Tone"],
  },
  {
    key: "makeupSensitiveSkin",
    block: "Maquiagem",
    label: "pele sensível",
    question: "sua pele é sensível?",
    answers: YES_NO,
    universeLabel: "maquiagem",
    inUniverse: isMakeup,
    columns: ["Skin Type", "Hypoallergenic"],
  },
  {
    key: "makeupAge",
    block: "Maquiagem",
    label: "faixa etária",
    question: "qual é a sua faixa de idade?",
    answers: AGE_BANDS,
    universeLabel: "maquiagem",
    inUniverse: isMakeup,
    columns: ["Gama Edad"],
  },
  {
    key: "faceSkin",
    block: "Rosto",
    label: "pele do rosto",
    question: "como é a pele do seu rosto?",
    answers: ["oleosa", "mista", "seca"],
    universeLabel: "rosto",
    inUniverse: isFace,
    columns: ["Skin Type"],
  },
  {
    key: "faceSensitiveSkin",
    block: "Rosto",
    label: "pele sensível",
    question: "sua pele é sensível?",
    answers: YES_NO,
    universeLabel: "rosto",
    inUniverse: isFace,
    columns: ["Skin Type", "Hypoallergenic"],
  },
  {
    key: "faceAge",
    block: "Rosto",
    label: "faixa etária",
    question: "qual é a sua faixa de idade?",
    answers: AGE_BANDS,
    universeLabel: "rosto",
    inUniverse: isFace,
    columns: ["Gama Edad"],
  },
];

function fieldCoverage(column: string, rows: CatalogRow[]): ProfileFieldCoverage {
  const counts = new Map<string, number>();
  let empty = 0;
  for (const row of rows) {
    const value = (row[column] ?? "").trim();
    if (!value) {
      empty++;
      continue;
    }
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return {
    column,
    filled: rows.length - empty,
    empty,
    values: [...counts]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
  };
}

function coverageOf(spec: QuestionSpec, rows: CatalogRow[]): ProfileQuestionCoverage {
  const universe = rows.filter(spec.inUniverse);
  return {
    key: spec.key,
    block: spec.block,
    label: spec.label,
    question: spec.question,
    answers: spec.answers,
    universeLabel: spec.universeLabel,
    universe: universe.length,
    fields: spec.columns.map((column) => fieldCoverage(column, universe)),
  };
}

/** Only available PDPs: a recommendation can only point to what can be bought. */
export function buildProfileCoverage(rows: CatalogRow[]): CatalogProfileCoverage {
  const available = rows.filter((row) => row.OnlineAvailability === "true");
  return { questions: PROFILE_QUESTIONS.map((spec) => coverageOf(spec, available)) };
}
