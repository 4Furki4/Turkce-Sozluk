/** @jest-environment node */

jest.mock("@/db", () => ({ db: {} }));
jest.mock("@/src/env.mjs", () => ({
  env: {
    CONCEPT_AGENT_SECRET: "test-agent-secret-token-1234",
    CRON_SECRET: "fallback-cron-secret",
    NEXT_PUBLIC_APP_URL: "https://turkce-sozluk.com",
  },
}));

const mockDiscover = jest.fn();
const mockMine = jest.fn();
const mockGenerate = jest.fn();
const mockPersist = jest.fn();
const mockShareFeed = jest.fn();

jest.mock("@/src/server/concept-miner", () => ({
  discoverConceptOpportunities: (...args: unknown[]) => mockDiscover(...args),
  mineConceptCandidates: (...args: unknown[]) => mockMine(...args),
}));

jest.mock("@/src/server/concept-agent", () => ({
  generateConceptDraft: (...args: unknown[]) => mockGenerate(...args),
  persistConceptDraft: (...args: unknown[]) => mockPersist(...args),
  getConceptAgentRuntimeStatus: () => ({
    activeProvider: "deterministic",
    model: "grounded-db-miner",
    hasExternalSecret: true,
  }),
}));

jest.mock("@/src/server/concept-pages", () => ({
  getPublishedConceptShareFeed: (...args: unknown[]) => mockShareFeed(...args),
}));

import { GET, POST } from "@/src/app/api/agent/concept-pages/route";

describe("/api/agent/concept-pages", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects unauthorized requests with 401", async () => {
    const response = await GET(
      new Request("https://turkce-sozluk.com/api/agent/concept-pages?mode=opportunities"),
    );
    expect(response.status).toBe(401);
  });

  it("returns unbuilt opportunities when authorized", async () => {
    mockDiscover.mockResolvedValue([
      {
        topicKey: "meaning_attribute:bitki bilimi",
        strategy: "meaning_attribute",
        label: "Bitki bilimi",
        query: "bitki bilimi",
        suggestedSlug: "bitki-bilimi-terimleri-ve-kelimeleri",
        suggestedTitleTr: "Bitki bilimi Terimleri ve Kelimeleri",
        candidateCount: 42,
        totalViews: 1200,
        rationaleTr: "42 madde",
        rationaleEn: "42 entries",
      },
    ]);

    const response = await GET(
      new Request("https://turkce-sozluk.com/api/agent/concept-pages?mode=opportunities", {
        headers: { Authorization: "Bearer test-agent-secret-token-1234" },
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.opportunities).toHaveLength(1);
    expect(body.runtime.activeProvider).toBe("deterministic");
  });

  it("saves external agent submissions strictly as draft", async () => {
    mockPersist.mockResolvedValue({
      page: { id: 7, slug: "bitkiler", titleTr: "Bitkiler Sözlüğü", status: "draft" },
      wordCount: 2,
      droppedWordIds: [999],
    });

    const response = await POST(
      new Request("https://turkce-sozluk.com/api/agent/concept-pages", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-agent-secret-token-1234",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "submit_draft",
          draft: {
            titleTr: "Bitkiler Sözlüğü",
            summaryTr: "Bitkiler ve botanik alanından doğrulanmış Türkçe kelimeler.",
            introTr: "Bu kavram dizini Türkçedeki temel bitki ve botanik terimlerini anlamları ve kökenleriyle bir araya getirir.",
            sourceStrategy: "external_agent",
            generatedBy: "openbot",
            words: [
              { wordId: 10, sectionTitleTr: "Çiçekler" },
              { wordId: 11, sectionTitleTr: "Ağaçlar" },
            ],
          },
        }),
      }),
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("draft");
    expect(body.droppedWordIds).toEqual([999]);
    expect(mockPersist).toHaveBeenCalledTimes(1);
  });
});
