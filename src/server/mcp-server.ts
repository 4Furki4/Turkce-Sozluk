import { db } from "@/db";
import { dailyWords } from "@/db/schema/daily-words";
import { galatiMeshur } from "@/db/schema/galatimeshur";
import { misspellings } from "@/db/schema/misspellings";
import { words } from "@/db/schema/words";
import {
  DEFAULT_MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_SERVER_INSTRUCTIONS,
  MCP_TOOLS,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
  type McpResourceDescriptor,
  type McpToolDescriptor,
} from "@/src/lib/mcp-metadata";
import {
  normalizeDictionaryQuery,
  sortDictionarySuggestions,
} from "@/src/lib/search-suggestions";
import {
  getBaseUrl,
  getConceptCanonicalUrl,
  getGalatiMeshurCanonicalUrl,
  getStaticRouteCanonicalUrl,
  getWordCanonicalUrl,
} from "@/src/lib/seo-utils";
import { NAVIGATION_MEANING_LIKE_PATTERN } from "@/src/lib/word-indexability";
import {
  buildWordInflectionSummary,
  type WordInflectionLabelKey,
} from "@/src/lib/word-inflections";
import {
  getPublishedConceptPageBySlug,
  getPublishedConceptPages,
  type PublishedConceptDetail,
  type PublishedConceptSummary,
} from "@/src/server/concept-pages";
import { readPublicDictionary } from "@/src/server/dictionary-cache";
import {
  getCachedGalatiMeshurList,
  getCachedMisspellings,
  getWordUsageGuideContext,
  type CachedGalatiMeshurEntry,
  type CachedMisspellingEntry,
  type WordUsageGuideContext,
} from "@/src/server/usage-guides";
import { readWord } from "@/src/server/word-cache";
import type { WordSearchResult } from "@/types";
import { desc, eq, ilike, lte, sql } from "drizzle-orm";
import { z } from "zod";

export {
  DEFAULT_MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_SERVER_INSTRUCTIONS,
  MCP_TOOLS,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
  type McpResourceDescriptor,
  type McpToolDescriptor,
};

export type JsonRpcId = string | number | null;

export type JsonRpcSuccessResponse = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: unknown;
};

export type JsonRpcErrorObject = {
  code: number;
  message: string;
  data?: unknown;
};

export type JsonRpcErrorResponse = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  error: JsonRpcErrorObject;
};

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

export type McpHttpOutcome = {
  status: number;
  protocolVersion: string;
  body: JsonRpcResponse | JsonRpcResponse[] | null;
};

export type McpSearchWordHit = {
  id: number;
  name: string;
  phonetic: string | null;
  firstMeaning: string | null;
  partOfSpeech: string | null;
};

export type McpDailyWordRecord = {
  date: string;
  wordId: number;
  name: string;
  phonetic: string | null;
  firstMeaning: string | null;
  partOfSpeech: string | null;
  originLanguageTr: string | null;
  originLanguageEn: string | null;
  rootText: string | null;
};

export type McpServerDeps = {
  lookupWord: (word: string) => Promise<WordSearchResult[]>;
  getUsageGuideContext: (wordId: number) => Promise<WordUsageGuideContext | null>;
  searchWords: (query: string, limit: number) => Promise<McpSearchWordHit[]>;
  getMisspellings: () => Promise<CachedMisspellingEntry[]>;
  getGalatiMeshurList: () => Promise<CachedGalatiMeshurEntry[]>;
  getWordOfTheDay: (date?: string) => Promise<McpDailyWordRecord | null>;
  listConceptPages: () => Promise<PublishedConceptSummary[]>;
  getConceptPageBySlug: (slug: string) => Promise<PublishedConceptDetail | null>;
};

const INFLECTION_LABELS: Record<
  WordInflectionLabelKey,
  { key: string; labelTr: string; labelEn: string }
> = {
  InflectionPlural: { key: "plural", labelTr: "Çoğul", labelEn: "Plural" },
  InflectionAccusative: { key: "accusative", labelTr: "Belirtme (-i)", labelEn: "Accusative" },
  InflectionDative: { key: "dative", labelTr: "Yönelme (-e)", labelEn: "Dative" },
  InflectionLocative: { key: "locative", labelTr: "Bulunma (-de)", labelEn: "Locative" },
  InflectionAblative: { key: "ablative", labelTr: "Ayrılma (-den)", labelEn: "Ablative" },
  InflectionGenitive: { key: "genitive", labelTr: "İlgi (-in)", labelEn: "Genitive" },
  InflectionPresent: {
    key: "present_continuous",
    labelTr: "Şimdiki zaman (o)",
    labelEn: "Present continuous (3sg)",
  },
  InflectionPast: {
    key: "past_seen",
    labelTr: "Görülen geçmiş (o)",
    labelEn: "Seen past (3sg)",
  },
  InflectionFuture: { key: "future", labelTr: "Gelecek zaman (o)", labelEn: "Future (3sg)" },
  InflectionAorist: { key: "aorist", labelTr: "Geniş zaman (o)", labelEn: "Aorist (3sg)" },
  InflectionNegation: {
    key: "negation",
    labelTr: "Olumsuz şimdiki (o)",
    labelEn: "Negative present (3sg)",
  },
};

