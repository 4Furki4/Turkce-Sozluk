import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, ChevronRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/src/i18n/routing";
import {
    getGalatiMeshurCanonicalUrl,
    getStaticRouteCanonicalUrl,
    getWordCanonicalUrl,
} from "@/src/lib/seo-utils";
import { getCachedGalatiMeshurById } from "@/src/server/usage-guides";

type Props = {
    params: Promise<{ id: string; locale: string }>;
};

export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
    return [];
}

function parseEntryId(rawId: string): number | null {
    if (!/^\d+$/.test(rawId)) return null;
    const parsed = Number(rawId);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function summarizeExplanation(text: string, maxLength = 155): string {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (normalized.length <= maxLength) return normalized;
    return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { id, locale } = await params;
    const resolvedLocale = locale === "en" ? "en" : "tr";
    const parsedId = parseEntryId(id);

    if (!parsedId) {
        return {
            robots: { index: false, follow: false },
        };
    }

    const item = await getCachedGalatiMeshurById(parsedId);
    if (!item) {
        return {
            robots: { index: false, follow: false },
        };
    }

    const isEnglish = resolvedLocale === "en";
    const title = isEnglish
        ? `${item.word} — Galat-ı Meşhur Usage Guide | Turkish Dictionary`
        : `${item.word} ne demek? Galat-ı Meşhur ve Doğru Kullanımı | Türkçe Sözlük`;
    const description = item.correctUsage?.trim()
        ? (isEnglish
            ? `${item.word} (${item.correctUsage.trim()}): ${summarizeExplanation(item.explanation, 110)}`
            : `${item.word} — Doğrusu: ${item.correctUsage.trim()}. ${summarizeExplanation(item.explanation, 110)}`)
        : summarizeExplanation(item.explanation);

    return {
        title: { absolute: title },
        description,
        alternates: {
            canonical: getGalatiMeshurCanonicalUrl(item.id, resolvedLocale),
        },
        robots: {
            index: !isEnglish,
            follow: true,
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
    };
}

export default async function GalatiMeshurDetailPage({ params }: Props) {
    const { id, locale } = await params;
    const resolvedLocale = locale === "en" ? "en" : "tr";
    setRequestLocale(resolvedLocale);

    const parsedId = parseEntryId(id);
    if (!parsedId) {
        notFound();
    }

    const [t, item] = await Promise.all([
        getTranslations({ locale: resolvedLocale, namespace: "Home.HomeExtras" }),
        getCachedGalatiMeshurById(parsedId),
    ]);

    if (!item) {
        notFound();
    }

    const canonicalUrl = getGalatiMeshurCanonicalUrl(item.id, resolvedLocale);
    const jsonLd = resolvedLocale === "tr"
        ? {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: `${item.word} — Galat-ı Meşhur ve Doğru Kullanımı`,
            description: summarizeExplanation(item.explanation),
            inLanguage: "tr",
            mainEntityOfPage: canonicalUrl,
            datePublished: item.createdAt ? new Date(item.createdAt).toISOString() : undefined,
            about: {
                "@type": "DefinedTerm",
                name: item.word,
                url: getWordCanonicalUrl(item.word, "tr"),
            },
            isPartOf: {
                "@type": "CollectionPage",
                name: "Galat-ı Meşhur",
                url: getStaticRouteCanonicalUrl("/galati-meshur", "tr"),
            },
        }
        : null;

    return (
        <div className="container mx-auto max-w-4xl px-4 py-8 sm:px-6 md:py-14">
            {jsonLd ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                />
            ) : null}

            <div className="mb-6 flex flex-wrap items-center gap-4">
                <Link
                    href="/galati-meshur"
                    className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-foreground/80 transition-colors hover:text-primary"
                >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    {t("galatiMeshurTitle")}
                </Link>
            </div>

            <article className="overflow-hidden rounded-xl border border-border bg-background/40 shadow-sm">
                <header className="flex flex-col items-start gap-5 border-b border-border/70 p-6 md:p-10">
                    <div className="inline-flex items-center gap-2.5 rounded-md bg-amber-500/10 px-3.5 py-2 text-amber-700 dark:text-amber-400">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        <span className="text-xs font-bold tracking-wide uppercase">
                            {t("galatiMeshurTitle")}
                        </span>
                    </div>

                    <h1 lang="tr" className="dictionary-prose font-serif text-4xl font-bold leading-tight text-foreground md:text-5xl">
                        {item.word}
                    </h1>

                    {item.correctUsage?.trim() ? (
                        <div className="inline-flex items-center gap-2 rounded-md bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span lang="tr">{t("actually", { correctUsage: item.correctUsage.trim() })}</span>
                        </div>
                    ) : null}
                </header>

                <section className="p-6 md:p-10">
                    <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-muted-foreground">
                        <span className="h-5 w-1 rounded-md bg-primary" aria-hidden="true" />
                        {t("explanation")}
                    </h2>
                    <p lang="tr" className="dictionary-prose max-w-prose whitespace-pre-wrap text-lg leading-relaxed text-foreground/90">
                        {item.explanation}
                    </p>
                </section>

                <footer className="flex flex-col items-center justify-between gap-4 border-t border-border/70 bg-muted/20 p-6 sm:flex-row md:p-8">
                    <span className="text-sm text-muted-foreground">
                        {t("seeDetailedMeaning")}
                    </span>
                    <Link
                        href={{ pathname: "/search/[word]", params: { word: item.word } }}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
                    >
                        <span>{t("seeInDictionary")}</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </footer>
            </article>
        </div>
    );
}
