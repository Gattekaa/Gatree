import assert from "node:assert/strict";
import test from "node:test";
import {
  extractShopeeMetadata,
  normalizeShopeeImage,
  normalizeShopeeUrl,
  shopeeProductSchema,
} from "./shopee";
import { importShopeeProduct } from "./shopee-import";
import {
  isPublicAddress,
  safeMerchantFetch,
  type MerchantResponse,
} from "./safe-merchant-fetch";
import { serverLinkSchema } from "./validations";

const image =
  "https://down-br.img.susercontent.com/file/sg-11134201-8259p-mtqy4f7gke0yf4";
const direct =
  "https://shopee.com.br/Bicicleta-El%C3%A9trica-i.123456789.987654321?affiliate_id=example&sub_id=gatree%2Finstagram&image_ids=sg-11134201-8259p-mtqy4f7gke0yf4&extraParams=%7B%22model_id%22%3A1%7D";

test("Shopee URLs preserve affiliate parameters without accepting forged domains or credentials", () => {
  assert.equal(normalizeShopeeUrl(direct), direct);
  assert.equal(
    normalizeShopeeUrl("https://s.shopee.com.br/Example?sub_id=one%2Ftwo"),
    "https://s.shopee.com.br/Example?sub_id=one%2Ftwo",
  );
  for (const value of [
    "http://shopee.com.br/product/1/2",
    "https://shopee.com.br.evil.test/product/1/2",
    "https://shopee.com.br@127.0.0.1/",
    "https://user:pass@shopee.com.br/",
    "https://shopee.com.br:8443/",
    "https://127.0.0.1/",
    "javascript:alert(1)",
  ])
    assert.equal(normalizeShopeeUrl(value), null, value);
});
test("available metadata supports Open Graph, JSON-LD and product image IDs", () => {
  assert.deepEqual(extractShopeeMetadata(new URL(direct), ""), {
    title: "Bicicleta Elétrica",
    images: [image],
  });
  const og = extractShopeeMetadata(
    new URL("https://shopee.com.br/product/1/2"),
    `<meta content="Produto &amp; acessórios | Shopee" property="og:title"><meta content="${image}" property="og:image"><meta property="og:image" content="https://evil.test/image.jpg">`,
  );
  assert.deepEqual(og, { title: "Produto & acessórios", images: [image] });
  assert.deepEqual(
    extractShopeeMetadata(
      new URL("https://shopee.com.br/product/1/2"),
      `<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Outro produto","image":["${image}"]}]}</script>`,
    ),
    { title: "Outro produto", images: [image] },
  );
});
test("images and product cards reject untrusted URLs, traversal and mismatched link types", () => {
  assert.equal(normalizeShopeeImage(image + "@resize_w450_nl.webp?x=1"), image);
  for (const value of [
    "https://down-br.img.susercontent.com.evil.test/file/12345678",
    "https://down-br.img.susercontent.com/other/path",
    "https://user:pass@down-br.img.susercontent.com/file/12345678",
    "https://127.0.0.1/file/12345678",
  ])
    assert.equal(normalizeShopeeImage(value), null);
  assert.equal(
    shopeeProductSchema.safeParse({
      merchant: "shopee",
      images: ["/uploads/../../api/auth/signout"],
    }).success,
    false,
  );
  const productConfig = { merchant: "shopee", images: [image] };
  assert.ok(
    serverLinkSchema.safeParse({
      type: "LINK",
      label: "Produto",
      url: direct,
      productConfig,
    }).success,
  );
  for (const changed of [{ type: "HEADER" }, { url: "https://evil.test" }])
    assert.equal(
      serverLinkSchema.safeParse({
        type: "LINK",
        label: "Produto",
        url: direct,
        productConfig,
        ...changed,
      }).success,
      false,
    );
});
test("short affiliate redirects fetch metadata while keeping the original click destination", async () => {
  const source = "https://s.shopee.com.br/AffiliateExample?sub_id=gatree%2Fone";
  const requested: string[] = [];
  const result = await importShopeeProduct(
    source,
    async (url, _hosts, _deadline, method): Promise<MerchantResponse> => {
      requested.push(url.href);
      if (method === "HEAD")
        return {
          status: 200,
          headers: { "content-type": "image/jpeg", "content-length": "65000" },
          body: "",
        };
      if (url.href === source)
        return { status: 302, headers: { location: direct }, body: "" };
      return {
        status: 200,
        headers: { "content-type": "text/html" },
        body: "<html></html>",
      };
    },
  );
  assert.equal(result.sourceUrl, source);
  assert.deepEqual(result.images, [image]);
  assert.equal(result.title, "Bicicleta Elétrica");
  assert.equal(requested[0], source);
});
test("redirects to private or unrelated hosts are rejected before fetching them", async () => {
  const requested: string[] = [];
  await assert.rejects(
    importShopeeProduct("https://s.shopee.com.br/Example", async (url) => {
      requested.push(url.href);
      return {
        status: 302,
        headers: { location: "https://127.0.0.1/internal" },
        body: "",
      };
    }),
    /INVALID_REDIRECT/,
  );
  assert.deepEqual(requested, ["https://s.shopee.com.br/Example"]);
});
test("missing or blocked photos do not generate fabricated product details", async () => {
  await assert.rejects(
    importShopeeProduct(direct, async (_url, _hosts, _deadline, method) => ({
      status: method === "HEAD" ? 404 : 200,
      headers: {},
      body: "<html></html>",
    })),
    /IMAGE_UNAVAILABLE/,
  );
});
test("network requests reject local, private, mapped and reserved addresses", async () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "fd00::1",
    "fe80::1",
    "2001:db8::1",
    "2001::1",
    "2002:7f00:1::1",
  ])
    assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  await assert.rejects(
    safeMerchantFetch(
      new URL("https://127.0.0.1/"),
      ["127.0.0.1"],
      Date.now() + 1000,
    ),
    /Invalid merchant address/,
  );
});
