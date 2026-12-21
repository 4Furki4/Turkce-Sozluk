import type { db as applicationDb } from "@/db";
import {
  conceptPages,
  conceptPageWords,
  type ConceptPageFaqItem,
  type SelectConceptPage,
} from "@/db/schema/concept_pages";
import { words } from "@/db/schema/words";
import { env } from "@/src/env.mjs";
import {
  buildDeterministicConceptDraft,
  DEFAULT_CONCEPT_WORD_COUNT,
  MAX_CONCEPT_WORDS,
  sanitizeAgentWordSelections,
  slugifyTurkishConcept,
  type ConceptCandidateWord,
  type ConceptSourceStrategy,
  type GeneratedConceptDraftPayload,
} from "@/src/lib/concept-pages";
import {
  discoverConceptOpportunities,
  mineConceptCandidates,
} from "@/src/server/concept-miner";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";

type DbClient = typeof applicationDb;

export type ConceptAgentProvider = "gemini" | "openai" | "deterministic";

export type ConceptAgentRuntimeStatus = {
  activeProvider: ConceptAgentProvider;
  model: string;
  hasExternalSecret: boolean;
};

export function getConceptAgentRuntimeStatus(): ConceptAgentRuntimeStatus {
  const configured = env.CONCEPT_AGENT_PROVIDER ?? "auto";
  const hasExternalSecret = Boolean(env.CONCEPT_AGENT_SECRET || env.CRON_SECRET);

  if (configured === "deterministic") {
    return {
      activeProvider: "deterministic",
      model: "grounded-db-miner",
      hasExternalSecret,
    };
  }

  if ((configured === "gemini" || configured === "auto") && env.GEMINI_API_KEY) {
    return {
      activeProvider: "gemini",
      model: env.GEMINI_MODEL ?? "gemini-2.5-flash",
      hasExternalSecret,
    };
  }

  if ((configured === "openai" || configured === "auto") && env.OPENAI_API_KEY) {
    return {
      activeProvider: "openai",
      model: env.OPENAI_MODEL ?? "gpt-4.1-mini",
      hasExternalSecret,
    };
  }

  return {
    activeProvider: "deterministic",
    model: "grounded-db-miner",
    hasExternalSecret,
  };
}

const llmKeywordExpansionSchema = z.object({
  keywords: z.array(z.string().trim().min(2).max(40)).min(1).max(12),
});

