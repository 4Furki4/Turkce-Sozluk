"use client";

import { useEffect, useState } from "react";
import { api } from "@/src/trpc/react";
import {
    getLocalAutocompleteVersion,
    updateLocalAutocompleteList,
} from "@/src/lib/offline-db";
import { useOnlineStatus } from "@/src/hooks/use-online-status";
import {
    AUTOCOMPLETE_SYNC_REQUEST_EVENT,
    emitAutocompleteSyncStatus,
} from "@/src/lib/autocomplete-sync-status";

const BOT_UA_PATTERN =
    /googlebot|bingbot|yandex|duckduckbot|slurp|baiduspider|applebot|petalbot|facebookexternalhit|twitterbot|linkedinbot|headlesschrome/i;

function isAutomatedBrowser(): boolean {
    if (typeof navigator === "undefined") return true;
    return Boolean(navigator.webdriver) || BOT_UA_PATTERN.test(navigator.userAgent);
}

/**
 * Syncs the local autocomplete list only after a real user interacts with search.
 * Deferring past initial page load prevents stateless crawlers (such as Googlebot)
 * from downloading the full dictionary index on every rendered page.
 */
export function AutocompleteSync() {
    const isOnline = useOnlineStatus();
    const [shouldSync, setShouldSync] = useState(false);

    useEffect(() => {
        if (typeof indexedDB === "undefined") return;
        // Initialize the local IndexedDB schema without making any network requests.
        void getLocalAutocompleteVersion().catch(() => undefined);
    }, []);

    useEffect(() => {
        if (isAutomatedBrowser()) return;

        const handleRequest = () => setShouldSync(true);
        window.addEventListener(AUTOCOMPLETE_SYNC_REQUEST_EVENT, handleRequest);
        return () => {
            window.removeEventListener(AUTOCOMPLETE_SYNC_REQUEST_EVENT, handleRequest);
        };
    }, []);

    // 1. Get the server's version only after search interaction
    const { data: serverVersion } =
        api.word.getAutocompleteListVersion.useQuery(undefined, {
            enabled: isOnline && shouldSync,
            staleTime: 1000 * 60 * 15,
            refetchOnWindowFocus: false,
        });

    // 2. This effect runs when the serverVersion is loaded
    useEffect(() => {
        if (!isOnline || !shouldSync || !serverVersion) return;

        const syncData = async () => {
            const normalizedServerVersion = String(serverVersion);
            // 3. Get our local version
            const localVersion = await getLocalAutocompleteVersion();

            // 4. Compare versions
            if (localVersion === normalizedServerVersion) {
                emitAutocompleteSyncStatus("ready");
                return; // All good!
            }

            // 5. Versions are different. Fetch and update.
            try {
                emitAutocompleteSyncStatus("downloading");
                const response = await fetch("/api/autocomplete-words", { signal: AbortSignal.timeout(15_000) });
                if (!response.ok) throw new Error("Autocomplete download unavailable");
                const downloadedVersion = response.headers.get("X-Autocomplete-Version");
                if (!downloadedVersion) throw new Error("Autocomplete version unavailable");
                const wordList: unknown = await response.json();
                if (!Array.isArray(wordList) || !wordList.every((name) => typeof name === "string")) {
                    throw new Error("Invalid autocomplete word list");
                }

                // 6. Save new data
                await updateLocalAutocompleteList(wordList, downloadedVersion);
                emitAutocompleteSyncStatus("ready");
            } catch (error) {
                console.error("[AutocompleteSync] Failed to sync word list:", error);
                emitAutocompleteSyncStatus("error");
            }
        };

        syncData();
    }, [isOnline, shouldSync, serverVersion]);

    return null; // This component renders nothing
}
