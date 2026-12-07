const $ = (selector) => document.querySelector(selector);
const pages = [...document.querySelectorAll("main > .page")];
const navigation = [...document.querySelectorAll(".site-nav a")];

const storageKey = "parth-portfolio-annotations-v2";
const editor = $("#editor");
const gallery = $("#gallery");
const template = $("#photo-template");
let annotations = {};
let editing = false;
let drag;
let suppressDragClick;
let placementFrame = 0;
let placementLayer = 0;
let expanded;
let zoomAnimations = [];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let active;
try {
  const harbor = JSON.parse(localStorage.getItem("parth-portfolio-harbor-v1"));
  annotations = { ...(harbor ? {1261: harbor} : {}), ...JSON.parse(localStorage.getItem(storageKey)) };
} catch {}

function detailsFor(photo) {
  return {
    caption: photo.caption,
    location: photo.location,
    ...(photo.id === 1261 ? window.portfolioPhoto : {}),
    ...window.portfolioAnnotations[photo.id],
    ...annotations[photo.id],
  };
}

const sampleCaptions = [
  "Lorem ipsum dolor sit amet.",
  "Aenean lacinia bibendum nulla sed consectetur.",
  "Vestibulum id ligula porta felis euismod semper.",
  "Donec ullamcorper nulla non metus auctor fringilla, sed posuere consectetur est at lobortis.",
];

function sampleCaptionFor(photo) {
  return sampleCaptions[photo.id % sampleCaptions.length];
}

function render(entry) {
  const details = detailsFor(entry.photo);
  entry.figure.querySelector(".caption-line").textContent = details.caption || sampleCaptionFor(entry.photo);
  entry.figure.querySelector(".place span").textContent = details.location || "Lorem ipsum";
}

let entries = [];

function createEntry(photo, index) {
  const figure = template.content.firstElementChild.cloneNode(true);
  const button = figure.querySelector(".photo");
  const image = button.querySelector("img");
  const caption = figure.querySelector("figcaption");
  const edit = figure.querySelector(".edit-photo");
  const entry = {photo, figure, button, edit, x: 0, y: 0};
  figure.style.setProperty("--photo-ratio", photo.width / photo.height);
  image.width = photo.width;
  image.height = photo.height;
  image.alt = photo.alt;
  image.loading = index < 2 ? "eager" : "lazy";
  image.decoding = "async";
  image.src = photo.file;
  const variation = Math.imul(photo.id ^ 0x9e3779b9, 2654435761) >>> 0;
  const heights = [405, 465, 510, 555];
  figure.style.setProperty("--photo-width", (photo.width / photo.height * heights[variation % 4]) + "px");
  figure.style.setProperty("--photo-offset", ((variation / 4294967296 * 2 - 1) * 7).toFixed(3) + "vw");
  figure.classList.toggle("caption-left", variation % 7 < 3);
  caption.id = "details-" + photo.id;
  button.setAttribute("aria-controls", caption.id);
  button.setAttribute("aria-describedby", caption.id);
  button.setAttribute("aria-label", "Enlarge photo: " + photo.alt);
  image.draggable = false;
  button.addEventListener("click", event => {
    if (event.detail && suppressDragClick === entry) {
      suppressDragClick = undefined;
      return;
    }
    toggleExpanded(entry);
  });
  button.addEventListener("pointerdown", event => startPlacement(event, entry));
  button.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.moving) {
      if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < 6) return;
      drag.moving = true;
      button.setPointerCapture(event.pointerId);
      raisePhoto(entry);
      entry.figure.classList.add("dragging");
    }
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    queuePlacement();
  });
  button.addEventListener("pointerup", event => endPlacement(event));
  button.addEventListener("pointerleave", () => {
    if (drag?.entry === entry && !drag.moving) drag = undefined;
  });
  button.addEventListener("pointercancel", event => endPlacement(event));
  button.addEventListener("lostpointercapture", event => endPlacement(event));
  button.addEventListener("keydown", event => {
    if (entry === expanded || zoomAnimations.length || !event.key.startsWith("Arrow")) return;
    const step = event.shiftKey ? 32 : 8;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    event.preventDefault();
    raisePhoto(entry);
    positionPhoto(entry, entry.x + dx, entry.y + dy);
    galleryRipples.emit(entry.button.getBoundingClientRect(), .52);
  });
  edit.addEventListener("click", () => {
    active = entry;
    const details = detailsFor(photo);
    $("#caption-input").value = details.caption;
    $("#location-input").value = details.location;
    $("#status").textContent = "";
    editor.showModal();
  });
  render(entry);
  return entry;
}

function raisePhoto(entry) {
  entry.figure.style.zIndex = ++placementLayer;
}

