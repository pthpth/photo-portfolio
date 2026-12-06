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
  const entry = {photo, figure, button, edit};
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
  button.setAttribute("aria-label", "Photo details: " + photo.alt);
  button.addEventListener("click", () => {
    const expanded = figure.classList.toggle("revealed");
    button.setAttribute("aria-expanded", String(expanded));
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
    const sideBySide = previous.bottom > next.top && previous.right <= next.left;
    const start = sideBySide
      ? {x: previous.right - bounds.left, y: (previous.top + previous.bottom) / 2 - bounds.top}
      : {x: (previous.left + previous.right) / 2 - bounds.left, y: previous.bottom - bounds.top};
    const end = sideBySide
      ? {x: next.left - bounds.left, y: (next.top + next.bottom) / 2 - bounds.top}
      : {x: (next.left + next.right) / 2 - bounds.left, y: next.top - bounds.top};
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

function themeForPhoto(photo) {
  const swatches = (window.portfolioPalettes[photo.id] || ["#777"]).map(d3.hcl);
  const [dominant] = swatches;
  const color = dominant.c >= 14
    ? dominant
    : swatches.find(swatch => swatch.c >= 18 && swatch.l >= 22 && swatch.l <= 82) || dominant;
  const hue = Number.isFinite(color.h) ? color.h : 0;
  const chroma = color.c || 0;
  return {
    paper: d3.hcl(hue, Math.min(17, chroma * .38), 92).formatHex(),
    grid: d3.hcl(hue, Math.min(23, chroma * .52), 84).formatHex(),
  };
}

const photoThemes = entries.map(({photo}) => themeForPhoto(photo));

function measureThemes() {
  if (gallery.clientWidth) {
    const measured = [];
    for (const [index, {button, figure}] of entries.entries()) {
      const box = button.getBoundingClientRect();
      const y = window.scrollY + (box.top + box.bottom) / 2;
      const area = box.width * box.height;
      const row = figure.parentElement;
      const previous = measured.at(-1);
      // Photos side by side share a theme based on the larger image.
      const paired = previous?.row === row && box.top + window.scrollY < previous.bottom;
      if (paired) {
        previous.y = (previous.y + y) / 2;
        if (area > previous.area) previous.theme = photoThemes[index];
      } else {
        measured.push({row, y, bottom: box.bottom + window.scrollY, area, theme: photoThemes[index]});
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
      paper.style.removeProperty("--paper-tint");
      paper.style.removeProperty("--grid-tint");
      return;
    }

    const focus = window.scrollY + window.innerHeight * .48;
    const midpoint = (a, b) => (themeStops[a].y + themeStops[b].y) / 2;
    const index = Math.max(0, activeThemeIndex);
    // Keep small trackpad movements around a boundary from flipping the colors.
    const buffer = activeThemeIndex < 0 ? 0 : 24;
    let next = index;
    while (next < themeStops.length - 1 && focus > midpoint(next, next + 1) + buffer) next++;
    while (next > 0 && focus < midpoint(next - 1, next) - buffer) next--;
    if (next === activeThemeIndex) return;
    activeThemeIndex = next;
    const theme = themeStops[next].theme;
    paper.style.setProperty("--paper-tint", theme.paper);
    paper.style.setProperty("--grid-tint", theme.grid);
  });
}

const themeObserver = new ResizeObserver(measureThemes);
themeObserver.observe(gallery);
for (const {figure} of entries) themeObserver.observe(figure);
window.addEventListener("scroll", queueTheme, {passive:true});
window.addEventListener("resize", measureThemes);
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
  active.button.setAttribute("aria-expanded", "true");
  editor.close();
});
