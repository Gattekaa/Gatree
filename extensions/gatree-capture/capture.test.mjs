import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
const { extractProduct } = await import(
  "data:text/javascript;base64," +
    Buffer.from(
      await readFile(new URL("./extract.js", import.meta.url), "utf8"),
    ).toString("base64")
);

function runExtract({
  url,
  scripts = [],
  metas = {},
  gallery = [],
  heading = "Produto",
  others = [],
}) {
  const image = (src) => ({
    tagName: "IMG",
    currentSrc: src,
    naturalWidth: 1000,
    getAttribute: (key) => (key === "src" ? src : null),
    getBoundingClientRect: () => ({ top: 100, width: 500, height: 500 }),
    closest: () => null,
  });
  const context = {
    location: new URL(url),
    innerHeight: 800,
    URL,
    Set,
    document: {
      title: heading,
      querySelector: (selector) =>
        selector === "h1"
          ? {
              textContent: heading,
              getBoundingClientRect: () => ({ top: 100 }),
            }
          : metas[selector]
            ? { content: metas[selector] }
            : null,
      querySelectorAll: (selector) => {
        if (selector === 'script[type="application/ld+json"]')
          return scripts.map((value) => ({ textContent: value }));
        if (
          selector === '[data-testid="product-image-gallery"]' ||
          selector === ".product-intro__thumbs"
        )
          return gallery.length
            ? [{ querySelectorAll: () => gallery.map(image) }]
            : [];
        if (selector === 'main img, [role="main"] img')
          return others.map(image);
        return metas[selector] ? [{ content: metas[selector] }] : [];
      },
    },
  };
  return JSON.parse(
    JSON.stringify(
      vm.runInNewContext(`(${extractProduct.toString()})()`, context),
    ),
  );
}
test("Shopee rendered gallery is deduplicated and excludes untrusted images", () => {
  const photo =
    "https://down-br.img.susercontent.com/file/br-11134207-820lb-mnygwkocjg1s12";
  const result = runExtract({
    url: "https://shopee.com.br/Produto-i.616222685.58260273393?affiliate_id=keep",
    gallery: [
      photo + "@resize_w450_nl.webp",
      photo,
      "https://evil.test/product.jpg",
    ],
    others: [
      "https://down-br.img.susercontent.com/file/unrelated_recommendation",
    ],
  });
  assert.equal(result.merchant, "shopee");
  assert.equal(result.sourceUrl.includes("affiliate_id=keep"), true);
  assert.ok(result.images.includes(photo));
  assert.ok(!result.images.some((image) => image.includes("evil")));
});
test("SHEIN uses Product JSON-LD and gallery thumbnails without executing page scripts", () => {
  const result = runExtract({
    url: "https://br.shein.com/Shirt-p-12345678.html",
    scripts: [
      JSON.stringify({
        "@type": "Product",
        name: "Camisa de algodão",
        image: [
          "https://img.ltwebstatic.com/images3_pi/test_thumbnail_220x293.jpg",
        ],
      }),
    ],
    gallery: ["https://img.ltwebstatic.com/images3_pi/another.webp"],
  });
  assert.equal(result.title, "Camisa de algodão");
  assert.deepEqual(result.images, [
    "https://img.ltwebstatic.com/images3_pi/test.jpg",
    "https://img.ltwebstatic.com/images3_pi/another.webp",
  ]);
});
test("empty galleries, login pages and unsupported storefronts return actionable errors", () => {
  assert.ok(runExtract({ url: "https://shopee.com.br/product/1/2" }).error);
  assert.ok(runExtract({ url: "https://shopee.com.br/buyer/login" }).error);
  assert.ok(
    runExtract({ url: "https://shopee.com.br.evil.test/product/1/2" }).error,
  );
});
async function workerFixture() {
  const listeners = [],
    store = {},
    tabs = [];
  const chrome = {
    runtime: {
      id: "test",
      getURL: (path) => `chrome-extension://test/${path}`,
      onMessage: { addListener: (fn) => listeners.push(fn) },
    },
    storage: {
      session: {
        setAccessLevel: async () => {},
        get: async (key) => (key ? { [key]: store[key] } : { ...store }),
        set: async (value) => Object.assign(store, value),
        remove: async (keys) =>
          (Array.isArray(keys) ? keys : [keys]).forEach(
            (key) => delete store[key],
          ),
      },
    },
    tabs: {
      create: async (options) => {
        tabs.push(options);
        return { id: 5 };
      },
    },
  };
  vm.runInNewContext(
    (
      await readFile(new URL("./merchant-context.js", import.meta.url), "utf8")
    ).replace(/^export function /gm, "function ") +
      "\n" +
      (
        await readFile(new URL("./background.js", import.meta.url), "utf8")
      ).replace(/^import[^\n]+\n/, ""),
    { chrome, URL, Date, crypto: globalThis.crypto, Error },
  );
  const send = (message, sender) =>
    new Promise((resolve) => {
      const alive = listeners[0](message, { id: "test", ...sender }, resolve);
      if (!alive) resolve(undefined);
    });
  return { send, store, tabs };
}
test("extension transfer binds the random capture to the opened Gatree tab and deletes it only on ACK", async () => {
  const { send, store, tabs } = await workerFixture();
  const capture = {
    version: 1,
    merchant: "shein",
    sourceUrl: "https://br.shein.com/T-p-12345.html",
    title: "T",
    images: ["https://img.ltwebstatic.com/a.jpg"],
  };
  assert.equal(
    (
      await send(
        { type: "OPEN_REVIEW", capture },
        { url: "chrome-extension://test/popup.html" },
      )
    ).ok,
    true,
  );
  const id = new URL(tabs[0].url).searchParams.get("capture");
  assert.ok(id);
  assert.equal(new URL(tabs[0].url).searchParams.has("images"), false);
  const sender = { tab: { id: 5 }, url: tabs[0].url };
  assert.equal(
    (await send({ type: "GET_CAPTURE", id }, { ...sender, tab: { id: 99 } }))
      .error,
    "CAPTURE_UNAVAILABLE",
  );
  assert.equal(
    (
      await send(
        { type: "GET_CAPTURE", id },
        { ...sender, url: `https://evil.test/affiliates?capture=${id}` },
      )
    ).error,
    "INVALID_SENDER",
  );
  assert.equal(
    (await send({ type: "GET_CAPTURE", id }, sender)).capture.title,
    "T",
  );
  await send({ type: "ACK_CAPTURE", id }, sender);
  assert.equal(store[`capture:${id}`], undefined);
  assert.equal(
    (await send({ type: "GET_CAPTURE", id }, sender)).error,
    "CAPTURE_UNAVAILABLE",
  );
});
test("expired captures are not transferred", async () => {
  const { send, store } = await workerFixture(),
    id = crypto.randomUUID();
  store[`capture:${id}`] = {
    tabId: 5,
    data: {},
    createdAt: Date.now() - 25 * 60 * 60 * 1000,
  };
  assert.equal(
    (
      await send(
        { type: "GET_CAPTURE", id },
        {
          tab: { id: 5 },
          url: `https://gatree.vercel.app/affiliates?capture=${id}`,
        },
      )
    ).error,
    "CAPTURE_UNAVAILABLE",
  );
});

