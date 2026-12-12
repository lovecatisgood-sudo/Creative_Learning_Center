import "./env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { products } from "./schema";
import { sql } from "drizzle-orm";
import { CURRENT_PRODUCT_CATALOG } from "@/lib/product-catalog";

// Only initialize a blank catalogue. Price and availability changes need a
// separate, reviewed operation that preserves existing product identities.
async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });
  try {
    const inserted = await drizzle(pool).transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '3s'`);
      await tx.execute(sql`LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE`);
      const rows = await tx.select({ id: products.id }).from(products).limit(1);
      if (rows.length) return false;
      await tx.insert(products).values(CURRENT_PRODUCT_CATALOG.map(p => ({ ...p, active: true })));
      return true;
    });
    console.log(inserted
      ? `Initialized ${CURRENT_PRODUCT_CATALOG.length} products.`
      : "Skipped seeding because the catalogue already contains products.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
