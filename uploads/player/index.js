// Public and read-only: gives visitors the song list and the files in it.
const open = { "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" };
const reply = (text, status) => new Response(text, { status, headers: open });

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") return reply("Not allowed", 405);
    const { pathname } = new URL(request.url);

    if (pathname === "/catalog.json") {
      const catalog = await env.MEDIA.get("catalog.json");
      return new Response(catalog ? catalog.body : "[]", {
        headers: { ...open, "Content-Type": "application/json", "Cache-Control": "no-cache" },
      });
    }

    if (!/^\/files\/[\w-]+\.(mp3|mp4|mov|jpg)$/.test(pathname)) return reply("Not found", 404);
    const key = pathname.slice(1);
    const ranged = request.method === "GET" && request.headers.has("Range");
    let object;
    try {
      object = request.method === "HEAD"
        ? await env.MEDIA.head(key)
        : await env.MEDIA.get(key, ranged ? { range: request.headers } : {});
    } catch (problem) {
      if (ranged) return reply("Range not available", 416);
      throw problem;
    }
    if (!object) return reply("Not found", 404);
    const from = /^bytes=(\d+)-/.exec(request.headers.get("Range") || "")?.[1];
    if (ranged && from && Number(from) >= object.size) return reply("Range not available", 416);

    const headers = new Headers(open);
    object.writeHttpMetadata(headers);
    headers.set("ETag", object.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=86400");
    let length = object.size;
    if (ranged && object.range) {
      const start = object.range.offset ?? object.size - object.range.suffix;
      length = object.range.length ?? object.size - start;
      headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${object.size}`);
    }
    headers.set("Content-Length", String(length));
    return new Response(object.body ?? null, { status: ranged ? 206 : 200, headers });
  },
};
