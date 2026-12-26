"use strict";

const siteRoot = new URL(".", document.currentScript.src);
const { labels, locale } = JSON.parse(document.getElementById("site-content").textContent);
const byId = id => document.getElementById(id);
const countLabel = (label, count) => label.replace("{n}", new Intl.NumberFormat(locale).format(count));
// Mixed Arabic, Chinese and English titles only read correctly in the page's own direction.
const titleDirection = document.documentElement.dir === "rtl" ? "auto" : "ltr";

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function loadList(name) {
  return fetch(new URL(name, siteRoot), { cache: "no-cache" }).then(response => {
    if (!response.ok) throw new Error(name + ": HTTP " + response.status);
    return response.json();
  });
}

document.querySelector("[data-language]").addEventListener("change", event => {
  const url = new URL(event.target.value, document.baseURI);
  url.hash = location.hash;
  location.assign(url);
});

/* Players */
const youtubeDialog = byId("youtube-dialog");
const videoDialog = byId("video-dialog");
const video = videoDialog.querySelector("video");

for (const dialog of [youtubeDialog, videoDialog]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
}
youtubeDialog.addEventListener("close", () => byId("youtube-frame").replaceChildren());
videoDialog.addEventListener("close", () => { video.pause(); video.removeAttribute("src"); video.load(); });
video.addEventListener("error", () => { if (videoDialog.open) byId("video-error").hidden = false; });

const watchAddress = id => "https://www.youtube.com/watch?v=" + id;

function playYouTube({ id, title }) {
  const frame = make("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
  frame.title = title;
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin"; // YouTube refuses to play without it
  byId("youtube-title").dir = titleDirection;
  byId("youtube-title").textContent = title;
  byId("youtube-link").href = watchAddress(id);
  byId("youtube-frame").replaceChildren(frame);
  youtubeDialog.showModal();
}
// A real link to YouTube that plays in the page on a normal click.
function linkToVideo(link, item) {
  link.href = watchAddress(item.id);
  link.target = "_blank";
  link.rel = "noopener";
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    playYouTube(item);
  });
}
function playFile(source, title, poster) {
  byId("video-title").textContent = title;
  byId("video-link").href = source;
  byId("video-error").hidden = true;
  video.poster = poster;
  video.src = source;
  videoDialog.showModal();
  video.play().catch(() => {});
}
const previewSource = document.querySelector("[data-video]");
for (const button of document.querySelectorAll("[data-preview]")) {
  button.addEventListener("click", () =>
    playFile(previewSource.dataset.video, byId("title-visuals").innerText.replace(/\s+/g, " "), previewSource.dataset.poster));
}

/* videos.json: the gallery and the latest release, newest first */
const firstShown = 8;

function videoCard(item) {
  const card = make("li");
  const link = make("a", "video-card");
  const picture = make("span", "video-picture");
  const image = make("img");
  const thumbnail = `https://i.ytimg.com/vi/${item.id}/`;
  image.loading = "lazy";
  image.alt = "";
  image.width = 320;
  image.height = 180;
  image.sizes = "(max-width: 920px) 46vw, 290px";
  image.srcset = `${thumbnail}mqdefault.jpg 320w, ${thumbnail}hq720.jpg 1280w`;
  image.src = thumbnail + "mqdefault.jpg";
  picture.append(image);
  if (item.length) picture.append(make("span", "video-length", item.length));
  if (item.cover) picture.append(make("span", "video-cover", labels.cover));
  const name = make("span", "video-name", item.title);
  name.dir = titleDirection;
  link.append(picture, name);
  linkToVideo(link, item);
  card.append(link);
  return card;
}

loadList("videos.json").then(list => {
  const items = list.filter(item => /^[\w-]{11}$/.test(item.id));
  if (!items.length) return;

  const [newest] = items;
  byId("release-image").src = `https://i.ytimg.com/vi/${newest.id}/mqdefault.jpg`;
  byId("release-title").textContent = newest.title;
  byId("release-title").dir = titleDirection;
  linkToVideo(byId("release"), newest);
  byId("release").classList.add("ready");

  const cards = items.map(videoCard);
  const more = byId("video-more");
  const filters = document.querySelectorAll("[data-filter]");
  let expanded = false;

  function show(group) {
    let matching = 0;
    items.forEach((item, index) => {
      const matches = !group || (item.groups || []).includes(group);
      if (matches) matching += 1;
      cards[index].hidden = !matches || (!group && !expanded && matching > firstShown);
    });
    more.hidden = Boolean(group) || expanded || items.length <= firstShown;
    return matching;
  }
  for (const filter of filters) {
    const group = filter.dataset.filter;
    filter.hidden = Boolean(group) && !items.some(item => (item.groups || []).includes(group));
    filter.addEventListener("click", () => {
      for (const other of filters) other.setAttribute("aria-pressed", String(other === filter));
      show(group);
      byId("filter-status").textContent = countLabel(labels.shown, cards.filter(card => !card.hidden).length);
    });
  }
  more.textContent = countLabel(labels.showAllVideos, items.length);
  more.addEventListener("click", () => {
    expanded = true;
    show("");
    cards[firstShown].querySelector("a").focus();
  });
  byId("video-grid").replaceChildren(...cards);
  show("");
}).catch(problem => console.error("The video list could not be used:", problem));

