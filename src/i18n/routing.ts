import { taskPathnames } from "./task-pathnames";
import { defineRouting } from 'next-intl/routing';
import { createNavigation } from 'next-intl/navigation';
import { locales, pathnames } from './pathnames';

export const routing = defineRouting({
  locales: [...locales],
  defaultLocale: 'tr',
  alternateLinks: false,
  localePrefix: {
    mode: 'always',
    prefixes: {
      'en': '/en',
      'tr': '/tr',
    },
  },
  pathnames: {
    ...taskPathnames,
    // If all locales use the same pathname, a
    // single external path can be provided.
    "/": "/",
    "/ui-stress/requests": "/ui-stress/requests",

    // If locales use different paths, you can
    // specify each external path per locale.
    "/signin": {
      "en": "/signin",
      "tr": "/giris-yap",
    },
    "/word-list": {
      "en": "/word-list",
      "tr": "/kelime-listesi",
    },
    "/words": {
      "en": "/words",
      "tr": "/kelimeler",
    },
    "/words/[letter]": {
      "en": "/words/[letter]",
      "tr": "/kelimeler/[letter]",
    },
    "/word-builder": pathnames["/word-builder"],
    "/saved-words": {
      "en": "/saved-words",
      "tr": "/kaydedilen-kelimeler",
    },
    "/contribute-word": {
      "en": "/contribute-word",
      "tr": "/kelime-katkisi",
    },
    "/donate": {
      "en": "/donate",
      "tr": "/destek-ol",
    },
    "/dashboard": {
      "en": "/dashboard",
      "tr": "/panel",
    },
    "/dashboard/word-list": {
      "en": "/dashboard/word-list",
      "tr": "/panel/kelimeler",
    },
    "/dashboard/create-word": {
      "en": "/dashboard/create-word",
      "tr": "/panel/kelime-ekle",
    },
    "/dashboard/user-list": {
      "en": "/dashboard/user-list",
      "tr": "/panel/kullanicilar",
    },
    "/dashboard/content-quality": {
      en: "/dashboard/content-quality",
      tr: "/panel/icerik-kalitesi",
    },
    "/dashboard/history": {
      en: "/dashboard/history",
      tr: "/panel/islem-gecmisi",
    },
    "/dashboard/search-gaps": {
      en: "/dashboard/search-gaps",
      tr: "/panel/sonucsuz-aramalar",
    },
    "/dashboard/search-history": {
      "en": "/dashboard/search-history",
      "tr": "/panel/arama-gecmisi",
    },
    "/dashboard/dynamic-parameters": {
      "en": "/dashboard/dynamic-parameters",
      "tr": "/panel/dinamik-parametreler",
    },
    "/dashboard/dynamic-parameters/word-attributes": {
      "en": "/dashboard/dynamic-parameters/word-attributes",
      "tr": "/panel/dinamik-parametreler/kelime-ozellikleri",
    },
    "/dashboard/dynamic-parameters/meaning-attributes": {
      "en": "/dashboard/dynamic-parameters/meaning-attributes",
      "tr": "/panel/dinamik-parametreler/anlam-ozellikleri",
    },
    "/dashboard/dynamic-parameters/authors": {
      "en": "/dashboard/dynamic-parameters/authors",
      "tr": "/panel/dinamik-parametreler/yazarlar",
    },
    "/dashboard/dynamic-parameters/part-of-speech": {
      "en": "/dashboard/dynamic-parameters/part-of-speech",
      "tr": "/panel/dinamik-parametreler/kelime-turu",
    },
    "/dashboard/dynamic-parameters/languages": {
      "en": "/dashboard/dynamic-parameters/languages",
      "tr": "/panel/dinamik-parametreler/diller",
    },
    "/dashboard/dynamic-parameters/roots": {
      "en": "/dashboard/dynamic-parameters/roots",
      "tr": "/panel/dinamik-parametreler/kökler",
    },
    "/dashboard/feedback": {
      "en": "/dashboard/feedback",
      "tr": "/panel/geri-bildirim",
    },
    "/search": {
      "en": "/search",
      "tr": "/arama",
    },
    "/search/[word]": {
      "en": "/search/[word]",
      "tr": "/arama/[word]",
    },
    "/profile/[id]": {
      "en": "/profile/[id]",
      "tr": "/profil/[id]",
    },
    "/complete-profile": {
      "en": "/complete-profile",
      "tr": "/profil-tamamla",
    },
    '/my-requests': {
      "en": "/my-requests",
      "tr": "/isteklerim",
    },
    '/my-requests/[id]': {
      "en": "/my-requests/[id]",
      "tr": "/isteklerim/[id]",
    },
    "/dashboard/requests": {
      "en": "/dashboard/requests",
      "tr": "/panel/istekler",
    },
    "/dashboard/requests/[id]": {
      "en": "/dashboard/requests/[id]",
      "tr": "/panel/istekler/[id]",
    },
    "/dashboard/word-relations": {
      "en": "/dashboard/word-relations",
      "tr": "/panel/kelime-ilişkileri",
    },
    "/search-history": {
      "en": "/search-history",
      "tr": "/arama-gecmisi",
    },
    "/announcements": {
      "en": "/announcements",
      "tr": "/duyurular",
    },
    "/announcements/[slug]": {
      "en": "/announcements/[slug]",
      "tr": "/duyurular/[slug]",
    },
    "/dashboard/announcements": {
      "en": "/dashboard/announcements",
      "tr": "/panel/duyurular",
    },
    "/dashboard/announcements/new": {
      "en": "/dashboard/announcements/new",
      "tr": "/panel/duyurular/yeni",
    },
    "/dashboard/announcements/[id]/edit": {
      "en": "/dashboard/announcements/[id]/edit",
      "tr": "/panel/duyurular/[id]/duzenle",
    },
    "/dashboard/daily-words": {
      "en": "/dashboard/daily-words",
      "tr": "/panel/gundelik-kelimeler",
    },
    "/dashboard/badges": {
      "en": "/dashboard/badges",
      "tr": "/panel/rozetler",
    },
    "/feedback": {
      "en": "/feedback",
      "tr": "/geri-bildirim",
    },
    "/feedback/new": {
      "en": "/feedback/new",
      "tr": "/geri-bildirim/yeni",
    },
    "/terms-of-service": {
      "en": "/terms-of-service",
      "tr": "/kullanim-sartlari",
    },
    "/privacy-policy": {
      "en": "/privacy-policy",
      "tr": "/gizlilik-politikasi",
    },
    "/pronunciation-voting": {
      "en": "/pronunciation-voting",
      "tr": "/telaffuz-oylama",
    },
    "/~offline": {
      "en": "/~offline",
      "tr": "/~çevrim-dışı",
    },
    "/offline-dictionary": {
      "en": "/offline-dictionary",
      "tr": "/çevrim-dışı-sözlük",
    },
    "/sik-yapilan-yanlislar": {
      "en": "/common-misspellings",
      "tr": "/sik-yapilan-yanlislar",
    },
    "/galati-meshur": {
      "en": "/galati-meshur",
      "tr": "/galati-meshur",
    },
    "/galati-meshur/[id]": {
      "en": "/galati-meshur/[id]",
      "tr": "/galati-meshur/[id]",
    },
    "/flashcard-game": {
      "en": "/flashcard-game",
      "tr": "/kelime-kartlari",
    },
    "/play": {
      "en": "/play",
      "tr": "/oyna",
    },
    "/play/flashcards": {
      "en": "/play/flashcards",
      "tr": "/oyna/kelime-kartlari",
    },
    "/play/word-matching": {
      "en": "/play/word-matching",
      "tr": "/oyna/kelime-eslestirme",
    },
    "/play/speed-round": {
      "en": "/play/speed-round",
      "tr": "/oyna/hizli-tur",
    },
    "/games": {
      "en": "/games",
      "tr": "/oyunlar",
    },
    "/word-matching": {
      "en": "/word-matching",
      "tr": "/kelime-eslestirme",
    },
    "/speed-round": {
      "en": "/speed-round",
      "tr": "/hizli-tur",
    },
    "/leaderboards": {
      "en": "/leaderboards",
      "tr": "/siralama-tablolari",
    },
    "/foreign-term-suggestions": {
      "en": "/foreign-term-suggestions",
      "tr": "/yabanci-kelimelere-karsiliklar",
    },
    "/dashboard/galatimeshur": {
      "en": "/dashboard/galatimeshur",
      "tr": "/panel/galatimeshur",
    },
    "/dashboard/misspellings": {
      "en": "/dashboard/misspellings",
      "tr": "/panel/yazim-yanlislari",
    },
    "/concepts": {
      "en": "/concepts",
      "tr": "/konular",
    },
    "/concepts/[slug]": {
      "en": "/concepts/[slug]",
      "tr": "/konular/[slug]",
    },
    "/dashboard/concepts": {
      "en": "/dashboard/concepts",
      "tr": "/panel/konular",
    },

  }

})


export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
