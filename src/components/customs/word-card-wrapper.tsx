"use client"
import React from 'react'
import { authClient, Session } from '@/src/lib/auth-client';
import { WordSearchResult } from '@/types';
import { SearchWordCardVariantGroup } from './search/word-card-variants';
import { useWordQueryLatency } from '@/src/hooks/use-word-query-latency';
import { useSearchOutcomeResult } from '@/src/hooks/use-search-outcome';

function OnlineWordCardWrapper(props: {
    serverSession: Session | null;
    locale: "en" | "tr";
    data?: WordSearchResult[];
    isOnline?: boolean;
    isWordFetching?: boolean;
    headingLevel?: "h1" | "h2";
}) {
    const { data: clientSession, isPending } = authClient.useSession();
    const resolvedSession = props.serverSession ?? (isPending ? null : clientSession);

    return (
        <SearchWordCardVariantGroup
            data={props.data}
            locale={props.locale}
            session={resolvedSession}
            isOnline={props.isOnline}
            isWordFetching={props.isWordFetching}
            headingLevel={props.headingLevel}
        />
    );
}

export default function WordCardWrapper({ session, locale, data, isOnline, isWordFetching, headingLevel = "h2" }: { session: Session | null, locale: "en" | "tr", data?: WordSearchResult[], isOnline?: boolean, isWordFetching?: boolean, headingLevel?: "h1" | "h2" }) {
    useSearchOutcomeResult({
        outcome: data?.length ? "resolved" : null,
        resultWords: data?.map(item => item.word_data.word_name) ?? [],
        source: isOnline === false || (data?.[0]?.word_data as { source?: string } | undefined)?.source === "offline" ? "offline" : "online",
    });
    useWordQueryLatency(
        data?.map(item => item.word_data.word_name) ?? [],
        isOnline === false || (data?.[0]?.word_data as { source?: string } | undefined)?.source === "offline" ? "offline" : "online",
    );

    if (isOnline === false) {
        return (
            <SearchWordCardVariantGroup
                data={data}
                locale={locale}
                session={session}
                isOnline={isOnline}
                isWordFetching={isWordFetching}
                headingLevel={headingLevel}
            />
        );
    }

    return (
        <OnlineWordCardWrapper
            serverSession={session}
            locale={locale}
            data={data}
            isOnline={isOnline}
            isWordFetching={isWordFetching}
            headingLevel={headingLevel}
        />
    );
}
