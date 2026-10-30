import {
  extractShopeeMetadata,
  normalizeShopeeUrl,
  normalizeShopeeImage,
  nestedShopeeProductUrl,
  shopeeProductIdentity,
  SHOPEE_HOSTS,
  SHOPEE_IMAGE_HOSTS,
  type ShopeeProductMetadata,
} from "@/lib/shopee";
import { safeMerchantFetch } from "@/lib/safe-merchant-fetch";
import { lookupShopeeAffiliateProduct } from "@/lib/shopee-affiliate";

type Fetcher = typeof safeMerchantFetch;
export async function importShopeeProduct(
  input: string,
  fetcher: Fetcher = safeMerchantFetch,
  findProduct: typeof lookupShopeeAffiliateProduct = lookupShopeeAffiliateProduct,
): Promise<ShopeeProductMetadata> {
  const sourceUrl = normalizeShopeeUrl(input);
  if (!sourceUrl) throw new Error("INVALID_URL");
  const deadline = Date.now() + 12000;
  let current = new URL(sourceUrl);
  let identity = shopeeProductIdentity(sourceUrl);
  let metadata = extractShopeeMetadata(
    nestedShopeeProductUrl(current) || current,
    "",
  );
  for (
    let redirects = 0;
    redirects < 5 && (!metadata.title || !metadata.images.length);
    redirects++
  ) {
    let response;
    try {
      response = await fetcher(current, SHOPEE_HOSTS, deadline);
    } catch {
      break;
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.headers.location) break;
      const destination = new URL(response.headers.location, current);
      if (!normalizeShopeeUrl(destination.href))
        throw new Error("INVALID_REDIRECT");
      current = destination;
      identity = shopeeProductIdentity(current.href) || identity;
      const fallback = extractShopeeMetadata(current, "");
      metadata = {
        title: fallback.title || metadata.title,
        images: [...new Set([...metadata.images, ...fallback.images])].slice(
          0,
          8,
        ),
      };
      continue;
    }
    if (response.status === 200) {
      const found = extractShopeeMetadata(current, response.body);
      metadata = {
        title: found.title || metadata.title,
        images: [...new Set([...found.images, ...metadata.images])].slice(0, 8),
      };
    }
    if (!metadata.images.length) {
      const nested = nestedShopeeProductUrl(current);
      if (nested) {
        current = nested;
        identity = shopeeProductIdentity(current.href) || identity;
        continue;
      }
    }
    break;
  }
  if (!metadata.images.length && identity) {
    const product = await findProduct(identity);
    metadata = {
      title: product.title || metadata.title,
      images: product.images,
    };
  }
  const images = (
    await Promise.all(
      metadata.images.map(async (image) => {
        try {
          let currentImage = new URL(image);
          for (let redirects = 0; redirects < 3; redirects++) {
            const response = await fetcher(
              currentImage,
              SHOPEE_IMAGE_HOSTS,
              Math.max(deadline, Date.now() + 2000),
              "HEAD",
            );
            if (
              [301, 302, 303, 307, 308].includes(response.status) &&
              response.headers.location
            ) {
              const destination = normalizeShopeeImage(
                new URL(response.headers.location, currentImage).href,
              );
              if (!destination) return null;
              currentImage = new URL(destination);
              continue;
            }
            return response.status === 200 &&
              /^image\/(?:jpeg|png|webp|avif)(?:;|$)/i.test(
                response.headers["content-type"] || "",
              ) &&
              Number(response.headers["content-length"] || 0) <=
                10 * 1024 * 1024
              ? currentImage.href
              : null;
          }
          return null;
        } catch {
          return null;
        }
      }),
    )
  ).filter((image): image is string => image !== null);
  if (!images.length) throw new Error("IMAGE_UNAVAILABLE");
  return { sourceUrl, title: metadata.title, images: [...new Set(images)] };
}
