import { PublicTree } from "@/components/public/public-tree";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { generateLocaleMetadata, getLocaleUrl } from "@/lib/i18n/metadata";
import { trackPageView } from "@/lib/tracking";
import { buildTreeSeo } from "@/lib/tree-seo";
import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

interface Props {
  params: Promise<{ slug: string; lang: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

// Share one request-scoped query between metadata and page rendering.
const getPublicTree = cache(async (slug: string) => {
  return db.tree.findUnique({
    where: { slug },
    include: {
      links: {
        where: {
          enabled: true,
          OR: [
            { scheduledStart: null },
            { scheduledStart: { lte: new Date() } },
          ],
          AND: [
            {
              OR: [
                { scheduledEnd: null },
                { scheduledEnd: { gt: new Date() } },
              ],
            },
          ],
        },
        orderBy: { position: "asc" },
      },
    },
  });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, lang } = await params;

  const dict = await getDictionary(lang as Locale);

  const tree = await getPublicTree(slug);

  if (!tree || tree.status === "INACTIVE") {
    return {
      title: dict.public.notFound,
      robots: { index: false, follow: false },
    };
  }

  const { title, description } = buildTreeSeo(tree, lang as Locale);

  const localeMetadata = generateLocaleMetadata(
    lang as Locale,
    `/${encodeURIComponent(slug)}`,
    {
      title,
      description,
    },
  );

  return {
    ...localeMetadata,
    title: { absolute: title },
    openGraph: {
      ...localeMetadata.openGraph,
      ...(tree.avatar && { images: [{ url: tree.avatar }] }),
    },
    twitter: {
      card: tree.avatar ? "summary_large_image" : "summary",
      title,
      description,
      ...(tree.avatar && { images: [tree.avatar] }),
    },
  };
}

export default async function PublicTreePage({ params, searchParams }: Props) {
  const { slug, lang } = await params;
  const query = await searchParams;

  const dict = await getDictionary(lang as Locale);

  const tree = await getPublicTree(slug);

  if (!tree) {
    notFound();
  }

  if (tree.status === "INACTIVE") {
    const session = await auth();
    const isOwner = session?.user?.id === tree.userId;

    if (!isOwner) {
      notFound();
    }
  }

  const headersList = await headers();
  const fetchDest = headersList.get("sec-fetch-dest");
  const isPreview = fetchDest === "iframe";

  if (!isPreview) {
    const utmSource =
      typeof query.utm_source === "string" ? query.utm_source : undefined;

    if (tree.status === "ACTIVE") {
      trackPageView(tree.id, headersList, { utm_source: utmSource }).catch(
        () => {},
      );
    }
  }

  const canonical = getLocaleUrl(
    `/${encodeURIComponent(slug)}`,
    lang as Locale,
  );
  const { description } = buildTreeSeo(tree, lang as Locale);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    name: tree.title,
    description,
    url: canonical,
    ...(tree.avatar && { image: tree.avatar }),
    mainEntity: {
      "@type": "Person",
      name: tree.title,
      url: canonical,
    },
  };

  return (
    <>
      <script
        nonce={headersList.get("x-nonce") || undefined}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <PublicTree tree={tree} translations={dict.public} />
    </>
  );
}
