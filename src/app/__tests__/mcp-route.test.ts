/** @jest-environment node */

jest.mock("@/db", () => ({ db: {} }));
jest.mock("@/src/env.mjs", () => ({
  env: {
    NEXT_PUBLIC_APP_URL: "https://turkce-sozluk.com",
  },
}));

const mockReadWord = jest.fn();
const mockUsageGuideContext = jest.fn();
const mockGetMisspellings = jest.fn();
const mockGetGalatiMeshurList = jest.fn();
const mockListConceptPages = jest.fn();
const mockGetConceptPageBySlug = jest.fn();

jest.mock("@/src/server/word-cache", () => ({
  readWord: (...args: unknown[]) => mockReadWord(...args),
}));

jest.mock("@/src/server/usage-guides", () => ({
  getWordUsageGuideContext: (...args: unknown[]) => mockUsageGuideContext(...args),
  getCachedMisspellings: (...args: unknown[]) => mockGetMisspellings(...args),
  getCachedGalatiMeshurList: (...args: unknown[]) => mockGetGalatiMeshurList(...args),
}));

jest.mock("@/src/server/concept-pages", () => ({
  getPublishedConceptPages: (...args: unknown[]) => mockListConceptPages(...args),
  getPublishedConceptPageBySlug: (...args: unknown[]) => mockGetConceptPageBySlug(...args),
}));

import { DELETE, GET, OPTIONS, POST } from "@/src/app/mcp/route";
import { handleMcpJsonRpc, type McpServerDeps } from "@/src/server/mcp-server";

