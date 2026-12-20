import type { Metadata } from "next";

import {
    getStaticRouteCanonicalUrl,
    getWordCanonicalUrl,
    getWordsHubCanonicalUrl,
    getWordsLetterCanonicalUrl,
} from "@/src/lib/seo-utils";
import { normalizeTurkishLetter } from "@/src/lib/turkish-alphabet";
import { getWordEditorial } from "@/src/lib/word-editorial";
import {
    classifyWordIndexability,
    getPointerTargetNames,
    getSubstantiveMeanings,
} from "@/src/lib/word-indexability";
import type { WordUsageGuideContext } from "@/src/server/usage-guides";

import type { WordSearchResult } from "@/types";

type WordEntryData = WordSearchResult["word_data"];

function buildWordTitleSignal(wordData: WordEntryData, isEnglish: boolean) {
    const substantiveMeanings = getSubstantiveMeanings(wordData.meanings);
    const meaningCount = substantiveMeanings.length;
    const hasExamples = substantiveMeanings.some((meaning) => Boolean(meaning.sentence?.trim()));
    const relatedPhraseCount = wordData.relatedPhrases?.length ?? 0;
    const hasManyMeanings = meaningCount >= 3;
    const hasRelatedPhrases = relatedPhraseCount > 0;
    const hasRoot = Boolean(wordData.root?.root);
    const hasPronunciation = Boolean(wordData.phonetic);

    if (hasManyMeanings && hasRelatedPhrases) {
        if (hasExamples) {
            return isEnglish
                ? `${meaningCount} meanings, phrases and examples`
                : `${meaningCount} anlamı, deyimleri ve örnekleri`;
        }
        return isEnglish
            ? `${meaningCount} meanings, phrases and usage`
            : `${meaningCount} anlamı, deyimleri ve kullanımı`;
    }

    if (hasRelatedPhrases) {
        if (hasExamples) {
            return isEnglish
                ? "phrases, examples and usage"
                : "deyimleri, örnekleri ve kullanımı";
        }
        return isEnglish
            ? "phrases and usage"
            : "deyimleri ve kullanımı";
    }

    if (hasRoot && hasPronunciation) {
        if (hasExamples) {
            return isEnglish
                ? "origin, pronunciation and examples"
                : "kökeni, telaffuzu ve örnekleri";
        }
        return isEnglish
            ? "origin, pronunciation and meaning"
            : "kökeni, telaffuzu ve anlamı";
    }

    if (hasRoot) {
        if (hasExamples) {
            return isEnglish
                ? "origin, examples and usage"
                : "kökeni, örnekleri ve kullanımı";
        }
        return isEnglish
            ? "origin and meaning"
            : "kökeni ve anlamı";
    }

    if (hasPronunciation) {
        if (hasExamples) {
            return isEnglish
                ? "pronunciation, examples and usage"
                : "telaffuzu, örnekleri ve kullanımı";
        }
        return isEnglish
            ? "pronunciation and meaning"
            : "telaffuzu ve anlamı";
    }

    if (hasExamples) {
        return isEnglish
            ? "meaning, examples and usage"
            : "anlamı, örnekleri ve kullanımı";
    }

    return isEnglish
        ? "meaning and usage"
        : "anlamı ve kullanımı";
}

export function buildWordJsonLd(wordData: WordEntryData, locale: string) {
    const editorial = getWordEditorial(wordData.word_name, locale);
    if (!editorial && classifyWordIndexability(wordData) !== "indexable") {
        return null;
    }

    const relatedWords = wordData.relatedWords?.map((word) => word.related_word_name) ?? [];
    const definition = editorial?.answer ?? getSubstantiveMeanings(wordData.meanings)[0]?.meaning ?? "";
    const canonicalLocale = locale === "en" ? "en" : "tr";

    return {
        "@context": "https://schema.org",
        "@type": "DefinedTerm",
        name: wordData.word_name,
        description: definition,
        inLanguage: canonicalLocale,
        url: getWordCanonicalUrl(wordData.word_name, canonicalLocale),
        isPartOf: {
            "@type": "Dictionary",
            name: locale === "en" ? "Turkish Dictionary" : "Türkçe Sözlük",
            description: locale === "en"
                ? "Community-driven, modern, and open-source Turkish Dictionary"
                : "Toplulukla gelişen, çağdaş ve açık kaynak Türkçe Sözlük",
            url: locale === "en"
                ? "https://turkce-sozluk.com/en"
                : "https://turkce-sozluk.com/tr",
            inLanguage: locale === "en" ? ["en"] : ["tr"],
        },
        alternateName: relatedWords.slice(0, 5),
        additionalType: "https://schema.org/LexicalEntry",
    };
}

export function buildWordBreadcrumbJsonLd(wordData: WordEntryData, locale: string) {
    if (locale === "en") {
        return null;
    }

    const editorial = getWordEditorial(wordData.word_name, locale);
    if (!editorial && classifyWordIndexability(wordData) !== "indexable") {
        return null;
    }

    const initialLetter = normalizeTurkishLetter(wordData.word_name.charAt(0));
    const items: { "@type": "ListItem"; position: number; name: string; item: string }[] = [
        {
            "@type": "ListItem",
            position: 1,
            name: "Türkçe Sözlük",
            item: getStaticRouteCanonicalUrl("/", "tr"),
        },
        {
            "@type": "ListItem",
            position: 2,
            name: "Kelime Dizini",
            item: getWordsHubCanonicalUrl("tr"),
        },
    ];

    if (initialLetter) {
        items.push({
            "@type": "ListItem",
            position: items.length + 1,
            name: initialLetter.toLocaleUpperCase("tr-TR"),
            item: getWordsLetterCanonicalUrl(initialLetter, "tr"),
        });
    }

    items.push({
        "@type": "ListItem",
        position: items.length + 1,
        name: wordData.word_name,
        item: getWordCanonicalUrl(wordData.word_name, "tr"),
    });

    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items,
    };
}

