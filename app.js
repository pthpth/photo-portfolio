const $ = (selector) => document.querySelector(selector);
const pages = [...document.querySelectorAll("main > .page")];
const navigation = [...document.querySelectorAll(".site-nav a")];

function showCurrentPage() {
  const current = pages.find(page => "#" + page.id === location.hash)?.id ?? "photos";
  for (const page of pages) page.hidden = page.id !== current;
  for (const link of navigation) {
    if (link.hash === "#" + current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  $("#edit").hidden = current !== "photos";
}

window.addEventListener("hashchange", showCurrentPage);
showCurrentPage();

const storageKey = "parth-portfolio-annotations-v2";
const editor = $("#editor");
const gallery = $("#gallery");
const template = $("#photo-template");
let annotations = {};
let editing = false;
let arranging = false;
let drag;
let placementFrame = 0;
let placementLayer = 0;
let viewedIndex = 0;
let viewerOpener;
const viewer = $("#viewer");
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

function render(entry) {
  const details = detailsFor(entry.photo);
  entry.figure.querySelector(".caption-line").textContent = details.caption || "Caption to come.";
  entry.figure.querySelector(".place span").textContent = details.location || "Location to come";
}

const entries = window.d3.shuffle([...window.portfolioPhotos]).map((photo, index) => {
  const figure = template.content.firstElementChild.cloneNode(true);
  const button = figure.querySelector(".photo");
  const image = button.querySelector("img");
  const caption = figure.querySelector("figcaption");
  const edit = figure.querySelector(".edit-photo");
  const entry = {photo, figure, button, edit, x: 0, y: 0};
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
  button.setAttribute("aria-controls", "viewer");
  button.setAttribute("aria-describedby", caption.id);
  button.setAttribute("aria-label", "Open photo: " + photo.alt);
  image.draggable = false;
  button.addEventListener("click", () => {
    if (arranging) return;
    viewerOpener = button;
    showPhoto(entries.indexOf(entry));
    viewer.showModal();
  });
  button.addEventListener("pointerdown", event => startPlacement(event, entry));
  button.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    queuePlacement();
  });
  button.addEventListener("pointerup", event => endPlacement(event));
  button.addEventListener("pointercancel", event => endPlacement(event));
  button.addEventListener("lostpointercapture", event => endPlacement(event));
  button.addEventListener("keydown", event => {
    if (!arranging || !event.key.startsWith("Arrow")) return;
    const step = event.shiftKey ? 32 : 8;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    event.preventDefault();
    raisePhoto(entry);
    positionPhoto(entry, entry.x + dx, entry.y + dy);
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
});
for (let i = 0; i < entries.length;) {
  const pair = i + 1 < entries.length && Math.random() < .65;
  const row = document.createElement("div");
  row.className = pair ? "photo-row paired" : "photo-row";
  row.append(entries[i++].figure);
  if (pair) row.append(entries[i++].figure);
  gallery.append(row);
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
  entry.figure.style.translate = entry.x + "px " + entry.y + "px";
  $("#reset-layout").disabled = !entries.some(photo => photo.x || photo.y);
  queueThread();
}

function startPlacement(event, entry) {
  if (!arranging || drag || !event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  entry.button.focus({preventScroll: true});
  entry.button.setPointerCapture(event.pointerId);
  raisePhoto(entry);
  entry.figure.classList.add("dragging");
  const photo = entry.button.getBoundingClientRect();
  const canvas = gallery.getBoundingClientRect();
  drag = {
    entry, pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY,
    originX: photo.left - canvas.left - entry.x, originY: photo.top - canvas.top - entry.y,
    grabX: event.clientX - photo.left, grabY: event.clientY - photo.top,
  };
}

function queuePlacement() {
  if (!placementFrame) placementFrame = requestAnimationFrame(() => {
    placementFrame = 0;
    if (!drag) return;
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
}

function endPlacement(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  if (event.type === "pointerup") {
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    applyPlacement();
  }
  drag.entry.figure.classList.remove("dragging");
  $("#arrange-status").textContent = "Placed " + drag.entry.photo.alt;
  drag = undefined;
}

function showPhoto(index) {
  viewedIndex = (index + entries.length) % entries.length;
  const {photo} = entries[viewedIndex];
  const details = detailsFor(photo);
  const image = $("#viewer-image");
  image.src = photo.file;
  image.alt = photo.alt;
  $("#viewer-caption").textContent = details.caption;
  $("#viewer-location").textContent = details.location ? "Location · " + details.location : "";
  $("#viewer-count").textContent = (viewedIndex + 1) + " of " + entries.length;
}

$("#close-viewer").addEventListener("click", () => viewer.close());
$("#previous-photo").addEventListener("click", () => showPhoto(viewedIndex - 1));
$("#next-photo").addEventListener("click", () => showPhoto(viewedIndex + 1));
viewer.addEventListener("click", event => { if (event.target === viewer) viewer.close(); });
viewer.addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  showPhoto(viewedIndex + (event.key === "ArrowLeft" ? -1 : 1));
});
viewer.addEventListener("close", () => viewerOpener?.focus({preventScroll: true}));
$("#arrange").addEventListener("click", event => {
  arranging = !arranging;
  event.currentTarget.setAttribute("aria-pressed", String(arranging));
  event.currentTarget.textContent = arranging ? "Done moving" : "Move photos";
  gallery.classList.toggle("arranging", arranging);
  $("#reset-layout").hidden = !arranging;
  $("#arrange-help").hidden = !arranging;
  $("#reset-layout").disabled = !entries.some(entry => entry.x || entry.y);
  queueThread();
});
$("#reset-layout").addEventListener("click", () => {
  for (const entry of entries) {
    entry.x = 0;
    entry.y = 0;
    entry.figure.style.removeProperty("translate");
    entry.figure.style.removeProperty("z-index");
  }
  placementLayer = 0;
  $("#reset-layout").disabled = true;
  queueThread();
  $("#arrange").focus();
  $("#arrange-status").textContent = "Original layout restored.";
});

const thread = gallery.querySelector(".photo-thread path");
let frame = 0;

function stitchPhotos(path, start, end, horizontal) {
  // Monotone control points keep the thread inside the span of the two anchors.
  if (horizontal) {
    const middleX = (start.x + end.x) / 2;
    path.bezierCurveTo(middleX, start.y, middleX, end.y, end.x, end.y);
  } else {
    const middleY = (start.y + end.y) / 2;
    path.bezierCurveTo(start.x, middleY, end.x, middleY, end.x, end.y);
  }
}

function drawThread() {
  frame = 0;
  if (!gallery.clientWidth || !window.d3) return;
  const bounds = gallery.getBoundingClientRect();
  const path = window.d3.path();
  const boxes = entries.map(({button}) => button.getBoundingClientRect());
  for (let i = 1; i < boxes.length; i++) {
    const previous = boxes[i - 1];
    const next = boxes[i];
    const centerX = box => (box.left + box.right) / 2;
    const centerY = box => (box.top + box.bottom) / 2;
    const moved = entries[i - 1].x || entries[i - 1].y || entries[i].x || entries[i].y;
    const dx = centerX(next) - centerX(previous);
    const dy = centerY(next) - centerY(previous);
    const sideBySide = moved
      ? Math.abs(dx) / (previous.width + next.width) > Math.abs(dy) / (previous.height + next.height)
      : previous.bottom > next.top && previous.right <= next.left;
    const start = sideBySide
      ? {x: (dx >= 0 ? previous.right : previous.left) - bounds.left, y: centerY(previous) - bounds.top}
      : {x: centerX(previous) - bounds.left, y: (dy >= 0 ? previous.bottom : previous.top) - bounds.top};
    const end = sideBySide
      ? {x: (dx >= 0 ? next.left : next.right) - bounds.left, y: centerY(next) - bounds.top}
      : {x: centerX(next) - bounds.left, y: (dy >= 0 ? next.top : next.bottom) - bounds.top};
    path.moveTo(start.x, start.y);
    stitchPhotos(path, start, end, sideBySide);
  }
  thread.setAttribute("d", path.toString());
}

function queueThread() {
  if (!frame) frame = requestAnimationFrame(drawThread);
}
const observer = new ResizeObserver(queueThread);
observer.observe(gallery);
for (const {figure} of entries) observer.observe(figure);
queueThread();

const paper = document.documentElement;
const d3 = window.d3;
let themeStops = [];
let themeFrame = 0;
let activeThemeIndex = -1;

const paletteModes = {
  paper: {paperLightness: 92, gridLightness: 82, paperChroma: 16, gridChroma: 22},
  blocks: {paperLightness: 82, gridLightness: 68, paperChroma: 34, gridChroma: 43},
  dark: {paperLightness: 27, gridLightness: 43, paperChroma: 19, gridChroma: 27},
};
let palette = "blocks";

function themeForPhoto(photo, mode) {
  const swatches = (window.portfolioPalettes[photo.id] || ["#777"]).map(d3.hcl);
  const dominant = swatches[0];
  const accent = swatches.reduce((best, swatch) => (swatch.c || 0) > (best.c || 0) ? swatch : best);
  const color = dominant.c >= 23 && dominant.l >= 20 ? dominant : accent;
  const hue = Number.isFinite(color.h) ? (color.h + 180) % 360 : 0;
  const strength = Math.min(1, (color.c || 0) / 25);
  return {
    paper: d3.hcl(hue, mode.paperChroma * strength, mode.paperLightness).formatHex(),
    grid: d3.hcl(hue, mode.gridChroma * strength, mode.gridLightness).formatHex(),
  };
}

const photoThemes = new Map(entries.map(({photo}) => [photo.id, Object.fromEntries(
  Object.entries(paletteModes).map(([name, mode]) => [name, themeForPhoto(photo, mode)])
)]));
for (const button of document.querySelectorAll("[data-palette]")) {
  button.addEventListener("click", () => {
    palette = button.dataset.palette;
    for (const option of document.querySelectorAll("[data-palette]")) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    activeThemeIndex = -1;
    queueTheme();
  });
}

function measureThemes() {
  if (gallery.clientWidth) {
    const measured = [];
    for (const {button, figure, photo, y: offsetY} of entries) {
      const box = button.getBoundingClientRect();
      const y = window.scrollY + (box.top + box.bottom) / 2 - offsetY;
      const area = box.width * box.height;
      const row = figure.parentElement;
      const previous = measured.at(-1);
      // Photos side by side share a theme based on the larger image.
      const paired = previous?.row === row && box.top + window.scrollY - offsetY < previous.bottom;
      if (paired) {
        previous.y = (previous.y + y) / 2;
        if (area > previous.area) previous.themes = photoThemes.get(photo.id);
      } else {
        measured.push({row, y, bottom: box.bottom + window.scrollY - offsetY, area, themes: photoThemes.get(photo.id)});
      }
    }
    themeStops = measured;
    activeThemeIndex = -1;
  }
  queueTheme();
}

function queueTheme() {
  if (themeFrame) return;
  themeFrame = requestAnimationFrame(() => {
    themeFrame = 0;
    if ($("#photos").hidden || !themeStops.length) {
      activeThemeIndex = -1;
      paper.classList.remove("dark-canvas");
      paper.style.removeProperty("--paper-tint");
      paper.style.removeProperty("--grid-tint");
      return;
    }

    const focus = window.scrollY + window.innerHeight * .5;
    const midpoint = (a, b) => (themeStops[a].y + themeStops[b].y) / 2;
    const index = Math.max(0, activeThemeIndex);
    // Keep small trackpad movements around a boundary from flipping the colors.
    const buffer = activeThemeIndex < 0 ? 0 : 12;
    let next = index;
    while (next < themeStops.length - 1 && focus > midpoint(next, next + 1) + buffer) next++;
    while (next > 0 && focus < midpoint(next - 1, next) - buffer) next--;
    if (next === activeThemeIndex) return;
    activeThemeIndex = next;
    const theme = themeStops[next].themes[palette];
    paper.classList.toggle("dark-canvas", palette === "dark");
    paper.style.setProperty("--paper-tint", theme.paper);
    paper.style.setProperty("--grid-tint", theme.grid);
  });
}

const themeObserver = new ResizeObserver(measureThemes);
themeObserver.observe(gallery);
for (const {figure} of entries) themeObserver.observe(figure);
window.addEventListener("scroll", () => {
  queueTheme();
  if (drag) queuePlacement();
}, {passive:true});
window.addEventListener("resize", () => {
  if (gallery.clientWidth) {
    for (const entry of entries) {
      if (entry.x || entry.y) positionPhoto(entry, entry.x, entry.y);
    }
  }
  measureThemes();
});
window.addEventListener("hashchange", measureThemes);
measureThemes();

$("#edit").removeAttribute("aria-haspopup");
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
