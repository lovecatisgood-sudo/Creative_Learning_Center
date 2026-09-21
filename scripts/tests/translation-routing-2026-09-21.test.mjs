import { readFileSync } from "node:fs";

import test from "node:test";
import assert from "node:assert/strict";

import {
  MAIN_SITE_ROUTES,
  PUBLIC_TRANSLATION_ROUTES,
  localizePath,
  resolveBlogCounterpartPath,
  resolveCounterpartPath,
} from "../../src/lib/public-translation-routes.mjs";

test("maps a Thai static page to its English counterpart", () => {
  assert.equal(resolveCounterpartPath("/playgroup", "th"), "/EN/playgroup");
});

test("maps an English nested page back to the Thai counterpart", () => {
  assert.equal(resolveCounterpartPath("/EN/coding-with-ai/cat-vs-dog", "en"), "/coding-with-ai/cat-vs-dog");
});

test("preserves query strings and fragments while switching language", () => {
  assert.equal(
    resolveCounterpartPath("/tools/skinny-filter?mode=preview#controls", "th"),
    "/EN/tools/skinny-filter?mode=preview#controls",
  );
});

test("keeps the two homepages paired without sending content pages home", () => {
  assert.equal(resolveCounterpartPath("/", "th"), "/EN");
  assert.equal(resolveCounterpartPath("/EN", "en"), "/");
  assert.equal(resolveCounterpartPath("/EN/playgroup", "en"), "/playgroup");
});

test("returns no destination for an unregistered path", () => {
  assert.equal(resolveCounterpartPath("/not-registered", "th"), null);
});

test("resolves a published blog counterpart and refuses an unpublished one", () => {
  assert.equal(resolveBlogCounterpartPath("a-real-post", "th", true), "/EN/blog/a-real-post");
  assert.equal(resolveBlogCounterpartPath("a-real-post", "en", true), "/blog/a-real-post");
  assert.equal(resolveBlogCounterpartPath("a-real-post", "th", false), null);
});

test("keeps unknown non-selector links unchanged during document localization", () => {
  assert.equal(localizePath("/not-registered?x=1#part", "en"), "/not-registered?x=1#part");
  assert.equal(localizePath("https://example.com/page", "en"), "https://example.com/page");
});

test("shares the static route inventory with the main-site route set", () => {
  for (const route of MAIN_SITE_ROUTES) {
    assert.ok(PUBLIC_TRANSLATION_ROUTES.includes(`/${route}`), `missing translation route for ${route}`);
  }
});

test("standalone tool selectors preserve the current query and hash", () => {
  const files = [
    "public/main-site/tools.html",
    "public/main-site/EN/tools.html",
    "public/main-site/tools/kids-routine-chart.html",
    "public/main-site/EN/tools/kids-routine-chart.html",
    "public/main-site/tools/polaroid-generator.html",
    "public/main-site/EN/tools/polaroid-generator.html",
    "public/main-site/tools/cat-passport.html",
    "public/main-site/EN/tools/cat-passport.html",
    "public/main-site/tools/cat-food-calculator.html",
    "public/main-site/EN/tools/cat-food-calculator.html",
    "public/main-site/tools/skinny-filter.html",
    "public/main-site/EN/tools/skinny-filter.html",
  ];

  for (const file of files) {
    const html = readFileSync(file, "utf8");
    assert.match(html, /<a\b[^>]*data-language-switch[^>]*href=/, `${file} is missing the language-switch marker`);
    assert.match(html, /window\.location\.search/, `${file} is missing query preservation`);
    assert.match(html, /window\.location\.hash/, `${file} is missing hash preservation`);
  }
});
