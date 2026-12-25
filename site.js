"use strict";

const siteContent = JSON.parse(document.getElementById("site-content").textContent);
const labels = siteContent.labels;
const number = new Intl.NumberFormat(siteContent.locale);
const formatCount = (label, count) => label.replace("{n}", number.format(count));

document.querySelector("[data-language]")?.addEventListener("change", event => {
  const url = new URL(location.href);
  if (event.target.value === "en") url.searchParams.delete("lang");
  else url.searchParams.set("lang", event.target.value);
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
let activeTrack;
let origin = null;

function safeLink(value) {
  if (!value) return "";
  try {
    if (value.startsWith("/") && !value.startsWith("//")) return new URL(value, location.origin).origin === location.origin ? value : "";
    if (value.startsWith("#")) return value;
    const url = new URL(value);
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
      const host = new URL(href, location.origin).hostname;
      projectLink.textContent = (host === "youtube.com" || host.endsWith(".youtube.com")) ? labels.youtubeLink : labels.projectLink;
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
video.addEventListener("error", () => { if (videoDialog.open) error.hidden = false; });
videoDialog.addEventListener("close", () => { video.pause(); video.removeAttribute("src"); video.load(); });

for (const shop of document.querySelectorAll(".shop")) {
  const listings = [...shop.querySelectorAll(".shop-card")];
  const count = shop.querySelector("[data-shop-count]");
  const search = shop.querySelector("[data-shop-search]");
  const more = shop.querySelector("[data-shop-more]");
  const occasion = shop.querySelector("[data-shop-occasion]");
  const collection = shop.querySelector("[data-shop-collection]");
  if (!count || !search) continue;
  const pageSize = 12;
  let limit = pageSize;
  const simplify = value => value.toLocaleLowerCase().normalize("NFKC").replace(/[’]/g, "'");
  function update(focusAt = -1) {
    const query = simplify(search.value.trim());
    const selectedOccasion = occasion?.value;
    const selectedCollection = collection?.value;
    let total = 0;
    let nextTitle;
    for (const listing of listings) {
      const matches = (!selectedOccasion || listing.dataset.occasion === selectedOccasion)
        && (!selectedCollection || listing.dataset.collection === selectedCollection)
        && (!query || simplify(listing.dataset.catalogueText).includes(query));
      listing.hidden = !matches || total >= limit;
      if (!matches) continue;
      if (total === focusAt) nextTitle = listing.querySelector("h3");
      total += 1;
    }
    if (more) more.hidden = total <= limit;
    count.textContent = total > limit ? labels.showingItems.replace("{shown}", number.format(limit)).replace("{total}", number.format(total))
      : total === 0 ? labels.noItems : total === 1 ? labels.oneItem : formatCount(labels.itemCount, total);
    if (nextTitle) {
      nextTitle.tabIndex = -1;
      nextTitle.focus();
    }
  }
  function applyFilters() {
    limit = pageSize;
    update();
  }
  search.addEventListener("input", applyFilters);
  occasion?.addEventListener("change", applyFilters);
  collection?.addEventListener("change", applyFilters);
  more?.addEventListener("click", () => {
    const start = limit;
    limit += pageSize;
    update(start);
  });
  update();
}

const artworkDialog = document.getElementById("artwork-dialog");
const artworkImage = document.getElementById("artwork-image");
const artworkLink = document.getElementById("full-artwork-link");
const artworkTitle = document.getElementById("artwork-title");
let artworkOrigin = null;

for (const button of document.querySelectorAll("[data-artwork]")) {
  button.addEventListener("click", () => {
    const source = safeLink(button.dataset.artwork);
    if (!source) return;
    const title = button.dataset.artworkTitle || labels.artwork;
    artworkOrigin = button;
    artworkTitle.textContent = title;
    artworkImage.alt = title;
    artworkImage.src = source;
    artworkLink.href = source;
    artworkDialog.showModal();
  });
}
artworkDialog.querySelector("[data-close]").addEventListener("click", () => artworkDialog.close());
artworkDialog.addEventListener("click", event => { if (event.target === artworkDialog) artworkDialog.close(); });
artworkDialog.addEventListener("close", () => artworkOrigin?.focus());
