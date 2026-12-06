import { db } from "@/lib/db";
import { buildSitemap } from "@/lib/seo-sitemap";
import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const trees = await db.tree.findMany({
    where: { status: "ACTIVE" },
    select: { slug: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  return buildSitemap(trees);
}
