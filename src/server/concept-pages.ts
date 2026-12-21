import { db } from "@/db";
import {
  conceptPages,
  conceptPageWords,
  type ConceptPageFaqItem,
} from "@/db/schema/concept_pages";
import { NAVIGATION_MEANING_LIKE_PATTERN } from "@/src/lib/word-indexability";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";

export const CONCEPT_PAGES_CACHE_TAG = "concept-pages";

export type PublishedConceptSummary = {
  id: number;
  slug: string;
  titleTr: string;
  titleEn: string | null;
  summaryTr: string;
  summaryEn: string | null;
  publishedAt: string | null;
  updatedAt: string;
  wordCount: number;
  sectionTitles: string[];
  sampleWords: string[];
};

export type PublishedConceptWordEntry = {
  wordId: number;
  name: string;
  phonetic: string | null;
  firstMeaning: string;
  partOfSpeech: string | null;
  originLanguageTr: string | null;
  originLanguageEn: string | null;
  rootText: string | null;
  sectionTitleTr: string;
  noteTr: string | null;
  sortOrder: number;
};

export type PublishedConceptSection = {
  titleTr: string;
  words: PublishedConceptWordEntry[];
};

export type PublishedConceptDetail = {
  id: number;
  slug: string;
  titleTr: string;
  titleEn: string | null;
  summaryTr: string;
  summaryEn: string | null;
  introTr: string;
  introEn: string | null;
  faqJson: ConceptPageFaqItem[];
  publishedAt: string | null;
  updatedAt: string;
  wordCount: number;
  sections: PublishedConceptSection[];
  relatedConcepts: Array<{
    slug: string;
    titleTr: string;
    titleEn: string | null;
    summaryTr: string;
    wordCount: number;
  }>;
};

export type WordConceptBadge = {
  slug: string;
  titleTr: string;
  titleEn: string | null;
};

const CONCEPT_CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHED_CONCEPTS = 200;

let publishedListCache: { value: PublishedConceptSummary[]; expiresAt: number } | null = null;
const publishedDetailCache = new Map<string, { value: PublishedConceptDetail; expiresAt: number }>();
const wordConceptsCache = new Map<number, { value: WordConceptBadge[]; expiresAt: number }>();

function safeRevalidate(fn: () => void): void {
  try {
    fn();
  } catch {
    // No-op when invoked outside a Next.js request context (CLI scripts / unit tests).
  }
}

export function revalidateConceptPagesCache(slug?: string): void {
  publishedListCache = null;
  wordConceptsCache.clear();
  if (slug) {
    publishedDetailCache.delete(slug);
  } else {
    publishedDetailCache.clear();
  }

  safeRevalidate(() => revalidatePath("/[locale]/concepts", "page"));
  safeRevalidate(() => revalidatePath("/[locale]/concepts/[slug]", "page"));
  safeRevalidate(() => revalidatePath("/[locale]/(search)/search/[word]", "page"));
  safeRevalidate(() => revalidatePath("/tr/konular"));
  safeRevalidate(() => revalidatePath("/tr/concepts"));
  safeRevalidate(() => revalidatePath("/en/concepts"));
  safeRevalidate(() => revalidatePath("/sitemap-static.xml"));
  if (slug) {
    safeRevalidate(() => revalidatePath(`/tr/konular/${slug}`));
    safeRevalidate(() => revalidatePath(`/tr/concepts/${slug}`));
    safeRevalidate(() => revalidatePath(`/en/concepts/${slug}`));
  }
  safeRevalidate(() => revalidateTag(CONCEPT_PAGES_CACHE_TAG, "max"));
}

