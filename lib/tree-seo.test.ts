import assert from "node:assert/strict";
import test from "node:test";
import { buildTreeSeo } from "./tree-seo";

test("explicit configured metadata wins and is never shortened or rewritten", () => {
  const title = "  Título configurado — " + "🌻".repeat(100);
  const description =
    "Descrição configurada " + "com mais detalhes. ".repeat(20);
  assert.deepEqual(
    buildTreeSeo(
      {
        title: "Nome",
        description: "Bio",
        seoTitle: title,
        seoDescription: description,
      },
      "pt-BR",
    ),
    { title, description },
  );
});

test("name and bio take priority over generated label descriptions", () => {
  assert.deepEqual(
    buildTreeSeo(
      {
        title: "Lua Costa",
        description: "Música e ideias para compartilhar.",
        links: [{ label: "Single", type: "SPOTIFY" }],
      },
      "pt-BR",
    ),
    {
      title: "Lua Costa | Gatree",
      description: "Música e ideias para compartilhar.",
    },
  );
});

test("blank metadata falls back and an empty profile gets localized factual text", () => {
  const pt = buildTreeSeo(
    { title: " \n ", description: " ", seoTitle: "\t", seoDescription: "\n" },
    "pt-BR",
  );
  const en = buildTreeSeo({ title: "" }, "en");
  assert.deepEqual(pt, {
    title: "Gatree",
    description: "Explore links e conteúdos em um só lugar.",
  });
  assert.deepEqual(en, {
    title: "Gatree",
    description: "Explore links and content in one place.",
  });
});

test("English output supports a regional locale and keeps the supplied name", () => {
  assert.deepEqual(
    buildTreeSeo(
      { title: "Nina Sol", links: [{ label: "Tour dates" }] },
      "en-US",
    ),
    {
      title: "Nina Sol | Gatree",
      description: "Explore links and content from Nina Sol: Tour dates.",
    },
  );
});

test("Unicode names and canonically equivalent labels retain accents without duplicates", () => {
  const seo = buildTreeSeo(
    {
      title: "José 花 🌻",
      links: [
        { label: "Mu\u0301sica" },
        { label: "MÚSICA" },
        { label: "Música" },
        { label: "写真" },
        { label: "Novidades 🎨" },
      ],
    },
    "pt-BR",
  );
  assert.equal(seo.title, "José 花 🌻 | Gatree");
  assert.equal(
    seo.description,
    "Explore os links e conteúdos de José 花 🌻: Música, 写真, Novidades 🎨.",
  );
});

test("uses at most three relevant unique labels and never inspects URLs", () => {
  const unreadableUrl = {
    label: "  Meu   portfólio  ",
    type: "LINK",
    get url(): never {
      throw new Error("URLs must not be read");
    },
  };
  const seo = buildTreeSeo(
    {
      title: "Rafa",
      links: [
        { label: "Sobre", type: "HEADER" },
        { label: "Texto da página", type: "text" },
        { label: null },
        { label: "  " },
        unreadableUrl,
        { label: "MEU PORTFÓLIO" },
        { label: "Contato" },
        { label: "Projetos" },
        { label: "Uma quarta opção" },
      ],
    },
    "pt-BR",
  );
  assert.equal(
    seo.description,
    "Explore os links e conteúdos de Rafa: Meu portfólio, Contato, Projetos.",
  );
});

test("fallback descriptions stay within 160 characters and truncate at a word boundary", () => {
  const label = "projetos criativos e fotografias de viagens inesquecíveis "
    .repeat(5)
    .trim();
  const seo = buildTreeSeo({ title: "Joana", links: [{ label }] }, "pt-BR");
  assert.ok(seo.description.length <= 160);
  assert.ok(seo.description.endsWith("…"));
  const full = `Explore os links e conteúdos de Joana: ${label}.`;
  const prefix = seo.description.slice(0, -1);
  assert.ok(full.startsWith(prefix));
  assert.equal(full[prefix.length], " ");
});

test("fallback bio truncation preserves whole Unicode characters", () => {
  const seo = buildTreeSeo(
    { title: "花", description: "Fotografias 🌻 ".repeat(30) },
    "pt-BR",
  );
  assert.ok(seo.description.length <= 160);
  assert.ok(!/[\uD800-\uDBFF]$/u.test(seo.description.slice(0, -1)));
  assert.ok(seo.description.endsWith("…"));
});

test("a supplied Gatree name gets no extra brand suffix from the helper", () => {
  const { title } = buildTreeSeo({ title: "Gatree" }, "pt-BR");
  assert.equal(title, "Gatree");
  assert.equal(title.match(/Gatree/gu)?.length, 1);
});

test("GVLENO keeps the name and Gatree brand in both languages without a generic suffix", () => {
  for (const locale of ["pt-BR", "en"]) {
    assert.equal(
      buildTreeSeo({ title: "GVLENO" }, locale).title,
      "GVLENO | Gatree",
    );
    assert.equal(
      buildTreeSeo({ title: "GVLENO | Gatree" }, locale).title,
      "GVLENO | Gatree",
    );
  }
});
