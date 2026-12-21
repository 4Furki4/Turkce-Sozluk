import type { db as applicationDb } from "@/db";
import { conceptPages } from "@/db/schema/concept_pages";
import { env } from "@/src/env.mjs";
import {
  expandSeedKeywords,
  normalizeTopicLabelTr,
  slugifyTurkishConcept,
  type ConceptCandidateWord,
  type ConceptOpportunity,
  type ConceptSourceStrategy,
} from "@/src/lib/concept-pages";
import { NAVIGATION_MEANING_LIKE_PATTERN } from "@/src/lib/word-indexability";
import { sql } from "drizzle-orm";
import { Meilisearch } from "meilisearch";

type DbClient = typeof applicationDb;

// Broad grammatical/register labels that are too generic for standalone topic hubs.
const GENERIC_ATTRIBUTE_STOPWORDS = new Set([
  "isim",
  "sıfat",
  "zarf",
  "fiil",
  "zamir",
  "edat",
  "bağlaç",
  "ünlem",
  "mecaz",
  "mecazi",
  "nesnesiz",
  "nesneli",
  "geçişli",
  "geçişsiz",
  "nsz",
  "tekil",
  "çoğul",
  "özel",
  "özel ad",
  "alaysı",
  "şaka yollu",
  "kaba",
  "teklifsiz konuşmada",
  "senli benli",
]);

function isNonThematicAttribute(rawLabel: string): boolean {
  const normalized = rawLabel.trim().toLocaleLowerCase("tr-TR");
  if (!normalized || normalized.length < 3) return true;
  // Filter Turkish verb valency markers such as "-i", "-e", "-de", "-den", "-le".
  if (normalized.startsWith("-") || normalized.endsWith("-")) return true;
  return GENERIC_ATTRIBUTE_STOPWORDS.has(normalized);
}

const CURATED_FALLBACK_OPPORTUNITIES: Array<{
  topicKey: string;
  label: string;
  query: string;
  titleTr: string;
  rationaleTr: string;
  rationaleEn: string;
}> = [
  {
    topicKey: "custom:bitkiler",
    label: "Bitkiler ve Botanik",
    query: "bitki",
    titleTr: "Bitkiler ve Botanik ile İlgili Türkçe Kelimeler",
    rationaleTr: "Doğa, tarım ve biyoloji öğrencileri için yüksek paylaşım potansiyeline sahip kavram dizini.",
    rationaleEn: "High-shareability botanical and plant vocabulary hub for nature and biology readers.",
  },
  {
    topicKey: "custom:denizcilik",
    label: "Denizcilik ve Gemi Terimleri",
    query: "denizcilik",
    titleTr: "Denizcilik ve Gemi Terimleri Sözlüğü",
    rationaleTr: "İtalyanca ve Yunanca kökenli zengin Türkçe denizcilik terminolojisi güçlü bağlantı potansiyeli taşır.",
    rationaleEn: "Rich Turkish maritime vocabulary with Mediterranean etymologies that attracts editorial links.",
  },
  {
    topicKey: "custom:duygular",
    label: "Duygu ve Ruh Hâli Kelimeleri",
    query: "duygu",
    titleTr: "Türkçede Duygu ve Ruh Hâli Kelimeleri",
    rationaleTr: "Yazarlar, öğrenciler ve Türkçe öğrenenler tarafından sık aranan ince anlam farkları.",
    rationaleEn: "High-intent emotional nuance vocabulary searched by writers and Turkish learners.",
  },
  {
    topicKey: "custom:mutfak",
    label: "Türk Mutfağı ve Yemek Kelimeleri",
    query: "mutfak",
    titleTr: "Türk Mutfağı ve Gastronomi Kelimeleri",
    rationaleTr: "Kültürel ve gastronomik kökenleriyle sosyal medyada ve bloglarda kolayca paylaşılır.",
    rationaleEn: "Culinary and gastronomy terms with strong cultural appeal for blogs and newsletters.",
  },
];

