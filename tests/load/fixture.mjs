import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { encode } from "next-auth/jwt";
import { randomUUID } from "node:crypto";
const url = new URL(process.env.GATREE_DATABASE_URL || "http://invalid");
if (
  process.env.GATREE_K6_FIXTURE_ONLY !== "1" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/gatree_k6" ||
  url.searchParams.get("schema") !== "gatree_v2"
)
  throw Error("Fixture requires the dedicated local gatree_k6 database");
const pool = new pg.Pool({ connectionString: url.toString() });
const db = new PrismaClient({
  adapter: new PrismaPg(pool, { schema: "gatree_v2" }),
});
try {
  if ((await db.user.count()) !== 0)
    throw Error("Fixture refuses to seed a nonempty database");
  const user = await db.user.create({
    data: { id: "k6-user", name: "K6 Fixture", email: "k6@example.invalid" },
  });
  const treeIds = [];
  const slugs = [],
    linkIds = [];
  const destination = "https://example.com/k6-product?affiliate_id=preserved";
  for (let i = 0; i < 3; i++) {
    const tree = await db.tree.create({
      data: {
        id: `k6-tree-${i}`,
        userId: user.id,
        title: `K6 Store ${i + 1}`,
        slug: `k6-store-${i}`,
        background: { type: "solid", value: "#14170f" },
        productLayout: ["grid", "list", "compact"][i],
        linkStyle: {
          variant: "filled",
          radius: "rounded",
          bgColor: "#f2d456",
          textColor: "#171a11",
        },
        createdAt: new Date(Date.now() - 30 * 86400000),
      },
    });
    slugs.push(tree.slug);
    treeIds.push(tree.id);
    for (let j = 0; j < 20; j++) {
      const product = j < 12;
      const link = await db.link.create({
        data: {
          id: `k6-link-${i}-${j}`,
          treeId: tree.id,
          label: product
            ? `Produto de exemplo ${j + 1}`
            : `Link de exemplo ${j + 1}`,
          url: product
            ? "https://br.shein.com/K6-p-12345678.html"
            : destination,
          position: j,
          ...(product
            ? {
                productConfig: {
                  merchant: "shein",
                  sourceUrl: "https://br.shein.com/K6-p-12345678.html",
                  images: [
                    "https://img.ltwebstatic.com/images3_pi/k6-fixture.jpg",
                  ],
                },
              }
            : {}),
        },
      });
      if (j === 19) linkIds.push(link.id);
    }
  }
  for (let batch = 0; batch < 20; batch++)
    await db.analyticsEvent.createMany({
      data: Array.from({ length: 1000 }, (_, offset) => {
        const index = batch * 1000 + offset,
          tree = index % 3,
          click = index % 4 === 0;
        return {
          sourceType: click ? "link_click" : "tree_view",
          sourceId: click ? `k6-link-${tree}-${index % 20}` : `k6-tree-${tree}`,
          country: index % 3 ? "BR" : "US",
          region: "SP",
          city: "Cidade de teste",
          device: index % 2 ? "mobile" : "desktop",
          browser: "LoadTest",
          referrer: "load-test",
          createdAt: new Date(
            Date.now() - (index % 14) * 86400000 - (index % 86400) * 1000,
          ),
        };
      }),
    });
  const sessionCount = Number(process.env.GATREE_K6_SESSION_COUNT || 1);
  if (!Number.isInteger(sessionCount) || sessionCount < 1 || sessionCount > 100)
    throw Error("Invalid local session count");
  const sessionCookies = [];
  for (let i = 0; i < sessionCount; i++) {
    const sessionId = randomUUID();
    await db.session.create({
      data: {
        id: sessionId,
        sessionToken: sessionId,
        userId: user.id,
        expires: new Date(Date.now() + 3600000),
        device: "k6 local fixture " + i,
      },
    });
    const cookieName = "authjs.session-token";
    const token = await encode({
      secret: process.env.AUTH_SECRET,
      salt: cookieName,
      token: {
        id: user.id,
        sub: user.id,
        sessionId,
        name: "K6 Fixture",
        email: user.email,
      },
      maxAge: 3600,
    });
    sessionCookies.push(cookieName + "=" + token);
  }
  console.log(
    JSON.stringify({
      slugs,
      treeIds,
      linkIds,
      destination,
      sessionCookie: sessionCookies[0],
      sessionCookies,
      seededEvents: 20000,
    }),
  );
} finally {
  await db.$disconnect();
  await pool.end();
}
