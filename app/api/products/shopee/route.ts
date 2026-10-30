import { getAuthUser } from "@/lib/auth-utils";
import { createRateLimiter } from "@/lib/rate-limit";
import { importShopeeProduct } from "@/lib/shopee-import";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const limiter = createRateLimiter({
  namespace: "shopee-preview",
  max: 10,
  windowMs: 60_000,
});
export async function POST(request: Request) {
  const auth = await getAuthUser();
  if ("response" in auth) return auth.response;
  const limit = await limiter.check(auth.userId);
  if (!limit.success)
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
  const reader = request.body?.getReader();
  if (!reader)
    return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) {
        await reader.cancel();
        return NextResponse.json({ error: "INVALID_URL" }, { status: 413 });
      }
      chunks.push(value);
    }
    let data: unknown;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
    }
    if (
      !data ||
      typeof data !== "object" ||
      !("url" in data) ||
      typeof data.url !== "string"
    )
      return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
    const product = await importShopeeProduct(data.url);
    return NextResponse.json(product, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const providerStatuses: Record<string, number> = {
      SHOPEE_API_NOT_CONFIGURED: 503,
      SHOPEE_API_REJECTED: 502,
      SHOPEE_API_RATE_LIMITED: 429,
      SHOPEE_API_UNAVAILABLE: 502,
      SHOPEE_PRODUCT_NOT_FOUND: 422,
    };
    if (
      error instanceof Error &&
      Object.hasOwn(providerStatuses, error.message)
    ) {
      return NextResponse.json(
        { error: error.message },
        {
          status: providerStatuses[error.message],
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
    const code =
      error instanceof Error &&
      ["INVALID_URL", "INVALID_REDIRECT"].includes(error.message)
        ? "INVALID_URL"
        : "IMAGE_UNAVAILABLE";
    return NextResponse.json(
      { error: code },
      { status: code === "INVALID_URL" ? 400 : 422 },
    );
  }
}
