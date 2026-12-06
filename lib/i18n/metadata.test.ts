import assert from "node:assert/strict";
import test from "node:test";
import {
  generateLocaleMetadata,
  getLanguageAlternates,
  getLocaleUrl,
} from "./metadata";

test("canonical URLs normalize the origin, locales and query parameters", (t) => {
  const previous = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://gatree.example/";
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  });
  assert.equal(getLocaleUrl("/", "pt-BR"), "https://gatree.example/");
  assert.equal(getLocaleUrl("/", "en"), "https://gatree.example/en");
  assert.equal(
    getLocaleUrl("/gvlenoofc/?utm_source=instagram#links", "en"),
    "https://gatree.example/en/gvlenoofc",
  );
  assert.equal(
    getLocaleUrl("/jo%C3%A3o", "pt-BR"),
    "https://gatree.example/jo%C3%A3o",
  );
  const alternates = getLanguageAlternates("/meus");
  assert.deepEqual(alternates, {
    "pt-BR": "https://gatree.example/meus",
    en: "https://gatree.example/en/meus",
    "x-default": "https://gatree.example/meus",
  });
  for (const locale of ["pt-BR", "en"] as const) {
    const metadata = generateLocaleMetadata(locale, "/meus", {
      title: "Minha página",
      description: "Meus links e projetos",
    });
    assert.equal(metadata.alternates?.canonical, alternates[locale]);
    assert.deepEqual(metadata.alternates?.languages, alternates);
    assert.equal(metadata.openGraph?.url, alternates[locale]);
    assert.equal(metadata.openGraph?.title, "Minha página");
    assert.equal(metadata.openGraph?.description, "Meus links e projetos");
    assert.equal(metadata.twitter?.title, "Minha página");
    assert.equal(metadata.twitter?.description, "Meus links e projetos");
  }
});
