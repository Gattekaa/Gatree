import { DEFAULT_LOCALE, type Locale } from "./config";

export function preferredLocale(acceptLanguage: string): Locale {
  const preferences = acceptLanguage
    .split(",")
    .map((entry) => {
      const [tag, ...parameters] = entry.trim().toLowerCase().split(";");
      const quality = parameters.find((part) => part.trim().startsWith("q="));
      return {
        tag: tag.trim(),
        quality: quality ? Number(quality.trim().slice(2)) : 1,
      };
    })
    .filter(
      ({ quality }) => Number.isFinite(quality) && quality > 0 && quality <= 1,
    )
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of preferences) {
    if (tag === "*") return DEFAULT_LOCALE;
    const language = tag.split("-")[0];
    if (language === "en") return "en";
    if (language === "pt") return "pt-BR";
  }
  return DEFAULT_LOCALE;
}