export async function getPublishedConceptPages(): Promise<PublishedConceptSummary[]> {
  const now = Date.now();
  if (publishedListCache && publishedListCache.expiresAt > now) {
    return publishedListCache.value;
  }

  const rows = (await db.execute(sql`
      SELECT
        cp.id::int AS id,
        cp.slug,
        cp.title_tr AS "titleTr",
        cp.title_en AS "titleEn",
        cp.summary_tr AS "summaryTr",
        cp.summary_en AS "summaryEn",
        cp.published_at::text AS "publishedAt",
        cp.updated_at::text AS "updatedAt",
        COUNT(cpw.id)::int AS "wordCount",
        COALESCE(
          ARRAY_AGG(DISTINCT cpw.section_title_tr) FILTER (WHERE cpw.section_title_tr IS NOT NULL),
          ARRAY[]::text[]
        ) AS "sectionTitles",
        COALESCE(
          (ARRAY_AGG(w.name ORDER BY cpw.sort_order ASC, cpw.id ASC))[1:6],
          ARRAY[]::text[]
        ) AS "sampleWords"
      FROM concept_pages cp
      LEFT JOIN concept_page_words cpw ON cpw.concept_page_id = cp.id
      LEFT JOIN words w ON w.id = cpw.word_id
      WHERE cp.status = 'published'
      GROUP BY cp.id
      ORDER BY COALESCE(cp.published_at, cp.created_at) DESC, cp.id DESC;
    `)) as PublishedConceptSummary[];

  const normalized = rows.map((row) => ({
    ...row,
    id: Number(row.id),
    wordCount: Number(row.wordCount ?? 0),
    sectionTitles: Array.isArray(row.sectionTitles) ? row.sectionTitles : [],
    sampleWords: Array.isArray(row.sampleWords)
      ? row.sampleWords.filter((item): item is string => Boolean(item))
      : [],
  }));

  publishedListCache = {
    value: normalized,
    expiresAt: now + CONCEPT_CACHE_TTL_MS,
  };
  return normalized;
}

export async function getPublishedConceptPageBySlug(
  slug: string,
): Promise<PublishedConceptDetail | null> {
  const now = Date.now();
  const cached = publishedDetailCache.get(slug);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const [page] = await db
    .select()
    .from(conceptPages)
    .where(and(eq(conceptPages.slug, slug), eq(conceptPages.status, "published")))
    .limit(1);

  if (!page) {
    publishedDetailCache.delete(slug);
    return null;
  }

  const [wordRows, relatedRows] = await Promise.all([
    db.execute(sql`
        WITH first_meaning AS (
          SELECT DISTINCT ON (m.word_id)
            m.word_id,
            m.meaning,
            p.part_of_speech
          FROM meanings m
          LEFT JOIN part_of_speechs p ON p.id = m.part_of_speech_id
          WHERE LENGTH(TRIM(m.meaning)) > 0
            AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
          ORDER BY m.word_id, m."order", m.id
        ),
        origin_info AS (
          SELECT DISTINCT ON (r.word_id)
            r.word_id,
            r.root AS root_text,
            l.language_tr,
            l.language_en
          FROM roots r
          LEFT JOIN languages l ON l.id = r.language_id
          ORDER BY r.word_id, r.id
        )
        SELECT
          cpw.word_id::int AS "wordId",
          w.name,
          w.phonetic,
          COALESCE(fm.meaning, '') AS "firstMeaning",
          fm.part_of_speech AS "partOfSpeech",
          oi.language_tr AS "originLanguageTr",
          oi.language_en AS "originLanguageEn",
          oi.root_text AS "rootText",
          cpw.section_title_tr AS "sectionTitleTr",
          cpw.note_tr AS "noteTr",
          cpw.sort_order::int AS "sortOrder"
        FROM concept_page_words cpw
        INNER JOIN words w ON w.id = cpw.word_id
        LEFT JOIN first_meaning fm ON fm.word_id = w.id
        LEFT JOIN origin_info oi ON oi.word_id = w.id
        WHERE cpw.concept_page_id = ${page.id}
        ORDER BY cpw.sort_order ASC, cpw.id ASC;
      `) as Promise<PublishedConceptWordEntry[]>,
    db.execute(sql`
        SELECT
          cp.slug,
          cp.title_tr AS "titleTr",
          cp.title_en AS "titleEn",
          cp.summary_tr AS "summaryTr",
          COUNT(cpw.id)::int AS "wordCount"
        FROM concept_pages cp
        LEFT JOIN concept_page_words cpw ON cpw.concept_page_id = cp.id
        WHERE cp.status = 'published'
          AND cp.id <> ${page.id}
        GROUP BY cp.id
        ORDER BY COALESCE(cp.published_at, cp.created_at) DESC, cp.id DESC
        LIMIT 4;
      `) as Promise<
      Array<{
        slug: string;
        titleTr: string;
        titleEn: string | null;
        summaryTr: string;
        wordCount: number;
      }>
    >,
  ]);

  const normalizedWords: PublishedConceptWordEntry[] = wordRows.map((row) => ({
    wordId: Number(row.wordId),
    name: String(row.name),
    phonetic: row.phonetic ?? null,
    firstMeaning: String(row.firstMeaning ?? "").trim(),
    partOfSpeech: row.partOfSpeech ?? null,
    originLanguageTr: row.originLanguageTr ?? null,
    originLanguageEn: row.originLanguageEn ?? null,
    rootText: row.rootText ?? null,
    sectionTitleTr: String(row.sectionTitleTr || "Temel Kelimeler"),
    noteTr: row.noteTr ?? null,
    sortOrder: Number(row.sortOrder ?? 0),
  }));

  const sectionMap = new Map<string, PublishedConceptWordEntry[]>();
  for (const entry of normalizedWords) {
    const existing = sectionMap.get(entry.sectionTitleTr) ?? [];
    existing.push(entry);
    sectionMap.set(entry.sectionTitleTr, existing);
  }

  const sections: PublishedConceptSection[] = [...sectionMap.entries()].map(
    ([titleTr, entries]) => ({
      titleTr,
      words: entries,
    }),
  );

  const detail: PublishedConceptDetail = {
    id: page.id,
    slug: page.slug,
    titleTr: page.titleTr,
    titleEn: page.titleEn,
    summaryTr: page.summaryTr,
    summaryEn: page.summaryEn,
    introTr: page.introTr,
    introEn: page.introEn,
    faqJson: Array.isArray(page.faqJson) ? page.faqJson : [],
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
    updatedAt: page.updatedAt.toISOString(),
    wordCount: normalizedWords.length,
    sections,
    relatedConcepts: relatedRows.map((row) => ({
      slug: row.slug,
      titleTr: row.titleTr,
      titleEn: row.titleEn,
      summaryTr: row.summaryTr,
      wordCount: Number(row.wordCount ?? 0),
    })),
  };

  if (publishedDetailCache.size >= MAX_CACHED_CONCEPTS) {
    publishedDetailCache.clear();
  }
  publishedDetailCache.set(slug, {
    value: detail,
    expiresAt: now + CONCEPT_CACHE_TTL_MS,
  });

  return detail;
}

