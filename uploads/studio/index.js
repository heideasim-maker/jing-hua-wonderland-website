// The private upload page. Cloudflare Access does the sign-in; this checks its signed pass on every request.
import html from "./page/index.html";
import css from "./page/style.css";
import script from "./page/app.js";

const PAGE = {
  "/": [html, "text/html"],
  "/style.css": [css, "text/css"],
  "/app.js": [script, "text/javascript"],
};
const TYPES = { mp3: "audio/mpeg", mp4: "video/mp4", mov: "video/mp4" }; // Browsers play MOV more often when it is called MP4.
const FILE = /^files\/[\w-]+\.(mp3|mp4|mov)$/;
const COVER = /^files\/[\w-]+\.jpg$/;
const GB = 1e9;

class Refusal extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

let certificates = { keys: [], fetched: 0 };
async function signingKey(team, id) {
  const find = () => certificates.keys.find(key => key.kid === id);
  if (!find() && Date.now() - certificates.fetched > 30_000) {
    const response = await fetch(team + "/cdn-cgi/access/certs");
    if (!response.ok) throw new Error("Access certificates: HTTP " + response.status);
    certificates = { keys: (await response.json()).keys, fetched: Date.now() };
  }
  return find();
}
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const decode = text => JSON.parse(new TextDecoder().decode(bytes(text)));

