import { buildWordInflectionSummary } from "@/src/lib/word-inflections";

describe("word inflection summary", () => {
  it("builds standard Turkish noun inflections with consonant mutation and syllable count", () => {
    const summary = buildWordInflectionSummary("kitap", ["isim"]);

    expect(summary).not.toBeNull();
    expect(summary?.kind).toBe("noun");
    expect(summary?.syllableCount).toBe(2);
    expect(summary?.items).toEqual(
      expect.arrayContaining([
        { labelKey: "InflectionPlural", form: "kitaplar" },
        { labelKey: "InflectionAccusative", form: "kitabı" },
        { labelKey: "InflectionDative", form: "kitaba" },
        { labelKey: "InflectionLocative", form: "kitapta" },
        { labelKey: "InflectionAblative", form: "kitaptan" },
        { labelKey: "InflectionGenitive", form: "kitabın" },
      ]),
    );
  });

  it("builds Turkish verb conjugations for infinitive verbs", () => {
    const summary = buildWordInflectionSummary("gelmek", ["fiil"]);

    expect(summary).not.toBeNull();
    expect(summary?.kind).toBe("verb");
    expect(summary?.syllableCount).toBe(2);
    expect(summary?.items).toEqual(
      expect.arrayContaining([
        { labelKey: "InflectionPresent", form: "geliyor" },
        { labelKey: "InflectionPast", form: "geldi" },
        { labelKey: "InflectionFuture", form: "gelecek" },
        { labelKey: "InflectionAorist", form: "gelir" },
        { labelKey: "InflectionNegation", form: "gelmiyor" },
      ]),
    );
  });

  it("skips multi-word phrases, capitalized proper nouns, and unsupported parts of speech", () => {
    expect(buildWordInflectionSummary("temin etmek", ["fiil"])).toBeNull();
    expect(buildWordInflectionSummary("Ankara", ["isim"])).toBeNull();
    expect(buildWordInflectionSummary("ve", ["bağlaç"])).toBeNull();
  });
});
