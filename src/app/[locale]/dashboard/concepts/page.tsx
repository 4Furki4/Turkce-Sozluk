import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";

import DashboardUnauthorizedMessage from "@/src/_pages/dashboard/dashboard-unauthorized-login";
import { ConceptsDashboard } from "@/src/_pages/dashboard/concepts/concepts-dashboard";
import { auth } from "@/src/lib/auth";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Dashboard.concepts" });
  return {
    title: t("title"),
    robots: { index: false, follow: false },
  };
}

export default async function DashboardConceptsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.role !== "admin") {
    return <DashboardUnauthorizedMessage />;
  }

  return <ConceptsDashboard />;
}
