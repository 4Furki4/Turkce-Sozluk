import { getBaseUrl } from "@/src/lib/seo-utils";

const CONTENT_SIGNAL = "Content-Signal: ai-train=no, search=yes, ai-input=no";

const DISALLOWED_PATHS = [
  "/en/dashboard/",
  "/en/dashboard/*",
  "/tr/panel/",
  "/tr/panel/*",
  "/en/complete-profile",
  "/tr/profil-tamamla",
  "/en/saved-words",
  "/tr/kaydedilen-kelimeler",
  "/en/search-history",
  "/tr/arama-gecmisi",
  "/en/my-requests",
  "/tr/isteklerim",
  "/en/contribute-word",
  "/en/contribute-word/*",
  "/tr/kelime-katkisi",
  "/tr/kelime-katkisi/*",
  "/en/feedback/new",
  "/tr/geri-bildirim/yeni",
  "/en/foreign-term-suggestions/new",
  "/tr/yabanci-kelimelere-karsiliklar/yeni",
  "/en/signin",
  "/tr/giris-yap",
  "/api/",
  "/api/*",
] as const;

export function createRobotsTxt(): string {
  return [
    "User-Agent: *",
    "Allow: /",
    CONTENT_SIGNAL,
    ...DISALLOWED_PATHS.map((path) => `Disallow: ${path}`),
    "",
    "User-Agent: GPTBot",
    "Disallow: /",
    "",
    `Sitemap: ${getBaseUrl()}/sitemap.xml`,
    "",
  ].join("\n");
}
