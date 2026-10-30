import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { lookupShopeeAffiliateProduct } from "./shopee-affiliate";
import { shopeeProductIdentity } from "./shopee";
import { importShopeeProduct } from "./shopee-import";
import type { MerchantResponse } from "./safe-merchant-fetch";

const source =
  "https://shopee.com.br/Cronograma-Capilar-Hidra-Babosa-Original-e-Coco-Salon-Line-i.616222685.58260273393";
const identity = { shopId: "616222685", itemId: "58260273393" };
const image =
  "https://down-br.img.susercontent.com/file/br-11134207-820lb-mnygwkocjg1s12";
const credentials = { appId: "123456", secret: "test-only-secret" };
const product = {
  ...identity,
  productName: "Cronograma Capilar",
  imageUrl: image,
};
const success = (node: unknown = product) =>
  new Response(
    JSON.stringify({
      data: { productOfferV2: { nodes: node ? [node] : [] } },
    }),
    { headers: { "Content-Type": "application/json" } },
  );

test("normal Shopee URLs identify the exact product without photo parameters", () => {
  assert.deepEqual(shopeeProductIdentity(source), identity);
  assert.deepEqual(
    shopeeProductIdentity(
      "https://shopee.com.br/product/616222685/58260273393",
    ),
    identity,
  );
  assert.deepEqual(
    shopeeProductIdentity(
      "https://s.shopee.com.br/an_redir?origin_link=" +
        encodeURIComponent(source),
    ),
    identity,
  );
  assert.deepEqual(
    shopeeProductIdentity("https://shopee.com.br/product/1/9007199254740993"),
    { shopId: "1", itemId: "9007199254740993" },
  );
  for (const url of [
    "https://evil.test/product/1/2",
    "https://shopee.com.br/product/0/2",
    "https://shopee.com.br/product/1/9223372036854775808",
    "https://s.shopee.com.br/Unknown",
    "https://s.shopee.com.br/product/1/2",
  ])
    assert.equal(shopeeProductIdentity(url), null, url);
});

test("the official API request signs its exact body and only reads the matching product image", async () => {
  let requests = 0;
  const result = await lookupShopeeAffiliateProduct(identity, {
    credentials,
    now: () => 1700000000000,
    fetcher: async (url, init) => {
      requests++;
      assert.equal(url, "https://open-api.affiliate.shopee.com.br/graphql");
      assert.equal(init.redirect, "error");
      assert.equal(init.method, "POST");
      assert.equal(init.cache, "no-store");
      assert.ok(init.signal);
      const body = String(init.body);
      const hash = createHash("sha256")
        .update("1234561700000000" + body + "test-only-secret")
        .digest("hex");
      assert.equal(
        new Headers(init.headers).get("Authorization"),
        `SHA256 Credential=123456, Timestamp=1700000000, Signature=${hash}`,
      );
      const query = JSON.parse(body).query;
      assert.match(query, /shopId: 616222685, itemId: 58260273393/);
      assert.doesNotMatch(query, /offerLink|generateShortLink/);
      assert.ok(!body.includes(credentials.secret));
      return success();
    },
  });
  assert.equal(requests, 1);
  assert.deepEqual(result, { title: "Cronograma Capilar", images: [image] });
});

test("lookup preserves Int64 precision and rejects invalid IDs before any request", async () => {
  const itemId = "9007199254740993";
  await lookupShopeeAffiliateProduct(
    { ...identity, itemId },
    {
      credentials,
      fetcher: async (_url, init) => {
        assert.match(String(init.body), /itemId: 9007199254740993/);
        return success({ ...product, itemId });
      },
    },
  );
  await assert.rejects(
    lookupShopeeAffiliateProduct(
      { ...identity, itemId: "1) { __schema }" },
      {
        credentials,
        fetcher: async () => {
          assert.fail("invalid IDs must not reach the API");
        },
      },
    ),
    /INVALID_URL/,
  );
});

test("missing configuration never sends a request or pretends to import a photo", async () => {
  await assert.rejects(
    lookupShopeeAffiliateProduct(identity, {
      credentials: { appId: "", secret: "" },
      fetcher: async () => {
        assert.fail("missing credentials must not reach the API");
      },
    }),
    /SHOPEE_API_NOT_CONFIGURED/,
  );
});

