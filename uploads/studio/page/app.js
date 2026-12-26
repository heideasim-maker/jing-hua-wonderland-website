"use strict";

const byId = id => document.getElementById(id);
const PART = 10 * 1024 * 1024;
const megabytes = size => size < 1e9 ? `${Math.max(size / 1e6, 0.1).toFixed(1)} MB` : `${(size / 1e9).toFixed(1)} GB`;
const wait = time => new Promise(done => setTimeout(done, time));
let suggested = ""; // The title taken from the file name, replaced if another file is chosen.
let cancelled = null; // An AbortController while something is uploading.

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function report(text, failed = false) {
  byId("status").textContent = text;
  byId("status").classList.toggle("failed", failed);
}

async function ask(method, address, body, signal) {
  const sendsFile = body instanceof Blob;
  // An expired sign-in answers with a redirect, which would otherwise look like a network problem.
  const response = await fetch(address, {
    method, signal, redirect: "manual",
    headers: body && !sendsFile ? { "Content-Type": "application/json" } : {},
    body: body && !sendsFile ? JSON.stringify(body) : body,
  });
  const answer = await response.json().catch(() => null);
  if (response.ok && answer) return answer;
  const signedOut = response.type === "opaqueredirect" || (response.status === 403 && !answer);
  const problem = new Error(signedOut ? "You've been signed out. Reload this page to sign in again."
    : answer?.error || "Something went wrong. Please try again.");
  problem.final = signedOut || (response.status >= 400 && response.status < 500);
  throw problem;
}
// Phones lose their connection now and then, so each piece gets several tries.
async function persist(action, signal) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (problem) {
      if (signal.aborted || problem.final || attempt === 5) throw problem;
      await wait(attempt * 1500);
    }
  }
}

// iPhones often record in HEVC, which many Android phones and computers can't play. Its name is in the file's index,
// which sits near the start or the end.
async function usesHevc(file) {
  const reach = 4 * 1024 * 1024;
  for (const piece of [file.slice(0, reach), file.slice(Math.max(0, file.size - reach))]) {
    const text = new TextDecoder("latin1").decode(await piece.arrayBuffer());
    if (/hvc1|hev1/.test(text)) return true;
  }
  return false;
}

async function smallCover(file) {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That cover picture could not be opened. Please try a JPG or PNG.");
  });
  const scale = Math.min(1, 1200 / Math.max(picture.width, picture.height));
  const canvas = make("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise(done => canvas.toBlob(done, "image/jpeg", 0.85));
}

byId("file").addEventListener("change", async () => {
  const [file] = byId("file").files;
  const note = byId("file-note");
  note.hidden = true;
  report("");
  if (!file) return;
  const title = byId("title");
  if (!title.value || title.value === suggested) {
    title.value = suggested = file.name.replace(/\.\w+$/, "").replace(/[_-]+/g, " ").trim();
  }
  const isVideo = /\.(mp4|mov)$/i.test(file.name);
  const hevc = isVideo && await usesHevc(file);
  if (file !== byId("file").files[0]) return;
  note.textContent = megabytes(file.size) + (hevc
    ? ". This video uses a newer iPhone format that may not play on some phones and computers. For everyone to see it, save it as MP4 (H.264) first."
    : "");
  note.hidden = false;
});
byId("cover").addEventListener("change", () => {
  const [file] = byId("cover").files;
  const preview = byId("cover-preview");
  URL.revokeObjectURL(preview.src);
  preview.hidden = !file;
  if (file) preview.src = URL.createObjectURL(file);
});

byId("form").addEventListener("submit", async event => {
  event.preventDefault();
  const [file] = byId("file").files;
  const [picture] = byId("cover").files;
  const title = byId("title").value;
  const fields = byId("form").querySelectorAll("input, #publish");
  const progress = byId("progress");
  cancelled = new AbortController();
  const { signal } = cancelled;
  let place = "";
  let screenLock;

  for (const field of fields) field.disabled = true;
  byId("cancel").hidden = progress.hidden = false;
  progress.value = 0;
  report("Starting…");
  try {
    screenLock = await navigator.wakeLock?.request("screen").catch(() => null);
    const cover = picture ? await smallCover(picture) : null;
    const started = await ask("POST", "/api/upload", { name: file.name, size: file.size }, signal);
    place = "?" + new URLSearchParams(started);
    const parts = [];
    for (let start = 0; start < file.size; start += PART) {
      const number = parts.length + 1;
      parts.push(await persist(() => ask("PUT", `/api/upload${place}&part=${number}`, file.slice(start, start + PART), signal), signal));
      progress.value = Math.min(100, (start + PART) / file.size * 100);
      report(`Uploading: ${Math.round(progress.value)}%. Keep this page open.`);
    }
    const stored = cover ? (await persist(() => ask("PUT", "/api/cover", cover, signal), signal)).cover : "";
    byId("cancel").hidden = true;
    await ask("POST", "/api/songs" + place, { title, cover: stored, parts });
    place = "";
    byId("form").reset();
    byId("cover-preview").hidden = byId("file-note").hidden = true;
    report(`"${title}" is on your website.`);
    await showSongs();
  } catch (problem) {
    if (place) ask("DELETE", "/api/upload" + place).catch(() => {});
    if (signal.aborted) report("Upload cancelled.");
    else report(problem instanceof TypeError ? "The connection was lost. Please try again." : problem.message, true);
  } finally {
    screenLock?.release();
    cancelled = null;
    for (const field of fields) field.disabled = false;
    byId("cancel").hidden = progress.hidden = true;
  }
});
byId("cancel").addEventListener("click", () => cancelled?.abort());
addEventListener("beforeunload", event => { if (cancelled) event.preventDefault(); });

function songRow(song, player) {
  const row = make("li");
  const actions = make("div", "actions");
  const change = async (done, method, body) => {
    try {
      await ask(method, "/api/songs/" + song.id, body);
      report(done);
      await showSongs();
    } catch (problem) {
      report(problem.message, true);
    }
  };
  const rename = make("button", "", "Change title");
  rename.type = "button";
  rename.addEventListener("click", () => {
    const title = prompt("New title", song.title);
    if (title?.trim() && title !== song.title) change("Title changed.", "PATCH", { title });
  });
  const remove = make("button", "", "Remove");
  remove.type = "button";
  remove.addEventListener("click", () => {
    if (confirm(`Remove "${song.title}" from your website? The uploaded file is deleted too.`)) change("Removed.", "DELETE");
  });
  if (player) {
    const link = make("a", "", "Open");
    link.href = `${player}/${song.file}`;
    link.target = "_blank";
    link.rel = "noopener";
    actions.append(link);
  }
  actions.prepend(rename, remove);
  const name = make("p", "name", song.title);
  name.dir = "auto";
  row.append(name, make("p", "details",
    `${song.kind === "audio" ? "Music" : "Video"}, ${megabytes(song.size)}, added ${new Date(song.added).toLocaleDateString("en-GB")}`), actions);
  return row;
}
async function showSongs() {
  const { songs, used, limit, player } = await ask("GET", "/api/songs");
  byId("songs").replaceChildren(...songs.map(song => songRow(song, player)));
  byId("space").textContent = `${used ? megabytes(used) : "0 MB"} of ${megabytes(limit)} used`;
  byId("empty").hidden = songs.length > 0;
}
showSongs().catch(problem => report(problem.message, true));
