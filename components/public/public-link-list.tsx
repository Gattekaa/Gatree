import type { Dictionary } from "@/lib/i18n/dictionaries";
import { getLinkProduct, type ProductLayout } from "@/lib/product-layout";
import type { LinkStyleConfig } from "@/types";
import type { Link } from "@prisma/client";
import { PublicLink } from "./public-link";

export function PublicLinkList({
  links,
  treeId,
  defaultStyle,
  radius,
  productLayout,
  translations,
}: {
  links: Link[];
  treeId: string;
  defaultStyle: LinkStyleConfig;
  radius: string;
  productLayout: ProductLayout;
  translations: {
    shopee: Dictionary["public"]["shopee"];
    instagram: Dictionary["public"]["instagram"];
  };
}) {
  return (
    <div
      data-product-layout={productLayout}
      className={
        productLayout === "grid"
          ? "grid grid-cols-2 items-stretch gap-3"
          : "flex flex-col gap-3"
      }
    >
      {links.map((link) => (
        <div
          key={link.id}
          className={`min-w-0 ${productLayout === "grid" && !getLinkProduct(link) ? "col-span-2" : ""}`}
        >
          <PublicLink
            link={link}
            treeId={treeId}
            defaultStyle={defaultStyle}
            radius={radius}
            productLayout={productLayout}
            instagramTranslations={translations.instagram}
            productTranslations={translations.shopee}
          />
        </div>
      ))}
    </div>
  );
}
