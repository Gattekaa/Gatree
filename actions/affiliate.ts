"use server";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  affiliateDraftSchema,
  type AffiliateDraftData,
} from "@/lib/affiliate-product";
import { createRateLimiter } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const uuid = z.string().uuid();
const limiter = createRateLimiter({
  namespace: "affiliate-draft",
  max: 30,
  windowMs: 60_000,
});
export async function saveAffiliateDraft(
  id: string,
  input: AffiliateDraftData,
  receiveOnly = false,
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "AUTH" };
  const parsed = affiliateDraftSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success)
    return { error: "INVALID" };
  if (!(await limiter.check(session.user.id)).success)
    return { error: "RATE_LIMITED" };
  const existing = await db.affiliateDraft.findUnique({ where: { id } });
  if (existing && (existing.userId !== session.user.id || existing.publishedAt))
    return { error: "UNAVAILABLE" };
  if (existing && receiveOnly) return { id };
  if (existing) {
    const saved = await db.affiliateDraft.updateMany({
      where: { id, userId: session.user.id, publishedAt: null },
      data: { data: parsed.data },
    });
    if (!saved.count) return { error: "UNAVAILABLE" };
  } else {
    if (
      (await db.affiliateDraft.count({
        where: { userId: session.user.id, publishedAt: null },
      })) >= 100
    )
      return { error: "LIMIT" };
    // Concurrent deliveries of the same capture must never create a second draft or overwrite another owner.
    await db.affiliateDraft.createMany({
      data: [{ id, userId: session.user.id, data: parsed.data }],
      skipDuplicates: true,
    });
    const saved = await db.affiliateDraft.findUnique({
      where: { id },
      select: { userId: true, publishedAt: true },
    });
    if (!saved || saved.userId !== session.user.id || saved.publishedAt)
      return { error: "UNAVAILABLE" };
  }
  revalidatePath("/affiliates");
  return { id };
}
export async function deleteAffiliateDraft(id: string) {
  const session = await auth();
  if (!session?.user?.id || !uuid.safeParse(id).success)
    return { error: "AUTH" };
  await db.affiliateDraft.deleteMany({
    where: { id, userId: session.user.id, publishedAt: null },
  });
  revalidatePath("/affiliates");
  return { success: true };
}
export async function publishAffiliateDraft(
  id: string,
  treeId: string,
  input: AffiliateDraftData,
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "AUTH" };
  const parsed = affiliateDraftSchema.safeParse(input);
  if (
    !uuid.safeParse(id).success ||
    !parsed.success ||
    typeof treeId !== "string"
  )
    return { error: "INVALID" };
  if (!(await limiter.check(session.user.id)).success)
    return { error: "RATE_LIMITED" };
  const tree = await db.tree.findFirst({
    where: { id: treeId, userId: session.user.id },
    select: { id: true, slug: true },
  });
  if (!tree) return { error: "TREE" };
  const data = parsed.data;
  const result = await db.$transaction(async (tx) => {
    const claimed = await tx.affiliateDraft.updateMany({
      where: { id, userId: session.user.id, publishedAt: null },
      data: { publishedAt: new Date(), data },
    });
    if (!claimed.count) return { error: "UNAVAILABLE" };
    const max = await tx.link.aggregate({
      where: { treeId },
      _max: { position: true },
    });
    const link = await tx.link.create({
      data: {
        treeId,
        label: data.capture.title,
        url: data.destinationUrl,
        type: "LINK",
        icon: "shopping-bag",
        position: (max._max.position ?? -1) + 1,
        thumbnail: data.capture.images[0],
        productConfig: {
          merchant: data.capture.merchant,
          sourceUrl: data.capture.sourceUrl,
          images: data.capture.images,
        },
      },
    });
    await tx.affiliateDraft.update({
      where: { id },
      data: { publishedLinkId: link.id },
    });
    return { linkId: link.id, slug: tree.slug };
  });
  revalidatePath("/affiliates");
  revalidatePath(`/editor/${tree.slug}`);
  revalidatePath(`/${tree.slug}`);
  return result;
}
