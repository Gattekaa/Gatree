import assert from "node:assert/strict";
import test from "node:test";
import {
  affiliateDraftSchema,
  getProductConfig,
  normalizeMerchantImage,
  normalizeMerchantUrl,
  productCaptureSchema,
} from "./affiliate-product";
import { safeReturnTo } from "./return-to";
import { serverLinkSchema } from "./validations";
import { treeSlugSchema } from "./tree-slug";
import { isPrivatePath } from "./security-policy";
const sourceUrl = "https://br.shein.com/Women-Shirt-p-12345678.html?mallCode=1";
const image =
  "https://img.ltwebstatic.com/images3_pi/2026/10/30/example_full.jpg";
const capture = {
  version: 1 as const,
  merchant: "shein" as const,
  sourceUrl,
  title: "Camisa",
  images: [image],
};
test("SHEIN captures support source photos and preserve original affiliate query strings", () => {
  const destinationUrl =
    "https://onelink.shein.com/0/abc?affiliate_id=one&sub_id=a%2Fb";
  assert.equal(normalizeMerchantUrl(destinationUrl, "shein"), destinationUrl);
  assert.deepEqual(affiliateDraftSchema.parse({ capture, destinationUrl }), {
    capture,
    destinationUrl,
  });
  assert.ok(
    serverLinkSchema.safeParse({
      type: "LINK",
      label: "Camisa",
      url: destinationUrl,
      productConfig: { merchant: "shein", sourceUrl, images: [image] },
    }).success,
  );
});
test("capture validation rejects arbitrary hosts, deceptive credentials, mismatched merchants and oversized galleries", () => {
  for (const value of [
    "https://img.ltwebstatic.com.evil.test/photo.jpg",
    "https://img.ltwebstatic.com@127.0.0.1/photo.jpg",
    "http://img.ltwebstatic.com/x.jpg",
    "https://img.ltwebstatic.com/x.svg",
    "https://img.ltwebstatic.com:8443/x.jpg",
  ])
    assert.equal(normalizeMerchantImage(value, "shein"), null);
  assert.ok(
    !productCaptureSchema.safeParse({
      ...capture,
      sourceUrl: "https://br.shein.com/search",
    }).success,
  );
  assert.ok(
    !productCaptureSchema.safeParse({
      ...capture,
      images: Array(9).fill(image),
    }).success,
  );
  assert.ok(
    !productCaptureSchema.safeParse({ ...capture, images: [image, image] })
      .success,
  );
  assert.ok(
    !productCaptureSchema.safeParse({
      ...capture,
      html: "<script>alert(1)</script>",
    }).success,
  );
  assert.ok(
    !affiliateDraftSchema.safeParse({
      capture,
      destinationUrl: "https://shopee.com.br/product/1/2",
    }).success,
  );
  assert.ok(
    !serverLinkSchema.safeParse({
      type: "LINK",
      label: "x",
      url: sourceUrl,
      productConfig: { merchant: "shopee", images: [image] },
    }).success,
  );
});
test("legacy Shopee cards and captured Shopee products remain compatible", () => {
  const photo =
    "https://down-br.img.susercontent.com/file/br-11134207-820lb-mnygwkocjg1s12";
  assert.ok(getProductConfig({ merchant: "shopee", images: [photo] }));
  assert.ok(
    getProductConfig({
      merchant: "shopee",
      sourceUrl: "https://shopee.com.br/product/616222685/58260273393",
      images: [photo],
    }),
  );
  assert.equal(getProductConfig({ merchant: "shein", images: [photo] }), null);
});
test("OAuth only returns to trusted local product routes and retains capture ID", () => {
  const id = "b2832c50-9bd1-45d9-bf96-53065341d373";
  assert.equal(
    safeReturnTo("/en/affiliates?capture=" + id),
    "/en/affiliates?capture=" + id,
  );
  for (const value of [
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/affiliates/../../evil",
    "/affiliates?capture=bad",
    "/%2f%2fevil.test",
  ])
    assert.ok(!safeReturnTo(value).includes("evil"));
  assert.equal(safeReturnTo("/affiliates?capture=bad"), "/affiliates");
  assert.ok(!treeSlugSchema.safeParse("affiliates").success);
  assert.ok(isPrivatePath("/affiliates"));
  assert.ok(isPrivatePath("/en/affiliates"));
});
