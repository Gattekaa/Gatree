import type { MetadataRoute } from "next";
import { LOCALES } from "./i18n/config";
import { getLanguageAlternates, getLocaleUrl } from "./i18n/metadata";
import { treeSlugSchema } from "./tree-slug";

export interface SitemapTree {
  slug: string;
  updatedAt: Date | string;
  status?: string;
}

export function buildSitemap(
  trees: readonly SitemapTree[],
): MetadataRoute.Sitemap {
  const publicTrees = trees.filter(
    (tree) =>
      (tree.status === undefined || tree.status === "ACTIVE") &&
      treeSlugSchema.safeParse(tree.slug).success,
  );
  const homePages: MetadataRoute.Sitemap = LOCALES.map((locale) => ({
    url: getLocaleUrl("/", locale),
    changeFrequency: "monthly",
    priority: 1,
    alternates: { languages: getLanguageAlternates("/") },
  }));
  const treePages: MetadataRoute.Sitemap = LOCALES.flatMap((locale) =>
    publicTrees.map((tree) => {
      const path = `/${encodeURIComponent(tree.slug)}`;
      return {
        url: getLocaleUrl(path, locale),
        lastModified: tree.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        alternates: { languages: getLanguageAlternates(path) },
      };
    }),
  );
  return [...homePages, ...treePages];
}
