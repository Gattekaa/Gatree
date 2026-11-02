// Real PostgreSQL comparison against the pre-optimization implementation.
// Imported only by --analytics-parity; never bundled into the application.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import ts from "typescript";
const baseline = "853555e";
const url = new URL(process.env.GATREE_DATABASE_URL || "http://invalid");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/gatree_k6");
assert.equal(process.env.GATREE_K6_FIXTURE_ONLY, "1");
const directory = resolve(process.argv[2]);
const scratch = join(directory, "parity-modules");
await mkdir(scratch, { recursive: true });
async function compile(name, file, reference = false) {
  let source = reference
    ? execFileSync("git", ["show", `${baseline}:${file}`], { encoding: "utf8" })
    : await readFile(file, "utf8");
  source = source
    .replace(/import "server-only";/g, "")
    .replace(
      /import \{ auth \} from "@\/lib\/auth";/g,
      "const auth = async () => globalThis.__paritySession;",
    );
  if (name === "db")
    source = source
      .replace(
        "const pool = new Pool(",
        "const pool = globalThis.__parityPool = new Pool(",
      )
      .replace(
        "new PrismaClient({ adapter })",
        'new PrismaClient({ adapter, log: [{emit: "event", level: "query"}] })',
      );
  let output = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  output = output
    .replace(
      /from "@\/lib\/([^"/]+)"/g,
      (_, dependency) =>
        `from "./${dependency === "analytics" && reference ? "analytics-old" : dependency}.mjs"`,
    )
    .replaceAll('from "next/server"', 'from "next/server.js"');
  await writeFile(join(scratch, name + ".mjs"), output);
}
for (const name of [
  "db",
  "geolocation",
  "social-platforms",
  "social-clicks",
  "insights",
  "analytics",
])
  await compile(name, `lib/${name}.ts`);
await compile("analytics-old", "lib/analytics.ts", true);
await compile("route-old", "app/api/trees/[slug]/analytics/route.ts", true);
await compile("route-new", "app/api/trees/[slug]/analytics/route.ts");
const load = (name) => import(pathToFileURL(join(scratch, name + ".mjs")).href);
const { db } = await load("db");
let queryCount = 0;
db.$on("query", () => {
  queryCount++;
});
const queryCounts = [];
const old = await load("analytics-old"),
  current = await load("analytics");
const beforeRoute = (await load("route-old")).GET,
  afterRoute = (await load("route-new")).GET;
