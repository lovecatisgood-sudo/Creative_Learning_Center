import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { approvedDocument, formatCallLabels } from "@/lib/static-contact-labels";

export const dynamic = "force-dynamic";

// Middleware always overwrites x-sccc-pathname with the original public path.
// A direct request to this internal handler has no approved document.
export async function GET(request: Request) {
  const path = request.headers.get("x-sccc-pathname") ?? "";
  const page = approvedDocument(path);
  if (!page) return new Response(null, { status: 404 });
  const html = await readFile(join(process.cwd(), "public/main-site", page.file), "utf8");
  const body = new URL(request.url).search ? html : formatCallLabels(path, html);
  return new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "public, max-age=0",
    },
  });
}
