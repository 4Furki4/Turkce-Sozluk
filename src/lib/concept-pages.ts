import { z } from "zod";
import type { ConceptPageFaqItem } from "@/db/schema/concept_pages";

export const MIN_CONCEPT_WORDS_FOR_PUBLISH = 5;
export const DEFAULT_CONCEPT_WORD_COUNT = 28;
export const MAX_CONCEPT_WORDS = 80;

export const CONCEPT_SOURCE_STRATEGIES = [
  "auto",
  "meaning_attribute",
  "word_attribute",
  "origin_language",
  "keyword_cluster",
  "external_agent",
  "manual",
] as const;

export type ConceptSourceStrategy = (typeof CONCEPT_SOURCE_STRATEGIES)[number];

export type ConceptCandidateWord = {
  wordId: number;
  name: string;
  phonetic: string | null;
  firstMeaning: string;
  partOfSpeech: string | null;
  originLanguageTr: string | null;
  originLanguageEn: string | null;
  rootText: string | null;
  attributes: string[];
  exampleCount: number;
  meaningCount: number;
  viewCount: number;
};

export type ConceptOpportunity = {
  topicKey: string;
  strategy: Exclude<ConceptSourceStrategy, "auto" | "external_agent" | "manual">;
  label: string;
  query: string;
  suggestedSlug: string;
  suggestedTitleTr: string;
  candidateCount: number;
  totalViews: number;
  rationaleTr: string;
  rationaleEn: string;
};

export const conceptFaqItemSchema = z.object({
  question: z.string().trim().min(5).max(240),
  answer: z.string().trim().min(10).max(1200),
});

export const conceptWordInputSchema = z.object({
  wordId: z.number().int().positive(),
  sectionTitleTr: z.string().trim().min(1).max(120).default("Temel Kelimeler"),
  noteTr: z.string().trim().max(320).optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

export const conceptSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens");

export const conceptPageCreateSchema = z.object({
  slug: conceptSlugSchema.optional(),
  topicKey: z.string().trim().max(160).optional().nullable(),
  titleTr: z.string().trim().min(3).max(180),
  titleEn: z.string().trim().max(180).optional().nullable(),
  summaryTr: z.string().trim().min(20).max(400),
  summaryEn: z.string().trim().max(400).optional().nullable(),
  introTr: z.string().trim().min(40).max(4000),
  introEn: z.string().trim().max(4000).optional().nullable(),
  faqJson: z.array(conceptFaqItemSchema).max(6).default([]),
  shareCopyTr: z.string().trim().max(1000).optional().nullable(),
  sourceStrategy: z.enum(CONCEPT_SOURCE_STRATEGIES).default("manual"),
  sourceQuery: z.string().trim().max(300).optional().nullable(),
  generatedBy: z.string().trim().max(120).optional().nullable(),
  words: z.array(conceptWordInputSchema).min(1).max(MAX_CONCEPT_WORDS),
});

export const conceptPageUpdateSchema = z.object({
  id: z.number().int().positive(),
  slug: conceptSlugSchema.optional(),
  titleTr: z.string().trim().min(3).max(180).optional(),
  titleEn: z.string().trim().max(180).optional().nullable(),
  summaryTr: z.string().trim().min(20).max(400).optional(),
  summaryEn: z.string().trim().max(400).optional().nullable(),
  introTr: z.string().trim().min(40).max(4000).optional(),
  introEn: z.string().trim().max(4000).optional().nullable(),
  faqJson: z.array(conceptFaqItemSchema).max(6).optional(),
  shareCopyTr: z.string().trim().max(1000).optional().nullable(),
  words: z.array(conceptWordInputSchema).min(1).max(MAX_CONCEPT_WORDS).optional(),
});

export const conceptGenerateInputSchema = z.object({
  topic: z.string().trim().max(160).optional(),
  strategy: z
    .enum(["auto", "meaning_attribute", "word_attribute", "origin_language", "keyword_cluster"])
    .default("auto"),
  topicKey: z.string().trim().max(160).optional(),
  targetWordCount: z.number().int().min(8).max(50).default(DEFAULT_CONCEPT_WORD_COUNT),
});

export type ConceptWordDraftItem = {
  wordId: number;
  sectionTitleTr: string;
  noteTr: string | null;
  sortOrder: number;
};

export type GeneratedConceptDraftPayload = {
  slug: string;
  topicKey: string | null;
  titleTr: string;
  titleEn: string | null;
  summaryTr: string;
  summaryEn: string | null;
  introTr: string;
  introEn: string | null;
  faqJson: ConceptPageFaqItem[];
  shareCopyTr: string;
  sourceStrategy: ConceptSourceStrategy;
  sourceQuery: string;
  generatedBy: string;
  words: ConceptWordDraftItem[];
};

const TURKISH_ASCII_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  I: "i",
  İ: "i",
  i: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
  â: "a",
  Â: "a",
  î: "i",
  Î: "i",
  û: "u",
  Û: "u",
};

export function slugifyTurkishConcept(raw: string): string {
  const transliterated = raw
    .trim()
    .split("")
    .map((char) => TURKISH_ASCII_MAP[char] ?? char)
    .join("")
    .toLowerCase();

  const slug = transliterated
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 140);

  return slug || "kavram-sozlugu";
}

