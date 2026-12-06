import type { Metadata } from "next";
import type { Locale } from "./config";
import { DEFAULT_LOCALE, LOCALES } from "./config";

export function getLocaleUrl(path: string, locale: Locale): string {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const route = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
  const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
  return new URL(
    `${baseUrl}${prefix}${route ? `/${route}` : prefix ? "" : "/"}`,
  ).href;
}

export function getLanguageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(
      LOCALES.map((locale) => [locale, getLocaleUrl(path, locale)]),
    ),
    "x-default": getLocaleUrl(path, DEFAULT_LOCALE),
  };
}

export function generateLocaleMetadata(
  locale: Locale,
  path: string,
  translations: { title: string; description: string },
): Metadata {
  const canonical = getLocaleUrl(path, locale);

  return {
    title: translations.title,
    description: translations.description,
    alternates: {
      canonical,
      languages: getLanguageAlternates(path),
    },
    openGraph: {
      type: "website",
      siteName: "Gatree",
      title: translations.title,
      description: translations.description,
      url: canonical,
      locale: locale === "pt-BR" ? "pt_BR" : "en_US",
      alternateLocale: locale === "pt-BR" ? ["en_US"] : ["pt_BR"],
    },
    twitter: {
      card: "summary",
      title: translations.title,
      description: translations.description,
    },
  };
}