const lookupWordArgsSchema = z.object({
  word: z.string().trim().min(1, "word is required").max(120),
});

const searchWordsArgsSchema = z.object({
  query: z.string().trim().min(2, "query must be at least 2 characters").max(80),
  limit: z.number().int().min(1).max(20).optional().default(10),
});

const inflectWordArgsSchema = z.object({
  word: z.string().trim().min(2, "word must be at least 2 characters").max(32),
  partOfSpeech: z.enum(["auto", "noun", "verb"]).optional().default("auto"),
});

const checkSpellingArgsSchema = z.object({
  query: z.string().trim().min(2, "query must be at least 2 characters").max(100),
});

const wordOfTheDayArgsSchema = z.object({
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must use YYYY-MM-DD format")
    .optional(),
});

const listConceptPagesArgsSchema = z.object({
  limit: z.number().int().min(1).max(30).optional().default(15),
});

const getConceptPageArgsSchema = z.object({
  slug: z.string().trim().min(2, "slug is required").max(160),
});

const toolsCallParamsSchema = z.object({
  name: z.string().trim().min(1),
  arguments: z.record(z.string(), z.unknown()).optional().default({}),
});

const resourcesReadParamsSchema = z.object({
  uri: z.string().trim().min(1),
});

function getTodayIstanbulIsoDate(): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

async function querySearchWords(query: string, limit: number): Promise<McpSearchWordHit[]> {
  const normalizedQuery = normalizeDictionaryQuery(query);
  if (normalizedQuery.length < 2) {
    return [];
  }

  return readPublicDictionary(
    db,
    JSON.stringify(["mcp-search-words", normalizedQuery, limit]),
    async () => {
      const exactPattern = normalizedQuery;
      const prefixPattern = `${normalizedQuery}%`;
      const containsPattern = `%${normalizedQuery}%`;

      const candidates = await db
        .select({
          id: words.id,
          name: words.name,
          phonetic: words.phonetic,
        })
        .from(words)
        .where(ilike(words.name, containsPattern))
        .orderBy(
          sql<number>`
            CASE
              WHEN ${words.name} ILIKE ${exactPattern} THEN 0
              WHEN ${words.name} ILIKE ${prefixPattern} THEN 1
              ELSE 2
            END
          `,
          sql`LOWER(${words.name})`,
        )
        .limit(Math.max(limit * 3, 25));

      const ranked = sortDictionarySuggestions(candidates, normalizedQuery).slice(0, limit);
      if (ranked.length === 0) {
        return [];
      }

      const wordIds = ranked.map((item) => item.id);
      const meaningRows = (await db.execute(sql`
        SELECT DISTINCT ON (m.word_id)
          m.word_id::int AS "wordId",
          m.meaning,
          p.part_of_speech AS "partOfSpeech"
        FROM meanings m
        LEFT JOIN part_of_speechs p ON p.id = m.part_of_speech_id
        WHERE m.word_id IN (${sql.join(
          wordIds.map((id) => sql`${id}`),
          sql`, `,
        )})
          AND LENGTH(TRIM(m.meaning)) > 0
          AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
        ORDER BY m.word_id, m."order" ASC, m.id ASC;
      `)) as Array<{
        wordId: number;
        meaning: string | null;
        partOfSpeech: string | null;
      }>;

      const meaningByWordId = new Map<
        number,
        { meaning: string | null; partOfSpeech: string | null }
      >();
      for (const row of meaningRows) {
        meaningByWordId.set(Number(row.wordId), {
          meaning: row.meaning ? row.meaning.trim() : null,
          partOfSpeech: row.partOfSpeech ?? null,
        });
      }

      return ranked.map((item) => {
        const meta = meaningByWordId.get(item.id);
        return {
          id: item.id,
          name: item.name,
          phonetic: item.phonetic ?? null,
          firstMeaning: meta?.meaning ?? null,
          partOfSpeech: meta?.partOfSpeech ?? null,
        };
      });
    },
  );
}

async function queryMisspellingsDirect(): Promise<CachedMisspellingEntry[]> {
  return db
    .select({
      id: misspellings.id,
      wrong: misspellings.incorrectSpelling,
      correct: words.name,
    })
    .from(misspellings)
    .innerJoin(words, eq(misspellings.correctWordId, words.id))
    .orderBy(misspellings.id);
}

async function queryGalatiMeshurDirect(): Promise<CachedGalatiMeshurEntry[]> {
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
}

