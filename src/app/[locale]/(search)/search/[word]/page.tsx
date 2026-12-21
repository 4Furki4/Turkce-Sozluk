import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { setRequestLocale } from "next-intl/server";
import DOMPurify from "isomorphic-dompurify";

import { db } from "@/db";
import { readWord } from "@/src/server/word-cache";
import { getWordUsageGuideContext, type WordUsageGuideContext } from "@/src/server/usage-guides";
import WordCardWrapper from "@/src/components/customs/word-card-wrapper";
import { NoScriptNotice } from "@/src/components/progressive-enhancement/no-script-notice";
import { getWordEditorial } from "@/src/lib/word-editorial";
import type { WordSearchResult } from "@/types";
import WordDetailShell from "./word-detail-shell";
import WordEnrichment from "./word-enrichment";
import WordPageFallback from "./word-page-fallback";
import WordResultClient from "./word-result-client";
import { buildWordBreadcrumbJsonLd, buildWordJsonLd, buildWordMetadata } from "./word-seo";
import WordUsageNote from "./word-usage-note";

// Cache public word pages via on-demand ISR so repeat visits and crawlers avoid live DB reads.
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
    return [];
}

const EMPTY_USAGE_CONTEXT: WordUsageGuideContext = {
    misspellings: [],
    galatiMeshur: null,
    conceptPages: [],
};

function safeDecodeWord(raw: string): string | null {
    try {
        return decodeURIComponent(raw).trim();
    } catch {
        return null;
    }
}

const getWord = cache(async (name: string): Promise<WordSearchResult[]> => {
    const purifiedName = DOMPurify.sanitize(name);
    if (!purifiedName) return [];
    return readWord(db, purifiedName);
});

const getUsageContext = cache(async (wordId: number): Promise<WordUsageGuideContext> => {
    return getWordUsageGuideContext(wordId).catch(() => EMPTY_USAGE_CONTEXT);
});

export async function generateMetadata({
    params,
}: {
    params: Promise<{ word: string; locale: string }>;
}): Promise<Metadata> {
    const { word, locale } = await params;
    const wordName = safeDecodeWord(word);
    if (!wordName || wordName.includes("_")) {
        return buildWordMetadata(wordName ?? "", locale, undefined);
    }

    const [result] = await getWord(wordName);
    const wordData = result?.word_data as WordSearchResult["word_data"] | undefined;
    const usageContext = wordData?.word_id
        ? await getUsageContext(wordData.word_id)
        : undefined;

    return buildWordMetadata(wordName, locale, wordData, usageContext);
}

export default async function SearchResultPage(props: {
    params: Promise<{ locale: string; word: string }>;
}) {
    const params = await props.params;
    const resolvedLocale = params.locale === "en" ? "en" : "tr";
    setRequestLocale(resolvedLocale);

    const decodedWordName = safeDecodeWord(params.word);
    if (!decodedWordName) {
        notFound();
    }

    const isPatternQuery = decodedWordName.includes("_");
    const results = isPatternQuery ? [] : await getWord(decodedWordName);
    const wordData = results[0]?.word_data as WordSearchResult["word_data"] | undefined;

    // Return a real HTTP 404 for genuinely missing words instead of a 200 soft-404.
    if (!wordData && !isPatternQuery) {
        notFound();
    }

    const usageContext = wordData?.word_id
        ? await getUsageContext(wordData.word_id)
        : EMPTY_USAGE_CONTEXT;

    const jsonLd = wordData ? buildWordJsonLd(wordData, resolvedLocale) : null;
    const breadcrumbJsonLd = wordData ? buildWordBreadcrumbJsonLd(wordData, resolvedLocale) : null;
    const editorial = wordData ? getWordEditorial(wordData.word_name, resolvedLocale) : undefined;

    return (
        <WordDetailShell>
            {jsonLd ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                />
            ) : null}
            {breadcrumbJsonLd ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
                />
            ) : null}

            {wordData && editorial ? (
                <WordUsageNote word={wordData.word_name} editorial={editorial} />
            ) : null}
            <WordPageFallback
                locale={resolvedLocale}
                wordName={decodedWordName}
                wordData={wordData}
            />
            <div className="js-enhanced-word-result">
                {wordData ? (
                    <>
                        <WordCardWrapper
                            data={[{ word_data: wordData }]}
                            locale={resolvedLocale}
                            session={null}
                            isOnline={true}
                            headingLevel="h1"
                        />
                        <WordEnrichment
                            wordData={wordData}
                            locale={resolvedLocale}
                            usageContext={usageContext}
                        />
                    </>
                ) : (
                    <>
                        <NoScriptNotice>
                            {resolvedLocale === "en"
                                ? `No server-rendered dictionary entry was found for "${decodedWordName}". Offline and pattern search require JavaScript.`
                                : `"${decodedWordName}" için sunucuda oluşturulmuş sözlük kaydı bulunamadı. Çevrim dışı arama ve desen arama JavaScript gerektirir.`}
                        </NoScriptNotice>
                        <WordResultClient session={null} wordName={decodedWordName} />
                    </>
                )}
            </div>
        </WordDetailShell>
    );
}
