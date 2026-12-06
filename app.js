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
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const paletteById = window.portfolioPalettes;
const d3 = window.d3;
let themeStops = [];
let themeFrame = 0;
let lastTheme;

function themeForPhoto(photo) {
  const [first, ...swatches] = paletteById[photo.id] || ["#777"];
  const dominant = d3.hcl(first);
  const accent = swatches.map(d3.hcl).sort((a, b) => b.c - a.c)[0];
  const color = accent && accent.c > 23 && dominant.c < 14 ? accent : dominant;
  const hue = Number.isFinite(color.h) ? color.h : 0;
  const chroma = Math.max(0, color.c || 0);
  return {
    paper: d3.hcl(hue, Math.min(21, chroma * .53), 89).formatHex(),
    grid: d3.hcl(hue, Math.min(31, chroma * .72), 74).formatHex(),
  };
}

const photoThemes = entries.map(({photo}) => themeForPhoto(photo));

function measureThemes() {
  if (gallery.clientWidth) {
    themeStops = entries.map(({button}, index) => {
      const box = button.getBoundingClientRect();
      return { y: window.scrollY + (box.top + box.bottom) / 2, ...photoThemes[index] };
    }).sort((a, b) => a.y - b.y);
    // Photos with nearly the same center are viewed together on wide screens.
    const combined = [];
    for (const stop of themeStops) {
      const previous = combined.at(-1);
      if (previous && stop.y - previous.y < 72) {
        previous.y = (previous.y + stop.y) / 2;
        previous.paper = d3.interpolateLab(previous.paper, stop.paper)(.5);
        previous.grid = d3.interpolateLab(previous.grid, stop.grid)(.5);
      } else combined.push({...stop});
    }
    themeStops = combined;
  }
  queueTheme();
}

function queueTheme() {
  if (themeFrame) return;
  themeFrame = requestAnimationFrame(() => {
    themeFrame = 0;
    let next = { paper: "#f9f9f7", grid: "#dedfdb" };
    if (!$("#photos").hidden && themeStops.length) {
      const target = window.scrollY + window.innerHeight * .46;
      const upper = themeStops.findIndex(stop => stop.y > target);
      const a = themeStops[upper < 0 ? themeStops.length - 1 : Math.max(0, upper - 1)];
      const b = themeStops[upper < 0 ? themeStops.length - 1 : upper];
      const progress = a === b ? 0 : (target - a.y) / (b.y - a.y);
      const t = reducedMotion.matches ? Number(progress >= .5) : d3.easeCubicInOut(progress);
      next = {
        paper: d3.rgb(d3.interpolateLab(a.paper, b.paper)(t)).formatHex(),
        grid: d3.rgb(d3.interpolateLab(a.grid, b.grid)(t)).formatHex(),
      };
    }
    if (next.paper === lastTheme?.paper && next.grid === lastTheme?.grid) return;
    lastTheme = next;
    paper.style.setProperty("--paper-tint", next.paper);
    paper.style.setProperty("--grid-tint", next.grid);
  });
}

const themeObserver = new ResizeObserver(measureThemes);
themeObserver.observe(gallery);
for (const {figure} of entries) themeObserver.observe(figure);
window.addEventListener("scroll", queueTheme, {passive:true});
window.addEventListener("resize", measureThemes);
window.addEventListener("hashchange", measureThemes);
reducedMotion.addEventListener("change", queueTheme);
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