const CURATED_TOPIC_SYNONYMS: Record<string, string[]> = {
  bitki: ["bitki", "çiçek", "ağaç", "yaprak", "tohum", "meyve", "sebze", "botanik", "orman", "ot"],
  plants: ["bitki", "çiçek", "ağaç", "yaprak", "tohum", "meyve", "botanik", "orman", "ot"],
  botanik: ["bitki", "botanik", "çiçek", "ağaç", "yaprak", "tohum", "polen", "kök", "gövde"],
  hayvan: ["hayvan", "kuş", "balık", "böcek", "memeli", "sürüngen", "vahşi", "evcil", "zooloji"],
  animals: ["hayvan", "kuş", "balık", "böcek", "memeli", "sürüngen", "zooloji"],
  deniz: ["deniz", "gemi", "yelken", "liman", "dalga", "kaptan", "denizcilik", "kıyı", "iskele", "çapa"],
  denizcilik: ["denizcilik", "gemi", "yelken", "pruva", "pupa", "sancak", "iskele", "liman", "deniz"],
  mutfak: ["yemek", "mutfak", "tatlı", "çorba", "baharat", "pişir", "hamur", "ekmek", "aşçı", "lezzet"],
  yemek: ["yemek", "mutfak", "tatlı", "çorba", "baharat", "pişir", "hamur", "gıda", "sofra"],
  duygu: ["duygu", "sevinç", "hüzün", "özlem", "korku", "öfke", "merhamet", "şefkat", "kaygı", "umut"],
  emotions: ["duygu", "sevinç", "hüzün", "özlem", "korku", "öfke", "merhamet", "kaygı", "umut"],
  edebiyat: ["edebiyat", "şiir", "roman", "öykü", "vezin", "kafiye", "mecaz", "nazım", "nesir", "yazar"],
  müzik: ["müzik", "makam", "nota", "beste", "çalgı", "ezgi", "ritim", "türkü", "şarkı", "ses"],
  hukuk: ["hukuk", "kanun", "yasa", "mahkeme", "dava", "yargı", "suç", "ceza", "hak", "sözleşme"],
  tıp: ["tıp", "hastalık", "tedavi", "hekim", "ilaç", "damar", "organ", "ağrı", "ameliyat", "sağlık"],
  gök: ["yıldız", "gezegen", "güneş", "ay", "gök", "uzay", "yörünge", "evren", "tutulma", "astronomi"],
  mimarlık: ["mimarlık", "kubbe", "kemer", "sütun", "yapı", "bina", "avlu", "cephe", "minare", "revak"],
};

