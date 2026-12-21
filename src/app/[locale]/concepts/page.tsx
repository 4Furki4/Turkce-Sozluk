import type { Metadata } from "next";
import { ArrowRight, BookOpen, Compass, Layers } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/src/i18n/routing";
import {
  getConceptCanonicalUrl,
  getStaticRouteCanonicalUrl,
} from "@/src/lib/seo-utils";
import { getPublishedConceptPages } from "@/src/server/concept-pages";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  const t = await getTranslations({ locale: resolvedLocale, namespace: "Concepts" });
  const canonicalUrl = getStaticRouteCanonicalUrl("/concepts", resolvedLocale);

  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: {
      canonical: canonicalUrl,
    },
    robots:
      resolvedLocale === "en"
        ? { index: false, follow: true }
        : { index: true, follow: true },
    openGraph: {
      title: t("meta.title"),
      description: t("meta.description"),
      url: canonicalUrl,
      type: "website",
      locale: resolvedLocale === "en" ? "en_US" : "tr_TR",
      siteName: resolvedLocale === "en" ? "Turkish Dictionary" : "Türkçe Sözlük",
    },
  };
}

export default async function ConceptsHubPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  setRequestLocale(resolvedLocale);

  const [t, concepts] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: "Concepts" }),
    getPublishedConceptPages().catch(() => []),
  ]);

  const canonicalUrl = getStaticRouteCanonicalUrl("/concepts", resolvedLocale);
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: t("hub.title"),
    description: t("meta.description"),
    url: canonicalUrl,
    inLanguage: resolvedLocale,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: concepts.length,
      itemListElement: concepts.map((concept, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name:
          resolvedLocale === "en" && concept.titleEn
            ? concept.titleEn
            : concept.titleTr,
        url: getConceptCanonicalUrl(concept.slug, resolvedLocale),
      })),
    },
  };

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />

      <header className="rounded-md border border-border bg-background/40 p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-md border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("hub.badge")}</span>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t("hub.title")}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted-foreground">
          {t("hub.description")}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-3 py-1.5">
            <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{t("hub.countBadge", { count: concepts.length })}</span>
          </span>
          <Link
            href="/words"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-3 py-1.5 font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{t("hub.browseAlphabet")}</span>
          </Link>
        </div>
      </header>

      {concepts.length === 0 ? (
        <section className="mt-8 rounded-md border border-border bg-background/40 p-8 text-center">
          <h2 className="text-xl font-semibold text-foreground">{t("hub.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            {t("hub.emptyDescription")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/sik-yapilan-yanlislar"
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              <span>{t("hub.exploreMisspellings")}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/galati-meshur"
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background/60 px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40 hover:text-primary"
            >
              <span>{t("hub.exploreGalati")}</span>
            </Link>
          </div>
        </section>
      ) : (
        <section aria-label={t("hub.listLabel")} className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {concepts.map((concept) => {
            const title =
              resolvedLocale === "en" && concept.titleEn
                ? concept.titleEn
                : concept.titleTr;
            const summary =
              resolvedLocale === "en" && concept.summaryEn
                ? concept.summaryEn
                : concept.summaryTr;

            return (
              <article
                key={concept.id}
                className="flex flex-col justify-between rounded-md border border-border bg-background/40 p-5 transition-colors hover:border-primary/40"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="rounded-md bg-primary/10 px-2.5 py-1 font-medium text-primary">
                      {t("hub.wordCount", { count: concept.wordCount })}
                    </span>
                    {concept.sectionTitles.length > 0 ? (
                      <span>{t("hub.sectionCount", { count: concept.sectionTitles.length })}</span>
                    ) : null}
                  </div>

                  <h2 className="mt-3 text-lg font-semibold leading-snug text-foreground">
                    <Link
                      href={{ pathname: "/concepts/[slug]", params: { slug: concept.slug } }}
                      className="hover:text-primary hover:underline underline-offset-4"
                    >
                      {title}
                    </Link>
                  </h2>

                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {summary}
                  </p>

                  {concept.sampleWords.length > 0 ? (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {concept.sampleWords.slice(0, 5).map((word) => (
                        <span
                          key={word}
                          lang="tr"
                          className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 text-xs text-foreground/85"
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 border-t border-border/60 pt-3">
                  <Link
                    href={{ pathname: "/concepts/[slug]", params: { slug: concept.slug } }}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                  >
                    <span>{t("hub.openGuide")}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
