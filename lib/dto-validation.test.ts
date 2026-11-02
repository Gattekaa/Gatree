import assert from "node:assert/strict";
import test from "node:test";
import {
  THEME_CATEGORIES,
  DEFAULT_BACKGROUND,
  DEFAULT_LINK_STYLE,
} from "./constants";
import { backgroundSchema, treeAppearanceSchema } from "./tree-appearance";
import {
  createLinkInputSchema,
  updateLinkInputSchema,
  linkBooleanSchema,
} from "./link-input";

const style = {
  variant: "filled",
  radius: "rounded",
  bgColor: "#000",
  textColor: "#fff",
};
const animated = { type: "animated", value: "stars", config: { base: "#000" } };

test("appearance DTO rejects extra attributes at every owned level", () => {
  for (const input of [
    { userId: "another-user" },
    { customDomain: "extra.invalid" },
    { background: { ...animated, extra: true } },
    { background: { ...animated, config: { base: "#000", extra: true } } },
    { linkStyle: { ...style, extra: true } },
    {
      socialIcons: [
        { platform: "github", url: "https://github.com/test", extra: true },
      ],
    },
    JSON.parse(
      '{"background":{"type":"solid","value":"#000","__proto__":{"polluted":true}}}',
    ),
  ])
    assert.equal(
      treeAppearanceSchema.safeParse(input).success,
      false,
      JSON.stringify(input),
    );
});

test("appearance DTO rejects malformed values and ORM update operations", () => {
  for (const input of [
    { background: { ...animated, config: { base: 123 } } },
    { background: { ...animated, value: "not-an-animation" } },
    { background: { type: "solid", value: { set: "#000" } } },
    { background: { set: animated } },
    { background: { type: "unknown", value: "#000" } },
    { linkStyle: { ...style, variant: "unknown" } },
    { linkStyle: { ...style, radius: "unknown" } },
    { linkStyle: { ...style, textColor: 123 } },
    { linkStyle: { ...style, bgColor: "url(https://extra.invalid)" } },
    { linkStyle: { ...style, shadowColor: { set: "#000" } } },
    { avatar: { set: "https://extra.invalid/a.png" } },
    null,
    [],
    "invalid",
  ])
    assert.equal(
      treeAppearanceSchema.safeParse(input).success,
      false,
      JSON.stringify(input),
    );
});

test("existing themes, defaults and editor background variants remain valid", () => {
  for (const theme of THEME_CATEGORIES.flatMap((category) => category.themes)) {
    assert.equal(
      treeAppearanceSchema.safeParse({
        background: theme.background,
        linkStyle: theme.linkStyle,
        theme: theme.id,
      }).success,
      true,
      theme.id,
    );
  }
  assert.ok(
    treeAppearanceSchema.safeParse({
      background: DEFAULT_BACKGROUND,
      linkStyle: DEFAULT_LINK_STYLE,
    }).success,
  );
  for (const input of [
    { type: "solid", value: "rgba(0, 0, 0, 0.5)" },
    { type: "gradient", value: "linear-gradient(45deg, #000 0%, #fff 100%)" },
    { type: "image", value: "https://i.imgur.com/example.png" },
    { type: "image", value: "/uploads/images/user/example.webp" },
    { type: "animated", value: "matrix" },
    animated,
  ])
    assert.ok(backgroundSchema.safeParse(input).success, JSON.stringify(input));
});

test("appearance output normalizes social URLs without mutating the caller", () => {
  const input = {
    socialIcons: [{ platform: "github", url: "github.com/test" }],
    theme: null,
    avatar: null,
  };
  const parsed = treeAppearanceSchema.parse(input);
  assert.equal(parsed.socialIcons![0].url, "https://github.com/test");
  assert.equal(input.socialIcons[0].url, "github.com/test");
  assert.deepEqual(treeAppearanceSchema.parse({}), {});
  assert.ok(
    treeAppearanceSchema.safeParse({
      background: null,
      linkStyle: null,
      socialIcons: null,
    }).success,
  );
});

test("link DTOs reject extra columns, ownership and relation operations", () => {
  for (const extra of [
    { id: "chosen-id" },
    { treeId: "another-tree" },
    { userId: "another-user" },
    { tree: { connect: { id: "another-tree" } } },
    { position: -1 },
    { priority: true },
    { createdAt: "2000-01-01" },
    { unexpected: "extra" },
  ]) {
    assert.equal(
      createLinkInputSchema.safeParse({
        label: "Valid",
        url: "https://example.invalid",
        ...extra,
      }).success,
      false,
    );
    assert.equal(updateLinkInputSchema.safeParse(extra).success, false);
  }
  assert.equal(
    createLinkInputSchema.safeParse({
      label: "Valid",
      url: "https://example.invalid",
      enabled: false,
    }).success,
    false,
  );
});

test("link DTOs reject scalar operators, coercion and malformed bodies", () => {
  for (const input of [
    { enabled: { set: false } },
    { enabled: "false" },
    { enabled: 0 },
    { enabled: null },
    { thumbnail: { set: "https://example.invalid/a.png" } },
    { label: { set: "new" } },
    { url: { set: "https://example.invalid" } },
    { icon: { set: null } },
    { type: { set: "LINK" } },
    { scheduledStart: { set: null } },
    { bgColor: { set: "#000" } },
    { scheduledStart: "invalid" },
    { scheduledEnd: "2026-02-30T10:00:00Z" },
    null,
    [],
    "invalid",
  ])
    assert.equal(
      updateLinkInputSchema.safeParse(input).success,
      false,
      JSON.stringify(input),
    );
  for (const input of [{ set: false }, "false", 0, null, [], {}])
    assert.equal(linkBooleanSchema.safeParse(input).success, false);
  assert.equal(linkBooleanSchema.parse(false), false);
  assert.equal(linkBooleanSchema.parse(true), true);
});

test("link partial patches preserve omissions and accept scalar resets and ISO dates", () => {
  assert.deepEqual(updateLinkInputSchema.parse({ enabled: false }), {
    enabled: false,
  });
  assert.deepEqual(updateLinkInputSchema.parse({}), {});
  assert.deepEqual(
    updateLinkInputSchema.parse({
      thumbnail: null,
      bgColor: null,
      scheduledEnd: null,
    }),
    { thumbnail: null, bgColor: null, scheduledEnd: null },
  );
  const input = {
    label: "Valid",
    url: "https://example.invalid",
    scheduledStart: "2026-11-01T10:00:00Z",
    scheduledEnd: "2026-11-02T10:00:00-03:00",
    thumbnail: "/uploads/thumbnails/user/test.png",
  };
  assert.equal(createLinkInputSchema.parse(input).type, "LINK");
  assert.ok(
    createLinkInputSchema.safeParse({
      label: "Valid",
      url: "https://example.invalid",
      thumbnail: "",
      scheduledStart: "",
      scheduledEnd: null,
    }).success,
  );
});

test("image and appearance inputs reject unsafe schemes and malformed CSS", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,example",
    "https://user:password@example.invalid/a.png",
    "/uploads/../private.png",
    "//example.invalid/a.png",
  ]) {
    assert.equal(
      treeAppearanceSchema.safeParse({ avatar: value }).success,
      false,
      value,
    );
    assert.equal(
      updateLinkInputSchema.safeParse({ thumbnail: value }).success,
      false,
      value,
    );
  }
  assert.equal(
    treeAppearanceSchema.safeParse({
      background: {
        type: "gradient",
        value: "linear-gradient(#000,#fff);display:none",
      },
    }).success,
    false,
  );
});
