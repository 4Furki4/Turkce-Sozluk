import {
  buildDeterministicConceptDraft,
  expandSeedKeywords,
  sanitizeAgentWordSelections,
  slugifyTurkishConcept,
  type ConceptCandidateWord,
} from "@/src/lib/concept-pages";

const SAMPLE_CANDIDATES: ConceptCandidateWord[] = [
  {
    wordId: 10,
    name: "papatya",
    phonetic: "pa-pat-ya",
    firstMeaning: "Birleşikgillerden, taç yaprakları beyaz, ortası sarı bir kır bitkisi.",
    partOfSpeech: "isim",
    originLanguageTr: "Yunanca",
    originLanguageEn: "Greek",
    rootText: "papatia",
    attributes: ["bitki bilimi"],
    exampleCount: 2,
    meaningCount: 2,
    viewCount: 320,
  },
  {
    wordId: 11,
    name: "çınar",
    phonetic: "çı-nar",
    firstMeaning: "Çınargillerden, gövdesi kalın ve uzun ömürlü bir ağaç.",
    partOfSpeech: "isim",
    originLanguageTr: "Farsça",
    originLanguageEn: "Persian",
    rootText: "çenâr",
    attributes: ["bitki bilimi"],
    exampleCount: 1,
    meaningCount: 1,
    viewCount: 250,
  },
  {
    wordId: 12,
    name: "filizlenmek",
    phonetic: null,
    firstMeaning: "Bitki yeni sürgün ve tomurcuk çıkarmak.",
    partOfSpeech: "fiil",
    originLanguageTr: "Türkçe",
    originLanguageEn: "Turkish",
    rootText: null,
    attributes: [],
    exampleCount: 1,
    meaningCount: 2,
    viewCount: 110,
  },
  {
    wordId: 13,
    name: "yaprak",
    phonetic: null,
    firstMeaning: "Bitkilerde solunum ve fotosentez yapan genellikle yeşil organ.",
    partOfSpeech: "isim",
    originLanguageTr: "Türkçe",
    originLanguageEn: "Turkish",
    rootText: null,
    attributes: ["bitki bilimi"],
    exampleCount: 3,
    meaningCount: 4,
    viewCount: 450,
  },
  {
    wordId: 14,
    name: "nebat",
    phonetic: null,
    firstMeaning: "Bitki.",
    partOfSpeech: "isim",
    originLanguageTr: "Arapça",
    originLanguageEn: "Arabic",
    rootText: "nebāt",
    attributes: ["eskimiş"],
    exampleCount: 0,
    meaningCount: 1,
    viewCount: 95,
  },
];

describe("concept-pages helpers", () => {
  it("transliterates Turkish characters into clean ASCII SEO slugs", () => {
    expect(slugifyTurkishConcept("Bitkiler ve Çiçekler — Öğretici Sözlük")).toBe(
      "bitkiler-ve-cicekler-ogretici-sozluk",
    );
    expect(slugifyTurkishConcept("İSTANBUL Şehir Ağaçları & Iğdır")).toBe(
      "istanbul-sehir-agaclari-igdir",
    );
  });

  it("drops hallucinated or duplicate word IDs from agent selections", () => {
    const allowed = new Set([10, 11, 12]);
    const sanitized = sanitizeAgentWordSelections(
      [
        { wordId: 10, sectionTitleTr: "Çiçekler", noteTr: "Kır bitkisi." },
        { wordId: 999999, sectionTitleTr: "Uydurma", noteTr: "Should be dropped" },
        { wordId: 10, sectionTitleTr: "Duplicate", noteTr: "Duplicate" },
        { wordId: 12, sectionTitleTr: "  ", noteTr: "   " },
      ],
      allowed,
    );

    expect(sanitized).toEqual([
      { wordId: 10, sectionTitleTr: "Çiçekler", noteTr: "Kır bitkisi.", sortOrder: 0 },
      { wordId: 12, sectionTitleTr: "Temel Kelimeler", noteTr: null, sortOrder: 1 },
    ]);
  });

  it("builds a grounded deterministic Turkish draft grouped into sections", () => {
    const draft = buildDeterministicConceptDraft({
      topicLabel: "bitki bilimi",
      sourceQuery: "bitki bilimi",
      sourceStrategy: "meaning_attribute",
      topicKey: "meaning_attribute:bitki bilimi",
      candidates: SAMPLE_CANDIDATES,
      targetWordCount: 10,
    });

    expect(draft.slug).toBe("bitki-bilimi-ile-ilgili-turkce-kelimeler");
    expect(draft.words).toHaveLength(5);
    expect(draft.words.every((item) => SAMPLE_CANDIDATES.some((c) => c.wordId === item.wordId))).toBe(true);
    expect(draft.faqJson.length).toBeGreaterThanOrEqual(2);
    expect(draft.shareCopyTr).toContain("https://turkce-sozluk.com/tr/konular/");
    expect(draft.words.some((w) => w.sectionTitleTr === "Tarihsel ve Eski Kullanımlar")).toBe(true);
    expect(draft.words.some((w) => w.sectionTitleTr === "İlgili Fiiller ve Eylemler")).toBe(true);
  });

  it("expands Turkish and English plant topics into Turkish dictionary seed stems", () => {
    const keywords = expandSeedKeywords("plants");
    expect(keywords).toContain("bitki");
    expect(keywords).toContain("çiçek");
    expect(keywords).toContain("ağaç");
  });
});