type RawCandidateRow = {
  wordId: number;
  name: string;
  phonetic: string | null;
  firstMeaning: string;
  partOfSpeech: string | null;
  originLanguageTr: string | null;
  originLanguageEn: string | null;
  rootText: string | null;
  attributes: string[] | null;
  exampleCount: number;
  meaningCount: number;
  viewCount: number;
};

function normalizeCandidateRows(rows: RawCandidateRow[]): ConceptCandidateWord[] {
  return rows.map((row) => ({
    wordId: Number(row.wordId),
    name: String(row.name),
    phonetic: row.phonetic ?? null,
    firstMeaning: String(row.firstMeaning ?? "").trim(),
    partOfSpeech: row.partOfSpeech ?? null,
    originLanguageTr: row.originLanguageTr ?? null,
    originLanguageEn: row.originLanguageEn ?? null,
    rootText: row.rootText ?? null,
    attributes: Array.isArray(row.attributes)
      ? row.attributes.filter((item): item is string => Boolean(item && item.trim()))
      : [],
    exampleCount: Number(row.exampleCount ?? 0),
    meaningCount: Number(row.meaningCount ?? 0),
    viewCount: Number(row.viewCount ?? 0),
  }));
}

export { expandSeedKeywords };

async function fetchMeiliWordIds(query: string, limit = 40): Promise<number[]> {
  if (!env.MEILI_HOST) return [];
  try {
    const client = new Meilisearch({
      host: env.MEILI_HOST,
      apiKey: env.MEILI_MASTER_KEY,
    });
    const signal = AbortSignal.timeout(1_500);
    const result = await client.index("meanings").search(
      query,
      {
        limit,
        attributesToRetrieve: ["wordId"],
      },
      { signal },
    );
    const ids = new Set<number>();
    for (const hit of result.hits) {
      const id = Number((hit as { wordId?: unknown }).wordId);
      if (Number.isSafeInteger(id) && id > 0) {
        ids.add(id);
      }
    }
    return [...ids];
  } catch {
    return [];
  }
}

