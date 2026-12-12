import { readFileSync } from "node:fs";
import { join } from "node:path";
import nextConfig from "../next.config.mjs";

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");

const catalog = read("src/lib/product-catalog.ts");
const signup = read("src/lib/program-options.ts");
const migration = read("drizzle/0008_replace_playgroup_with_playroom.sql");
const sitemap = read("src/app/sitemap.ts");
const terms = `${read("src/content/legal/terms.md")}\n${read("src/content/legal/terms.th.md")}`;
const sellClient = read("src/app/admin/(app)/sell/SellClient.tsx");
const productGrid = read("src/components/sell/ProductGrid.tsx");
const sessionDetail = read("src/app/admin/(app)/session/[id]/SessionDetailClient.tsx");
const orders = read("src/lib/orders.ts");

const products = [
  ["PLAYROOM_ENTRY_1H", 149],
  ["PLAYROOM_ENTRY_2H", 249],
  ["PLAYROOM_EXTRA_1H", 80],
  ["PLAYROOM_EXTRA_ADULT_1H", 50],
  ["PLAYROOM_CRAYON_ACTIVITY", 45],
  ["PLAYROOM_CLAY_SMALL", 69],
  ["PLAYROOM_CLAY_LARGE", 99],
  ["AFTERSCHOOL_ENTRY_1H", 199],
  ["AFTERSCHOOL_ENTRY_2H", 300],
  ["AFTERSCHOOL_HALF_DAY_4H", 599],
  ["MEAL_AFTERSCHOOL", 299],
];

for (const [sku, price] of products) {
  const catalogProduct = new RegExp(
    `sku: "${sku}"[\\s\\S]*?priceThb: ${price}(?:,|\\n)`,
  );
  const migrationProduct = new RegExp(
    `\\('${sku}',[\\s\\S]*?, ${price}, '[^']*'::jsonb, true\\)`,
  );
  if (!catalogProduct.test(catalog)) {
    throw new Error(`Catalog is missing ${sku} at ${price} THB`);
  }
  if (!migrationProduct.test(migration)) {
    throw new Error(`Migration is missing ${sku} at ${price} THB`);
  }
}

// The build and startup migrators can run this long after an editor publishes.
// A populated catalogue, including retired or custom SKUs, must be left intact.
const sql = migration.replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim();
if (/\b(?:blog_posts|UPDATE|DELETE|TRUNCATE|DROP|ALTER|MERGE)\b/i.test(sql)) {
  throw new Error("0008 must never rewrite articles or existing catalogue rows");
}
if (!sql.includes('IF EXISTS (SELECT 1 FROM public.products) THEN RETURN; END IF;') ||
    !sql.includes('LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;') ||
    !sql.includes('IF NOT EXISTS (SELECT 1 FROM public.products) THEN INSERT INTO public.products') ||
    !sql.includes('ON CONFLICT ("sku") DO NOTHING;') ||
    sql.match(/\bINSERT INTO\b/gi)?.length !== 1) {
  throw new Error("0008 may only initialize an empty catalogue");
}

for (const staleSignup of ["playgroup-half-day", "playgroup-weekday-full", "playgroup-saturday-pass", "playgroup-sunday-pass"]) {
  if (signup.includes(staleSignup)) throw new Error(`Signup still exposes ${staleSignup}`);
}

for (const requirement of [
  "one accompanying adult",
  "one coloring sheet",
  "must stay on the premises",
  "149 THB",
  "249 THB",
  "299 THB",
]) {
  if (!terms.includes(requirement)) throw new Error(`Terms are missing: ${requirement}`);
}

const configuredRedirects = await nextConfig.redirects();
for (const [source, destination] of [
  ["/little-explorer-program", "/playgroup"],
  ["/little-explorer-program.html", "/playgroup"],
  ["/EN/little-explorer-program", "/EN/playgroup"],
  ["/EN/little-explorer-program.html", "/EN/playgroup"],
  ["/memberships", "/playgroup"],
  ["/memberships.html", "/playgroup"],
  ["/EN/memberships", "/EN/playgroup"],
  ["/EN/memberships.html", "/EN/playgroup"],
]) {
  const redirect = configuredRedirects.find((item) => item.source === source);
  if (redirect?.destination !== destination || redirect?.permanent !== true) {
    throw new Error(`${source} does not permanently redirect to ${destination}`);
  }
}
if (sitemap.includes('{ path: "/little-explorer-program"')) {
  throw new Error("Retired Little Explorer route remains in the sitemap");
}

for (const [file, source] of [
  ["SellClient", sellClient],
  ["ProductGrid", productGrid],
]) {
  if (!source.includes('"PLAYROOM_EXTRA_1H"')) throw new Error(`${file} does not use PLAYROOM_EXTRA_1H`);
  if (/"EXTRA_1H"/.test(source)) throw new Error(`${file} still uses the retired EXTRA_1H SKU`);
}
if (!sessionDetail.includes('{t("addOneHour")} (80 ฿)')) {
  throw new Error("Running-session UI does not show the 80 THB extension price");
}
if (!sessionDetail.includes('s.productSku.startsWith("PLAYROOM_ENTRY_")')) {
  throw new Error("After School sessions are not protected from the Playroom extension action");
}
for (const guard of [
  "eq(products.active, true)",
  'inArray(products.sku, ["PLAYROOM_ENTRY_1H", "PLAYROOM_ENTRY_2H"])',
  "A Playroom additional hour requires a running Kids Playroom session",
]) {
  if (!orders.includes(guard)) throw new Error(`Order validation is missing: ${guard}`);
}

console.log("playroom-menu: catalogue, admin sale guards, empty-only bootstrap, article protection, signup, legal and redirects verified");