const { getMerchantProductPage } = await import(
  "data:text/javascript;base64," +
    Buffer.from(
      await readFile(new URL("./merchant-context.js", import.meta.url), "utf8"),
    ).toString("base64")
);
test("floating menu is restricted to actual product routes on exact storefront hosts", () => {
  assert.equal(
    getMerchantProductPage(
      "https://shopee.com.br/Produto-i.616222685.58260273393?x=1",
    ).key,
    "shopee:616222685.58260273393",
  );
  assert.equal(
    getMerchantProductPage(
      "https://br.shein.com/Bracelet-p-37343015.html?mallCode=1",
    ).key,
    "shein:37343015",
  );
  for (const url of [
    "https://shopee.com.br/search",
    "https://shopee.com.br/buyer/login",
    "https://br.shein.com/risk/challenge",
    "https://br.shein.com/cart",
    "https://shopee.com.br.evil.test/product/1/2",
    "https://shopee.com.br:8443/product/1/2",
    "https://user@shopee.com.br/product/1/2",
  ])
    assert.equal(getMerchantProductPage(url), null, url);
});
test("top-level merchant widget can send a captured product to review", async () => {
  const { send, tabs } = await workerFixture();
  const sourceUrl = "https://shopee.com.br/Produto-i.616222685.58260273393";
  const capture = {
    version: 1,
    merchant: "shopee",
    sourceUrl,
    title: "Kit capilar",
    images: [
      "https://down-br.img.susercontent.com/file/br-11134207-820lb-mnygwkocjg1s12",
    ],
  };
  assert.equal(
    (
      await send(
        { type: "OPEN_REVIEW", capture },
        { url: sourceUrl, tab: { id: 8 }, frameId: 0 },
      )
    ).ok,
    true,
  );
  assert.equal(tabs.length, 1);
});
test("merchant widget rejects a stale product after navigation, forged store origins and iframe messages", async () => {
  const { send, tabs } = await workerFixture();
  const sourceUrl = "https://br.shein.com/Bracelet-p-37343015.html";
  const capture = {
    version: 1,
    merchant: "shein",
    sourceUrl,
    title: "Accessories",
    images: ["https://img.ltwebstatic.com/a.jpg"],
  };
  assert.ok(
    (
      await send(
        { type: "OPEN_REVIEW", capture },
        {
          url: "https://br.shein.com/Other-p-37343016.html",
          tab: { id: 8 },
          frameId: 0,
        },
      )
    ).error,
  );
  assert.equal(
    await send(
      { type: "OPEN_REVIEW", capture },
      { url: sourceUrl, tab: { id: 8 }, frameId: 2 },
    ),
    undefined,
  );
  assert.equal(
    await send(
      { type: "OPEN_REVIEW", capture },
      {
        url: "https://br.shein.com.evil.test/Bracelet-p-37343015.html",
        tab: { id: 8 },
        frameId: 0,
      },
    ),
    undefined,
  );
  assert.equal(tabs.length, 0);
});
test("packaged content scripts are generated from the shared extractor and merchant context", async () => {
  for (const [input, output] of [
    ["extract.js", "extract-content.js"],
    ["merchant-context.js", "merchant-content.js"],
  ]) {
    const source = (
      await readFile(new URL("./" + input, import.meta.url), "utf8")
    ).replace(/^export function (\w+)/gm, "globalThis.$1 = function $1");
    assert.equal(
      await readFile(new URL("./" + output, import.meta.url), "utf8"),
      "// Generated by npm run extension:package. Edit " +
        input +
        " instead.\n" +
        source,
    );
  }
  const manifest = JSON.parse(
    await readFile(new URL("./manifest.json", import.meta.url), "utf8"),
  );
  assert.equal(manifest.host_permissions, undefined);
  assert.ok(
    !manifest.content_scripts.some((script) =>
      script.matches.some(
        (match) =>
          match.includes("*://") ||
          match.includes("://*.") ||
          match.includes("<all_urls>"),
      ),
    ),
  );
  assert.equal(manifest.content_scripts[1].matches.length, 6);
});