export async function discoverConceptOpportunities(
  db: DbClient,
  limit = 16,
): Promise<ConceptOpportunity[]> {
  const safeLimit = Math.max(4, Math.min(limit, 40));

  const [existingPages, meaningAttrRows, wordAttrRows, languageRows] = await Promise.all([
    db
      .select({
        topicKey: conceptPages.topicKey,
        slug: conceptPages.slug,
      })
      .from(conceptPages)
      .catch(() => []),
    db.execute(sql`
      SELECT
        ma.attribute AS label,
        COUNT(DISTINCT w.name)::int AS "candidateCount",
        COALESCE(SUM(COALESCE(w.view_count, 0)), 0)::int AS "totalViews"
      FROM meaning_attributes ma
      INNER JOIN meanings_attributes mma ON mma.attribute_id = ma.id
      INNER JOIN meanings m ON m.id = mma.meaning_id
      INNER JOIN words w ON w.id = m.word_id
      WHERE LENGTH(TRIM(m.meaning)) > 0
        AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
      GROUP BY ma.attribute
      HAVING COUNT(DISTINCT w.name) >= 12
      ORDER BY COALESCE(SUM(COALESCE(w.view_count, 0)), 0) DESC, COUNT(DISTINCT w.name) DESC
      LIMIT 40;
    `) as Promise<Array<{ label: string; candidateCount: number; totalViews: number }>>,
    db.execute(sql`
      SELECT
        wa.attribute AS label,
        COUNT(DISTINCT w.name)::int AS "candidateCount",
        COALESCE(SUM(COALESCE(w.view_count, 0)), 0)::int AS "totalViews"
      FROM word_attributes wa
      INNER JOIN words_attributes wwa ON wwa.attribute_id = wa.id
      INNER JOIN words w ON w.id = wwa.word_id
      WHERE EXISTS (
        SELECT 1 FROM meanings m
        WHERE m.word_id = w.id
          AND LENGTH(TRIM(m.meaning)) > 0
          AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
      )
      GROUP BY wa.attribute
      HAVING COUNT(DISTINCT w.name) >= 12
      ORDER BY COALESCE(SUM(COALESCE(w.view_count, 0)), 0) DESC, COUNT(DISTINCT w.name) DESC
      LIMIT 25;
    `) as Promise<Array<{ label: string; candidateCount: number; totalViews: number }>>,
    db.execute(sql`
      SELECT
        l.language_tr AS label,
        COUNT(DISTINCT w.name)::int AS "candidateCount",
        COALESCE(SUM(COALESCE(w.view_count, 0)), 0)::int AS "totalViews"
      FROM languages l
      INNER JOIN roots r ON r.language_id = l.id
      INNER JOIN words w ON w.id = r.word_id
      WHERE LENGTH(TRIM(COALESCE(l.language_tr, ''))) > 1
        AND EXISTS (
          SELECT 1 FROM meanings m
          WHERE m.word_id = w.id
            AND LENGTH(TRIM(m.meaning)) > 0
            AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
        )
      GROUP BY l.language_tr
      HAVING COUNT(DISTINCT w.name) >= 20
      ORDER BY COALESCE(SUM(COALESCE(w.view_count, 0)), 0) DESC, COUNT(DISTINCT w.name) DESC
      LIMIT 15;
    `) as Promise<Array<{ label: string; candidateCount: number; totalViews: number }>>,
  ]);

  const existingTopicKeys = new Set(
    existingPages
      .map((row) => row.topicKey?.trim().toLocaleLowerCase("tr-TR"))
      .filter((key): key is string => Boolean(key)),
  );
  const existingSlugs = new Set(existingPages.map((row) => row.slug));

  const opportunities: ConceptOpportunity[] = [];
  const seenKeys = new Set<string>();

  const pushIfNew = (opportunity: ConceptOpportunity) => {
    const normalizedKey = opportunity.topicKey.toLocaleLowerCase("tr-TR");
    if (
      existingTopicKeys.has(normalizedKey) ||
      existingSlugs.has(opportunity.suggestedSlug) ||
      seenKeys.has(normalizedKey)
    ) {
      return;
    }
    seenKeys.add(normalizedKey);
    opportunities.push(opportunity);
  };

  for (const row of meaningAttrRows) {
    const rawLabel = String(row.label ?? "").trim();
    const normalized = rawLabel.toLocaleLowerCase("tr-TR");
    if (isNonThematicAttribute(rawLabel)) continue;
    const pretty = normalizeTopicLabelTr(rawLabel);
    const titleTr = `${pretty} Terimleri ve Kelimeleri`;
    pushIfNew({
      topicKey: `meaning_attribute:${normalized}`,
      strategy: "meaning_attribute",
      label: pretty,
      query: rawLabel,
      suggestedSlug: slugifyTurkishConcept(titleTr),
      suggestedTitleTr: titleTr,
      candidateCount: Number(row.candidateCount ?? 0),
      totalViews: Number(row.totalViews ?? 0),
      rationaleTr: `Sözlükte "${pretty}" alan etiketiyle doğrulanmış ${Number(row.candidateCount ?? 0)} madde bulunuyor.`,
      rationaleEn: `${Number(row.candidateCount ?? 0)} verified dictionary entries share the "${pretty}" domain label.`,
    });
  }

  for (const row of wordAttrRows) {
    const rawLabel = String(row.label ?? "").trim();
    const normalized = rawLabel.toLocaleLowerCase("tr-TR");
    if (isNonThematicAttribute(rawLabel)) continue;
    const pretty = normalizeTopicLabelTr(rawLabel);
    const titleTr = `${pretty} Kelimeleri Sözlüğü`;
    pushIfNew({
      topicKey: `word_attribute:${normalized}`,
      strategy: "word_attribute",
      label: pretty,
      query: rawLabel,
      suggestedSlug: slugifyTurkishConcept(titleTr),
      suggestedTitleTr: titleTr,
      candidateCount: Number(row.candidateCount ?? 0),
      totalViews: Number(row.totalViews ?? 0),
      rationaleTr: `"${pretty}" etiketli ${Number(row.candidateCount ?? 0)} kelime güçlü bir tematik merkez oluşturabilir.`,
      rationaleEn: `${Number(row.candidateCount ?? 0)} entries tagged "${pretty}" form a strong thematic cluster.`,
    });
  }

  for (const row of languageRows) {
    const rawLabel = String(row.label ?? "").trim();
    const normalized = rawLabel.toLocaleLowerCase("tr-TR");
    if (!rawLabel || normalized === "türkçe") continue;
    const pretty = normalizeTopicLabelTr(rawLabel);
    const titleTr = `${pretty} Kökenli Türkçe Kelimeler Sözlüğü`;
    pushIfNew({
      topicKey: `origin_language:${normalized}`,
      strategy: "origin_language",
      label: `${pretty} Kökenli`,
      query: rawLabel,
      suggestedSlug: slugifyTurkishConcept(titleTr),
      suggestedTitleTr: titleTr,
      candidateCount: Number(row.candidateCount ?? 0),
      totalViews: Number(row.totalViews ?? 0),
      rationaleTr: `Etimoloji meraklıları için ${Number(row.candidateCount ?? 0)} ${pretty} kökenli Türkçe madde hazır.`,
      rationaleEn: `${Number(row.candidateCount ?? 0)} Turkish entries with ${pretty} origin ready for an etymology hub.`,
    });
  }

  // Always offer curated evergreen themes if the DB has few domain labels or they haven't been created yet.
  for (const curated of CURATED_FALLBACK_OPPORTUNITIES) {
    pushIfNew({
      topicKey: curated.topicKey,
      strategy: "keyword_cluster",
      label: curated.label,
      query: curated.query,
      suggestedSlug: slugifyTurkishConcept(curated.titleTr),
      suggestedTitleTr: curated.titleTr,
      candidateCount: 0,
      totalViews: 0,
      rationaleTr: curated.rationaleTr,
      rationaleEn: curated.rationaleEn,
    });
  }

  return opportunities.slice(0, safeLimit);
}