function postJsonRpc(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request("https://turkce-sozluk.com/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("/mcp Streamable HTTP route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns discovery summary for GET JSON requests and 405 for SSE-only GET probes", async () => {
    const jsonRes = GET(
      new Request("https://turkce-sozluk.com/mcp", {
        method: "GET",
        headers: { Accept: "application/json" },
      }),
    );
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const summary = await jsonRes.json();
    expect(summary.readOnly).toBe(true);
    expect(summary.tools).toEqual(
      expect.arrayContaining([
        "lookup_word",
        "search_words",
        "inflect_word",
        "check_spelling",
        "get_word_of_the_day",
        "list_concept_pages",
        "get_concept_page",
      ]),
    );

    const sseRes = GET(
      new Request("https://turkce-sozluk.com/mcp", {
        method: "GET",
        headers: { Accept: "text/event-stream" },
      }),
    );
    expect(sseRes.status).toBe(405);
    expect(sseRes.headers.get("Allow")).toContain("POST");
  });

  it("handles OPTIONS and DELETE with 204 and CORS headers", () => {
    const optRes = OPTIONS();
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("Access-Control-Allow-Methods")).toContain("POST");

    const delRes = DELETE();
    expect(delRes.status).toBe(204);
  });

  it("negotiates MCP initialize, handles initialized notifications with 202, and responds to ping", async () => {
    const initRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      },
    });
    expect(initRes.status).toBe(200);
    expect(initRes.headers.get("MCP-Protocol-Version")).toBe("2025-06-18");
    const initBody = await initRes.json();
    expect(initBody.result.protocolVersion).toBe("2025-06-18");
    expect(initBody.result.capabilities).toEqual({
      tools: { listChanged: false },
      resources: { listChanged: false },
    });
    expect(initBody.result.serverInfo.name).toBe("Turkish Dictionary");
    expect(initBody.result.instructions).toContain("turkce-sozluk.com");

    const notifRes = await postJsonRpc({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notifRes.status).toBe(202);
    expect(await notifRes.text()).toBe("");

    const pingRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: "ping-1",
      method: "ping",
    });
    expect(pingRes.status).toBe(200);
    expect(await pingRes.json()).toEqual({
      jsonrpc: "2.0",
      id: "ping-1",
      result: {},
    });
  });

  it("lists 7 read-only tools with non-destructive annotations", async () => {
    const res = await postJsonRpc({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.result.tools).toHaveLength(7);
    for (const tool of body.result.tools) {
      expect(tool.annotations).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }
  });

  it("executes real Turkish morphology inflections for nouns and verbs via inflect_word", async () => {
    const nounRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "inflect_word",
        arguments: { word: "kitap", partOfSpeech: "noun" },
      },
    });
    const nounBody = await nounRes.json();
    expect(nounRes.status).toBe(200);
    expect(nounBody.result.isError).toBe(false);
    expect(nounBody.result.structuredContent.kind).toBe("noun");
    const nounForms = Object.fromEntries(
      nounBody.result.structuredContent.forms.map((f: { key: string; form: string }) => [
        f.key,
        f.form,
      ]),
    );
    expect(nounForms.plural).toBe("kitaplar");
    expect(nounForms.accusative).toBe("kitabı");
    expect(nounForms.dative).toBe("kitaba");
    expect(nounForms.locative).toBe("kitapta");

    const verbRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "inflect_word",
        arguments: { word: "gelmek", partOfSpeech: "auto" },
      },
    });
    const verbBody = await verbRes.json();
    expect(verbBody.result.structuredContent.kind).toBe("verb");
    const verbForms = Object.fromEntries(
      verbBody.result.structuredContent.forms.map((f: { key: string; form: string }) => [
        f.key,
        f.form,
      ]),
    );
    expect(verbForms.present_continuous).toBe("geliyor");
    expect(verbForms.past_seen).toBe("geldi");
    expect(verbForms.future).toBe("gelecek");
  });

  it("returns structured word data, spelling checks, and concept pages from route handlers", async () => {
    mockReadWord.mockResolvedValue([
      {
        word_data: {
          word_id: 42,
          word_name: "papatya",
          phonetic: "pa-pat-ya",
          attributes: [{ attribute_id: 1, attribute: "bitki bilimi" }],
          root: {
            root: "papatya",
            language_tr: "Rumca",
            language_en: "Greek",
            language_code: "el",
          },
          meanings: [
            {
              meaning_id: 100,
              meaning: "Birleşikgillerden, baharda çiçek açan bir kır bitkisi.",
              part_of_speech: "isim",
              attributes: [{ attribute_id: 1, attribute: "bitki bilimi" }],
              sentence: "Kırlar bembeyaz papatyalarla dolmuştu.",
              author: null,
            },
          ],
          relatedWords: [{ related_word_id: 43, related_word_name: "çiçek", relation_type: "related" }],
          relatedPhrases: [],
          pronunciations: [],
        },
      },
    ]);
    mockUsageGuideContext.mockResolvedValue({
      misspellings: [],
      galatiMeshur: null,
      conceptPages: [
        {
          slug: "bitkiler-ile-ilgili-turkce-kelimeler",
          titleTr: "Bitkiler ile İlgili Türkçe Kelimeler",
          titleEn: "Turkish Plant Vocabulary",
        },
      ],
    });

    const lookupRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "lookup_word", arguments: { word: "papatya" } },
    });
    const lookupBody = await lookupRes.json();
    expect(lookupBody.result.structuredContent.found).toBe(true);
    expect(lookupBody.result.structuredContent.url).toContain("/tr/arama/papatya");
    expect(lookupBody.result.structuredContent.conceptPages[0].slug).toBe(
      "bitkiler-ile-ilgili-turkce-kelimeler",
    );
    expect(lookupBody.result.structuredContent.inflections.kind).toBe("noun");

    mockGetMisspellings.mockResolvedValue([
      { id: 1, wrong: "yalnış", correct: "yanlış" },
    ]);
    mockGetGalatiMeshurList.mockResolvedValue([
      {
        id: 7,
        word: "mütevazı",
        explanation: "Alçak gönüllü anlamındaki sözcük mütevazı şeklinde yazılır.",
        correctUsage: "Mütevazı bir yaşam sürdü.",
      },
    ]);

    const spellRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "check_spelling", arguments: { query: "yalnış" } },
    });
    const spellBody = await spellRes.json();
    expect(spellBody.result.structuredContent.hasFindings).toBe(true);
    expect(spellBody.result.structuredContent.misspellings[0].correct).toBe("yanlış");

    mockListConceptPages.mockResolvedValue([
      {
        id: 1,
        slug: "bitkiler-ile-ilgili-turkce-kelimeler",
        titleTr: "Bitkiler ile İlgili Türkçe Kelimeler",
        titleEn: "Turkish Plant Vocabulary",
        summaryTr: "Bitkilerle ilgili temel Türkçe kelimeler.",
        summaryEn: null,
        publishedAt: "2026-12-21T00:00:00.000Z",
        updatedAt: "2026-12-21T00:00:00.000Z",
        wordCount: 28,
        sectionTitles: ["Çiçekler"],
        sampleWords: ["papatya", "lale"],
      },
    ]);

    const conceptsRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "list_concept_pages", arguments: { limit: 10 } },
    });
    const conceptsBody = await conceptsRes.json();
    expect(conceptsBody.result.structuredContent.count).toBe(1);
    expect(conceptsBody.result.structuredContent.concepts[0].url).toContain(
      "/tr/konular/bitkiler-ile-ilgili-turkce-kelimeler",
    );
  });

  it("supports search_words, get_word_of_the_day, get_concept_page, and resources/read", async () => {
    const fakeDeps: Partial<McpServerDeps> = {
      searchWords: async () => [
        {
          id: 9,
          name: "yakamoz",
          phonetic: "ya-ka-moz",
          firstMeaning: "Denizde geceleri ışık saçan canlıların oluşturduğu parıltı.",
          partOfSpeech: "isim",
        },
      ],
      getWordOfTheDay: async () => ({
        date: "2026-12-21",
        wordId: 9,
        name: "yakamoz",
        phonetic: "ya-ka-moz",
        firstMeaning: "Denizde geceleri oluşan parıltı.",
        partOfSpeech: "isim",
        originLanguageTr: "Rumca",
        originLanguageEn: "Greek",
        rootText: "diakampos",
      }),
      getConceptPageBySlug: async (slug) =>
        slug === "bitkiler"
          ? {
              id: 1,
              slug: "bitkiler",
              titleTr: "Bitkiler Sözlüğü",
              titleEn: "Plant Words",
              summaryTr: "Bitkilerle ilgili sözcükler.",
              summaryEn: null,
              introTr: "Türkçedeki bitki söz varlığı.",
              introEn: null,
              faqJson: [{ question: "Soru?", answer: "Cevap metni." }],
              publishedAt: "2026-12-21T00:00:00.000Z",
              updatedAt: "2026-12-21T00:00:00.000Z",
              wordCount: 1,
              sections: [
                {
                  titleTr: "Çiçekler",
                  words: [
                    {
                      wordId: 42,
                      name: "papatya",
                      phonetic: null,
                      firstMeaning: "Bir kır bitkisi.",
                      partOfSpeech: "isim",
                      originLanguageTr: "Rumca",
                      originLanguageEn: "Greek",
                      rootText: null,
                      sectionTitleTr: "Çiçekler",
                      noteTr: null,
                      sortOrder: 0,
                    },
                  ],
                },
              ],
              relatedConcepts: [],
            }
          : null,
      listConceptPages: async () => [],
      getMisspellings: async () => [{ id: 1, wrong: "herkez", correct: "herkes" }],
      getGalatiMeshurList: async () => [],
    };

    const batchOutcome = await handleMcpJsonRpc(
      [
        { jsonrpc: "2.0", method: "notifications/initialized" },
        {
          jsonrpc: "2.0",
          id: "search",
          method: "tools/call",
          params: { name: "search_words", arguments: { query: "yaka", limit: 5 } },
        },
        {
          jsonrpc: "2.0",
          id: "wotd",
          method: "tools/call",
          params: { name: "get_word_of_the_day", arguments: {} },
        },
        {
          jsonrpc: "2.0",
          id: "concept",
          method: "tools/call",
          params: { name: "get_concept_page", arguments: { slug: "bitkiler" } },
        },
        {
          jsonrpc: "2.0",
          id: "res",
          method: "resources/read",
          params: { uri: "turkce-sozluk://word-of-the-day" },
        },
        {
          jsonrpc: "2.0",
          id: "res-missing",
          method: "resources/read",
          params: { uri: "turkce-sozluk://does-not-exist" },
        },
      ],
      fakeDeps,
    );

    expect(batchOutcome.status).toBe(200);
    expect(Array.isArray(batchOutcome.body)).toBe(true);
    const items = batchOutcome.body as Array<Record<string, unknown>>;
    // Notification is omitted from JSON-RPC batch response array.
    expect(items).toHaveLength(5);
    expect(items[0].id).toBe("search");
    expect((items[0].result as { structuredContent: { count: number } }).structuredContent.count).toBe(1);
    expect((items[1].result as { structuredContent: { name: string } }).structuredContent.name).toBe("yakamoz");
    expect((items[2].result as { structuredContent: { found: boolean } }).structuredContent.found).toBe(true);
    const readText = (
      items[3].result as { contents: Array<{ text: string }> }
    ).contents[0].text;
    expect(JSON.parse(readText).name).toBe("yakamoz");
    expect((items[4].error as { code: number }).code).toBe(-32002);
  });

  it("returns proper JSON-RPC errors for bad JSON, unknown methods, bad params, and oversized bodies", async () => {
    const parseErrRes = await postJsonRpc("{bad json");
    expect(parseErrRes.status).toBe(400);
    expect((await parseErrRes.json()).error.code).toBe(-32700);

    const unknownMethodRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/delete_everything",
    });
    expect(unknownMethodRes.status).toBe(200);
    expect((await unknownMethodRes.json()).error.code).toBe(-32601);

    const badParamsRes = await postJsonRpc({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "search_words", arguments: { query: "a" } },
    });
    expect(badParamsRes.status).toBe(200);
    expect((await badParamsRes.json()).error.code).toBe(-32602);

    const hugePayload = "a".repeat(70 * 1024);
    const tooLargeRes = await postJsonRpc(hugePayload);
    expect(tooLargeRes.status).toBe(413);
  });
});