/* settings.json: song files, song links, and where inquiries go */
loadList("settings.json").then(settings => {
  for (const place of document.querySelectorAll("[data-song]")) {
    const files = settings.songs?.[place.dataset.song] || {};
    const actions = place.querySelector(".work-actions");
    const title = place.querySelector("h2, h3").innerText.replace(/\s+/g, " ");
    const id = /(?:[?&]v=|youtu\.be\/|\/shorts\/)([\w-]{11})/.exec(files.youtube || "")?.[1];
    if (files.audio) {
      const audio = make("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = new URL(files.audio, siteRoot).href;
      audio.setAttribute("aria-label", labels.listen + " " + title);
      actions.before(audio);
    }
    if (files.video) {
      const button = make("button", "button outline", labels.preview);
      button.type = "button";
      button.addEventListener("click", () => playFile(new URL(files.video, siteRoot).href, title, ""));
      actions.prepend(button);
    }
    if (id) {
      const link = make("a", "button outline play-button", labels.play);
      link.setAttribute("aria-label", labels.play + ": " + title);
      linkToVideo(link, { id, title });
      actions.querySelector("[data-channel]")?.remove();
      actions.prepend(link);
    }
  }
  if (settings.uploads) showUploads(settings.uploads);
  setUpInquiries(settings.inquiries || {});
}).catch(problem => console.error("The settings could not be used:", problem));

/* Songs and videos added through the private upload page (see uploads/) */
function uploadCard(song, address) {
  const card = make("li", "upload-card");
  const source = `${address}/${song.file}`;
  const cover = song.cover ? `${address}/${song.cover}` : "";
  const name = make("h3", "", song.title);
  name.dir = titleDirection;
  let image;
  if (cover) {
    image = make("img");
    image.loading = "lazy";
    image.alt = "";
    image.src = cover;
  } else {
    image = make("span", "upload-seal");
  }
  if (song.kind === "video") {
    const button = make("button", "button outline play-button", labels.watch);
    button.type = "button";
    button.setAttribute("aria-label", `${labels.watch}: ${song.title}`);
    button.addEventListener("click", () => playFile(source, song.title, cover));
    card.append(image, name, button);
    return card;
  }
  const audio = make("audio");
  audio.controls = true;
  audio.preload = "none";
  audio.src = source;
  audio.setAttribute("aria-label", `${labels.listen} ${song.title}`);
  audio.addEventListener("error", () => audio.replaceWith(make("p", "", labels.unplayable)));
  card.append(image, name, audio);
  return card;
}
async function showUploads(address) {
  try {
    const response = await fetch(address + "/catalog.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const songs = await response.json();
    if (!songs.length) return;
    byId("upload-grid").replaceChildren(...songs.map(song => uploadCard(song, address)));
    byId("uploads").hidden = false;
  } catch (problem) {
    console.error("The uploaded songs could not be used:", problem);
  }
}
// Only one thing plays at a time.
document.addEventListener("play", event => {
  for (const player of document.querySelectorAll("audio, video")) if (player !== event.target) player.pause();
}, true);

function setUpInquiries({ formAddress = "", whatsapp = "", email = "" }) {
  const digits = String(whatsapp).replace(/\D/g, "");
  const address = /^https:\/\//.test(formAddress) ? formAddress : "";
  if (!address && !digits && !email) return; // Nowhere to send, so the form stays hidden.
  const form = document.getElementById("contact-form");
  const status = document.getElementById("contact-status");
  const button = form.querySelector("button");
  if (email) {
    const direct = document.getElementById("contact-direct");
    direct.querySelector("a").href = "mailto:" + email;
    direct.querySelector("a").textContent = email;
    direct.hidden = false;
  }
  document.getElementById("contact").hidden = false;
  for (const link of document.querySelectorAll("[data-contact-link]")) link.hidden = false;
  if (location.hash === "#contact") document.getElementById("contact").scrollIntoView();

  function report(text, failed = false) {
    status.toggleAttribute("data-failed", failed);
    status.textContent = text;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(form);
    if (!address) {
      const text = `${data.get("topic")}\n\n${data.get("message")}\n\n${data.get("name")}\n${data.get("email")}`;
      if (digits) window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      else location.href = `mailto:${email}?subject=${encodeURIComponent("Jing Hua Wonderland: " + data.get("topic"))}&body=${encodeURIComponent(text)}`;
      report(labels.opened);
      return;
    }
    button.disabled = true;
    report(labels.sending);
    try {
      const response = await fetch(address, { method: "POST", body: data, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("HTTP " + response.status);
      form.reset();
      report(labels.ok);
    } catch {
      report(labels.err, true);
    } finally {
      button.disabled = false;
    }
  });
}
