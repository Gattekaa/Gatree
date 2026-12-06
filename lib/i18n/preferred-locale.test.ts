import assert from "node:assert/strict";
import test from "node:test";
import { preferredLocale } from "./preferred-locale";

test("Portuguese stays preferred when English is a secondary browser language", () => {
  assert.equal(preferredLocale("pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7"), "pt-BR");
  assert.equal(preferredLocale("pt-BR,pt;q=0.9,en;q=0.8"), "pt-BR");
  assert.equal(preferredLocale("pt-PT,en;q=0.9"), "pt-BR");
});
test("language quality and original order decide the preferred supported locale", () => {
  assert.equal(preferredLocale("pt-BR;q=0.5,en-US;q=1"), "en");
  assert.equal(preferredLocale("en-GB,pt-BR;q=0.9"), "en");
  assert.equal(preferredLocale("fr-FR,en;q=0.7,pt;q=0.6"), "en");
  assert.equal(preferredLocale("pt,en"), "pt-BR");
  assert.equal(preferredLocale("en,pt"), "en");
});
test("unacceptable or malformed preferences do not override the default", () => {
  for (const header of [
    "",
    "fr-FR",
    "en;q=0",
    "en;q=invalid",
    "en;q=2",
    "*;q=1,en;q=0.5",
  ]) {
    assert.equal(preferredLocale(header), "pt-BR");
  }
});
