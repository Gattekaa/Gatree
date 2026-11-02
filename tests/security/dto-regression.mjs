// Disposable local audit harness; source under review is never modified.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const source = process.cwd();
const output = resolve(process.argv[2]);
const scratch = join(output, "security-modules");
const database = new URL(process.env.GATREE_DATABASE_URL || "http://invalid");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/gatree_k6");
assert.equal(process.env.GATREE_K6_FIXTURE_ONLY, "1");
await mkdir(scratch, { recursive: true });
await writeFile(
  join(scratch, "auth.mjs"),
  "export const auth = async () => globalThis.auditSession;",
);
await writeFile(
  join(scratch, "cache.mjs"),
  "export const revalidatePath = () => {};",
);
await writeFile(
  join(scratch, "headers.mjs"),
  "export const headers = async () => new Headers();",
);
const compiled = new Map();
async function compile(file) {
  file = resolve(file);
  if (compiled.has(file)) return compiled.get(file);
  const dest = join(scratch, `module-${compiled.size}.mjs`);
  compiled.set(file, dest);
  let text = await readFile(file, "utf8");
  text = text.replace(/import "server-only";/g, "");
  if (file.endsWith("/lib/db.ts"))
    text = text.replace(
      "const pool = new Pool(",
      "const pool = globalThis.auditPool = new Pool(",
    );
  let js = ts.transpileModule(text, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const specs = [
    ...js.matchAll(/(?:from\s*|import\s*\()(["'])([^"']+)\1/g),
  ].map((x) => x[2]);
  for (const spec of new Set(specs)) {
    let target;
    if (spec === "@/lib/auth") target = join(scratch, "auth.mjs");
    else if (spec === "next/cache") target = join(scratch, "cache.mjs");
    else if (spec === "next/headers") target = join(scratch, "headers.mjs");
    else if (spec === "next/server") {
      js = js.replaceAll('"next/server"', '"next/server.js"');
      continue;
    } else if (spec.startsWith("@/") || spec.startsWith(".")) {
      const base = spec.startsWith("@/")
        ? join(source, spec.slice(2))
        : resolve(dirname(file), spec);
      let resolved;
      for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx"])
        try {
          await readFile(base + ext);
          resolved = base + ext;
          break;
        } catch {}
      if (!resolved) throw Error("Unresolved local dependency " + spec);
      target = await compile(resolved);
    }
    if (target)
      js = js.replaceAll(
        JSON.stringify(spec),
        JSON.stringify(pathToFileURL(target).href),
      );
  }
  await writeFile(dest, js);
  return dest;
}
const load = async (file) =>
  import(pathToFileURL(await compile(join(source, file))).href);
const { db } = await load("lib/db.ts");
const tree = await load("actions/tree.ts"),
  links = await load("actions/link.ts"),
  short = await load("actions/short-link.ts"),
  affiliate = await load("actions/affiliate.ts"),
  sessions = await load("actions/session.ts");
const results = [];
async function check(name, fn) {
  await fn();
  results.push({ name, status: "pass" });
  console.log("PASS " + name);
}
async function fingerprint() {
  const state = await Promise.all([
    db.tree.findMany({ orderBy: { id: "asc" } }),
    db.link.findMany({ orderBy: { id: "asc" } }),
    db.shortLink.findMany({ orderBy: { id: "asc" } }),
    db.affiliateDraft.findMany({ orderBy: { id: "asc" } }),
    db.session.findMany({ orderBy: { id: "asc" } }),
  ]);
  return createHash("sha256").update(JSON.stringify(state)).digest("hex");
}
const capture = {
  capture: {
    version: 1,
    merchant: "shein",
    sourceUrl: "https://br.shein.com/Test-p-37343015.html",
    title: "Audit product",
    images: ["https://img.ltwebstatic.com/audit.jpg"],
  },
  destinationUrl: "https://br.shein.com/Test-p-37343015.html",
};
const draftA = "00000000-0000-4000-8000-000000000001",
  draftB = "00000000-0000-4000-8000-000000000002";
try {
  await db.user.create({
    data: { id: "audit-b", email: "audit-b@example.invalid" },
  });
  await db.tree.create({
    data: {
      id: "audit-b-tree",
      slug: "audit-b-tree",
      title: "Private B",
      userId: "audit-b",
      status: "INACTIVE",
    },
  });
  await db.link.create({
    data: {
      id: "audit-b-link",
      treeId: "audit-b-tree",
      label: "Private B link",
      url: "https://example.invalid/b",
    },
  });
  await db.shortLink.create({
    data: {
      id: "audit-b-short",
      slug: "audit-b-short",
      url: "https://example.invalid/b",
      userId: "audit-b",
    },
  });
  await db.session.create({
    data: {
      id: "audit-b-session",
      sessionToken: "audit-b-session",
      userId: "audit-b",
      expires: new Date(Date.now() + 3600000),
    },
  });
  await db.affiliateDraft.createMany({
    data: [
      { id: draftA, userId: "k6-user", data: capture },
      { id: draftB, userId: "audit-b", data: capture },
    ],
  });
  globalThis.auditSession = {
    user: { id: "k6-user" },
    sessionId: "audit-a-session",
  };
  const blocked = {
    updateTree: () => tree.updateTree("audit-b-tree", { title: "hijacked" }),
    updateTreeAppearance: () =>
      tree.updateTreeAppearance("audit-b-tree", { theme: "hijacked" }),
    deleteTree: () => tree.deleteTree("audit-b-tree"),
    createLink: () =>
      links.createLink("audit-b-tree", {
        label: "hijacked",
        url: "https://example.invalid/a",
      }),
    updateLink: () => links.updateLink("audit-b-link", { label: "hijacked" }),
    deleteLink: () => links.deleteLink("audit-b-link"),
    reorderForeignTree: () =>
      links.reorderLinks("audit-b-tree", ["audit-b-link"]),
    reorderForeignLink: () => links.reorderLinks("k6-tree-0", ["audit-b-link"]),
    toggleLink: () => links.toggleLink("audit-b-link", false),
    toggleLinkPriority: () => links.toggleLinkPriority("audit-b-link"),
    setPriorityLink: () => links.setPriorityLink("audit-b-link", true),
    updateShortLink: () =>
      short.updateShortLink("audit-b-short", { title: "hijacked" }),
    deleteShortLink: () => short.deleteShortLink("audit-b-short"),
    saveForeignDraft: () => affiliate.saveAffiliateDraft(draftB, capture),
    publishForeignDraft: () =>
      affiliate.publishAffiliateDraft(draftB, "k6-tree-0", capture),
    publishIntoForeignTree: () =>
      affiliate.publishAffiliateDraft(draftA, "audit-b-tree", capture),
    revokeForeignSession: () => sessions.revokeSession("audit-b-session"),
  };
  const stateBefore = await fingerprint();
  for (const [name, call] of Object.entries(blocked))
    await check("cross-account " + name, async () =>
      assert.ok((await call())?.error),
    );
  await check("cross-account deleteAffiliateDraft has no effect", async () => {
    await affiliate.deleteAffiliateDraft(draftB);
    assert.ok(await db.affiliateDraft.findUnique({ where: { id: draftB } }));
  });
  assert.equal(
    await fingerprint(),
    stateBefore,
    "Foreign operations must not change either account",
  );
  const routes = [
    ["app/api/trees/[slug]/route.ts", { slug: "audit-b-tree" }],
    ["app/api/trees/[slug]/analytics/route.ts", { slug: "audit-b-tree" }],
    ["app/api/export/[treeId]/route.ts", { treeId: "audit-b-tree" }],
    ["app/api/qrcode/[treeId]/route.ts", { treeId: "audit-b-tree" }],
    ["app/api/short-links/[slug]/route.ts", { slug: "audit-b-short" }],
    [
      "app/api/short-links/[slug]/analytics/route.ts",
      { slug: "audit-b-short" },
    ],
    ["app/api/short-links/[slug]/qrcode/route.ts", { slug: "audit-b-short" }],
  ];
  for (const [file, params] of routes) {
    const { GET } = await load(file);
    await check("cross-account GET " + file, async () =>
      assert.equal(
        (
          await GET(new Request("http://localhost/api/audit"), {
            params: Promise.resolve(params),
          })
        ).status,
        403,
      ),
    );
  }
  for (const [file, params] of routes) {
    const { GET } = await load(file);
    globalThis.auditSession = null;
    await check("anonymous GET " + file, async () =>
      assert.equal(
        (
          await GET(new Request("http://localhost/api/audit"), {
            params: Promise.resolve(params),
          })
        ).status,
        401,
      ),
    );
  }
  for (const [name, call] of Object.entries(blocked))
    await check("anonymous " + name, async () =>
      assert.ok((await call())?.error),
    );
  globalThis.auditSession = {
    user: { id: "k6-user" },
    sessionId: "audit-a-session",
  };
  for (const file of [
    "app/api/trees/route.ts",
    "app/api/short-links/route.ts",
    "app/api/short-links/kpis/route.ts",
  ]) {
    const { GET } = await load(file);
    await check("list scoped " + file, async () => {
      const r = await GET(new Request("http://localhost/api/audit"));
      assert.equal(r.status, 200);
      assert.ok(!JSON.stringify(await r.json()).includes("audit-b"));
    });
  }
  await check(
    "createTree ignores ownership and nested ORM attributes",
    async () => {
      const row = await tree.createTree({
        title: "Audit overposting",
        slug: "audit-overpost",
        id: "chosen-id",
        userId: "audit-b",
        user: { connect: { id: "audit-b" } },
        links: { create: { label: "nested", url: "https://example.invalid" } },
      });
      assert.equal(row.userId, "k6-user");
      assert.notEqual(row.id, "chosen-id");
      assert.equal(await db.link.count({ where: { treeId: row.id } }), 0);
    },
  );
  await check(
    "updateTree rejects ownership and nested ORM attributes",
    async () => {
      for (const payload of [
        { userId: "audit-b" },
        { user: { connect: { id: "audit-b" } } },
        { links: { deleteMany: {} } },
        { createdAt: "2000-01-01" },
      ])
        assert.ok((await tree.updateTree("k6-tree-0", payload)).error);
    },
  );
  await check(
    "createLink rejects owner, tree reassignment, enabled and nested attributes",
    async () => {
      const before = await fingerprint();
      const row = await links.createLink("k6-tree-0", {
        label: "Audit link",
        url: "https://example.invalid/a",
        id: "chosen-link",
        treeId: "audit-b-tree",
        tree: { connect: { id: "audit-b-tree" } },
        enabled: false,
        priority: true,
        position: -100,
      });
      assert.equal(row.error, "errors.invalidData");
      assert.equal(await fingerprint(), before);
    },
  );
  await check(
    "updateLink rejects foreign tree reassignment and nested writes",
    async () => {
      const before = await fingerprint();
      const row = await links.updateLink("k6-link-0-19", {
        label: "Audit update",
        treeId: "audit-b-tree",
        tree: { connect: { id: "audit-b-tree" } },
        id: "audit-b-link",
        position: -100,
      });
      assert.equal(row.error, "errors.invalidData");
      assert.equal(await fingerprint(), before);
    },
  );
  await check(
    "short link create/update ignore owner and sensitive attributes",
    async () => {
      const row = await short.createShortLink({
        url: "https://example.invalid/a",
        customSlug: "audit-overpost",
        id: "chosen-short",
        userId: "audit-b",
        user: { connect: { id: "audit-b" } },
        passwordHash: "chosen-hash",
      });
      assert.equal(row.userId, "k6-user");
      assert.notEqual(row.id, "chosen-short");
      assert.equal(row.passwordHash, null);
      const updated = await short.updateShortLink(row.id, {
        title: "Audit",
        userId: "audit-b",
        slug: "audit-b-short",
        passwordHash: "chosen-hash",
        user: { connect: { id: "audit-b" } },
      });
      assert.equal(updated.userId, "k6-user");
      assert.equal(updated.slug, "audit-overpost");
      assert.equal(updated.passwordHash, null);
    },
  );
  await check(
    "affiliate payload rejects added owner and publication attributes",
    async () => {
      assert.ok(
        (
          await affiliate.saveAffiliateDraft(draftA, {
            ...capture,
            userId: "audit-b",
            publishedLinkId: "audit-b-link",
          })
        ).error,
      );
    },
  );
  const invalidAppearance = [
    { background: { type: "animated", value: "stars", config: { base: 123 } } },
    {
      background: {
        type: "animated",
        value: "stars",
        config: { base: "#000", extra: true },
      },
    },
    { background: { type: "solid", value: "#000", extra: true } },
    {
      linkStyle: {
        variant: "filled",
        radius: "rounded",
        bgColor: "#000",
        textColor: "#fff",
        extra: true,
      },
    },
    {
      linkStyle: {
        variant: "invalid",
        radius: "invalid",
        bgColor: { bad: true },
        textColor: 123,
      },
    },
    { userId: "audit-b" },
    { customDomain: "attacker.invalid" },
    { background: { set: { type: "solid", value: "#000" } } },
    {
      socialIcons: [
        { platform: "github", url: "https://github.com/test", extra: true },
      ],
    },
    { avatar: { set: "https://example.invalid/a.png" } },
    null,
    [],
    "invalid",
  ];
  for (const [index, payload] of invalidAppearance.entries())
    await check("appearance rejection " + index, async () => {
      const before = await fingerprint();
      assert.equal(
        (await tree.updateTreeAppearance("k6-tree-0", payload)).error,
        "errors.invalidData",
      );
      assert.equal(
        await fingerprint(),
        before,
        "Invalid appearance must not be written",
      );
    });
  const invalidLinks = [
    { enabled: { set: false } },
    { enabled: "false" },
    { thumbnail: { set: "https://example.invalid/raw.png" } },
    { thumbnail: "javascript:alert(1)" },
    { scheduledStart: "invalid" },
    { scheduledEnd: { set: null } },
    { label: { set: "bad" } },
    { url: { set: "https://example.invalid" } },
    { position: -1 },
    { treeId: "audit-b-tree" },
    { userId: "audit-b" },
    { productConfig: { merchant: "shopee", images: [], extra: true } },
    null,
    [],
    "invalid",
  ];
  for (const [index, payload] of invalidLinks.entries())
    await check("link update rejection " + index, async () => {
      const before = await fingerprint();
      assert.equal(
        (await links.updateLink("k6-link-0-19", payload)).error,
        "errors.invalidData",
      );
      assert.equal(await fingerprint(), before);
    });
  for (const payload of [
    { thumbnail: { set: "https://example.invalid/raw.png" } },
    { scheduledStart: "invalid" },
    { extra: true },
    { enabled: false },
  ])
    await check(
      "link create rejection " + JSON.stringify(payload),
      async () => {
        const before = await fingerprint();
        assert.equal(
          (
            await links.createLink("k6-tree-0", {
              label: "Valid",
              url: "https://example.invalid",
              ...payload,
            })
          ).error,
          "errors.invalidData",
        );
        assert.equal(await fingerprint(), before);
      },
    );
  // Rejection must happen before priority updateMany can clear another link.
  await db.link.update({
    where: { id: "k6-link-0-18" },
    data: { priority: true },
  });
  for (const payload of [{ set: false }, "false", 0, null, []])
    for (const fn of [links.toggleLink, links.setPriorityLink])
      await check(fn.name + " rejects " + JSON.stringify(payload), async () => {
        const before = await fingerprint();
        assert.equal(
          (await fn("k6-link-0-19", payload)).error,
          "errors.invalidData",
        );
        assert.equal(await fingerprint(), before);
      });
  await check(
    "valid appearance persists normalized data and renders",
    async () => {
      const row = await tree.updateTreeAppearance("k6-tree-0", {
        background: {
          type: "animated",
          value: "stars",
          config: { base: "linear-gradient(180deg, #000 0%, #111 100%)" },
        },
        linkStyle: {
          variant: "brutal",
          radius: "sharp",
          bgColor: "#000",
          textColor: "rgba(255, 255, 255, 0.5)",
          shadowColor: "#fff",
        },
        socialIcons: [{ platform: "github", url: "github.com/test" }],
        productLayout: "grid",
        theme: null,
        avatar: "/uploads/avatars/k6-user/test.png",
      });
      assert.equal(row.socialIcons[0].url, "https://github.com/test");
      const { AnimatedBackground } = await load(
        "components/public/animated-background.tsx",
      );
      assert.ok(
        renderToStaticMarkup(
          React.createElement(
            AnimatedBackground,
            { variant: "stars", config: row.background.config },
            "Audit",
          ),
        ),
      );
    },
  );
  await check(
    "valid link creation, partial update, product and Instagram normalization",
    async () => {
      const row = await links.createLink("k6-tree-0", {
        label: "Valid",
        url: "https://example.invalid",
        scheduledStart: "2026-11-01T10:00:00Z",
        scheduledEnd: "2026-11-02T10:00:00Z",
        thumbnail: "/uploads/thumbnails/k6-user/test.png",
        bgColor: "#fff",
      });
      assert.equal(row.type, "LINK");
      assert.ok(row.scheduledStart instanceof Date);
      const updated = await links.updateLink(row.id, {
        enabled: false,
        scheduledEnd: null,
        thumbnail: null,
        textColor: "#000",
      });
      assert.equal(updated.enabled, false);
      assert.equal(updated.scheduledEnd, null);
      assert.equal(updated.thumbnail, null);
      assert.equal(updated.label, "Valid");
      const product = await links.createLink("k6-tree-0", {
        label: "Product",
        url: capture.destinationUrl,
        productConfig: {
          merchant: "shein",
          sourceUrl: capture.capture.sourceUrl,
          images: capture.capture.images,
        },
      });
      assert.equal(product.thumbnail, capture.capture.images[0]);
      const insta = await links.createLink("k6-tree-0", {
        label: "Instagram",
        url: "https://instagram.com/test",
        icon: "instagram",
        instagramConfig: {
          mode: "posts",
          posts: ["https://instagram.com/reel/ABC123/?utm_source=test"],
        },
      });
      assert.deepEqual(insta.instagramConfig.posts, [
        "https://www.instagram.com/reel/ABC123/",
      ]);
      const invalidEnd = await links.updateLink(row.id, {
        scheduledEnd: "2026-10-31T10:00:00Z",
      });
      assert.equal(invalidEnd.error, "errors.endDateAfterStart");
      const enabled = await links.toggleLink(row.id, true);
      assert.equal(enabled.enabled, true);
      const featured = await links.setPriorityLink(row.id, true);
      assert.equal(featured.priority, true);
      assert.equal(
        (await db.link.findUnique({ where: { id: "k6-link-0-18" } })).priority,
        false,
      );
    },
  );
  for (const type of ["LINK", "IMAGE"]) {
    for (const url of [
      "javascript://example.invalid/%0Adocument.documentElement.dataset.xss='executed'",
      "JaVaScRiPt://example.invalid/a",
      "java\tscript://example.invalid/a",
      "data://example.invalid/a",
      "vbscript://example.invalid/a",
      "ftp://example.invalid/a",
      "https:/example.invalid/a",
      "//example.invalid/a",
      "https://user:password@example.invalid/a",
    ]) {
      await check(
        `${type} URL scheme rejected on create/update: ${JSON.stringify(url)}`,
        async () => {
          const before = await fingerprint();
          assert.equal(
            (
              await links.createLink("k6-tree-0", {
                label: "URL audit",
                type,
                url,
              })
            ).error,
            "errors.invalidData",
          );
          assert.equal(
            (await links.updateLink("k6-link-0-19", { type, url })).error,
            "errors.invalidData",
          );
          assert.equal(
            await fingerprint(),
            before,
            "Rejected URLs must not cause any write",
          );
        },
      );
    }
  }
  await check(
    "create/update persist the validated URL without rewriting tracking bytes",
    async () => {
      const input =
        "example.invalid/path?affiliate=a%2Fb&sub_id=1+2&x=%2f#photo";
      const created = await links.createLink("k6-tree-0", {
        label: "URL",
        url: input,
      });
      assert.equal(created.url, "https://" + input);
      assert.equal(
        (await db.link.findUnique({ where: { id: created.id } })).url,
        "https://" + input,
      );
      const changed = await links.updateLink(created.id, {
        url: "  https://example.invalid/new?x=%2f&x=+&a=%26#photo  ",
      });
      assert.equal(
        changed.url,
        "https://example.invalid/new?x=%2f&x=+&a=%26#photo",
      );
      const partial = await links.updateLink(created.id, {
        label: "Partial patch",
      });
      assert.equal(partial.url, changed.url);
      const image = await links.updateLink(created.id, {
        type: "IMAGE",
        url: "example.invalid/image.png?x=%2f",
      });
      assert.equal(image.url, "https://example.invalid/image.png?x=%2f");
      const media = await links.createLink("k6-tree-0", {
        label: "YouTube",
        type: "YOUTUBE",
        url: "www.youtube.com/watch?v=abcdefghijk",
      });
      assert.equal(media.url, "https://www.youtube.com/watch?v=abcdefghijk");
      const productUrl =
        capture.destinationUrl + "?affiliate=a%2Fb&sub_id=1+2&x=%2f#photo";
      const product = await links.createLink("k6-tree-0", {
        label: "Product",
        url: productUrl,
        productConfig: {
          merchant: "shein",
          sourceUrl: capture.capture.sourceUrl,
          images: capture.capture.images,
        },
      });
      assert.equal(product.url, productUrl);
      assert.equal(
        (await links.updateLink(product.id, { label: "New label" })).url,
        productUrl,
      );
    },
  );
  await check(
    "a type-only edit cannot activate a stored unsafe URL",
    async () => {
      const header = await links.createLink("k6-tree-0", {
        label: "Header",
        type: "HEADER",
        url: "javascript://example.invalid/a",
      });
      const before = await fingerprint();
      assert.equal(
        (await links.updateLink(header.id, { type: "LINK" })).error,
        "errors.invalidData",
      );
      assert.equal(await fingerprint(), before);
      const valid = await links.updateLink(header.id, {
        type: "LINK",
        url: "example.invalid/path",
      });
      assert.equal(valid.url, "https://example.invalid/path");
    },
  );
  const result = {
    source,
    scope:
      "Local direct action/handler tests with real PostgreSQL and stubbed auth/cache/headers; no production",
    checks: results.length,
    results,
    invalidWritesRejected: true,
    ownershipEnforced: true,
    validEditorInputsAccepted: true,
    urlSchemesRejected: true,
    validatedUrlPersisted: true,
    affiliateParametersPreserved: true,
  };
  await writeFile(
    join(output, "dto-regression.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({ checks: results.length, invalidWritesRejected: true }),
  );
} finally {
  await db.$disconnect();
  await globalThis.auditPool?.end();
  await rm(scratch, { recursive: true, force: true });
}
