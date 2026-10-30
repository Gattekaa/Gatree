"use client";

import { ProductCardView } from "@/components/shared/product-card";
import { getLinkButtonStyle } from "@/lib/link-style";
import type { LinkStyleConfig } from "@/types";
import type { Link } from "@prisma/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { merchantName, type ProductConfig } from "@/lib/affiliate-product";
import type { ProductLayout } from "@/lib/product-layout";

export default function ProductCard({
  link,
  product,
  translations,
  defaultStyle,
  radius,
  layout = "list",
}: {
  link: Link;
  defaultStyle: LinkStyleConfig;
  radius: string;
  product: ProductConfig;
  translations: Dictionary["public"]["shopee"];
  layout?: ProductLayout;
}) {
  return (
    <ProductCardView
      title={link.label}
      merchant={merchantName[product.merchant]}
      images={product.images}
      href={`/api/click/${link.id}`}
      layout={layout}
      labels={translations}
      buttonStyle={getLinkButtonStyle(link, defaultStyle, radius)}
    />
  );
}
