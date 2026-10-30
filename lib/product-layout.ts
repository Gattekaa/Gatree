import { z } from "zod";
import { getProductConfig, normalizeMerchantUrl } from "./affiliate-product";

export const PRODUCT_LAYOUTS = ["list", "grid", "compact"] as const;
export const productLayoutSchema = z.enum(PRODUCT_LAYOUTS);
export type ProductLayout = z.infer<typeof productLayoutSchema>;
export function getProductLayout(value: unknown): ProductLayout {
  const parsed = productLayoutSchema.safeParse(value);
  return parsed.success ? parsed.data : "list";
}
export function getLinkProduct(link: {
  type: string;
  url: string;
  productConfig: unknown;
}) {
  if (link.type !== "LINK") return null;
  const product = getProductConfig(link.productConfig);
  return product && normalizeMerchantUrl(link.url, product.merchant)
    ? product
    : null;
}
