const pairs = [[1261, 222], [335, 558]].map(ids =>
  ids.map(id => window.portfolioPhotos.find(photo => photo.id === id))
);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const template = document.querySelector("#thread-sample");
const scrub = document.querySelector("#scrub-leak");
const sheetToggle = document.querySelector("#show-sheet");
const svgNamespace = "http://www.w3.org/2000/svg";

function svgElement(name, className) {
  const node = document.createElementNS(svgNamespace, name);
  node.setAttribute("class", className);
  return node;
}

const studies = new Map([...document.querySelectorAll(".thread-study")].map(section => {
  const stage = section.querySelector(".thread-demo");
  stage.append(template.content.cloneNode(true));
  const route = stage.querySelector(".sample-route");
  const photos = [...stage.querySelectorAll(".sample-photo")];
  const style = section.dataset.style;
  if (style !== "echo" && style !== "elastic") photos.forEach(photo => { photo.tabIndex = -1; });
  return [style, {stage, route, photos, strand: route.querySelector(".sample-strand")}];
}));

const light = studies.get("light");
const halo = svgElement("circle", "sample-halo");
const flare = svgElement("circle", "sample-flare");
halo.setAttribute("r", "15");
flare.setAttribute("r", "4");
light.route.append(halo, flare);

const contact = studies.get("contact");
const contactNode = document.createElement("button");
contactNode.type = "button";
contactNode.className = "contact-node";
contactNode.textContent = "⋯";
contactNode.setAttribute("aria-label", "Toggle contact sheet");
contactNode.setAttribute("aria-controls", "thread-sheet");
const sheet = document.createElement("div");
sheet.id = "thread-sheet";
sheet.className = "thread-sheet";
contact.stage.append(contactNode, sheet);

function toggleSheet(open) {
  sheet.hidden = !open;
  contactNode.setAttribute("aria-expanded", String(open));
  sheetToggle.setAttribute("aria-expanded", String(open));
  sheetToggle.textContent = open ? "Close contact sheet" : "Open contact sheet";
}
toggleSheet(false);
contactNode.addEventListener("click", () => toggleSheet(sheet.hidden));
sheetToggle.addEventListener("click", () => toggleSheet(sheet.hidden));
contact.stage.addEventListener("keydown", event => {
  if (event.key === "Escape" && !sheet.hidden) {
    toggleSheet(false);
    contactNode.focus();
  }
});

const elastic = studies.get("elastic");
const echo = studies.get("echo");
const echoes = echo.photos.map(() => svgElement("path", "sample-echo"));
const echoOverlay = svgElement("svg", "sample-route sample-echo-route");
echoOverlay.setAttribute("viewBox", "0 0 560 310");
echoOverlay.setAttribute("aria-hidden", "true");
echoOverlay.append(...echoes);
echo.stage.append(echoOverlay);
let lightFrame = 0;
let springFrame = 0;

function drawLight(value) {
  const length = light.strand.getTotalLength();
  const {x, y} = light.strand.getPointAtLength(length * value / 100);
  for (const marker of [halo, flare]) {
    marker.setAttribute("cx", x);
    marker.setAttribute("cy", y);
  }
}

function photoBox(study, photo) {
  const stage = study.stage.getBoundingClientRect();
  const box = photo.querySelector("img").getBoundingClientRect();
  const x = 560 / stage.width;
  const y = 310 / stage.height;
  return {
    left: (box.left - stage.left) * x, right: (box.right - stage.left) * x,
    top: (box.top - stage.top) * y, bottom: (box.bottom - stage.top) * y,
  };
}

