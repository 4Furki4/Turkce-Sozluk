import type { Metadata } from "next";
import { MisspellingsList } from "@/src/components/usage-guides/misspellings-list";
import { UsageGuide } from "@/src/components/usage-guides/usage-guide";
import { getStaticRouteCanonicalUrl } from "@/src/lib/seo-utils";
import { getCachedMisspellings } from "@/src/server/usage-guides";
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
    const title = t("misspellingsTitle");
    const description = t("misspellingsDescription");

    return {
        title,
        description,
        alternates: {
            canonical: getStaticRouteCanonicalUrl("/sik-yapilan-yanlislar", resolvedLocale),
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

export default async function CommonMisspellingsPage({ params }: Props) {
    const { locale } = await params;
    const resolvedLocale = locale === "en" ? "en" : "tr";
    setRequestLocale(resolvedLocale);

    const data = await getCachedMisspellings();
    const jsonLd = resolvedLocale === "tr" && data.length > 0
        ? {
            "@context": "https://schema.org",
            "@type": "DefinedTermSet",
            name: "Türkçe Sık Yapılan Yazım Yanlışları",
            url: getStaticRouteCanonicalUrl("/sik-yapilan-yanlislar", "tr"),
            inLanguage: "tr",
            numberOfItems: data.length,
        }
        : null;

    return (
        <UsageGuide current="/sik-yapilan-yanlislar">
            {jsonLd ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                />
            ) : null}
            <MisspellingsList entries={data} />
        </UsageGuide>
    );
}