export function expandSeedKeywords(topic: string, extraKeywords: string[] = []): string[] {
  const tokens = topic
    .toLocaleLowerCase("tr-TR")
    .split(/[^a-zçğıöşü0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);

  const expanded = new Set<string>();
  const trimmedTopic = topic.trim().toLocaleLowerCase("tr-TR");
  if (trimmedTopic.length >= 2) {
    expanded.add(trimmedTopic);
  }

  for (const token of tokens) {
    expanded.add(token);
    for (const [key, synonyms] of Object.entries(CURATED_TOPIC_SYNONYMS)) {
      if (token.startsWith(key) || key.startsWith(token)) {
        for (const syn of synonyms) {
          expanded.add(syn);
        }
      }
    }
  }

  for (const extra of extraKeywords) {
    const normalized = extra.trim().toLocaleLowerCase("tr-TR");
    if (normalized.length >= 2 && normalized.length <= 40) {
      expanded.add(normalized);
    }
  }

  return [...expanded].slice(0, 14);
}

export function normalizeTopicLabelTr(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned.charAt(0).toLocaleUpperCase("tr-TR") + cleaned.slice(1);
}

export function sanitizeAgentWordSelections(
  proposed: Array<{
    wordId: number;
    sectionTitleTr?: string | null;
    noteTr?: string | null;
  }>,
  allowedWordIds: ReadonlySet<number>,
  maxWords = MAX_CONCEPT_WORDS,
): ConceptWordDraftItem[] {
  const seen = new Set<number>();
  const sanitized: ConceptWordDraftItem[] = [];

  for (const item of proposed) {
    if (!Number.isSafeInteger(item.wordId) || !allowedWordIds.has(item.wordId)) {
      continue;
    }
    if (seen.has(item.wordId)) {
      continue;
    }
    seen.add(item.wordId);

    const sectionTitleTr = (item.sectionTitleTr ?? "").trim().slice(0, 120) || "Temel Kelimeler";
    const noteTr = (item.noteTr ?? "").trim().slice(0, 320) || null;

    sanitized.push({
      wordId: item.wordId,
      sectionTitleTr,
      noteTr,
      sortOrder: sanitized.length,
    });

    if (sanitized.length >= maxWords) {
      break;
    }
  }

  return sanitized;
}

function classifyDeterministicSection(candidate: ConceptCandidateWord): string {
  const pos = (candidate.partOfSpeech ?? "").toLocaleLowerCase("tr-TR");
  const attrs = candidate.attributes.map((attr) => attr.toLocaleLowerCase("tr-TR"));

  if (attrs.some((attr) => attr.includes("eskimiş") || attr.includes("tarih"))) {
    return "Tarihsel ve Eski Kullanımlar";
  }
  if (pos.includes("fiil") || candidate.name.endsWith("mak") || candidate.name.endsWith("mek")) {
    return "İlgili Fiiller ve Eylemler";
  }
  if (pos.includes("sıfat") || pos.includes("zarf")) {
    return "Niteleyici Kavramlar";
  }
  if (candidate.originLanguageTr && candidate.originLanguageTr !== "Türkçe") {
    return "Ödünç ve Köken Açısından Dikkat Çekenler";
  }
  return "Temel Kavramlar ve Terimler";
}

export function buildDeterministicConceptDraft(params: {
  topicLabel: string;
  sourceQuery: string;
  sourceStrategy: ConceptSourceStrategy;
  topicKey: string | null;
  candidates: ConceptCandidateWord[];
  targetWordCount?: number;
  generatedBy?: string;
}): GeneratedConceptDraftPayload {
  const targetCount = Math.min(
    params.targetWordCount ?? DEFAULT_CONCEPT_WORD_COUNT,
    MAX_CONCEPT_WORDS,
  );
  const selected = params.candidates.slice(0, targetCount);
  const displayLabel = normalizeTopicLabelTr(params.topicLabel);

  const titleTr =
    params.sourceStrategy === "origin_language"
      ? `${displayLabel} Kökenli Türkçe Kelimeler Sözlüğü`
      : displayLabel.toLocaleLowerCase("tr-TR").includes("kelime") ||
          displayLabel.toLocaleLowerCase("tr-TR").includes("terim")
        ? `${displayLabel} Sözlüğü`
        : `${displayLabel} ile İlgili Türkçe Kelimeler`;

  const titleEn = `${displayLabel} — Turkish Dictionary Concept Guide`;
  const slug = slugifyTurkishConcept(titleTr);

  const originCounts = new Map<string, number>();
  let withExamples = 0;
  for (const item of selected) {
    if (item.originLanguageTr) {
      originCounts.set(
        item.originLanguageTr,
        (originCounts.get(item.originLanguageTr) ?? 0) + 1,
      );
    }
    if (item.exampleCount > 0) {
      withExamples += 1;
    }
  }

  const topOrigins = [...originCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([lang, count]) => `${lang} (${count})`);

  const sampleNames = selected
    .slice(0, 5)
    .map((item) => item.name)
    .join(", ");

  const summaryTr = `${displayLabel} alanına odaklanan ${selected.length} doğrulanmış Türkçe kelime, anlamı, köken bilgisi ve örnek kullanımlarıyla tek dizinde.`;
  const summaryEn = `A curated Turkish dictionary concept guide covering ${selected.length} verified entries related to ${displayLabel}.`;

  const originParagraph =
    topOrigins.length > 0
      ? ` Seçkide öne çıkan köken dilleri arasında ${topOrigins.join(", ")} yer alır; her madde başlığı üzerinden ayrıntılı tanımlara, çekim örneklerine ve ilişkili kavramlara ulaşabilirsiniz.`
      : " Her madde başlığına tıklayarak kelimenin tüm anlamlarına, ek çekimlerine ve ilişkili sözcük ağına ulaşabilirsiniz.";

  const introTr =
    `Bu kavram dizini, ${displayLabel.toLocaleLowerCase("tr-TR")} konusuyla doğrudan ilişkili ${selected.length} Türkçe sözlük maddesini bir araya getirir. ` +
    (sampleNames ? `Listede ${sampleNames} gibi sık aranan ve temel kavram oluşturan kelimeler öne çıkar.` : "") +
    originParagraph;

  const introEn =
    `This thematic index brings together ${selected.length} verified Turkish dictionary entries connected to ${displayLabel}` +
    (sampleNames ? `, including ${sampleNames}.` : ".");

  const grouped = new Map<string, ConceptCandidateWord[]>();
  for (const item of selected) {
    const section = classifyDeterministicSection(item);
    const list = grouped.get(section) ?? [];
    list.push(item);
    grouped.set(section, list);
  }

  const words: ConceptWordDraftItem[] = [];
  for (const [sectionTitleTr, items] of grouped.entries()) {
    for (const item of items) {
      const noteParts: string[] = [];
      if (item.originLanguageTr) {
        noteParts.push(
          item.rootText
            ? `${item.originLanguageTr} kökenli (${item.rootText}).`
            : `${item.originLanguageTr} kökenli.`,
        );
      }
      if (item.exampleCount > 0) {
        noteParts.push(`${item.exampleCount} örnek cümle içerir.`);
      }
      words.push({
        wordId: item.wordId,
        sectionTitleTr,
        noteTr: noteParts.length > 0 ? noteParts.join(" ") : null,
        sortOrder: words.length,
      });
    }
  }

  const faqJson: ConceptPageFaqItem[] = [
    {
      question: `${titleTr} sayfasında kaç kelime yer alıyor?`,
      answer: `Bu dizinde Türkçe Sözlük veritabanından doğrulanmış ${selected.length} madde yer alır${withExamples > 0 ? ` ve bunların ${withExamples} tanesi örnek cümlelerle desteklenmiştir` : ""}.`,
    },
    {
      question: `${displayLabel} kelimeleri hangi ölçütlere göre seçildi?`,
      answer: `Kelimeler sözlükteki alan etiketleri, anlam kayıtları, köken bilgileri ve okuyucuların arama ilgisi dikkate alınarak derlenip editör onayından geçirilmiştir.`,
    },
  ];

  const shareCopyTr =
    `${titleTr} yayında! ${sampleNames ? `${sampleNames} dahil ` : ""}${selected.length} Türkçe kelimeyi anlamları, kökenleri ve çekim örnekleriyle tek sayfada inceleyin: https://turkce-sozluk.com/tr/konular/${slug}`;

  return {
    slug,
    topicKey: params.topicKey,
    titleTr,
    titleEn,
    summaryTr,
    summaryEn,
    introTr,
    introEn,
    faqJson,
    shareCopyTr,
    sourceStrategy: params.sourceStrategy,
    sourceQuery: params.sourceQuery,
    generatedBy: params.generatedBy ?? "deterministic-miner",
    words,
  };
}