function drawRoute(study) {
  const [left, right] = study.photos.map(photo => photoBox(study, photo));
  const x1 = left.right, y1 = (left.top + left.bottom) / 2;
  const x2 = right.left, y2 = (right.top + right.bottom) / 2;
  const mid = (x1 + x2) / 2;
  const curve = `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
  study.strand.setAttribute("d", curve);
  study.route.querySelector(".sample-outline").setAttribute("d", curve);
  if (study === light) drawLight(Number(scrub.value));
  if (study === contact) {
    const point = study.strand.getPointAtLength(study.strand.getTotalLength() / 2);
    contactNode.style.left = point.x / 560 * 100 + "%";
    contactNode.style.top = point.y / 310 * 100 + "%";
  }
  if (study === echo) {
    echoes[0].setAttribute("d", `M${x1},${y1} V${left.top + 5} Q${x1},${left.top} ${x1 - 5},${left.top} h-32`);
    echoes[1].setAttribute("d", `M${x2},${y2} V${right.bottom - 5} Q${x2},${right.bottom} ${x2 + 5},${right.bottom} h32`);
  }
}

function showPair(index) {
  const photos = pairs[index];
  const theme = window.themeForPhoto(photos[0]);
  document.querySelectorAll("[data-pair]").forEach(button =>
    button.setAttribute("aria-pressed", String(Number(button.dataset.pair) === index)));
  for (const study of studies.values()) {
    study.stage.style.setProperty("--paper-tint", theme.paper);
    study.stage.style.setProperty("--grid-tint", theme.grid);
    study.photos.forEach((button, i) => {
      const {file, alt} = photos[i];
      const image = button.querySelector("img");
      button.classList.remove("is-selected");
      image.src = file;
      image.alt = alt;
    });
  }
  toggleSheet(false);
  sheet.replaceChildren(...photos.map(({file, alt}, i) => {
    const button = document.createElement("button");
    button.type = "button";
    const image = document.createElement("img");
    image.src = file;
    image.alt = "";
    button.append(image, i === 0 ? "First photo" : "Second photo");
    button.setAttribute("aria-label", "Jump to " + alt);
    button.addEventListener("click", () => {
      toggleSheet(false);
      contact.photos.forEach((photo, j) => photo.classList.toggle("is-selected", j === i));
      contact.photos[i].focus({preventScroll: true});
      contact.photos[i].scrollIntoView({block: "nearest", behavior: reducedMotion.matches ? "instant" : "smooth"});
    });
    return button;
  }));
  requestAnimationFrame(() => studies.forEach(drawRoute));
}

scrub.addEventListener("input", () => {
  cancelAnimationFrame(lightFrame);
  drawLight(Number(scrub.value));
});
document.querySelector("#play-leak").addEventListener("click", () => {
  cancelAnimationFrame(lightFrame);
  if (reducedMotion.matches) {
    scrub.value = Number(scrub.value) === 100 ? 0 : 100;
    drawLight(Number(scrub.value));
    return;
  }
  const start = performance.now();
  function tick(now) {
    const progress = Math.min(1, (now - start) / 1500);
    const value = 100 * window.d3.easeCubicInOut(progress);
    scrub.value = value;
    drawLight(value);
    if (progress < 1) lightFrame = requestAnimationFrame(tick);
  }
  lightFrame = requestAnimationFrame(tick);
});

const draggable = elastic.photos[1];
let pull;
let offset = 0;
function moveCord(y) {
  offset = y;
  draggable.style.translate = "0 " + y + "px";
  drawRoute(elastic);
}
function releaseCord() {
  cancelAnimationFrame(springFrame);
  if (reducedMotion.matches) { moveCord(0); return; }
  const from = offset;
  const start = performance.now();
  function tick(now) {
    const progress = Math.min(1, (now - start) / 600);
    moveCord(from * (1 - window.d3.easeElasticOut(progress)));
    if (progress < 1) springFrame = requestAnimationFrame(tick);
  }
  springFrame = requestAnimationFrame(tick);
}
draggable.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  cancelAnimationFrame(springFrame);
  draggable.setPointerCapture(event.pointerId);
  pull = {id: event.pointerId, origin: event.clientY - offset};
});
draggable.addEventListener("pointermove", event => {
  if (pull?.id !== event.pointerId) return;
  const limit = elastic.stage.clientHeight * .14;
  moveCord(Math.max(-limit, Math.min(limit, event.clientY - pull.origin)));
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  draggable.addEventListener(name, event => {
    if (pull?.id !== event.pointerId) return;
    pull = undefined;
    releaseCord();
  });
}
function tug() {
  if (pull) return;
  moveCord(elastic.stage.clientHeight * .12);
  releaseCord();
}
draggable.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  tug();
});
document.querySelector("#tug-cord").addEventListener("click", tug);

echo.photos.forEach((photo, i) => {
  let pinned = false;
  photo.setAttribute("aria-pressed", "false");
  const refresh = () => echoes[i].classList.toggle("is-visible",
    pinned || photo.matches(":focus-visible") || (matchMedia("(hover: hover)").matches && photo.matches(":hover")));
  for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) photo.addEventListener(event, refresh);
  photo.addEventListener("click", () => {
    pinned = !pinned;
    photo.setAttribute("aria-pressed", String(pinned));
    refresh();
  });
});

const resize = new ResizeObserver(() => studies.forEach(drawRoute));
for (const study of studies.values()) {
  resize.observe(study.stage);
  for (const photo of study.photos) photo.querySelector("img").addEventListener("load", () => drawRoute(study));
}
for (const button of document.querySelectorAll("[data-pair]")) {
  button.addEventListener("click", () => showPair(Number(button.dataset.pair)));
}
showPair(0);
