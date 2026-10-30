import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (isIP(address) === 6) {
    const [first, second] = address
      .split(":")
      .map((part) => parseInt(part || "0", 16));
    return (
      first >= 0x2000 &&
      first <= 0x3fff &&
      first !== 0x2002 &&
      !(first === 0x2001 && (second < 0x200 || second === 0xdb8)) &&
      !(first === 0x3fff && second < 0x1000)
    );
  }
  return false;
}
export interface MerchantResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export async function safeMerchantFetch(
  url: URL,
  allowedHosts: readonly string[],
  deadline: number,
  method: "GET" | "HEAD" = "GET",
): Promise<MerchantResponse> {
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !allowedHosts.includes(url.hostname)
  )
    throw new Error("Invalid merchant host");
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("Merchant request timed out");
  let dnsTimer: ReturnType<typeof setTimeout>;
  const addresses = await Promise.race([
    lookup(url.hostname, { all: true }),
    new Promise<never>((_, reject) => {
      dnsTimer = setTimeout(
        () => reject(new Error("DNS lookup timed out")),
        Math.min(3000, remaining),
      );
    }),
  ]).finally(() => clearTimeout(dnsTimer));
  if (
    !addresses.length ||
    addresses.some((item) => !isPublicAddress(item.address))
  )
    throw new Error("Invalid merchant address");
  const address = addresses.find((item) => item.family === 4) || addresses[0];
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method,
        agent: false,
        family: address.family,
        lookup: (_hostname, _options, callback) =>
          callback(null, address.address, address.family),
        servername: url.hostname,
        headers: {
          Accept:
            method === "HEAD"
              ? "image/avif,image/webp,image/*"
              : "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
          "User-Agent": "Gatree-ProductPreview/1.0",
        },
      },
      (res) => {
        res.on("error", reject);
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers))
          if (value !== undefined)
            headers[key] = Array.isArray(value) ? value.join(",") : value;
        if (
          method === "HEAD" ||
          (res.statusCode && res.statusCode >= 300 && res.statusCode < 400)
        ) {
          res.resume();
          resolve({ status: res.statusCode || 502, headers, body: "" });
          return;
        }
        if (Number(headers["content-length"]) > 2 * 1024 * 1024) {
          res.destroy();
          reject(new Error("Merchant response too large"));
          return;
        }
        const stream =
          headers["content-encoding"] === "gzip"
            ? res.pipe(createGunzip())
            : headers["content-encoding"] === "br"
              ? res.pipe(createBrotliDecompress())
              : headers["content-encoding"] === "deflate"
                ? res.pipe(createInflate())
                : res;
        const chunks: Buffer[] = [];
        let length = 0;
        stream.on("data", (chunk: Buffer) => {
          length += chunk.length;
          if (length > 2 * 1024 * 1024) {
            stream.destroy();
            req.destroy(new Error("Merchant response too large"));
          } else chunks.push(chunk);
        });
        stream.on("end", () =>
          resolve({
            status: res.statusCode || 502,
            headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
        stream.on("error", reject);
      },
    );
    const timer = setTimeout(
      () => req.destroy(new Error("Merchant request timed out")),
      Math.max(1, deadline - Date.now()),
    );
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end();
  });
}
