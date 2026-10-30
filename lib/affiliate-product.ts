import { z } from "zod";
import {
  normalizeShopeeImage,
  normalizeShopeeUrl,
  shopeeProductIdentity,
  shopeeProductSchema,
} from "./shopee";

export const SHEIN_HOSTS = [
  "shein.com",
  "www.shein.com",
  "br.shein.com",
  "m.shein.com",
  "onelink.shein.com",
  "shein.top",
] as const;
export const SHEIN_IMAGE_HOSTS = [
  "img.ltwebstatic.com",
  "img.shein.com",
  "img1.shein.com",
  "img2.shein.com",
] as const;
export type Merchant = "shopee" | "shein";
export const merchantName = { shopee: "Shopee", shein: "SHEIN" };
export function normalizeMerchantUrl(
  value: string,
  merchant: Merchant,
): string | null {
  if (merchant === "shopee") return normalizeShopeeUrl(value);
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      value.length <= 4096 &&
      SHEIN_HOSTS.some((host) => host === url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function normalizeMerchantImage(
  value: string,
  merchant: Merchant,
): string | null {
  if (merchant === "shopee") return normalizeShopeeImage(value);
  try {
    const url = new URL(value.startsWith("//") ? `https:${value}` : value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      value.length > 2048 ||
      !SHEIN_IMAGE_HOSTS.some((host) => host === url.hostname) ||
      !/\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname)
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export function isProductPage(url: string, merchant: Merchant) {
  if (!normalizeMerchantUrl(url, merchant)) return false;
  return merchant === "shopee"
    ? !!shopeeProductIdentity(url)
    : /-p-\d+\.html(?:$|\/)|\/p\/\d+(?:\/|$)/i.test(new URL(url).pathname);
}
const captureBase = z
  .object({
    version: z.literal(1),
    merchant: z.enum(["shopee", "shein"]),
    sourceUrl: z.string().max(4096),
    title: z.string().trim().min(1).max(100),
    images: z.array(z.string().max(2048)).min(1).max(8),
  })
  .strict();
export const productCaptureSchema = captureBase.superRefine((data, ctx) => {
  if (!isProductPage(data.sourceUrl, data.merchant))
    ctx.addIssue({
      code: "custom",
      path: ["sourceUrl"],
      message: "INVALID_SOURCE",
    });
  for (const image of data.images)
    if (!normalizeMerchantImage(image, data.merchant))
      ctx.addIssue({
        code: "custom",
        path: ["images"],
        message: "INVALID_IMAGE",
      });
  if (new Set(data.images).size !== data.images.length)
    ctx.addIssue({
      code: "custom",
      path: ["images"],
      message: "DUPLICATE_IMAGE",
    });
});
export const affiliateDraftSchema = z
  .object({
    capture: productCaptureSchema,
    destinationUrl: z.string().max(4096),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!normalizeMerchantUrl(data.destinationUrl, data.capture.merchant))
      ctx.addIssue({
        code: "custom",
        path: ["destinationUrl"],
        message: "INVALID_DESTINATION",
      });
  });
export type ProductCapture = z.infer<typeof productCaptureSchema>;
export type AffiliateDraftData = z.infer<typeof affiliateDraftSchema>;

// Legacy Shopee rows remain valid; extension captures retain their source independently of the affiliate destination.
const capturedProductSchema = captureBase
  .omit({ version: true, title: true })
  .superRefine((data, ctx) => {
    if (
      !isProductPage(data.sourceUrl, data.merchant) ||
      data.images.some((image) => !normalizeMerchantImage(image, data.merchant))
    )
      ctx.addIssue({ code: "custom", message: "INVALID_PRODUCT" });
  });
export const productConfigSchema = z.union([
  shopeeProductSchema,
  capturedProductSchema,
]);
export type ProductConfig = z.infer<typeof productConfigSchema>;
export function getProductConfig(value: unknown): ProductConfig | null {
  const result = productConfigSchema.safeParse(value);
  return result.success ? result.data : null;
}
