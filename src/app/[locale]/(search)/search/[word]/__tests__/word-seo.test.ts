import {
    buildWordBreadcrumbJsonLd,
    buildWordJsonLd,
    buildWordMetadata,
    buildWordNotFoundMetadata,
} from "../word-seo";
import type { WordSearchResult } from "@/types";

const wordData: WordSearchResult["word_data"] = {
    word_id: 1,
    word_name: "kitap",
    phonetic: "kita:p",
    prefix: "",
    suffix: "",
    view_count: 1530,
    attributes: [{ attribute_id: 1, attribute: "güncel" }],
    root: {
        root: "kitāb",
        language_en: "Arabic",
        language_tr: "Arapça",
        language_code: "ar",
    },
    meanings: [
        {
            meaning_id: 10,
            meaning: "Ciltli veya ciltsiz olarak bir araya getirilmiş, basılı veya yazılı kâğıt yaprakların bütünü; betik",
            imageUrl: null,
            part_of_speech: "isim",
            part_of_speech_id: 1,
            sentence: "Kitap düşüncenin yolunu açar.",
            author: "Örnek Yazar",
            author_id: 2,
            attributes: [{ attribute_id: 2, attribute: "mecaz" }],
        },
    ],
    relatedWords: [
        {
            related_word_id: 20,
            related_word_name: "kitaplık",
            relation_type: "relatedWord",
        },
    ],
    relatedPhrases: [
        {
            related_phrase_id: 30,
            related_phrase: "kitaba el basmak",
        },
    ],
};

