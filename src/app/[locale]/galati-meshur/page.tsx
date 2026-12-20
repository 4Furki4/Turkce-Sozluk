import type { Metadata } from "next";
import { UsageGuide } from "@/src/components/usage-guides/usage-guide";
import { Link } from "@/src/i18n/routing";
import { getStaticRouteCanonicalUrl } from "@/src/lib/seo-utils";
import { getCachedGalatiMeshurList } from "@/src/server/usage-guides";
import { ArrowRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

type Props = {
    params: Promise<{ locale: string }>;
};

// Data stays 24h-cached in unstable_cache; force-dynamic prevents empty prerenders during DB-less Docker builds.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    const resolvedLocale = locale === "en" ? "en" : "tr";
    const t = await getTranslations({ locale: resolvedLocale, namespace: "Home.HomeExtras" });
    const title = `${t("galatiMeshurTitle")} — ${t("galatiMeshurSubtitle")}`;
    const description = t("galatiMeshurDescription");

    return {
        title,
        description,
        alternates: {
            canonical: getStaticRouteCanonicalUrl("/galati-meshur", resolvedLocale),
        },
        robots: {
            index: resolvedLocale === "tr",
            follow: true,
        },
        openGraph: {
            title,
            description,
            type: "website",
            locale: resolvedLocale === "en" ? "en_US" : "tr_TR",
        },
        twitter: {
            title,
            description,
            card: "summary_large_image",
        },
    };
}

export default async function GalatiMeshurListPage({ params }: Props) {
    const { locale } = await params;
    const resolvedLocale = locale === "en" ? "en" : "tr";
    setRequestLocale(resolvedLocale);

    const [t, data] = await Promise.all([
        getTranslations({ locale: resolvedLocale, namespace: "Home.HomeExtras" }),
        getCachedGalatiMeshurList(),
    ]);

    const jsonLd = resolvedLocale === "tr" && data.length > 0
        ? {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Galat-ı Meşhur — Yaygın Olarak Doğru Bilinen Yanlışlar",
            url: getStaticRouteCanonicalUrl("/galati-meshur", "tr"),
            inLanguage: "tr",
        }
        : null;

    return (
        <UsageGuide current="/galati-meshur">
            {jsonLd ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                />
            ) : null}
            <div className="mt-6 sm:mt-8">
                {data.length === 0 ? (
                    <p className="text-foreground/75">{t("noGalatiMeshurFound")}</p>
                ) : (
                    <>
                        <p className="mb-4 text-sm text-foreground/75 tabular-nums">
                            {t("usageCount", { count: data.length })}
                        </p>
                        <ul role="list" className="divide-y divide-foreground/15 rounded-xl border border-foreground/15 bg-background/40">
                            {data.map(({ id, word, explanation, correctUsage }) => (
                                <li key={id} className="px-4 py-5 sm:p-6 md:px-8 md:py-7">
                                    <article className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8">
                                        <div>
                                            <h2 lang="tr" className="dictionary-prose text-2xl font-semibold tracking-tight sm:text-3xl">
                                                {word}
                                            </h2>
                                            {correctUsage?.trim() && (
                                                <dl className="mt-3">
                                                    <dt className="text-sm text-foreground/75">{t("correctUsage")}</dt>
                                                    <dd lang="tr" className="dictionary-prose mt-0.5 font-semibold">{correctUsage}</dd>
                                                </dl>
                                            )}
                                        </div>

                                        <div>
                                            <p lang="tr" className="dictionary-prose max-w-prose whitespace-pre-line leading-relaxed text-foreground/85">
                                                {explanation}
                                            </p>
                                            <Link
                                                href={{ pathname: "/galati-meshur/[id]", params: { id: String(id) } }}
                                                aria-label={t("usageDetailsFor", { word })}
                                                className="mt-2 inline-flex min-h-11 max-w-full items-center gap-2 rounded-sm text-sm font-semibold text-primary underline decoration-current/45 underline-offset-4 hover:decoration-current"
                                            >
                                                {t("usageDetails")}
                                                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                                            </Link>
                                        </div>
                                    </article>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </UsageGuide>
    );
}