function positionPhoto(entry, x, y) {
  const canvas = gallery.getBoundingClientRect();
  const photo = entry.button.getBoundingClientRect();
  const baseLeft = photo.left - entry.x;
  const baseTop = photo.top - entry.y;
  entry.x = Math.round(Math.max(canvas.left - baseLeft, Math.min(canvas.right - (baseLeft + photo.width), x)));
  entry.y = Math.round(Math.max(canvas.top - baseTop, Math.min(canvas.bottom - (baseTop + photo.height), y)));
  entry.figure.style.setProperty("--placed-x", entry.x + "px");
  entry.figure.style.setProperty("--placed-y", entry.y + "px");
  $("#reset-layout").hidden = !entries.some(photo => photo.x || photo.y);
}

function startPlacement(event, entry) {
  if (drag || entry === expanded || zoomAnimations.length || !event.isPrimary || event.button !== 0) return;
  suppressDragClick = undefined;
  const photo = entry.button.getBoundingClientRect();
  const canvas = gallery.getBoundingClientRect();
  drag = {
    entry, pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY,
    originX: photo.left - canvas.left - entry.x, originY: photo.top - canvas.top - entry.y,
    grabX: event.clientX - photo.left, grabY: event.clientY - photo.top,
    lastWake: -Infinity, wakeX: entry.x, wakeY: entry.y,
  };
}

function queuePlacement() {
  if (!placementFrame) placementFrame = requestAnimationFrame(() => {
    placementFrame = 0;
    if (!drag?.moving) return;
    const edge = 64;
    const distance = drag.clientY < edge ? drag.clientY - edge
      : Math.max(0, drag.clientY - (window.innerHeight - edge));
    const before = window.scrollY;
    if (distance) window.scrollBy({top: Math.max(-24, Math.min(24, distance / 3)), behavior: "instant"});
    applyPlacement();
    if (window.scrollY !== before) queuePlacement();
  });
}

function applyPlacement() {
  const canvas = gallery.getBoundingClientRect();
  positionPhoto(drag.entry, drag.clientX - canvas.left - drag.grabX - drag.originX,
    drag.clientY - canvas.top - drag.grabY - drag.originY);
  const {entry, lastWake, wakeX, wakeY} = drag;
  const now = performance.now();
  if (now - lastWake >= 145 && Math.hypot(entry.x - wakeX, entry.y - wakeY) >= 10) {
    galleryRipples.emit(entry.button.getBoundingClientRect(), .57);
    Object.assign(drag, {lastWake: now, wakeX: entry.x, wakeY: entry.y});
  }
}

function endPlacement(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  if (!drag.moving) {
    drag = undefined;
    return;
  }
  if (event.type === "pointerup") {
    suppressDragClick = drag.entry;
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    applyPlacement();
    galleryRipples.emit(drag.entry.button.getBoundingClientRect(), 1);
  }
  drag.entry.figure.classList.remove("dragging");
  $("#arrange-status").textContent = "Placed " + drag.entry.photo.alt;
  drag = undefined;
}

function toggleExpanded(entry) {
  const previous = expanded;
  const next = previous === entry ? undefined : entry;
  const anchor = entry || previous;
  if (!anchor) return;
  const animate = !reducedMotion.matches;
  const before = animate ? entries.map(({figure, button}) => ({
    figure: figure.getBoundingClientRect(),
    photo: button.getBoundingClientRect(),
  })) : [];
  const top = anchor.button.getBoundingClientRect().top;
  for (const animation of zoomAnimations) animation.cancel();
  zoomAnimations = [];
  if (previous) {
    previous.figure.classList.remove("expanded-photo");
    previous.figure.parentElement.classList.remove("expanded-row");
    previous.button.setAttribute("aria-expanded", "false");
    previous.button.setAttribute("aria-label", "Enlarge photo: " + previous.photo.alt);
  }
  expanded = next;
  if (expanded) {
    expanded.figure.classList.add("expanded-photo");
    expanded.figure.parentElement.classList.add("expanded-row");
    expanded.button.setAttribute("aria-expanded", "true");
    expanded.button.setAttribute("aria-label", "Collapse photo: " + expanded.photo.alt);
  }
  if (expanded) {
    fitExpandedPhoto();
    const bounds = expanded.figure.getBoundingClientRect();
    window.scrollBy({top: bounds.top + (bounds.height - window.innerHeight) / 2, behavior: "instant"});
  } else {
    const newTop = anchor.button.getBoundingClientRect().top;
    window.scrollBy({top: newTop - Math.max(16, top), behavior: "instant"});
  }
  if (animate) {
    const impact = anchor.button.getBoundingClientRect();
    animateZoom(before, anchor);
    galleryRipples.emit(impact, expanded ? 1.12 : .78);
  }
}

