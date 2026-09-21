const SITE_ORIGIN = "https://creative.siamesecat.cafe";

// One route inventory shared by the static main-site build, Next rewrites,
// and public language selectors. These are existing production routes only.
export const MAIN_SITE_ROUTES = Object.freeze([
  "tools",
  "tools/kids-routine-chart",
  "tools/polaroid-generator",
  "tools/cat-passport",
  "tools/cat-food-calculator",
  "tools/skinny-filter",
  "inside",
  "playgroup",
  "creative",
  "coding-with-ai",
  "coding-with-ai/car-maze",
  "coding-with-ai/cat-vs-dog",
  "membership",
  "dinner",
  "contact",
  "faq",
  "first-visit",
  "about",
  "editorial-process",
  "thank-you",
]);

export const PUBLIC_TRANSLATION_ROUTES = Object.freeze([
  "/",
  ...MAIN_SITE_ROUTES.map((route) => `/${route}`),
  "/little-explorer-program",
  "/blog",
  "/signup",
  "/signup/success",
  "/terms",
  "/privacy",
]);

const PUBLIC_ROUTE_SET = new Set(PUBLIC_TRANSLATION_ROUTES);

function parseLocalPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null;

  const url = new URL(value, SITE_ORIGIN);
  if (url.origin !== SITE_ORIGIN) return null;

  const basePath = url.pathname === "/"
    ? "/"
    : url.pathname.replace(/^\/EN(?=\/|$)/, "") || "/";
  const canonicalPath = basePath === "/" ? "/" : basePath.replace(/\/$/, "");

  return {
    canonicalPath,
    search: url.search,
    hash: url.hash,
  };
}

function pathForLanguage(path, language) {
  return language === "en"
    ? path === "/" ? "/EN" : `/EN${path}`
    : path;
}

function withSuffix(path, search, hash) {
  return `${path}${search}${hash}`;
}

/** Localizes a known public route and leaves unrelated links unchanged. */
export function localizePath(value, language) {
  const parsed = parseLocalPath(value);
  if (!parsed || !PUBLIC_ROUTE_SET.has(parsed.canonicalPath)) return value;
  return withSuffix(pathForLanguage(parsed.canonicalPath, language), parsed.search, parsed.hash);
}

/** Resolves the opposite language without guessing unknown routes. */
export function resolveCounterpartPath(value, currentLanguage) {
  const parsed = parseLocalPath(value);
  if (!parsed || !PUBLIC_ROUTE_SET.has(parsed.canonicalPath)) return null;
  const targetLanguage = currentLanguage === "th" ? "en" : "th";
  return withSuffix(pathForLanguage(parsed.canonicalPath, targetLanguage), parsed.search, parsed.hash);
}

/** Blog counterparts exist only when the other language is published. */
export function resolveBlogCounterpartPath(slug, currentLanguage, counterpartPublished) {
  if (!counterpartPublished || typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const targetLanguage = currentLanguage === "th" ? "en" : "th";
  const prefix = targetLanguage === "en" ? "/EN" : "";
  return `${prefix}/blog/${slug}`;
}
