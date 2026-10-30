import { createHash } from "node:crypto";
import { z } from "zod";
import {
  isShopeeProductId,
  normalizeShopeeImage,
  type ShopeeProductIdentity,
} from "./shopee";

// Request format and fields: https://open-api.affiliate.shopee.com.br/explorer/v2
const endpoint = "https://open-api.affiliate.shopee.com.br/graphql";
const maxResponseBytes = 64 * 1024;
const apiId = z
  .union([
    z.string(),
    z.number().int().nonnegative().refine(Number.isSafeInteger),
  ])
  .transform(String);
const responseSchema = z.object({
  data: z
    .object({
      productOfferV2: z
        .object({
          nodes: z
            .array(
              z.object({
                itemId: apiId,
                shopId: apiId,
                productName: z.string().max(4096),
                imageUrl: z.string().max(2048),
              }),
            )
            .max(20),
        })
        .nullable(),
    })
    .nullable()
    .optional(),
  errors: z.array(z.unknown()).optional(),
});

interface Credentials {
  appId: string;
  secret: string;
}
type ApiFetch = (url: string, init: RequestInit) => Promise<Response>;
interface LookupOptions {
  credentials?: Credentials;
  fetcher?: ApiFetch;
  now?: () => number;
}

export function createShopeeAuthorization(
  credentials: Credentials,
  payload: string,
  timestamp: number,
): string {
  const signature = createHash("sha256")
    .update(credentials.appId + timestamp + payload + credentials.secret)
    .digest("hex");
  return `SHA256 Credential=${credentials.appId}, Timestamp=${timestamp}, Signature=${signature}`;
}

async function readResponse(response: Response): Promise<unknown> {
  if (Number(response.headers.get("content-length") || 0) > maxResponseBytes) {
    await response.body?.cancel();
    throw new Error("SHOPEE_API_UNAVAILABLE");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("SHOPEE_API_UNAVAILABLE");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxResponseBytes) {
      await reader.cancel();
      throw new Error("SHOPEE_API_UNAVAILABLE");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function lookupShopeeAffiliateProduct(
  identity: ShopeeProductIdentity,
  options: LookupOptions = {},
) {
  if (
    !isShopeeProductId(identity.shopId) ||
    !isShopeeProductId(identity.itemId)
  )
    throw new Error("INVALID_URL");
  const credentials = options.credentials ?? {
    appId: process.env.SHOPEE_AFFILIATE_APP_ID?.trim() || "",
    secret: process.env.SHOPEE_AFFILIATE_SECRET?.trim() || "",
  };
  if (!credentials.appId || !credentials.secret)
    throw new Error("SHOPEE_API_NOT_CONFIGURED");
  if (
    !/^\d{1,32}$/.test(credentials.appId) ||
    /[\r\n]/.test(credentials.secret)
  )
    throw new Error("SHOPEE_API_REJECTED");

  // IDs are validated decimal Int64 literals. Keeping them as strings avoids
  // rounding IDs above Number.MAX_SAFE_INTEGER when serializing GraphQL.
  const payload = JSON.stringify({
    query: `{ productOfferV2(shopId: ${identity.shopId}, itemId: ${identity.itemId}, page: 1, limit: 1) { nodes { itemId shopId productName imageUrl } } }`,
  });
  try {
    const response = await (options.fetcher ?? fetch)(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: createShopeeAuthorization(
          credentials,
          payload,
          Math.floor((options.now ?? Date.now)() / 1000),
        ),
      },
      body: payload,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        response.status === 429
          ? "SHOPEE_API_RATE_LIMITED"
          : [401, 403].includes(response.status)
            ? "SHOPEE_API_REJECTED"
            : "SHOPEE_API_UNAVAILABLE",
      );
    }
    const parsed = responseSchema.safeParse(await readResponse(response));
    if (!parsed.success) throw new Error("SHOPEE_API_UNAVAILABLE");
    if (parsed.data.errors?.length) throw new Error("SHOPEE_API_REJECTED");
    const product = parsed.data.data?.productOfferV2?.nodes.find(
      (node) =>
        node.itemId === identity.itemId && node.shopId === identity.shopId,
    );
    if (!product) throw new Error("SHOPEE_PRODUCT_NOT_FOUND");
    const image = normalizeShopeeImage(product.imageUrl);
    if (!image) throw new Error("IMAGE_UNAVAILABLE");
    return {
      title:
        product.productName
          .replace(/<[^>]*>/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 100) || null,
      images: [image],
    };
  } catch (error) {
    // Never propagate provider errors, response bodies or authorization headers.
    if (
      error instanceof Error &&
      [
        "SHOPEE_API_RATE_LIMITED",
        "SHOPEE_API_REJECTED",
        "SHOPEE_PRODUCT_NOT_FOUND",
        "IMAGE_UNAVAILABLE",
      ].includes(error.message)
    )
      throw error;
    throw new Error("SHOPEE_API_UNAVAILABLE");
  }
}
