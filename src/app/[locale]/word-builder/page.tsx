import WordBuilder from "@/src/components/customs/word-builder";
import { NoScriptNotice } from "@/src/components/progressive-enhancement/no-script-notice";
import { getStaticRouteCanonicalUrl } from "@/src/lib/seo-utils";
import { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

type Props = {
  params: Promise<{
    locale: string;
  }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  const t = await getTranslations({ locale, namespace: "WordBuilder" });

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: {
      canonical: getStaticRouteCanonicalUrl("/word-builder", resolvedLocale),
    },
    openGraph: {
      title: t("metaTitle"),
      description: t("metaDescription"),
      type: "website",
    },
  };
}

export default async function WordBuilderPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <section className="w-full">
      <NoScriptNotice>
        {locale === "en"
          ? "JavaScript is required for the interactive word builder."
          : "Etkileşimli kelime oluşturucu için JavaScript gerekir."}
      </NoScriptNotice>
      <WordBuilder />
    </section>
  );
}
