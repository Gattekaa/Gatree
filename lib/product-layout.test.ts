import assert from "node:assert/strict";
import test from "node:test";
import {
  getLinkProduct,
  getProductLayout,
  productLayoutSchema,
} from "./product-layout";

test("product layouts accept the three supported modes and keep existing trees in list mode", () => {
  for (const layout of ["list", "grid", "compact"]) {
    assert.ok(productLayoutSchema.safeParse(layout).success);
    assert.equal(getProductLayout(layout), layout);
  }
  for (const value of [
    undefined,
    null,
    "masonry",
    "grid;display:none",
    {},
    2,
  ]) {
    assert.equal(getProductLayout(value), "list");
    assert.equal(productLayoutSchema.safeParse(value).success, false);
  }
});
test("only actual product links become grid cells; other blocks keep their full-width position", () => {
  const productConfig = {
    merchant: "shopee",
    images: [
      "https://down-br.img.susercontent.com/file/br-11134207-820lb-mnygwkocjg1s12",
    ],
  };
  assert.ok(
    getLinkProduct({
      type: "LINK",
      url: "https://s.shopee.com.br/affiliate?sub_id=a%2Fb",
      productConfig,
    }),
  );
  assert.equal(
    getLinkProduct({ type: "HEADER", url: "#", productConfig }),
    null,
  );
  assert.equal(
    getLinkProduct({ type: "LINK", url: "https://example.com", productConfig }),
    null,
  );
  assert.equal(
    getLinkProduct({
      type: "LINK",
      url: "https://shopee.com.br/product/1/2",
      productConfig: null,
    }),
    null,
  );
});