test("wrong products, untrusted images and malformed or oversized responses are rejected", async () => {
  const responses = [
    {
      response: success({ ...product, itemId: "111" }),
      error: "SHOPEE_PRODUCT_NOT_FOUND",
    },
    {
      response: success({ ...product, shopId: "111" }),
      error: "SHOPEE_PRODUCT_NOT_FOUND",
    },
    { response: success(), error: null },
    {
      response: success({
        ...product,
        imageUrl: "https://127.0.0.1/image.png",
      }),
      error: "IMAGE_UNAVAILABLE",
    },
    { response: success(null), error: "SHOPEE_PRODUCT_NOT_FOUND" },
    { response: new Response("not JSON"), error: "SHOPEE_API_UNAVAILABLE" },
    {
      response: new Response(" ".repeat(65537)),
      error: "SHOPEE_API_UNAVAILABLE",
    },
    {
      response: new Response("{}", { headers: { "content-length": "999999" } }),
      error: "SHOPEE_API_UNAVAILABLE",
    },
  ];
  for (const { response, error } of responses) {
    const operation = lookupShopeeAffiliateProduct(identity, {
      credentials,
      fetcher: async () => response,
    });
    if (error) await assert.rejects(operation, new RegExp(error));
    else
      assert.deepEqual(await operation, {
        title: "Cronograma Capilar",
        images: [image],
      });
  }
});

test("provider errors remain distinct without leaking credentials or raw responses", async () => {
  const responses = [
    {
      response: new Response("secret provider body", { status: 401 }),
      error: "SHOPEE_API_REJECTED",
    },
    {
      response: new Response("secret provider body", { status: 403 }),
      error: "SHOPEE_API_REJECTED",
    },
    {
      response: new Response("secret provider body", { status: 429 }),
      error: "SHOPEE_API_RATE_LIMITED",
    },
    {
      response: new Response("secret provider body", { status: 500 }),
      error: "SHOPEE_API_UNAVAILABLE",
    },
    {
      response: new Response(
        JSON.stringify({ errors: [{ message: credentials.secret }] }),
      ),
      error: "SHOPEE_API_REJECTED",
    },
  ];
  for (const { response, error } of responses)
    await assert.rejects(
      lookupShopeeAffiliateProduct(identity, {
        credentials,
        fetcher: async () => response,
      }),
      (reason: unknown) => reason instanceof Error && reason.message === error,
    );
  await assert.rejects(
    lookupShopeeAffiliateProduct(identity, {
      credentials,
      fetcher: async () => {
        throw new Error(credentials.secret);
      },
    }),
    (error: unknown) =>
      error instanceof Error && error.message === "SHOPEE_API_UNAVAILABLE",
  );
});

const publicFetcher = async (
  _url: URL,
  _hosts: readonly string[],
  _deadline: number,
  method?: string,
): Promise<MerchantResponse> => ({
  status: 200,
  headers:
    method === "HEAD"
      ? { "content-type": "image/jpeg" }
      : { "content-type": "text/html" },
  body:
    method === "HEAD" ? "" : "<html><body><div id='app'></div></body></html>",
});

test("regular product URLs import an API photo while preserving the original destination", async () => {
  const original = source + "?affiliate_id=example&sub_id=gatree%2Finstagram";
  const result = await importShopeeProduct(
    original,
    publicFetcher,
    async (ids) => {
      assert.deepEqual(ids, identity);
      return { title: "Cronograma Capilar", images: [image] };
    },
  );
  assert.deepEqual(result, {
    sourceUrl: original,
    title: "Cronograma Capilar",
    images: [image],
  });
});

test("short links can resolve a product without photo parameters and retain the short destination", async () => {
  const original = "https://s.shopee.com.br/AffiliateExample";
  const result = await importShopeeProduct(
    original,
    async (url, hosts, deadline, method) => {
      if (url.href === original)
        return { status: 302, headers: { location: source }, body: "" };
      return publicFetcher(url, hosts, deadline, method);
    },
    async (ids) => {
      assert.deepEqual(ids, identity);
      return { title: "Cronograma Capilar", images: [image] };
    },
  );
  assert.equal(result.sourceUrl, original);
  assert.deepEqual(result.images, [image]);
});

test("public photo metadata does not require or call the affiliate API", async () => {
  const result = await importShopeeProduct(
    source + "?image_ids=br-11134207-820lb-mnygwkocjg1s12",
    publicFetcher,
    async () => {
      assert.fail("existing public images must not depend on credentials");
    },
  );
  assert.deepEqual(result.images, [image]);
});
