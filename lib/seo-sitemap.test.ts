import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LOCALE, LOCALES } from "./i18n/config";
import { getLanguageAlternates, getLocaleUrl } from "./i18n/metadata";
import { buildSitemap } from "./seo-sitemap";

const updatedAt = new Date("2026-11-18T14:20:00.000Z");

test("an empty sitemap lists only the PT and EN landing pages", () => {
  const pages = buildSitemap([]);
  assert.deepEqual(
    pages.map((page) => new URL(page.url).pathname),
    ["/", "/en"],
  );
  assert.equal(
    pages.some((page) => /\/login(?:\/|$)/.test(new URL(page.url).pathname)),
    false,
  );
});

test("landing pages do not claim an invented modification date", () => {
  for (const page of buildSitemap([])) {
    assert.equal(Object.hasOwn(page, "lastModified"), false);
  }
});

test("active public trees have PT and EN aliases with their persisted dates", () => {
  const pages = buildSitemap([
    { slug: "profile-2026", updatedAt, status: "ACTIVE" },
  ]);
  const profiles = pages.slice(LOCALES.length);
  assert.equal(profiles.length, LOCALES.length);
  assert.deepEqual(
    profiles.map((page) => page.url),
    LOCALES.map((locale) => getLocaleUrl("/profile-2026", locale)),
  );
  for (const page of profiles) {
    assert.equal(page.lastModified, updatedAt);
    assert.deepEqual(
      page.alternates?.languages,
      getLanguageAlternates("/profile-2026"),
    );
  }
});

test("each entry includes normalized language URLs and the default-language fallback", () => {
  for (const page of buildSitemap([{ slug: "example", updatedAt }])) {
    const languages = page.alternates?.languages;
    assert.ok(languages);
    assert.equal(languages["x-default"], languages[DEFAULT_LOCALE]);
    assert.ok(languages["pt-BR"]);
    assert.ok(languages.en);
    assert.equal(String(languages.en).endsWith("/en/"), false);
  }
});

test("inactive or unknown statuses never publish profile URLs", () => {
  const pages = buildSitemap([
    { slug: "active-profile", updatedAt, status: "ACTIVE" },
    { slug: "inactive-profile", updatedAt, status: "INACTIVE" },
    { slug: "unpublished-profile", updatedAt, status: "DRAFT" },
  ]);
  assert.equal(pages.length, LOCALES.length * 2);
  assert.ok(
    pages.every(
      (page) => !/inactive-profile|unpublished-profile/.test(page.url),
    ),
  );
});

test("reserved auth, private and system routes cannot be published as legacy slugs", () => {
  const slugs = [
    "login",
    "register",
    "dashboard",
    "editor",
    "analytics",
    "settings",
    "shortener",
    "api",
    "s",
    "en",
    "pt-br",
    "sitemap",
    "robots",
    "editor/private",
    "with spaces",
    "UPPERCASE",
  ];
  const pages = buildSitemap(
    slugs.map((slug) => ({ slug, updatedAt, status: "ACTIVE" })),
  );
  assert.deepEqual(
    pages.map((page) => page.url),
    LOCALES.map((locale) => getLocaleUrl("/", locale)),
  );
});

test("building entries preserves source order and actual dates without mutating input", () => {
  const first = Object.freeze({ slug: "newer-profile", updatedAt });
  const second = Object.freeze({
    slug: "older-profile",
    updatedAt: "2025-12-01T09:00:00.000Z",
  });
  const trees = Object.freeze([first, second]);
  const before = JSON.stringify(trees);
  const pages = buildSitemap(trees).slice(LOCALES.length);
  assert.equal(pages[0].url, getLocaleUrl("/newer-profile", DEFAULT_LOCALE));
  assert.equal(pages[1].url, getLocaleUrl("/older-profile", DEFAULT_LOCALE));
  assert.equal(pages[1].lastModified, second.updatedAt);
  assert.equal(JSON.stringify(trees), before);
});