async function hydrateCandidatesByWordIds(
  db: DbClient,
  wordIds: number[],
  limit: number,
): Promise<ConceptCandidateWord[]> {
  if (wordIds.length === 0) return [];

  const uniqueIds = [...new Set(wordIds)].slice(0, 300);
  const idArraySql = sql`ARRAY[${sql.join(uniqueIds.map((id) => sql`${id}`), sql`, `)}]::int[]`;

  const rows = (await db.execute(sql`
    WITH target_words AS (
      SELECT w.id, w.name, w.variant, w.phonetic, COALESCE(w.view_count, 0)::int AS view_count
      FROM words w
      WHERE w.id = ANY(${idArraySql})
    ),
    substantive_meanings AS (
      SELECT m.*
      FROM meanings m
      INNER JOIN target_words tw ON tw.id = m.word_id
      WHERE LENGTH(TRIM(m.meaning)) > 0
        AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
    ),
    first_meaning AS (
      SELECT DISTINCT ON (m.word_id)
        m.word_id,
        m.meaning,
        p.part_of_speech
      FROM substantive_meanings m
      LEFT JOIN part_of_speechs p ON p.id = m.part_of_speech_id
      ORDER BY m.word_id, m."order", m.id
    ),
    meaning_stats AS (
      SELECT word_id, COUNT(*)::int AS meaning_count
      FROM substantive_meanings
      GROUP BY word_id
    ),
    example_stats AS (
      SELECT m.word_id, COUNT(e.id)::int AS example_count
      FROM substantive_meanings m
      INNER JOIN examples e ON e.meaning_id = m.id
      GROUP BY m.word_id
    ),
    origin_info AS (
      SELECT DISTINCT ON (r.word_id)
        r.word_id,
        r.root AS root_text,
        l.language_tr,
        l.language_en
      FROM roots r
      LEFT JOIN languages l ON l.id = r.language_id
      WHERE r.word_id = ANY(${idArraySql})
      ORDER BY r.word_id, r.id
    ),
    attr_info AS (
      SELECT word_id, ARRAY_AGG(DISTINCT attribute) AS attributes
      FROM (
        SELECT wwa.word_id, wa.attribute
        FROM words_attributes wwa
        INNER JOIN word_attributes wa ON wa.id = wwa.attribute_id
        WHERE wwa.word_id = ANY(${idArraySql})
        UNION ALL
        SELECT m.word_id, ma.attribute
        FROM substantive_meanings m
        INNER JOIN meanings_attributes mma ON mma.meaning_id = m.id
        INNER JOIN meaning_attributes ma ON ma.id = mma.attribute_id
      ) combined_attrs
      GROUP BY word_id
    ),
    ranked AS (
      SELECT
        tw.id AS "wordId",
        tw.name,
        tw.phonetic,
        fm.meaning AS "firstMeaning",
        fm.part_of_speech AS "partOfSpeech",
        oi.language_tr AS "originLanguageTr",
        oi.language_en AS "originLanguageEn",
        oi.root_text AS "rootText",
        COALESCE(ai.attributes, ARRAY[]::text[]) AS attributes,
        COALESCE(es.example_count, 0)::int AS "exampleCount",
        ms.meaning_count::int AS "meaningCount",
        tw.view_count AS "viewCount",
        (
          tw.view_count * 4
          + ms.meaning_count * 10
          + COALESCE(es.example_count, 0) * 14
          + CASE WHEN oi.language_tr IS NOT NULL THEN 6 ELSE 0 END
          + CASE WHEN LENGTH(fm.meaning) >= 24 THEN 6 ELSE 0 END
        ) AS quality_score,
        ROW_NUMBER() OVER (
          PARTITION BY LOWER(tw.name)
          ORDER BY COALESCE(tw.variant, 0), tw.id
        ) AS name_rank
      FROM target_words tw
      INNER JOIN first_meaning fm ON fm.word_id = tw.id
      INNER JOIN meaning_stats ms ON ms.word_id = tw.id
      LEFT JOIN example_stats es ON es.word_id = tw.id
      LEFT JOIN origin_info oi ON oi.word_id = tw.id
      LEFT JOIN attr_info ai ON ai.word_id = tw.id
    )
    SELECT
      "wordId",
      name,
      phonetic,
      "firstMeaning",
      "partOfSpeech",
      "originLanguageTr",
      "originLanguageEn",
      "rootText",
      attributes,
      "exampleCount",
      "meaningCount",
      "viewCount"
    FROM ranked
    WHERE name_rank = 1
    ORDER BY quality_score DESC, LOWER(name), name
    LIMIT ${limit};
  `)) as RawCandidateRow[];

  return normalizeCandidateRows(rows);
}