const RealDate = Date;
let now = RealDate.parse("2026-11-01T05:30:00Z");
// Freeze only the test process, including generated insight timestamps.
globalThis.Date = class extends RealDate {
  constructor(...args) {
    super(...(args.length ? args : [now]));
  }
  static now() {
    return now;
  }
};
const periods = ["today", "7d", "30d", "90d", "custom", "invalid"];
const metrics = [
  null,
  "overview",
  "views",
  "clicks",
  "devices",
  "countries",
  "regions",
  "cities",
  "referrers",
  "insights",
  "invalid",
];
const zones = [
  "UTC",
  "America/Sao_Paulo",
  "America/New_York",
  "Europe/Berlin",
  "Asia/Kathmandu",
  "Pacific/Auckland",
];
const instants = [
  "2026-11-01T05:30:00Z",
  "2026-03-08T07:30:00Z",
  "2024-02-29T00:15:00Z",
];
let comparisons = 0;
const cases = [];
async function response(handler, slug, period, metric) {
  const search = new URLSearchParams({ period });
  if (metric) search.set("metric", metric);
  const r = await handler(
    new Request(`http://localhost/api/trees/${slug}/analytics?${search}`),
    { params: Promise.resolve({ slug }) },
  );
  return { status: r.status, body: await r.json() };
}
async function sameRoute(slug, period, metric) {
  const start = queryCount;
  const a = await response(beforeRoute, slug, period, metric);
  const middle = queryCount;
  const b = await response(afterRoute, slug, period, metric);
  if (
    slug === "parity-rich" &&
    period === "7d" &&
    process.env.TZ === "UTC" &&
    now === RealDate.parse(instants[0])
  ) {
    queryCounts.push({
      metric: metric || "full",
      before: middle - start,
      after: queryCount - middle,
    });
  }
  assert.deepStrictEqual(
    b,
    a,
    `${process.env.TZ}/${new Date().toISOString()}/${slug}/${period}/${metric}`,
  );
  comparisons++;
  return b;
}
async function fingerprint() {
  const rows = await db.analyticsEvent.findMany({ orderBy: { id: "asc" } });
  return {
    count: rows.length,
    sha256: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
  };
}
try {
  await db.tree.createMany({
    data: [
      {
        id: "parity-rich",
        slug: "parity-rich",
        title: "Parity",
        userId: "k6-user",
        createdAt: new RealDate("2020-01-01"),
      },
      {
        id: "parity-empty",
        slug: "parity-empty",
        title: "Empty",
        userId: "k6-user",
        createdAt: new RealDate("2026-11-01"),
      },
      {
        id: "parity-zero-views",
        slug: "parity-zero-views",
        title: "Clicks only",
        userId: "k6-user",
        createdAt: new RealDate("2020-01-01"),
      },
    ],
  });
  await db.link.createMany({
    data: ["a", "b", "c", "d"]
      .map((id, position) => ({
        id: "parity-" + id,
        treeId: "parity-rich",
        label: "Link " + id,
        url: "https://example.invalid",
        position,
        icon: position % 2 ? "github" : null,
      }))
      .concat([
        {
          id: "parity-only-click",
          treeId: "parity-zero-views",
          label: "No views",
          url: "https://example.invalid",
          position: 0,
        },
      ]),
  });
  const events = [];
  for (const instant of instants) {
    const anchor = RealDate.parse(instant);
    for (let i = 0; i < 900; i++) {
      const click = i % 4 === 0;
      events.push({
        id: `parity-${events.length}`,
        sourceType: click ? "link_click" : "tree_view",
        sourceId: click
          ? [
              "parity-a",
              "parity-b",
              "parity-c",
              "parity-d",
              "parity-rich:social:instagram",
              "removed-link",
            ][i % 6]
          : "parity-rich",
        createdAt: new RealDate(
          anchor - (i % 181) * 86400000 - (i % 24) * 3600000,
        ),
        country: i % 5 === 0 ? null : "C" + (i % 14),
        region: i % 7 === 0 ? null : "R" + (i % 55),
        city:
          i % 9 === 0
            ? null
            : [
                "S%C3%A3o%20Vicente",
                "São Vicente",
                "Sa\u0303o Vicente",
                "bad%escape",
                "",
              ][i % 5],
        device: i % 3 === 0 ? null : i % 2 ? "mobile" : "desktop",
        browser: i % 4 === 0 ? null : "B" + (i % 3),
        referrer: i % 6 === 0 ? null : "ref" + (i % 14),
      });
    }
    events.push({
      id: `parity-${events.length}`,
      sourceType: "link_click",
      sourceId: "parity-only-click",
      createdAt: new RealDate(anchor),
    });
  }
  // Exact inclusive boundaries and adjacent milliseconds, in each local zone.
  for (const zone of zones)
    for (const instant of instants) {
      process.env.TZ = zone;
      now = RealDate.parse(instant);
      for (const period of periods) {
        const { current: c, previous: p } = old.getPeriodRange(period);
        for (const boundary of [c.start, c.end, p.start, p.end])
          for (const delta of [-1, 0, 1])
            events.push({
              id: `parity-${events.length}`,
              sourceType: "tree_view",
              sourceId: "parity-rich",
              createdAt: new RealDate(boundary.getTime() + delta),
            });
      }
    }
  events.push({
    id: "parity-injection",
    sourceType: "tree_view",
    sourceId: "x' OR true --",
    createdAt: new RealDate(now),
  });
  for (let i = 0; i < events.length; i += 1000)
    await db.analyticsEvent.createMany({ data: events.slice(i, i + 1000) });
  const before = await fingerprint();
  globalThis.__paritySession = { user: { id: "k6-user" } };
  for (const zone of zones)
    for (const instant of instants) {
      process.env.TZ = zone;
      now = RealDate.parse(instant);
      for (const period of periods) {
        for (const source of ["parity-rich", "parity-empty", "x' OR true --"]) {
          assert.deepStrictEqual(
            await current.getTimeSeries("tree_view", source, period),
            await old.getTimeSeries("tree_view", source, period),
            `${zone}/${instant}/${period}/${source}`,
          );
          comparisons++;
        }
        for (const metric of metrics)
          await sameRoute("parity-rich", period, metric);
      }
      for (const slug of ["parity-empty", "parity-zero-views"])
        for (const metric of [null, "insights", "overview", "clicks", "views"])
          await sameRoute(slug, "7d", metric);
      cases.push({ timezone: zone, instant });
      console.log(`Parity: ${zone} ${instant} (${comparisons} comparisons)`);
    }
  for (const session of [null, { user: { id: "another-user" } }]) {
    globalThis.__paritySession = session;
    await sameRoute("parity-rich", "7d", null);
  }
  globalThis.__paritySession = { user: { id: "k6-user" } };
  await sameRoute("missing-tree", "7d", null);
  const after = await fingerprint();
  assert.deepStrictEqual(
    after,
    before,
    "Read-only analytics must not change any event field",
  );
  const first = (await sameRoute("parity-rich", "7d", "overview")).body
    .totalViews;
  await db.analyticsEvent.create({
    data: {
      id: "parity-fresh",
      sourceType: "tree_view",
      sourceId: "parity-rich",
      createdAt: new RealDate(now),
    },
  });
  const fresh = (await sameRoute("parity-rich", "7d", "overview")).body
    .totalViews;
  assert.equal(
    fresh,
    first + 1,
    "Subsequent requests must see a newly inserted event",
  );
  assert.ok(
    queryCounts.find((row) => row.metric === "full").after <
      queryCounts.find((row) => row.metric === "full").before,
    "Full response must execute fewer queries",
  );
  const result = {
    baseline,
    queryCounts,
    comparisons,
    cases,
    strictJSONParity: true,
    before,
    after,
    readOnly: true,
    freshEventVisible: true,
    coverage: [
      "inclusive boundaries ±1ms",
      "current/previous overlap",
      "empty dates",
      "DST and leap day",
      "null dimensions",
      "encoded/Unicode cities",
      "top-N percentages",
      "social/removed link history",
      "rankings and insights",
      "zero-view CTR",
      "401/403/404/400",
      "parameterized source ID",
    ],
  };
  await writeFile(
    join(directory, "analytics-parity.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(
    `PASS: ${comparisons} strict comparisons; ${before.count} unchanged events; fresh event visible.`,
  );
} finally {
  globalThis.Date = RealDate;
  await db.$disconnect();
  await globalThis.__parityPool?.end();
  await rm(scratch, { recursive: true, force: true });
}
