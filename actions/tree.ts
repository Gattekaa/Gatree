"use server";

import type { ProductLayout } from "@/lib/product-layout";
import { updateTreeSchema } from "@/lib/validations";
import { treeAppearanceSchema } from "@/lib/tree-appearance";
import { isAuthError, requireUser } from "@/lib/auth-utils";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import type { BackgroundConfig, LinkStyleConfig } from "@/types";
import { revalidatePath } from "next/cache";

export async function createTree(data: { title: string; slug: string }) {
  const userResult = await requireUser();
  if (isAuthError(userResult)) return userResult;
  const userId = userResult;

  const { createTreeSchema } = await import("@/lib/validations");
  const parsed = createTreeSchema.safeParse(data);
  if (!parsed.success) {
    return { error: "errors.invalidData" };
  }

  const existing = await db.tree.findUnique({
    where: { slug: parsed.data.slug },
  });
  if (existing) return { error: "errors.slugUnavailable" };

  const tree = await db.tree
    .create({
      data: {
        title: parsed.data.title,
        slug: parsed.data.slug,
        userId: userId,
      },
    })
    .catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return { error: "errors.slugUnavailable" };
      throw error;
    });

  if ("error" in tree) return tree;
  revalidatePath("/dashboard");
  return tree;
}

export async function updateTree(
  treeId: string,
  data: {
    title?: string;
    description?: string | null;
    slug?: string;
    status?: "ACTIVE" | "INACTIVE";
  },
) {
  const userResult = await requireUser();
  if (isAuthError(userResult)) return userResult;
  const userId = userResult;

  const tree = await db.tree.findUnique({ where: { id: treeId } });
  if (!tree || tree.userId !== userId) return { error: "errors.notAuthorized" };

  const parsed = updateTreeSchema.safeParse(data);
  if (!parsed.success) return { error: "errors.invalidData" };

  if (parsed.data.slug && parsed.data.slug !== tree.slug) {
    const existing = await db.tree.findUnique({
      where: { slug: parsed.data.slug },
    });
    if (existing) return { error: "errors.slugUnavailable" };
  }

  const updated = await db.tree
    .update({
      where: { id: treeId },
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        slug: parsed.data.slug,
        status: parsed.data.status,
      },
    })
    .catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return { error: "errors.slugUnavailable" };
      throw error;
    });
  if ("error" in updated) return updated;

  revalidatePath("/dashboard");
  revalidatePath(`/editor/${updated.slug}`);
  revalidatePath(`/${tree.slug}`);
  revalidatePath(`/${updated.slug}`);
  return updated;
}

export async function updateTreeAppearance(
  treeId: string,
  data: {
    avatar?: string | null;
    background?: BackgroundConfig | null;
    linkStyle?: LinkStyleConfig | null;
    productLayout?: ProductLayout;
    theme?: string | null;
    fontFamily?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    socialIcons?: Array<{ platform: string; url: string }> | null;
  },
) {
  const userResult = await requireUser();
  if (isAuthError(userResult)) return userResult;
  const userId = userResult;

  const tree = await db.tree.findUnique({ where: { id: treeId } });
  if (!tree || tree.userId !== userId) return { error: "errors.notAuthorized" };

  const parsed = treeAppearanceSchema.safeParse(data);
  if (!parsed.success) return { error: "errors.invalidData" };
  const values = parsed.data;
  const updateData: Prisma.TreeUpdateInput = {
    avatar: values.avatar,
    background: values.background === null ? undefined : values.background,
    linkStyle: values.linkStyle === null ? undefined : values.linkStyle,
    productLayout: values.productLayout,
    theme: values.theme,
    fontFamily: values.fontFamily,
    seoTitle: values.seoTitle,
    seoDescription: values.seoDescription,
    socialIcons: values.socialIcons === null ? undefined : values.socialIcons,
  };

  const updated = await db.tree.update({
    where: { id: treeId },

    data: updateData,
  });

  revalidatePath(`/editor/${updated.slug}`);
  revalidatePath(`/${updated.slug}`);
  return updated;
}

export async function deleteTree(treeId: string) {
  const userResult = await requireUser();
  if (isAuthError(userResult)) return userResult;
  const userId = userResult;

  const tree = await db.tree.findUnique({ where: { id: treeId } });
  if (!tree || tree.userId !== userId) return { error: "errors.notAuthorized" };

  await db.tree.delete({ where: { id: treeId } });

  revalidatePath("/dashboard");
}

export async function checkSlugAvailability(slug: string): Promise<boolean> {
  if (!slug || slug.length < 2) return false;

  const userResult = await requireUser();
  if (isAuthError(userResult)) return false;

  const existing = await db.tree.findUnique({ where: { slug } });
  return !existing;
}