async function queryWordOfTheDay(requestedDate?: string): Promise<McpDailyWordRecord | null> {
  const targetDate = requestedDate ?? getTodayIstanbulIsoDate();

  return readPublicDictionary(
    db,
    JSON.stringify(["mcp-word-of-the-day", targetDate, Boolean(requestedDate)]),
    async () => {
      const [dailyRow] = await db
        .select({
          date: dailyWords.date,
          wordId: words.id,
          name: words.name,
          phonetic: words.phonetic,
        })
        .from(dailyWords)
        .innerJoin(words, eq(dailyWords.wordId, words.id))
        .where(requestedDate ? eq(dailyWords.date, targetDate) : lte(dailyWords.date, targetDate))
        .orderBy(desc(dailyWords.date))
        .limit(1);

      if (!dailyRow) {
        return null;
      }

      const [details] = (await db.execute(sql`
        SELECT
          (
            SELECT m.meaning
            FROM meanings m
            WHERE m.word_id = ${dailyRow.wordId}
              AND LENGTH(TRIM(m.meaning)) > 0
              AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
            ORDER BY m."order" ASC, m.id ASC
            LIMIT 1
          ) AS "firstMeaning",
          (
            SELECT p.part_of_speech
            FROM meanings m
            LEFT JOIN part_of_speechs p ON p.id = m.part_of_speech_id
            WHERE m.word_id = ${dailyRow.wordId}
              AND LENGTH(TRIM(m.meaning)) > 0
              AND LOWER(TRIM(m.meaning)) NOT LIKE ${NAVIGATION_MEANING_LIKE_PATTERN}
            ORDER BY m."order" ASC, m.id ASC
            LIMIT 1
          ) AS "partOfSpeech",
          (
            SELECT l.language_tr
            FROM roots r
            LEFT JOIN languages l ON l.id = r.language_id
            WHERE r.word_id = ${dailyRow.wordId}
            ORDER BY r.id ASC
            LIMIT 1
          ) AS "originLanguageTr",
          (
            SELECT l.language_en
            FROM roots r
            LEFT JOIN languages l ON l.id = r.language_id
            WHERE r.word_id = ${dailyRow.wordId}
            ORDER BY r.id ASC
            LIMIT 1
          ) AS "originLanguageEn",
          (
            SELECT r.root
            FROM roots r
            WHERE r.word_id = ${dailyRow.wordId}
            ORDER BY r.id ASC
            LIMIT 1
          ) AS "rootText";
      `)) as Array<{
        firstMeaning: string | null;
        partOfSpeech: string | null;
        originLanguageTr: string | null;
        originLanguageEn: string | null;
        rootText: string | null;
      }>;

      return {
        date: String(dailyRow.date),
        wordId: Number(dailyRow.wordId),
        name: dailyRow.name,
        phonetic: dailyRow.phonetic ?? null,
        firstMeaning: details?.firstMeaning?.trim() ?? null,
        partOfSpeech: details?.partOfSpeech ?? null,
        originLanguageTr: details?.originLanguageTr ?? null,
        originLanguageEn: details?.originLanguageEn ?? null,
        rootText: details?.rootText ?? null,
      };
    },
  );
}

const defaultDeps: McpServerDeps = {
  lookupWord: (word) => readWord(db, word),
  getUsageGuideContext: async (wordId) => {
    try {
      return await getWordUsageGuideContext(wordId);
    } catch {
      return null;
    }
  },
  searchWords: querySearchWords,
  getMisspellings: async () => {
    try {
      return await getCachedMisspellings();
    } catch {
      return queryMisspellingsDirect();
    }
  },
  getGalatiMeshurList: async () => {
    try {
      return await getCachedGalatiMeshurList();
    } catch {
      return queryGalatiMeshurDirect();
    }
  },
  getWordOfTheDay: queryWordOfTheDay,
  listConceptPages: () => getPublishedConceptPages(),
  getConceptPageBySlug: (slug) => getPublishedConceptPageBySlug(slug),
};

