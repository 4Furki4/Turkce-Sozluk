"use client";

import { Suspense } from "react";
import { useParams, usePathname } from "next/navigation";
import WordNotFoundCard from "@/src/components/customs/word-not-found-card";
import {
    decodePathSegment,
    extractSearchWordFromPathname,
    toSingleRouteParam,
} from "@/src/lib/search-route";
import WordLoadingSkeleton from "../_components/word-loading-skeleton";
import WordResultClient from "./word-result-client";

function WordNotFoundContent() {
    const params = useParams<{ word?: string | string[] }>();
    const pathname = usePathname();
    const routeWord = toSingleRouteParam(params?.word);
    const wordName = routeWord
        ? decodePathSegment(routeWord)
        : (extractSearchWordFromPathname(pathname) ?? "");

    if (!wordName) {
        return <WordNotFoundCard session={null} />;
    }

    return <WordResultClient session={null} wordName={wordName} />;
}

export default function WordNotFound() {
    return (
        <div className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-8">
            <div className="w-full max-w-3xl">
                <Suspense fallback={<WordLoadingSkeleton />}>
                    <WordNotFoundContent />
                </Suspense>
            </div>
        </div>
    );
}
