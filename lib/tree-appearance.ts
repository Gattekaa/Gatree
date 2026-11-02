import { z } from "zod";
import { cssColorSchema } from "./link-appearance";
import { productLayoutSchema } from "./product-layout";
import { normalizeSocialUrl } from "./social-platforms";

// Accept the public URLs returned by storage, including local development uploads.
export const imageLocationSchema = z
  .string()
  .max(4096)
  .refine((value) => {
    if (
      /^\/uploads\/[a-zA-Z0-9/_-]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(value)
    )
      return true;
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Invalid image URL");

const gradientSchema = z
  .string()
  .min(1)
  .max(2048)
  .refine(
    (value) =>
      /^(?:repeating-)?(?:linear|radial|conic)-gradient\(.+\)$/.test(value) &&
      !/url\s*\(|[;{}]/i.test(value),
    "Invalid gradient",
  );
const baseSchema = z.union([cssColorSchema, gradientSchema]);

export const backgroundSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("solid"), value: cssColorSchema }).strict(),
  z.object({ type: z.literal("gradient"), value: gradientSchema }).strict(),
  z.object({ type: z.literal("image"), value: imageLocationSchema }).strict(),
  z
    .object({
      type: z.literal("animated"),
      value: z.enum([
        "dots",
        "particles",
        "waves",
        "aurora",
        "fireflies",
        "rain",
        "stars",
        "gradient-flow",
        "bubbles",
        "snow",
        "matrix",
        "confetti",
        "smoke",
      ]),
      config: z.object({ base: baseSchema.optional() }).strict().optional(),
    })
    .strict(),
]);

export const treeLinkStyleSchema = z
  .object({
    variant: z.enum(["filled", "outlined", "brutal"]),
    radius: z.enum(["sharp", "rounded", "pill"]),
    bgColor: cssColorSchema,
    textColor: cssColorSchema,
    shadowColor: cssColorSchema.optional(),
  })
  .strict();

const socialIconSchema = z
  .object({
    platform: z.string().max(50),
    url: z.string().max(500),
  })
  .strict()
  .refine(
    (icon) => normalizeSocialUrl(icon.platform, icon.url) !== null,
    "Invalid social URL",
  )
  .transform((icon) => ({
    ...icon,
    url: normalizeSocialUrl(icon.platform, icon.url)!,
  }));

export const treeAppearanceSchema = z
  .object({
    avatar: imageLocationSchema.nullable().optional(),
    background: backgroundSchema.nullable().optional(),
    linkStyle: treeLinkStyleSchema.nullable().optional(),
    productLayout: productLayoutSchema.optional(),
    theme: z.string().max(100).nullable().optional(),
    fontFamily: z.string().max(100).nullable().optional(),
    seoTitle: z.string().max(60).nullable().optional(),
    seoDescription: z.string().max(160).nullable().optional(),
    socialIcons: z.array(socialIconSchema).max(20).nullable().optional(),
  })
  .strict();
