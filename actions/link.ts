"use server";

import {
  createLinkInputSchema,
  updateLinkInputSchema,
  linkBooleanSchema,
} from "@/lib/link-input";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { serverLinkSchema } from "@/lib/validations";
import { Prisma, type LinkType } from "@prisma/client";
import type { ProductConfig } from "@/lib/affiliate-product";
import type { InstagramDisplayConfig } from "@/lib/instagram";
import { revalidatePath } from "next/cache";

export async function createLink(
  treeId: string,
  data: {
    label: string;
    url: string;
    icon?: string | null;
    type?: LinkType;
    bgColor?: string | null;
    textColor?: string | null;
    thumbnail?: string | null;
    instagramConfig?: InstagramDisplayConfig | null;
    productConfig?: ProductConfig | null;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
  },
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const tree = await db.tree.findUnique({ where: { id: treeId } });
  if (!tree || tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  const input = createLinkInputSchema.safeParse(data);
  if (!input.success) return { error: "errors.invalidData" };
  const values = input.data;

  const parsed = serverLinkSchema.safeParse({
    label: values.label,
    url: values.url,
    icon: values.icon,
    type: values.type || "LINK",
    instagramConfig: values.instagramConfig,
    productConfig: values.productConfig,
  });
  if (!parsed.success) {
    return { error: "errors.invalidData" };
  }

  if (values.scheduledStart && values.scheduledEnd) {
    const start = new Date(values.scheduledStart);
    const end = new Date(values.scheduledEnd);
    if (end <= start) {
      return { error: "errors.endDateAfterStart" };
    }
  }

  const maxPosition = await db.link.aggregate({
    where: { treeId },
    _max: { position: true },
  });
  const nextPosition = (maxPosition._max.position ?? -1) + 1;

  const link = await db.link.create({
    data: {
      treeId,
      label: parsed.data.label,
      url: parsed.data.url,
      icon: parsed.data.icon || null,
      type: parsed.data.type,
      position: nextPosition,
      bgColor: values.bgColor ?? null,
      textColor: values.textColor ?? null,
      thumbnail:
        parsed.data.productConfig?.images[0] || values.thumbnail || null,
      productConfig: parsed.data.productConfig ?? Prisma.DbNull,
      instagramConfig: parsed.data.instagramConfig ?? Prisma.DbNull,
      scheduledStart: values.scheduledStart
        ? new Date(values.scheduledStart)
        : null,
      scheduledEnd: values.scheduledEnd ? new Date(values.scheduledEnd) : null,
    },
  });

  revalidatePath(`/editor/${tree.slug}`);
  revalidatePath(`/${tree.slug}`);
  return link;
}

export async function updateLink(
  linkId: string,
  data: {
    label?: string;
    url?: string;
    icon?: string | null;
    type?: LinkType;
    enabled?: boolean;
    bgColor?: string | null;
    textColor?: string | null;
    thumbnail?: string | null;
    instagramConfig?: InstagramDisplayConfig | null;
    productConfig?: ProductConfig | null;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
  },
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const link = await db.link.findUnique({
    where: { id: linkId },
    include: { tree: true },
  });
  if (!link || link.tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  const input = updateLinkInputSchema.safeParse(data);
  if (!input.success) return { error: "errors.invalidData" };
  const values = input.data;

  const parsed = serverLinkSchema.safeParse({
    label: values.label ?? link.label,
    url: values.url ?? link.url,
    icon: values.icon !== undefined ? values.icon : link.icon,
    type: values.type ?? link.type,
    instagramConfig:
      values.instagramConfig !== undefined
        ? values.instagramConfig
        : link.instagramConfig,
    productConfig:
      values.productConfig !== undefined
        ? values.productConfig
        : link.productConfig,
  });
  if (!parsed.success) return { error: "errors.invalidData" };

  const effectiveStart =
    values.scheduledStart !== undefined
      ? values.scheduledStart
      : link.scheduledStart
        ? link.scheduledStart.toISOString()
        : null;
  const effectiveEnd =
    values.scheduledEnd !== undefined
      ? values.scheduledEnd
      : link.scheduledEnd
        ? link.scheduledEnd.toISOString()
        : null;
  if (effectiveStart && effectiveEnd) {
    const start = new Date(effectiveStart);
    const end = new Date(effectiveEnd);
    if (end <= start) {
      return { error: "errors.endDateAfterStart" };
    }
  }

  const prismaData: Prisma.LinkUpdateInput = {
    label: values.label,
    url: parsed.data.url,
    icon: values.icon,
    type: values.type,
    enabled: values.enabled,
    thumbnail: values.thumbnail,
    bgColor: values.bgColor,
    textColor: values.textColor,
  };
  if (values.productConfig !== undefined) {
    prismaData.productConfig = parsed.data.productConfig ?? Prisma.DbNull;
    if (parsed.data.productConfig)
      prismaData.thumbnail = parsed.data.productConfig.images[0];
  }
  if (values.instagramConfig !== undefined)
    prismaData.instagramConfig = parsed.data.instagramConfig ?? Prisma.DbNull;
  if (values.scheduledStart !== undefined) {
    prismaData.scheduledStart = values.scheduledStart
      ? new Date(values.scheduledStart)
      : null;
  }
  if (values.scheduledEnd !== undefined) {
    prismaData.scheduledEnd = values.scheduledEnd
      ? new Date(values.scheduledEnd)
      : null;
  }

  const updated = await db.link.update({
    where: { id: linkId },
    data: prismaData,
  });

  revalidatePath(`/editor/${link.tree.slug}`);
  revalidatePath(`/${link.tree.slug}`);
  return updated;
}

export async function deleteLink(linkId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const link = await db.link.findUnique({
    where: { id: linkId },
    include: { tree: true },
  });
  if (!link || link.tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  await db.link.delete({ where: { id: linkId } });

  revalidatePath(`/editor/${link.tree.slug}`);
  revalidatePath(`/${link.tree.slug}`);
}

export async function reorderLinks(treeId: string, orderedIds: string[]) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const tree = await db.tree.findUnique({ where: { id: treeId } });
  if (!tree || tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  const existingLinks = await db.link.findMany({
    where: { treeId, id: { in: orderedIds } },
    select: { id: true },
  });
  if (existingLinks.length !== orderedIds.length) {
    return { error: "errors.invalidIds" };
  }

  if (new Set(orderedIds).size !== orderedIds.length) {
    return { error: "errors.duplicateIds" };
  }

  await db.$transaction(
    orderedIds.map((id, index) =>
      db.link.update({
        where: { id },
        data: { position: index },
      }),
    ),
  );

  revalidatePath(`/editor/${tree.slug}`);
  revalidatePath(`/${tree.slug}`);
}

export async function toggleLink(linkId: string, enabled: boolean) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const parsed = linkBooleanSchema.safeParse(enabled);
  if (!parsed.success) return { error: "errors.invalidData" };

  const link = await db.link.findUnique({
    where: { id: linkId },
    include: { tree: true },
  });
  if (!link || link.tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  const updated = await db.link.update({
    where: { id: linkId },
    data: { enabled: parsed.data },
  });

  revalidatePath(`/editor/${link.tree.slug}`);
  revalidatePath(`/${link.tree.slug}`);
  return updated;
}

export async function toggleLinkPriority(linkId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const link = await db.link.findUnique({
    where: { id: linkId },
    include: { tree: true },
  });
  if (!link || link.tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  if (link.priority) {
    await db.link.update({
      where: { id: linkId },
      data: { priority: false },
    });
  } else {
    await db.link.updateMany({
      where: { treeId: link.treeId, priority: true },
      data: { priority: false },
    });
    await db.link.update({
      where: { id: linkId },
      data: { priority: true },
    });
  }

  revalidatePath(`/editor/${link.tree.slug}`);
  revalidatePath(`/${link.tree.slug}`);
}

export async function setPriorityLink(linkId: string, priority: boolean) {
  const session = await auth();
  if (!session?.user?.id) return { error: "errors.notAuthenticated" };

  const parsed = linkBooleanSchema.safeParse(priority);
  if (!parsed.success) return { error: "errors.invalidData" };

  const link = await db.link.findUnique({
    where: { id: linkId },
    include: { tree: true },
  });
  if (!link || link.tree.userId !== session.user.id)
    return { error: "errors.notAuthorized" };

  if (parsed.data) {
    await db.link.updateMany({
      where: { treeId: link.treeId, priority: true },
      data: { priority: false },
    });
  }

  const updated = await db.link.update({
    where: { id: linkId },
    data: { priority: parsed.data },
  });

  revalidatePath(`/editor/${link.tree.slug}`);
  revalidatePath(`/${link.tree.slug}`);
  return updated;
}