function fitExpandedPhoto() {
  if (!expanded) return;
  const {figure, photo} = expanded;
  const captionHeight = figure.querySelector("figcaption").offsetHeight;
  const gap = parseFloat(getComputedStyle(figure).rowGap);
  const photoHeight = Math.max(48, window.innerHeight - captionHeight - gap - 32);
  figure.style.setProperty("--expanded-photo-width", photoHeight * photo.width / photo.height + "px");
}

function animateZoom(before, anchor) {
  const options = {duration: 430, easing: "cubic-bezier(.22,.75,.25,1)"};
  const positions = entries.map(({figure, button}) => ({
    figure: figure.getBoundingClientRect(),
    photo: button.getBoundingClientRect(),
  }));
  for (const [index, entry] of entries.entries()) {
    const from = before[index];
    const to = positions[index];
    if (!to.photo.width) continue;
    const dx = from.figure.left - to.figure.left;
    const dy = from.figure.top - to.figure.top;
    if (Math.abs(dx) > .25 || Math.abs(dy) > .25) {
      const baseX = entry === expanded ? 0 : entry.x;
      const baseY = entry === expanded ? 0 : entry.y;
      zoomAnimations.push(entry.figure.animate([
        {translate: (baseX + dx) + "px " + (baseY + dy) + "px"},
        {translate: baseX + "px " + baseY + "px"},
      ], options));
    }
    const x = from.photo.left - to.photo.left - dx;
    const y = from.photo.top - to.photo.top - dy;
    const scale = from.photo.width / to.photo.width;
    if (Math.abs(x) > .25 || Math.abs(y) > .25 || Math.abs(scale - 1) > .001) {
      zoomAnimations.push(entry.button.animate([
        {transform: "translate(" + x + "px," + y + "px) scale(" + scale + ")"},
        {transform: "none"},
      ], options));
    }
  }
  const animations = zoomAnimations;
  anchor.figure.classList.add("zooming");
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (zoomAnimations === animations) zoomAnimations = [];
    if (!zoomAnimations.length) {
      for (const {figure} of entries) figure.classList.remove("zooming");
    }
  });
}

gallery.addEventListener("keydown", event => {
  if (event.key === "Escape" && expanded) toggleExpanded(expanded);
});

$("#reset-layout").addEventListener("click", () => {
  for (const entry of entries) {
    entry.x = 0;
    entry.y = 0;
    entry.figure.style.removeProperty("--placed-x");
    entry.figure.style.removeProperty("--placed-y");
    entry.figure.style.removeProperty("z-index");
  }
  placementLayer = 0;
  $("#reset-layout").hidden = true;
  $(".wordmark").focus({preventScroll: true});
  $("#arrange-status").textContent = "Original layout restored.";
});

const paper = document.documentElement;
let dotFrame = 0;
window.addEventListener("pointermove", event => {
  if (gallery.hidden || event.pointerType === "touch" || reducedMotion.matches) return;
  const {clientX, clientY} = event;
  cancelAnimationFrame(dotFrame);
  dotFrame = requestAnimationFrame(() => {
    paper.style.setProperty("--dot-x", clientX + "px");
    paper.style.setProperty("--dot-y", clientY + "px");
  });
}, {passive: true});
document.documentElement.addEventListener("pointerleave", () => {
  cancelAnimationFrame(dotFrame);
  clearDotFocus();
});

function clearDotFocus() {
  paper.style.removeProperty("--dot-x");
  paper.style.removeProperty("--dot-y");
}

const expandedSizeObserver = new ResizeObserver(fitExpandedPhoto);
window.addEventListener("scroll", () => {
  if (drag?.moving) queuePlacement();
}, {passive:true});
window.addEventListener("resize", () => {
  fitExpandedPhoto();
  if (gallery.clientWidth) {
    for (const entry of entries) {
      if (entry.x || entry.y) positionPhoto(entry, entry.x, entry.y);
    }
  }
});


$("#edit").setAttribute("aria-pressed", "false");
$("#edit").addEventListener("click", (event) => {
  editing = !editing;
  gallery.classList.toggle("editing", editing);
  event.currentTarget.setAttribute("aria-pressed", String(editing));
  event.currentTarget.textContent = editing ? "Done editing" : "Edit details";
  for (const {edit} of entries) edit.hidden = !editing;
});
$("#cancel").addEventListener("click", () => editor.close());
$("#form").addEventListener("submit", (event) => {
  event.preventDefault();
  const next = {...annotations, [active.photo.id]: {
    caption: $("#caption-input").value.trim(),
    location: $("#location-input").value.trim(),
  }};
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    $("#status").textContent = "This browser could not save the details.";
    return;
  }
  annotations = next;
  render(active);
  active.figure.classList.add("revealed");
  editor.close();
});