export async function getPublishedConceptPagesForWord(
  wordId: number,
): Promise<WordConceptBadge[]> {
  const now = Date.now();
  const cached = wordConceptsCache.get(wordId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const rows = await db
    .select({
      slug: conceptPages.slug,
      titleTr: conceptPages.titleTr,
      titleEn: conceptPages.titleEn,
    })
    .from(conceptPageWords)
    .innerJoin(conceptPages, eq(conceptPageWords.conceptPageId, conceptPages.id))
    .where(
      and(
        eq(conceptPageWords.wordId, wordId),
        eq(conceptPages.status, "published"),
      ),
    )
    .orderBy(desc(conceptPages.publishedAt), asc(conceptPages.id))
    .limit(4);

  if (wordConceptsCache.size >= 2000) {
    wordConceptsCache.clear();
  }
  wordConceptsCache.set(wordId, {
    value: rows,
    expiresAt: now + CONCEPT_CACHE_TTL_MS,
  });
  return rows;
}

export async function getPublishedConceptPageSitemapEntries(): Promise<{ slug: string }[]> {
  return db
    .select({ slug: conceptPages.slug })
    .from(conceptPages)
    .where(eq(conceptPages.status, "published"))
    .orderBy(desc(conceptPages.publishedAt), desc(conceptPages.id));
}

export async function getPublishedConceptShareFeed(limit = 10) {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  return db
    .select({
      id: conceptPages.id,
      slug: conceptPages.slug,
      titleTr: conceptPages.titleTr,
      summaryTr: conceptPages.summaryTr,
      shareCopyTr: conceptPages.shareCopyTr,
      publishedAt: conceptPages.publishedAt,
    })
    .from(conceptPages)
    .where(and(eq(conceptPages.status, "published"), ne(conceptPages.slug, "")))
    .orderBy(desc(conceptPages.publishedAt), desc(conceptPages.id))
    .limit(safeLimit);
}