describe("word SEO metadata", () => {
    it("keeps missing word metadata noindexed", () => {
        const metadata = buildWordNotFoundMetadata("bulunamayan", "tr");

        expect(metadata.robots).toEqual({
            index: false,
            follow: false,
        });
    });

    it("uses the resolved database word name for canonical metadata", () => {
        const metadata = buildWordMetadata("KİTAP", "tr", wordData);

        expect(metadata.alternates?.canonical).toBe("https://turkce-sozluk.com/tr/arama/kitap");
        expect(metadata.robots).toMatchObject({
            index: true,
            follow: true,
        });
    });

    it("uses a dynamic value signal in Turkish word titles", () => {
        const metadata = buildWordMetadata("KİTAP", "tr", wordData);

        expect(metadata.title).toEqual({
            absolute: "kitap ne demek? | deyimleri, örnekleri ve kullanımı | Türkçe Sözlük",
        });
        expect(metadata.openGraph?.title).toBe("kitap ne demek? | deyimleri, örnekleri ve kullanımı | Türkçe Sözlük");
    });

    it("noindexes pointer-only entries while preserving their canonical and links", () => {
        const pointerWordData: WordSearchResult["word_data"] = {
            ...wordData,
            word_name: "kompakt",
            meanings: [{
                ...wordData.meanings[0],
                meaning_id: 11,
                meaning: "Bakınız: yoğun",
            }],
            relatedWords: [{
                related_word_id: 21,
                related_word_name: "yoğun",
                relation_type: "see_also",
            }],
            relatedPhrases: [],
        };

        const metadata = buildWordMetadata("kompakt", "tr", pointerWordData);

        expect(metadata.title).toEqual({
            absolute: "kompakt için ilgili sözlük maddeleri | Türkçe Sözlük",
        });
        expect(metadata.description).toContain("yoğun");
        expect(metadata.alternates?.canonical).toBe("https://turkce-sozluk.com/tr/arama/kompakt");
        expect(metadata.robots).toMatchObject({ index: false, follow: true });
        expect(buildWordJsonLd(pointerWordData, "tr")).toBeNull();
    });

    it("keeps mixed entries indexable and uses the substantive definition", () => {
        const mixedWordData: WordSearchResult["word_data"] = {
            ...wordData,
            meanings: [
                {
                    ...wordData.meanings[0],
                    meaning_id: 11,
                    meaning: "Bakınız: betik",
                },
                wordData.meanings[0],
            ],
        };

        const metadata = buildWordMetadata("kitap", "tr", mixedWordData);

        expect(metadata.robots).toMatchObject({ index: true, follow: true });
        expect(metadata.description).toContain(wordData.meanings[0].meaning);
        expect(buildWordJsonLd(mixedWordData, "tr")).toMatchObject({
            "@type": "DefinedTerm",
            description: wordData.meanings[0].meaning,
        });
    });

    it("makes a curated cross-reference indexable with its own title and definition", () => {
        const crossReference = {
            ...wordData,
            word_name: "mütevazı",
            meanings: [{ ...wordData.meanings[0], meaning: "Bakınız: alçak gönüllü" }],
        };
        const metadata = buildWordMetadata("MÜTEVAZI", "tr", crossReference);

        expect(metadata.title).toEqual({ absolute: "Mütevazı ne demek? Mütevazi ile farkı | Türkçe Sözlük" });
        expect(metadata.description).toContain("gösterişsiz");
        expect(metadata.robots).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe("https://turkce-sozluk.com/tr/arama/m%C3%BCtevaz%C4%B1");
        expect(buildWordJsonLd(crossReference, "tr")).toMatchObject({
            name: "mütevazı",
            description: expect.stringContaining("alçak gönüllü"),
        });
        expect(buildWordMetadata("mütevazı", "en", crossReference).robots).toMatchObject({ index: false });
        expect(buildWordJsonLd(crossReference, "en")).toBeNull();
        expect(buildWordMetadata("mütevazı", "tr", undefined).robots).toMatchObject({ index: false });

        const parallel = {
            ...wordData,
            word_name: "mütevazi",
            meanings: [{ ...wordData.meanings[0], meaning: "Birbirine paralel olan" }],
        };
        expect(buildWordMetadata("mütevazi", "tr", parallel)).toMatchObject({
            title: { absolute: "Mütevazi ne demek? Paralel anlamı | Türkçe Sözlük" },
            alternates: { canonical: "https://turkce-sozluk.com/tr/arama/m%C3%BCtevazi" },
        });
    });

    it("noindexes empty and English entries", () => {
        const emptyWordData: WordSearchResult["word_data"] = {
            ...wordData,
            meanings: [],
            relatedWords: [],
            relatedPhrases: [],
        };

        expect(buildWordMetadata("boş", "tr", emptyWordData).robots).toEqual({
            index: false,
            follow: false,
        });
        expect(buildWordMetadata("kitap", "en", wordData).robots).toMatchObject({
            index: false,
            follow: true,
        });
        expect(buildWordJsonLd(emptyWordData, "tr")).toBeNull();
    });

    it("prefers meaning count when the word page has rich phrase coverage", () => {
        const richWordData: WordSearchResult["word_data"] = {
            ...wordData,
            word_name: "göz",
            meanings: [
                ...wordData.meanings,
                {
                    ...wordData.meanings[0],
                    meaning_id: 11,
                    meaning: "Bakma, görüş",
                },
                {
                    ...wordData.meanings[0],
                    meaning_id: 12,
                    meaning: "İlgi, dikkat",
                },
            ],
        };

        const metadata = buildWordMetadata("göz", "tr", richWordData);

        expect(metadata.title).toEqual({
            absolute: "göz ne demek? | 3 anlamı, deyimleri ve örnekleri | Türkçe Sözlük",
        });
    });

    it("omits example claims from title and description when no example sentence exists", () => {
        const noExampleWord: WordSearchResult["word_data"] = {
            ...wordData,
            word_name: "betik",
            phonetic: "",
            root: { root: "", language_en: "", language_tr: "", language_code: "" },
            relatedPhrases: [],
            meanings: [{
                ...wordData.meanings[0],
                sentence: "",
                author: "",
            }],
        };

        const metadata = buildWordMetadata("betik", "tr", noExampleWord);

        expect(metadata.title).toEqual({
            absolute: "betik ne demek? | anlamı ve kullanımı | Türkçe Sözlük",
        });
        expect(metadata.description).not.toContain("örnek cümleleri");
    });

    it("includes misspelling guidance in Turkish meta description when usage context exists", () => {
        const metadata = buildWordMetadata("yalnız", "tr", { ...wordData, word_name: "yalnız" }, {
            misspellings: ["yanlız"],
            galatiMeshur: null,
        });

        expect(metadata.description).toContain("Doğru yazımı yalnız (yanlız değil).");
    });

    it("builds breadcrumb JSON-LD for Turkish indexable entries only", () => {
        const breadcrumb = buildWordBreadcrumbJsonLd(wordData, "tr");

        expect(breadcrumb).toMatchObject({
            "@type": "BreadcrumbList",
            itemListElement: [
                { position: 1, name: "Türkçe Sözlük", item: "https://turkce-sozluk.com/tr" },
                { position: 2, name: "Kelime Dizini", item: "https://turkce-sozluk.com/tr/kelimeler" },
                { position: 3, name: "K", item: "https://turkce-sozluk.com/tr/kelimeler/k" },
                { position: 4, name: "kitap", item: "https://turkce-sozluk.com/tr/arama/kitap" },
            ],
        });
        expect(buildWordBreadcrumbJsonLd(wordData, "en")).toBeNull();
    });
});
