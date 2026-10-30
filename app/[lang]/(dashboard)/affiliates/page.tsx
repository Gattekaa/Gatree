import { AffiliateWorkspace } from "@/components/affiliates/workspace";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { affiliateDraftSchema } from "@/lib/affiliate-product";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { redirect } from "next/navigation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const dict = await getDictionary(lang as Locale);
  return {
    title: dict.affiliates.title,
    robots: { index: false, follow: false },
  };
}
export default async function AffiliatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ capture?: string }>;
}) {
  const [{ lang }, query, session] = await Promise.all([
    params,
    searchParams,
    auth(),
  ]);
  if (!session?.user?.id) {
    const prefix = lang === "en" ? "/en" : "";
    const capture =
      query.capture && /^[0-9a-f-]{36}$/i.test(query.capture)
        ? `?capture=${query.capture}`
        : "";
    redirect(
      `${prefix}/login?callbackUrl=${encodeURIComponent(`${prefix}/affiliates${capture}`)}`,
    );
  }
  const [dict, trees, drafts] = await Promise.all([
    getDictionary(lang as Locale),
    db.tree.findMany({
      where: { userId: session.user.id },
      select: { id: true, title: true, slug: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.affiliateDraft.findMany({
      where: { userId: session.user.id, publishedAt: null },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  ]);
  const items = drafts.flatMap((draft) => {
    const parsed = affiliateDraftSchema.safeParse(draft.data);
    return parsed.success ? [{ id: draft.id, data: parsed.data }] : [];
  });
  return (
    <AffiliateWorkspace
      key={session.user.id}
      drafts={items}
      trees={trees}
      captureId={query.capture || null}
      translations={dict.affiliates}
      locale={lang}
    />
  );
}
