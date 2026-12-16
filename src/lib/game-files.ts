// Serves static game builds from game-assets/ instead of public/.
//
// Hostinger's static layer intercepts any request whose path exists on disk
// under the app and then fails to serve it (404), while paths that do not
// exist fall through to Node and work normally. Keeping the game outside
// public/ means the static layer never claims these URLs, so they reach Next
// and are streamed from here.
import { createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

const ROOT = path.join(process.cwd(), "game-assets");
// Cat vs Dog has a server-generated analytics configuration. Other game
// directories are served directly and need no game-specific routing branch.
const CAT_VS_DOG_ANALYTICS_CONFIG = "cat-vs-dog/assets/js/gameanalytics-config.js";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".map": "application/json",
};

// Mobile media players probe the first bytes before streaming or seeking.
// Only single byte ranges are needed. Ignore unsupported/multi-range headers.
function serveAudio(file: string, type: string, size: number, range: string | null): Response {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range?.trim() ?? "");
  const partial = !!(match && (match[1] || match[2]));
  let start = 0;
  let end = size - 1;
  if (match && partial) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(Number(match[2]), end);
    if (start > end) {
      return new Response(null, {
        status: 416,
        headers: { "accept-ranges": "bytes", "content-range": `bytes */${size}` },
      });
    }
  }
  const headers = new Headers({
    "accept-ranges": "bytes",
    "content-type": type,
    "content-length": String(end - start + 1),
    "cache-control": "public, max-age=604800",
  });
  if (partial) headers.set("content-range", `bytes ${start}-${end}/${size}`);
  const body = size ? Readable.toWeb(createReadStream(file, { start, end })) : null;
  return new Response(body as ReadableStream<Uint8Array> | null, { status: partial ? 206 : 200, headers });
}

export function serveGameFile(segments: string[], range: string | null = null): Response {
  if (segments.join("/") === CAT_VS_DOG_ANALYTICS_CONFIG) {
    const gameKey = process.env.GAMEANALYTICS_GAME_KEY?.trim() ?? "";
    const secretKey = process.env.GAMEANALYTICS_SECRET_KEY?.trim() ?? "";
    const androidGameKey = process.env.GAMEANALYTICS_ANDROID_GAME_KEY?.trim() ?? "";
    const androidSecretKey = process.env.GAMEANALYTICS_ANDROID_SECRET_KEY?.trim() ?? "";
    const iosGameKey = process.env.GAMEANALYTICS_IOS_GAME_KEY?.trim() ?? "";
    const iosSecretKey = process.env.GAMEANALYTICS_IOS_SECRET_KEY?.trim() ?? "";
    const validPair = (key: string, secret: string) =>
      /^[a-f0-9]{32}$/i.test(key) && /^[a-f0-9]{40}$/i.test(secret);
    const mobileConfig = (key: string, secret: string, build: string) =>
      validPair(key, secret) ? { gameKey: key, secretKey: secret, build } : null;
    const config = {
      web: mobileConfig(gameKey, secretKey, process.env.GAMEANALYTICS_BUILD?.trim() || "web-1.0.0"),
      android: mobileConfig(
        androidGameKey,
        androidSecretKey,
        process.env.GAMEANALYTICS_ANDROID_BUILD?.trim() || "android-1.0.0",
      ),
      ios: mobileConfig(
        iosGameKey,
        iosSecretKey,
        process.env.GAMEANALYTICS_IOS_BUILD?.trim() || "ios-1.0.0",
      ),
    };
    return new Response(
      `window.SCVD_GAMEANALYTICS_CONFIG = ${JSON.stringify(config)};\n`,
      {
        headers: {
          "content-type": TYPES[".js"],
          "cache-control": "private, no-store, max-age=0",
        },
      },
    );
  }

  // Resolve inside ROOT only — reject any traversal attempt.
  const target = path.resolve(ROOT, ...segments);
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    return new Response("Not found", { status: 404 });
  }

  let file = target;
  let isDirIndex = false;
  try {
    const stat = statSync(file);
    if (stat.isDirectory()) {
      file = path.join(file, "index.html");
      isDirIndex = true;
    } else if (stat.isFile()) {
      const type = TYPES[path.extname(file).toLowerCase()];
      if (type?.startsWith("audio/")) return serveAudio(file, type, stat.size, range);
    }
  } catch {
    return new Response("Not found", { status: 404 });
  }

  let body: Buffer;
  try {
    body = readFileSync(file);
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const ext = path.extname(file).toLowerCase();
  const isHtml = ext === ".html";
  const isMutableRuntimeFile = isHtml || ["sw.js", "registerSW.js", "manifest.webmanifest"].includes(path.basename(file));

  if (isHtml) {
    // The game's markup uses relative asset paths, but Next strips trailing
    // slashes — so at /game/cat-vs-dog/en a relative "assets/x.png" would
    // resolve against /game/cat-vs-dog/. A <base> pins the correct directory.
    const dir = isDirIndex ? segments : segments.slice(0, -1);
    const base = `/game/${dir.join("/")}/`.replace(/\/+/g, "/");
    const html = body
      .toString("utf8")
      .replace(/<head(\s[^>]*)?>/i, (m) => `${m}<base href="${base}">`);
    body = Buffer.from(html, "utf8");
  }

  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      // HTML must revalidate so game updates ship; assets are immutable enough
      // to cache hard. PWA entry files must also revalidate, otherwise a new
      // release can remain pinned behind an old service worker.
      "cache-control": isMutableRuntimeFile
        ? "public, max-age=0, must-revalidate"
        : "public, max-age=604800",
    },
  });
}