async function signedIn(request, env) {
  if (!env.TEAM_DOMAIN || !env.ACCESS_AUD) return false;
  const [head, body, signature] = (request.headers.get("Cf-Access-Jwt-Assertion") || "").split(".");
  if (!signature) return false;
  try {
    const { alg, kid } = decode(head);
    const jwk = alg === "RS256" && await signingKey(env.TEAM_DOMAIN, kid);
    if (!jwk) return false;
    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, algorithm, false, ["verify"]);
    if (!await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`))) return false;
    const pass = decode(body);
    const now = Date.now() / 1000;
    return pass.iss === env.TEAM_DOMAIN && [].concat(pass.aud).includes(env.ACCESS_AUD)
      && pass.exp > now && !(pass.nbf > now + 60);
  } catch (problem) {
    console.error("Sign-in check failed:", problem);
    return false;
  }
}

async function readCatalog(env) {
  const stored = await env.MEDIA.get("catalog.json");
  return { songs: stored ? await stored.json() : [], etag: stored?.etag };
}
// Saves only if nothing else changed the list in the meantime, otherwise starts again from the new list.
async function changeCatalog(env, change) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { songs, etag } = await readCatalog(env);
    const changed = change(songs);
    const saved = await env.MEDIA.put("catalog.json", JSON.stringify(changed), {
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: "application/json" },
    });
    if (saved) return changed;
  }
  throw new Refusal("The list is busy. Please try again.", 409);
}
const used = songs => songs.reduce((total, song) => total + song.size, 0);
const limit = env => Number(env.STORAGE_LIMIT_GB) * GB;

function cleanTitle(value) {
  const title = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!title || title.length > 200) throw new Refusal("Please give it a title of up to 200 characters.");
  return title;
}
function looksRight(type, data) {
  const start = new Uint8Array(data, 0, Math.min(12, data.byteLength));
  const text = String.fromCharCode(...start);
  if (type === "mp3") return text.startsWith("ID3") || (start[0] === 0xff && (start[1] & 0xe0) === 0xe0);
  return ["ftyp", "moov", "wide", "mdat", "free"].includes(text.slice(4, 8));
}

async function handle(request, env, url) {
  const route = `${request.method} ${url.pathname}`;
  const key = url.searchParams.get("key") || "";
  const upload = () => {
    if (!FILE.test(key)) throw new Refusal("Unknown upload.");
    return env.MEDIA.resumeMultipartUpload(key, url.searchParams.get("upload") || "");
  };

  if (route === "GET /api/songs") {
    const { songs } = await readCatalog(env);
    return { songs, used: used(songs), limit: limit(env), player: env.PLAYER };
  }
  if (route === "POST /api/upload") {
    const { name, size } = await request.json();
    const type = /\.(mp3|mp4|mov)$/i.exec(name || "")?.[1].toLowerCase();
    if (!type) throw new Refusal("Please choose an MP3, MP4 or MOV file.");
    if (!(size > 0)) throw new Refusal("That file is empty.");
    if (used((await readCatalog(env)).songs) + size > limit(env)) {
      throw new Refusal("There isn't enough free space for this file. Remove something first.");
    }
    const started = await env.MEDIA.createMultipartUpload(`files/${crypto.randomUUID()}.${type}`, {
      httpMetadata: { contentType: TYPES[type] },
    });
    return { key: started.key, upload: started.uploadId };
  }
  if (route === "PUT /api/upload") {
    const part = Number(url.searchParams.get("part"));
    const target = upload();
    let body = request.body;
    if (part === 1) {
      body = await request.arrayBuffer();
      if (!looksRight(FILE.exec(key)[1], body)) throw new Refusal("This doesn't look like a real MP3, MP4 or MOV file.");
    }
    return target.uploadPart(part, body);
  }
  if (route === "DELETE /api/upload") {
    await upload().abort();
    return {};
  }
  if (route === "PUT /api/cover") {
    const picture = await request.arrayBuffer();
    const start = new Uint8Array(picture, 0, Math.min(3, picture.byteLength));
    if (picture.byteLength > 3e6 || start[0] !== 0xff || start[1] !== 0xd8 || start[2] !== 0xff) {
      throw new Refusal("That picture could not be used.");
    }
    const cover = `files/${crypto.randomUUID()}.jpg`;
    await env.MEDIA.put(cover, picture, { httpMetadata: { contentType: "image/jpeg" } });
    return { cover };
  }
  if (route === "POST /api/songs") {
    const { title: rawTitle, cover = "", parts } = await request.json();
    const title = cleanTitle(rawTitle);
    if (cover && !COVER.test(cover)) throw new Refusal("That picture could not be used.");
    const { size } = await upload().complete(parts);
    const song = {
      id: crypto.randomUUID(), title, kind: key.endsWith(".mp3") ? "audio" : "video",
      file: key, cover, size, added: new Date().toISOString(),
    };
    await changeCatalog(env, songs => [song, ...songs]);
    return song;
  }

  const id = /^\/api\/songs\/([\w-]+)$/.exec(url.pathname)?.[1];
  if (id && (request.method === "PATCH" || request.method === "DELETE")) {
    const title = request.method === "PATCH" ? cleanTitle((await request.json()).title) : "";
    let song;
    await changeCatalog(env, songs => {
      song = songs.find(item => item.id === id);
      if (!song) throw new Refusal("That song is no longer in the list.", 404);
      return title ? songs.map(item => item === song ? { ...item, title } : item) : songs.filter(item => item !== song);
    });
    if (!title) await env.MEDIA.delete([song.file, song.cover].filter(Boolean));
    return {};
  }
  throw new Refusal("Not found", 404);
}

const guard = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
  "Referrer-Policy": "same-origin",
};

export default {
  async fetch(request, env) {
    if (!await signedIn(request, env)) return new Response("Please sign in first.", { status: 403, headers: guard });
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      const [text, type] = PAGE[url.pathname] || [];
      if (!text) return new Response("Not found", { status: 404, headers: guard });
      return new Response(text, {
        headers: {
          ...guard,
          "Content-Type": type + "; charset=utf-8",
          "Content-Security-Policy": "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        },
      });
    }
    // Only this page may make changes, not another site open in the same browser.
    if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) {
      return Response.json({ error: "Not allowed" }, { status: 403, headers: guard });
    }
    try {
      return Response.json(await handle(request, env, url), { headers: guard });
    } catch (problem) {
      if (!(problem instanceof Refusal)) console.error(problem);
      const known = problem instanceof Refusal;
      return Response.json({ error: known ? problem.message : "Something went wrong. Please try again." },
        { status: known ? problem.status : 500, headers: guard });
    }
  },
};