export async function mineConceptCandidates(
  db: DbClient,
  params: {
    query: string;
    strategy: Exclude<ConceptSourceStrategy, "auto" | "external_agent" | "manual">;
    extraKeywords?: string[];
    maxCandidates?: number;
  },
): Promise<ConceptCandidateWord[]> {
  const maxCandidates = Math.max(10, Math.min(params.maxCandidates ?? 60, 120));
  const cleanedQuery = params.query.trim();
  if (!cleanedQuery) return [];

  if (params.strategy === "meaning_attribute") {
    const idRows = (await db.execute(sql`
      SELECT DISTINCT m.word_id AS id
      FROM meaning_attributes ma
      INNER JOIN meanings_attributes mma ON mma.attribute_id = ma.id
      INNER JOIN meanings m ON m.id = mma.meaning_id
      WHERE LOWER(ma.attribute) = LOWER(${cleanedQuery})
        AND LENGTH(TRIM(m.meaning)) > 0
        AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
      LIMIT 250;
    `)) as Array<{ id: number }>;

    return hydrateCandidatesByWordIds(
      db,
      idRows.map((row) => Number(row.id)),
      maxCandidates,
    );
  }

  if (params.strategy === "word_attribute") {
    const idRows = (await db.execute(sql`
      SELECT DISTINCT wwa.word_id AS id
      FROM word_attributes wa
      INNER JOIN words_attributes wwa ON wwa.attribute_id = wa.id
      WHERE LOWER(wa.attribute) = LOWER(${cleanedQuery})
      LIMIT 250;
    `)) as Array<{ id: number }>;

    return hydrateCandidatesByWordIds(
      db,
      idRows.map((row) => Number(row.id)),
      maxCandidates,
    );
  }

  if (params.strategy === "origin_language") {
    const idRows = (await db.execute(sql`
      SELECT DISTINCT r.word_id AS id
      FROM languages l
      INNER JOIN roots r ON r.language_id = l.id
      WHERE LOWER(l.language_tr) = LOWER(${cleanedQuery})
         OR LOWER(COALESCE(l.language_en, '')) = LOWER(${cleanedQuery})
      LIMIT 250;
    `)) as Array<{ id: number }>;

    return hydrateCandidatesByWordIds(
      db,
      idRows.map((row) => Number(row.id)),
      maxCandidates,
    );
  }

  // keyword_cluster: combine exact attribute matches, Postgres meaning/name keyword matching, and optional Meilisearch
  const keywords = expandSeedKeywords(cleanedQuery, params.extraKeywords);
  const patterns = keywords.map((kw) => `%${kw.replace(/[%_\\]/g, "")}%`).filter((p) => p.length > 2);

  if (patterns.length === 0) return [];

  const patternArraySql = sql`ARRAY[${sql.join(patterns.map((p) => sql`${p}`), sql`, `)}]::text[]`;

  const [attrRows, meaningRows, wordNameRows, meiliIds] = await Promise.all([
    db.execute(sql`
      SELECT DISTINCT word_id AS id
      FROM (
        SELECT m.word_id
        FROM meaning_attributes ma
        INNER JOIN meanings_attributes mma ON mma.attribute_id = ma.id
        INNER JOIN meanings m ON m.id = mma.meaning_id
        WHERE ma.attribute ILIKE ANY(${patternArraySql})
        UNION
        SELECT wwa.word_id
        FROM word_attributes wa
        INNER JOIN words_attributes wwa ON wwa.attribute_id = wa.id
        WHERE wa.attribute ILIKE ANY(${patternArraySql})
      ) matched_attrs
      LIMIT 120;
    `) as Promise<Array<{ id: number }>>,
    db.execute(sql`
      SELECT DISTINCT m.word_id AS id
      FROM meanings m
      WHERE m.meaning ILIKE ANY(${patternArraySql})
        AND LENGTH(TRIM(m.meaning)) > 0
        AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
      LIMIT 160;
    `) as Promise<Array<{ id: number }>>,
    db.execute(sql`
      SELECT w.id
      FROM words w
      WHERE w.name ILIKE ANY(${patternArraySql})
      LIMIT 80;
    `) as Promise<Array<{ id: number }>>,
    fetchMeiliWordIds(keywords.slice(0, 5).join(" "), 50),
  ]);

  const combinedIds = [
    ...attrRows.map((row) => Number(row.id)),
    ...meiliIds,
    ...wordNameRows.map((row) => Number(row.id)),
    ...meaningRows.map((row) => Number(row.id)),
  ].filter((id) => Number.isSafeInteger(id) && id > 0);

  return hydrateCandidatesByWordIds(db, combinedIds, maxCandidates);
}
