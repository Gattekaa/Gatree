import { z } from "zod";

export const SHOPEE_HOSTS = [
  "shopee.com.br",
  "www.shopee.com.br",
  "s.shopee.com.br",
  "shope.ee",
  "shp.ee",
  "br.shp.ee",
] as const;
export const SHOPEE_IMAGE_HOSTS = [
  "down-br.img.susercontent.com",
  "down-bs-br.img.susercontent.com",
  "down-tx-br.img.susercontent.com",
  "down-ws-br.img.susercontent.com",
  "cf.shopee.com.br",
] as const;

export function normalizeShopeeUrl(value: string): string | null {
  try {
    const input = value.trim();
    if (!input || input.length > 4096) return null;
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`,
    );
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !SHOPEE_HOSTS.some((host) => host === url.hostname)
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function normalizeShopeeImage(value: string): string | null {
  try {
    const url = new URL(value.startsWith("//") ? `https:${value}` : value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !SHOPEE_IMAGE_HOSTS.some((host) => host === url.hostname)
    )
      return null;
    const path = url.pathname.split("@")[0];
    if (
      !/^\/file\/[a-zA-Z0-9_-]{8,160}(?:\.(?:jpe?g|png|webp|avif))?$/.test(path)
    )
      return null;
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
}

function decodeHtml(value: string): string {
  return value.replace(
    /&(?:amp|quot|apos|lt|gt|#39|#\d+|#x[\da-f]+);/gi,
    (entity) => {
      const named: Record<string, string> = {
        "&amp;": "&",
        "&quot;": '"',
        "&apos;": "'",
        "&#39;": "'",
        "&lt;": "<",
        "&gt;": ">",
      };
      if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
      const code = entity.toLowerCase().startsWith("&#x")
        ? parseInt(entity.slice(3, -1), 16)
        : parseInt(entity.slice(2, -1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    },
  );
}

export function titleFromShopeeUrl(url: URL): string | null {
  const match = url.pathname.match(/^\/(.+)-i\.\d+\.\d+\/?$/);
  if (!match) return null;
  try {
    return (
      decodeURIComponent(match[1])
        .replace(/-/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100) || null
    );
  } catch {
    return null;
  }
}

export function nestedShopeeProductUrl(url: URL): URL | null {
  const nested = url.searchParams.get("origin_link");
  const value = nested && normalizeShopeeUrl(nested);
  return value ? new URL(value) : null;
}

export interface ShopeeProductIdentity {
  shopId: string;
  itemId: string;
}

export function shopeeProductIdentity(
  value: string,
): ShopeeProductIdentity | null {
  const normalized = normalizeShopeeUrl(value);
  if (!normalized) return null;
  let url = new URL(normalized);
  // Affiliate URLs can wrap a regular product URL without resolving over HTTP.
  for (let depth = 0; depth < 3; depth++) {
    if (["shopee.com.br", "www.shopee.com.br"].includes(url.hostname)) {
      const match =
        url.pathname.match(/-i\.(\d+)\.(\d+)\/?$/) ||
        url.pathname.match(/^\/product\/(\d+)\/(\d+)\/?$/);
      if (match && match.slice(1).every(isShopeeProductId)) {
        return {
          shopId: BigInt(match[1]).toString(),
          itemId: BigInt(match[2]).toString(),
        };
      }
    }
    const nested = nestedShopeeProductUrl(url);
    if (!nested) break;
    url = nested;
  }
  return null;
}

export function isShopeeProductId(value: string): boolean {
  return (
    /^\d{1,19}$/.test(value) &&
    BigInt(value) > BigInt(0) &&
    BigInt(value) <= BigInt("9223372036854775807")
  );
}

export function extractShopeeMetadata(url: URL, html: string) {
  let title: string | null = null;
  const images: string[] = [];
  function addImage(value: unknown) {
    if (typeof value !== "string") return;
    const image = normalizeShopeeImage(decodeHtml(value));
    if (image && !images.includes(image) && images.length < 8)
      images.push(image);
  }
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes: Record<string, string> = {};
    for (const attr of tag[0].matchAll(
      /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g,
    ))
      attributes[attr[1].toLowerCase()] = decodeHtml(
        attr[2] ?? attr[3] ?? attr[4],
      );
    const property = (
      attributes.property ||
      attributes.name ||
      ""
    ).toLowerCase();
    if (["og:title", "twitter:title"].includes(property) && !title)
      title = attributes.content || null;
    if (["og:image", "og:image:secure_url", "twitter:image"].includes(property))
      addImage(attributes.content);
  }
  function visit(value: unknown, depth = 0) {
    if (depth > 6 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.slice(0, 40).forEach((v) => visit(v, depth + 1));
      return;
    }
    const object = value as Record<string, unknown>;
    if (
      object["@type"] === "Product" ||
      (Array.isArray(object["@type"]) && object["@type"].includes("Product"))
    ) {
      if (!title && typeof object.name === "string") title = object.name;
      for (const image of Array.isArray(object.image)
        ? object.image
        : [object.image])
        addImage(
          typeof image === "object" && image
            ? (image as Record<string, unknown>).url
            : image,
        );
    }
    if (object["@graph"]) visit(object["@graph"], depth + 1);
  }
  for (const script of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    if (script[1].length > 512000) continue;
    try {
      visit(JSON.parse(script[1]));
    } catch {
      /* Other metadata may still be available. */
    }
  }
  for (const id of (url.searchParams.get("image_ids") || "")
    .split(",")
    .slice(0, 8)) {
    if (/^[a-zA-Z0-9_-]{8,160}$/.test(id))
      addImage(`https://down-br.img.susercontent.com/file/${id}`);
  }
  title = title
    ? decodeHtml(title)
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .replace(/\s*[|–-]\s*Shopee(?: Brasil)?\s*$/i, "")
        .trim()
        .slice(0, 100)
    : titleFromShopeeUrl(url);
  return { title, images };
}

const productImage = z
  .string()
  .max(2048)
  .refine(
    (value) =>
      !!normalizeShopeeImage(value) ||
      /^https:\/\/i\.imgur\.com\/[a-zA-Z0-9]+\.(?:png|jpe?g|webp)$/.test(
        value,
      ) ||
      (/^\/uploads\/[a-zA-Z0-9_./-]+$/.test(value) && !value.includes("..")),
    "Imagem de produto inválida",
  );
export const shopeeProductSchema = z
  .object({
    merchant: z.literal("shopee"),
    images: z.array(productImage).min(1).max(8),
  })
  .strict();
export type ShopeeProductConfig = z.infer<typeof shopeeProductSchema>;
export interface ShopeeProductMetadata {
  sourceUrl: string;
  title: string | null;
  images: string[];
}
export function getShopeeProduct(value: unknown): ShopeeProductConfig | null {
  const parsed = shopeeProductSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