const photosById = new Map(window.portfolioPhotos.map(photo => [photo.id, photo]));
const assigned = new Set(window.portfolioAlbums.flatMap(album => album.photos));
const albums = window.portfolioAlbums.map(album => ({
  ...album,
  photos: album.photos.map(id => photosById.get(id)).filter(Boolean),
})).filter(album => album.photos.length);
const uncategorized = window.portfolioPhotos.filter(photo => !assigned.has(photo.id));
if (uncategorized.length) {
  albums.push({id: "other-photographs", title: "Other Photographs", photos: uncategorized});
}

const albumGrid = $("#album-grid");
const albumCards = new Map();
for (const album of albums) {
  const cover = album.photos.find(photo => photo.id === album.cover) || album.photos[0];
  const card = document.createElement("a");
  card.className = "album-card";
  card.href = "#photos/" + album.id;
  const composition = document.createElement("div");
  composition.className = "album-composition";
  const companion = album.photos.find(photo => photo.id === album.companion);
  const third = album.photos.find(photo => photo !== cover && photo !== companion && photo.width >= photo.height);
  for (const [index, photo] of [cover, companion, third].filter(Boolean).entries()) {
    const image = document.createElement("img");
    image.src = photo.file;
    image.width = photo.width;
    image.height = photo.height;
    image.alt = "";
    image.decoding = "async";
    image.loading = albumCards.size === 0 && index === 0 ? "eager" : "lazy";
    composition.append(image);
  }
  const label = document.createElement("div");
  label.className = "album-card-label";
  const title = document.createElement("h3");
  title.textContent = album.title;
  const count = document.createElement("span");
  count.textContent = album.photos.length + (album.photos.length === 1 ? " photo" : " photos");
  const action = document.createElement("span");
  action.className = "album-action";
  action.textContent = "Open album";
  action.setAttribute("aria-hidden", "true");
  label.append(title, count, action);
  card.append(label, composition);
  albumGrid.append(card);
  albumCards.set(album.id, card);
}

let currentAlbum;
const albumOrders = new Map();
function mountAlbum(album) {
  if (album === currentAlbum) return;
  for (const animation of zoomAnimations) animation.cancel();
  zoomAnimations = [];
  expanded = undefined;
  drag = undefined;
  suppressDragClick = undefined;
  placementLayer = 0;
  for (const {figure} of entries) {
    expandedSizeObserver.unobserve(figure.querySelector("figcaption"));
  }
  for (const row of gallery.querySelectorAll(".photo-row")) row.remove();
  $("#reset-layout").hidden = true;
  currentAlbum = album;
  entries = [];
  if (!album) return;
  if (!albumOrders.has(album)) {
    albumOrders.set(album, window.d3.shuffle([...album.photos]));
  }
  entries = albumOrders.get(album).map(createEntry);
  $("#album-title").textContent = album.title;
  const description = $("#album-description");
  description.textContent = album.description || "";
  description.hidden = !album.description;
  for (let i = 0; i < entries.length;) {
    const pair = i + 1 < entries.length && Math.random() < .65;
    const row = document.createElement("div");
    row.className = pair ? "photo-row paired" : "photo-row";
    row.append(entries[i++].figure);
    if (pair) row.append(entries[i++].figure);
    gallery.append(row);
  }
  for (const {figure, edit} of entries) {
    edit.hidden = !editing;
    expandedSizeObserver.observe(figure.querySelector("figcaption"));
  }
}

function showCurrentPage(event) {
  const [section, albumId] = location.hash.slice(1).split("/");
  const current = pages.find(page => page.id === section)?.id ?? "photos";
  const album = current === "photos" ? albums.find(item => item.id === albumId) : undefined;
  const lastAlbum = currentAlbum;
  for (const page of pages) page.hidden = page.id !== current;
  for (const link of navigation) {
    if (link.hash === "#" + current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  paper.classList.toggle("album-index-open", current === "photos" && !album);
  $("#album-index").hidden = Boolean(album);
  $("#album-heading").hidden = !album;
  gallery.hidden = !album;
  paper.classList.toggle("album-view-open", Boolean(album));
  paper.classList.toggle("photo-map-open", current === "map");
  if (lastAlbum !== album) galleryRipples.clear();
  if (!album) clearDotFocus();
  $(".editor-controls").hidden = !album;
  mountAlbum(album);
  document.title = (album ? album.title + " — " : "") + "pthpth — Photography";
  if (event || album) window.scrollTo({top: 0, behavior: "instant"});
  if (event && album) $("#album-title").focus({preventScroll: true});
  else if (event && current === "map") $("#map-title").focus({preventScroll: true});
  else if (event && lastAlbum && current === "photos") albumCards.get(lastAlbum.id)?.focus({preventScroll: true});
}

window.addEventListener("hashchange", showCurrentPage);
showCurrentPage();
