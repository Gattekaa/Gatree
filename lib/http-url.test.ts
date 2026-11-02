import assert from "node:assert/strict";
import test from "node:test";
import { serverLinkSchema } from "./validations";
import { validateLinkUrl } from "./security";

const unsafeWebUrls = [
  "javascript:alert(1)",
  "javascript://example.invalid/%0Aalert(1)",
  "  JaVaScRiPt://example.invalid/%0Aalert(1)  ",
  "java\tscript://example.invalid/%0Aalert(1)",
  "java\nscript:alert(1)",
  "data://example.invalid/a",
  "data:text/html,<script>alert(1)</script>",
  "vbscript://example.invalid/a",
  "file:///etc/passwd",
  "ftp://example.invalid/a",
  "mailto:test@example.invalid",
  "custom://example.invalid/a",
  "javascript:443/a",
  "data:443/a",
  "https:example.invalid/a",
  "https:/example.invalid/a",
  "https:\\example.invalid/a",
  "//example.invalid/a",
  "/relative/path",
  "https://user:password@example.invalid/a",
  "https://example.invalid/a\nscript",
  "https://example.invalid/\u0000test",
  "\thttps://example.invalid/a",
  "",
  "   ",
];

test("web links and images reject non-HTTP schemes and ambiguous URLs", () => {
  for (const type of ["LINK", "IMAGE"] as const) {
    for (const url of unsafeWebUrls) {
      assert.equal(
        serverLinkSchema.safeParse({ type, url, label: "Audit" }).success,
        false,
        `${type}: ${JSON.stringify(url)}`,
      );
      assert.equal(
        validateLinkUrl(url, type).valid,
        false,
        `${type} helper: ${JSON.stringify(url)}`,
      );
    }
  }
});

test("web link output contains the validated URL and preserves affiliate bytes", () => {
  const inputs = [
    [
      "example.invalid/path?affiliate=a%2Fb&sub_id=1+2#photo",
      "https://example.invalid/path?affiliate=a%2Fb&sub_id=1+2#photo",
    ],
    [
      "  https://example.invalid/path?x=%2f&x=+&a=%26#photo  ",
      "https://example.invalid/path?x=%2f&x=+&a=%26#photo",
    ],
    [
      "HTTPS://EXAMPLE.invalid/Case?x=%2f",
      "HTTPS://EXAMPLE.invalid/Case?x=%2f",
    ],
    ["http://localhost:3205/path", "http://localhost:3205/path"],
    ["localhost:3205/path", "https://localhost:3205/path"],
    ["example.invalid:8443/path", "https://example.invalid:8443/path"],
    ["[::1]:3205/path", "https://[::1]:3205/path"],
    [
      "example.invalid/?next=javascript%3Aalert%281%29",
      "https://example.invalid/?next=javascript%3Aalert%281%29",
    ],
  ];
  for (const type of ["LINK", "IMAGE"] as const)
    for (const [url, expected] of inputs) {
      assert.equal(
        serverLinkSchema.parse({ type, url, label: "Audit" }).url,
        expected,
      );
      assert.deepEqual(validateLinkUrl(url, type), {
        valid: true,
        sanitized: expected,
      });
    }
});

test("media links normalize their URL and continue enforcing the provider", () => {
  for (const [type, url] of [
    ["YOUTUBE", "www.youtube.com/watch?v=abcdefghijk"],
    ["SPOTIFY", "open.spotify.com/track/abc123"],
    ["SOUNDCLOUD", "soundcloud.com/test/track"],
    ["MAP", "www.google.com/maps?q=-23,-46&name=Test"],
  ] as const) {
    assert.equal(
      serverLinkSchema.parse({ type, url, label: "Audit" }).url,
      "https://" + url,
    );
    assert.equal(
      serverLinkSchema.safeParse({
        type,
        url: "javascript://" + url,
        label: "Audit",
      }).success,
      false,
    );
    assert.equal(
      serverLinkSchema.safeParse({
        type,
        url: "https://example.invalid",
        label: "Audit",
      }).success,
      false,
    );
  }
});

test("product destinations retain their exact tracking parameters", () => {
  const url =
    "https://br.shein.com/Product-p-37343015.html?affiliate=a%2Fb&sub_id=1+2&x=%2f#photo";
  const input = {
    label: "Product",
    type: "LINK" as const,
    url,
    productConfig: {
      merchant: "shein" as const,
      sourceUrl: url,
      images: ["https://img.ltwebstatic.com/test.jpg"],
    },
  };
  assert.equal(serverLinkSchema.parse(input).url, url);
  assert.equal(
    serverLinkSchema.safeParse({
      ...input,
      url: "javascript://br.shein.com/Product-p-37343015.html",
    }).success,
    false,
  );
});

test("headers, text and contact links retain their own URL semantics", () => {
  for (const [type, url, expected] of [
    ["HEADER", "#", "#"],
    ["TEXT", "", ""],
    ["EMAIL", "  test@example.invalid  ", "test@example.invalid"],
    ["PHONE", "  +55 (11) 1234-5678  ", "+55 (11) 1234-5678"],
    ["WHATSAPP", "+551112345678", "+551112345678"],
  ] as const)
    assert.equal(
      serverLinkSchema.parse({ type, url, label: "Audit" }).url,
      expected,
    );
});
