"use strict";

const siteRoot = new URL(".", document.currentScript.src);
const siteContent = JSON.parse(document.getElementById("site-content").textContent);
const labels = siteContent.labels;
const number = new Intl.NumberFormat(siteContent.locale);
const formatCount = (label, count) => label.replace("{n}", number.format(count));

document.querySelector("[data-language]")?.addEventListener("change", event => {
  const url = new URL(event.target.value, document.baseURI);
  url.hash = location.hash;
  location.assign(url);
});
const filters = document.querySelectorAll("[data-filter]");
const projects = [...document.querySelectorAll(".project")];
const filterStatus = document.getElementById("filter-status");

for (const filter of filters) {
  filter.addEventListener("click", () => {
    for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
    let visible = 0;
    for (const project of projects) {
      const categories = project.dataset.category.split("|");
      project.hidden = Boolean(filter.dataset.filter) && !categories.includes(filter.dataset.filter);
      if (!project.hidden) visible += 1;
    }
    filterStatus.textContent = visible === 1 ? labels.oneMusic : formatCount(labels.musicCount, visible);
  });
}

const details = document.getElementById("details-dialog");
const videoDialog = document.getElementById("video-dialog");
const video = videoDialog.querySelector("video");
const watchFromDetails = document.getElementById("details-watch");
const error = document.getElementById("video-error");
const videoLink = document.getElementById("video-link");
const audio = document.getElementById("details-audio");
let activeTrack;
let origin = null;

function safeLink(value) {
  if (!value) return "";
  try {
    if (value.startsWith("#")) return value;
    const url = new URL(value, document.baseURI);
    if (url.protocol === location.protocol && url.host === location.host) return url.href;
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
function showVideo(item) {
  const source = safeLink(item.video);
  if (!source) return;
  document.getElementById("video-title").textContent = item.title.replace(/\n/g, " ");
  document.getElementById("video-caption").textContent = item.caption || "";
  video.poster = safeLink(item.image);
  videoLink.href = source;
  error.hidden = true;
  video.src = source;
  videoDialog.showModal();
  video.play().catch(() => {});
}

for (const button of document.querySelectorAll("[data-project]")) {
  button.addEventListener("click", () => {
    activeTrack = siteContent.projects.find(track => track.id === button.dataset.project);
    if (!activeTrack) return;
    origin = button;
    for (const [id, value] of [["title", activeTrack.title], ["genre", activeTrack.genre], ["description", activeTrack.description]]) {
      document.getElementById("details-" + id).textContent = value;
    }
    const art = document.getElementById("details-image");
    const artUrl = safeLink(activeTrack.image);
    art.hidden = !artUrl;
    if (artUrl) art.src = artUrl;
    const projectLink = document.getElementById("details-link");
    const href = safeLink(activeTrack.link);
    projectLink.hidden = !href;
    if (href) {
      projectLink.href = href;
      projectLink.target = href.startsWith("https:") ? "_blank" : "_self";
      projectLink.rel = "noreferrer";
      const host = new URL(href).hostname;
      projectLink.textContent = (host === "youtube.com" || host.endsWith(".youtube.com")) ? labels.youtubeLink : labels.projectLink;
    }
    const audioUrl = safeLink(activeTrack.audio);
    audio.hidden = !audioUrl;
    if (audioUrl) {
      audio.src = audioUrl;
      audio.setAttribute("aria-label", labels.listen + " " + activeTrack.title);
    }
    watchFromDetails.hidden = !safeLink(activeTrack.video);
    details.showModal();
  });
}

for (const button of document.querySelectorAll("[data-watch]")) {
  button.addEventListener("click", () => {
    const item = siteContent.videos.find(section => section.id === button.dataset.watch);
    if (!item) return;
    origin = button;
    showVideo(item);
  });
}
watchFromDetails.addEventListener("click", () => {
  if (!activeTrack) return;
  details.close();
  showVideo(activeTrack);
});

for (const dialog of [details, videoDialog]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { if (!details.open && !videoDialog.open) origin?.focus(); });
}
details.addEventListener("close", () => { audio.pause(); audio.removeAttribute("src"); audio.load(); });
video.addEventListener("error", () => { if (videoDialog.open) error.hidden = false; });
videoDialog.addEventListener("close", () => { video.pause(); video.removeAttribute("src"); video.load(); });

// settings.json holds the song files and where inquiries go, shared by all languages.
fetch(new URL("settings.json", siteRoot), { cache: "no-cache" })
  .then(response => {
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  })
  .then(settings => {
    for (const project of siteContent.projects) {
      const files = settings.songs?.[project.id] || {};
      if (files.audio) project.audio = new URL(files.audio, siteRoot).href;
      if (files.video) project.video = new URL(files.video, siteRoot).href;
      if (files.youtube) project.link = files.youtube;
    }
    setUpInquiries(settings.inquiries || {});
  })
  .catch(problem => console.error("settings.json could not be used:", problem));

function setUpInquiries({ formAddress = "", whatsapp = "", email = "" }) {
  const digits = String(whatsapp).replace(/\D/g, "");
  const address = /^https:\/\//.test(formAddress) ? formAddress : "";
  if (!address && !digits && !email) return; // Nowhere to send, so the form stays hidden.
  const form = document.getElementById("contact-form");
  const status = document.getElementById("contact-status");
  const button = form.querySelector("button");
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
