import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Compass, HelpCircle, Layers } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/src/i18n/routing";
import { slugifyTurkishConcept } from "@/src/lib/concept-pages";
import {
  getConceptCanonicalUrl,
  getStaticRouteCanonicalUrl,
  getWordCanonicalUrl,
  getWordRoute,
} from "@/src/lib/seo-utils";
import { getPublishedConceptPageBySlug } from "@/src/server/concept-pages";

export const dynamic = "force-dynamic";

function safeDecodeSlug(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  const decodedSlug = safeDecodeSlug(slug);
  const concept = await getPublishedConceptPageBySlug(decodedSlug);

  if (!concept) {
    return {
      title: resolvedLocale === "en" ? "Topic not found" : "Konu bulunamadı",
      robots: { index: false, follow: false },
    };
  }

  const title =
    resolvedLocale === "en" && concept.titleEn ? concept.titleEn : concept.titleTr;
  const description =
    resolvedLocale === "en" && concept.summaryEn
      ? concept.summaryEn
      : concept.summaryTr;
  const canonicalUrl = getConceptCanonicalUrl(concept.slug, resolvedLocale);

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots:
      resolvedLocale === "en"
        ? { index: false, follow: true }
        : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "article",
      publishedTime: concept.publishedAt ?? undefined,
      modifiedTime: concept.updatedAt,
      locale: resolvedLocale === "en" ? "en_US" : "tr_TR",
      siteName: resolvedLocale === "en" ? "Turkish Dictionary" : "Türkçe Sözlük",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function ConceptDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  setRequestLocale(resolvedLocale);

  const decodedSlug = safeDecodeSlug(slug);
  const [t, concept] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: "Concepts" }),
    getPublishedConceptPageBySlug(decodedSlug),
  ]);

  if (!concept) {
    notFound();
  }

  const title =
    resolvedLocale === "en" && concept.titleEn ? concept.titleEn : concept.titleTr;
  const summary =
    resolvedLocale === "en" && concept.summaryEn
      ? concept.summaryEn
      : concept.summaryTr;
  const intro =
    resolvedLocale === "en" && concept.introEn ? concept.introEn : concept.introTr;
  const canonicalUrl = getConceptCanonicalUrl(concept.slug, resolvedLocale);
  const allWords = concept.sections.flatMap((section) => section.words);

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description: summary,
    url: canonicalUrl,
    inLanguage: resolvedLocale,
    datePublished: concept.publishedAt ?? undefined,
    dateModified: concept.updatedAt,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: allWords.length,
      itemListElement: allWords.slice(0, 50).map((entry, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: entry.name,
        url: getWordCanonicalUrl(entry.name, resolvedLocale),
      })),
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: resolvedLocale === "en" ? "Home" : "Ana Sayfa",
        item: getStaticRouteCanonicalUrl("/", resolvedLocale),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: t("hub.title"),
        item: getStaticRouteCanonicalUrl("/concepts", resolvedLocale),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: title,
        item: canonicalUrl,
      },
    ],
  };

  const faqJsonLd =
    concept.faqJson.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: concept.faqJson.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.answer,
            },
          })),
        }
      : null;

  const formattedUpdated = new Intl.DateTimeFormat(
    resolvedLocale === "en" ? "en-US" : "tr-TR",
    { dateStyle: "medium" },
  ).format(new Date(concept.updatedAt));

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}

      <nav
        aria-label={t("detail.breadcrumbs")}
        className="mb-5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-primary">
          {resolvedLocale === "en" ? "Home" : "Ana Sayfa"}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link href="/concepts" className="hover:text-primary">
          {t("hub.title")}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate font-medium text-foreground">{title}</span>
      </nav>

      <header className="rounded-md border border-border bg-background/40 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-1 font-medium text-primary">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("hub.badge")}</span>
          </span>
          <span className="rounded-md border border-border/70 bg-background/60 px-2.5 py-1 text-muted-foreground">
            {t("hub.wordCount", { count: concept.wordCount })}
          </span>
          <span className="rounded-md border border-border/70 bg-background/60 px-2.5 py-1 text-muted-foreground">
            {t("detail.updatedOn", { date: formattedUpdated })}
          </span>
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>

        <div className="mt-4 max-w-3xl space-y-3 text-base leading-relaxed text-foreground/90">
          {intro
            .split(/\n+/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
            .map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
        </div>

        {concept.sections.length > 1 ? (
          <div className="mt-6 border-t border-border/70 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("detail.jumpToSection")}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {concept.sections.map((section, idx) => {
                const anchorId = `section-${idx + 1}-${slugifyTurkishConcept(section.titleTr)}`;
                return (
                  <a
                    key={anchorId}
                    href={`#${anchorId}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{section.titleTr}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      ({section.words.length})
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        ) : null}
      </header>

      <div className="mt-8 space-y-8">
        {concept.sections.map((section, idx) => {
          const anchorId = `section-${idx + 1}-${slugifyTurkishConcept(section.titleTr)}`;
          return (
            <section
              key={anchorId}
              id={anchorId}
              aria-labelledby={`${anchorId}-heading`}
              className="scroll-mt-24 rounded-md border border-border bg-background/40 p-5 sm:p-7"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/70 pb-3">
                <h2
                  id={`${anchorId}-heading`}
                  className="flex items-center gap-2 text-xl font-semibold text-foreground"
                >
                  <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span>{section.titleTr}</span>
                </h2>
                <span className="font-mono text-xs text-muted-foreground">
                  {t("hub.wordCount", { count: section.words.length })}
                </span>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {section.words.map((entry) => {
                  const origin =
                    resolvedLocale === "en"
                      ? entry.originLanguageEn || entry.originLanguageTr
                      : entry.originLanguageTr;

                  return (
                    <article
                      key={entry.wordId}
                      className="flex flex-col justify-between rounded-md border border-border/70 bg-background/50 p-4 transition-colors hover:border-primary/40"
                    >
                      <div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-lg font-semibold text-foreground">
                            <Link
                              href={getWordRoute(entry.name)}
                              lang="tr"
                              className="hover:text-primary hover:underline underline-offset-4"
                            >
                              {entry.name}
                            </Link>
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            {entry.partOfSpeech ? (
                              <span className="rounded-md bg-muted/60 px-2 py-0.5 font-mono">
                                {entry.partOfSpeech}
                              </span>
                            ) : null}
                            {origin ? (
                              <span className="rounded-md bg-primary/10 px-2 py-0.5 text-primary">
                                {origin}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {entry.firstMeaning ? (
                          <p lang="tr" className="mt-2 text-sm leading-relaxed text-foreground/90">
                            {entry.firstMeaning}
                          </p>
                        ) : null}

                        {entry.noteTr ? (
                          <p lang="tr" className="mt-2 border-l-2 border-primary/50 pl-2.5 text-xs leading-relaxed text-muted-foreground">
                            {entry.noteTr}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3 pt-2">
                        <Link
                          href={getWordRoute(entry.name)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-4"
                        >
                          <span>{t("detail.inspectWord")}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {concept.faqJson.length > 0 ? (
        <section
          aria-labelledby="concept-faq-heading"
          className="mt-8 rounded-md border border-border bg-background/40 p-6 sm:p-7"
        >
          <h2
            id="concept-faq-heading"
            className="flex items-center gap-2 text-xl font-semibold text-foreground"
          >
            <HelpCircle className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{t("detail.faqTitle")}</span>
          </h2>
          <dl className="mt-4 divide-y divide-border/70">
            {concept.faqJson.map((faq, index) => (
              <div key={index} className="py-4 first:pt-0 last:pb-0">
                <dt className="text-base font-medium text-foreground">{faq.question}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {concept.relatedConcepts.length > 0 ? (
        <section
          aria-labelledby="related-concepts-heading"
          className="mt-8 rounded-md border border-border bg-background/40 p-6 sm:p-7"
        >
          <h2 id="related-concepts-heading" className="text-lg font-semibold text-foreground">
            {t("detail.relatedTitle")}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {concept.relatedConcepts.map((related) => (
              <Link
                key={related.slug}
                href={{ pathname: "/concepts/[slug]", params: { slug: related.slug } }}
                className="flex flex-col justify-between rounded-md border border-border/70 bg-background/50 p-4 transition-colors hover:border-primary/40"
              >
                <div>
                  <span className="text-xs font-medium text-primary">
                    {t("hub.wordCount", { count: related.wordCount })}
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-foreground">
                    {resolvedLocale === "en" && related.titleEn
                      ? related.titleEn
                      : related.titleTr}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {related.summaryTr}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-8">
        <Link
          href="/concepts"
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background/40 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t("detail.backToHub")}</span>
        </Link>
      </div>
    </div>
  );
}
