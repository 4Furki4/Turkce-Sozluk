import type { ReactNode } from "react";

import SearchContainer from "@/src/components/customs/search/search-container";
import { getPopularWordsForHub } from "@/src/lib/seo-word-index";
import type { RouterOutputs } from "@/src/trpc/shared";

const FALLBACK_TRENDING_WORDS: RouterOutputs["word"]["getPopularWords"] = [
    { id: -1, name: "merhaba", search_count: 0 },
    { id: -2, name: "sevgi", search_count: 0 },
    { id: -3, name: "özgür", search_count: 0 },
    { id: -4, name: "umut", search_count: 0 },
    { id: -5, name: "bilgi", search_count: 0 },
];

export default async function WordDetailShell({ children }: { children: ReactNode }) {
    const popular = await getPopularWordsForHub(5).catch(() => []);
    const initialTrendingWords: RouterOutputs["word"]["getPopularWords"] = popular.length > 0
        ? popular.map((word) => ({
            id: word.id,
            name: word.name,
            search_count: word.viewCount,
        }))
        : FALLBACK_TRENDING_WORDS;

    return (
        <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
            <div className="mx-auto max-w-3xl">
                <SearchContainer
                    showTrending={true}
                    initialTrendingWords={initialTrendingWords}
                    className="mb-6"
                />
            </div>
            <div className="mx-auto max-w-7xl">
                {children}
            </div>
        </div>
    );
}