export function buildWordNotFoundMetadata(wordName: string, locale: string): Metadata {
    const title = locale === "en"
        ? `"${wordName}" not found in Turkish Dictionary`
        : `"${wordName}" kelimesi bulunamadı`;

    const description = locale === "en"
        ? `The Turkish word "${wordName}" was not found in our dictionary. You can contribute by suggesting this word to our community-driven dictionary.`
        : `"${wordName}" kelimesi sözlüğümüzde bulunamadı. Bu kelimeyi toplulukla gelişen sözlüğümüze önermeniz için katkıda bulunabilirsiniz.`;

    return {
        title,
        description,
        robots: {
            index: false,
            follow: false,
        },
    };
}

export function buildWordMetadata(
    requestedWordName: string,
    locale: string,
    wordData: WordEntryData | undefined,
    usageContext?: WordUsageGuideContext,
): Metadata {
    if (!wordData) {
        return buildWordNotFoundMetadata(requestedWordName, locale);
    }

    const isEnglish = locale === "en";
    const seoLocale = isEnglish ? "en" : "tr";
    const canonicalWordName = wordData.word_name;
    const editorial = getWordEditorial(canonicalWordName, locale);
    const indexability = classifyWordIndexability(wordData);
    const canonicalUrl = getWordCanonicalUrl(canonicalWordName, seoLocale);

    if (!editorial && indexability === "empty") {
        return buildWordNotFoundMetadata(canonicalWordName, locale);
    }

    if (!editorial && indexability === "pointer") {
        const pointerTargets = getPointerTargetNames(wordData).slice(0, 5);
        const targetList = pointerTargets.join(", ");
        const title = isEnglish
            ? `Related entries for ${canonicalWordName} | Turkish Dictionary`
            : `${canonicalWordName} için ilgili sözlük maddeleri | Türkçe Sözlük`;
        const description = isEnglish
            ? `See related Turkish dictionary entries for "${canonicalWordName}"${targetList ? `: ${targetList}` : ""}.`
            : `"${canonicalWordName}" için ilgili sözlük maddelerine bakın${targetList ? `: ${targetList}` : ""}.`;

        return {
            title: { absolute: title },
            description,
            alternates: {
                canonical: canonicalUrl,
            },
            openGraph: {
                title,
                description,
                type: "article",
                locale: isEnglish ? "en_US" : "tr_TR",
            },
            twitter: {
                title,
                description,
                card: "summary_large_image",
            },
            robots: {
                index: false,
                follow: true,
                googleBot: {
                    index: false,
                    follow: true,
                    "max-video-preview": -1,
                    "max-image-preview": "large",
                    "max-snippet": -1,
                },
            },
        };
    }

    const relatedWords = wordData.relatedWords?.map((word) => word.related_word_name) ?? [];
    const relatedPhrases = wordData.relatedPhrases?.map((phrase) => phrase.related_phrase) ?? [];
    const substantiveMeanings = getSubstantiveMeanings(wordData.meanings);
    const firstMeaning = substantiveMeanings[0]?.meaning ?? "";
    const hasExamples = substantiveMeanings.some((meaning) => Boolean(meaning.sentence?.trim()));
    const misspellingHint = !isEnglish && usageContext?.misspellings.length
        ? ` Doğru yazımı ${canonicalWordName} (${usageContext.misspellings[0]} değil).`
        : "";

    const titleSignal = buildWordTitleSignal(wordData, isEnglish);
    const defaultTitle = isEnglish
        ? `What does ${canonicalWordName} mean? | ${titleSignal} | Turkish Dictionary`
        : `${canonicalWordName} ne demek? | ${titleSignal} | Türkçe Sözlük`;
    const title = editorial ? `${editorial.title} | Türkçe Sözlük` : defaultTitle;

    const trDetailSuffix = hasExamples
        ? "anlamı, örnek cümleleri ve kullanımı"
        : wordData.root?.root
            ? "anlamı, kökeni ve kullanımı"
            : "anlamı ve kullanımı";
    const enDetailSuffix = hasExamples
        ? "definition, example sentences, and usage"
        : "definition and usage";

    const defaultDescription = isEnglish
        ? `"${canonicalWordName}" ${enDetailSuffix}: ${firstMeaning}. Explore related words and inflections in Turkish Dictionary.`
        : `"${canonicalWordName}" ${trDetailSuffix}: ${firstMeaning}.${misspellingHint}`;
    const description = editorial?.description ?? defaultDescription;

    const baseKeywords = isEnglish
        ? ["turkish dictionary", `meaning of ${canonicalWordName}`, "turkish words"]
        : ["türkçe sözlük", `${canonicalWordName} anlamı`, `${canonicalWordName} ne demek`, "kelime anlamları"];

    return {
        title: {
            absolute: title,
        },
        description,
        keywords: [canonicalWordName, ...baseKeywords, ...relatedWords, ...relatedPhrases],
        openGraph: {
            title,
            description,
            type: "article",
            locale: isEnglish ? "en_US" : "tr_TR",
        },
        twitter: {
            title,
            description,
            card: "summary_large_image",
        },
        alternates: {
            canonical: canonicalUrl,
        },
        robots: {
            index: !isEnglish,
            follow: true,
            googleBot: {
                index: !isEnglish,
                follow: true,
                "max-video-preview": -1,
                "max-image-preview": "large",
                "max-snippet": -1,
            },
        },
    };
}