function makeErrorResponse(
  id: JsonRpcId,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcErrorResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

function makeSuccessResponse(id: JsonRpcId, result: unknown): JsonRpcSuccessResponse {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

function makeToolResult(text: string, structuredContent: Record<string, unknown>, isError = false) {
  return {
    content: [{ type: "text" as const, text }],
    structuredContent,
    isError,
  };
}

function resolveInflectionSummary(word: string, partOfSpeech: "auto" | "noun" | "verb") {
  const normalized = word.trim().toLocaleLowerCase("tr");
  if (partOfSpeech === "noun") {
    return buildWordInflectionSummary(normalized, ["isim"]);
  }
  if (partOfSpeech === "verb") {
    return buildWordInflectionSummary(normalized, ["fiil"]);
  }
  const verbFirst = buildWordInflectionSummary(normalized, ["fiil"]);
  if (verbFirst) {
    return verbFirst;
  }
  return buildWordInflectionSummary(normalized, ["isim"]);
}

function formatInflectionItems(summary: NonNullable<ReturnType<typeof buildWordInflectionSummary>>) {
  return summary.items.map((item) => {
    const labels = INFLECTION_LABELS[item.labelKey];
    return {
      key: labels.key,
      labelTr: labels.labelTr,
      labelEn: labels.labelEn,
      form: item.form,
    };
  });
}

async function runLookupWordTool(args: z.infer<typeof lookupWordArgsSchema>, deps: McpServerDeps) {
  const results = await deps.lookupWord(args.word);
  const entry = results[0]?.word_data;

  if (!entry) {
    const searchUrl = getWordCanonicalUrl(args.word, "tr");
    return makeToolResult(
      `No dictionary entry found for "${args.word}". Try search_words to find close headwords.`,
      {
        found: false,
        query: args.word,
        url: searchUrl,
      },
    );
  }

  const usageContext = await deps.getUsageGuideContext(entry.word_id);
  const canonicalUrl = getWordCanonicalUrl(entry.word_name, "tr");
  const englishUrl = getWordCanonicalUrl(entry.word_name, "en");

  const meanings = (entry.meanings ?? []).map((item, idx) => ({
    index: idx + 1,
    meaning: item.meaning,
    partOfSpeech: item.part_of_speech ?? null,
    attributes: (item.attributes ?? []).map((attr) => attr.attribute).filter(Boolean),
    example: item.sentence ?? null,
    author: item.author ?? null,
  }));

  const partsOfSpeech = meanings.map((item) => item.partOfSpeech);
  const inflectionRaw = buildWordInflectionSummary(
    entry.word_name.toLocaleLowerCase("tr"),
    partsOfSpeech,
  );
  const inflections = inflectionRaw
    ? {
        kind: inflectionRaw.kind,
        syllableCount: inflectionRaw.syllableCount,
        forms: formatInflectionItems(inflectionRaw),
      }
    : null;

  const origin =
    entry.root && (entry.root.language_tr || entry.root.language_en || entry.root.root)
      ? {
          languageTr: entry.root.language_tr ?? null,
          languageEn: entry.root.language_en ?? null,
          languageCode: entry.root.language_code ?? null,
          root: entry.root.root ?? null,
        }
      : null;

  const relatedWords = (entry.relatedWords ?? []).slice(0, 12).map((rel) => ({
    name: rel.related_word_name,
    relationType: rel.relation_type,
    url: getWordCanonicalUrl(rel.related_word_name, "tr"),
  }));

  const relatedPhrases = (entry.relatedPhrases ?? []).slice(0, 10).map((phrase) => ({
    phrase: phrase.related_phrase,
    url: getWordCanonicalUrl(phrase.related_phrase, "tr"),
  }));

  const conceptPages = (usageContext?.conceptPages ?? []).map((concept) => ({
    slug: concept.slug,
    titleTr: concept.titleTr,
    titleEn: concept.titleEn,
    url: getConceptCanonicalUrl(concept.slug, "tr"),
  }));

  const lines: string[] = [
    `# ${entry.word_name}${entry.phonetic ? ` (${entry.phonetic})` : ""}`,
    `Canonical URL: ${canonicalUrl}`,
  ];

  if (origin) {
    const originParts = [origin.languageTr ?? origin.languageEn, origin.root]
      .filter(Boolean)
      .join(" · ");
    if (originParts) {
      lines.push(`Origin: ${originParts}`);
    }
  }

  if (meanings.length > 0) {
    lines.push("", "## Meanings");
    for (const item of meanings.slice(0, 10)) {
      const posPrefix = item.partOfSpeech ? `[${item.partOfSpeech}] ` : "";
      lines.push(`${item.index}. ${posPrefix}${item.meaning}`);
      if (item.example) {
        lines.push(`   Example: "${item.example}"${item.author ? ` — ${item.author}` : ""}`);
      }
    }
  }

  if (inflections && inflections.forms.length > 0) {
    lines.push(
      "",
      `## Inflections (${inflections.kind}, ${inflections.syllableCount} syllables)`,
      inflections.forms.map((form) => `${form.labelTr}: ${form.form}`).join(" | "),
    );
  }

  if (usageContext?.misspellings.length) {
    lines.push("", `Common misspellings: ${usageContext.misspellings.join(", ")}`);
  }

  if (usageContext?.galatiMeshur) {
    lines.push(
      "",
      `Galat-ı Meşhur note: ${usageContext.galatiMeshur.explanation} (${getGalatiMeshurCanonicalUrl(usageContext.galatiMeshur.id, "tr")})`,
    );
  }

  if (conceptPages.length > 0) {
    lines.push(
      "",
      "## Concept Pages",
      ...conceptPages.map((concept) => `- ${concept.titleTr}: ${concept.url}`),
    );
  }

  return makeToolResult(lines.join("\n"), {
    found: true,
    wordId: entry.word_id,
    word: entry.word_name,
    phonetic: entry.phonetic ?? null,
    url: canonicalUrl,
    englishUrl,
    origin,
    attributes: (entry.attributes ?? []).map((attr) => attr.attribute).filter(Boolean),
    meanings,
    inflections,
    misspellings: usageContext?.misspellings ?? [],
    galatiMeshur: usageContext?.galatiMeshur
      ? {
          ...usageContext.galatiMeshur,
          url: getGalatiMeshurCanonicalUrl(usageContext.galatiMeshur.id, "tr"),
        }
      : null,
    conceptPages,
    relatedWords,
    relatedPhrases,
  });
}

async function runSearchWordsTool(args: z.infer<typeof searchWordsArgsSchema>, deps: McpServerDeps) {
  const matches = await deps.searchWords(args.query, args.limit);
  const items = matches.map((item) => ({
    wordId: item.id,
    word: item.name,
    phonetic: item.phonetic,
    partOfSpeech: item.partOfSpeech,
    firstMeaning: item.firstMeaning,
    url: getWordCanonicalUrl(item.name, "tr"),
  }));

  if (items.length === 0) {
    return makeToolResult(`No headwords matched "${args.query}".`, {
      query: args.query,
      count: 0,
      results: [],
    });
  }

  const lines = [
    `Found ${items.length} Turkish Dictionary match(es) for "${args.query}":`,
    ...items.map((item, idx) => {
      const pos = item.partOfSpeech ? ` (${item.partOfSpeech})` : "";
      const def = item.firstMeaning ? ` — ${item.firstMeaning}` : "";
      return `${idx + 1}. **${item.word}**${pos}${def} (${item.url})`;
    }),
  ];

  return makeToolResult(lines.join("\n"), {
    query: args.query,
    count: items.length,
    results: items,
  });
}

function runInflectWordTool(args: z.infer<typeof inflectWordArgsSchema>) {
  const normalized = args.word.trim().toLocaleLowerCase("tr");
  const summary = resolveInflectionSummary(normalized, args.partOfSpeech);
  const wordBuilderUrl = getStaticRouteCanonicalUrl("/word-builder", "tr");

  if (!summary) {
    return makeToolResult(
      `Could not generate deterministic inflections for "${args.word}". Provide a single lowercase Turkish noun (e.g. "kitap") or infinitive verb ending in -mak/-mek (e.g. "gelmek").`,
      {
        supported: false,
        word: normalized,
        partOfSpeechRequested: args.partOfSpeech,
        wordBuilderUrl,
      },
    );
  }

  const forms = formatInflectionItems(summary);
  const wordUrl = getWordCanonicalUrl(normalized, "tr");
  const lines = [
    `# Inflections for "${normalized}" (${summary.kind}, ${summary.syllableCount} syllables)`,
    ...forms.map((form) => `- ${form.labelTr} (${form.labelEn}): **${form.form}**`),
    "",
    `Word entry: ${wordUrl}`,
    `Interactive Word Builder: ${wordBuilderUrl}`,
  ];

  return makeToolResult(lines.join("\n"), {
    supported: true,
    word: normalized,
    kind: summary.kind,
    syllableCount: summary.syllableCount,
    forms,
    url: wordUrl,
    wordBuilderUrl,
  });
}

async function runCheckSpellingTool(
  args: z.infer<typeof checkSpellingArgsSchema>,
  deps: McpServerDeps,
) {
  const normalized = normalizeDictionaryQuery(args.query);
  const [misspellingList, galatiList] = await Promise.all([
    deps.getMisspellings(),
    deps.getGalatiMeshurList(),
  ]);

  const matchedMisspellings = misspellingList
    .filter((entry) => {
      const wrongNorm = normalizeDictionaryQuery(entry.wrong);
      const correctNorm = normalizeDictionaryQuery(entry.correct);
      return (
        wrongNorm === normalized ||
        correctNorm === normalized ||
        wrongNorm.includes(normalized) ||
        correctNorm.includes(normalized)
      );
    })
    .slice(0, 10)
    .map((entry) => ({
      wrong: entry.wrong,
      correct: entry.correct,
      matchedAs:
        normalizeDictionaryQuery(entry.wrong) === normalized
          ? "incorrect_spelling"
          : normalizeDictionaryQuery(entry.correct) === normalized
            ? "correct_spelling"
            : "partial_match",
      wordUrl: getWordCanonicalUrl(entry.correct, "tr"),
    }));

  const matchedGalati = galatiList
    .filter((entry) => {
      const wordNorm = normalizeDictionaryQuery(entry.word);
      return wordNorm === normalized || wordNorm.includes(normalized);
    })
    .slice(0, 5)
    .map((entry) => ({
      id: entry.id,
      word: entry.word,
      explanation: entry.explanation,
      correctUsage: entry.correctUsage,
      url: getGalatiMeshurCanonicalUrl(entry.id, "tr"),
      wordUrl: getWordCanonicalUrl(entry.word, "tr"),
    }));

  const misspellingsGuideUrl = getStaticRouteCanonicalUrl("/sik-yapilan-yanlislar", "tr");
  const galatiGuideUrl = getStaticRouteCanonicalUrl("/galati-meshur", "tr");

  if (matchedMisspellings.length === 0 && matchedGalati.length === 0) {
    return makeToolResult(
      `"${args.query}" was not found in the curated common misspellings or galat-ı meşhur guides. Use lookup_word to verify its dictionary entry.`,
      {
        query: args.query,
        hasFindings: false,
        misspellings: [],
        galatiMeshur: [],
        misspellingsGuideUrl,
        galatiGuideUrl,
      },
    );
  }

  const lines: string[] = [`# Spelling & Usage Check: "${args.query}"`];

  if (matchedMisspellings.length > 0) {
    lines.push("", "## Common Misspellings (Sık Yapılan Yanlışlar)");
    for (const item of matchedMisspellings) {
      lines.push(`- ❌ ${item.wrong} → ✅ **${item.correct}** (${item.wordUrl})`);
    }
    lines.push(`Guide: ${misspellingsGuideUrl}`);
  }

  if (matchedGalati.length > 0) {
    lines.push("", "## Galat-ı Meşhur Notes");
    for (const item of matchedGalati) {
      lines.push(`- **${item.word}**: ${item.explanation}`);
      if (item.correctUsage) {
        lines.push(`  Correct usage: ${item.correctUsage}`);
      }
      lines.push(`  Detail: ${item.url}`);
    }
  }

  return makeToolResult(lines.join("\n"), {
    query: args.query,
    hasFindings: true,
    misspellings: matchedMisspellings,
    galatiMeshur: matchedGalati,
    misspellingsGuideUrl,
    galatiGuideUrl,
  });
}

async function runWordOfTheDayTool(
  args: z.infer<typeof wordOfTheDayArgsSchema>,
  deps: McpServerDeps,
) {
  const daily = await deps.getWordOfTheDay(args.date);
  if (!daily) {
    return makeToolResult(
      args.date
        ? `No Word of the Day is scheduled for ${args.date}.`
        : "No Word of the Day is currently available.",
      {
        found: false,
        requestedDate: args.date ?? null,
      },
    );
  }

  const url = getWordCanonicalUrl(daily.name, "tr");
  const originLabel = [daily.originLanguageTr ?? daily.originLanguageEn, daily.rootText]
    .filter(Boolean)
    .join(" · ");

  const lines = [
    `# Günün Kelimesi (${daily.date}): ${daily.name}${daily.phonetic ? ` (${daily.phonetic})` : ""}`,
    daily.partOfSpeech ? `Part of speech: ${daily.partOfSpeech}` : null,
    daily.firstMeaning ? `Meaning: ${daily.firstMeaning}` : null,
    originLabel ? `Origin: ${originLabel}` : null,
    `Canonical URL: ${url}`,
  ].filter(Boolean);

  return makeToolResult(lines.join("\n"), {
    found: true,
    ...daily,
    url,
  });
}

async function runListConceptPagesTool(
  args: z.infer<typeof listConceptPagesArgsSchema>,
  deps: McpServerDeps,
) {
  const pages = (await deps.listConceptPages()).slice(0, args.limit);
  const indexUrl = getStaticRouteCanonicalUrl("/concepts", "tr");

  const items = pages.map((page) => ({
    slug: page.slug,
    titleTr: page.titleTr,
    titleEn: page.titleEn,
    summaryTr: page.summaryTr,
    summaryEn: page.summaryEn,
    wordCount: page.wordCount,
    sampleWords: page.sampleWords,
    url: getConceptCanonicalUrl(page.slug, "tr"),
    publishedAt: page.publishedAt,
  }));

  if (items.length === 0) {
    return makeToolResult(
      `No concept pages are published yet. Hub URL: ${indexUrl}`,
      {
        count: 0,
        indexUrl,
        concepts: [],
      },
    );
  }

  const lines = [
    `# Published Turkish Concept Pages (${items.length})`,
    `Hub: ${indexUrl}`,
    "",
    ...items.map(
      (item, idx) =>
        `${idx + 1}. **${item.titleTr}** (${item.wordCount} words) — ${item.summaryTr}\n   Slug: \`${item.slug}\` | URL: ${item.url}`,
    ),
  ];

  return makeToolResult(lines.join("\n"), {
    count: items.length,
    indexUrl,
    concepts: items,
  });
}

async function runGetConceptPageTool(
  args: z.infer<typeof getConceptPageArgsSchema>,
  deps: McpServerDeps,
) {
  const page = await deps.getConceptPageBySlug(args.slug);
  if (!page) {
    return makeToolResult(
      `No published concept page found for slug "${args.slug}". Use list_concept_pages to see available slugs.`,
      {
        found: false,
        slug: args.slug,
      },
    );
  }

  const url = getConceptCanonicalUrl(page.slug, "tr");
  const sections = page.sections.map((section) => ({
    titleTr: section.titleTr,
    words: section.words.map((word) => ({
      wordId: word.wordId,
      name: word.name,
      phonetic: word.phonetic,
      partOfSpeech: word.partOfSpeech,
      firstMeaning: word.firstMeaning,
      originLanguageTr: word.originLanguageTr,
      rootText: word.rootText,
      noteTr: word.noteTr,
      url: getWordCanonicalUrl(word.name, "tr"),
    })),
  }));

  const lines: string[] = [
    `# ${page.titleTr}`,
    `Canonical URL: ${url}`,
    "",
    page.summaryTr,
    "",
    page.introTr,
  ];

  for (const section of sections) {
    lines.push("", `## ${section.titleTr}`);
    for (const word of section.words) {
      const origin = word.originLanguageTr ? ` [${word.originLanguageTr}]` : "";
      lines.push(`- **${word.name}**${origin}: ${word.firstMeaning} (${word.url})`);
      if (word.noteTr) {
        lines.push(`  Note: ${word.noteTr}`);
      }
    }
  }

  if (page.faqJson.length > 0) {
    lines.push("", "## FAQ");
    for (const faq of page.faqJson) {
      lines.push(`- **${faq.question}** ${faq.answer}`);
    }
  }

  return makeToolResult(lines.join("\n"), {
    found: true,
    slug: page.slug,
    titleTr: page.titleTr,
    titleEn: page.titleEn,
    summaryTr: page.summaryTr,
    summaryEn: page.summaryEn,
    introTr: page.introTr,
    introEn: page.introEn,
    wordCount: page.wordCount,
    url,
    publishedAt: page.publishedAt,
    sections,
    faq: page.faqJson,
    relatedConcepts: page.relatedConcepts.map((rel) => ({
      ...rel,
      url: getConceptCanonicalUrl(rel.slug, "tr"),
    })),
  });
}

async function executeToolCall(
  name: string,
  rawArgs: Record<string, unknown>,
  deps: McpServerDeps,
): Promise<{ ok: true; result: unknown } | { ok: false; code: number; message: string; data?: unknown }> {
  try {
    switch (name) {
      case "lookup_word": {
        const parsed = lookupWordArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for lookup_word",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runLookupWordTool(parsed.data, deps) };
      }
      case "search_words": {
        const parsed = searchWordsArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for search_words",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runSearchWordsTool(parsed.data, deps) };
      }
      case "inflect_word": {
        const parsed = inflectWordArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for inflect_word",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: runInflectWordTool(parsed.data) };
      }
      case "check_spelling": {
        const parsed = checkSpellingArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for check_spelling",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runCheckSpellingTool(parsed.data, deps) };
      }
      case "get_word_of_the_day": {
        const parsed = wordOfTheDayArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for get_word_of_the_day",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runWordOfTheDayTool(parsed.data, deps) };
      }
      case "list_concept_pages": {
        const parsed = listConceptPagesArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for list_concept_pages",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runListConceptPagesTool(parsed.data, deps) };
      }
      case "get_concept_page": {
        const parsed = getConceptPageArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            ok: false,
            code: -32602,
            message: "Invalid parameters for get_concept_page",
            data: parsed.error.flatten(),
          };
        }
        return { ok: true, result: await runGetConceptPageTool(parsed.data, deps) };
      }
      default:
        return { ok: false, code: -32602, message: `Unknown tool: ${name}` };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool execution failed";
    return {
      ok: true,
      result: makeToolResult(
        `Temporary dictionary data error while running ${name}: ${message}`,
        { error: message, tool: name },
        true,
      ),
    };
  }
}

async function readResourceByUri(
  uri: string,
  deps: McpServerDeps,
): Promise<{ ok: true; contents: Array<{ uri: string; mimeType: string; text: string }> } | { ok: false; code: number; message: string }> {
  switch (uri) {
    case "turkce-sozluk://word-of-the-day": {
      const daily = await deps.getWordOfTheDay();
      const payload = daily
        ? { ...daily, url: getWordCanonicalUrl(daily.name, "tr") }
        : { found: false };
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    case "turkce-sozluk://concepts": {
      const pages = await deps.listConceptPages();
      const payload = {
        indexUrl: getStaticRouteCanonicalUrl("/concepts", "tr"),
        count: pages.length,
        concepts: pages.map((page) => ({
          slug: page.slug,
          titleTr: page.titleTr,
          titleEn: page.titleEn,
          summaryTr: page.summaryTr,
          wordCount: page.wordCount,
          sampleWords: page.sampleWords,
          url: getConceptCanonicalUrl(page.slug, "tr"),
        })),
      };
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    case "turkce-sozluk://misspellings": {
      const list = await deps.getMisspellings();
      const payload = {
        guideUrl: getStaticRouteCanonicalUrl("/sik-yapilan-yanlislar", "tr"),
        count: list.length,
        entries: list.slice(0, 200).map((entry) => ({
          wrong: entry.wrong,
          correct: entry.correct,
          wordUrl: getWordCanonicalUrl(entry.correct, "tr"),
        })),
      };
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    case "turkce-sozluk://galati-meshur": {
      const list = await deps.getGalatiMeshurList();
      const payload = {
        guideUrl: getStaticRouteCanonicalUrl("/galati-meshur", "tr"),
        count: list.length,
        entries: list.slice(0, 200).map((entry) => ({
          id: entry.id,
          word: entry.word,
          explanation: entry.explanation,
          correctUsage: entry.correctUsage,
          url: getGalatiMeshurCanonicalUrl(entry.id, "tr"),
        })),
      };
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
    default:
      return {
        ok: false,
        code: -32002,
        message: `Resource not found: ${uri}`,
      };
  }
}

function negotiateProtocolVersion(requested: unknown): string {
  if (
    typeof requested === "string" &&
    (SUPPORTED_MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
  ) {
    return requested;
  }
  return DEFAULT_MCP_PROTOCOL_VERSION;
}

function isValidJsonRpcId(value: unknown): value is JsonRpcId {
  return value === null || typeof value === "string" || typeof value === "number";
}

async function handleSingleMessage(
  rawMessage: unknown,
  deps: McpServerDeps,
): Promise<{ response: JsonRpcResponse | null; protocolVersion?: string; invalidRequest?: boolean }> {
  if (!rawMessage || typeof rawMessage !== "object" || Array.isArray(rawMessage)) {
    return {
      response: makeErrorResponse(null, -32600, "Invalid Request: expected JSON-RPC object"),
      invalidRequest: true,
    };
  }

  const record = rawMessage as Record<string, unknown>;
  const hasId = Object.prototype.hasOwnProperty.call(record, "id");
  const id: JsonRpcId = hasId && isValidJsonRpcId(record.id) ? record.id : null;

  if (record.jsonrpc !== "2.0" || typeof record.method !== "string" || record.method.length === 0) {
    return {
      response: makeErrorResponse(id, -32600, "Invalid Request: missing jsonrpc '2.0' or method"),
      invalidRequest: true,
    };
  }

  if (hasId && !isValidJsonRpcId(record.id)) {
    return {
      response: makeErrorResponse(null, -32600, "Invalid Request: id must be string, number, or null"),
      invalidRequest: true,
    };
  }

  const method = record.method;
  const params = record.params;

  // Notifications have no "id" member and must not produce a response payload.
  if (!hasId) {
    return { response: null };
  }

  switch (method) {
    case "initialize": {
      const requestedVersion =
        params && typeof params === "object" && !Array.isArray(params)
          ? (params as Record<string, unknown>).protocolVersion
          : undefined;
      const protocolVersion = negotiateProtocolVersion(requestedVersion);
      return {
        protocolVersion,
        response: makeSuccessResponse(id, {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: MCP_SERVER_INFO,
          instructions: MCP_SERVER_INSTRUCTIONS,
        }),
      };
    }

    case "ping":
      return { response: makeSuccessResponse(id, {}) };

    case "tools/list":
      return {
        response: makeSuccessResponse(id, {
          tools: MCP_TOOLS,
        }),
      };

    case "tools/call": {
      const parsed = toolsCallParamsSchema.safeParse(params);
      if (!parsed.success) {
        return {
          response: makeErrorResponse(
            id,
            -32602,
            "Invalid params for tools/call",
            parsed.error.flatten(),
          ),
        };
      }
      const outcome = await executeToolCall(parsed.data.name, parsed.data.arguments, deps);
      if (!outcome.ok) {
        return {
          response: makeErrorResponse(id, outcome.code, outcome.message, outcome.data),
        };
      }
      return { response: makeSuccessResponse(id, outcome.result) };
    }

    case "resources/list":
      return {
        response: makeSuccessResponse(id, {
          resources: MCP_RESOURCES,
        }),
      };

    case "resources/read": {
      const parsed = resourcesReadParamsSchema.safeParse(params);
      if (!parsed.success) {
        return {
          response: makeErrorResponse(
            id,
            -32602,
            "Invalid params for resources/read",
            parsed.error.flatten(),
          ),
        };
      }
      try {
        const outcome = await readResourceByUri(parsed.data.uri, deps);
        if (!outcome.ok) {
          return { response: makeErrorResponse(id, outcome.code, outcome.message) };
        }
        return { response: makeSuccessResponse(id, { contents: outcome.contents }) };
      } catch (error) {
        return {
          response: makeErrorResponse(
            id,
            -32603,
            error instanceof Error ? error.message : "Failed to read resource",
          ),
        };
      }
    }

    case "prompts/list":
      return {
        response: makeSuccessResponse(id, {
          prompts: [],
        }),
      };

    default:
      return {
        response: makeErrorResponse(id, -32601, `Method not found: ${method}`),
      };
  }
}

export async function handleMcpJsonRpc(
  payload: unknown,
  overrides?: Partial<McpServerDeps>,
): Promise<McpHttpOutcome> {
  const deps: McpServerDeps = { ...defaultDeps, ...overrides };

  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return {
        status: 400,
        protocolVersion: DEFAULT_MCP_PROTOCOL_VERSION,
        body: makeErrorResponse(null, -32600, "Invalid Request: empty JSON-RPC batch"),
      };
    }

    if (payload.length > 20) {
      return {
        status: 400,
        protocolVersion: DEFAULT_MCP_PROTOCOL_VERSION,
        body: makeErrorResponse(null, -32600, "Invalid Request: batch size exceeds limit of 20"),
      };
    }

    let protocolVersion: string = DEFAULT_MCP_PROTOCOL_VERSION;
    const responses: JsonRpcResponse[] = [];
    for (const item of payload) {
      const outcome = await handleSingleMessage(item, deps);
      if (outcome.protocolVersion) {
        protocolVersion = outcome.protocolVersion;
      }
      if (outcome.response) {
        responses.push(outcome.response);
      }
    }

    if (responses.length === 0) {
      return {
        status: 202,
        protocolVersion,
        body: null,
      };
    }

    return {
      status: 200,
      protocolVersion,
      body: responses,
    };
  }

  const outcome = await handleSingleMessage(payload, deps);
  const protocolVersion = outcome.protocolVersion ?? DEFAULT_MCP_PROTOCOL_VERSION;

  if (!outcome.response) {
    return {
      status: 202,
      protocolVersion,
      body: null,
    };
  }

  return {
    status: outcome.invalidRequest ? 400 : 200,
    protocolVersion,
    body: outcome.response,
  };
}

export function createMcpEndpointSummary() {
  const baseUrl = getBaseUrl();
  return {
    serverInfo: MCP_SERVER_INFO,
    transport: {
      type: "streamable-http",
      endpoint: `${baseUrl}/mcp`,
      method: "POST",
      contentType: "application/json",
    },
    protocolVersions: SUPPORTED_MCP_PROTOCOL_VERSIONS,
    readOnly: true,
    capabilities: {
      tools: true,
      resources: true,
      prompts: false,
    },
    tools: MCP_TOOLS.map((tool) => tool.name),
    resources: MCP_RESOURCES.map((resource) => resource.uri),
    serverCardUrl: `${baseUrl}/.well-known/mcp/server-card.json`,
    websiteUrl: baseUrl,
  };
}