const llmDraftResponseSchema = z.object({
  slug: z.string().trim().min(2).max(160).optional(),
  titleTr: z.string().trim().min(3).max(180),
  titleEn: z.string().trim().max(180).optional().nullable(),
  summaryTr: z.string().trim().min(20).max(400),
  summaryEn: z.string().trim().max(400).optional().nullable(),
  introTr: z.string().trim().min(40).max(4000),
  introEn: z.string().trim().max(4000).optional().nullable(),
  shareCopyTr: z.string().trim().max(1000).optional().nullable(),
  faqJson: z
    .array(
      z.object({
        question: z.string().trim().min(5).max(240),
        answer: z.string().trim().min(10).max(1200),
      }),
    )
    .max(5)
    .default([]),
  words: z
    .array(
      z.object({
        wordId: z.number().int().positive(),
        sectionTitleTr: z.string().trim().min(1).max(120),
        noteTr: z.string().trim().max(320).optional().nullable(),
      }),
    )
    .min(1)
    .max(MAX_CONCEPT_WORDS),
});

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function callJsonLlm(prompt: string): Promise<{ text: string; label: string } | null> {
  const status = getConceptAgentRuntimeStatus();

  if (status.activeProvider === "gemini" && env.GEMINI_API_KEY) {
    const model = env.GEMINI_MODEL ?? "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API failed with status ${response.status}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    return { text, label: `gemini:${model}` };
  }

  if (status.activeProvider === "openai" && env.OPENAI_API_KEY) {
    const model = env.OPENAI_MODEL ?? "gpt-4.1-mini";
    const baseUrl = (env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model,
        temperature: 0.35,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a Turkish lexicographer and editorial curator for turkce-sozluk.com. Return strict JSON only.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI-compatible API failed with status ${response.status}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content;
    if (!text) return null;
    return { text, label: `openai:${model}` };
  }

  return null;
}

async function expandKeywordsWithLlm(topic: string): Promise<string[]> {
  try {
    const prompt = [
      `Verilen konu başlığı için Türkçe sözlük anlamlarında aranacak 8 ila 10 kısa Türkçe anahtar kelime üret.`,
      `Konu: "${topic}"`,
      `Sadece şu JSON formatında yanıt ver: {"keywords": ["kelime1", "kelime2"]}`,
      `Tek kelimelik, yalın Türkçe kök veya kavramlar kullan.`,
    ].join("\n");

    const result = await callJsonLlm(prompt);
    if (!result) return [];

    const parsed = llmKeywordExpansionSchema.safeParse(extractJsonObject(result.text));
    return parsed.success ? parsed.data.keywords : [];
  } catch (error) {
    console.warn("[ConceptAgent] Keyword expansion failed; continuing with local expansion:", error);
    return [];
  }
}

async function curateDraftWithLlm(params: {
  topicLabel: string;
  sourceQuery: string;
  sourceStrategy: ConceptSourceStrategy;
  topicKey: string | null;
  candidates: ConceptCandidateWord[];
  targetWordCount: number;
}): Promise<GeneratedConceptDraftPayload | null> {
  const compactCandidates = params.candidates.slice(0, 65).map((item) => ({
    wordId: item.wordId,
    name: item.name,
    pos: item.partOfSpeech,
    origin: item.originLanguageTr,
    meaning: item.firstMeaning.slice(0, 180),
  }));

  const prompt = [
    `Türkçe Sözlük (turkce-sozluk.com) için SEO ve okuyucu değeri yüksek, özgün bir Kavram / Konu Sözlüğü taslağı oluştur.`,
    `Konu: "${params.topicLabel}" (kaynak sorgu: "${params.sourceQuery}")`,
    `Hedef kelime sayısı: ${Math.min(params.targetWordCount, compactCandidates.length)} (yalnızca gerçekten konuyla ilgili olanları seç; uydurma wordId ASLA ekleme).`,
    `Kurallar:`,
    `- Sadece aşağıda verilen JSON listesindeki wordId değerlerini kullan.`,
    `- Seçilen kelimeleri 3 ila 5 anlamlı Türkçe alt başlığa (sectionTitleTr) ayır.`,
    `- titleTr: tıklanabilir, doğal ve bilgilendirici bir Türkçe başlık (maks. 90 karakter).`,
    `- summaryTr: 120-220 karakterlik net meta açıklama.`,
    `- introTr: 2 kısa paragraf halinde konunun Türkçedeki yerini, öne çıkan köken/anlam özelliklerini anlatan editoryal giriş (abartısız, ansiklopedik ve samimi).`,
    `- faqJson: 2 veya 3 gerçek okuyucu sorusu ve kısa, doğru cevabı.`,
    `- shareCopyTr: X/Telegram/LinkedIn'de paylaşılabilecek, link yer tutucusuz, merak uyandıran 1-2 cümlelik Türkçe paylaşım metni.`,
    `- noteTr: yalnızca ek değer katan kelimeler için 1 kısa cümlelik bağlam notu (diğerlerinde null bırak).`,
    ``,
    `Beklenen JSON şeması:`,
    `{"slug":"ascii-slug","titleTr":"...","titleEn":"...","summaryTr":"...","summaryEn":"...","introTr":"...","introEn":"...","shareCopyTr":"...","faqJson":[{"question":"...","answer":"..."}],"words":[{"wordId":123,"sectionTitleTr":"...","noteTr":"..."}]}`,
    ``,
    `Doğrulanmış sözlük adayları:`,
    JSON.stringify(compactCandidates),
  ].join("\n");

  const result = await callJsonLlm(prompt);
  if (!result) return null;

  const parsed = llmDraftResponseSchema.safeParse(extractJsonObject(result.text));
  if (!parsed.success) {
    console.warn("[ConceptAgent] Invalid LLM JSON payload; falling back to deterministic miner.");
    return null;
  }

  const allowedIds = new Set(params.candidates.map((item) => item.wordId));
  const verifiedWords = sanitizeAgentWordSelections(
    parsed.data.words,
    allowedIds,
    params.targetWordCount,
  );

  if (verifiedWords.length < 3) {
    return null;
  }

  const slug = slugifyTurkishConcept(parsed.data.slug || parsed.data.titleTr);
  const shareCopyTr =
    parsed.data.shareCopyTr?.trim() ||
    `${parsed.data.titleTr} — ${verifiedWords.length} doğrulanmış Türkçe kelimeyle yayında: https://turkce-sozluk.com/tr/konular/${slug}`;

  return {
    slug,
    topicKey: params.topicKey,
    titleTr: parsed.data.titleTr,
    titleEn: parsed.data.titleEn ?? null,
    summaryTr: parsed.data.summaryTr,
    summaryEn: parsed.data.summaryEn ?? null,
    introTr: parsed.data.introTr,
    introEn: parsed.data.introEn ?? null,
    faqJson: parsed.data.faqJson,
    shareCopyTr,
    sourceStrategy: params.sourceStrategy,
    sourceQuery: params.sourceQuery,
    generatedBy: result.label,
    words: verifiedWords,
  };
}

export async function ensureUniqueConceptSlug(
  db: DbClient,
  desiredSlug: string,
  excludeId?: number,
): Promise<string> {
  const baseSlug = slugifyTurkishConcept(desiredSlug);
  let candidate = baseSlug;

  for (let suffix = 2; suffix <= 50; suffix += 1) {
    const existing = await db
      .select({ id: conceptPages.id })
      .from(conceptPages)
      .where(eq(conceptPages.slug, candidate))
      .limit(1);

    if (existing.length === 0 || (excludeId !== undefined && existing[0]?.id === excludeId)) {
      return candidate;
    }

    candidate = `${baseSlug.slice(0, 140)}-${suffix}`;
  }

  return `${baseSlug.slice(0, 120)}-${Date.now()}`;
}

export async function persistConceptDraft(
  db: DbClient,
  payload: {
    slug?: string;
    topicKey?: string | null;
    titleTr: string;
    titleEn?: string | null;
    summaryTr: string;
    summaryEn?: string | null;
    introTr: string;
    introEn?: string | null;
    faqJson?: ConceptPageFaqItem[];
    shareCopyTr?: string | null;
    sourceStrategy: ConceptSourceStrategy;
    sourceQuery?: string | null;
    generatedBy?: string | null;
    authorId?: string | null;
    words: Array<{
      wordId: number;
      sectionTitleTr?: string | null;
      noteTr?: string | null;
      sortOrder?: number;
    }>;
  },
): Promise<{ page: SelectConceptPage; wordCount: number; droppedWordIds: number[] }> {
  const requestedIds = [...new Set(payload.words.map((item) => item.wordId))];
  const existingWordRows = requestedIds.length
    ? await db
        .select({ id: words.id })
        .from(words)
        .where(inArray(words.id, requestedIds))
    : [];

  const validIdSet = new Set(existingWordRows.map((row) => row.id));
  const droppedWordIds = requestedIds.filter((id) => !validIdSet.has(id));
  const verifiedWords = sanitizeAgentWordSelections(payload.words, validIdSet, MAX_CONCEPT_WORDS);

  if (verifiedWords.length === 0) {
    throw new Error("No valid dictionary words were provided for this concept page.");
  }

  const uniqueSlug = await ensureUniqueConceptSlug(
    db,
    payload.slug?.trim() || payload.titleTr,
  );

  const created = await db.transaction(async (tx) => {
    const [page] = await tx
      .insert(conceptPages)
      .values({
        slug: uniqueSlug,
        status: "draft", // Always draft until an admin explicitly approves and publishes.
        topicKey: payload.topicKey?.trim() || null,
        titleTr: payload.titleTr.trim(),
        titleEn: payload.titleEn?.trim() || null,
        summaryTr: payload.summaryTr.trim(),
        summaryEn: payload.summaryEn?.trim() || null,
        introTr: payload.introTr.trim(),
        introEn: payload.introEn?.trim() || null,
        faqJson: payload.faqJson ?? [],
        shareCopyTr: payload.shareCopyTr?.trim() || null,
        sourceStrategy: payload.sourceStrategy,
        sourceQuery: payload.sourceQuery?.trim() || null,
        generatedBy: payload.generatedBy?.trim() || "manual",
        authorId: payload.authorId ?? null,
      })
      .returning();

    if (!page) {
      throw new Error("Failed to insert concept page draft.");
    }

    await tx.insert(conceptPageWords).values(
      verifiedWords.map((word, index) => ({
        conceptPageId: page.id,
        wordId: word.wordId,
        sectionTitleTr: word.sectionTitleTr,
        noteTr: word.noteTr,
        sortOrder: word.sortOrder ?? index,
      })),
    );

    return page;
  });

  return {
    page: created,
    wordCount: verifiedWords.length,
    droppedWordIds,
  };
}

export async function generateConceptDraft(
  db: DbClient,
  options: {
    topic?: string;
    strategy?: "auto" | "meaning_attribute" | "word_attribute" | "origin_language" | "keyword_cluster";
    topicKey?: string;
    targetWordCount?: number;
    authorId?: string | null;
  },
): Promise<{
  page: SelectConceptPage;
  wordCount: number;
  providerUsed: string;
  candidateCount: number;
}> {
  const targetWordCount = options.targetWordCount ?? DEFAULT_CONCEPT_WORD_COUNT;
  let strategy = options.strategy ?? "auto";
  let topicLabel = options.topic?.trim() ?? "";
  let sourceQuery = topicLabel;
  let topicKey = options.topicKey?.trim() || null;

  if (!topicLabel || strategy === "auto") {
    if (!topicLabel) {
      const opportunities = await discoverConceptOpportunities(db, 10);
      const best = opportunities[0];
      if (!best) {
        throw new Error("No unbuilt concept opportunities found in the dictionary.");
      }
      strategy = best.strategy;
      topicLabel = best.label;
      sourceQuery = best.query;
      topicKey = best.topicKey;
    } else {
      strategy = "keyword_cluster";
      topicKey = topicKey ?? `custom:${slugifyTurkishConcept(topicLabel)}`;
    }
  }

  const extraKeywords =
    strategy === "keyword_cluster" ? await expandKeywordsWithLlm(sourceQuery) : [];

  const candidates = await mineConceptCandidates(db, {
    query: sourceQuery,
    strategy,
    extraKeywords,
    maxCandidates: Math.max(targetWordCount * 2, 55),
  });

  if (candidates.length === 0) {
    throw new Error(`No matching dictionary words found for "${topicLabel}".`);
  }

  let draft: GeneratedConceptDraftPayload | null = null;
  try {
    draft = await curateDraftWithLlm({
      topicLabel,
      sourceQuery,
      sourceStrategy: strategy,
      topicKey,
      candidates,
      targetWordCount,
    });
  } catch (error) {
    console.warn("[ConceptAgent] LLM curation failed; falling back to deterministic draft:", error);
  }

  if (!draft) {
    draft = buildDeterministicConceptDraft({
      topicLabel,
      sourceQuery,
      sourceStrategy: strategy,
      topicKey,
      candidates,
      targetWordCount,
    });
  }

  const persisted = await persistConceptDraft(db, {
    ...draft,
    authorId: options.authorId ?? null,
  });

  return {
    page: persisted.page,
    wordCount: persisted.wordCount,
    providerUsed: draft.generatedBy,
    candidateCount: candidates.length,
  };
}
