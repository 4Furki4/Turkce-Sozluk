import { db } from "@/db";
import { galatiMeshur } from "@/db/schema/galatimeshur";
import { misspellings } from "@/db/schema/misspellings";
import { words } from "@/db/schema/words";
import {
  getPublishedConceptPagesForWord,
  type WordConceptBadge,
} from "@/src/server/concept-pages";
import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";

export type CachedMisspellingEntry = {
  id: number;
  wrong: string;
  correct: string;
};

export type CachedGalatiMeshurEntry = {
  id: number;
  word: string;
  explanation: string;
  correctUsage: string | null;
  createdAt?: Date | string;
};

export type WordUsageGuideContext = {
  misspellings: string[];
  galatiMeshur: {
    id: number;
    explanation: string;
    correctUsage: string | null;
  } | null;
  conceptPages: WordConceptBadge[];
};

export const getCachedMisspellings = unstable_cache(
  async (): Promise<CachedMisspellingEntry[]> => {
    return db
      .select({
        id: misspellings.id,
        wrong: misspellings.incorrectSpelling,
        correct: words.name,
      })
      .from(misspellings)
      .innerJoin(words, eq(misspellings.correctWordId, words.id))
      .orderBy(misspellings.id);
  },
  ["public-misspellings-list"],
  { revalidate: 86400 },
);

export const getCachedGalatiMeshurList = unstable_cache(
  async (): Promise<CachedGalatiMeshurEntry[]> => {
    return db
      .select({
        id: galatiMeshur.id,
        word: words.name,
        explanation: galatiMeshur.explanation,
        correctUsage: galatiMeshur.correctUsage,
      })
      .from(galatiMeshur)
      .innerJoin(words, eq(galatiMeshur.wordId, words.id))
      .orderBy(galatiMeshur.id);
  },
  ["public-galati-meshur-list"],
  { revalidate: 86400 },
);

export const getCachedGalatiMeshurById = unstable_cache(
  async (id: number): Promise<CachedGalatiMeshurEntry | null> => {
    const [entry] = await db
      .select({
        id: galatiMeshur.id,
        word: words.name,
        explanation: galatiMeshur.explanation,
        correctUsage: galatiMeshur.correctUsage,
        createdAt: galatiMeshur.createdAt,
      })
      .from(galatiMeshur)
      .innerJoin(words, eq(galatiMeshur.wordId, words.id))
      .where(eq(galatiMeshur.id, id))
      .limit(1);

    return entry ?? null;
  },
  ["public-galati-meshur-detail"],
  { revalidate: 86400 },
);

export const getWordUsageGuideContext = unstable_cache(
  async (wordId: number): Promise<WordUsageGuideContext> => {
    const [misspellingRows, galatiRows, conceptPages] = await Promise.all([
      db
        .select({ wrong: misspellings.incorrectSpelling })
        .from(misspellings)
        .where(eq(misspellings.correctWordId, wordId))
        .orderBy(misspellings.id)
        .limit(5),
      db
        .select({
          id: galatiMeshur.id,
          explanation: galatiMeshur.explanation,
          correctUsage: galatiMeshur.correctUsage,
        })
        .from(galatiMeshur)
        .where(eq(galatiMeshur.wordId, wordId))
        .orderBy(galatiMeshur.id)
        .limit(1),
      getPublishedConceptPagesForWord(wordId).catch(() => []),
    ]);

    return {
      misspellings: misspellingRows
        .map((row) => row.wrong.trim())
        .filter(Boolean),
      galatiMeshur: galatiRows[0] ?? null,
      conceptPages,
    };
  },
  ["public-word-usage-guide-context"],
  { revalidate: 86400 },
);
